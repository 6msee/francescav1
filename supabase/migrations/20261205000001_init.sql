-- ฟรานเชสก้า: โครงสร้างฐานข้อมูลเฟส 1 (ตามสเปกข้อ 6 + แก้ไขจากการรีวิว)
-- แก้จากสเปก:
--   1) foods/units: แยกนโยบาย RLS อ่านข้อมูลกลาง (user_id is null) ได้ แต่เขียนได้เฉพาะของตัวเอง
--   2) food_logs.source มี check constraint
--   3) ค้นหาครอบคลุม name_th + name_en + aliases (คอลัมน์ search_text + ฟังก์ชัน search_foods)
--   4) ตัดวันตาม Asia/Bangkok (ฟังก์ชัน local_day + view daily_totals)
--   5) wardrobe_items เก็บรายการของแต่งตัว + ราคา
--   6) user_id มีค่าเริ่มต้น auth.uid() ฝั่งเว็บไม่ต้องส่งเอง
--   7) สร้าง profile/settings อัตโนมัติเมื่อสมัคร

create extension if not exists pg_trgm with schema extensions;

-- ---------- ตารางหลัก ----------

create table public.profile (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text default 'แม่เหมียว',
  sex text check (sex in ('female','male')),
  birth_date date,
  height_cm numeric check (height_cm between 100 and 250),
  activity_level text check (activity_level in ('sedentary','light','moderate','active','very_active')),
  goal_rate_kg_per_week numeric default 0.5 check (goal_rate_kg_per_week between 0 and 1),
  macro_protein_pct numeric default 0.35,
  macro_carb_pct numeric default 0.35,
  macro_fat_pct numeric default 0.30,
  kcal_floor int default 1200 check (kcal_floor >= 1000),
  meal_times jsonb default '{"breakfast":"08:00","lunch":"12:00","dinner":"18:00"}',
  timezone text default 'Asia/Bangkok',
  created_at timestamptz default now(),
  constraint macro_sum check (abs(macro_protein_pct + macro_carb_pct + macro_fat_pct - 1) < 0.011)
);

create table public.foods (
  id bigserial primary key,
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  name_th text not null,
  name_en text,
  aliases text[] default '{}',
  source text not null check (source in ('thai_fcd','moph','label','off','self_weighed','ai_estimate')),
  source_ref text,
  kcal_100g numeric not null check (kcal_100g >= 0),
  protein_100g numeric, carb_100g numeric, fat_100g numeric,
  fiber_100g numeric, sugar_100g numeric, sodium_mg_100g numeric,
  includes_cooking_oil boolean default false,
  is_favorite boolean default false,
  shop_name text,
  default_serving_g numeric,
  search_text text,
  created_at timestamptz default now()
);
create index foods_search_trgm on public.foods using gin (search_text extensions.gin_trgm_ops);
create index foods_user on public.foods (user_id);

create or replace function public.foods_set_search_text()
returns trigger language plpgsql set search_path = public as $$
begin
  new.search_text := lower(concat_ws(' ', new.name_th, new.name_en,
                       array_to_string(coalesce(new.aliases, '{}'), ' '), new.shop_name));
  return new;
end $$;
create trigger foods_search_text before insert or update on public.foods
  for each row execute function public.foods_set_search_text();

create table public.units (
  id bigserial primary key,
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  food_id bigint references public.foods(id) on delete cascade, -- null = หน่วยทั่วไป
  unit_name text not null,
  grams numeric not null check (grams > 0),
  verified boolean default false
);
create index units_food on public.units (food_id);

create table public.food_logs (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  eaten_at timestamptz not null default now(),
  meal text check (meal in ('breakfast','lunch','dinner','snack','drink')),
  food_id bigint references public.foods(id) on delete set null,
  label text,
  grams numeric,
  eaten_ratio numeric default 1.0 check (eaten_ratio between 0 and 1),
  oil_tbsp_added numeric default 0,
  kcal numeric not null check (kcal >= 0),
  kcal_min numeric, kcal_max numeric,
  protein_g numeric, carb_g numeric, fat_g numeric,
  sodium_mg numeric,
  source text not null check (source in ('thai_fcd','moph','label','off','self_weighed','ai_estimate','manual')),
  ai_confidence numeric,
  ai_raw jsonb,
  photo_before text, photo_after text,
  note text,
  created_at timestamptz default now()
);
create index food_logs_user_day on public.food_logs (user_id, eaten_at);

