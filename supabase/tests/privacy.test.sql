-- Deletion and export: nothing of a person stays, and nothing of theirs is forgotten.
begin;
create extension if not exists pgtap with schema extensions;
select plan(49);
delete from auth.users;
truncate public.users, public.shops, public.products, public.rate_limits, public.app_settings,
  public.file_deletions, public.audit_events cascade;
delete from pgmq.q_preview_free;
delete from pgmq.q_preview_paid;

create function pg_temp.n(n int) returns uuid language sql immutable
  as $$select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid$$;

-- Two people through the real sign-in, and a row in every table that can belong to a person.
-- Everything Asha wrote has the word TRACE in it.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  (pg_temp.n(1), 'asha.TRACE@example.com', now(), '{"name": "TRACE Asha"}'),
  (pg_temp.n(2), 'ravi@example.com', now(), '{"name": "Ravi"}');
insert into auth.sessions (id, user_id) values (pg_temp.n(5), pg_temp.n(1)), (pg_temp.n(6), pg_temp.n(2));
insert into auth.identities (provider_id, user_id, identity_data, provider)
  values ('asha.TRACE@example.com', pg_temp.n(1), '{"email": "asha.TRACE@example.com"}', 'email');
insert into auth.audit_log_entries (instance_id, id, payload) values
  (pg_temp.n(0), pg_temp.n(7), jsonb_build_object('actor_id', pg_temp.n(1), 'actor_username', 'asha.trace@example.com')),
  (pg_temp.n(0), pg_temp.n(8), jsonb_build_object('actor_id', pg_temp.n(2), 'actor_username', 'ravi@example.com'));
update user_profiles set sizes = '{"shirt": "TRACE"}', height_mm = 1600 where user_id = pg_temp.n(1);
select give_consent(pg_temp.n(u), p, 'TRACE-1') from generate_series(1, 1) u, unnest(array['preview_processing', 'improve_accuracy']) p;
select give_consent(pg_temp.n(2), 'preview_processing', '1');
insert into shops (id, name, status) values (pg_temp.n(10), 'Shop', 'verified');
insert into shop_members (shop_id, user_id, role) values (pg_temp.n(10), pg_temp.n(1), 'staff');
insert into devices (user_id, platform, push_token) values (pg_temp.n(1), 'android', 'TRACE-push');
insert into media_assets (id, owner_user_id, kind, storage_key, mime_type, byte_size, status) values
  (pg_temp.n(50), pg_temp.n(1), 'person', 'kept/TRACE-person', 'image/jpeg', 1000, 'ready'),
  (pg_temp.n(51), pg_temp.n(1), 'space', 'kept/TRACE-space', 'image/jpeg', 1000, 'ready'),
  (pg_temp.n(52), pg_temp.n(1), 'product', 'new/TRACE-waiting', 'image/jpeg', 1000, 'pending'),
  (pg_temp.n(53), pg_temp.n(1), 'reality', 'kept/TRACE-reality', 'image/jpeg', 1000, 'ready'),
  (pg_temp.n(54), pg_temp.n(1), 'generated', 'made/TRACE-result', 'image/jpeg', 1000, 'ready'),
  (pg_temp.n(55), pg_temp.n(2), 'generated', 'made/together', 'image/jpeg', 1000, 'ready'),
  (pg_temp.n(56), pg_temp.n(2), 'person', 'kept/ravi', 'image/jpeg', 1000, 'ready');
insert into products (id, product_group, name, visibility, created_by_user_id) values
  (pg_temp.n(20), 'furniture', 'Sofa', 'public', null),
  (pg_temp.n(21), 'decor', 'TRACE lamp', 'private', pg_temp.n(1)),
  (pg_temp.n(22), 'decor', 'Shared lamp', 'public', pg_temp.n(1));
