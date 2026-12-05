# สเปกระบบ: แอปนับแคลอรีส่วนตัว "ฟรานเชสก้า"

> เวอร์ชันเอกสาร: 0.1 (ร่างแรก) · วันที่ 5 ธ.ค. 2026
> ผู้ใช้: ใช้งานส่วนตัว 1 คน · เป้าหมาย: ฟรีทั้งระบบ

---

## 1. ภาพรวม

เว็บแอป (PWA) สำหรับบันทึกอาหารและควบคุมแคลอรีเพื่อลดน้ำหนัก ได้แรงบันดาลใจจากแอป GinFit แต่ต่างกันที่หลักคิด:

| ประเด็น | GinFit | ระบบนี้ |
|---|---|---|
| ที่มาของตัวเลขแคลอรี | AI ประเมินจากรูป | ฐานข้อมูลมหิดล (Thai FCD) เป็นหลัก, AI แค่ระบุเมนู/ปริมาณ |
| ความไม่แน่นอน | แสดงตัวเลขเดียว | แสดงเป็นช่วง + ระดับความมั่นใจ + ถามกลับเมื่อไม่แน่ใจ |
| การปรับเป้า | เช็กอินตามรอบ | Adaptive TDEE จากน้ำหนักจริง + ค่าชดเชยการบันทึกส่วนตัว |
| ค่าใช้จ่าย | สมาชิก ฿299–1,490 | ฟรี (ใช้ free tier ทั้งหมด) |
| ข้อมูล | อยู่กับผู้พัฒนา มีการติดตามข้ามแอป | อยู่ใน Supabase ส่วนตัว ไม่มีการติดตาม |
| มาสคอต | บร็อคโคลี่ | **ฟรานเชสก้า** สุนัขพันธุ์เยอรมันเชพเพิร์ด |

### หลักการออกแบบ 5 ข้อ

1. **ตัวเลขต้องตรวจสอบที่มาได้** — ทุกรายการอาหารเก็บว่าค่ามาจากไหน (Thai FCD / ฉลาก / ชั่งเอง / AI ประมาณ)
2. **AI ไม่ใช่แหล่งความจริง** — AI ช่วยระบุ แต่ไม่ใช่ผู้ตัดสินตัวเลข
3. **ผลลัพธ์จริงชนะสูตร** — น้ำหนักตัวที่ชั่งจริงใช้ปรับทุกอย่าง
4. **ไม่มีวันใช้ไม่ได้** — ถ้า AI ล่มหรือโควตาหมด ต้องยังบันทึกได้ด้วยการค้นหา
5. **ปลอดภัยก่อน** — มีตัวกันเป้าต่ำเกินและลดเร็วเกิน

---

## 2. เทคโนโลยี (ฟรีทั้งหมด)

| ส่วน | เลือกใช้ | หมายเหตุ |
|---|---|---|
| หน้าเว็บ | HTML + JS (vanilla หรือ Alpine.js) + PWA | โฮสต์บน GitHub Pages |
| ฐานข้อมูล/ล็อกอิน | Supabase (Free plan) — **โปรเจกต์ใหม่แยกเฉพาะ** | เปิด RLS ทุกตาราง |
| ล็อกอิน | Supabase Auth แบบ Magic link | ใช้อีเมลส่วนตัว |
| ฟังก์ชันฝั่งเซิร์ฟเวอร์ | Supabase Edge Functions (Deno) | เก็บ API key ที่นี่เท่านั้น |
| AI ดูรูป | Google Gemini API (free tier) เช่น `gemini-2.5-flash-lite` | ตั้งชื่อโมเดลเป็นตัวแปร เปลี่ยนได้ |
| AI สำรอง (ทางเลือก) | Cloudflare Workers AI (ฟรี 10,000 neurons/วัน) | ใช้เมื่อ Gemini ล่ม |
| ตั้งเวลางาน | Supabase `pg_cron` + `pg_net` | เรียก Edge Function ตามเวลา |
| แจ้งเตือน | Web Push (VAPID) | iOS 16.4+ ต้อง "เพิ่มไปยังหน้าจอโฮม" ก่อน |
| ข้อมูลสุขภาพ | Apple Shortcuts → POST เข้า Edge Function | ก้าว, Active Energy, น้ำหนัก, การนอน |
| สินค้ามีบาร์โค้ด | Open Food Facts API | ฟรี ไม่ต้องใช้ key |
| สแกนบาร์โค้ด | `BarcodeDetector` API / ไลบรารี ZXing-js | |

### ข้อควรรู้เรื่อง free tier

