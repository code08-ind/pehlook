-- Without a live consent nothing new happens, whichever code asks.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);
-- Whoever other tests left behind is gone until the rollback.
delete from auth.users;
truncate public.users, public.shops, public.products, public.rate_limits cascade;

create function pg_temp.n(n int) returns uuid language sql immutable
  as $$select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid$$;
insert into users (id, email) values (pg_temp.n(1), 'asha@example.com'), (pg_temp.n(2), 'ravi@example.com');
insert into shops (id, name) values (pg_temp.n(9), 'Asha Furniture');

prepare a_photo(text) as insert into media_assets (owner_user_id, kind, storage_key, mime_type)
  values (pg_temp.n(1), $1, gen_random_uuid()::text, 'image/jpeg');
prepare a_preview(int) as insert into previews (id, user_id, kind) values (pg_temp.n($1), pg_temp.n(1), 'space');
prepare a_try(int, int) as insert into preview_attempts (preview_id, attempt_number, method, provider, model)
  values (pg_temp.n($1), $2, 'place', 'x', 'x');

select throws_ok($$execute a_photo('person')$$, 'PH001', null, 'no photo of a person before consent');
select throws_ok($$execute a_photo('space')$$, 'PH001', null, 'or of a home');
select lives_ok($$execute a_photo('product')$$, 'a photo of a product needs none');
select lives_ok($$insert into media_assets (owner_shop_id, kind, storage_key, mime_type)
  values (pg_temp.n(9), 'space', 'shop', 'image/jpeg')$$, 'nor does the floor of a shop');
select throws_ok('execute a_preview(10)', 'PH001', null, 'no preview before consent');
select give_consent(pg_temp.n(1), 'marketing', '1');
select give_consent(pg_temp.n(2), 'preview_processing', '1');
select throws_ok('execute a_preview(10)', 'PH001', null, 'consent to another use, or by another person, is not enough');

select give_consent(pg_temp.n(1), 'preview_processing', '1');
select lives_ok($$execute a_photo('person')$$, 'with consent a photo is taken');
select lives_ok('execute a_preview(10)', 'and a preview made');
select lives_ok('execute a_preview(11)', 'and another');
select lives_ok('execute a_try(10, 1)', 'and sent to the AI');
update previews set status = 'ready', completed_at = now(), quality_rules_version = '1' where id = pg_temp.n(11);
insert into previews (id, user_id, kind) values (pg_temp.n(12), pg_temp.n(2), 'space');

select withdraw_consent(pg_temp.n(1), 'marketing');
select is((select status::text from previews where id = pg_temp.n(10)), 'queued', 'ending another consent stops nothing');
select withdraw_consent(pg_temp.n(1), 'preview_processing');
select is((select status::text from previews where id = pg_temp.n(10)), 'cancelled', 'withdrawing cancels what was running');
select is((select status::text from previews where id = pg_temp.n(11)), 'ready', 'a finished preview stays');
select is((select status::text from previews where id = pg_temp.n(12)), 'queued', 'and so do those of others');
select throws_ok('execute a_try(10, 2)', 'PH001', null, 'nothing more goes to the AI');
select throws_ok($$execute a_photo('person')$$, 'PH001', null, 'no new photo');
select throws_ok('execute a_preview(13)', 'PH001', null, 'no new preview');
select throws_ok($$update previews set status = 'ready', completed_at = now(), quality_rules_version = '1'
  where id = pg_temp.n(10)$$, 'PH002', null, 'a late worker cannot finish a cancelled one');

select give_consent(pg_temp.n(1), 'preview_processing', '1');
select throws_ok('execute a_try(10, 2)', 'PH002', null, 'agreeing again does not restart it');
select lives_ok('execute a_preview(13)', 'but allows a new one');

-- The record
select give_consent(pg_temp.n(1), 'preview_processing', '1');
select is((select count(*)::int from consents where user_id = pg_temp.n(1) and purpose = 'preview_processing'), 2,
  'agreeing twice to one text is one record');
select give_consent(pg_temp.n(1), 'preview_processing', '2');
select is((select count(*)::int from consents where user_id = pg_temp.n(1) and purpose = 'preview_processing'), 3,
  'a newer text is a new record');
select is((select policy_version from consents where user_id = pg_temp.n(1) and purpose = 'preview_processing'
  and withdrawn_at is null), '2', 'and the live one');
select is((select status::text from previews where id = pg_temp.n(13)), 'queued', 'which cancels nothing');

select * from finish();
rollback;