insert into product_variants (id, product_id) select pg_temp.n(k + 10), pg_temp.n(k) from generate_series(20, 22) k;
insert into product_facts (product_id, fact_key, value_text, source, trust) values (pg_temp.n(21), 'material', 'TRACE', 'user_typed', 'estimated');
insert into product_media (product_id, media_id) values (pg_temp.n(21), pg_temp.n(50));
insert into spaces (id, user_id, kind, name, photo_media_id) values (pg_temp.n(70), pg_temp.n(1), 'room', 'TRACE room', pg_temp.n(51));
insert into space_measurements (space_id, measure_key, value_mm, tolerance_mm, method, trust) values (pg_temp.n(70), 'width_mm', 3000, 5, 'tape', 'measured');
insert into route_segments (space_id, position, kind, width_mm, tolerance_mm, method, trust) values (pg_temp.n(70), 0, 'door', 800, 5, 'tape', 'measured');
insert into scans (user_id, method, status, variant_id, media_id) values (pg_temp.n(1), 'manual', 'confirmed', pg_temp.n(31), pg_temp.n(50));
insert into owned_items (id, user_id, product_group, name, variant_id) values (pg_temp.n(75), pg_temp.n(1), 'decor', 'TRACE bed', pg_temp.n(31));
insert into checks (user_id, kind, variant_id, space_id, owned_item_id, weakest_trust, inputs, result, rules_version)
  values (pg_temp.n(1), 'fit', pg_temp.n(31), pg_temp.n(70), pg_temp.n(75), 'measured', '{"note": "TRACE"}', '{}', '1');
insert into previews (id, user_id, kind, status, subject_media_id, space_id, result_media_id, completed_at, quality_rules_version) values
  (pg_temp.n(60), pg_temp.n(1), 'person', 'ready', pg_temp.n(50), null, pg_temp.n(54), now(), '1'),
  (pg_temp.n(61), pg_temp.n(1), 'space', 'queued', null, pg_temp.n(70), null, null, null),
  (pg_temp.n(62), pg_temp.n(2), 'occasion', 'ready', null, null, pg_temp.n(55), now(), '1'),
  (pg_temp.n(63), pg_temp.n(1), 'fabric', 'ready', null, null, null, now(), '1');
insert into preview_items (preview_id, variant_id, position) select pg_temp.n(p), pg_temp.n(31), 0 from generate_series(60, 61) p;
insert into preview_attempts (id, preview_id, attempt_number, method, provider, model) values
  (pg_temp.n(65), pg_temp.n(61), 1, 'generate', 'test', 'test');
insert into preview_participants (preview_id, user_id, invite_token_hash, media_id) values (pg_temp.n(62), pg_temp.n(1), '\x01', pg_temp.n(50));
insert into layouts (space_id, name, preview_id) values (pg_temp.n(70), 'TRACE layout', pg_temp.n(60));
insert into lists (id, user_id, name) values (pg_temp.n(80), pg_temp.n(1), 'TRACE list');
insert into list_items (list_id, variant_id, section, preview_id) values (pg_temp.n(80), pg_temp.n(31), 'TRACE', pg_temp.n(60));
insert into polls (id, user_id, question, token_hash, expires_at) values (pg_temp.n(85), pg_temp.n(1), 'TRACE?', '\x02', now() + interval '1 day');
insert into poll_options (poll_id, preview_id, position) values (pg_temp.n(85), pg_temp.n(60), 0);
insert into gift_requests (user_id, token_hash, shared_preferences, expires_at) values (pg_temp.n(1), '\x03', '{"size": "TRACE"}', now() + interval '1 day');
insert into reality_checks (user_id, preview_id, variant_id, stage, photo_media_id, colour_match, shape_match)
  values (pg_temp.n(1), pg_temp.n(60), pg_temp.n(31), 'after_purchase', pg_temp.n(53), 5, 5);
