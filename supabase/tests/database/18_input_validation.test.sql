-- Server-side input validation (2 Dec 2026): usernames, names, phones, guardian details, scout
-- organisation and the contact form. Rules apply to the app and the sign-up function alike.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
\ir ../fixtures/seed.sql
select plan(17);

-- username rules and availability
select is(public.is_username_available('admin'), false, 'reserved usernames are never available');
select is(public.is_username_available('cholokheli_help'), false, 'names posing as the platform are not available');
select is(public.is_username_available('12345'), false, 'a username needs at least one letter');
select is(public.is_username_available('rafiq_new_10'), true, 'a normal unused username is available');

set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal2"}';
select throws_ok($$ update public.profiles set username = 'support' where user_id = auth.uid() $$, '22023', 'reserved_username', 'a user cannot take a reserved username');
select throws_ok($$ update public.profiles set username = '__x__' where user_id = auth.uid() $$, '22023', null, 'badly formed usernames are refused');
select throws_ok($$ update public.profiles set full_name = 'Rafiq 123' where user_id = auth.uid() $$, '22023', 'invalid_full_name', 'names with digits are refused');
select throws_ok($$ update public.profiles set full_name = 'Visit https://x.co' where user_id = auth.uid() $$, '22023', 'invalid_full_name', 'names with links are refused');
select lives_ok($$ update public.profiles set full_name = 'রফিকুল ইসলাম' where user_id = auth.uid() $$, 'names in Bangla are accepted');

-- phone numbers are normalised, clearly wrong ones refused
select lives_ok($$ insert into public.profile_private (user_id, phone) values (auth.uid(), '০১৭১২-৩৪৫৬৭৮')
  on conflict (user_id) do update set phone = excluded.phone $$, 'a Bangla-digit phone number is accepted');
select is((select phone from public.profile_private where user_id = auth.uid()), '+8801712345678', 'and stored as +8801XXXXXXXXX');
select throws_ok($$ update public.profile_private set phone = '0171234567' where user_id = auth.uid() $$, '22023', 'invalid_phone', 'a Bangladeshi number with a digit missing is refused');

-- guardian email must be real and not the player's own
select throws_ok($$ update public.profile_private set guardian_email = 'mum@mailinator.com' where user_id = auth.uid() $$, '22023', 'invalid_guardian_email', 'throwaway guardian emails are refused');
select throws_ok($$ update public.profile_private set guardian_email = 'Player@Test.local' where user_id = auth.uid() $$,
  '22023', 'guardian_email_is_own', 'a player cannot list their own email as the guardian''s');

select is(public.account_email('33333333-3333-3333-3333-333333333333'), null, 'nobody can look up another account''s email');

-- contact form
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ insert into public.contact_messages (name, email, message) values ('Rafiq', 'not-an-email', 'hi') $$, '22023', 'invalid_email', 'the contact form needs a real email');
reset role;

-- admins and direct SQL are not blocked
select lives_ok($$ update public.profiles set full_name = 'Test Player 1' where user_id = '11111111-1111-1111-1111-111111111111' $$, 'direct SQL can still fix data');

select * from finish();
rollback;
