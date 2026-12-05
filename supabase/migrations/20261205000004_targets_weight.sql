-- เก็บน้ำหนักที่ใช้คำนวณเป้า เพื่อคำนวณใหม่อัตโนมัติเมื่อน้ำหนักเปลี่ยน >= 1 kg
alter table public.targets_history add column weight_kg numeric;
comment on column public.targets_history.weight_kg is 'น้ำหนักที่ใช้คำนวณเป้า (ใช้ตัดสินว่าต้องคำนวณใหม่เมื่อน้ำหนักเปลี่ยน >= 1 kg)';