insert into assistant_threads (id, user_id) values (pg_temp.n(90), pg_temp.n(1));
insert into assistant_messages (thread_id, role, content) values (pg_temp.n(90), 'user', 'TRACE');
insert into reminders (user_id, kind, subject_id, due_at) values (pg_temp.n(1), 'warranty', pg_temp.n(75), now());
insert into feedback (user_id, rating, topic, comment, screenshot_id) values (pg_temp.n(1), 5, 'scan', 'TRACE', pg_temp.n(50));
insert into abuse_reports (reporter_user_id, target_type, target_id, reason) values (pg_temp.n(1), 'shop', pg_temp.n(10), 'fake');
select read_credits(pg_temp.n(1));
select take_turn('user:' || pg_temp.n(1), 9, '1 day');
create temp table export as select ask_data_request(pg_temp.n(1), pg_temp.n(100), 'export') as id;

/* Every row in the database that mentions Asha. Only the tables of this test are left out. */
create function pg_temp.traces() returns text[] language plpgsql as $$
declare t record; v_n bigint; v_found text[] := '{}';
begin
  for t in select c.oid::regclass::text as name from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where c.relkind in ('r', 'p') and s.nspname in ('public', 'auth', 'pgmq', 'storage', 'net') order by 1 loop
    execute format('select count(*) from %s x where x::text ilike %L or x::text like %L', t.name, '%TRACE%', '%' || pg_temp.n(1) || '%') into v_n;
    if v_n > 0 then v_found := v_found || t.name; end if;
  end loop;
  return v_found;
end$$;
select ok(cardinality(pg_temp.traces()) >= 25, 'the search finds what is there: ' || array_to_string(pg_temp.traces(), ', '));
select is_empty(
  $$select c.conrelid::regclass::text from pg_constraint c where c.confrelid = 'public.users'::regclass
    and c.conrelid::regclass::text not in ('idempotency_keys', 'rate_limits')
    except select t from (values
      ('user_profiles'), ('consents'), ('devices'), ('media_assets'), ('products'), ('scans'), ('owned_items'), ('spaces'),
      ('checks'), ('previews'), ('preview_participants'), ('lists'), ('polls'), ('gift_requests'), ('reality_checks'),
      ('credit_accounts'), ('assistant_threads'), ('reminders'), ('feedback'), ('abuse_reports'), ('shop_members'),
      ('data_requests')) v(t)$$, 'every table that belongs to people was filled here');

-- Export
create temp table mine as select personal_data(pg_temp.n(1)) as d;
select is_empty(
  $$select distinct (select relname::text from pg_class where oid = c.conrelid) from pg_constraint c
    where c.confrelid = 'public.users'::regclass
    except select jsonb_object_keys(d) from mine except select 'idempotency_keys'$$, 'the export has every such table');
select is_empty($$select key from mine, jsonb_each(d) where value = 'null'$$, 'and a row from each');
select ok((select d::text !~ 'push|_hash|storage_key|run_key|sha256|kept/|made/' from mine), 'without keys or file names');
select is((select d -> 'products' -> 0 -> 'facts' -> 0 ->> 'value_text' from mine), 'TRACE', 'with what belongs to each thing');
select is((select count(*)::int from jsonb_each(personal_data(pg_temp.n(2))) where value::text ilike '%TRACE%'), 0, 'and never of another person');

select throws_ok($$select ask_data_request(pg_temp.n(1), pg_temp.n(101), 'export')$$, 'PH002', null, 'one export at a time');
select is(ask_data_request(pg_temp.n(1), pg_temp.n(100), 'export'), (select id from export), 'a double tap is the same one');
select is(take_data_request() ->> 'id', (select id::text from export), 'a worker takes it');
select is(take_data_request(), null, 'and nobody else');
create temp table part as select next_export_part((select id from export)) as p;
select is((select jsonb_array_length(p -> 'photos') from part), 4, 'with every photo that is ready');
select ok((select p ->> 'key' ~ '/pehlook-1-of-1\.zip$' and p -> 'data' is not null from part), 'as one file, with the data');
select is((select due_at > now() + interval '59 minutes' from file_deletions where storage_key = (select p ->> 'key' from part)), true,
  'a ZIP file that is never finished is deleted');