- **Gemini ฟรี:** ข้อมูลที่ส่งอาจถูก Google นำไปพัฒนาผลิตภัณฑ์และมีคนตรวจอ่าน → ส่งเฉพาะรูปอาหาร ห้ามแนบชื่อ น้ำหนักตัว หรือข้อมูลส่วนตัว
- **Supabase ฟรี:** ถ้าไม่มีการใช้งานนานจะถูกพักโปรเจกต์ (ใช้ทุกวันไม่มีปัญหา) · พื้นที่จำกัด → ย่อรูปก่อนเก็บ หรือไม่เก็บรูปเลย
- **Thai FCD (มหิดล):** ใช้ส่วนตัวได้ แต่ถ้าจะเผยแพร่ให้คนอื่นใช้ ต้องอ่าน Term and Condition / ขออนุญาตสถาบันก่อน

---

## 3. สถาปัตยกรรม

```
[iPhone: PWA ฟรานเชสก้า]
   │  (Supabase JS client + Auth)
   ▼
[Supabase]
   ├─ Postgres (ตารางทั้งหมด + RLS)
   ├─ Storage (รูปย่อ, ไม่บังคับ)
   ├─ Edge Function: analyze-food   ──► Gemini API
   ├─ Edge Function: health-ingest  ◄── Apple Shortcuts
   ├─ Edge Function: push-dispatch  ──► Web Push (APNs ผ่านเบราว์เซอร์)
   └─ pg_cron: ทุก 15 นาที เรียก push-dispatch / ทุกคืนคำนวณ TDEE
```

---

## 4. ขั้นตอนบันทึกอาหาร (Hybrid AI + ฐานข้อมูล)

### 4.1 ช่องทางบันทึก (เรียงตามความแม่น)

1. ชั่งน้ำหนักจริง (กรัม) — แม่นที่สุด
2. ฉลากโภชนาการ / บาร์โค้ด
3. เมนูประจำ (เคยยืนยันแล้ว)
4. ค้นหาจาก Thai FCD + เลือกปริมาณ
5. ถ่ายรูป → AI ระบุ → จับคู่ฐานข้อมูล
6. พิมพ์อิสระ → AI แยกรายการ → จับคู่ฐานข้อมูล

### 4.2 ขั้นตอนเมื่อถ่ายรูป

1. ย่อรูปฝั่งเครื่อง (ด้านยาวสุด ~1024px, JPEG คุณภาพ ~0.8)
2. ส่งไป `analyze-food` พร้อมข้อความเสริม (ถ้ามี) เช่น "ร้านข้างทาง น้ำมันเยอะ"
3. Gemini ตอบเป็น JSON ตาม schema ข้อ 4.3
4. ระบบจับคู่แต่ละรายการกับ `foods` (Thai FCD + เมนูส่วนตัว) ด้วย fuzzy search (`pg_trgm`) → ได้ตัวเลือก 1–3 อันดับ
5. คำนวณ kcal จากฐานข้อมูล × ปริมาณ + ค่าน้ำมันตามวิธีปรุง
6. **ตรวจไขว้:** เทียบกับ kcal ที่ AI ประเมินเอง ถ้าต่างเกิน 30% → แสดงคำเตือน "ช่วยเช็กปริมาณหน่อย"
7. ถ้า AI ความมั่นใจ < 0.6 หรือมีคำถาม → แสดงคำถามกลับ 1 ข้อ (เช่น "แกงนี้ใส่กะทิไหม")
8. ผู้ใช้ยืนยัน/แก้ไข → บันทึกลง `food_logs` พร้อม `source` และช่วง kcal
9. ระหว่างรอ แสดงฟรานเชสก้าท่า "ดมจาน"

### 4.3 JSON ที่ให้ AI ตอบ

```json
{
  "items": [
    {
      "name_th": "กะเพราหมูสับ",
      "name_en": "stir-fried minced pork with holy basil",
      "components": [
        {"name_th": "ข้าวสวย", "amount": 1.5, "unit": "ทัพพี"},
        {"name_th": "ไข่ดาว", "amount": 1, "unit": "ฟอง"}
      ],
      "cooking_method": "ผัด",
      "oil_level": "ปกติ",
      "has_coconut_milk": false,
      "est_grams": 350,
      "est_kcal_min": 550,
      "est_kcal_max": 750,
      "confidence": 0.82
    }
  ],
  "question": null,
  "notes": "มีไข่ดาวทอดน้ำมันท่วม"
}
```

- `oil_level`: `ไม่มี | น้อย | ปกติ | เยอะ`
- `question`: คำถามสั้น 1 ข้อเมื่อไม่แน่ใจ หรือ `null`

### 4.4 Prompt สำหรับ Gemini (ร่าง)

```
คุณคือผู้ช่วยระบุอาหารไทยจากรูปภาพ
หน้าที่: ระบุเมนู ส่วนประกอบ ปริมาณ วิธีปรุง และระดับน้ำมัน
- ใช้หน่วยไทย: ทัพพี, ช้อนโต๊ะ, ฟอง, ไม้, ถ้วย, แก้ว, จาน
- ถ้ามีวัตถุเทียบขนาด (ช้อน มือ) ให้ใช้ประกอบการประเมิน
- ประเมิน kcal เป็นช่วง (min–max) ไม่ใช่ค่าเดียว
- ระวังน้ำมัน กะทิ น้ำตาล ที่มองไม่เห็น ให้ประเมินเผื่อ
- ถ้าไม่แน่ใจเรื่องที่กระทบแคลอรีมาก ให้ตั้งคำถามใน "question" 1 ข้อ
- ตอบเป็น JSON ตาม schema เท่านั้น ห้ามมีข้อความอื่น
ข้อความเสริมจากผู้ใช้: {user_note}
```

