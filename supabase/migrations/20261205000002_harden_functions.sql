-- แก้คำเตือนจาก Supabase security advisor
alter function public.local_day(timestamptz, text) set search_path = '';
revoke execute on function public.handle_new_user() from public, anon, authenticated;