select ok(finish_export_part((select (p ->> 'id')::uuid from part), (select p ->> 'key' from part), 5000), 'it is kept');
select ok((select status = 'done' and files_until = now() + interval '7 days' from data_requests where id = (select id from export)), 'for 7 days');
select is((select count(*)::int from file_deletions where storage_key like 'exports/%'), 0, 'and not deleted before');
update media_assets set status = 'deleted' where id = pg_temp.n(53);
select ok((select files_until <= now() from data_requests where id = (select id from export))
  and exists (select from file_deletions where storage_key like 'exports/%' and due_at <= now()), 'deleting a photo ends an export with a copy of it');
update media_assets set status = 'ready' where id = pg_temp.n(53);

select ask_data_request(pg_temp.n(2), pg_temp.n(102), 'export') as id \gset ravi_
select take_data_request();
select next_export_part(:'ravi_id') ->> 'id' as id \gset part_
update media_assets set status = 'deleted' where id = pg_temp.n(56);
select is(finish_export_part(:'part_id', 'exports/x/1.zip', 1), false, 'also one that is being made');
select is(jsonb_array_length(next_export_part(:'ravi_id') -> 'photos'), 1, 'which starts again without it');
update media_assets set status = 'ready' where id = pg_temp.n(56);
update data_requests set tries = 5, taken_until = now() where id = :'ravi_id';
select is(take_data_request(), null, 'after five tries it is given up');
select is((select status from data_requests where id = :'ravi_id'), 'failed', 'and says so');
update data_requests set status = 'running', tries = 5, taken_until = now() where id = :'ravi_id';
insert into export_parts (request_id, number, media_ids, storage_key) values (:'ravi_id', 9, '{}', 'exports/half/1.zip');
select take_data_request();
select ok(not exists (select from export_parts where request_id = :'ravi_id')
  and exists (select from file_deletions where storage_key = 'exports/half/1.zip'), 'without keeping the files that were made');
-- As when the photo was being deleted in the same moment as the parts were divided.
update data_requests set status = 'running' where id = :'ravi_id';
update media_assets set status = 'deleted' where id = pg_temp.n(56);
insert into export_parts (id, request_id, number, media_ids) values (pg_temp.n(99), :'ravi_id', 1, array[pg_temp.n(56)]);
select is(finish_export_part(pg_temp.n(99), 'exports/x/2.zip', 1), false, 'a file with a photo that is gone is refused');
update media_assets set status = 'ready' where id = pg_temp.n(56);
update data_requests set status = 'failed' where id = :'ravi_id';

-- One photo and one preview
select throws_ok('select delete_preview(pg_temp.n(2), pg_temp.n(63))', 'PH004', null, 'not another person''s preview');
select throws_ok('select delete_photo(pg_temp.n(2), pg_temp.n(50))', 'PH004', null, 'nor their photo');
update previews set status = 'generating' where id = pg_temp.n(61);
select throws_ok('select delete_preview(pg_temp.n(1), pg_temp.n(61))', 'PH002', null, 'one that is being made has to end first');
update previews set status = 'queued' where id = pg_temp.n(61);
savepoint one;
select set_eq($$select unnest(delete_preview(pg_temp.n(1), pg_temp.n(60)))$$, array['kept/TRACE-reality', 'made/TRACE-result'], 'a preview goes with its picture and its Reality Check');
select is((select count(*)::int from file_deletions where storage_key = 'made/TRACE-result'), 1, 'whose files are deleted, whatever happens');
rollback to one;
select is((delete_photo(pg_temp.n(1), pg_temp.n(50)) ->> 'previews')::int, 1, 'a photo goes with the previews made from it');
select is((delete_photo(pg_temp.n(1), pg_temp.n(50)) ->> 'previews')::int, 0, 'twice is fine');
select is((delete_photo(pg_temp.n(1), pg_temp.n(51)) ->> 'previews')::int, 1, 'and so does the photo of a space');
select ok(exists (select from file_deletions where storage_key = 'made/' || pg_temp.n(65) and due_at > now() + interval '9 minutes'),
  'a try is deleted when no worker can still save it');