create table public.weights (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_at timestamptz not null default now(),
  kg numeric not null check (kg between 20 and 400),
  source text default 'manual'
);
create index weights_user_time on public.weights (user_id, measured_at);

create table public.health_daily (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  steps int,
  active_kcal numeric,
  sleep_hours numeric,      -- การนอนของคืนก่อนหน้า "day" (ตื่นเช้าวัน day)
  primary key (user_id, day)
);

create table public.water_logs (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  logged_at timestamptz default now(),
  ml int not null check (ml > 0)
);

create table public.fasting_sessions (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan text check (plan in ('14:10','16:8','18:6','20:4')),
  started_at timestamptz not null,
  ended_at timestamptz
);

create table public.targets_history (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  effective_from date not null,
  method text check (method in ('formula','adaptive')),
  tdee numeric, kcal_target numeric,
  protein_g numeric, carb_g numeric, fat_g numeric,
  correction_factor numeric default 1.0,
  note text,
  created_at timestamptz default now()
);
create index targets_user_from on public.targets_history (user_id, effective_from desc);

-- มื้อปรับเทียบ: ใช้คำนวณ correction factor แทนการเดาจากน้ำหนักตัว (แก้ข้อ 7.7)
create table public.calibration_meals (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  food_log_id bigint references public.food_logs(id) on delete cascade,
  category text check (category in ('ผัด','ทอด','แกงกะทิ','ต้ม','เครื่องดื่ม','อื่นๆ')),
  ai_kcal numeric,
  logged_kcal numeric,
  weighed_kcal numeric not null,
  created_at timestamptz default now()
);

create table public.coins_ledger (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  delta int not null,
  reason text,
  created_at timestamptz default now()
);

create table public.wardrobe_items (
  code text primary key,
  name_th text not null,
  slot text check (slot in ('scarf','collar','hat','glasses','vest')),
  price int not null check (price >= 0)
);

create table public.wardrobe (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_code text not null references public.wardrobe_items(code),
  equipped boolean default false,
  unique (user_id, item_code)
);

create table public.push_subscriptions (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz default now()
);

create table public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  calls int default 0,
  primary key (user_id, day)
);

create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  ai_daily_cap int default 30 check (ai_daily_cap between 0 and 500),
  active_kcal_credit_ratio numeric default 0.5 check (active_kcal_credit_ratio between 0 and 1),
  notifications_enabled boolean default true,
  quiet_hours jsonb default '{"start":"22:00","end":"07:00"}'
);

-- ---------- RLS ----------

