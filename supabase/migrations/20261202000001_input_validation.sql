-- Input validation on the server, matching the checks the app shows while people type.
-- Every rule runs only when the value changes, so existing rows stay valid. Direct SQL (postgres)
-- and admins are not blocked; the app, the sign-up function (service role) and scripts are.

create or replace function public.is_privileged_writer()
returns boolean language sql stable set search_path = public as $$
  select current_user in ('postgres', 'supabase_admin')
      or (auth.uid() is not null and public.has_role(auth.uid(), 'admin'))
$$;

-- ── Usernames: unique (already), lowercase format (already), plus a letter and no reserved names ──
create or replace function public.username_problem(_u text)
returns text language sql immutable set search_path = public as $$
  select case
    when _u is null then null
    when _u !~ '^[a-z0-9_]{3,24}$' then 'invalid_username'
    when _u !~ '[a-z]' or _u ~ '^_|_$' or position('__' in _u) > 0 then 'invalid_username'
    when _u = any (array['admin','admins','administrator','cholokheli','cholo_kheli','cholokhelibd','official','support','help',
      'helpdesk','moderator','mod','mods','staff','team','system','root','security','scout','scouts','player','players',
      'verified','bff','bcb','ministry','null','undefined','anonymous','me','you'])
      or _u ~ '^(cholo_?kheli|admin|support|official)' then 'reserved_username'
    else null end
$$;

create or replace function public.is_username_available(_username text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.username_problem(lower(coalesce(_username, ''))) is null
     and coalesce(_username, '') <> ''
     and not exists (select 1 from public.profiles p where lower(p.username) = lower(_username))
$$;

-- ── Names: 2 to 100 characters, no digits, symbols or links ──
create or replace function public.name_problem(_n text)
returns text language sql immutable set search_path = public as $$
  select case
    when _n is null then null
    when char_length(btrim(_n)) < 2 or char_length(_n) > 100 then 'invalid_full_name'
    when _n ~ '[0-9<>@/\\{}=_|#$%^*+~`]' or _n ~ '[][]' or _n ~* '(https?:|www\.)' then 'invalid_full_name'
    when btrim(_n, ' .''-') = '' then 'invalid_full_name'
    else null end
$$;

create or replace function public.tg_validate_profile_input()
returns trigger language plpgsql set search_path = public as $$
declare p text;
begin
  if public.is_privileged_writer() then return new; end if;
  if tg_op = 'INSERT' or new.username is distinct from old.username then
    p := public.username_problem(new.username);
    if p is not null then raise exception '%', p using errcode = '22023'; end if;
  end if;
  if tg_op = 'INSERT' or new.full_name is distinct from old.full_name then
    p := public.name_problem(new.full_name);
    if p is not null then raise exception '%', p using errcode = '22023'; end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_validate_profile_input on public.profiles;
create trigger trg_validate_profile_input before insert or update of username, full_name on public.profiles
  for each row execute function public.tg_validate_profile_input();

-- ── Phone and guardian details ──
-- Phones are normalised rather than refused where the intent is clear (Postel's law): Bangla digits,
-- spaces, dashes and 0/880 prefixes all become +8801XXXXXXXXX. Clearly wrong numbers are refused.
create or replace function public.normalise_phone(_p text)
returns text language plpgsql immutable set search_path = public as $$
declare ascii text; d text;
begin
  if _p is null or btrim(_p) = '' then return null; end if;
  ascii := btrim(translate(_p, '০১২৩৪৫৬৭৮৯٠١٢٣٤٥٦٧٨٩', '01234567890123456789'));
  d := regexp_replace(ascii, '\D', '', 'g');
  if d ~ '^(880)?0?1[3-9][0-9]{8}$' then return '+880' || regexp_replace(d, '^(880)?0?', ''); end if;
  if ascii like '+880%' or (ascii not like '+%' and d ~ '^0?1') then raise exception 'invalid_phone' using errcode = '22023'; end if;
  if ascii ~ '^\+[0-9][0-9 -]{6,18}$' and length(d) between 8 and 15 then return ascii; end if;
  raise exception 'invalid_phone' using errcode = '22023';
end $$;

-- The account's own email, for the "guardian can't be yourself" check (the trigger runs as the caller).
-- Only ever returns your own email (or any, for the sign-up function's service role), so it can't
-- be used to look up other people's addresses.
create or replace function public.account_email(_uid uuid)
returns text language sql stable security definer set search_path = public, auth as $$
  select lower(u.email) from auth.users u
  where u.id = _uid and (_uid = auth.uid() or coalesce(auth.jwt() ->> 'role', '') = 'service_role')
$$;
revoke all on function public.account_email(uuid) from public, anon;
grant execute on function public.account_email(uuid) to authenticated, service_role;

create or replace function public.tg_validate_private_input()
returns trigger language plpgsql set search_path = public as $$
declare own text;
begin
  if public.is_privileged_writer() then return new; end if;
  if tg_op = 'INSERT' or new.phone is distinct from old.phone then
    new.phone := public.normalise_phone(new.phone);
  end if;
  if (tg_op = 'INSERT' or new.guardian_name is distinct from old.guardian_name) and new.guardian_name is not null
     and public.name_problem(new.guardian_name) is not null then
    raise exception 'invalid_guardian_name' using errcode = '22023';
  end if;
  if (tg_op = 'INSERT' or new.guardian_email is distinct from old.guardian_email) and new.guardian_email is not null then
    new.guardian_email := lower(btrim(new.guardian_email));
    if not public.email_is_acceptable(new.guardian_email) then raise exception 'invalid_guardian_email' using errcode = '22023'; end if;
    own := public.account_email(new.user_id);
    if own = new.guardian_email then raise exception 'guardian_email_is_own' using errcode = '22023'; end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_validate_private_input on public.profile_private;
create trigger trg_validate_private_input before insert or update of phone, guardian_name, guardian_email on public.profile_private
  for each row execute function public.tg_validate_private_input();

-- ── Scout organisation: 2 to 120 characters, no markup or links ──
create or replace function public.tg_validate_scout_input()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.is_privileged_writer() then return new; end if;
  if (tg_op = 'INSERT' or new.organization is distinct from old.organization) and new.organization is not null
     and (char_length(btrim(new.organization)) < 2 or char_length(new.organization) > 120
          or new.organization ~ '[<>]' or new.organization ~* '(https?:|www\.)') then
    raise exception 'invalid_organization' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists trg_validate_scout_input on public.scout_profiles;
create trigger trg_validate_scout_input before insert or update of organization on public.scout_profiles
  for each row execute function public.tg_validate_scout_input();

-- ── Contact form: real email and a name ──
create or replace function public.tg_validate_contact_input()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.is_privileged_writer() then return new; end if;
  if not public.email_is_acceptable(new.email) then raise exception 'invalid_email' using errcode = '22023'; end if;
  if public.name_problem(new.name) is not null then raise exception 'invalid_name' using errcode = '22023'; end if;
  return new;
end $$;
drop trigger if exists trg_validate_contact_input on public.contact_messages;
create trigger trg_validate_contact_input before insert on public.contact_messages
  for each row execute function public.tg_validate_contact_input();
