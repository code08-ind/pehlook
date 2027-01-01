-- Credits: balances follow their entries, free ones start again each month, paid ones never end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);
delete from auth.users;
truncate public.users, public.shops, public.products, public.rate_limits, public.app_settings cascade;
delete from pgmq.q_preview_free;
delete from pgmq.q_preview_paid;

create function pg_temp.n(n int) returns uuid language sql immutable
  as $$select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid$$;
insert into users (id, email) values (pg_temp.n(1), 'asha@example.com'), (pg_temp.n(2), 'ravi@example.com');
select give_consent(pg_temp.n(u), 'preview_processing', '1') from generate_series(1, 2) u;
insert into products (id, product_group, name, visibility) values
  (pg_temp.n(20), 'wearable', 'Glasses', 'public'), (pg_temp.n(21), 'wearable', 'Bag', 'public');
insert into product_variants (id, product_id) values (pg_temp.n(30), pg_temp.n(20)), (pg_temp.n(31), pg_temp.n(21));
insert into media_assets (id, owner_user_id, kind, storage_key, mime_type, status) values
  (pg_temp.n(50), pg_temp.n(1), 'person', 'kept/a', 'image/jpeg', 'ready');
create function pg_temp.ask(key int, tag text default null, variant int default 30) returns uuid language sql as $$
  select start_preview(pg_temp.n(1), pg_temp.n(key), jsonb_strip_nulls(jsonb_build_object('kind', 'person',
    'subjectMediaId', pg_temp.n(50), 'sponsorTag', tag, 'items',
    jsonb_build_array(jsonb_build_object('variantId', pg_temp.n(variant))))))$$;
create function pg_temp.left_() returns text language sql as $$
  select (c ->> 'freeLeft') || ' free ' || (c ->> 'paidLeft') || ' paid' from read_credits(pg_temp.n(1)) c$$;
create function pg_temp.buy(n int) returns void language sql as $$
  insert into credit_entries (account_id, change, bucket, reason)
  select id, n, 'paid', 'pack_purchase' from credit_accounts where user_id = pg_temp.n(1)$$;
create function pg_temp.last_month() returns void language sql as $$
  update credit_entries set external_reference = external_reference || ':old' where reason = 'monthly_free';
  update credit_accounts set free_month = free_month - interval '1 month' where user_id = pg_temp.n(1)$$;

-- The month
select is(pg_temp.left_(), '5 free 0 paid', 'five free ones at first');
select is(pg_temp.left_(), '5 free 0 paid', 'given once, however often it is asked');
select is((select count(*)::int from credit_entries), 1, 'with one entry');
select is((select (c ->> 'freeResetsAt')::timestamptz at time zone 'Asia/Kolkata' from read_credits(pg_temp.n(1)) c),
  date_trunc('month', now() at time zone 'Asia/Kolkata') + interval '1 month', 'until the first midnight of next month in India');

-- Free first, then paid
select pg_temp.buy(2);
create temp table made as select pg_temp.ask(100) as id;
select is(pg_temp.left_(), '4 free 2 paid', 'a free one is used first');
select is(pg_temp.ask(100), (select id from made), 'a double tap');
select is(pg_temp.left_(), '4 free 2 paid', 'takes one credit');
select is((select count(*)::int from pgmq.q_preview_free), 1, 'free ones wait in their own queue');
select pg_temp.ask(k) from generate_series(101, 104) k;
create temp table bought as select pg_temp.ask(105) as id;
select is(pg_temp.left_(), '0 free 1 paid', 'then a paid one');
select is((select count(*)::int from pgmq.q_preview_paid), 1, 'which goes to the faster queue');
select pg_temp.ask(106);
select throws_ok('select pg_temp.ask(107)', 'PH007', null, 'with none left there is no preview');
select is((select count(*)::int from previews), 7, 'nothing of it is saved');
select pg_temp.buy(1);
select lives_ok('select pg_temp.ask(107)', 'and the same request works after buying');

-- Given back
update previews set status = 'cancelled' where id = (select id from bought);
select is(pg_temp.left_(), '0 free 1 paid', 'a cancelled paid one is paid again');
update previews set status = 'failed' where id = (select id from made);
select is(pg_temp.left_(), '1 free 1 paid', 'a failed free one is free again');
update previews set status = 'ready', completed_at = now(), quality_rules_version = '1'
  where id = (select preview_id from credit_entries where reason = 'preview_reserve' order by created_at offset 1 limit 1);
