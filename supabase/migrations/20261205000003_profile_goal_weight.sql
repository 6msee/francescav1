-- น้ำหนักเป้าหมาย + มื้อที่ไม่ได้ทาน (meal_times เป็น null)
alter table public.profile add column goal_weight_kg numeric check (goal_weight_kg between 30 and 300);
comment on column public.profile.meal_times is 'เวลามื้อ HH:MM; ค่า null = มื้อที่ไม่ได้ทานประจำ';
