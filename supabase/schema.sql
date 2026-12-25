-- Christmas Showdown backend. Every object is prefixed xms_. Tables are closed to the public API;
-- all access goes through the functions below, which check a host, TV or player token.
create table if not exists xms_settings (id int primary key check (id = 1), pin_hash text, fails int not null default 0, fail_window timestamptz not null default now());
create table if not exists xms_bank (id int primary key check (id = 1), data jsonb not null, updated timestamptz not null default now());
create table if not exists xms_rooms (
  code text primary key, name text not null, host_token text not null, tv_token text not null,
  bank jsonb not null, state jsonb, sver int not null default 0, pub jsonb not null default '{"scr":"wait"}', pver int not null default 0,
  vkey text, vopen boolean not null default false, vspec jsonb not null default '{}', opened timestamptz, deadline timestamptz,
  created timestamptz not null default now(), touched timestamptz not null default now(), pubat timestamptz not null default now());
alter table xms_rooms add column if not exists pubat timestamptz not null default now();
create table if not exists xms_players (
  token text primary key, code text not null references xms_rooms on delete cascade, pid text not null, name text not null,
  team text, active boolean not null default true, joined timestamptz not null default now(), last_seen timestamptz not null default now());
create unique index if not exists xms_players_name on xms_players (code, lower(name));
create table if not exists xms_votes (
  code text not null references xms_rooms on delete cascade, vkey text not null, voter text not null, pid text not null,
  answer jsonb not null, ms int not null, at timestamptz not null default now(), primary key (code, vkey, voter));
create table if not exists xms_media (id text primary key, code text not null references xms_rooms on delete cascade, data text not null);
create index if not exists xms_media_code on xms_media (code);
alter table xms_settings enable row level security; alter table xms_bank enable row level security; alter table xms_rooms enable row level security;
alter table xms_players enable row level security; alter table xms_votes enable row level security; alter table xms_media enable row level security;
revoke all on xms_settings, xms_bank, xms_rooms, xms_players, xms_votes, xms_media from anon, authenticated, public;

-- internal helpers -----------------------------------------------------------
create or replace function xms_pin_ok(p text) returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare s xms_settings; begin
  select * into s from xms_settings where id = 1 for update;
  if s.pin_hash is null or (s.fails >= 8 and s.fail_window > now() - interval '10 minutes') then return false; end if;
  if crypt(coalesce(p, ''), s.pin_hash) = s.pin_hash then update xms_settings set fails = 0 where id = 1; return true; end if;
  update xms_settings set fails = case when fail_window > now() - interval '10 minutes' then fails + 1 else 1 end,
    fail_window = case when fail_window > now() - interval '10 minutes' then fail_window else now() end where id = 1;
  return false; end $$;
create or replace function xms_pin_error() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('error', case when pin_hash is null then 'No host PIN has been set up yet.'
    when fails >= 8 and fail_window > now() - interval '10 minutes' then 'Too many wrong PINs. Wait 10 minutes and try again.' else 'Wrong PIN.' end) from xms_settings where id = 1 $$;
create or replace function xms_room(p_code text, p_token text) returns xms_rooms language plpgsql security definer set search_path = public as $$
declare r xms_rooms; begin
  select * into r from xms_rooms where code = p_code;
  if not found then raise exception 'Room not found. It may have been deleted.'; end if;
  if r.host_token <> coalesce(p_token, '') then raise exception 'Only the host can do that.'; end if;
  return r; end $$;
