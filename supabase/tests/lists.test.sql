-- Lists, totals, the Honest No, and things people own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);
delete from auth.users;
truncate public.users, public.shops, public.products, public.rate_limits, public.app_settings cascade;

create function pg_temp.n(n int) returns uuid language sql immutable
  as $$select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid$$;
insert into users (id, email) values (pg_temp.n(1), 'asha@example.com'), (pg_temp.n(2), 'ravi@example.com');
insert into shops (id, name, status) values (pg_temp.n(10), 'Asha Furniture', 'verified');
insert into products (id, product_group, name, visibility, created_by_user_id) values
  (pg_temp.n(20), 'furniture', 'Cane Sofa', 'public', null),
  (pg_temp.n(21), 'kitchen', 'Steel Kadhai', 'public', null),
  (pg_temp.n(22), 'decor', 'Ravi''s lamp', 'private', pg_temp.n(2)),
  (pg_temp.n(23), 'decor', 'Brass Lamp', 'public', null);
insert into product_variants (id, product_id) select pg_temp.n(n + 10), pg_temp.n(n) from generate_series(20, 23) n;
insert into offers (id, variant_id, shop_id, price_paise) values
  (pg_temp.n(40), pg_temp.n(30), pg_temp.n(10), 3000000), (pg_temp.n(41), pg_temp.n(31), pg_temp.n(10), null);
insert into scans (user_id, method, status, variant_id, offer_id, price_seen_paise, scanned_at) values
  (pg_temp.n(1), 'qr', 'confirmed', pg_temp.n(30), pg_temp.n(40), 2800000, now() - interval '1 day'),
  (pg_temp.n(1), 'manual', 'confirmed', pg_temp.n(31), null, 90000, now() - interval '2 days'),
  (pg_temp.n(1), 'manual', 'confirmed', pg_temp.n(31), null, 80000, now() - interval '1 day'),
  (pg_temp.n(2), 'manual', 'confirmed', pg_temp.n(33), null, 11100, now());
select give_consent(pg_temp.n(u), 'preview_processing', '1') from generate_series(1, 2) u;
insert into previews (id, user_id, kind) values (pg_temp.n(60), pg_temp.n(1), 'space'), (pg_temp.n(61), pg_temp.n(2), 'space');

create temp table made as select
  create_list(pg_temp.n(1), pg_temp.n(100), '{"name": "Home", "kind": "shortlist", "budgetPaise": 3000000}') as id;
create function pg_temp.l() returns uuid language sql as $$select id from made$$;
create function pg_temp.put(variant int, item jsonb default '{}', who int default 1) returns void language sql as $$
  select put_list_item(pg_temp.n(who), pg_temp.l(), pg_temp.n(variant), item)$$;
create function pg_temp.total() returns text language sql as $$
  select (t ->> 'items') || ' items, ' || (t ->> 'totalPaise') || ', ' || (t ->> 'withoutPrice') || ' unknown'
  from (select list_totals(pg_temp.n(1), array[pg_temp.l()]) -> pg_temp.l()::text as t) x$$;
create function pg_temp.codes() returns text language sql as $$
  select string_agg((d ->> 'code') || ' ' || right(d ->> 'variantId', 2), ', ')
  from jsonb_array_elements(list_doubts(pg_temp.n(1), pg_temp.l())) d$$;

-- Lists
select is(create_list(pg_temp.n(1), pg_temp.n(100), '{"name": "Home", "kind": "shortlist", "budgetPaise": 3000000}'),
  pg_temp.l(), 'a double tap makes one list');