rollback to one;

-- Photos that nothing shows
insert into media_assets (id, owner_user_id, kind, storage_key, mime_type, status) values
  (pg_temp.n(58), pg_temp.n(2), 'product', 'kept/only', 'image/jpeg', 'ready'),
  (pg_temp.n(59), pg_temp.n(2), 'product', 'kept/both', 'image/jpeg', 'ready');
insert into owned_items (id, user_id, product_group, name, photo_media_id) values
  (pg_temp.n(76), pg_temp.n(2), 'decor', 'One', pg_temp.n(58)), (pg_temp.n(77), pg_temp.n(2), 'decor', 'Two', pg_temp.n(59));
insert into scans (id, user_id, method, media_id) values (pg_temp.n(78), pg_temp.n(2), 'photo', pg_temp.n(59));
select throws_ok('select delete_scan(pg_temp.n(1), pg_temp.n(78))', 'PH004', null, 'not another person''s scan');
select is(delete_scan(pg_temp.n(2), pg_temp.n(78)), '{}', 'a photo that something still shows stays');
select ok('kept/only' = any (delete_owned_item(pg_temp.n(2), pg_temp.n(76)))
  and 'kept/both' = any (delete_owned_item(pg_temp.n(2), pg_temp.n(77))), 'and goes with the last thing that showed it');
rollback to one;

-- The account
insert into data_requests (id, user_id, kind) values (pg_temp.n(98), pg_temp.n(1), 'export');
create temp table bye as select ask_data_request(pg_temp.n(1), pg_temp.n(103), 'delete_account') as id;
select is((select count(*)::int from signed_in(pg_temp.n(1), pg_temp.n(5))), 0, 'signed out at once');
select is(take_data_request(), null, 'requests that had begun may end first, and no export begins');
select throws_ok('select erase_user((select id from bye))', 'PH002', null, 'nobody erases out of turn');
update data_requests set requested_at = now() - interval '4 minutes' where id = (select id from bye);
select is(take_data_request() ->> 'userId', pg_temp.n(1)::text, 'then it begins');
select is(erase_user((select id from bye)), '{"email": "asha.TRACE@example.com", "locale": "en-IN"}', 'it says where to send the last email');
-- Names of files stay until the files are gone. Here they have the word in them, in real life a random ID.
select is((select count(*)::int from file_deletions where storage_key like '%TRACE%'), 5, 'every file is on the list');
delete from file_deletions;
select is(pg_temp.traces(), array['data_requests', 'users'], 'nothing else in the database mentions them');
select is((select to_jsonb(u) - array['id', 'created_at', 'updated_at', 'deleted_at'] from users u where id = pg_temp.n(1)),
  '{"email": null, "display_name": null, "locale": "en-IN", "adult_declared_at": null, "status": "deleted"}', 'and that row is empty');
select ok((select count(*) = 1 from products where id = pg_temp.n(22) and created_by_user_id is null), 'what everyone uses stays');
select ok((select count(*) = 1 from abuse_reports where reporter_user_id is null), 'and so does a report, without a name');
select is((select status from data_requests where id = pg_temp.n(98)), 'failed', 'an export that waited is no longer waited for');
select is((select status from media_assets where id = pg_temp.n(55)), 'deleted', 'a picture that Ravi made with them is gone');

-- Every hour
insert into media_assets (id, owner_user_id, kind, storage_key, mime_type, status, expires_at) values
  (pg_temp.n(57), pg_temp.n(2), 'person', 'kept/old', 'image/jpeg', 'ready', now() - interval '1 second');
update media_assets set deleted_at = now() - interval '2 days' where id = pg_temp.n(55);
select clean_up();
select ok((select status = 'deleted' from media_assets where id = pg_temp.n(57))
  and exists (select from file_deletions where storage_key = 'kept/old')
  and not exists (select from media_assets where id = pg_temp.n(55))
  and (select status = 'ready' from media_assets where id = pg_temp.n(56)), 'what is over ends, and the rest stays');

select * from finish();
rollback;