select is(pg_temp.left_(), '1 free 1 paid', 'a finished one is not given back');
select withdraw_consent(pg_temp.n(1), 'preview_processing');
select is(pg_temp.left_(), '4 free 3 paid', 'withdrawing gives back all that were waiting');
select give_consent(pg_temp.n(1), 'preview_processing', '1');
select is((select count(*)::int from credit_mismatches()), 0, 'the balances are the sum of their entries');

-- A new month
create temp table late as select pg_temp.ask(108) as id;
select pg_temp.last_month();
select is(pg_temp.left_(), '5 free 3 paid', 'free ones start again, paid ones are not touched');
select is((select string_agg(change || ' ' || bucket, ', ') from credit_entries where reason = 'expiry'), '-3 free', 'unused free ones end');
select pg_temp.last_month();
update previews set status = 'declined', decline_reason = 'NOT_ACCURATE' where id = (select id from late);
select is(pg_temp.left_(), '6 free 3 paid', 'a free one from last month comes back in this month');
update app_settings set value = '7' where key = 'free_previews_per_month';
insert into app_settings (key, value) values ('free_previews_per_month', '7');
select pg_temp.last_month();
select is(pg_temp.left_(), '7 free 3 paid', 'the number can be changed without new code');

-- A shop pays
insert into shops (id, name, status) values (pg_temp.n(10), 'Asha Opticals', 'verified');
insert into offers (id, variant_id, shop_id) values (pg_temp.n(40), pg_temp.n(30), pg_temp.n(10));
insert into qr_tags (code, offer_id) values ('SHOPTAG23456', pg_temp.n(40));
insert into credit_accounts (id, shop_id) values (pg_temp.n(80), pg_temp.n(10));
insert into credit_entries (account_id, change, bucket, reason) values (pg_temp.n(80), 1, 'free', 'plan_allowance');
create function pg_temp.shop_left() returns int language sql as $$select free_balance from credit_accounts where id = pg_temp.n(80)$$;
select pg_temp.ask(109, 'SHOPTAG23456');
select is(pg_temp.left_() || ', shop ' || pg_temp.shop_left(), '6 free 3 paid, shop 1', 'a shop without a plan pays nothing');
insert into shop_subscriptions (shop_id, plan, status, included_previews, period_start, period_end)
  values (pg_temp.n(10), 'starter', 'active', 50, now() - interval '1 day', now() + interval '1 day');
select pg_temp.ask(110, 'SHOPTAG23456', 31);
select is(pg_temp.left_() || ', shop ' || pg_temp.shop_left(), '5 free 3 paid, shop 1', 'nor for an item that is not on its tag');
create temp table sponsored as select pg_temp.ask(111, 'SHOPTAG23456') as id;
select is(pg_temp.left_() || ', shop ' || pg_temp.shop_left(), '5 free 3 paid, shop 0', 'with a plan it pays');
select is((select sponsor_shop_id from previews where id = (select id from sponsored)), pg_temp.n(10), 'and the preview says so');
select pg_temp.ask(112, 'SHOPTAG23456');
select is(pg_temp.left_() || ', shop ' || pg_temp.shop_left(), '4 free 3 paid, shop 0', 'when its plan is used up, the person pays');
update previews set status = 'cancelled' where id = (select id from sponsored);
select is(pg_temp.left_() || ', shop ' || pg_temp.shop_left(), '4 free 3 paid, shop 1', 'and the shop gets back what it paid');

-- Entries are history
select throws_ok($$update credit_entries set change = 100 where reason = 'monthly_free'$$, 'PH002', null, 'an entry never changes');
select lives_ok($$delete from previews where id = (select id from sponsored)$$, 'a deleted preview leaves its entries');
select is((select count(*)::int from credit_mismatches()), 0, 'and every balance still agrees');
update credit_accounts set paid_balance = 99 where user_id = pg_temp.n(1);
select is((select paid_off::int from credit_mismatches()), 96, 'a balance changed by hand is found');

select * from finish();
rollback;
