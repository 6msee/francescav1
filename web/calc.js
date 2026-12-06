// สูตรคำนวณตามสเปกข้อ 4.5 และ 7 — ไม่มีการเรียกเครือข่าย ทดสอบแยกได้

export const TZ = 'Asia/Bangkok';

export const ACTIVITY = {
  sedentary:   { mult: 1.2,   th: 'นั่งทำงาน แทบไม่ออกกำลัง' },
  light:       { mult: 1.375, th: 'ออกกำลังเบาๆ 1–3 วัน/สัปดาห์' },
  moderate:    { mult: 1.55,  th: 'ออกกำลังปานกลาง 3–5 วัน/สัปดาห์' },
  active:      { mult: 1.725, th: 'ออกกำลังหนัก 6–7 วัน/สัปดาห์' },
  very_active: { mult: 1.9,   th: 'ใช้แรงงานหนัก/ซ้อมวันละ 2 ครั้ง' },
};

export const KCAL_PER_KG = 7700;

export function ageOn(birthDate, today = new Date()) {
  const b = new Date(birthDate);
  let a = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) a--;
  return a;
}

// 7.1 Mifflin–St Jeor
export function bmr({ sex, kg, cm, age }) {
  const base = 10 * kg + 6.25 * cm - 5 * age;
  return sex === 'male' ? base + 5 : base - 161;
}

// 7.2–7.4
export function formulaTargets(profile, kg, today = new Date()) {
  const age = ageOn(profile.birth_date, today);
  const b = bmr({ sex: profile.sex, kg, cm: Number(profile.height_cm), age });
  const tdee = b * ACTIVITY[profile.activity_level].mult;
  const deficit = Number(profile.goal_rate_kg_per_week) * KCAL_PER_KG / 7;
  const raw = tdee - deficit;
  const floor = Number(profile.kcal_floor ?? 1200);
  const kcal_target = Math.max(raw, floor);
  return {
    bmr: b, tdee, deficit, kcal_target, floored: raw < floor,
    ...macros(kcal_target, profile, kg),
  };
}

// น้ำหนักที่ใช้คิดโปรตีน: ปกติใช้น้ำหนักจริง ถ้า BMI ≥ 30 ใช้น้ำหนักที่ BMI 27.5 (กันเป้าสูงเกินจริงจากไขมัน)
export function proteinRefKg(kg, heightCm) {
  const h = Number(heightCm) / 100;
  if (!h || !kg) return Number(kg) || 0;
  const bmi = kg / (h * h);
  return bmi >= 30 ? 27.5 * h * h : Number(kg);
}

// โปรตีน = กรัมต่อกก. × น้ำหนัก (ไม่เกิน 40% ของพลังงาน) → พลังงานที่เหลือแบ่งให้คาร์บ:ไขมัน ตามสัดส่วนที่เลือก
// ถ้าไม่มีกรัมต่อกก. (ข้อมูลเก่า) ใช้แบบเปอร์เซ็นต์เดิม
export function macros(kcal, p, kg) {
  const gpk = Number(p.protein_g_per_kg);
  if (!gpk || !kg) {
    return {
      protein_g: kcal * Number(p.macro_protein_pct) / 4,
      carb_g:    kcal * Number(p.macro_carb_pct) / 4,
      fat_g:     kcal * Number(p.macro_fat_pct) / 9,
    };
  }
  const protein_g = Math.min(gpk * proteinRefKg(kg, p.height_cm), kcal * 0.40 / 4);
  const rest = Math.max(0, kcal - protein_g * 4);
  const c = Number(p.macro_carb_pct ?? 0.35), f = Number(p.macro_fat_pct ?? 0.30);
  const cShare = c + f > 0 ? c / (c + f) : 0.55;
  return { protein_g, carb_g: rest * cShare / 4, fat_g: rest * (1 - cShare) / 9 };
}

export const PROTEIN_LEVELS = [
  [1.2, '1.2 g/kg · ทั่วไป'],
  [1.6, '1.6 g/kg · แนะนำตอนลดน้ำหนัก'],
  [2.0, '2.0 g/kg · ออกกำลัง/เวทหนัก'],
];

