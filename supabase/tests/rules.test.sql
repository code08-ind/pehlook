-- The rules in docs/05-Database-Design.md section 11: each has something it refuses, and
-- something close to it that is allowed.
begin;
create extension if not exists pgtap with schema extensions;
select plan(55);
-- Whoever other tests left behind is gone until the rollback.
delete from auth.users;
truncate public.users, public.shops, public.products, public.rate_limits cascade;

-- Short names for the people and things below.
create function pg_temp.n(n int) returns uuid language sql immutable
  as $$select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid$$;

insert into users (id, email) values (pg_temp.n(1), 'asha@example.com'), (pg_temp.n(2), 'ravi@example.com');
insert into shops (id, name) values (pg_temp.n(10), 'Asha Furniture');
insert into products (id, product_group, name) values
  (pg_temp.n(20), 'furniture', 'Cane Sofa'), (pg_temp.n(21), 'decor', 'Lamp');
insert into product_variants (id, product_id) values (pg_temp.n(30), pg_temp.n(20)), (pg_temp.n(31), pg_temp.n(21));
insert into spaces (id, user_id, kind, name) values (pg_temp.n(40), pg_temp.n(1), 'room', 'Hall');
insert into consents (user_id, purpose, policy_version) values (pg_temp.n(1), 'preview_processing', '1');
insert into previews (id, user_id, kind) values
  (pg_temp.n(50), pg_temp.n(1), 'space'), (pg_temp.n(51), pg_temp.n(1), 'space');

-- No yes from weak evidence -------------------------------------------------------------------------
prepare a_check(text, check_verdict, trust_label) as
  insert into checks (user_id, kind, verdict, weakest_trust, inputs, result, rules_version)
  values (pg_temp.n(1), $1, $2, $3, '{}', '{}', 'test');
select lives_ok($$execute a_check('fit', 'yes', 'measured')$$, 'yes from a measured fact');
select lives_ok($$execute a_check('fit', 'yes', 'confirmed')$$, 'yes from a confirmed fact');
select throws_ok($$execute a_check('fit', 'yes', 'estimated')$$, '23514', null, 'no yes from an estimate');
select throws_ok($$execute a_check('fit', 'yes', 'unknown')$$, '23514', null, 'no yes from an unknown fact');
select lives_ok($$execute a_check('fit', 'unsure', 'estimated')$$, 'unsure from an estimate');
select lives_ok($$execute a_check('safety', null, 'confirmed')$$, 'a safety check without an answer');
select throws_ok($$execute a_check('safety', 'yes', 'confirmed')$$, '23514', null, 'a safety check never says yes');
select throws_ok($$execute a_check('safety', 'no', 'confirmed')$$, '23514', null, 'or no');

-- AI, phone scans and typed numbers can't claim to be exact -------------------------------------------
prepare a_fact(text, trust_label) as
  insert into product_facts (product_id, fact_key, value_number, unit, source, trust)
  values (pg_temp.n(20), 'width_mm', 2100, 'mm', $1, $2);
select lives_ok($$execute a_fact('maker', 'confirmed')$$, 'the maker can confirm');
select lives_ok($$execute a_fact('ai', 'estimated')$$, 'AI can estimate');
select throws_ok($$execute a_fact('ai', 'confirmed')$$, '23514', null, 'AI cannot confirm');
select throws_ok($$execute a_fact('phone_scan', 'measured')$$, '23514', null, 'a scan is not a measurement');
select throws_ok($$execute a_fact('user_typed', 'confirmed')$$, '23514', null, 'a typed number is not confirmed');
select throws_ok(
  $$insert into product_facts (product_id, fact_key, source, trust) values (pg_temp.n(20), 'material', 'maker', 'confirmed')$$,
  '23514', null, 'a fact without a value is unknown');

prepare a_measure(text, text, trust_label) as
  insert into space_measurements (space_id, measure_key, value_mm, tolerance_mm, method, trust)
  values (pg_temp.n(40), $1, 3000, 5, $2, $3);