select is(list_totals(pg_temp.n(1), array[pg_temp.l()]), '{}', 'an empty list has no total');
select pg_temp.put(30);
select is(pg_temp.total(), '1 items, 3000000, 0 unknown', 'the shop''s price now, not the one seen');
select is((select offer_id from list_items), pg_temp.n(40), 'with the offer it was scanned from');
insert into scans (user_id, method, status, variant_id) values (pg_temp.n(1), 'barcode', 'confirmed', pg_temp.n(30));
delete from list_items;
select pg_temp.put(30);
select is((select offer_id from list_items), pg_temp.n(40), 'also when its barcode was scanned later');
select pg_temp.put(31);
select is(pg_temp.total(), '2 items, 3080000, 0 unknown', 'without an offer, the last price seen');
select pg_temp.put(33);
select is(pg_temp.total(), '3 items, 3080000, 1 unknown', 'an unknown price is said, and another person''s is not used');
select pg_temp.put(33);
select is(pg_temp.total(), '3 items, 3080000, 1 unknown', 'adding again changes nothing');
select pg_temp.put(33, '{"state": "rejected"}');
select is(pg_temp.total(), '3 items, 3080000, 0 unknown', 'what is rejected is not counted');
select pg_temp.put(31, '{"state": "bought", "section": "Kitchen"}');
select ok((select bought_at is not null and section = 'Kitchen' from list_items where variant_id = pg_temp.n(31)), 'bought, with its time');
select is(pg_temp.total(), '3 items, 3080000, 0 unknown', 'what is bought still counts');
select pg_temp.put(31, '{"state": "considering"}');
select ok((select bought_at is null and section = 'Kitchen' from list_items where variant_id = pg_temp.n(31)), 'only what is named changes');
update offers set archived_at = now() where id = pg_temp.n(40);
select is(pg_temp.total(), '3 items, 2880000, 0 unknown', 'an offer that ended gives way to the price seen');
update offers set archived_at = null where id = pg_temp.n(40);
select pg_temp.put(30, '{"previewId": "00000000-0000-0000-0000-000000000060"}');
select is((select preview_id from list_items where variant_id = pg_temp.n(30)), pg_temp.n(60), 'with their own preview');

select throws_ok($$select pg_temp.put(30, '{"previewId": "00000000-0000-0000-0000-000000000061"}')$$, 'PH004', null, 'not another person''s preview');
select throws_ok($$select pg_temp.put(30, '{"offerId": "00000000-0000-0000-0000-000000000041"}')$$, 'PH004', null, 'not the offer of another item');
select throws_ok('select pg_temp.put(32)', 'PH004', null, 'not another person''s private item');
select throws_ok($$select pg_temp.put(31, '{}', 2)$$, 'PH004', null, 'not in another person''s list');
select is(list_totals(pg_temp.n(2), array[pg_temp.l()]), '{}', 'whose total is not shown either');
select is(list_doubts(pg_temp.n(2), pg_temp.l()), '[]', 'nor its warnings');

-- Honest No
select is(pg_temp.codes(), null, 'no reason, no warning');
select save_owned_item(pg_temp.n(2), pg_temp.n(110), null, '{"name": "Cane Sofa", "group": "furniture"}');
select is(pg_temp.codes(), null, 'what others own does not matter');
create temp table sofa as select
  save_owned_item(pg_temp.n(1), pg_temp.n(111), null, '{"name": "Cane sofa, old", "group": "furniture"}') as id;
select is(pg_temp.codes(), 'ALREADY_OWNED 30', 'something like it is at home');
select is(list_doubts(pg_temp.n(1), pg_temp.l()) -> 0 -> 'ownedItem' ->> 'name', 'Cane sofa, old', 'and it says what');
update owned_items set deleted_at = now() where id = (select id from sofa);
select is(pg_temp.codes(), null, 'until it is gone');
insert into checks (user_id, kind, variant_id, verdict, weakest_trust, margin_mm, inputs, result, rules_version, created_at) values
  (pg_temp.n(1), 'fit', pg_temp.n(30), 'no', 'measured', -40, '{}', '{}', '1', now() - interval '2 hours'),
  (pg_temp.n(1), 'route', pg_temp.n(31), 'unsure', 'estimated', null, '{}', '{}', '1', now()),
  (pg_temp.n(2), 'fit', pg_temp.n(31), 'no', 'measured', -40, '{}', '{}', '1', now());
