-- Products, facts and scans: private items stay private, labels follow from the source.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);
delete from auth.users;
truncate public.users, public.shops, public.products, public.rate_limits cascade;

create function pg_temp.n(n int) returns uuid language sql immutable
  as $$select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid$$;
insert into users (id, email) values (pg_temp.n(1), 'asha@example.com'), (pg_temp.n(2), 'ravi@example.com');
insert into products (id, product_group, name, brand, visibility) values
  (pg_temp.n(20), 'kitchen', 'Induction Pan 24 cm', 'Hawk', 'public'),
  (pg_temp.n(21), 'kitchen', 'Induction Pan 28 cm', 'Hawk', 'public'),
  (pg_temp.n(22), 'kitchen', 'Induction Pan 24 cm', 'Hawk', 'private'),
  (pg_temp.n(23), 'decor', 'Induction Pan 24 cm', 'Hawk', 'public'),
  (pg_temp.n(24), 'furniture', 'Cane Sofa', 'Asha', 'public');
insert into product_variants (id, product_id) select pg_temp.n(n + 10), pg_temp.n(n) from generate_series(20, 24) n;

-- Barcodes
prepare a_code(text, text) as insert into product_identifiers (variant_id, scheme, value) values (pg_temp.n(30), $1, $2);
select lives_ok($$execute a_code('gtin', '08901030865275')$$, 'a barcode in its one form');
select throws_ok($$execute a_code('gtin', '08901030865275')$$, '23505', null, 'names one product');
select throws_ok($$execute a_code('gtin', '8901030865275')$$, '23514', null, 'another form is refused');
select throws_ok($$execute a_code('gtin', '02000000000008')$$, '23514', null, 'so is one that shops make up');
select lives_ok($$execute a_code('model_number', 'HK-24')$$, 'a model number is free text');

-- Look-alikes
select is((select array_agg(m) from match_products('kitchen', 'hawk', 'hk-24', null) m), array[pg_temp.n(30)],
  'the same brand and model number');
select is((select array_agg(m) from match_products('furniture', 'Other', 'HK-24', null) m), null,
  'a model number of another brand is no match');
select is((select array_agg(m) from match_products('kitchen', 'Hawk', 'HK-24', 'Induction Pan 28 cm') m),
  array[pg_temp.n(30), pg_temp.n(31)], 'the exact model first, then names alike, never private ones or other groups');
select is((select count(*)::int from match_products('kitchen', null, null, 'Cane Sofa')), 0, 'nothing alike');
select is((select count(*)::int from match_products('kitchen', null, null, null)), 0, 'nothing read');
insert into products (id, product_group, name, brand, visibility)
  select pg_temp.n(n), 'kitchen', 'Induction Pan', 'Hawk', 'public' from generate_series(100, 109) n;
insert into product_variants (product_id) select pg_temp.n(n) from generate_series(100, 109) n;
select is((select count(*)::int from match_products('kitchen', 'Hawk', null, 'Induction Pan')), 5, 'five at most');

-- Any Item
insert into media_assets (id, owner_user_id, kind, storage_key, mime_type, status) values
  (pg_temp.n(50), pg_temp.n(1), 'product', 'a', 'image/jpeg', 'ready'),
  (pg_temp.n(51), pg_temp.n(1), 'product', 'b', 'image/jpeg', 'pending'),
  (pg_temp.n(52), pg_temp.n(2), 'product', 'c', 'image/jpeg', 'ready');
create function pg_temp.item(photo int) returns jsonb language sql as $$select jsonb_build_object(
  'name', 'Old trunk', 'group', 'furniture', 'pricePaise', 150000,
  'photos', jsonb_build_array(jsonb_build_object('mediaId', pg_temp.n(photo), 'view', 'front')),
  'facts', '[{"key":"width_mm","value":900,"unit":"mm","source":"user_tape"},
    {"key":"height_mm","value":500,"unit":"mm","source":"user_typed"},
    {"key":"depth_mm","value":450,"unit":"mm","source":"phone_scan"},
    {"key":"material","value":"tin","unit":null,"source":"ai"}]'::jsonb)$$;
select throws_ok('select save_item(pg_temp.n(1), pg_temp.n(90), pg_temp.item(52))', 'PH004', null, 'not with the photo of another');
select throws_ok('select save_item(pg_temp.n(1), pg_temp.n(90), pg_temp.item(51))', 'PH004', null, 'or one that is not ready');
create temp table mine as select save_item(pg_temp.n(1), pg_temp.n(90), pg_temp.item(50)) as id;
select is(save_item(pg_temp.n(1), pg_temp.n(90), pg_temp.item(50)), (select id from mine), 'asked twice, saved once');
select is((select count(*)::int || ' ' || min(method || ' ' || status || ' ' || price_seen_paise)
  from scans where user_id = pg_temp.n(1)), '1 manual confirmed 150000', 'and kept once in the history');
select is((select visibility from products where id = (select id from mine)), 'private', 'only they see it');
select is((select string_agg(fact_key || ' ' || trust, ', ' order by fact_key) from product_facts
  where product_id = (select id from mine)),
  'depth_mm estimated, height_mm estimated, material estimated, width_mm measured', 'the label follows from the source');

-- Correcting facts
select save_facts(pg_temp.n(1), (select id from mine),
  '[{"key":"height_mm","value":510,"unit":"mm","source":"user_tape"},{"key":"material","value":null,"unit":null,"source":"user_typed"}]');
select is((select string_agg(fact_key || ' ' || value_number || ' ' || trust, ', ' order by fact_key) from product_facts
  where product_id = (select id from mine) and replaced_at is null),
  'depth_mm 450 estimated, height_mm 510 measured, width_mm 900 measured', 'a new value replaces, and an empty one removes');
select is((select count(*)::int from product_facts where product_id = (select id from mine) and replaced_at is not null), 2,
  'the old ones stay as history');
select throws_ok($$select save_facts(pg_temp.n(2), (select id from mine), '[]')$$, 'PH004', null, 'not by another person');
select throws_ok($$select save_facts(pg_temp.n(1), pg_temp.n(20), '[]')$$, 'PH004', null, 'and not on a public product');
update products set visibility = 'blocked' where id = (select id from mine);
select throws_ok($$select save_facts(pg_temp.n(1), (select id from mine), '[]')$$, 'PH004', null, 'or a blocked one');

-- Scans
create temp table a_scan as select start_scan(pg_temp.n(1), pg_temp.n(91), '{"method":"barcode","code":"1"}', null) as id;
select is(start_scan(pg_temp.n(1), pg_temp.n(91), '{"method":"barcode","code":"1"}', null), (select id from a_scan), 'the same scan again is one scan');
select throws_ok($$select start_scan(pg_temp.n(1), pg_temp.n(91), '{"method":"barcode","code":"2"}', null)$$, 'PH003', null, 'another scan needs another key');
select throws_ok($$select confirm_scan_with_item(pg_temp.n(1), (select id from a_scan), pg_temp.item(50))$$, 'PH002', null, 'a scan still matching has no answer yet');
update scans set status = 'no_match' where id = (select id from a_scan);
select throws_ok($$select confirm_scan_with_item(pg_temp.n(2), (select id from a_scan), pg_temp.item(52))$$, 'PH002', null, 'nobody ends the scan of another');
select lives_ok($$select confirm_scan_with_item(pg_temp.n(1), (select id from a_scan), pg_temp.item(50))$$, 'nothing found, so they add it');
select throws_ok($$select confirm_scan_with_item(pg_temp.n(1), (select id from a_scan), pg_temp.item(50))$$, 'PH002', null, 'once');

select * from finish();
rollback;