ใช้ `responseMimeType: "application/json"` และ `responseSchema` ของ Gemini เพื่อบังคับรูปแบบ

### 4.5 ค่าน้ำมันเพิ่ม (ค่าเริ่มต้น ปรับได้)

น้ำมัน 1 ช้อนโต๊ะ ≈ 13.5 g ≈ 120 kcal

| วิธีปรุง | น้อย | ปกติ | เยอะ |
|---|---|---|---|
| ผัด | +0.5 ชต. | +1 ชต. | +2 ชต. |
| ทอด | +1 ชต. | +1.5 ชต. | +2.5 ชต. |
| ไข่ดาว/ไข่เจียว | +0.5 ชต. | +1 ชต. | +2 ชต. |
| ต้ม/นึ่ง/ย่าง | 0 | 0 | +0.5 ชต. |

> ใช้เมื่อค่าใน Thai FCD เป็นวัตถุดิบดิบ/ไม่รวมน้ำมัน · ถ้าเป็นเมนูปรุงสำเร็จที่รวมน้ำมันแล้ว ให้บวกเฉพาะส่วนที่ "เยอะกว่าปกติ"

### 4.6 ถ่ายรูปก่อน/หลังกิน

- รูปหลังกิน → AI ประเมิน % ที่เหลือ → ผู้ใช้ปรับด้วยปุ่ม (เหลือ 0 / ¼ / ½ / ¾)
- `eaten_ratio` เก็บใน `food_logs` · kcal ที่นับ = kcal × eaten_ratio
- ให้เหรียญพิเศษ (ดูข้อ 9)

### 4.7 จำกัดการเรียก AI

- เพดานต่อวัน (ค่าเริ่มต้น 30 ครั้ง) เก็บใน `settings`
- นับใน `ai_usage` · เกินเพดาน หรือ API ตอบ 429/5xx → แสดงช่องค้นหาแทนอัตโนมัติ
- ลำดับสำรอง: Gemini → Cloudflare Workers AI (ถ้าเปิดใช้) → ค้นหาเอง

---

## 5. ฐานข้อมูลอาหาร

### 5.1 แหล่งข้อมูล (เรียงตามความน่าเชื่อถือ)

1. **ชั่งเอง / ยืนยันเอง** (`source = 'self_weighed'`)
2. **ฉลากโภชนาการ** (`'label'`)
3. **Thai FCD มหิดล** (`'thai_fcd'`) — เก็บรหัสอ้างอิงของรายการ
4. **ฐานข้อมูลกรมอนามัย** (`'moph'`)
5. **Open Food Facts** (`'off'`)
6. **AI ประมาณ** (`'ai_estimate'`) — ติดป้ายเสมอ

### 5.2 การเตรียมข้อมูลเริ่มต้น

- รวบรวม **เมนูที่กินบ่อย 20–50 รายการ** จาก Thai FCD ด้วยมือ (ไม่ดึงอัตโนมัติจำนวนมาก เพื่อเคารพเงื่อนไขการใช้งาน)
- เก็บค่าต่อ 100 g: kcal, โปรตีน, คาร์บ, ไขมัน, ใยอาหาร, น้ำตาล, โซเดียม
- เพิ่ม `serving_units` ของแต่ละเมนู เช่น ข้าวสวย 1 ทัพพี = 55 g (ค่านี้ต้องชั่งยืนยันเอง)

### 5.3 หน่วยแบบไทย → กรัม (ตาราง `units`)

ค่าตั้งต้นต้องชั่งยืนยันกับภาชนะจริงของผู้ใช้ เช่น ทัพพี, ช้อนโต๊ะ, ช้อนชา, ฟอง, ไม้, ถุง, แก้ว (S/M/L), จาน, ถ้วย

### 5.4 เครื่องดื่ม

- ปุ่มด่วน: กาแฟเย็น, ชาไทย, ชาเขียว, ชานมไข่มุก, น้ำอัดลม, น้ำหวาน
- ตัวเลือกความหวาน: 0 / 25 / 50 / 100 %
- ตัวเลือกขนาดแก้ว + ท็อปปิ้ง (ไข่มุก, วิปครีม)
- ค่าแคลอรีต่อระดับความหวานเก็บเป็นตารางปรับได้

---

## 6. โครงสร้างตาราง (Postgres / Supabase)

