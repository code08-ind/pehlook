-- What the database does when the sign-in service adds or changes somebody.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);
-- Whoever other tests left behind is gone until the rollback.
delete from auth.users;
truncate public.users, public.shops, public.products, public.rate_limits cascade;

create function pg_temp.n(n int) returns uuid language sql immutable
  as $$select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid$$;

insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  (pg_temp.n(1), 'asha@example.com', 'a-hash', '{"full_name":"  Asha  "}');
select is((select encrypted_password::text from auth.users where id = pg_temp.n(1)), '', 'a password is not kept');
select is_empty('select 1 from users', 'no row before the address is proven');

update auth.users set email_confirmed_at = now(), encrypted_password = 'again' where id = pg_temp.n(1);
select is((select encrypted_password::text from auth.users where id = pg_temp.n(1)), '', 'or taken later');
select results_eq('select id, email::text, display_name, status from users',
  $$values (pg_temp.n(1), 'asha@example.com', 'Asha', 'active')$$, 'then there is one, with the name from Google');
select is((select count(*)::int from user_profiles), 1, 'and an empty profile');

update users set display_name = 'आशा';
update auth.users set email = 'new@example.com' where id = pg_temp.n(1);
select results_eq('select email::text, display_name from users', $$values ('new@example.com', 'आशा')$$,
  'a new address is followed, and the chosen name stays');
update users set status = 'deleted', email = null;
update auth.users set email = 'late@example.com' where id = pg_temp.n(1);
select is((select email::text from users), null, 'a deleted account gets no address back');

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  (pg_temp.n(2), 'ravi@example.com', now(), jsonb_build_object('name', repeat('x', 500)));
select is((select length(display_name) from users where id = pg_temp.n(2)), 60, 'a long name is cut');

-- Who a token belongs to
insert into auth.sessions (id, user_id, not_after) values
  (pg_temp.n(10), pg_temp.n(2), null), (pg_temp.n(11), pg_temp.n(2), now() - interval '1 second'),
  (pg_temp.n(12), pg_temp.n(2), null);
insert into auth.refresh_tokens (token, user_id, session_id, revoked) values
  ('a', pg_temp.n(2), pg_temp.n(10), false), ('b', pg_temp.n(2), pg_temp.n(11), false),
  ('c', pg_temp.n(2), pg_temp.n(12), true);
select results_eq($$select * from signed_in(pg_temp.n(2), pg_temp.n(10))$$,
  $$values ('active', false, 0)$$, 'a live sign-in');
select is_empty($$select * from signed_in(pg_temp.n(1), pg_temp.n(10))$$, 'not with the session of another');
select is_empty($$select * from signed_in(pg_temp.n(2), pg_temp.n(11))$$, 'not after its end');
select is_empty($$select * from signed_in(pg_temp.n(2), pg_temp.n(12))$$, 'not when its tokens were taken away');
update auth.sessions set refresh_token_hmac_key = 'key' where id = pg_temp.n(12);
select isnt_empty($$select * from signed_in(pg_temp.n(2), pg_temp.n(12))$$, 'newer sessions have a key instead');

-- Counting
select is((select max(take_turn('test', 3, '1 minute')) from generate_series(1, 3)), 0, 'three of three may go on');
select is(take_turn('test', 3, '1 minute'), 60, 'the fourth waits a minute');
select is(take_turn('other', 3, '1 minute'), 0, 'another key does not');
update rate_limits set window_start = now() - interval '1 minute' where key = 'test';
select is(take_turn('test', 3, '1 minute'), 0, 'and after a minute it starts again');

select * from finish();
rollback;
