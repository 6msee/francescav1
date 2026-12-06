-- เป้าโปรตีนคิดจากน้ำหนักตัว (กรัมต่อกก.) แทนเปอร์เซ็นต์ของแคลอรี
alter table public.profile add column if not exists protein_g_per_kg numeric default 1.6
  check (protein_g_per_kg is null or protein_g_per_kg between 0.8 and 2.5);