select lives_ok($$execute a_measure('a', 'tape', 'measured')$$, 'a tape measures');
select lives_ok($$execute a_measure('b', 'phone_scan', 'estimated')$$, 'a scan estimates');
select throws_ok($$execute a_measure('c', 'phone_scan', 'measured')$$, '23514', null, 'a scan does not measure');
select throws_ok($$execute a_measure('d', 'phone_scan', 'confirmed')$$, '23514', null, 'or confirm');
select throws_ok($$execute a_measure('e', 'typed', 'confirmed')$$, '23514', null, 'a typed number does not confirm');

prepare a_door(smallint, text, trust_label) as
  insert into route_segments (space_id, position, kind, width_mm, tolerance_mm, method, trust)
  values (pg_temp.n(40), $1, 'door', 800, 5, $2, $3);
select lives_ok($$execute a_door(0::smallint, 'tape', 'measured')$$, 'a door measured by tape');
select throws_ok($$execute a_door(1::smallint, 'phone_scan', 'confirmed')$$, '23514', null, 'a scanned door is an estimate');
select throws_ok($$execute a_door(0::smallint, 'tape', 'measured')$$, '23505', null, 'one part of the way in each place');
select throws_ok(
  $$insert into route_segments (space_id, position, kind, width_mm, tolerance_mm, method, trust)
    values (pg_temp.n(40), 2, 'turn', 900, 5, 'tape', 'measured')$$,
  '23514', null, 'a turn needs both widths');
select throws_ok(
  $$insert into route_segments (space_id, position, kind, width_mm, height_mm, tolerance_mm, method, trust)
    values (pg_temp.n(40), 3, 'lift', 900, 2000, 5, 'tape', 'measured')$$,
  '23514', null, 'a lift needs its depth');

-- Polls ----------------------------------------------------------------------------------------------
prepare a_poll(int, interval) as
  insert into polls (id, user_id, question, token_hash, expires_at)
  values (pg_temp.n($1), pg_temp.n(1), 'Which one?', decode(lpad($1::text, 4, '0'), 'hex'), now() + $2);
select lives_ok($$execute a_poll(60, '7 days')$$, 'a poll of 7 days');
select lives_ok($$execute a_poll(61, '1 day')$$, 'a second poll');
select throws_ok($$execute a_poll(62, '7 days 1 second')$$, '23514', null, 'not longer than 7 days');
select throws_ok($$execute a_poll(63, '-1 second')$$, '23514', null, 'not already over');

insert into poll_options (id, poll_id, preview_id, position) values
  (pg_temp.n(70), pg_temp.n(60), pg_temp.n(50), 0), (pg_temp.n(71), pg_temp.n(60), pg_temp.n(51), 1),
  (pg_temp.n(72), pg_temp.n(61), pg_temp.n(50), 0);
prepare a_vote(int, int, text) as
  insert into poll_votes (poll_id, option_id, voter_name, voter_key_hash)
  values (pg_temp.n($1), pg_temp.n($2), 'Meera', $3::bytea);
select lives_ok($$execute a_vote(60, 70, 'meera')$$, 'a vote');
select throws_ok($$execute a_vote(60, 71, 'meera')$$, '23505', null, 'one vote for each person');
select lives_ok($$execute a_vote(61, 72, 'meera')$$, 'the same person in another poll');
select throws_ok($$execute a_vote(60, 72, 'ravi')$$, '23503', null, 'not for an option of another poll');

-- Credits --------------------------------------------------------------------------------------------
insert into credit_accounts (id, user_id, free_balance, paid_balance) values (pg_temp.n(80), pg_temp.n(1), 1, 1);
select throws_ok($$update credit_accounts set free_balance = -1$$, '23514', null, 'the free balance stops at zero');
select throws_ok($$update credit_accounts set paid_balance = -1$$, '23514', null, 'the paid balance too');
select throws_ok(
  $$insert into credit_accounts (user_id, shop_id) values (pg_temp.n(2), pg_temp.n(10))$$,
  '23514', null, 'an account has one owner');