// 4.5 ค่าน้ำมันเพิ่ม (หน่วย: ช้อนโต๊ะ)
export const OIL_KCAL_PER_TBSP = 120;
export const OIL_G_PER_TBSP = 13.5;
export const OIL_LEVELS = ['ไม่มี', 'น้อย', 'ปกติ', 'เยอะ'];
export const OIL_TABLE = {
  'ผัด':           { 'ไม่มี': 0, 'น้อย': 0.5, 'ปกติ': 1,   'เยอะ': 2 },
  'ทอด':           { 'ไม่มี': 0, 'น้อย': 1,   'ปกติ': 1.5, 'เยอะ': 2.5 },
  'ไข่ดาว/ไข่เจียว': { 'ไม่มี': 0, 'น้อย': 0.5, 'ปกติ': 1,   'เยอะ': 2 },
  'ต้ม/นึ่ง/ย่าง':    { 'ไม่มี': 0, 'น้อย': 0,   'ปกติ': 0,   'เยอะ': 0.5 },
};

export function methodFromText(t = '') {
  if (/ไข่ดาว|ไข่เจียว/.test(t)) return 'ไข่ดาว/ไข่เจียว';
  if (/ทอด/.test(t)) return 'ทอด';
  if (/ผัด/.test(t)) return 'ผัด';
  return 'ต้ม/นึ่ง/ย่าง';
}

// ถ้าเมนูรวมน้ำมันแล้ว บวกเฉพาะส่วนที่เกิน "ปกติ"
export function oilTbsp(method, level, includesOil) {
  const row = OIL_TABLE[method] ?? OIL_TABLE['ต้ม/นึ่ง/ย่าง'];
  const v = row[level] ?? 0;
  return includesOil ? Math.max(0, v - row['ปกติ']) : v;
}

// ความไม่แน่นอนตามแหล่งที่มา (สัดส่วน ±)
export const SOURCE_UNCERTAINTY = {
  self_weighed: 0.05, label: 0.10, thai_fcd: 0.15, moph: 0.15, off: 0.15,
  ai_estimate: 0.30, manual: 0.25,
};
export const SOURCE_TH = {
  self_weighed: 'ชั่งเอง', label: 'ฉลาก', thai_fcd: 'Thai FCD', moph: 'กรมอนามัย',
  off: 'Open Food Facts', ai_estimate: 'AI ประมาณ', manual: 'กรอกเอง',
};

export function computeEntry(food, grams, oil = 0, { ratio = 1, unitVerified = true } = {}) {
  const f = grams / 100;
  const n = (x) => (x == null ? null : Number(x) * f);
  const kcal = (Number(food.kcal_100g) * f + oil * OIL_KCAL_PER_TBSP) * ratio;
  let u = SOURCE_UNCERTAINTY[food.source] ?? 0.2;
  if (!unitVerified) u += 0.10;
  const fat = n(food.fat_100g);
  return {
    kcal,
    kcal_min: kcal * (1 - u),
    kcal_max: kcal * (1 + u),
    protein_g: mul(n(food.protein_100g), ratio),
    carb_g: mul(n(food.carb_100g), ratio),
    fat_g: mul((fat ?? 0) + oil * OIL_G_PER_TBSP, ratio),
    sodium_mg: mul(n(food.sodium_mg_100g), ratio),
  };
}
const mul = (x, r) => (x == null ? null : x * r);

// ---------- เวลาไทย ----------

export function ymd(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d); // YYYY-MM-DD
}
export function dayRange(day = ymd()) {
  const start = new Date(`${day}T00:00:00+07:00`);
  return { start, end: new Date(start.getTime() + 86400000) };
}
export function minutesNow(d = new Date()) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d);
  const g = (t) => Number(p.find((x) => x.type === t).value);
  return g('hour') * 60 + g('minute');
}
export const hhmmToMin = (s = '00:00') => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

export function defaultMeal(mealTimes, now = new Date()) {
  // มื้อที่เป็น null = ไม่ได้ทานประจำ แต่ใช้เวลาปกติเดาว่ากำลังบันทึกมื้อไหน (เผื่อวันที่ทาน)
  const m = minutesNow(now);
  const t = { breakfast: hhmmToMin(mealTimes?.breakfast ?? '08:00'),
              lunch: hhmmToMin(mealTimes?.lunch ?? '12:00'),
              dinner: hhmmToMin(mealTimes?.dinner ?? '18:00') };
  const near = (meal) => m >= t[meal] - 90 && m <= t[meal] + 180;
  const order = ['dinner', 'lunch', 'breakfast'];
  return order.find((meal) => mealTimes?.[meal] && near(meal))
      ?? order.find((meal) => near(meal))
      ?? 'snack';
}