select is(pg_temp.codes(), 'DOES_NOT_FIT 30', 'a check that said no; unsure is not a no');
insert into checks (user_id, kind, variant_id, verdict, weakest_trust, margin_mm, inputs, result, rules_version)
  values (pg_temp.n(1), 'fit', pg_temp.n(30), 'yes', 'measured', 20, '{}', '{}', '1');
select is(pg_temp.codes(), null, 'a later check replaces it');
update checks set created_at = now() - interval '3 hours' where verdict = 'yes';
select pg_temp.put(30, '{"state": "bought"}');
select is(pg_temp.codes(), null, 'what is bought is no longer doubted');

-- Limits
insert into product_variants (id, product_id, label) select pg_temp.n(1000 + k), pg_temp.n(21), k::text from generate_series(1, 98) k;
select pg_temp.put(1000 + k) from generate_series(1, 97) k;
select throws_ok('select pg_temp.put(1098)', 'PH002', null, 'a list holds 100 items');
select lives_ok('select pg_temp.put(1097)', 'and a full one can still be changed');
select create_list(pg_temp.n(1), pg_temp.n(2000 + k), '{"name": "x", "kind": "favourites"}') from generate_series(1, 99) k;
select throws_ok($$select create_list(pg_temp.n(1), pg_temp.n(3000), '{"name": "x", "kind": "favourites"}')$$, 'PH002', null, 'a person has 100 lists');

-- Owned things
insert into media_assets (id, owner_user_id, kind, storage_key, mime_type, status) values
  (pg_temp.n(50), pg_temp.n(1), 'document', 'kept/a', 'image/jpeg', 'ready'),
  (pg_temp.n(51), pg_temp.n(2), 'document', 'kept/b', 'image/jpeg', 'ready');
create function pg_temp.own(item jsonb, which uuid default null) returns uuid language sql as $$
  select save_owned_item(pg_temp.n(1), case when which is null then gen_random_uuid() end, which, item)$$;
create temp table fan as select pg_temp.own('{"name": "Fan", "group": "appliance", "purchasedOn": "2026-10-20",
  "billMediaId": "00000000-0000-0000-0000-000000000050", "facts": [{"key": "width_mm", "value": 1200, "unit": "mm", "source": "user_tape"}]}') as id;
select is((select facts -> 'width_mm' ->> 'trust' from owned_items where id = (select id from fan)), trust_of('user_tape')::text, 'the database decides the trust');
select pg_temp.own('{"warrantyEndsOn": "2028-10-20", "facts": [{"key": "width_mm", "value": null, "source": "user_tape"}]}', (select id from fan));
select is((select name || facts::text || warranty_ends_on from owned_items where id = (select id from fan)), 'Fan{}2028-10-20', 'only what is named changes');
select throws_ok($$select pg_temp.own('{"warrantyEndsOn": "2026-10-19"}', (select id from fan))$$, 'PH006', null, 'a warranty ends after it began');
select throws_ok($$select pg_temp.own('{"billMediaId": "00000000-0000-0000-0000-000000000051"}', (select id from fan))$$, 'PH004', null, 'not another person''s bill');
select throws_ok($$select pg_temp.own('{"photoMediaId": "00000000-0000-0000-0000-000000000050"}', (select id from fan))$$, 'PH004', null, 'nor a bill as the photo');
select throws_ok($$select pg_temp.own('{"variantId": "00000000-0000-0000-0000-000000000032"}', (select id from fan))$$, 'PH004', null, 'nor another person''s private item');
select throws_ok($$select save_owned_item(pg_temp.n(2), null, (select id from fan), '{"name": "Mine"}')$$, 'PH004', null, 'and only their own things');

select * from finish();
rollback;