```sql
create extension if not exists pg_trgm;

create table profile (
  user_id uuid primary key references auth.users(id),
  display_name text default 'แม่เหมียว',
  sex text check (sex in ('female','male')),
  birth_date date,
  height_cm numeric,
  activity_level text check (activity_level in ('sedentary','light','moderate','active','very_active')),
  goal_rate_kg_per_week numeric default 0.5,
  macro_protein_pct numeric default 0.35,
  macro_carb_pct numeric default 0.35,
  macro_fat_pct numeric default 0.30,
  kcal_floor int default 1200,
  meal_times jsonb default '{"breakfast":"08:00","lunch":"12:00","dinner":"18:00"}',
  timezone text default 'Asia/Bangkok',
  created_at timestamptz default now()
);

create table foods (
  id bigserial primary key,
  user_id uuid references auth.users(id),
  name_th text not null,
  name_en text,
  aliases text[],
  source text not null check (source in ('thai_fcd','moph','label','off','self_weighed','ai_estimate')),
  source_ref text,
  kcal_100g numeric not null,
  protein_100g numeric, carb_100g numeric, fat_100g numeric,
  fiber_100g numeric, sugar_100g numeric, sodium_mg_100g numeric,
  includes_cooking_oil boolean default false,
  is_favorite boolean default false,
  shop_name text,
  default_serving_g numeric,
  created_at timestamptz default now()
);
create index foods_name_trgm on foods using gin (name_th gin_trgm_ops);

create table units (
  id bigserial primary key,
  user_id uuid references auth.users(id),
  food_id bigint references foods(id),
  unit_name text not null,
  grams numeric not null,
  verified boolean default false
);

create table food_logs (
  id bigserial primary key,
  user_id uuid not null references auth.users(id),
  eaten_at timestamptz not null default now(),
  meal text check (meal in ('breakfast','lunch','dinner','snack','drink')),
  food_id bigint references foods(id),
  label text,
  grams numeric,
  eaten_ratio numeric default 1.0,
  oil_tbsp_added numeric default 0,
  kcal numeric not null,
  kcal_min numeric, kcal_max numeric,
  protein_g numeric, carb_g numeric, fat_g numeric,
  sodium_mg numeric,
  source text not null,
  ai_confidence numeric,
  ai_raw jsonb,
  photo_before text, photo_after text,
  note text,
  created_at timestamptz default now()
);
create index food_logs_user_day on food_logs (user_id, eaten_at);

create table weights (
  id bigserial primary key,
  user_id uuid not null references auth.users(id),
  measured_at timestamptz not null,
  kg numeric not null,
  source text default 'manual'
);

create table health_daily (
  user_id uuid not null references auth.users(id),
  day date not null,
  steps int,
  active_kcal numeric,
  sleep_hours numeric,
  primary key (user_id, day)
);

create table water_logs (
  id bigserial primary key,
  user_id uuid not null references auth.users(id),
  logged_at timestamptz default now(),
  ml int not null
);

create table fasting_sessions (
  id bigserial primary key,
  user_id uuid not null references auth.users(id),
  plan text check (plan in ('14:10','16:8','18:6','20:4')),
  started_at timestamptz not null,
  ended_at timestamptz
);

create table targets_history (
  id bigserial primary key,
  user_id uuid not null references auth.users(id),
  effective_from date not null,
  method text check (method in ('formula','adaptive')),
  tdee numeric, kcal_target numeric,
  protein_g numeric, carb_g numeric, fat_g numeric,
  correction_factor numeric default 1.0,
  note text
);

create table coins_ledger (
  id bigserial primary key,
  user_id uuid not null references auth.users(id),
  delta int not null,
  reason text,
  created_at timestamptz default now()
);

create table wardrobe (
  id bigserial primary key,
  user_id uuid not null references auth.users(id),
  item_code text not null,
  equipped boolean default false
);

create table push_subscriptions (
  id bigserial primary key,
  user_id uuid not null references auth.users(id),
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz default now()
);

create table ai_usage (
  user_id uuid not null references auth.users(id),
  day date not null,
  calls int default 0,
  primary key (user_id, day)
);

create table settings (
  user_id uuid primary key references auth.users(id),
  ai_daily_cap int default 30,
  active_kcal_credit_ratio numeric default 0.5,
  notifications_enabled boolean default true,
  quiet_hours jsonb default '{"start":"22:00","end":"07:00"}'
);
```

**RLS:** เปิดทุกตาราง และใช้นโยบายแบบเดียวกัน:

```sql
alter table food_logs enable row level security;
create policy "own rows" on food_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

ตาราง `foods`/`units` ที่ `user_id is null` = ข้อมูลกลาง (อ่านได้อย่างเดียว)

---

## 7. สูตรคำนวณ

### 7.1 BMR (Mifflin–St Jeor)

- หญิง: `BMR = 10×น้ำหนัก(kg) + 6.25×ส่วนสูง(cm) − 5×อายุ − 161`
- ชาย: `BMR = 10×น้ำหนัก(kg) + 6.25×ส่วนสูง(cm) − 5×อายุ + 5`

ความคลาดเคลื่อนรายบุคคลประมาณ ±10% หรือมากกว่า → ใช้เป็น **ค่าเริ่มต้นเท่านั้น**

### 7.2 TDEE เริ่มต้น

| ระดับกิจกรรม | ตัวคูณ |
|---|---|
| sedentary (นั่งทำงาน) | 1.2 |
| light | 1.375 |
| moderate | 1.55 |
| active | 1.725 |
| very_active | 1.9 |

### 7.3 เป้าแคลอรี

```
deficit_per_day = goal_rate_kg_per_week × 7700 / 7
kcal_target = max(TDEE − deficit_per_day, kcal_floor)
```

### 7.4 แบ่งมาโคร

```
protein_g = kcal_target × protein_pct / 4
carb_g    = kcal_target × carb_pct / 4
fat_g     = kcal_target × fat_pct / 9
```

(ตัวอย่างจาก GinFit: 1,200 kcal → 112 / 98 / 40 g ≈ 37/33/30%)

### 7.5 Active Energy จาก Apple Health

```
kcal_bonus = active_kcal × active_kcal_credit_ratio   (ค่าเริ่มต้น 0.5)
```

แสดงแยกเป็น "โบนัสจากการเคลื่อนไหว" ไม่บวกเข้าเป้าหลักโดยตรง

### 7.6 Adaptive TDEE (คำนวณทุกคืน)

เงื่อนไข: มีข้อมูลอย่างน้อย 14 วัน, บันทึกอาหารครบ ≥ 80% ของวัน, มีน้ำหนัก ≥ 8 ค่า

```
น้ำหนักแนวโน้ม = ค่าเฉลี่ยเคลื่อนที่ 7 วัน (หรือ EMA α = 0.1)
Δkg = น้ำหนักแนวโน้มวันสุดท้าย − วันแรกในช่วง
TDEE_observed = kcal_เฉลี่ยต่อวันที่บันทึก − (Δkg × 7700 / จำนวนวัน)
TDEE_new = 0.7 × TDEE_เดิม + 0.3 × TDEE_observed     (ปรับทีละน้อย กันแกว่ง)
```

- ใช้ช่วงข้อมูลย้อนหลัง 21–28 วัน
- ถ้าวันไหนบันทึกไม่ครบ → ไม่นับวันนั้น
- บันทึกผลลง `targets_history` (`method = 'adaptive'`)

### 7.7 ค่าชดเชยการบันทึกส่วนตัว (Correction factor)

```
correction_factor = TDEE_observed_จากน้ำหนัก / TDEE_ที่คาดจากสูตร
```

- ใช้เพื่อ **แสดงผล** เช่น "บันทึกไว้ 1,200 kcal → ประมาณการจริง ~1,380 kcal"
- จำกัดค่า 0.8–1.5 เพื่อกันค่าผิดปกติ
- ใช้ร่วมกับมื้อปรับเทียบ (ชั่งน้ำหนักอาหารจริงเทียบกับ AI สัปดาห์ละ 1–2 มื้อ) เพื่อแยกว่าความคลาดเคลื่อนมาจาก AI หรือจากสูตร

### 7.8 ตัวกันความปลอดภัย

- `kcal_target` ไม่ต่ำกว่า `kcal_floor` (ค่าเริ่มต้น 1,200 — ควรปรึกษาแพทย์/นักโภชนาการก่อนลดต่ำกว่านี้)
- ถ้าน้ำหนักแนวโน้มลด > 1% ของน้ำหนักตัว/สัปดาห์ ติดกัน 2 สัปดาห์ → แสดงคำเตือนและแนะนำให้เพิ่มแคลอรี
- ข้อความในแอประบุชัดว่าไม่ใช่คำแนะนำทางการแพทย์

---

## 8. ฟีเจอร์และหน้าจอ

### 8.1 หน้าหลัก (วันนี้)

- การ์ดใหญ่: kcal ที่เหลือ + วงแหวนโปรตีน/คาร์บ/ไขมัน + ฟรานเชสก้า (ท่าตามสถานะ)
- ช่วง kcal ที่บันทึกวันนี้ (ต่ำสุด–สูงสุด) และค่าประมาณจริงหลังชดเชย
- รายการมื้อวันนี้ แยกเช้า/กลางวัน/เย็น/ของว่าง/เครื่องดื่ม
- ปุ่มลัด: 📷 ถ่ายรูป · 🔎 ค้นหา · ⭐ เมนูประจำ · 🥤 เครื่องดื่ม · 🍬 กินเล่น · 💧 น้ำ
- โซเดียมวันนี้ + น้ำดื่ม

### 8.2 หน้าบันทึกอาหาร

- ผลจาก AI + ตัวเลือกจับคู่ฐานข้อมูล 1–3 อันดับ
- ปุ่มปริมาณ: ½ · 1 · 1.5 · 2 · กรอกกรัม
- ปุ่มน้ำมัน: ไม่มี · น้อย · ปกติ · เยอะ
- ป้ายที่มาของตัวเลข (FCD / ฉลาก / ชั่งเอง / AI ประมาณ)
- ปุ่ม "บันทึกเป็นเมนูประจำ" + ชื่อร้าน

### 8.3 แนะนำมื้อถัดไป

- ดึงจาก `foods` ที่ผู้ใช้เคยกิน (เมนูประจำ) เท่านั้น
- เงื่อนไข: kcal ≤ kcal ที่เหลือ × 1.05 และเรียงตามโปรตีนที่ยังขาด
- แสดง 3 ตัวเลือก

### 8.4 น้ำหนัก

- บันทึกเอง หรือรับจาก Apple Health (ตาชั่งอัจฉริยะ)
- กราฟ: ค่ารายวัน (จุด) + แนวโน้ม 7 วัน (เส้น)
- แสดงอัตราลดต่อสัปดาห์

### 8.5 IF (อดอาหารเป็นช่วง)

- แผน 14:10 / 16:8 / 18:6 / 20:4
- ตัวนับถอยหลัง + ฟรานเชสก้าท่า "งีบรอ"
- แจ้งเตือนเมื่อหมดช่วงอด

### 8.6 สรุปรายสัปดาห์ (ทุกวันจันทร์เช้า)

- เฉลี่ย kcal/วัน, จำนวนวันที่อยู่ในเป้า, น้ำหนักแนวโน้มเปลี่ยนเท่าไร
- ข้อสังเกตจากข้อมูลจริง เช่น "วันที่นอน < 6 ชม. กินเกินเป้าเฉลี่ย +X kcal", "เสาร์–อาทิตย์เกินเป้า"
- เมนูที่ทำให้เกินเป้าบ่อยที่สุด 3 อันดับ
- (ทางเลือก) ให้ AI เรียบเรียงเป็นภาษาพูด โดยส่งเฉพาะตัวเลขสรุป ไม่ส่งข้อมูลส่วนตัว

### 8.7 ตั้งค่า

- โปรไฟล์และเป้าหมาย, สัดส่วนมาโคร, kcal_floor
- เวลามื้อ, ช่วงห้ามรบกวน, เปิด/ปิดแจ้งเตือนแต่ละแบบ
- เพดาน AI ต่อวัน, ตัวคูณ Active Energy
- Export CSV ทุกตาราง

---

## 9. มาสคอต: ฟรานเชสก้า

สุนัขพันธุ์เยอรมันเชพเพิร์ด · ใช้ชื่อเต็ม **"ฟรานเชสก้า"** ทุกที่ (ไม่ย่อ) · เรียกผู้ใช้ว่า "แม่เหมียว" (เปลี่ยนได้ใน `profile.display_name`)

### 9.1 สถานะและเงื่อนไข

| สถานะ | เงื่อนไข | ท่าทาง | ตัวอย่างข้อความ |
|---|---|---|---|
| ปกติ | ค่าเริ่มต้น | นั่งหูตั้ง | "ฟรานเชสก้าพร้อมแล้ว วันนี้กินอะไรดี" |
| หิว | เลยเวลามื้อ + 60 นาที และยังไม่บันทึกมื้อนั้น | หูลู่ ตาละห้อย | "ฟรานเชสก้าหิวแล้ว แม่เหมียวป้อนหน่อย" |
| ดมจาน | ระหว่าง AI วิเคราะห์รูป | ก้มดมจาน | "ฟรานเชสก้ากำลังดมจานอยู่..." |
| อิ่มพอดี | kcal วันนี้อยู่ในช่วง ±10% ของเป้า (หลังมื้อเย็น) | ยิ้ม แลบลิ้น | "อิ่มพอดีเลย ฟรานเชสก้าภูมิใจในแม่เหมียว" |
| กินเกิน | kcal > เป้า + 15% | นอนพุงป่อง | "ฟรานเชสก้าจุกนิดนึง พรุ่งนี้ค่อยว่ากันใหม่นะ" |
| อด IF | อยู่ในช่วงอด | งีบ มี z z | "ฟรานเชสก้างีบรอ เหลืออีก 3 ชม. 20 นาที" |
| สตรีค | บันทึกครบ ≥ 7 วันติด | นั่งตรง มีเหรียญ | "7 วันติด! ฟรานเชสก้าขอมอบเหรียญให้" |

> ข้อความต้องไม่ตำหนิหรือสร้างความรู้สึกผิด โดยเฉพาะตอนกินเกิน

### 9.2 เหรียญ

| การกระทำ | เหรียญ |
|---|---|
| บันทึกมื้อ (ทุกช่องทาง) | +5 |
| ถ่ายรูปหลังกิน | +3 |
| ชั่งน้ำหนักอาหารจริง (มื้อปรับเทียบ) | +10 |
| ชั่งน้ำหนักตัว | +3 |
| อยู่ในช่วงเป้าทั้งวัน | +15 |
| สตรีค 7 วัน | +50 |

**ไม่มีการซื้อเหรียญด้วยเงิน และไม่มีกล่องสุ่ม**

### 9.3 ของแต่งตัว

ผ้าพันคอ, ปลอกคอ, หมวก, แว่น, เสื้อกั๊ก — แต่ละชิ้นมีราคาเหรียญคงที่ (ไม่สุ่ม)

### 9.4 งานภาพ

- รูปแบบ SVG (ขนาดเล็ก, ปรับสีได้, เปลี่ยนท่าด้วยการสลับชิ้นส่วน หู/ตา/ปาก)
- สีหลัก: น้ำตาลแทน `#C8873E`, อานสีดำ `#2B2118`, ปากครีม `#EBC58F`
- ทำแอนิเมชันง่ายๆ ด้วย CSS (หางกระดิก, หูขยับ)

