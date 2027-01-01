-- Photo uploads: safe to repeat, private to their owner, and not finished without consent.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);
delete from auth.users;
truncate public.users, public.shops, public.products, public.rate_limits cascade;

create function pg_temp.n(n int) returns uuid language sql immutable
  as $$select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid$$;
insert into users (id, email) values (pg_temp.n(1), 'asha@example.com'), (pg_temp.n(2), 'ravi@example.com');
create function pg_temp.start(who int, key int, kind text, size int default 1000) returns uuid language sql
  as $$select start_upload(pg_temp.n(who), pg_temp.n(key), kind, 'image/jpeg', size)$$;
create function pg_temp.finish(who int, id uuid) returns boolean language sql
  as $$select finish_upload(pg_temp.n(who), id, 'kept/' || gen_random_uuid(), 'image/png', 64, 96, 900, '\x01')$$;

select throws_ok($$select pg_temp.start(1, 50, 'person')$$, 'PH001', null, 'no upload of a person without consent');
select is((select count(*)::int from idempotency_keys), 0, 'and its key can be used again');
select give_consent(pg_temp.n(1), 'preview_processing', '1');

create temp table made as select pg_temp.start(1, 50, 'person') as id;
select is(pg_temp.start(1, 50, 'person'), (select id from made), 'the same key and request give the same photo');
select is((select count(*)::int from media_assets), 1, 'which is made once');
select throws_ok($$select pg_temp.start(1, 50, 'person', 2000)$$, 'PH003', null, 'the same key for another request is refused');
select isnt(pg_temp.start(2, 50, 'product'), (select id from made), 'the key of one person is not that of another');
select ok((select expires_at between now() + interval '23 hours' and now() + interval '24 hours'
  from media_assets where id = (select id from made)), 'an unfinished upload lasts a day');

update idempotency_keys set expires_at = now() where user_id = pg_temp.n(1);
select isnt(pg_temp.start(1, 50, 'person'), (select id from made), 'after a day a key is new again');

select is(pg_temp.finish(2, (select id from made)), false, 'nobody finishes the upload of another');
select withdraw_consent(pg_temp.n(1), 'preview_processing');
select throws_ok('select pg_temp.finish(1, (select id from made))', 'PH001', null, 'nor after consent is withdrawn');
select is((select status from media_assets where id = (select id from made)), 'pending', 'so it stays unfinished');
select give_consent(pg_temp.n(1), 'preview_processing', '1');
select is(pg_temp.finish(1, (select id from made)), true, 'with consent it is finished');
select is((select status || ' ' || mime_type || ' ' || byte_size from media_assets where id = (select id from made)),
  'ready image/png 900', 'and describes the cleaned file');
select ok((select expires_at between now() + interval '89 days' and now() + interval '90 days'
  from media_assets where id = (select id from made)), 'a photo of a person lasts 90 days');
select is(pg_temp.finish(1, (select id from made)), false, 'it is finished once');

create temp table room as select pg_temp.start(1, 51, 'space') as id;
select pg_temp.finish(1, (select id from room));
select is((select status || coalesce(expires_at::text, '') from media_assets where id = (select id from room)),
  'ready', 'a photo of a room has no end date');
create temp table gone as select pg_temp.start(1, 52, 'space') as id;
update media_assets set status = 'deleted', deleted_at = now() where id = (select id from gone);
select is(pg_temp.finish(1, (select id from gone)), false, 'a deleted photo does not come back');

select * from finish();
rollback;
