// ลูกเล่นภาพเคลื่อนไหวเล็กๆ (DOM + CSS ล้วน ไม่ใช้ไลบรารี) — ปิดอัตโนมัติถ้าเครื่องตั้ง "ลดการเคลื่อนไหว"
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLORS = ['#D9B66E', '#B0823A', '#F1D9A8', '#C8644F', '#5E86C4', '#7A5BC7', '#2E8B57'];

// พลุกระดาษจากด้านบนจอ
export function confetti(n = 70) {
  if (calm()) return;
  const box = document.createElement('div');
  box.className = 'fx-confetti'; box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const s = 6 + Math.random() * 7;
    p.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s * (Math.random() < .5 ? .45 : 1)}px;`
      + `background:${COLORS[i % COLORS.length]};border-radius:${Math.random() < .3 ? '50%' : '2px'};`
      + `--dx:${(Math.random() - .5) * 160}px;--r:${(Math.random() - .5) * 1080}deg;`
      + `animation-duration:${1.6 + Math.random() * 1.4}s;animation-delay:${Math.random() * .25}s`;
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3400);
}

// ข้อความ/อีโมจิลอยขึ้นจากจุดที่กำหนด
export function floatUp(text, x, y, { cls = '', count = 1, spread = 0 } = {}) {
  if (calm()) return;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = `fx-float ${cls}`; el.textContent = text; el.setAttribute('aria-hidden', 'true');
    el.style.left = `${x + (Math.random() - .5) * spread}px`; el.style.top = `${y}px`;
    el.style.animationDelay = `${i * 0.09}s`;
    el.style.setProperty('--dx', `${(Math.random() - .5) * 50}px`);
    document.body.append(el);
    setTimeout(() => el.remove(), 1600 + i * 90);
  }
}

// เหรียญเด้งที่ป้ายเหรียญมุมขวาบน
export function coinPop(delta) {
  const pill = document.querySelector('.topbar .pill');
  if (pill) {
    const r = pill.getBoundingClientRect();
    floatUp(`+${delta}`, r.left + r.width / 2, r.bottom, { cls: 'coin' });
    pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump');
  }
  if (delta >= 5) confetti(delta >= 50 ? 140 : 60);
}

// เด้งองค์ประกอบ (ใส่คลาสชั่วคราว)
export function bounce(el, cls = 'boing') {
  if (!el || calm()) return;
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
}