---

## 10. การแจ้งเตือน (Web Push)

### 10.1 เงื่อนไขการใช้บน iPhone

- iOS 16.4 ขึ้นไป
- ต้องเปิดเว็บใน Safari → แชร์ → "เพิ่มไปยังหน้าจอโฮม" → เปิดจากไอคอน → กดอนุญาตแจ้งเตือน
- **ข้อจำกัด:** ทำ Live Activity / Dynamic Island / การ์ดใหญ่บนหน้าจอล็อกแบบ GinFit ไม่ได้

### 10.2 ประเภทการแจ้งเตือน

| ชนิด | เวลา/เงื่อนไข | ข้อความตัวอย่าง |
|---|---|---|
| มื้ออาหาร | เวลามื้อ + 60 นาที และยังไม่บันทึก | "ฟรานเชสก้าหิวแล้ว แม่เหมียวป้อนหน่อย" |
| สรุปเย็น | 20:00 | "วันนี้เหลืออีก 320 kcal โปรตีนขาด 25 g" |
| ชั่งน้ำหนัก | เช้า (ปรับได้) ถ้ายังไม่ชั่ง | "ขึ้นตาชั่งก่อนกินข้าวนะ" |
| IF | หมดช่วงอด | "หมดช่วงอดแล้ว กินได้เลย" |
| สรุปสัปดาห์ | จันทร์ 08:00 | "สรุปสัปดาห์ของแม่เหมียวพร้อมแล้ว" |