// ---------- วันที่แบบไทย (พ.ศ.) ----------
// ภายในเก็บเป็น YYYY-MM-DD (ค.ศ.) ตามมาตรฐานฐานข้อมูล แสดงผลเป็น พ.ศ. เสมอ

export const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
export const TH_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const TH_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
export const TH_DAYS_SHORT = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
export const toBE =(y) => Number(y) + 543;

const parts = (day) => day.split('-').map(Number);
export function weekday(day) { const [y, m, d] = parts(day); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }

// thaiDate('2026-12-05') → "5 ธันวาคม 2569"; {short:true} → "5 ธ.ค. 69"; {weekday:true} → "วันเสาร์ที่ 5 ธันวาคม 2569"
export function thaiDate(day, { short = false, weekday: wd = false, year = true } = {}) {
  if (day instanceof Date) day = ymd(day);
  const [y, m, d] = parts(day);
  const mon = short ? TH_MONTHS_SHORT[m - 1] : TH_MONTHS[m - 1];
  const yy = year ? ' ' + (short ? String(toBE(y)).slice(-2) : toBE(y)) : '';
  const s = `${d} ${mon}${yy}`;
  return wd ? `วัน${TH_DAYS[weekday(day)]}ที่ ${s}` : s;
}

export function addDays(day, n) {
  const [y, m, d] = parts(day);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// วัน + เวลาไทย → Date
export const atBangkok = (day, hhmm = '12:00') => new Date(`${day}T${hhmm}:00+07:00`);
export function hhmm(d = new Date()) {
  const m = minutesNow(d);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export function thaiDateTime(d) { d = new Date(d); return `${thaiDate(ymd(d), { short: true })} · ${hhmm(d)} น.`; }

// ---------- สตรีค ----------
// นับวันติดต่อกันที่มีบันทึกอาหาร นับจากวันนี้ (หรือเมื่อวาน ถ้าวันนี้ยังไม่บันทึก)
export function streak(days, today = ymd()) {
  const set = new Set(days);
  const includesToday = set.has(today);
  let d = includesToday ? today : addDays(today, -1), count = 0;
  while (set.has(d)) { count++; d = addDays(d, -1); }
  return { count, includesToday };
}

// ---------- น้ำหนัก ----------

// ค่าเดียวต่อวัน (ค่าล่าสุดของวัน) แล้วเฉลี่ยย้อนหลัง 7 วันปฏิทิน
export function weightTrend(rows) {
  const byDay = new Map();
  for (const r of [...rows].sort((a, b) => new Date(a.measured_at) - new Date(b.measured_at))) {
    byDay.set(ymd(new Date(r.measured_at)), Number(r.kg));
  }
  const days = [...byDay.keys()].sort();
  return days.map((d) => {
    const t = new Date(`${d}T00:00:00+07:00`).getTime();
    const win = days.filter((x) => {
      const tx = new Date(`${x}T00:00:00+07:00`).getTime();
      return tx <= t && tx > t - 7 * 86400000;
    });
    const avg = win.reduce((s, x) => s + byDay.get(x), 0) / win.length;
    return { day: d, kg: byDay.get(d), trend: avg };
  });
}

// อัตราเปลี่ยนต่อสัปดาห์จากแนวโน้ม 14 วันล่าสุด (ต้องมีข้อมูลห่างกัน ≥ 7 วัน)
export function weeklyRate(trend) {
  if (trend.length < 2) return null;
  const last = trend[trend.length - 1];
  const tLast = new Date(last.day).getTime();
  const first = trend.find((p) => tLast - new Date(p.day).getTime() <= 14 * 86400000);
  const spanDays = (tLast - new Date(first.day).getTime()) / 86400000;
  if (spanDays < 7) return null;
  return (last.trend - first.trend) / spanDays * 7;
}