do $$
declare t text;
begin
  foreach t in array array['profile','food_logs','weights','health_daily','water_logs',
    'fasting_sessions','targets_history','calibration_meals','coins_ledger','wardrobe',
    'push_subscriptions','settings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
                    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- coins_ledger: ห้ามผู้ใช้แก้/ลบประวัติเหรียญ (เพิ่มได้อย่างเดียว)
drop policy "own rows" on public.coins_ledger;
create policy "read own" on public.coins_ledger for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own" on public.coins_ledger for insert to authenticated with check ((select auth.uid()) = user_id);

-- ai_usage: อ่านได้อย่างเดียว เขียนผ่าน Edge Function (service_role) เท่านั้น
alter table public.ai_usage enable row level security;
create policy "read own" on public.ai_usage for select to authenticated using ((select auth.uid()) = user_id);

-- foods / units: ข้อมูลกลาง (user_id is null) อ่านได้, เขียนได้เฉพาะของตัวเอง
alter table public.foods enable row level security;
create policy "read shared or own" on public.foods for select to authenticated
  using (user_id is null or (select auth.uid()) = user_id);
create policy "insert own" on public.foods for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own" on public.foods for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own" on public.foods for delete to authenticated using ((select auth.uid()) = user_id);

alter table public.units enable row level security;
create policy "read shared or own" on public.units for select to authenticated
  using (user_id is null or (select auth.uid()) = user_id);
create policy "insert own" on public.units for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own" on public.units for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own" on public.units for delete to authenticated using ((select auth.uid()) = user_id);

alter table public.wardrobe_items enable row level security;
create policy "read all" on public.wardrobe_items for select to authenticated using (true);

-- ---------- ฟังก์ชัน ----------

-- วันตามเวลาไทย
create or replace function public.local_day(ts timestamptz, tz text default 'Asia/Bangkok')
returns date language sql immutable as $$ select (ts at time zone tz)::date $$;

-- ค้นหาอาหาร (ใช้ RLS ของผู้เรียก)
-- หมายเหตุ: pg_trgm กับอักษรไทยแยกคำได้ไม่ดีนัก จึงใช้ ilike เป็นหลักและ similarity ช่วยเรียงลำดับ
create or replace function public.search_foods(q text, max_results int default 15)
returns setof public.foods
language sql stable security invoker set search_path = public, extensions as $$
  select f.*
  from public.foods f
  where f.search_text ilike '%' || lower(trim(q)) || '%'
     or f.search_text % lower(trim(q))
  order by
    (f.user_id is not null) desc,                    -- ของตัวเองก่อน
    f.is_favorite desc,
    (f.name_th ilike trim(q) || '%') desc,
    similarity(f.search_text, lower(trim(q))) desc,
    length(f.name_th)
  limit max_results;
$$;

-- สรุปรายวัน (เวลาไทย)
create or replace view public.daily_totals with (security_invoker = true) as
select user_id,
       public.local_day(eaten_at) as day,
       sum(kcal)                         as kcal,
       sum(coalesce(kcal_min, kcal))     as kcal_min,
       sum(coalesce(kcal_max, kcal))     as kcal_max,
       sum(protein_g) as protein_g, sum(carb_g) as carb_g, sum(fat_g) as fat_g,
       sum(sodium_mg) as sodium_mg,
       count(*) as entries
from public.food_logs
group by user_id, public.local_day(eaten_at);

-- สร้าง profile + settings อัตโนมัติเมื่อสมัคร
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profile (user_id) values (new.id) on conflict do nothing;
  insert into public.settings (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- นับการเรียก AI (เรียกจาก Edge Function ด้วย service_role) คืนค่าจำนวนครั้งหลังบวก
create or replace function public.bump_ai_usage(uid uuid)
returns int language sql security definer set search_path = public as $$
  insert into public.ai_usage (user_id, day, calls)
  values (uid, public.local_day(now()), 1)
  on conflict (user_id, day) do update set calls = public.ai_usage.calls + 1
  returning calls;
$$;
revoke execute on function public.bump_ai_usage(uuid) from public, anon, authenticated;

-- ---------- ข้อมูลตั้งต้น ----------

-- หน่วยทั่วไป (ค่าประมาณ — ควรชั่งยืนยันกับภาชนะจริง แล้วเพิ่มหน่วยของตัวเองที่ verified = true)
insert into public.units (user_id, food_id, unit_name, grams, verified) values
  (null, null, 'ทัพพี', 55, false),
  (null, null, 'ช้อนโต๊ะ', 15, false),
  (null, null, 'ช้อนชา', 5, false),
  (null, null, 'ฟอง', 50, false),
  (null, null, 'ถ้วย', 240, false),
  (null, null, 'จาน', 300, false);

-- น้ำมันพืช: ค่ามาตรฐาน ~884 kcal/100 g (สเปกข้อ 4.5: 1 ชต. ≈ 13.5 g ≈ 120 kcal)
insert into public.foods (user_id, name_th, name_en, aliases, source, source_ref, kcal_100g, fat_100g, default_serving_g)
values (null, 'น้ำมันพืช', 'vegetable oil', '{น้ำมัน,น้ำมันถั่วเหลือง,น้ำมันปาล์ม}', 'thai_fcd', 'โปรดยืนยันรหัส FCD', 884, 100, 13.5);

insert into public.wardrobe_items (code, name_th, slot, price) values
  ('scarf_red', 'ผ้าพันคอสีแดง', 'scarf', 60),
  ('collar_blue', 'ปลอกคอสีฟ้า', 'collar', 40),
  ('hat_chef', 'หมวกเชฟ', 'hat', 120),
  ('glasses_round', 'แว่นกลม', 'glasses', 80),
  ('vest_green', 'เสื้อกั๊กสีเขียว', 'vest', 150);