### 10.3 กติกา

- ไม่ส่งในช่วงห้ามรบกวน
- เรียนรู้เวลามื้อจริง: ใช้ค่ามัธยฐานของเวลาบันทึก 14 วันล่าสุดแทนค่าตั้งต้น
- ไม่เกิน 4 การแจ้งเตือนต่อวัน
- `pg_cron` ทุก 15 นาที → `push-dispatch` ตรวจเงื่อนไขและส่ง

---

## 11. เชื่อม Apple Health (ผ่าน Shortcuts)

### 11.1 Edge Function `health-ingest`

- รับ `POST` JSON: `{ "day": "2026-12-05", "steps": 8200, "active_kcal": 310, "sleep_hours": 6.5, "weight_kg": 0 }`
- ยืนยันตัวตนด้วย **token ส่วนตัวแบบยาว** (เก็บใน Supabase secret และใน Shortcut ของผู้ใช้เท่านั้น)
- upsert ลง `health_daily` และ `weights` (ถ้า weight_kg > 0)

### 11.2 ขั้นตอนสร้าง Shortcut (ภาพรวม)

1. แอปคำสั่งลัด → ระบบอัตโนมัติ → เวลาของวัน 23:30 → ทุกวัน → เรียกใช้ทันที
2. "ค้นหาตัวอย่างสุขภาพ" → ก้าว (วันนี้) → รวม
3. "ค้นหาตัวอย่างสุขภาพ" → พลังงานที่ใช้ขณะเคลื่อนไหว (วันนี้) → รวม
4. "ค้นหาตัวอย่างสุขภาพ" → การนอน (เมื่อคืน) → รวมเวลานอนจริง
5. "ค้นหาตัวอย่างสุขภาพ" → น้ำหนัก (ล่าสุดวันนี้)
6. "พจนานุกรม" รวมค่าทั้งหมด
7. "รับเนื้อหาของ URL" → POST → URL ของ `health-ingest` → Header `Authorization: Bearer <token>` → Body JSON

(จะทำเอกสารแบบมีภาพหน้าจอแยกตอนติดตั้งจริง)

---

## 12. PWA และการใช้งานออฟไลน์

- `manifest.json`: ชื่อ "ฟรานเชสก้า", ไอคอนฟรานเชสก้า, `display: standalone`, สีธีม
- Service Worker: แคชหน้าเว็บและไฟล์ภาพ, รับ push
- บันทึกตอนออฟไลน์ → เก็บใน IndexedDB → ซิงก์เมื่อออนไลน์
- รูปที่ถ่ายตอนออฟไลน์ → เข้าคิวรอวิเคราะห์

---

## 13. ความปลอดภัยและความเป็นส่วนตัว