create or replace function xms_new_room(p_name text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare c text; h text := encode(gen_random_bytes(24), 'hex'); t text := encode(gen_random_bytes(18), 'hex'); b jsonb; begin
  delete from xms_rooms where touched < now() - interval '45 days';
  select data into b from xms_bank where id = 1;
  loop c := lpad((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint % 900000 + 100000)::text, 6, '0');
    exit when not exists (select 1 from xms_rooms where code = c); end loop;
  insert into xms_rooms (code, name, host_token, tv_token, bank) values (c, coalesce(nullif(left(trim(p_name), 60), ''), 'Christmas Showdown'), h, t, b);
  return jsonb_build_object('code', c, 'token', h, 'tv', t); end $$;
create or replace function xms_live(r xms_rooms) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('sver', r.sver, 'pver', r.pver,
    'left', case when r.vopen and r.deadline is not null then greatest(0, (extract(epoch from r.deadline - now()) * 1000)::int) end,
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', pid, 'name', name, 'team', team, 'active', active, 'ago', extract(epoch from now() - last_seen)::int) order by joined) from xms_players where code = r.code), '[]'),
    'vkey', r.vkey, 'votes', coalesce((select jsonb_agg(jsonb_build_object('w', voter, 'p', pid, 'a', answer, 'ms', ms) order by at) from xms_votes where code = r.code and vkey = r.vkey), '[]')) $$;

-- host -----------------------------------------------------------------------
create or replace function xms_create(p_pin text, p_name text) returns jsonb language plpgsql security definer set search_path = public as $$
begin if not xms_pin_ok(p_pin) then return xms_pin_error(); end if; return xms_new_room(p_name); end $$;
create or replace function xms_events(p_pin text) returns jsonb language plpgsql security definer set search_path = public as $$
begin if not xms_pin_ok(p_pin) then return xms_pin_error(); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'touched', touched, 'token', host_token, 'tv', tv_token) order by touched desc) from xms_rooms), '[]'); end $$;
create or replace function xms_change_pin(p_pin text, p_new text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin if not xms_pin_ok(p_pin) then return xms_pin_error(); end if;
  if length(coalesce(p_new, '')) < 6 then raise exception 'Use at least 6 characters.'; end if;
  update xms_settings set pin_hash = crypt(p_new, gen_salt('bf')) where id = 1; return '{"ok":true}'; end $$;
create or replace function xms_master_bank(p_pin text, p_bank jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin if not xms_pin_ok(p_pin) then return xms_pin_error(); end if;
  if jsonb_typeof(p_bank) <> 'object' or length(p_bank::text) > 2000000 then raise exception 'That question bank is not valid.'; end if;
  update xms_bank set data = p_bank, updated = now() where id = 1; return '{"ok":true}'; end $$;
create or replace function xms_load(p_code text, p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r xms_rooms := xms_room(p_code, p_token); begin
  return jsonb_build_object('name', r.name, 'tv', r.tv_token, 'state', r.state, 'bank', r.bank) || xms_live(r); end $$;
-- ready-made wrong answers for events created before tap-to-answer
create or replace function xms_wrongs(p_code text, p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r xms_rooms := xms_room(p_code, p_token); begin
  return coalesce((select jsonb_object_agg(q->>'id', jsonb_build_object('a', coalesce(q->'a', q->'c'), 'w', q->'w')) from xms_bank b, jsonb_each(b.data) m, jsonb_array_elements(m.value) q where b.id = 1 and q ? 'w'), '{}'); end $$;
-- questions written after an event was created (nw = batch number)
create or replace function xms_new_questions(p_code text, p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r xms_rooms := xms_room(p_code, p_token); begin
  return (select jsonb_build_object('n', coalesce(max((q->>'nw')::int), 0), 'l', coalesce(jsonb_agg(jsonb_build_object('m', m.key, 'q', q) order by m.key, n), '[]')) from xms_bank b, jsonb_each(b.data) m, jsonb_array_elements(m.value) with ordinality x(q, n) where b.id = 1 and q ? 'nw'); end $$;
create or replace function xms_poll(p_code text, p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
begin return xms_live(xms_room(p_code, p_token)); end $$;
create or replace function xms_save_bank(p_code text, p_token text, p_bank jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare r xms_rooms := xms_room(p_code, p_token); begin
  if jsonb_typeof(p_bank) <> 'object' or length(p_bank::text) > 2000000 then raise exception 'That question bank is not valid.'; end if;
  update xms_rooms set bank = p_bank, touched = now() where code = r.code; return '{"ok":true}'; end $$;
-- p_vote: {key, open, secs|null, by:'p'|'t', edit, kind, opts, len, max:{voter:n}, spokes:{team:pid}}
create or replace function xms_publish(p_code text, p_token text, p_sver int, p_pub jsonb, p_state jsonb, p_vote jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r xms_rooms; k text := p_vote->>'key'; o boolean := coalesce((p_vote->>'open')::boolean, false); begin
  perform xms_room(p_code, p_token);
  select * into r from xms_rooms where code = p_code for update;
  if p_sver is not null and p_sver <> r.sver then return jsonb_build_object('conflict', true) || xms_live(r); end if;
  if length(p_pub::text) > 300000 or length(p_state::text) > 3000000 then raise exception 'This event is too large to save.'; end if;
  if k is distinct from r.vkey then delete from xms_votes where code = r.code and vkey is distinct from k; end if;
  update xms_rooms set pub = p_pub, pubat = now(), pver = pver + 1, state = p_state, sver = sver + 1, touched = now(), name = coalesce(nullif(p_pub->>'event', ''), name),
    vkey = k, vopen = o, vspec = coalesce(p_vote, '{}'),
    opened = case when k is distinct from r.vkey or (o and r.opened is null) then case when o then now() end else r.opened end,
    deadline = case when o and p_vote->>'secs' is not null then now() + make_interval(secs => (p_vote->>'secs')::float) end
  where code = r.code returning * into r;
  return xms_live(r); end $$;
create or replace function xms_player(p_code text, p_token text, p_pid text, p_action text, p_value text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r xms_rooms := xms_room(p_code, p_token); begin
  if p_action = 'remove' then delete from xms_players where code = r.code and pid = p_pid;
  elsif p_action = 'rename' then update xms_players set name = left(trim(p_value), 24) where code = r.code and pid = p_pid and trim(p_value) <> '';
  elsif p_action = 'team' then update xms_players set team = p_value where code = r.code and pid = p_pid;
  elsif p_action = 'active' then update xms_players set active = p_value = 'true' where code = r.code and pid = p_pid;
  else raise exception 'Unknown action.'; end if;
  return xms_live(r); end $$;
create or replace function xms_media_put(p_code text, p_token text, p_data text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r xms_rooms := xms_room(p_code, p_token); i text := encode(gen_random_bytes(12), 'hex'); begin
  if p_data !~ '^data:image/(jpeg|png|webp);base64,' or length(p_data) > 1500000 then raise exception 'Use a JPG, PNG or WebP picture.'; end if;
  if (select count(*) from xms_media where code = r.code) >= 120 then raise exception 'This event already has 120 uploaded pictures.'; end if;
  insert into xms_media values (i, r.code, p_data); return jsonb_build_object('id', i); end $$;
create or replace function xms_delete(p_code text, p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r xms_rooms := xms_room(p_code, p_token); begin delete from xms_rooms where code = r.code; return '{"ok":true}'; end $$;

-- TV and phones --------------------------------------------------------------
create or replace function xms_media_get(p_id text) returns text language sql stable security definer set search_path = public as $$ select data from xms_media where id = p_id $$;
create or replace function xms_view(p_code text, p_token text, p_ver int default -1) returns jsonb language plpgsql security definer set search_path = public as $$
declare r xms_rooms; p xms_players; v text; begin
  select * into r from xms_rooms where code = p_code;
  if not found then raise exception 'This room has ended.'; end if;
  if r.tv_token <> coalesce(p_token, '') then
    select * into p from xms_players where token = coalesce(p_token, '') and code = r.code;
    if p.token is null then raise exception 'You are no longer in this room. Join again.'; end if;
    if p.last_seen < now() - interval '4 seconds' then update xms_players set last_seen = now() where token = p.token; end if;
    v := case when r.vspec->>'by' = 't' then 't:' || p.team else 'p:' || p.pid end;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('ver', r.pver, 'age', (extract(epoch from now() - r.pubat) * 1000)::bigint, 'open', r.vopen and (r.deadline is null or now() < r.deadline), 'vkey', r.vkey,
    'left', case when r.vopen and r.deadline is not null then greatest(0, (extract(epoch from r.deadline - now()) * 1000)::int) end,
    'answered', (select count(*) from xms_votes where code = r.code and vkey = r.vkey),
    'pub', case when r.pver is distinct from p_ver then r.pub end,
    'me', case when p.pid is not null then jsonb_build_object('id', p.pid, 'name', p.name, 'team', p.team, 'active', p.active) end,
    'mine', case when v is not null then (select answer from xms_votes where code = r.code and vkey = r.vkey and voter = v) end)); end $$;
create or replace function xms_join(p_code text, p_name text, p_team text default null) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r xms_rooms; nm text := left(trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 24); o xms_players; t text := encode(gen_random_bytes(24), 'hex'); tm text; begin
  select * into r from xms_rooms where code = trim(coalesce(p_code, ''));
  if not found then raise exception 'Room not found. Check the code and try again.'; end if;
  if nm = '' then raise exception 'Enter a nickname.'; end if;
  select x->>'id' into tm from jsonb_array_elements(coalesce(r.pub->'teams', '[]')) x where x->>'id' = p_team;
  select * into o from xms_players where code = r.code and lower(name) = lower(nm);
  if o.token is not null then
    if o.last_seen > now() - interval '20 seconds' then raise exception 'That nickname is taken. Try another one.'; end if;
    update xms_players set token = t, last_seen = now(), team = coalesce(tm, team) where token = o.token;
    return jsonb_build_object('code', r.code, 'token', t, 'back', true);
  end if;
  if (select count(*) from xms_players where code = r.code) >= 120 then raise exception 'This room is full.'; end if;
  insert into xms_players (token, code, pid, name, team, active) values (t, r.code, encode(gen_random_bytes(5), 'hex'), nm, tm, coalesce((r.pub->>'autoin')::boolean, true));
  return jsonb_build_object('code', r.code, 'token', t); end $$;
create or replace function xms_team(p_code text, p_token text, p_team text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r xms_rooms; begin
  select * into r from xms_rooms where code = p_code;
  if not coalesce((r.pub->>'pick')::boolean, false) then raise exception 'Your host is choosing the teams.'; end if;
  if not exists (select 1 from jsonb_array_elements(r.pub->'teams') x where x->>'id' = p_team) then raise exception 'That team does not exist.'; end if;
  update xms_players set team = p_team where token = p_token and code = p_code; return '{"ok":true}'; end $$;
create or replace function xms_leave(p_code text, p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
begin delete from xms_players where code = p_code and token = coalesce(p_token, ''); return '{"ok":true}'; end $$;
create or replace function xms_vote(p_code text, p_token text, p_key text, p_answer jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare r xms_rooms; p xms_players; v text; s jsonb; k text; a jsonb := p_answer; n numeric; begin
  select * into r from xms_rooms where code = p_code for share;
  select * into p from xms_players where token = coalesce(p_token, '') and code = p_code;
  if p.token is null then raise exception 'You are no longer in this room. Join again.'; end if;
  s := r.vspec; k := s->>'kind';
  if not p.active then raise exception 'Your host will bring you in at the next question.'; end if;
  if r.vkey is distinct from p_key or not r.vopen then raise exception 'Answers are closed.'; end if;
  if r.deadline is not null and now() > r.deadline + interval '700 milliseconds' then raise exception 'Time is up. Answers are closed.'; end if;
  if s->>'by' = 't' then
    if p.team is null then raise exception 'Pick a team first.'; end if;
    if s->'spokes'->>p.team is not null and s->'spokes'->>p.team <> p.pid then raise exception 'Your team''s spokesperson answers this one.'; end if;
    v := 't:' || p.team;
  else v := 'p:' || p.pid; end if;
  if s->'only' is not null and not (s->'only' ? v) then raise exception 'You are sitting this one out.'; end if;
  if k = 'mc' then if jsonb_typeof(a) <> 'string' or not (s->'opts' ? (a #>> '{}')) then raise exception 'Choose one of the answers.'; end if;
  elsif k = 'num' then
    if jsonb_typeof(a) <> 'number' then raise exception 'Enter a number.'; end if; n := (a #>> '{}')::numeric;
    if n <> floor(n) or n < 0 or n > coalesce((s->'max'->>v)::numeric, (s->>'top')::numeric, 9999) then raise exception 'Enter a whole number from 0 to %.', coalesce(s->'max'->>v, s->>'top', '9999'); end if;
  elsif k = 'text' then
    if jsonb_typeof(a) <> 'string' or length(trim(a #>> '{}')) not between 1 and 160 then raise exception 'Type an answer (up to 160 characters).'; end if; a := to_jsonb(trim(a #>> '{}'));
  elsif k = 'order' then
    if jsonb_typeof(a) <> 'array' or (select coalesce(jsonb_agg(x order by x), '[]') from jsonb_array_elements_text(a) x) <> (select jsonb_agg(x order by x) from jsonb_array_elements_text(s->'opts') x) then raise exception 'Put every card in order.'; end if;
  elsif k = 'cups' then if jsonb_typeof(a) <> 'string' or (a #>> '{}') !~ '^[RGBYP]+$' or length(a #>> '{}') <> (s->>'len')::int then raise exception 'Fill in every cup first.'; end if;
  else raise exception 'Answers are closed.'; end if;
  insert into xms_votes (code, vkey, voter, pid, answer, ms) values (r.code, r.vkey, v, p.pid, a, greatest(0, extract(epoch from now() - coalesce(r.opened, now())) * 1000)::int)
    on conflict (code, vkey, voter) do update set answer = excluded.answer, ms = excluded.ms, pid = excluded.pid, at = now() where coalesce((r.vspec->>'edit')::boolean, false);
  if not found then raise exception 'That answer is already locked in.'; end if;
  return jsonb_build_object('ok', true, 'mine', a); end $$;
create or replace function xms_shuffle(p_n int) returns jsonb language sql security definer set search_path = public, extensions as $$
  select jsonb_agg(i order by k) from (select i, gen_random_bytes(16) k from generate_series(0, least(greatest(p_n, 1), 200) - 1) i) x $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, proname from pg_proc p join pg_namespace n on n.oid = pronamespace where nspname = 'public' and proname like 'xms\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname not in ('xms_pin_ok', 'xms_pin_error', 'xms_room', 'xms_new_room', 'xms_live') then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop; end $$;
