-- The preview job flow: nothing is made twice, by two workers, or after it ended.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);
delete from auth.users;
truncate public.users, public.shops, public.products, public.rate_limits, public.app_settings cascade;
delete from pgmq.q_preview_free;
delete from pgmq.q_preview_paid;

create function pg_temp.n(n int) returns uuid language sql immutable
  as $$select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid$$;
insert into users (id, email) values (pg_temp.n(1), 'asha@example.com'), (pg_temp.n(2), 'ravi@example.com');
select give_consent(pg_temp.n(u), 'preview_processing', '1') from generate_series(1, 2) u;
insert into products (id, product_group, name, visibility, created_by_user_id) values
  (pg_temp.n(20), 'furniture', 'Sofa', 'public', null), (pg_temp.n(21), 'furniture', 'Trunk', 'private', pg_temp.n(2));
insert into product_variants (id, product_id) values (pg_temp.n(30), pg_temp.n(20)), (pg_temp.n(31), pg_temp.n(21));
insert into media_assets (id, owner_user_id, kind, storage_key, mime_type, status, expires_at) values
  (pg_temp.n(50), pg_temp.n(1), 'person', 'kept/a', 'image/jpeg', 'ready', now() + interval '1 day'),
  (pg_temp.n(51), pg_temp.n(2), 'person', 'kept/b', 'image/jpeg', 'ready', null),
  (pg_temp.n(52), pg_temp.n(1), 'space', 'kept/c', 'image/jpeg', 'ready', null);
insert into spaces (id, user_id, kind, name, photo_media_id) values
  (pg_temp.n(60), pg_temp.n(1), 'room', 'Hall', pg_temp.n(52)), (pg_temp.n(61), pg_temp.n(1), 'room', 'Empty', null),
  (pg_temp.n(62), pg_temp.n(2), 'room', 'Other', null);
create function pg_temp.ask(key int, kind text, subject int, space int, variant int) returns uuid language sql as $$
  select start_preview(pg_temp.n(1), pg_temp.n(key), jsonb_strip_nulls(jsonb_build_object('kind', kind,
    'subjectMediaId', pg_temp.n(subject), 'spaceId', pg_temp.n(space),
    'items', jsonb_build_array(jsonb_build_object('variantId', pg_temp.n(variant))))))$$;
-- As if the worker had been silent for 3 minutes.
create function pg_temp.silence() returns void language sql as $$update pgmq.q_preview_free set vt = clock_timestamp() - interval '1 second'$$;
create function pg_temp.waiting() returns int language sql as $$select count(*)::int from pgmq.q_preview_free$$;

-- Starting
select throws_ok('select pg_temp.ask(100, ''person'', 51, null, 30)', 'PH004', null, 'not with the photo of another');
select throws_ok('select pg_temp.ask(100, ''person'', 52, null, 30)', 'PH004', null, 'or a photo of a room');
select throws_ok('select pg_temp.ask(100, ''space'', null, 62, 30)', 'PH004', null, 'not in the room of another');
select throws_ok('select pg_temp.ask(100, ''space'', null, 61, 30)', 'PH002', null, 'a room needs its photo');
select throws_ok('select pg_temp.ask(100, ''person'', 50, null, 31)', 'PH004', null, 'not with the private item of another');
select throws_ok('select pg_temp.ask(100, ''surface'', null, 60, 30)', 'PH006', null, 'a sofa is no wall paint');
insert into app_settings (key, value) values ('previews_paused', 'true');
select throws_ok('select pg_temp.ask(100, ''person'', 50, null, 30)', 'PH005', null, 'nothing starts during a pause');
update app_settings set value = 'false';
select is(pg_temp.waiting(), 0, 'nothing refused was queued');
create temp table p as select pg_temp.ask(100, 'person', 50, null, 30) as id;
select is(pg_temp.ask(100, 'person', 50, null, 30), (select id from p), 'two taps make one preview');
select is(pg_temp.waiting(), 1, 'and one job');
select ok((select expires_at > now() + interval '89 days' from media_assets where id = pg_temp.n(50)),
  'using a photo of a person keeps it for 90 more days');

-- One worker at a time
create temp table first as select take_preview_job() as job;
select is((select job ->> 'id' from first), (select id::text from p), 'a worker takes it');
select is((select job ->> 'photoKey' from first), 'kept/a', 'with the photo');
select is(take_preview_job(), null, 'a second worker finds nothing');
create function pg_temp.key(t text) returns uuid language plpgsql as $$declare r uuid; begin
  execute format('select (job ->> ''runKey'')::uuid from %I', t) into r; return r; end$$;
