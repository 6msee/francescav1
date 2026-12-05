# ฟรานเชสก้า — แอปนับแคลอรีส่วนตัว (เฟส 1)

สเปกเต็ม: [Francesca-Calorie-App-Spec.md](Francesca-Calorie-App-Spec.md)

## โครงสร้าง

```
web/                         หน้าเว็บ PWA (vanilla JS, ไม่ต้อง build) → โฮสต์บน GitHub Pages
  index.html  app.js         หน้าจอทั้งหมด (ล็อกอิน, โปรไฟล์, วันนี้, ค้นหา, ถ่ายรูป, น้ำหนัก, ตั้งค่า)
  calc.js                    สูตร BMR/TDEE/เป้า/น้ำมัน/แนวโน้มน้ำหนัก (สเปกข้อ 4.5, 7)
  francesca.js               มาสคอต SVG 5 ท่า (ปกติ/หิว/อิ่มพอดี/ดมจาน/จุก)
  config.js                  URL + anon key ของ Supabase (ต้องแก้)
  sw.js  manifest.json icons/
supabase/
  migrations/…_init.sql      ตาราง + RLS + ฟังก์ชันค้นหา + trigger
  functions/analyze-food/    Edge Function เรียก Gemini
dev-server.mjs               เซิร์ฟเวอร์ทดสอบในเครื่อง (node dev-server.mjs)
```

## ติดตั้ง

1. **Supabase:** สร้างโปรเจกต์ใหม่ (Free plan, region Singapore) แล้วรัน `supabase/migrations/20261205000001_init.sql`
   (SQL Editor หรือ `supabase db push`)
2. **Auth:**
   - Authentication → URL Configuration: ใส่ URL ของ GitHub Pages ใน Site URL และ Redirect URLs
   - ล็อกอินด้วยอีเมล + รหัสผ่าน (Magic link เป็นทางเลือกสำรอง) เพราะบน iPhone ลิงก์ในอีเมลจะเปิดใน Safari
     ไม่ใช่ในแอปที่เพิ่มไว้บนหน้าจอโฮม และ Free plan แก้เทมเพลตอีเมลเพื่อใส่รหัส OTP ไม่ได้ถ้าไม่ตั้ง custom SMTP
   - สมัครครั้งแรก → กดลิงก์ยืนยันในอีเมล 1 ครั้ง → กลับมาเข้าสู่ระบบ
   - หลังล็อกอินครั้งแรกแล้ว: ปิด "Allow new users to sign up" เพื่อไม่ให้คนอื่นสมัครได้
3. **Gemini:** สร้าง key ที่ aistudio.google.com แล้ว
   ```
   supabase secrets set GEMINI_API_KEY=...
   supabase functions deploy analyze-food
   ```
   (ไม่บังคับ) `GEMINI_MODEL` เปลี่ยนโมเดล, `ALLOWED_ORIGIN` จำกัดโดเมนเว็บ เช่น `https://<user>.github.io`
4. **เว็บ:** แก้ `web/config.js` ใส่ Project URL และ anon/publishable key แล้ว push โฟลเดอร์ `web/` ขึ้น GitHub Pages
5. **iPhone:** เปิดใน Safari → แชร์ → เพิ่มไปยังหน้าจอโฮม

## ข้อมูลอาหาร

ฐานข้อมูลเริ่มต้นมีแค่น้ำมันพืชกับหน่วยทั่วไป ให้เพิ่มเมนูที่กินบ่อย 20–50 รายการผ่านหน้า "เพิ่มอาหารใหม่"
โดยดูค่าต่อ 100 g จาก Thai FCD (มหิดล) ด้วยตัวเอง และใส่รหัสอ้างอิงไว้ (สเปกข้อ 5.2)
ค่าหน่วยไทย (ทัพพี ฯลฯ) เป็นค่าประมาณ ควรชั่งยืนยันกับภาชนะจริง

## สิ่งที่แก้จากสเปก v0.1

- RLS ของ `foods`/`units` แยกนโยบาย: อ่านข้อมูลกลางได้ เขียนได้เฉพาะของตัวเอง
- ค้นหาครอบคลุมชื่อไทย/อังกฤษ/คำค้น/ชื่อร้าน (ilike + pg_trgm เรียงลำดับ — pg_trgm แยกคำไทยได้ไม่ดี)
- ตัดวันตามเวลาไทย (`local_day`, view `daily_totals`)
- `calibration_meals` สำหรับคำนวณ correction factor จากมื้อปรับเทียบ (เฟส 3)
- `wardrobe_items` เก็บรายการของแต่งตัว + ราคา
- ล็อกอินด้วยอีเมล + รหัสผ่าน (แทน Magic link อย่างเดียว)