prepare an_entry(int, text, text, int) as
  insert into credit_entries (account_id, change, bucket, reason, preview_id)
  values (pg_temp.n(80), $1, $2, $3, pg_temp.n($4));
select lives_ok($$execute an_entry(-1, 'free', 'preview_reserve', 50)$$, 'a preview takes a credit');
select throws_ok($$execute an_entry(-1, 'paid', 'preview_reserve', 50)$$, '23505', null, 'only once, from either balance');
select lives_ok($$execute an_entry(1, 'free', 'preview_return', 50)$$, 'and gives it back');
select throws_ok($$execute an_entry(1, 'free', 'preview_return', 50)$$, '23505', null, 'only once');
select throws_ok($$execute an_entry(1, 'free', 'preview_reserve', 51)$$, '23514', null, 'taking never adds');
select throws_ok($$execute an_entry(-1, 'free', 'preview_return', 51)$$, '23514', null, 'giving back never takes');
select throws_ok($$execute an_entry(-1, 'paid', 'expiry', null)$$, '23514', null, 'paid previews never expire');
select lives_ok($$execute an_entry(-1, 'free', 'expiry', null)$$, 'free previews do');
select throws_ok($$execute an_entry(5, 'free', 'pack_purchase', null)$$, '23514', null, 'a pack is never free credit');

-- Accuracy scores, consent and previews ----------------------------------------------------------------
prepare a_score(text, int) as
  insert into accuracy_scores (scope, scope_key, sample_size, match_rate, is_public) values ('group', $1, $2, 0.9, true);
select throws_ok($$execute a_score('sofa', 19)$$, '23514', null, '19 answers stay private');
select lives_ok($$execute a_score('sofa', 20)$$, '20 answers can be shown');

prepare a_consent as
  insert into consents (user_id, purpose, policy_version) values (pg_temp.n(1), 'marketing', '1');
select lives_ok('a_consent', 'consent is given');
select throws_ok('a_consent', '23505', null, 'one active consent for each purpose');
update consents set withdrawn_at = now() where purpose = 'marketing';
select lives_ok('a_consent', 'and can be given again after it was withdrawn');

select throws_ok($$update previews set status = 'ready' where id = pg_temp.n(50)$$, '23514', null,
  'a ready preview names the rules it passed');
select throws_ok($$update previews set status = 'declined' where id = pg_temp.n(50)$$, '23514', null,
  'a declined preview says why');
select throws_ok(
  $$insert into preview_attempts (preview_id, attempt_number, method, provider, model)
    values (pg_temp.n(50), 4, 'place', 'x', 'x')$$, '23514', null, 'no fourth attempt');
select throws_ok(
  $$insert into media_assets (owner_user_id, owner_shop_id, kind, storage_key, mime_type)
    values (pg_temp.n(1), pg_temp.n(10), 'space', 'a', 'image/jpeg')$$, '23514', null, 'a photo has one owner');
select throws_ok(
  $$insert into product_facts (product_id, variant_id, fact_key, value_number, source, trust)
    values (pg_temp.n(20), pg_temp.n(31), 'width_mm', 1, 'maker', 'confirmed')$$,
  '23503', null, 'a fact belongs to a version of the same product');

-- Deleting a person takes everything of theirs ---------------------------------------------------------
delete from users where id = pg_temp.n(1);
select is(
  (select count(*)::int from spaces) + (select count(*)::int from previews) + (select count(*)::int from polls)
  + (select count(*)::int from poll_votes) + (select count(*)::int from checks) + (select count(*)::int from consents)
  + (select count(*)::int from credit_entries) + (select count(*)::int from route_segments),
  0, 'nothing of a deleted person is left');

select * from finish();
rollback;