create temp table try1 as select begin_attempt((select id from p), pg_temp.key('first'), 'place', 'x', 'x') as id;
select pg_temp.silence();
create temp table second as select take_preview_job() as job;
select is((select job -> 'attempts' from second), (select jsonb_build_array(jsonb_build_object('id', id, 'passed', null)) from try1),
  'after a crash the next worker knows what was tried');
select throws_ok($$select begin_attempt((select id from p), pg_temp.key('first'), 'place', 'x', 'x')$$, 'PH002', null,
  'the first, waking up late, can ask the AI for nothing');
select throws_ok($$select judge_attempt((select id from p), pg_temp.key('first'), (select id from try1), true, '{}', 0)$$, 'PH002', null, 'judge nothing');
select throws_ok($$select end_preview((select id from p), pg_temp.key('first'), 'failed', null)$$, 'PH002', null, 'and end nothing');
select throws_ok($$select finish_preview((select id from p), pg_temp.key('second'), (select id from try1), '{}', '[]', '1')$$, 'PH002', null,
  'a picture that did not pass is never shown');

-- Three tries
select isnt(begin_attempt((select id from p), pg_temp.key('second'), 'place', 'x', 'x'), null, 'a second try');
create temp table try3 as select begin_attempt((select id from p), pg_temp.key('second'), 'place', 'x', 'x') as id;
select is(begin_attempt((select id from p), pg_temp.key('second'), 'place', 'x', 'x'), null, 'never a fourth');
select judge_attempt((select id from p), pg_temp.key('second'), (select id from try3), true, '{"colour":1}', 67000);
select finish_preview((select id from p), pg_temp.key('second'), (select id from try3),
  '{"mimeType":"image/png","width":10,"height":20,"byteSize":5}', '[]', '2026.1');
select is((select v.status || ' ' || m.kind || ' ' || (m.storage_key = 'made/' || t.id)::text || ' ' || (m.owner_user_id = v.user_id)::text
  from previews v join media_assets m on m.id = v.result_media_id, try3 t where v.id = (select id from p)),
  'ready generated true true', 'the picture is saved for its owner');
select is(pg_temp.waiting(), 0, 'and the job is gone');
select throws_ok($$select end_preview((select id from p), pg_temp.key('second'), 'failed', null)$$, 'PH002', null, 'a ready preview stays ready');

-- Cancelled and withdrawn
create temp table q as select pg_temp.ask(101, 'person', 50, null, 30) as id;
update previews set status = 'cancelled' where id = (select id from q);
select is(take_preview_job(), null, 'a cancelled preview is not made');
select is(pg_temp.waiting(), 0, 'and leaves the queue');
create temp table r as select pg_temp.ask(102, 'space', null, 60, 30) as id;
create temp table third as select take_preview_job() as job;
select is((select job ->> 'photoKey' from third), 'kept/c', 'a room brings its photo');
select withdraw_consent(pg_temp.n(1), 'preview_processing');
select throws_ok($$select begin_attempt((select id from r), pg_temp.key('third'), 'place', 'x', 'x')$$, 'PH001', null,
  'after a withdrawal nothing goes to the AI');
select is((select status::text from previews where id = (select id from r)), 'cancelled', 'and the preview is cancelled');
select pg_temp.silence();
select is(take_preview_job(), null, 'its job ends too');
select give_consent(pg_temp.n(1), 'preview_processing', '1');

-- A job that breaks every worker
create temp table bad as select pg_temp.ask(103, 'person', 50, null, 30) as id;
create function pg_temp.crash(times int) returns int language plpgsql as $$declare taken int := 0; begin
  for i in 1..times loop if take_preview_job() is not null then taken := taken + 1; end if; perform pg_temp.silence(); end loop;
  return taken; end$$;
select is(pg_temp.crash(7), 5, 'is given out five times');
select is((select status::text from previews where id = (select id from bad)), 'failed', 'then fails');
select is((select count(*)::int from pgmq.a_preview_free where message ->> 'previewId' = (select id::text from bad)), 1, 'and is put aside');

-- Paid before free
create temp table free as select pg_temp.ask(104, 'person', 50, null, 30) as id;
create temp table paid as select pg_temp.ask(105, 'person', 50, null, 30) as id;
delete from pgmq.q_preview_free where message ->> 'previewId' = (select id::text from paid);
select pgmq.send('preview_paid', jsonb_build_object('previewId', (select id from paid)));
select is(take_preview_job() ->> 'id', (select id::text from paid), 'a paid preview goes first');
select ok(not has_function_privilege('authenticated', 'public.take_preview_job()', 'execute')
  and not has_schema_privilege('authenticated', 'pgmq', 'usage') and not has_schema_privilege('anon', 'pgmq', 'usage'),
  'the apps cannot reach the queues');

select * from finish();
rollback;