- Supabase โปรเจกต์แยกเฉพาะ ไม่ใช้ร่วมกับระบบงาน และไม่โฮสต์บนเซิร์ฟเวอร์มหาวิทยาลัย
- RLS ทุกตาราง · ใช้ `anon key` ฝั่งหน้าเว็บเท่านั้น · `service_role` อยู่ใน Edge Function
- Gemini API key และ health token เก็บใน Supabase Secrets เท่านั้น ห้ามอยู่ในโค้ดหน้าเว็บหรือ GitHub
- ส่งไป AI เฉพาะรูปอาหาร + ข้อความเกี่ยวกับอาหาร
- รูปที่เก็บ: ย่อขนาด, Storage bucket แบบ private, ลบอัตโนมัติหลัง 90 วัน (ปรับได้)
- Export CSV และปุ่มลบข้อมูลทั้งหมด

---

## 14. การวัดความแม่นยำของระบบ

- **มื้อปรับเทียบ:** สัปดาห์ละ 1–2 มื้อ ชั่งทุกส่วนผสม → เก็บคู่ (AI ประมาณ, ค่าจริง)
- ตัวชี้วัด: ค่าคลาดเคลื่อนเฉลี่ย (%) และทิศทาง (นับขาด/นับเกิน) แยกตามประเภทอาหาร (ผัด/ทอด/แกงกะทิ/ต้ม/เครื่องดื่ม)
- หน้า "ความแม่นของระบบ" แสดงตัวเลขเหล่านี้ + correction factor ปัจจุบัน
- เป้า: ความคลาดเคลื่อนรายวันหลังเดือนแรก ≤ ±10–15%

---

## 15. แผนการพัฒนา

### เฟส 1 — MVP (ใช้งานได้จริง)

- [ ] สร้าง Supabase โปรเจกต์ + ตาราง + RLS
- [ ] ล็อกอิน Magic link
- [ ] หน้าตั้งค่าโปรไฟล์ + คำนวณเป้า (ข้อ 7.1–7.4)
- [ ] ฐานข้อมูลเมนูเริ่มต้น 20–50 รายการ (Thai FCD)
- [ ] บันทึกด้วยค้นหา + ปริมาณ + น้ำมัน
- [ ] Edge Function `analyze-food` (Gemini) + จับคู่ฐานข้อมูล + ตรวจไขว้
- [ ] หน้าหลักสรุป kcal/มาโคร + ฟรานเชสก้า 3 ท่า (ปกติ/หิว/อิ่มพอดี)
- [ ] บันทึกน้ำหนัก + กราฟแนวโน้ม
- [ ] PWA ติดตั้งบน iPhone ได้

### เฟส 2

- [ ] เมนูประจำ + ร้านประจำ
- [ ] ถ่ายรูปก่อน/หลังกิน
- [ ] เครื่องดื่ม + ระดับความหวาน
- [ ] Web Push + pg_cron
- [ ] Shortcut Apple Health + `health-ingest`
- [ ] IF timer
- [ ] เหรียญ + ของแต่งตัว + ท่าทางฟรานเชสก้าครบ
- [ ] บาร์โค้ด (Open Food Facts)
- [ ] ออฟไลน์ + ซิงก์

### เฟส 3 (หลังมีข้อมูล 3–4 สัปดาห์)

- [ ] Adaptive TDEE + correction factor
- [ ] แนะนำมื้อถัดไป
- [ ] สรุปรายสัปดาห์
- [ ] หน้าความแม่นของระบบ
- [ ] เรียนรู้เวลามื้อจริงสำหรับแจ้งเตือน

---

## 16. สิ่งที่ต้องได้จากผู้ใช้ก่อนเริ่ม

1. **อนุมัติสร้าง Supabase โปรเจกต์ใหม่** (ผ่าน Supabase ที่เชื่อมไว้ หรือสร้างเอง)
2. **รายการเมนูที่กินบ่อย 20–50 รายการ** (รวมเครื่องดื่ม/ร้านประจำ)
3. **Gemini API key** — สร้างที่ aistudio.google.com แล้วใส่ใน Supabase Secrets เอง (ไม่ต้องส่งในแชต)
4. **ข้อมูลโปรไฟล์** — กรอกในแอปตอนใช้ครั้งแรก
5. **เวลามื้ออาหารปกติ**
6. **บัญชี GitHub** ที่จะใช้โฮสต์หน้าเว็บ

---

## 17. ข้อจำกัดที่ยอมรับ

- ไม่มี Live Activity / Dynamic Island / วิดเจ็ตใหญ่บนหน้าจอล็อก (ต้องใช้แอป iOS เนทีฟ + Apple Developer ซึ่งมีค่าใช้จ่าย)
- ดึง Apple Health ได้วันละครั้งผ่าน Shortcuts ไม่ใช่แบบเรียลไทม์
- ความแม่นช่วงสัปดาห์แรกขึ้นกับสูตรและ AI (คลาดเคลื่อนได้มาก) จะดีขึ้นเมื่อระบบปรับจากน้ำหนักจริง
- ระบบนี้ช่วยประมาณการ ไม่ใช่คำแนะนำทางการแพทย์
