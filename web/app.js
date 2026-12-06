import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import * as C from './calc.js';
import { francesca, POSE_MSG } from './francesca.js';
import { icon } from './icons.js';
import * as fx from './fx.js';

const $app = document.getElementById('app');
const $tabbar = document.getElementById('tabbar');
const configured = !SUPABASE_URL.includes('YOUR-') && !SUPABASE_ANON_KEY.includes('YOUR-');
// ต้องอ่านก่อนที่ supabase-js จะล้าง URL หลังกดลิงก์รีเซ็ตรหัสผ่าน
const isRecovery = /type=recovery/.test(location.hash + location.search);
// ลิงก์ในอีเมลที่ใช้ไม่ได้ จะกลับมาพร้อม #error_code=... ต้องอ่านไว้ก่อนเปลี่ยนหน้า
const authLinkError = new URLSearchParams(location.hash.slice(1) || location.search.slice(1)).get('error_code');
if (authLinkError) history.replaceState(null, '', location.pathname);
const LAST_EMAIL = 'fr-last-email';
const sb = configured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const S = { session: null, profile: null, settings: null, target: null, latestKg: null, day: C.ymd() };

const MEALS = { breakfast: 'มื้อเช้า', lunch: 'มื้อกลางวัน', dinner: 'มื้อเย็น', snack: 'ของว่าง', drink: 'เครื่องดื่ม' };
const MEALS_SHORT = { breakfast: 'เช้า', lunch: 'กลางวัน', dinner: 'เย็น', snack: 'ว่าง', drink: 'ดื่ม' };
const MEAL_DEFAULT = { breakfast: '08:00', lunch: '12:00', dinner: '18:00', snack: '15:00', drink: '10:00' };
const AMOUNTS = [0.5, 1, 1.5, 2];
const RATIOS = [[1, 'ทานหมด'], [0.75, '¾'], [0.5, '½'], [0.25, '¼']];
const RATES = [[0, 'คงน้ำหนัก'], [0.25, '0.25 kg · ช้า สบาย'], [0.5, '0.5 kg · แนะนำ'], [0.75, '0.75 kg'], [1, '1 kg · เร็ว']];
// แบ่งพลังงานที่เหลือจากโปรตีนให้คาร์บ:ไขมัน (เก็บเป็น macro_carb_pct / macro_fat_pct ใช้เป็นอัตราส่วน)
const MACRO_PRESETS = {
  balanced:  { th: 'สมดุล · คาร์บกับไขมันพอๆ กัน', c: 35, f: 30 },
  low_carb:  { th: 'คาร์บต่ำ ไขมันมากขึ้น', c: 25, f: 40 },
  more_carb: { th: 'คาร์บมากขึ้น ไขมันน้อย', c: 45, f: 20 },
  custom:    { th: 'กำหนดเอง' },
};

// ---------- ตัวช่วย ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => (n == null || isNaN(n) ? '–' : Number(n).toLocaleString('th-TH', { maximumFractionDigits: d, minimumFractionDigits: d }));
const $ = (sel, root = $app) => root.querySelector(sel);
const $$ = (sel, root = $app) => [...root.querySelectorAll(sel)];
const badge = (src) => `<span class="badge ${esc(src)}">${esc(C.SOURCE_TH[src] ?? src)}</span>`;
const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const isToday = (day) => day === C.ymd();

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2600);
}
function fail(err) { console.error(err); toast('เกิดข้อผิดพลาด: ' + (err?.message ?? err)); }
async function q(promise) { const { data, error } = await promise; if (error) throw error; return data; }

// ---------- โครงหน้า ----------
const TABS = [['home', 'home', 'วันนี้'], ['add', 'search', 'บันทึก'], ['photo', 'camera', ''], ['weight', 'scale', 'น้ำหนัก'], ['settings', 'sliders', 'ตั้งค่า']];
$tabbar.innerHTML = TABS.map(([k, ic, th]) => k === 'photo'
  ? `<a href="#photo" data-tab="photo" class="fab" aria-label="ถ่ายรูปอาหาร"><span>${icon('camera')}</span></a>`
  : `<a href="#${k}" data-tab="${k}">${icon(ic)}${th}</a>`).join('');

function setTab(name) {
  $tabbar.hidden = !name;
  $$('a', $tabbar).forEach((a) => a.classList.toggle('on', a.dataset.tab === name));
}

function page({ tab, title, small = title, left = '', right = '', sub = '', body }) {
  setTab(tab);
  $app.innerHTML = `
    <header class="topbar"><div class="l">${left}</div><div class="t">${esc(small)}</div><div class="r">${right}</div></header>
    ${title ? `<h1 class="large-title">${esc(title)}</h1>` : ''}
    ${sub ? `<div class="subtitle">${sub}</div>` : ''}
    ${body}`;
  window.scrollTo(0, 0);
  onScroll();
}
function onScroll() { $('.topbar')?.classList.toggle('scrolled', window.scrollY > 28); }
window.addEventListener('scroll', onScroll, { passive: true });

function openSheet({ title, body, done = null }) {
  const bd = document.createElement('div'); bd.className = 'backdrop';
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', title);
  sh.innerHTML = `<div class="grab"></div>
    <div class="sh"><button class="icon-btn" data-x>ยกเลิก</button><h2>${esc(title)}</h2>
      <div class="r">${done ? `<button class="icon-btn" data-ok style="font-weight:500">${esc(done)}</button>` : ''}</div></div>
    ${body}`;
  document.body.append(bd, sh);
  document.body.style.overflow = 'hidden';
  const close = () => {
    sh.classList.add('closing'); bd.classList.add('closing');
    setTimeout(() => { bd.remove(); sh.remove(); if (!$$('.sheet', document).length) document.body.style.overflow = ''; }, 220);
  };
  bd.onclick = close; $('[data-x]', sh).onclick = close;
  const onKey = (e) => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); } };
  document.addEventListener('keydown', onKey);
  return { el: sh, close };
}

// ---------- ตัวเลือกวันที่ (พ.ศ.) และเวลา (24 ชม.) ----------
function datePicker(name, day = '', { minYear = 1930, maxYear = Number(C.ymd().slice(0, 4)), optional = false } = {}) {
  const [y, m, d] = day ? day.split('-').map(Number) : [0, 0, 0];
  const years = []; for (let yy = maxYear; yy >= minYear; yy--) years.push(yy);
  const ph = (t) => (optional || !day ? `<option value="">${t}</option>` : '');
  return `<div class="grid3" data-date="${name}">
    <select data-p="d" aria-label="วันที่">${ph('วัน')}${Array.from({ length: y && m ? C.daysInMonth(y, m) : 31 }, (_, i) => `<option value="${i + 1}" ${i + 1 === d ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
    <select data-p="m" aria-label="เดือน">${ph('เดือน')}${C.TH_MONTHS.map((t, i) => `<option value="${i + 1}" ${i + 1 === m ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <select data-p="y" aria-label="ปี พ.ศ.">${ph('ปี พ.ศ.')}${years.map((yy) => `<option value="${yy}" ${yy === y ? 'selected' : ''}>${C.toBE(yy)}</option>`).join('')}</select>
  </div>`;
}
function bindDatePicker(root, name) {
  const box = $(`[data-date="${name}"]`, root);
  const [dSel, mSel, ySel] = ['d', 'm', 'y'].map((p) => $(`[data-p="${p}"]`, box));
  const fix = () => {
    const y = Number(ySel.value) || 2000, m = Number(mSel.value) || 1, max = C.daysInMonth(y, m);
    const cur = dSel.value, hasPh = dSel.options[0]?.value === '';
    dSel.innerHTML = (hasPh ? '<option value="">วัน</option>' : '') + Array.from({ length: max }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
    dSel.value = cur && Number(cur) <= max ? cur : (cur ? String(max) : '');
  };
  mSel.addEventListener('change', fix); ySel.addEventListener('change', fix);
}
function readDate(root, name) {
  const box = $(`[data-date="${name}"]`, root);
  const [d, m, y] = ['d', 'm', 'y'].map((p) => $(`[data-p="${p}"]`, box).value);
  if (!d || !m || !y) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function timePicker(name, val = '12:00', disabled = false) {
  const [h, m] = val.split(':').map(Number);
  const mins = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), m])].sort((a, b) => a - b);
  const p2 = (n) => String(n).padStart(2, '0');
  return `<div class="timepick" data-time="${name}">
    <select data-p="h" aria-label="ชั่วโมง" ${disabled ? 'disabled' : ''}>${Array.from({ length: 24 }, (_, i) => `<option value="${p2(i)}" ${i === h ? 'selected' : ''}>${p2(i)}</option>`).join('')}</select>
    <span>:</span>
    <select data-p="m" aria-label="นาที" ${disabled ? 'disabled' : ''}>${mins.map((i) => `<option value="${p2(i)}" ${i === m ? 'selected' : ''}>${p2(i)}</option>`).join('')}</select>
  </div>`;
}
const readTime = (root, name) => { const b = $(`[data-time="${name}"]`, root); return `${$('[data-p=h]', b).value}:${$('[data-p=m]', b).value}`; };
const setTimeDisabled = (root, name, dis) => $$(`[data-time="${name}"] select`, root).forEach((s) => (s.disabled = dis));

// ---------- เริ่มต้น ----------
async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!configured) return renderSetup();
  let { data: { session } } = await sb.auth.getSession();
  // ไม่มีหน้าล็อกอิน: สร้างบัญชีนิรนามให้เครื่องนี้อัตโนมัติ ข้อมูลยังถูกล็อกด้วย RLS ให้เห็นเฉพาะเครื่องนี้
  if (!session && !isRecovery && !localStorage.getItem(MANUAL_LOGIN)) session = await anonSignIn();
  S.session = session;
  sb.auth.onAuthStateChange((e, s) => {
    const changed = !!s !== !!S.session;
    S.session = s;
    if (!s) S.profile = null;
    if (e === 'PASSWORD_RECOVERY') return renderNewPassword();
    if (changed) route();
  });
  window.addEventListener('hashchange', route);
  if (isRecovery && session) return renderNewPassword();
  route();
}

const MANUAL_LOGIN = 'fr-manual-login';
const isAnon = () => !!S.session?.user?.is_anonymous;
async function anonSignIn() {
  const { data, error } = await sb.auth.signInAnonymously();
  if (error) { console.warn('anonymous sign-in', error.message); return null; } // ยังไม่ได้เปิดใน Supabase → ใช้หน้าล็อกอินแทน
  return data.session;
}

async function loadProfile() {
  const [profile, settings, w, t] = await Promise.all([
    q(sb.from('profile').select('*').maybeSingle()),
    q(sb.from('settings').select('*').maybeSingle()),
    q(sb.from('weights').select('kg, measured_at').order('measured_at', { ascending: false }).limit(1)),
    q(sb.from('targets_history').select('*').lte('effective_from', C.ymd())
      .order('effective_from', { ascending: false }).order('created_at', { ascending: false }).limit(1)),
  ]);
  S.profile = profile; S.settings = settings;
  S.latestKg = w[0] ? Number(w[0].kg) : null;
  S.target = t[0] ?? null;
}

async function route() {
  try {
    if (!S.session) return renderLogin();
    if (!S.profile) await loadProfile();
    const [path, qs] = location.hash.slice(1).split('?');
    const params = new URLSearchParams(qs || '');
    if (!S.profile?.sex || !S.target) return renderProfile(true);
    clearTimeout(skelTimer);
    skelTimer = setTimeout(() => skeleton(path || 'home'), 140);
    switch (path || 'home') {
      case 'home': return await renderHome();
      case 'add': return await renderAdd(params);
      case 'newfood': return renderNewFood(params);
      case 'photo': return renderPhoto(params);
      case 'weight': return await renderWeight();
      case 'insights': return await renderInsights(params);
      case 'profile': return renderProfile(false);
      case 'settings': return await renderSettings();
      default: location.hash = '#home';
    }
  } catch (e) { fail(e); } finally { clearTimeout(skelTimer); }
}
let skelTimer;
function skeleton(path) {
  const tab = { add: 'add', weight: 'weight', settings: 'settings', insights: 'home' }[path] ?? 'home';
  setTab(tab);
  $app.innerHTML = `<div class="skel" aria-busy="true" aria-label="กำลังโหลด">
    <div class="sk" style="height:34px;width:55%;margin:62px 4px 18px"></div>
    <div class="sk" style="height:300px;border-radius:var(--r)"></div>
    <div class="sk-row"><div class="sk" style="height:120px"></div><div class="sk" style="height:120px"></div></div>
    <div class="sk" style="height:64px;margin-top:14px"></div><div class="sk" style="height:64px;margin-top:10px"></div></div>`;
}
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

// ---------- เหรียญ (ครั้งเดียวต่อเหตุการณ์ต่อวัน) ----------
async function awardOnce(delta, key) {
  try {
    const n = await q(sb.from('coins_ledger').select('id').eq('reason', key).limit(1));
    if (n.length) return false;
    await q(sb.from('coins_ledger').insert({ delta, reason: key }));
    fx.coinPop(delta);
    return true;
  } catch (e) { console.warn(e); return false; }
}

// ---------- เป้า ----------
async function insertTarget(prof, kg, why) {
  const t = C.formulaTargets(prof, kg);
  await q(sb.from('targets_history').insert({
    effective_from: C.ymd(), method: 'formula', tdee: Math.round(t.tdee), kcal_target: Math.round(t.kcal_target),
    protein_g: Math.round(t.protein_g), carb_g: Math.round(t.carb_g), fat_g: Math.round(t.fat_g),
    weight_kg: kg, note: `${why} · BMR ${Math.round(t.bmr)}`,
  }));
  return t;
}
// คำนวณเป้าใหม่เมื่อน้ำหนักเปลี่ยน ≥ 1 kg จากน้ำหนักที่ใช้คำนวณครั้งก่อน
async function maybeRetarget(kg) {
  const T = S.target;
  if (!T || T.method !== 'formula' || !S.profile?.sex) return;
  if (T.weight_kg != null && Math.abs(kg - Number(T.weight_kg)) < 1) return;
  const before = Number(T.kcal_target);
  const t = await insertTarget(S.profile, kg, 'น้ำหนักเปลี่ยน');
  if (Math.round(t.kcal_target) !== Math.round(before)) toast(`ปรับเป้าใหม่เป็น ${fmt(t.kcal_target)} kcal ตามน้ำหนัก`);
}

// ---------- ยังไม่ได้ตั้งค่า ----------
function renderSetup() {
  setTab(null);
  $app.innerHTML = `<div class="login"><div class="center">${francesca('normal', { size: 150 })}</div>
    <h1 class="brand">ฟรานเชสก้า</h1><p class="tag">ใส่ค่า Supabase ใน <code>web/config.js</code> ก่อนใช้งาน</p></div>`;
}

// ---------- ล็อกอิน ----------
function renderLogin() {
  setTab(null);
  $app.innerHTML = `
    <div class="login">
      <div class="center">${francesca('normal', { size: 160 })}</div>
      <h1 class="brand">ฟรานเชสก้า</h1>
      <p class="tag">ผู้ช่วยนับแคลอรีส่วนตัว</p>
      <form id="f-login">
        <div class="group">
          <div class="cell"><input id="email" type="email" autocomplete="email" placeholder="อีเมล" required style="background:none;padding:4px 0;text-align:left;max-width:none"></div>
          <div class="cell"><input id="pw" type="password" autocomplete="current-password" minlength="8" placeholder="รหัสผ่าน" required style="background:none;padding:4px 0;text-align:left;max-width:none"></div>
        </div>
        <button class="btn gold block" style="margin-top:16px" data-act="login">เข้าสู่ระบบ</button>
        <div class="row" style="justify-content:center;margin-top:6px">
          <button class="btn plain" type="button" id="forgot">ลืมรหัสผ่าน</button>
          <span class="faint">·</span>
          <button class="btn plain" type="button" id="magic">ขอลิงก์ทางอีเมล</button>
        </div>
        <button class="btn tint block" type="button" id="anon" style="margin-top:14px">ใช้งานโดยไม่ต้องล็อกอิน</button>
      </form>
      <p id="login-msg" class="warn" hidden></p>
    </div>`;
  const msg = (t) => { const m = $('#login-msg'); m.textContent = t; m.hidden = !t; };
  const redirect = location.origin + location.pathname;
  const $email = $('#email');
  $email.value = localStorage.getItem(LAST_EMAIL) ?? '';
  if (authLinkError) msg(/expired|otp/i.test(authLinkError)
    ? 'ลิงก์นี้หมดอายุหรือถูกใช้ไปแล้ว ลิงก์ในอีเมลใช้ได้ครั้งเดียว ให้กดลิงก์จากอีเมลฉบับล่าสุดเท่านั้น'
    : `ลิงก์ในอีเมลใช้ไม่ได้ (${authLinkError}) ลองขอลิงก์ใหม่`);
  const remember = (email) => localStorage.setItem(LAST_EMAIL, email);
  $('#f-login').onsubmit = async (e) => {
    e.preventDefault();
    const email = $email.value.trim().toLowerCase(), password = $('#pw').value;
    const btn = e.submitter ?? $('[data-act=login]'); btn.disabled = true; msg('');
    try {
      await q(sb.auth.signInWithPassword({ email, password }));
      remember(email);
    } catch (err) {
      msg(/Invalid login/i.test(err.message) ? 'อีเมลหรือรหัสผ่านไม่ถูกต้อง ตรวจตัวสะกดอีเมลอีกครั้ง และให้แป้นพิมพ์เป็นภาษาอังกฤษ'
        : /not confirmed/i.test(err.message) ? 'ยังไม่ได้ยืนยันอีเมล กดลิงก์ในอีเมลก่อน'
        : 'เกิดข้อผิดพลาด: ' + err.message);
    } finally { btn.disabled = false; }
  };
  const mailAction = async (fn, okMsg) => {
    const email = $email.value.trim().toLowerCase();
    if (!email) return msg('ใส่อีเมลก่อน');
    try { await q(fn(email)); remember(email); msg(okMsg); }
    catch (err) {
      msg(/rate limit/i.test(err.message) ? 'ระบบส่งอีเมลได้ไม่เกินประมาณ 2 ฉบับต่อชั่วโมง ตอนนี้ครบแล้ว รอประมาณ 1 ชั่วโมงแล้วลองใหม่'
        : /signups not allowed/i.test(err.message) ? 'ไม่พบบัญชีของอีเมลนี้ ตรวจตัวสะกดอีเมลอีกครั้ง'
        : 'เกิดข้อผิดพลาด: ' + err.message);
    }
  };
  $('#anon').onclick = async (e) => {
    e.target.disabled = true; msg('');
    localStorage.removeItem(MANUAL_LOGIN);
    if (!(await anonSignIn())) { e.target.disabled = false; msg('ยังเปิดใช้แบบไม่ล็อกอินไม่ได้ ต้องเปิด "Allow anonymous sign-ins" ใน Supabase ก่อน'); }
  };
  $('#forgot').onclick = () => mailAction((email) => sb.auth.resetPasswordForEmail(email, { redirectTo: redirect }),
    'ถ้าอีเมลนี้มีบัญชี จะได้อีเมลรีเซ็ตรหัสผ่านภายใน 1–2 นาที (เช็กในสแปมด้วย) กดลิงก์จากฉบับล่าสุดเพียงครั้งเดียว แล้วตั้งรหัสใหม่');
  $('#magic').onclick = () => mailAction((email) => sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: false } }),
    'ส่งลิงก์แล้ว เปิดลิงก์ในเบราว์เซอร์เครื่องนี้');
}

function renderNewPassword() {
  setTab(null);
  history.replaceState(null, '', location.pathname);
  $app.innerHTML = `
    <div class="login">
      <div class="center">${francesca('normal', { size: 130 })}</div>
      <h1 class="brand" style="font-size:2rem">ตั้งรหัสผ่านใหม่</h1>
      <form id="f" style="margin-top:20px">
        <div class="group">
          <div class="cell"><input id="pw1" type="password" autocomplete="new-password" minlength="8" placeholder="รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)" required style="background:none;padding:4px 0;text-align:left;max-width:none"></div>
          <div class="cell"><input id="pw2" type="password" autocomplete="new-password" minlength="8" placeholder="พิมพ์อีกครั้ง" required style="background:none;padding:4px 0;text-align:left;max-width:none"></div>
        </div>
        <button class="btn gold block" style="margin-top:16px">บันทึกรหัสผ่าน</button>
      </form>
    </div>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    if ($('#pw1').value !== $('#pw2').value) return toast('รหัสผ่านสองช่องไม่ตรงกัน');
    try { await q(sb.auth.updateUser({ password: $('#pw1').value })); toast('ตั้งรหัสผ่านใหม่แล้ว'); go('#home'); }
    catch (err) { fail(err); }
  };
}

// ---------- โปรไฟล์ + เป้า ----------
function renderProfile(first) {
  const p = S.profile ?? {};
  const mt = p.meal_times ?? {};
  const pct = (x) => Math.round(Number(x ?? 0) * 100);
  const curPreset = Object.entries(MACRO_PRESETS).find(([, v]) =>
    v.c === pct(p.macro_carb_pct ?? 0.35) && v.f === pct(p.macro_fat_pct ?? 0.30))?.[0] ?? 'custom';
  const curGpk = Number(p.protein_g_per_kg ?? 1.6);
  const thisYear = Number(C.ymd().slice(0, 4));
  page({
    tab: first ? null : 'settings',
    title: first ? 'เริ่มต้นกับฟรานเชสก้า' : 'โปรไฟล์และเป้าหมาย', small: 'โปรไฟล์',
    left: first ? '' : `<a class="icon-btn" href="#settings">${icon('chevL')}ตั้งค่า</a>`,
    sub: first ? 'บอกฟรานเชสก้าสักนิด แล้วจะคำนวณเป้าให้' : '',
    body: `
    <form id="f">
      <div class="section-h">เกี่ยวกับคุณ</div>
      <div class="card" style="margin-top:0">
        <label class="f" style="margin-top:0">ให้ฟรานเชสก้าเรียกว่า</label><input name="display_name" value="${esc(p.display_name ?? 'แม่เหมียว')}" required>
        <label class="f">เพศ (ใช้ในสูตรคำนวณ)</label>
        <div class="seg" data-seg="sex">
          <button type="button" data-v="female" class="${p.sex === 'female' ? 'on' : ''}">หญิง</button>
          <button type="button" data-v="male" class="${p.sex === 'male' ? 'on' : ''}">ชาย</button>
        </div>
        <label class="f">วันเกิด</label>
        ${datePicker('birth', p.birth_date ?? '', { minYear: thisYear - 100, maxYear: thisYear - 12, optional: true })}
        <div class="grid2">
          <div><label class="f">ส่วนสูง (ซม.)</label><input type="number" inputmode="decimal" step="0.1" name="height_cm" value="${esc(p.height_cm ?? '')}" required></div>
          <div><label class="f">น้ำหนักตอนนี้ (กก.)</label><input type="number" inputmode="decimal" step="0.1" name="kg" value="${esc(S.latestKg ?? '')}" required></div>
        </div>
        <label class="f">ระดับกิจกรรม</label>
        <select name="activity_level" required>
          ${Object.entries(C.ACTIVITY).map(([k, v]) => `<option value="${k}" ${(p.activity_level ?? 'sedentary') === k ? 'selected' : ''}>${v.th}</option>`).join('')}
        </select>
      </div>

      <div class="section-h">เป้าหมาย</div>
      <div class="card" style="margin-top:0">
        <div class="grid2">
          <div><label class="f" style="margin-top:0">น้ำหนักเป้าหมาย (กก.)</label>
            <input type="number" inputmode="decimal" step="0.1" name="goal_weight_kg" value="${esc(p.goal_weight_kg ?? '')}" placeholder="เช่น 55"></div>
          <div><label class="f" style="margin-top:0">อยากลดสัปดาห์ละ</label>
            <select name="goal_rate_kg_per_week">${RATES.map(([r, th]) =>
              `<option value="${r}" ${Number(p.goal_rate_kg_per_week ?? 0.5) === r ? 'selected' : ''}>${th}</option>`).join('')}</select></div>
        </div>
        <label class="f">พลังงานขั้นต่ำต่อวัน (กันไม่ให้กินน้อยเกินไป)</label>
        <input type="number" inputmode="numeric" name="kcal_floor" min="1000" value="${esc(p.kcal_floor ?? 1200)}">
      </div>

      <div class="section-h">โปรตีนและสัดส่วนอาหาร</div>
      <div class="card" style="margin-top:0">
        <label class="f" style="margin-top:0">โปรตีนต่อวัน คิดจากน้ำหนักตัว</label>
        <select name="protein_g_per_kg">
          ${C.PROTEIN_LEVELS.map(([v, th]) => `<option value="${v}" ${v === curGpk ? 'selected' : ''}>${th}</option>`).join('')}
          ${C.PROTEIN_LEVELS.some(([v]) => v === curGpk) ? '' : `<option value="${curGpk}" selected>${fmt(curGpk, 1)} g/kg</option>`}
        </select>
        <p class="xs muted" style="margin:6px 0 0">ตอนลดน้ำหนัก โปรตีนพอช่วยรักษากล้ามเนื้อและอิ่มนาน เป้าจะปรับเองเมื่อน้ำหนักเปลี่ยน</p>
        <label class="f">พลังงานที่เหลือ แบ่งให้คาร์บและไขมัน</label>
        <select name="macro_preset">
          ${Object.entries(MACRO_PRESETS).map(([k, v]) => `<option value="${k}" ${k === curPreset ? 'selected' : ''}>${v.th}</option>`).join('')}
        </select>
        <div id="macro-custom" ${curPreset === 'custom' ? '' : 'hidden'}>
          <label class="f">คาร์บ : ไขมัน (เป็นอัตราส่วน)</label>
          <div class="row">
            <input type="number" name="cp" min="0" value="${pct(p.macro_carb_pct ?? 0.35)}" aria-label="สัดส่วนคาร์บ">
            <input type="number" name="fp" min="0" value="${pct(p.macro_fat_pct ?? 0.30)}" aria-label="สัดส่วนไขมัน">
          </div>
        </div>
      </div>

      <div class="section-h">มื้อที่ทานประจำ</div>
      <div class="group">
        ${['breakfast', 'lunch', 'dinner'].map((m) => `
          <div class="cell">
            <label class="switch"><input type="checkbox" name="eat_${m}" ${mt[m] === null ? '' : 'checked'} aria-label="ทาน${MEALS[m]}"><i></i></label>
            <span class="lbl">${MEALS[m]}</span>
            <div style="width:150px">${timePicker(m, mt[m] ?? MEAL_DEFAULT[m], mt[m] === null)}</div>
          </div>`).join('')}
      </div>
      <div class="foot">ปิด = ไม่ได้ทานมื้อนั้นเป็นประจำ ฟรานเชสก้าจะไม่ทวง (วันไหนทานก็ยังบันทึกได้)</div>

      <div class="section-h">ผลลัพธ์</div>
      <div id="preview" class="card" style="margin-top:0"></div>
      <button class="btn gold block">บันทึก</button>
      <p class="note">ตัวเลขจากสูตรเป็นค่าเริ่มต้นเท่านั้น (คลาดเคลื่อนได้ราว ±10%) ระบบจะปรับตามน้ำหนักจริง · ไม่ใช่คำแนะนำทางการแพทย์</p>
    </form>`,
  });

  const form = $('#f');
  bindDatePicker(form, 'birth');
  let sex = p.sex ?? '';
  $$('[data-seg=sex] button').forEach((b) => (b.onclick = () => {
    sex = b.dataset.v; $$('[data-seg=sex] button').forEach((x) => x.classList.toggle('on', x === b)); update();
  }));
  form.macro_preset.onchange = () => {
    const v = MACRO_PRESETS[form.macro_preset.value];
    $('#macro-custom').hidden = v.c != null;
    if (v.c != null) { form.cp.value = v.c; form.fp.value = v.f; }
  };
  const read = () => {
    const fd = Object.fromEntries(new FormData(form));
    return {
      prof: {
        display_name: (fd.display_name || '').trim() || 'แม่เหมียว', sex, birth_date: readDate(form, 'birth'),
        height_cm: Number(fd.height_cm), activity_level: fd.activity_level,
        goal_rate_kg_per_week: Number(fd.goal_rate_kg_per_week), kcal_floor: Number(fd.kcal_floor || 1200),
        goal_weight_kg: fd.goal_weight_kg ? Number(fd.goal_weight_kg) : null,
        protein_g_per_kg: Number(fd.protein_g_per_kg) || 1.6,
        macro_carb_pct: Number(fd.cp) / 100, macro_fat_pct: Number(fd.fp) / 100,
        meal_times: Object.fromEntries(['breakfast', 'lunch', 'dinner'].map((m) => [m, fd[`eat_${m}`] ? readTime(form, m) : null])),
      },
      kg: Number(fd.kg),
    };
  };
  const update = () => {
    for (const m of ['breakfast', 'lunch', 'dinner']) setTimeDisabled(form, m, !form[`eat_${m}`].checked);
    const { prof, kg } = read();
    const ratioOk = prof.macro_carb_pct + prof.macro_fat_pct > 0;
    if (!prof.sex || !prof.birth_date || !prof.height_cm || !kg) {
      $('#preview').innerHTML = '<div class="muted center small">กรอกเพศ วันเกิด ส่วนสูง และน้ำหนัก เพื่อดูเป้า</div>'; return;
    }
    const t = C.formulaTargets(prof, kg);
    const rate = Math.max(0, (t.tdee - t.kcal_target) * 7 / C.KCAL_PER_KG);
    const goal = prof.goal_weight_kg;
    const goalBmi = goal ? goal / (prof.height_cm / 100) ** 2 : null;
    let eta = '';
    if (goal && kg > goal && rate > 0) {
      const weeks = Math.ceil((kg - goal) / rate);
      const when = C.thaiDate(C.addDays(C.ymd(), weeks * 7)).split(' ').slice(1).join(' ');
      eta = `<div class="spread"><span>ถึง ${fmt(goal, 1)} กก.</span><b>~${weeks} สัปดาห์ · ${when}</b></div>`;
    } else if (goal && kg <= goal) {
      eta = '<div class="small muted">น้ำหนักตอนนี้ถึงเป้าแล้ว ลองเลือก "คงน้ำหนัก"</div>';
    }
    $('#preview').innerHTML = `
      <div class="center"><div class="muted small">เป้ากินต่อวัน</div>
        <div style="font-size:2.6rem;font-weight:600;line-height:1.1" class="num">${fmt(t.kcal_target)}<span style="font-size:1rem;font-weight:400" class="muted"> kcal</span></div></div>
      <div class="stats">
        <div class="stat"><div class="v" style="color:var(--p)">${fmt(t.protein_g)} g</div><div class="k">โปรตีน</div></div>
        <div class="stat"><div class="v" style="color:var(--c)">${fmt(t.carb_g)} g</div><div class="k">คาร์บ</div></div>
        <div class="stat"><div class="v" style="color:var(--f)">${fmt(t.fat_g)} g</div><div class="k">ไขมัน</div></div>
      </div>
      <div style="border-top:.5px solid var(--line);margin:14px 0 10px"></div>
      <div class="spread small"><span class="muted">BMR · เผาผลาญขณะพัก</span><span class="num">${fmt(t.bmr)} kcal</span></div>
      <div class="spread small"><span class="muted">TDEE · ใช้พลังงานทั้งวัน</span><span class="num">${fmt(t.tdee)} kcal</span></div>
      <div class="spread small"><span class="muted">โปรตีนต่อน้ำหนักตัว</span><span class="num">${fmt(t.protein_g / kg, 1)} g/kg</span></div>
      <div class="spread" style="margin-top:8px"><span>ลดได้ประมาณ</span><b class="num">${fmt(rate, 2)} กก./สัปดาห์</b></div>
      ${eta}
      ${t.floored ? `<div class="warn">ถ้าจะลด ${prof.goal_rate_kg_per_week} กก./สัปดาห์ ต้องกินวันละ ${fmt(t.tdee - t.deficit)} kcal ซึ่งต่ำกว่าขั้นต่ำ
        ${fmt(prof.kcal_floor)} kcal จึงใช้ ${fmt(prof.kcal_floor)} แทน · อยากเร็วขึ้นให้เพิ่มการเคลื่อนไหว ไม่แนะนำให้ลดขั้นต่ำเอง</div>` : ''}
      ${goalBmi && goalBmi < 18.5 ? `<div class="warn">น้ำหนักเป้าหมายมี BMI ${fmt(goalBmi, 1)} ต่ำกว่าเกณฑ์ปกติ (18.5) ควรปรึกษาแพทย์</div>` : ''}
      ${t.protein_g + 0.5 < prof.protein_g_per_kg * C.proteinRefKg(kg, prof.height_cm)
        ? '<div class="small muted" style="margin-top:6px">โปรตีนถูกจำกัดไว้ที่ 40% ของพลังงาน เพราะเป้าแคลอรีต่ำ</div>' : ''}
      ${!ratioOk ? '<div class="warn">ใส่สัดส่วนคาร์บหรือไขมันอย่างน้อยหนึ่งช่อง</div>' : ''}`;
  };
  form.oninput = update; form.onchange = update; update();

  form.onsubmit = async (e) => {
    e.preventDefault();
    const { prof, kg } = read();
    if (!prof.sex) return toast('เลือกเพศก่อน');
    if (!prof.birth_date) return toast('เลือกวันเกิดให้ครบ');
    if (!(prof.macro_carb_pct + prof.macro_fat_pct > 0)) return toast('ใส่สัดส่วนคาร์บหรือไขมันก่อน');
    const btn = e.submitter; btn.disabled = true;
    try {
      await q(sb.from('profile').upsert({ user_id: S.session.user.id, ...prof }));
      if (kg && kg !== S.latestKg) {
        await q(sb.from('weights').insert({ kg }));
        await awardOnce(3, `ชั่งน้ำหนักตัว:${C.ymd()}`);
      }
      await insertTarget(prof, kg, 'ตั้งค่าโปรไฟล์');
      await loadProfile();
      toast('บันทึกแล้ว');
      go('#home');
    } catch (err) { fail(err); btn.disabled = false; }
  };
}

// ---------- หน้าหลัก ----------
function pickPose(logs, total, target, day) {
  const mt = S.profile.meal_times ?? {};
  if (total > target * 1.15) return 'over';
  if (!isToday(day)) return Math.abs(total - target) <= target * 0.10 ? 'happy' : 'normal';
  const now = C.minutesNow();
  const lastMeal = ['dinner', 'lunch', 'breakfast'].find((m) => mt[m]);
  if (lastMeal && now >= C.hhmmToMin(mt[lastMeal]) + 60 && Math.abs(total - target) <= target * 0.10) return 'happy';
  for (const meal of ['breakfast', 'lunch', 'dinner']) {
    if (!mt[meal]) continue;
    const t = C.hhmmToMin(mt[meal]);
    if (now >= t + 60 && now < t + 240 && !logs.some((l) => l.meal === meal)) return 'hungry';
  }
  return 'normal';
}

function calorieRing(eaten, target) {
  const r = 84, c = 2 * Math.PI * r, p = Math.min(1, target ? eaten / target : 0);
  const over = eaten > target;
  return `<svg viewBox="0 0 196 196" aria-hidden="true">
    <defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${over ? '#E0604F' : 'var(--gold-2)'}"/><stop offset="1" stop-color="${over ? '#B23A2C' : 'var(--gold)'}"/></linearGradient></defs>
    <circle class="track" cx="98" cy="98" r="${r}" fill="none" stroke-width="14"/>
    <circle class="prog" cx="98" cy="98" r="${r}" fill="none" stroke="url(#rg)" stroke-width="14" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/></svg>`;
}

async function renderHome() {
  const day = S.day;
  const { start, end } = C.dayRange(day);
  const since = C.dayRange(C.addDays(C.ymd(), -120)).start;
  const [logs, coins, water, fasts, history] = await Promise.all([
    q(sb.from('food_logs').select('*').gte('eaten_at', start.toISOString()).lt('eaten_at', end.toISOString()).order('eaten_at')),
    q(sb.from('coins_ledger').select('delta')),
    q(sb.from('water_logs').select('*').gte('logged_at', start.toISOString()).lt('logged_at', end.toISOString()).order('logged_at')),
    q(sb.from('fasting_sessions').select('*').order('id', { ascending: false }).limit(1)), // รอบที่สร้างล่าสุด
    q(sb.from('food_logs').select('eaten_at').gte('eaten_at', since.toISOString())),
  ]);
  const streak = C.streak(history.map((h) => C.ymd(new Date(h.eaten_at))));
  if (streak.count && streak.count % 7 === 0 && streak.includesToday
      && await awardOnce(50, `สตรีค ${streak.count} วัน:${C.ymd()}`)) toast(`บันทึกต่อเนื่อง ${streak.count} วัน! +50 🪙`);
  const T = S.target;
  const sum = (k) => logs.reduce((s, l) => s + Number(l[k] ?? 0), 0);
  const total = sum('kcal');
  const lo = logs.reduce((s, l) => s + Number(l.kcal_min ?? l.kcal), 0);
  const hi = logs.reduce((s, l) => s + Number(l.kcal_max ?? l.kcal), 0);
  const remain = T.kcal_target - total;
  const pose = pickPose(logs, total, T.kcal_target, day);
  const hit = total > 0 && Math.abs(total - T.kcal_target) <= T.kcal_target * 0.10;
  const name = S.profile.display_name || 'แม่เหมียว';
  const coinTotal = coins.reduce((s, c) => s + c.delta, 0);
  const mt = S.profile.meal_times ?? {};
  const today = isToday(day);

  const mealGroups = Object.keys(MEALS).map((m) => {
    const items = logs.filter((l) => l.meal === m);
    const regular = ['breakfast', 'lunch', 'dinner'].includes(m) && mt[m] !== null;
    if (!items.length && !regular) return '';
    const kcal = items.reduce((s, l) => s + Number(l.kcal), 0);
    const prot = items.reduce((s, l) => s + Number(l.protein_g ?? 0), 0);
    return `
      <div class="meal-h"><h3>${MEALS[m]}</h3><span>${items.length ? `${fmt(kcal)} kcal · <span style="color:var(--p)">โปรตีน ${fmt(prot)} g</span>` : ''}</span></div>
      <div class="group">
        ${items.map((l) => `
          <button class="cell log" data-log="${l.id}">
            <span class="lbl">${esc(l.label)}
              <span class="sub">${badge(l.source)} ${C.hhmm(new Date(l.eaten_at))} น.${l.grams ? ` · ${fmt(l.grams)} g` : ''}${Number(l.eaten_ratio) < 1 ? ` · ทาน ${fmt(l.eaten_ratio * 100)}%` : ''}${l.protein_g != null ? ` · <span style="color:var(--p)">โปรตีน ${fmt(l.protein_g, 1)} g</span>` : ''}</span></span>
            <span class="kcal">${fmt(l.kcal)}<small>${fmt(l.kcal_min)}–${fmt(l.kcal_max)}</small></span>
            ${icon('chevR', 'chev')}
          </button>`).join('')}
        <a class="cell" href="#add?meal=${m}" style="color:var(--gold)">${icon('plus', 'chev')}<span class="lbl" style="color:var(--gold)">เพิ่ม${MEALS[m]}</span></a>
        ${!items.length ? `<button class="cell" data-copy="${m}">${icon('repeat', 'chev')}<span class="lbl muted">ทานเหมือนเมื่อวาน</span></button>` : ''}
      </div>`;
  }).join('');

  // โปรตีนวันนี้: ช่วยรักษากล้ามเนื้อตอนลดน้ำหนัก → บอกชัดๆ ว่าขาดอีกเท่าไร
  const pEaten = sum('protein_g'), pTarget = Number(T.protein_g) || 0, pLeft = pTarget - pEaten;
  const noP = logs.filter((l) => l.protein_g == null).length;
  const pKg = S.latestKg ? pEaten / S.latestKg : null;
  const proteinLine = pTarget ? `<div class="p-line ${pLeft <= 0 ? 'ok' : ''}">
      ${icon('target', 'chev')}<span>${!logs.length ? `เป้าโปรตีนวันนี้ <b>${fmt(pTarget)}</b> g`
        : pLeft > 0 ? `โปรตีนยังขาดอีก <b>${fmt(pLeft)}</b> g` : `โปรตีนครบเป้าแล้ว <b>${fmt(pEaten)}</b> g 💪`}
      ${pKg != null && logs.length ? `<small>${fmt(pKg, 1)} g ต่อน้ำหนักตัว 1 กก.</small>` : ''}
      ${noP ? `<small>${noP} รายการไม่มีข้อมูลโปรตีน ยังไม่ถูกนับ</small>` : ''}</span></div>` : '';
  const goalLine = S.profile.goal_weight_kg && S.latestKg
    ? `<div class="spread small" style="margin-top:14px"><span class="muted">${icon('target', 'chev')} เป้าน้ำหนัก ${fmt(S.profile.goal_weight_kg, 1)} กก.</span>
       <span>${S.latestKg > S.profile.goal_weight_kg ? `อีก <b>${fmt(S.latestKg - S.profile.goal_weight_kg, 1)}</b> กก.` : 'ถึงเป้าแล้ว 🎉'}</span></div>` : '';

  page({
    tab: 'home', title: today ? `${greeting()} ${name}` : 'ย้อนดูบันทึก', small: today ? 'วันนี้' : C.thaiDate(day, { short: true }),
    right: `<span class="pill">${icon('coin', 'chev')} ${fmt(coinTotal)}</span>`,
    body: `
    <div class="daynav">
      <button class="icon-btn" id="prev" aria-label="วันก่อน">${icon('chevL')}</button>
      <div class="center"><div class="d">${C.thaiDate(day, { weekday: true })}</div>
        ${today ? '' : '<button class="pill" id="today">กลับไปวันนี้</button>'}</div>
      <button class="icon-btn" id="next" aria-label="วันถัดไป" ${today ? 'disabled' : ''}>${icon('chevR')}</button>
    </div>

    <section class="card hero luxe">
      <div class="hero-chips">
        <span class="chip-lux">${icon('flame')} ${streak.count ? `ต่อเนื่อง <b>${fmt(streak.count)}</b> วัน` : 'เริ่มสตรีควันนี้'}</span>
        <span class="chip-lux">${icon('target')} เป้า <b>${fmt(T.kcal_target)}</b></span>
      </div>
      <div class="hero-top">
        <div class="ring-wrap ${hit ? 'hit' : ''}">${calorieRing(total, T.kcal_target)}
          <div class="ring-center"><div class="big ${remain < 0 ? 'neg' : ''}" data-count="${Math.round(Math.abs(remain))}">${fmt(Math.abs(remain))}</div>
            <div class="cap">${remain >= 0 ? 'kcal ที่เหลือ' : 'kcal เกินเป้า'}</div></div></div>
        <button class="mascot" id="pet" aria-label="ลูบหัวฟรานเชสก้า">${francesca(pose, { size: 132 })}</button>
      </div>
      <div class="bubble">${esc(POSE_MSG[pose](name))}</div>
      <div class="stats">
        <div class="stat"><div class="v" data-count="${Math.round(total)}">${fmt(total)}</div><div class="k">กินแล้ว</div></div>
        <div class="stat"><div class="v">${fmt(Math.min(100, T.kcal_target ? total / T.kcal_target * 100 : 0))}%</div><div class="k">ของเป้า</div></div>
        <div class="stat"><div class="v small" style="font-size:1rem">${fmt(lo)}–${fmt(hi)}</div><div class="k">ช่วงที่เป็นไปได้</div></div>
      </div>
      <div class="macros">
        ${[['โปรตีน', 'protein_g', '--p'], ['คาร์บ', 'carb_g', '--c'], ['ไขมัน', 'fat_g', '--f']].map(([th, k, col]) => `
          <div class="macro"><div class="top"><span>${th}</span><span class="num"><b>${fmt(sum(k))}</b> <span class="muted">/ ${fmt(T[k])} g</span></span></div>
            <div class="bar"><i style="width:${Math.min(100, T[k] ? sum(k) / T[k] * 100 : 0)}%;background:var(${col})"></i></div></div>`).join('')}
      </div>
      ${proteinLine}
      <div class="spread small" style="margin-top:10px"><span class="muted">โซเดียม</span><span class="num">${fmt(sum('sodium_mg'))} mg</span></div>
      ${goalLine}
    </section>

    <div class="widgets">
      ${waterWidget(water, today)}
      ${fastWidget(fasts[0], today)}
    </div>

    <div class="quick">
      <button data-go="#photo"><span class="qi" style="background:linear-gradient(135deg,var(--gold-2),var(--gold))">${icon('camera')}</span>ถ่ายรูป</button>
      <button data-go="#add"><span class="qi" style="background:#3A2E24">${icon('search')}</span>ค้นหา</button>
      <button data-go="#add?tab=fav"><span class="qi" style="background:var(--c)">${icon('star')}</span>เมนูประจำ</button>
      <button data-go="#insights"><span class="qi" style="background:var(--f)">${icon('chart')}</span>สรุปสัปดาห์</button>
    </div>

    ${mealGroups}
    <p class="note">ตัวเลขเป็นค่าประมาณ ไม่ใช่คำแนะนำทางการแพทย์</p>`,
  });

  const prevDay = () => { S.day = C.addDays(S.day, -1); renderHome(); };
  const nextDay = () => { if (!isToday(S.day)) { S.day = C.addDays(S.day, 1); renderHome(); } };
  $('#prev').onclick = prevDay;
  $('#next').onclick = nextDay;
  swipe($('.hero'), { left: nextDay, right: prevDay });
  bindPet(pose, name);
  // ฉลองครั้งแรกของวันที่กินได้ตรงเป้า (ดูหลังมื้อเย็นเท่านั้น จะได้ไม่ฉลองเร็วเกิน)
  const lastMeal = ['dinner', 'lunch', 'breakfast'].find((m) => mt[m]);
  if (today && hit && logs.some((l) => l.meal === lastMeal) && localStorage.getItem('fr-hit') !== day) {
    localStorage.setItem('fr-hit', day);
    setTimeout(() => { fx.confetti(); toast('วันนี้ตรงเป้าพอดี เก่งมาก! 🎉'); }, 600);
  }
  $('#today')?.addEventListener('click', () => { S.day = C.ymd(); renderHome(); });
  $$('[data-go]').forEach((b) => (b.onclick = () => (location.hash = b.dataset.go)));
  $$('[data-log]').forEach((b) => (b.onclick = () => openEditLog(logs.find((l) => String(l.id) === b.dataset.log))));
  $$('[data-copy]').forEach((b) => (b.onclick = () => copyYesterday(b.dataset.copy, day)));
  bindWater(water, today);
  bindFast(fasts[0]);
  countUp();
}

// ---------- ตัวเลขวิ่ง ----------
function countUp(root = $app) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  $$('[data-count]', root).forEach((el) => {
    const to = Number(el.dataset.count), t0 = performance.now(), dur = 700;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3;
      el.textContent = fmt(to * e);
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
const haptic = () => navigator.vibrate?.(8);

// ---------- ลูกเล่น ----------
function greeting() {
  const m = C.minutesNow();
  if (m < 5 * 60) return 'ดึกแล้วนะ';
  if (m < 11 * 60) return 'อรุณสวัสดิ์';
  if (m < 16 * 60) return 'สวัสดีตอนบ่าย';
  if (m < 19 * 60) return 'สวัสดีตอนเย็น';
  return 'ราตรีสวัสดิ์';
}

// ปัดซ้าย/ขวาบนการ์ด เพื่อเปลี่ยนวัน
function swipe(el, { left, right }) {
  if (!el) return;
  let x0 = null, y0 = null;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? left : right)();
  }, { passive: true });
}

const PET_LINES = [
  (n) => `ฟรานเชสก้าชอบให้${n}ลูบหัวที่สุดเลย`,
  () => 'โฮ่ง! 🐾',
  () => 'ดื่มน้ำหรือยังเอ่ย? 💧',
  (n) => `${n}เก่งมาก บันทึกครบแล้วฟรานเชสก้าจะดีใจ`,
  () => 'กินผักเยอะๆ นะ ฟรานเชสก้าไม่แย่งหรอก 🥦',
  () => 'ขอขนมชิ้นเดียว... ได้ไหม 🥺',
  () => 'ค่อยๆ ไปทีละวัน ไม่ต้องรีบ ✨',
  () => 'วันนี้ออกไปเดินเล่นกันไหม? 🚶‍♀️',
  () => 'หางกระดิกแรงมากเลยตอนนี้!',
];
let petTaps = [];
function bindPet(pose, name) {
  const pet = $('#pet'), bubble = $('.hero .bubble');
  if (!pet) return;
  let last = -1;
  pet.onclick = () => {
    haptic();
    const r = pet.getBoundingClientRect();
    fx.floatUp('❤', r.left + r.width / 2, r.top + r.height * 0.3, { cls: 'heart', count: 3, spread: 50 });
    fx.bounce(pet);
    const now = Date.now();
    petTaps = [...petTaps.filter((t) => now - t < 2500), now];
    if (petTaps.length >= 5) {
      petTaps = [];
      pet.innerHTML = francesca('happy', { size: 132 });
      bubble.textContent = `ฟรานเชสก้ารัก${name}ที่สุดในโลก! 💛`;
      fx.confetti(90);
      setTimeout(() => { if (pet.isConnected) pet.innerHTML = francesca(pose, { size: 132 }); }, 3500);
      return;
    }
    let i; do { i = Math.floor(Math.random() * PET_LINES.length); } while (i === last);
    last = i;
    bubble.textContent = PET_LINES[i](name);
    fx.bounce(bubble, 'pop');
  };
}

// ---------- ทานเหมือนเมื่อวาน ----------
async function copyYesterday(meal, day) {
  try {
    const y = C.dayRange(C.addDays(day, -1));
    const rows = await q(sb.from('food_logs').select('*').eq('meal', meal)
      .gte('eaten_at', y.start.toISOString()).lt('eaten_at', y.end.toISOString()).order('eaten_at'));
    if (!rows.length) return toast(`เมื่อวานไม่ได้บันทึก${MEALS[meal]}`);
    const kcal = rows.reduce((s, r) => s + Number(r.kcal), 0);
    if (!confirm(`บันทึก${MEALS[meal]}เหมือนเมื่อวาน ${rows.length} รายการ (${fmt(kcal)} kcal)?`)) return;
    const copies = rows.map(({ id, user_id, created_at, eaten_at, photo_before, photo_after, ...r }) =>
      ({ ...r, eaten_at: new Date(new Date(eaten_at).getTime() + 86400000).toISOString() }));
    await q(sb.from('food_logs').insert(copies));
    const got = await awardOnce(5, `บันทึกมื้อ:${meal}:${day}`);
    haptic(); toast(`บันทึกแล้ว ${fmt(kcal)} kcal${got ? ' +5 🪙' : ''}`);
    renderHome();
  } catch (e) { fail(e); }
}

// ---------- น้ำดื่ม ----------
const waterGoal = () => Math.max(1500, Math.round((S.latestKg ?? 60) * 30 / 250) * 250);
function waterWidget(water, today) {
  const ml = water.reduce((s, w) => s + w.ml, 0), goal = waterGoal();
  const p = Math.min(1, ml / goal);
  return `<section class="widget water">
    <div class="w-h"><span class="w-ic" style="background:#4F8FD6">${icon('drop')}</span>น้ำดื่ม</div>
    <div class="w-v"><b data-count="${ml}">${fmt(ml)}</b><span> / ${fmt(goal)} ml</span></div>
    ${ml ? `<div class="wave"><i style="height:${Math.max(6, p * 100)}%"></i></div>` : ''}
    ${today ? `<div class="w-act">
      <button data-water="250" aria-label="เพิ่มน้ำ 1 แก้ว">+1 แก้ว</button>
      <button data-water="500" aria-label="เพิ่มน้ำ 1 ขวด">+ขวด</button>
      ${water.length ? `<button data-water-undo aria-label="ลบรายการล่าสุด">${icon('undo')}</button>` : ''}</div>`
      : `<div class="xs muted">${water.length} ครั้ง</div>`}
  </section>`;
}
function bindWater(water, today) {
  if (!today) return;
  $$('[data-water]').forEach((b) => (b.onclick = async () => {
    b.disabled = true; haptic();
    try {
      await q(sb.from('water_logs').insert({ ml: Number(b.dataset.water) }));
      const ml = water.reduce((s, w) => s + w.ml, 0) + Number(b.dataset.water);
      if (ml >= waterGoal() && await awardOnce(2, `ดื่มน้ำครบ:${C.ymd()}`)) toast('ดื่มน้ำครบเป้าแล้ว +2 🪙');
      renderHome();
    } catch (e) { fail(e); b.disabled = false; }
  }));
  $('[data-water-undo]')?.addEventListener('click', async () => {
    try { await q(sb.from('water_logs').delete().eq('id', water[water.length - 1].id)); renderHome(); } catch (e) { fail(e); }
  });
}

// ---------- IF (อดอาหารเป็นช่วง) ----------
const FAST_PLANS = { '14:10': 14, '16:8': 16, '18:6': 18, '20:4': 20 };
let fastTimer;
function fastState(f) {
  if (!f || f.ended_at) return null;
  const hrs = FAST_PLANS[f.plan] ?? 16;
  const el = (Date.now() - new Date(f.started_at).getTime()) / 3600000;
  return { hrs, el, p: Math.min(1, el / hrs), endAt: new Date(new Date(f.started_at).getTime() + hrs * 3600000) };
}
const hm = (h) => `${Math.floor(h)}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
function fastWidget(f, today) {
  const s = fastState(f);
  const r = 26, c = 2 * Math.PI * r;
  return `<section class="widget fast">
    <div class="w-h"><span class="w-ic" style="background:#7A5BC7">${icon('moon')}</span>IF</div>
    ${s ? `<div class="fast-row">
        <svg viewBox="0 0 64 64" class="mini-ring" aria-hidden="true"><circle cx="32" cy="32" r="${r}" class="track"/>
          <circle cx="32" cy="32" r="${r}" class="prog" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - s.p)}"/></svg>
        <div><div class="w-v"><b id="fastEl">${hm(s.el)}</b><span> ชม.</span></div>
          <div class="xs muted">${f.plan} · เริ่ม ${C.hhmm(new Date(f.started_at))} น.</div>
          <div class="xs muted">${s.p >= 1 ? 'ครบแล้ว! ทานได้เลย' : `ทานได้ ${C.hhmm(s.endAt)} น.${C.ymd(s.endAt) !== C.ymd() ? ' พรุ่งนี้' : ''}`}</div></div></div>
      <div class="w-act"><button data-fast-end>${s.p >= 1 ? 'ทานได้แล้ว' : 'หยุด'}</button></div>`
    : `<div class="w-v"><b>–</b></div><div class="xs muted">${f?.ended_at ? `ครั้งล่าสุด ${C.thaiDate(C.ymd(new Date(f.ended_at)), { short: true })}` : 'ยังไม่เริ่ม'}</div>
      ${today ? '<div class="w-act"><button data-fast-start>เริ่มอด</button></div>' : ''}`}
  </section>`;
}
function bindFast(f) {
  clearInterval(fastTimer);
  const s = fastState(f);
  if (s) fastTimer = setInterval(() => {
    const el = document.getElementById('fastEl');
    if (!el) return clearInterval(fastTimer);
    el.textContent = hm(fastState(f).el);
  }, 30000);
  $('[data-fast-start]')?.addEventListener('click', () => {
    const sheet = openSheet({
      title: 'เริ่มอดอาหาร', done: 'เริ่ม', body: `
        <label class="f">รูปแบบ</label>
        <div class="seg" id="plan">${Object.keys(FAST_PLANS).map((k) => `<button type="button" data-v="${k}" class="${k === '16:8' ? 'on' : ''}">${k}</button>`).join('')}</div>
        <label class="f" style="margin-top:14px">มื้อสุดท้ายเมื่อ</label>
        <div style="max-width:180px">${timePicker('fs', C.hhmm())}</div>
        <p class="small muted">ถ้าเลือกเวลาหลังตอนนี้ จะนับเป็นเมื่อวาน · ระหว่างอดดื่มน้ำเปล่า ชา กาแฟดำได้</p>
        <button class="btn gold block" id="go" style="margin-top:10px">เริ่มนับเวลา</button>`,
    });
    const root = sheet.el;
    let plan = '16:8';
    $$('#plan button', root).forEach((b) => (b.onclick = () => { plan = b.dataset.v; $$('#plan button', root).forEach((x) => x.classList.toggle('on', x === b)); }));
    const go = async () => {
      let at = C.atBangkok(C.ymd(), readTime(root, 'fs'));
      if (at.getTime() > Date.now() + 60000) at = new Date(at.getTime() - 86400000);
      try {
        // ปิดรอบเก่าที่ค้างอยู่ก่อน ให้มีรอบที่กำลังนับได้ทีละรอบเดียว
        await q(sb.from('fasting_sessions').update({ ended_at: new Date().toISOString() }).is('ended_at', null));
        await q(sb.from('fasting_sessions').insert({ plan, started_at: at.toISOString() }));
        sheet.close(); haptic(); toast(`เริ่ม IF ${plan} แล้ว · นับตั้งแต่ ${C.hhmm(at)} น.`); renderHome();
      }
      catch (e) { fail(e); }
    };
    $('#go', root).onclick = go; $('[data-ok]', root).onclick = go;
  });
  $('[data-fast-end]')?.addEventListener('click', async () => {
    const done = s.p >= 1;
    if (!done && !confirm(`ยังไม่ครบ ${s.hrs} ชม. (ผ่านไป ${hm(s.el)}) หยุดเลยไหม?`)) return;
    try {
      await q(sb.from('fasting_sessions').update({ ended_at: new Date().toISOString() }).eq('id', f.id));
      const got = done && await awardOnce(5, `IF สำเร็จ:${C.ymd()}`);
      toast(done ? `สำเร็จ ${f.plan}!${got ? ' +5 🪙' : ''}` : 'หยุด IF แล้ว');
      renderHome();
    } catch (e) { fail(e); }
  });
}

// ---------- ตัวแก้ปริมาณ (ใช้ร่วมกันทุกที่) ----------
async function loadUnits(foodId) {
  const rows = await q(sb.from('units').select('*').or(`food_id.eq.${foodId},food_id.is.null`));
  rows.sort((a, b) => (b.food_id != null) - (a.food_id != null) || (b.user_id != null) - (a.user_id != null));
  const seen = new Set();
  return rows.filter((u) => !seen.has(u.unit_name) && seen.add(u.unit_name));
}

function entryEditor(food, units, { grams: initGrams, method: initMethod, level: initLevel, ratio = 1 } = {}) {
  const unitOpts = [
    ...(food.default_serving_g ? [{ unit_name: 'ที่', grams: Number(food.default_serving_g), verified: true }] : []),
    ...units,
    { unit_name: 'กรัม', grams: 1, verified: true },
  ];
  const st = {
    unit: initGrams ? unitOpts.length - 1 : 0, amount: initGrams ?? 1, ratio,
    method: initMethod ?? C.methodFromText(food.name_th),
    level: initLevel ?? (food.includes_cooking_oil ? 'ปกติ' : 'ไม่มี'),
  };
  const grams = () => st.amount * unitOpts[st.unit].grams;
  const value = () => {
    const oil = C.oilTbsp(st.method, st.level, food.includes_cooking_oil);
    const u = unitOpts[st.unit];
    return { grams: grams(), oil, ratio: st.ratio, ...C.computeEntry(food, grams(), oil, { ratio: st.ratio, unitVerified: u.verified }) };
  };
  const html = `
    <div class="result" data-k="out"></div>
    <label class="f">ปริมาณ</label>
    <div class="row">
      <select data-k="unit" class="grow">${unitOpts.map((u, i) => `<option value="${i}" ${i === st.unit ? 'selected' : ''}>${esc(u.unit_name)}${u.unit_name === 'กรัม' ? '' : ` · ${fmt(u.grams)} g${u.verified ? '' : ' (ยังไม่ชั่งยืนยัน)'}`}</option>`).join('')}</select>
      <input data-k="amount" type="number" inputmode="decimal" step="any" min="0" value="${st.amount}" style="width:96px;text-align:center">
    </div>
    <div class="chips" style="margin-top:8px">${AMOUNTS.map((a) => `<button type="button" data-a="${a}">${a === 0.5 ? '½' : a}</button>`).join('')}</div>
    <label class="f">วิธีปรุง ${food.includes_cooking_oil ? '<span class="faint">· เมนูนี้รวมน้ำมันแล้ว บวกเฉพาะส่วนที่เยอะกว่าปกติ</span>' : ''}</label>
    <select data-k="method">${Object.keys(C.OIL_TABLE).map((m) => `<option ${m === st.method ? 'selected' : ''}>${m}</option>`).join('')}</select>
    <label class="f">น้ำมัน</label>
    <div class="seg" data-k="levels">${C.OIL_LEVELS.map((l) => `<button type="button" data-l="${l}">${l}</button>`).join('')}</div>
    <label class="f">ทานไป</label>
    <div class="seg" data-k="ratios">${RATIOS.map(([r, th]) => `<button type="button" data-r="${r}">${th}</button>`).join('')}</div>`;
  const bind = (root) => {
    const out = $('[data-k=out]', root);
    const paint = () => {
      $$('[data-a]', root).forEach((b) => b.classList.toggle('on', Number(b.dataset.a) === st.amount));
      $$('[data-l]', root).forEach((b) => b.classList.toggle('on', b.dataset.l === st.level));
      $$('[data-r]', root).forEach((b) => b.classList.toggle('on', Number(b.dataset.r) === st.ratio));
      const v = value();
      out.innerHTML = `<div class="spread"><div><div class="kc">${fmt(v.kcal)} <span class="small muted" style="font-weight:300">kcal</span></div>
          <div class="small muted">ช่วง ${fmt(v.kcal_min)}–${fmt(v.kcal_max)} · ${fmt(v.grams)} g${v.oil ? ` + น้ำมัน ${v.oil} ชต.` : ''}</div></div>${badge(food.source)}</div>
        <div class="stats" style="margin-top:10px">
          <div class="stat"><div class="v" style="color:var(--p);font-size:1rem">${fmt(v.protein_g)} g</div><div class="k">โปรตีน</div></div>
          <div class="stat"><div class="v" style="color:var(--c);font-size:1rem">${fmt(v.carb_g)} g</div><div class="k">คาร์บ</div></div>
          <div class="stat"><div class="v" style="color:var(--f);font-size:1rem">${fmt(v.fat_g)} g</div><div class="k">ไขมัน</div></div></div>`;
      root.dispatchEvent(new CustomEvent('entrychange', { bubbles: true }));
    };
    $('[data-k=unit]', root).onchange = (e) => { st.unit = Number(e.target.value); paint(); };
    $('[data-k=amount]', root).oninput = (e) => { st.amount = Number(e.target.value) || 0; paint(); };
    $('[data-k=method]', root).onchange = (e) => { st.method = e.target.value; paint(); };
    $$('[data-a]', root).forEach((b) => (b.onclick = () => { st.amount = Number(b.dataset.a); $('[data-k=amount]', root).value = st.amount; paint(); }));
    $$('[data-l]', root).forEach((b) => (b.onclick = () => { st.level = b.dataset.l; paint(); }));
    $$('[data-r]', root).forEach((b) => (b.onclick = () => { st.ratio = Number(b.dataset.r); paint(); }));
    paint();
  };
  return { html, bind, value };
}

function whenFields(day, time, meal) {
  return `
    <label class="f">มื้อ</label>
    <div class="seg" data-k="meal">${Object.keys(MEALS).map((m) => `<button type="button" data-m="${m}" class="${m === meal ? 'on' : ''}">${MEALS_SHORT[m]}</button>`).join('')}</div>
    <label class="f">วันที่และเวลา</label>
    ${datePicker('when', day, { minYear: Number(C.ymd().slice(0, 4)) - 1 })}
    <div style="margin-top:8px;max-width:180px">${timePicker('when', time)}</div>`;
}
function bindWhen(root, onMeal) {
  bindDatePicker(root, 'when');
  let meal = $('[data-k=meal] .on', root)?.dataset.m ?? 'snack';
  $$('[data-k=meal] button', root).forEach((b) => (b.onclick = () => {
    meal = b.dataset.m; $$('[data-k=meal] button', root).forEach((x) => x.classList.toggle('on', x === b)); onMeal?.(meal);
  }));
  return () => {
    const day = readDate(root, 'when'), time = readTime(root, 'when');
    const at = C.atBangkok(day, time);
    return { meal, day, eaten_at: at.toISOString(), future: at.getTime() > Date.now() + 5 * 60000 };
  };
}
const defaultTime = (day, meal) => (isToday(day) ? C.hhmm() : (S.profile.meal_times?.[meal] ?? MEAL_DEFAULT[meal]));

// บันทึกใหม่จากฐานข้อมูลอาหาร
async function openLogSheet(food, { meal } = {}) {
  const units = await loadUnits(food.id);
  const ed = entryEditor(food, units);
  meal = meal ?? C.defaultMeal(S.profile.meal_times);
  const sheet = openSheet({
    title: food.name_th, done: 'บันทึก', body: `
      ${food.source_ref || food.shop_name ? `<div class="center small muted">${esc([food.shop_name, food.source_ref && 'อ้างอิง ' + food.source_ref].filter(Boolean).join(' · '))}</div>` : ''}
      ${ed.html}
      ${whenFields(S.day, defaultTime(S.day, meal), meal)}
      ${food.user_id ? `<div class="group" style="margin-top:16px"><div class="cell"><span class="lbl">${icon('star', 'chev')} เมนูประจำ</span>
        <label class="switch"><input type="checkbox" id="fav" ${food.is_favorite ? 'checked' : ''}><i></i></label></div></div>` : ''}
      <button class="btn gold block" style="margin-top:18px" id="save">บันทึก</button>`,
  });
  const root = sheet.el;
  ed.bind(root);
  const when = bindWhen(root);
  const save = async () => {
    const v = ed.value(), w = when();
    if (!v.grams) return toast('ใส่ปริมาณก่อน');
    if (!w.day) return toast('เลือกวันที่ให้ครบ');
    if (w.future) return toast('เลือกเวลาในอนาคตไม่ได้');
    $('#save', root).disabled = true;
    try {
      await q(sb.from('food_logs').insert({
        meal: w.meal, eaten_at: w.eaten_at, food_id: food.id, label: food.name_th, grams: round1(v.grams), eaten_ratio: v.ratio,
        oil_tbsp_added: v.oil, kcal: Math.round(v.kcal), kcal_min: Math.round(v.kcal_min), kcal_max: Math.round(v.kcal_max),
        protein_g: round1(v.protein_g), carb_g: round1(v.carb_g), fat_g: round1(v.fat_g), sodium_mg: round1(v.sodium_mg),
        source: food.source,
      }));
      const fav = $('#fav', root);
      if (fav && fav.checked !== !!food.is_favorite) await q(sb.from('foods').update({ is_favorite: fav.checked }).eq('id', food.id));
      const got = await awardOnce(5, `บันทึกมื้อ:${w.meal}:${w.day}`);
      toast(`บันทึก ${food.name_th} แล้ว${got ? ' +5 🪙' : ''}`);
      sheet.close(); S.day = w.day; go('#home');
    } catch (err) { fail(err); $('#save', root).disabled = false; }
  };
  $('#save', root).onclick = save; $('[data-ok]', root).onclick = save;
}

// แก้/ลบรายการที่บันทึกแล้ว
async function openEditLog(log) {
  const d = new Date(log.eaten_at);
  const day = C.ymd(d), time = C.hhmm(d);
  let food = null, ed = null;
  if (log.food_id) {
    const rows = await q(sb.from('foods').select('*').eq('id', log.food_id));
    food = rows[0] ?? null;
  }
  if (food) {
    const units = await loadUnits(food.id);
    const method = C.methodFromText(food.name_th);
    const level = C.OIL_LEVELS.find((l) => Math.abs(C.oilTbsp(method, l, food.includes_cooking_oil) - Number(log.oil_tbsp_added ?? 0)) < 1e-6);
    ed = entryEditor(food, units, { grams: Number(log.grams) || 100, method, level, ratio: Number(log.eaten_ratio ?? 1) });
  }
  const sheet = openSheet({
    title: 'แก้ไขรายการ', done: 'บันทึก', body: `
      <div class="center" style="font-weight:500;font-size:1.1rem">${esc(log.label)}</div>
      ${ed ? ed.html : `
        <div class="result"><span class="small muted">ค่านี้มาจาก ${badge(log.source)} แก้ตัวเลขได้โดยตรง</span>
          <label class="f">ชื่อ</label><input id="m-label" value="${esc(log.label)}">
          <div class="grid3" style="grid-template-columns:1fr 1fr 1fr">
            <div><label class="f">kcal</label><input id="m-kcal" type="number" inputmode="numeric" value="${esc(log.kcal)}"></div>
            <div><label class="f">ต่ำสุด</label><input id="m-min" type="number" inputmode="numeric" value="${esc(log.kcal_min ?? '')}"></div>
            <div><label class="f">สูงสุด</label><input id="m-max" type="number" inputmode="numeric" value="${esc(log.kcal_max ?? '')}"></div>
          </div></div>`}
      ${whenFields(day, time, log.meal ?? 'snack')}
      <button class="btn gold block" style="margin-top:18px" id="save">บันทึกการแก้ไข</button>
      <button class="btn danger block" style="margin-top:10px" id="del">${icon('trash')} ลบรายการนี้</button>`,
  });
  const root = sheet.el;
  ed?.bind(root);
  const when = bindWhen(root);
  const save = async () => {
    const w = when();
    if (!w.day) return toast('เลือกวันที่ให้ครบ');
    if (w.future) return toast('เลือกเวลาในอนาคตไม่ได้');
    let patch;
    if (ed) {
      const v = ed.value();
      patch = { grams: round1(v.grams), eaten_ratio: v.ratio, oil_tbsp_added: v.oil, kcal: Math.round(v.kcal),
        kcal_min: Math.round(v.kcal_min), kcal_max: Math.round(v.kcal_max), protein_g: round1(v.protein_g),
        carb_g: round1(v.carb_g), fat_g: round1(v.fat_g), sodium_mg: round1(v.sodium_mg) };
    } else {
      const k = Number($('#m-kcal', root).value);
      if (!(k >= 0)) return toast('ใส่ kcal ให้ถูกต้อง');
      patch = { label: $('#m-label', root).value.trim() || log.label, kcal: k,
        kcal_min: Number($('#m-min', root).value) || k, kcal_max: Number($('#m-max', root).value) || k };
    }
    try {
      await q(sb.from('food_logs').update({ ...patch, meal: w.meal, eaten_at: w.eaten_at }).eq('id', log.id));
      toast('แก้ไขแล้ว'); sheet.close(); S.day = w.day; renderHome();
    } catch (err) { fail(err); }
  };
  $('#save', root).onclick = save; $('[data-ok]', root).onclick = save;
  $('#del', root).onclick = async () => {
    if (!confirm(`ลบ "${log.label}"?`)) return;
    try { await q(sb.from('food_logs').delete().eq('id', log.id)); toast('ลบแล้ว'); sheet.close(); renderHome(); } catch (err) { fail(err); }
  };
}

// ---------- ค้นหา / บันทึก ----------
async function renderAdd(params) {
  const meal = MEALS[params.get('meal')] ? params.get('meal') : undefined;
  let tab = params.get('tab') ?? 'all';
  page({
    tab: 'add', title: 'บันทึกอาหาร',
    sub: `${icon('calendar', 'chev')} ${C.thaiDate(S.day, { weekday: true })}${meal ? ` · ${MEALS[meal]}` : ''}`,
    body: `
    <div class="search">${icon('search')}<input id="qbox" type="search" placeholder="ค้นหาเมนู เช่น กะเพรา ข้าวมันไก่" autocomplete="off" value="${esc(params.get('q') ?? '')}"></div>
    <div class="seg" style="margin-top:12px" id="tabs">
      <button type="button" data-t="all">ทั้งหมด</button><button type="button" data-t="fav">เมนูประจำ</button><button type="button" data-t="recent">ล่าสุด</button>
    </div>
    <div class="group" style="margin-top:14px" id="results"></div>
    <a class="btn tint block" href="#newfood" style="margin-top:16px">${icon('plus')} เพิ่มอาหารใหม่</a>
    <p class="note">ไม่เจอเมนู? เพิ่มเองจากฉลากหรือ Thai FCD (มหิดล) ครั้งเดียว ใช้ได้ตลอด</p>`,
  });
  let timer, foods = [];
  const show = (rows, emptyMsg) => {
    foods = rows;
    $('#results').innerHTML = rows.length ? rows.map((f, i) => `
      <button class="cell" data-i="${i}">
        <span class="lbl">${f.is_favorite ? '<span style="color:var(--c)">★</span> ' : ''}${esc(f.name_th)}
          <span class="sub">${badge(f.source)}${f.shop_name ? ` · ${esc(f.shop_name)}` : ''}</span></span>
        <span class="val small">${fmt(f.kcal_100g)}<span class="faint"> /100g</span></span>${icon('chevR', 'chev')}
      </button>`).join('') : `<div class="empty">${emptyMsg}</div>`;
    $$('#results [data-i]').forEach((b) => (b.onclick = () => openLogSheet(foods[Number(b.dataset.i)], { meal })));
  };
  const search = async () => {
    const term = $('#qbox').value.trim();
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    try {
      if (tab === 'recent' && !term) {
        const rows = await q(sb.from('food_logs').select('food_id, foods(*)').not('food_id', 'is', null).order('eaten_at', { ascending: false }).limit(60));
        const seen = new Set();
        return show(rows.map((r) => r.foods).filter((f) => f && !seen.has(f.id) && seen.add(f.id)).slice(0, 20), 'ยังไม่มีประวัติการบันทึก');
      }
      if (tab === 'fav' && !term) return show(await q(sb.from('foods').select('*').eq('is_favorite', true).order('name_th').limit(80)), 'ยังไม่มีเมนูประจำ<br><span class="small">กด ★ ตอนบันทึกเพื่อเพิ่ม</span>');
      if (!term) return show([], 'พิมพ์ชื่ออาหารเพื่อค้นหา');
      let rows = await q(sb.rpc('search_foods', { q: term }));
      if (tab === 'fav') rows = rows.filter((r) => r.is_favorite);
      show(rows, `ไม่พบ "${esc(term)}" ในรายการ<br>
        <a class="btn gold" style="margin-top:12px" href="#photo?q=${encodeURIComponent(term)}">${icon('sparkle')} ให้ฟรานเชสก้าประเมิน "${esc(term)}"</a>
        <div class="small" style="margin-top:8px">ประเมินจากชื่อด้วย AI แล้วกด "จำเมนูนี้" ครั้งหน้าค้นหาเจอเลย</div>`);
      if (rows.length) $('#results').insertAdjacentHTML('beforeend',
        `<a class="cell" href="#photo?q=${encodeURIComponent(term)}">${icon('sparkle', 'chev')}<span class="lbl small">ไม่ใช่? ให้ฟรานเชสก้าประเมิน "${esc(term)}" ด้วย AI</span></a>`);
    } catch (e) { fail(e); }
  };
  $('#qbox').oninput = () => { clearTimeout(timer); timer = setTimeout(search, 250); };
  $$('#tabs button').forEach((b) => (b.onclick = () => { tab = b.dataset.t; search(); }));
  search();
}

// ---------- เพิ่มอาหารใหม่ ----------
function renderNewFood(params) {
  page({
    tab: 'add', title: 'เพิ่มอาหารใหม่', small: 'อาหารใหม่',
    left: `<a class="icon-btn" href="#add">${icon('chevL')}กลับ</a>`,
    body: `
    <form id="f">
      <div class="card">
        <label class="f" style="margin-top:0">ชื่อเมนู</label><input name="name_th" required value="${esc(params.get('name') ?? '')}" placeholder="เช่น กะเพราหมูสับ">
        <label class="f">ชื่ออื่นที่ใช้ค้นหา (คั่นด้วย ,)</label><input name="aliases" placeholder="เช่น ผัดกะเพรา, กะเพราหมู">
        <label class="f">ชื่อร้าน (ถ้ามี)</label><input name="shop_name">
      </div>
      <div class="section-h">ที่มาของตัวเลข</div>
      <div class="card" style="margin-top:0">
        <select name="source">
          <option value="thai_fcd">Thai FCD (มหิดล)</option><option value="label">ฉลากโภชนาการ</option>
          <option value="self_weighed">ชั่ง/คำนวณเอง</option><option value="moph">กรมอนามัย</option></select>
        <label class="f">รหัสอ้างอิง / หมายเหตุ</label><input name="source_ref" placeholder="รหัส FCD">
      </div>
      <div class="section-h">คุณค่าทางโภชนาการ ต่อ 100 กรัม</div>
      <div class="card" style="margin-top:0">
        <div class="grid2">
          <div><label class="f" style="margin-top:0">พลังงาน (kcal)</label><input name="kcal_100g" type="number" inputmode="decimal" step="any" min="0" required></div>
          <div><label class="f" style="margin-top:0">น้ำหนักต่อที่ (g)</label><input name="default_serving_g" type="number" inputmode="decimal" step="any" min="0"></div>
          <div><label class="f">โปรตีน (g)</label><input name="protein_100g" type="number" inputmode="decimal" step="any" min="0"></div>
          <div><label class="f">คาร์โบไฮเดรต (g)</label><input name="carb_100g" type="number" inputmode="decimal" step="any" min="0"></div>
          <div><label class="f">ไขมัน (g)</label><input name="fat_100g" type="number" inputmode="decimal" step="any" min="0"></div>
          <div><label class="f">โซเดียม (mg)</label><input name="sodium_mg_100g" type="number" inputmode="decimal" step="any" min="0"></div>
        </div>
        <p class="small muted" style="margin:12px 0 0">ฉลากที่บอกค่าต่อหน่วยบริโภค ให้หารด้วยกรัมต่อหน่วยแล้วคูณ 100</p>
      </div>
      <div class="group">
        <div class="cell"><span class="lbl">ค่านี้รวมน้ำมันที่ใช้ปรุงแล้ว</span><label class="switch"><input type="checkbox" name="includes_cooking_oil"><i></i></label></div>
        <div class="cell"><span class="lbl">เมนูประจำ</span><label class="switch"><input type="checkbox" name="is_favorite" checked><i></i></label></div>
      </div>
      <button class="btn gold block" style="margin-top:18px">บันทึกอาหาร</button>
    </form>`,
  });
  // มาจากการอ่านฉลาก → เติมค่าให้ ตรวจแล้วกดบันทึก
  if (pendingNewFood) {
    const f = $('#f');
    for (const [k, v] of Object.entries(pendingNewFood)) if (f.elements[k] && v != null && v !== '') f.elements[k].value = v;
    pendingNewFood = null;
  }
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const num = (k) => (fd.get(k) === '' ? null : Number(fd.get(k)));
    try {
      const row = await q(sb.from('foods').insert({
        name_th: fd.get('name_th').trim(),
        aliases: fd.get('aliases').split(',').map((s) => s.trim()).filter(Boolean),
        source: fd.get('source'), source_ref: fd.get('source_ref') || null,
        kcal_100g: num('kcal_100g'), protein_100g: num('protein_100g'), carb_100g: num('carb_100g'),
        fat_100g: num('fat_100g'), sodium_mg_100g: num('sodium_mg_100g'), default_serving_g: num('default_serving_g'),
        shop_name: fd.get('shop_name') || null,
        includes_cooking_oil: fd.has('includes_cooking_oil'), is_favorite: fd.has('is_favorite'),
      }).select().single());
      toast('เพิ่มเมนูแล้ว');
      location.hash = `#add?q=${encodeURIComponent(row.name_th)}`;
      setTimeout(() => openLogSheet(row), 150);
    } catch (err) { fail(err); }
  };
}

// ---------- ถ่ายรูป → AI ----------
async function resizeImage(file, maxSide = 1024, quality = 0.8) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * scale); cv.height = Math.round(bmp.height * scale);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  const url = cv.toDataURL('image/jpeg', quality);
  return { dataUrl: url, base64: url.split(',')[1] };
}

function renderPhoto(params = new URLSearchParams()) {
  page({
    tab: 'photo', title: 'ถ่ายรูปอาหาร', small: 'ถ่ายรูป',
    sub: 'ฟรานเชสก้าจะดูว่าเป็นเมนูอะไร แล้วใช้ตัวเลขจากฐานข้อมูลเป็นหลัก',
    body: `
    <div class="seg" id="pmode" style="margin-bottom:12px">
      <button type="button" data-pm="food" class="on">อาหาร / เครื่องดื่ม</button>
      <button type="button" data-pm="label">ฉลากโภชนาการ</button></div>
    <label class="card center" id="pick" style="display:block;cursor:pointer;border:2px dashed var(--line);box-shadow:none;padding:28px 16px">
      <input id="file" type="file" accept="image/*" capture="environment" hidden>
      <div id="preview-img"><span class="qi" style="display:inline-grid;place-items:center;width:64px;height:64px;border-radius:20px;color:#fff;background:linear-gradient(135deg,var(--gold-2),var(--gold))">${icon('camera')}</span>
        <div style="margin-top:10px;font-weight:500">แตะเพื่อถ่ายรูปหรือเลือกรูป</div>
        <div class="small muted" id="pickHint">ถ่ายให้เห็นทั้งจาน มีช้อนวางข้างๆ ช่วยประเมินขนาด</div></div>
    </label>
    <label class="f" id="noteLbl">ชื่อเมนูหรือรายละเอียด (ไม่บังคับ แต่ช่วยให้แม่นขึ้นมาก)</label>
    <input id="note" maxlength="200" placeholder="เช่น ชาไทยเย็น หวานน้อย แก้ว 22 oz · ร้านข้างทาง น้ำมันเยอะ">
    <button class="btn gold block" id="go" style="margin-top:16px" disabled>${icon('sparkle')} ให้ฟรานเชสก้าดู</button>
    <p class="xs muted center" id="textHint" style="margin:8px 0 0">ไม่มีรูปก็ได้ พิมพ์ชื่อเมนูแล้วกดปุ่มเลย ฟรานเชสก้าจะประเมินจากชื่อ</p>
    <p class="note">ส่งเฉพาะรูปอาหารและข้อความนี้ไปที่ Gemini ไม่มีข้อมูลส่วนตัว</p>
    <div id="out"></div>`,
  });
  let img = null, mode = 'food';
  const HINTS = {
    food: ['ถ่ายให้เห็นทั้งจาน มีช้อนวางข้างๆ ช่วยประเมินขนาด', 'ชื่อเมนูหรือรายละเอียด (ไม่บังคับ แต่ช่วยให้แม่นขึ้นมาก)', 'เช่น ชาไทยเย็น หวานน้อย แก้ว 22 oz · ร้านข้างทาง น้ำมันเยอะ'],
    label: ['ถ่ายตาราง "ข้อมูลโภชนาการ" ข้างกล่องหรือขวดให้ชัด ไม่เบลอ ไม่สะท้อนแสง', 'ชื่อสินค้า (ไม่บังคับ)', 'เช่น นมเปรี้ยวรสส้ม ขวดเล็ก'],
  };
  $$('#pmode [data-pm]').forEach((b) => (b.onclick = () => {
    mode = b.dataset.pm;
    $$('#pmode [data-pm]').forEach((x) => x.classList.toggle('on', x === b));
    if (!img) $('#pickHint').textContent = HINTS[mode][0];
    $('#noteLbl').textContent = HINTS[mode][1];
    $('#note').placeholder = HINTS[mode][2];
    $('#textHint').hidden = mode === 'label';
    $('#out').innerHTML = '';
    canGo();
  }));
  // อาหาร: มีรูป หรือพิมพ์ชื่อก็ได้ · ฉลาก: ต้องมีรูป
  const canGo = () => { $('#go').disabled = !(img || (mode === 'food' && $('#note').value.trim())); };
  $('#note').oninput = canGo;
  $('#file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      img = await resizeImage(f); $('#go').disabled = false;
      $('#preview-img').innerHTML = `<img src="${img.dataUrl}" alt="รูปอาหารที่เลือก" style="width:100%;border-radius:14px;display:block">
        <div class="small muted" style="margin-top:8px">แตะเพื่อเปลี่ยนรูป</div>`;
    } catch (err) { fail(err); }
  };
  $('#go').onclick = () => run($('#note').value.trim());
  // ส่งรูปให้ AI ดู (ใช้ซ้ำได้ตอนผู้ใช้บอกว่า "ไม่ใช่เมนูนี้")
  const run = async (note) => {
    const go = $('#go'); go.disabled = true;
    const pickedMode = mode;
    const runMode = mode === 'food' && !img ? 'text' : mode;
    if (runMode === 'label' && !img) { go.disabled = false; return toast('ถ่ายรูปฉลากก่อนนะ'); }
    if (runMode === 'text' && !note) { go.disabled = false; return toast('พิมพ์ชื่อเมนูก่อนนะ'); }
    const again = () => { mode = pickedMode; run(note); };
    const LINES = runMode === 'label'
      ? ['ฟรานเชสก้ากำลังใส่แว่นอ่านฉลาก...', 'ไล่อ่านทีละบรรทัด...', 'พลังงานเท่าไรนะ...', 'ดูหน่วยบริโภค...', 'ใกล้เสร็จแล้ว รออีกนิดนะ']
      : runMode === 'text'
      ? [`ฟรานเชสก้ากำลังนึกถึง "${esc(note.slice(0, 30))}"...`, 'นึกออกแล้ว ปกติจานละเท่าไรนะ...', 'กำลังนับส่วนประกอบ...', 'ใกล้เสร็จแล้ว รออีกนิดนะ']
      : ['ฟรานเชสก้ากำลังดมจานอยู่...', 'ฟุดฟิด... กลิ่นนี้คุ้นๆ', 'กำลังนับว่ามีกี่ทัพพี...', 'ดูว่าน้ำมันเยอะไหม...', 'ใกล้เสร็จแล้ว รออีกนิดนะ'];
    $('#out').innerHTML = `<div class="card center">${francesca('sniff', { size: 140 })}
      <div class="bubble" id="sniffMsg">${LINES[0]}</div>
      <div class="small muted" style="margin-top:8px"><span id="sniffSec">0</span> วินาที · ถ้า AI ตัวหลักช้า จะสลับไปตัวสำรองให้เอง</div>
      <button class="btn plain" id="cancelAi" style="margin-top:6px">ยกเลิก</button></div>`;
    $('#out').scrollIntoView({ behavior: 'smooth' });
    const t0 = Date.now();
    const tick = setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      const sec = $('#sniffSec'); if (!sec) return clearInterval(tick);
      sec.textContent = s;
      if (s && s % 5 === 0) $('#sniffMsg').textContent = LINES[Math.min(LINES.length - 1, s / 5)];
    }, 1000);
    // หมดเวลา 115 วินาที (เซิร์ฟเวอร์ลองหลายรุ่นรวมไม่เกิน ~100) หรือกดยกเลิก → ไม่ค้าง
    let cancel;
    const stop = new Promise((resolve) => {
      const t = setTimeout(() => resolve({ timeout: true }), 115000);
      cancel = () => { clearTimeout(t); resolve({ cancelled: true }); };
      $('#cancelAi').onclick = cancel;
    });
    try {
      const r = await Promise.race([
        sb.functions.invoke('analyze-food', { body: runMode === 'text'
          ? { note, mode: 'text' }
          : { image_base64: img.base64, mime_type: 'image/jpeg', note, mode: runMode } }),
        stop,
      ]);
      if (r.cancelled) return aiFallback('ยกเลิกแล้ว');
      if (r.timeout) return aiFallback('ฟรานเชสก้าดมนานเกินไป AI ตอบช้าผิดปกติ ลองใหม่อีกครั้ง หรือ', again);
      const { data, error } = r;
      if (error) {
        let msg = 'AI ใช้ไม่ได้ตอนนี้';
        try {
          const b = await error.context.json();
          msg = { daily_cap: 'ใช้ AI ครบเพดานวันนี้แล้ว', not_configured: 'ยังไม่ได้ตั้ง Gemini API key',
            ai_timeout: 'AI ตอบช้าเกินไป ลองใหม่อีกครั้ง หรือ', unauthorized: 'ต้องเปิดแอปใหม่อีกครั้ง',
            ai_busy: 'AI ฟรีของ Google มีคนใช้เยอะชั่วคราว รอสักครู่แล้วกดลองใหม่ หรือ' }[b?.error]
            ?? (b?.status === 429 ? 'โควตา AI ฟรีของ Google เต็มชั่วคราว รอสักครู่แล้วลองใหม่ หรือ' : msg);
        } catch {}
        return aiFallback(msg, again);
      }
      if (runMode === 'label') return showLabelResult(data);
      await showAiResult(data, {
        retry: (name) => run(runMode === 'text' ? name : `ผู้ใช้บอกว่าในรูปคือ: ${name}${note ? ` · ${note}` : ''}`.slice(0, 240)),
      });
    } catch (err) { console.error(err); aiFallback('AI ใช้ไม่ได้ตอนนี้', again); }
    finally { clearInterval(tick); cancel?.(); canGo(); }
  };
  // มาจากหน้าค้นหา (#photo?q=ข้าวต้ม) → ประเมินจากชื่อทันที
  const q0 = (params.get('q') ?? '').trim();
  if (q0) {
    history.replaceState(null, '', '#photo'); // กดย้อนกลับ/รีเฟรชแล้วไม่ถาม AI ซ้ำ
    $('#note').value = q0.slice(0, 200); canGo(); run(q0.slice(0, 200));
  }
}

function aiFallback(msg, again) {
  $('#out').innerHTML = `<div class="warn">${esc(msg)} · บันทึกด้วยการค้นหาแทนได้เลย</div>
    ${again ? `<button class="btn gold block" id="aiAgain" style="margin-bottom:10px">${icon('repeat')} ลองใหม่</button>` : ''}
    <a class="btn block" href="#add">${icon('search')} ค้นหาอาหาร</a>`;
  if (again) $('#aiAgain').onclick = again;
}

// ผลอ่านฉลากโภชนาการ → แปลงเป็นค่าต่อ 100 g แล้วเปิดฟอร์มเพิ่มอาหารให้ตรวจก่อนบันทึก
function showLabelResult(L) {
  if (!L?.readable) return aiFallback('ฟรานเชสก้าอ่านฉลากไม่ออก ลองถ่ายให้ชัดขึ้น ให้เห็นตาราง "ข้อมูลโภชนาการ" เต็มๆ หรือ');
  const per = (v) => (v == null ? '' : round1(v / L.serving_size * 100));
  const u = L.serving_unit === 'ml' ? 'มล.' : 'g';
  $('#out').innerHTML = `<section class="card">
    <h2 style="font-size:1.3rem">${esc(L.product_name || 'สินค้าจากฉลาก')}</h2>
    <div class="small muted">ต่อ 1 หน่วยบริโภค (${fmt(L.serving_size)} ${u})${L.servings_per_container ? ` · ทั้งห่อมี ${fmt(L.servings_per_container, 1)} หน่วย` : ''}</div>
    <div class="kc" style="margin-top:8px">${fmt(L.kcal)} <span class="small muted" style="font-weight:300">kcal</span></div>
    <div class="small muted">${[['โปรตีน', L.protein_g, 'g'], ['คาร์บ', L.carb_g, 'g'], ['ไขมัน', L.fat_g, 'g'], ['น้ำตาล', L.sugar_g, 'g'], ['โซเดียม', L.sodium_mg, 'mg']]
      .filter(([, v]) => v != null).map(([k, v, un]) => `${k} ${fmt(v, 1)} ${un}`).join(' · ')}</div>
    ${L.serving_unit === 'ml' ? '<p class="xs muted">เครื่องดื่มคิด 1 มล. ≈ 1 กรัม</p>' : ''}
    <div class="warn" style="margin-top:10px">ตรวจตัวเลขกับฉลากจริงอีกครั้งก่อนบันทึกนะ</div>
    <button class="btn gold block" id="labelSave">${icon('plus')} เพิ่มเป็นเมนูของฉัน แล้วบันทึก</button></section>`;
  $('#labelSave').onclick = () => {
    pendingNewFood = {
      name_th: L.product_name || '', source: 'label', source_ref: `ฉลาก (อ่านด้วย AI)${L.sugar_g != null ? ` · น้ำตาล ${fmt(L.sugar_g, 1)} g/หน่วย` : ''}`,
      kcal_100g: per(L.kcal), protein_100g: per(L.protein_g), carb_100g: per(L.carb_g), fat_100g: per(L.fat_g),
      sodium_mg_100g: per(L.sodium_mg), default_serving_g: L.serving_size,
    };
    go('#newfood');
  };
}
let pendingNewFood = null;

// ช่องให้บอกชื่อที่ถูก แล้วให้ AI ดูรูปเดิมใหม่
const retryBox = (retry) => (retry ? `<div class="retry" style="margin-top:10px">
    <button type="button" class="btn plain" data-retry-open style="padding:6px 0;min-height:0">ไม่ใช่เมนูนี้? บอกชื่อที่ถูก</button>
    <div data-retry-form hidden><div class="row" style="gap:8px;margin-top:6px">
      <input data-retry-name maxlength="80" placeholder="เช่น โกโก้เย็น หวานน้อย แก้วใหญ่" style="flex:1">
      <button type="button" class="btn gold" data-retry-go>ให้ดูใหม่</button></div></div></div>` : '');

function bindRetry(scope, retry) {
  if (!retry) return;
  $$('[data-retry-open]', scope).forEach((b) => (b.onclick = () => {
    const f = b.nextElementSibling; f.hidden = false; b.hidden = true; $('[data-retry-name]', f).focus();
  }));
  $$('[data-retry-go]', scope).forEach((b) => (b.onclick = () => {
    const name = $('[data-retry-name]', b.closest('[data-retry-form]')).value.trim();
    if (!name) return toast('พิมพ์ชื่อเมนูที่ถูกก่อนนะ');
    retry(name);
  }));
}

async function showAiResult(ai, { retry } = {}) {
  const items = ai?.items ?? [];
  if (!items.length) {
    aiFallback('ฟรานเชสก้าไม่เห็นอาหารในรูป');
    if (retry) { $('#out').insertAdjacentHTML('afterbegin', retryBox(retry)); bindRetry($('#out'), retry); }
    return;
  }
  const matches = await Promise.all(items.map(async (it) => {
    let rows = await q(sb.rpc('search_foods', { q: it.name_th, max_results: 3 }));
    if (!rows.length && it.name_en) rows = await q(sb.rpc('search_foods', { q: it.name_en, max_results: 3 }));
    return rows.slice(0, 3);
  }));
  const meal = C.defaultMeal(S.profile.meal_times);
  $('#out').innerHTML = `
    ${ai.question ? `<div class="bubble" style="margin-top:18px">🐕 ${esc(ai.question)}</div>` : ''}
    ${ai.notes ? `<p class="small muted">${esc(ai.notes)}</p>` : ''}
    ${items.map((it, i) => `<section class="card" data-item="${i}">
      <div class="spread"><h2 style="font-size:1.3rem">${esc(it.name_th)}</h2>
        <span class="pill">มั่นใจ ${fmt((it.confidence ?? 0) * 100)}%</span></div>
      <div class="small muted">AI ประเมิน ${fmt(it.est_kcal_min)}–${fmt(it.est_kcal_max)} kcal · ~${fmt(it.est_grams)} g</div>
      ${(it.components ?? []).length ? `<div class="small muted">${it.components.map((c) => `${esc(c.name_th)} ${fmt(c.amount, 1)} ${esc(c.unit)}`).join(' · ')}</div>` : ''}
      ${it.confidence < 0.6 ? '<div class="warn">ฟรานเชสก้าไม่ค่อยแน่ใจ ช่วยเช็กเมนูกับปริมาณหน่อย</div>' : ''}
      ${retryBox(retry)}
      <label class="f">เลือกข้อมูลที่ตรงที่สุด</label>
      <div class="group" style="box-shadow:none;background:var(--bg-2)">
        ${matches[i].map((f, j) => `<button type="button" class="cell" data-m="${j}" style="background:transparent">
          <span class="lbl">${esc(f.name_th)}<span class="sub">${badge(f.source)} ${fmt(f.kcal_100g)} kcal/100g</span></span><span class="ck"></span></button>`).join('')}
        <button type="button" class="cell" data-m="ai" style="background:transparent"><span class="lbl">ใช้ค่าประมาณจาก AI<span class="sub">${badge('ai_estimate')}</span></span><span class="ck"></span></button>
        <button type="button" class="cell" data-m="skip" style="background:transparent"><span class="lbl muted">ไม่บันทึกรายการนี้</span><span class="ck"></span></button>
      </div>
      <div class="ed"></div>
    </section>`).join('')}
    <section class="card">${whenFields(S.day, defaultTime(S.day, meal), meal)}</section>
    <button class="btn gold block" id="saveAll">${icon('check')} บันทึกทั้งหมด</button>`;

  const out = $('#out');
  bindRetry(out, retry);
  const state = items.map((_, i) => ({ choice: matches[i].length ? 0 : 'ai', ed: null }));
  // ค่ากลางที่ AI ประเมิน (ทั้งที่) / ค่าที่ผู้ใช้แก้เอง
  const aiMid = (it) => ((it.est_kcal_min ?? 0) + (it.est_kcal_max ?? 0)) / 2;
  const kcalOf = (i) => state[i].kcal ?? aiMid(items[i]);
  const nameOf = (i) => (state[i].name ?? items[i].name_th).trim() || items[i].name_th;
  // ช่วง kcal ตามส่วนที่ทาน: ถ้าแก้เอง ใช้ค่าที่แก้เป็นค่าเดียว
  const rangeOf = (i, r) => {
    const it = items[i];
    if (state[i].kcal != null) { const v = state[i].kcal * r; return { lo: v, hi: v, mid: v }; }
    const lo = (it.est_kcal_min ?? 0) * r, hi = (it.est_kcal_max ?? it.est_kcal_min ?? 0) * r;
    return { lo, hi, mid: (lo + hi) / 2 };
  };
  const units = await Promise.all(matches.map((ms) => (ms[0] ? loadUnits(ms[0].id) : [])));
  const when = bindWhen(out);

  const paintItem = async (i) => {
    const it = items[i], card = $(`[data-item="${i}"]`), box = $('.ed', card);
    $$('[data-m]', card).forEach((b) => { const on = String(b.dataset.m) === String(state[i].choice); $('.ck', b).innerHTML = on ? icon('check', 'chev') : ''; $('.ck', b).style.color = 'var(--gold)'; });
    const ch = state[i].choice;
    if (ch === 'skip') { box.innerHTML = ''; state[i].ed = null; return; }
    if (ch === 'ai') {
      state[i].ed = null;
      state[i].ratio ??= 1;
      state[i].remember ??= !matches[i].length && it.est_grams > 0;
      const draw = () => {
        const r = state[i].ratio, rg = rangeOf(i, r);
        const mac = [['โปรตีน', it.est_protein_g], ['คาร์บ', it.est_carb_g], ['ไขมัน', it.est_fat_g]]
          .filter(([, v]) => v != null).map(([k, v]) => `${k} ${fmt(v * r)} g`).join(' · ');
        $('.ai-kc', box).innerHTML = `<div class="kc">${fmt(rg.mid)} <span class="small muted" style="font-weight:300">kcal</span></div>
          <div class="small muted">${state[i].kcal != null ? 'แก้เอง' : `ช่วง ${fmt(rg.lo)}–${fmt(rg.hi)}`}${mac ? ` · ${mac}` : ''}</div>`;
      };
      box.innerHTML = `<div class="result"><div class="ai-kc"></div>
        <div class="grid2" style="margin-top:4px">
          <div><label class="f">ชื่อที่จะบันทึก</label><input data-name maxlength="80" value="${esc(nameOf(i))}"></div>
          <div><label class="f">kcal ทั้งที่ (แก้ได้)</label><input data-kcal type="number" inputmode="decimal" min="0" step="any" value="${Math.round(kcalOf(i))}"></div>
        </div>
        <label class="f">ทานไปเท่าไร</label>
        <div class="seg" data-k="ratio">${RATIOS.map(([v, th]) => `<button type="button" data-r="${v}" class="${v === state[i].ratio ? 'on' : ''}">${th}</button>`).join('')}</div>
        ${it.est_grams > 0 ? `<div class="spread" style="margin-top:12px"><span class="small">จำเมนูนี้ไว้ ครั้งหน้าค้นหาเจอเลย<span class="xs muted" style="display:block">เก็บเป็นค่าประมาณ AI แก้ภายหลังได้</span></span>
          <label class="switch"><input type="checkbox" data-remember ${state[i].remember ? 'checked' : ''}><i></i></label></div>` : ''}</div>`;
      $$('[data-r]', box).forEach((b) => (b.onclick = () => {
        state[i].ratio = Number(b.dataset.r); $$('[data-r]', box).forEach((x) => x.classList.toggle('on', x === b)); draw();
      }));
      $('[data-remember]', box)?.addEventListener('change', (e) => (state[i].remember = e.target.checked));
      $('[data-name]', box).oninput = (e) => (state[i].name = e.target.value);
      $('[data-kcal]', box).oninput = (e) => {
        const v = e.target.value === '' ? null : Number(e.target.value);
        state[i].kcal = v != null && v >= 0 && Math.round(v) !== Math.round(aiMid(it)) ? v : null; draw();
      };
      draw();
      return;
    }
    const food = matches[i][ch];
    const u = ch === 0 ? units[i] : await loadUnits(food.id);
    const ed = entryEditor(food, u, {
      grams: it.est_grams || undefined,
      method: C.methodFromText(`${it.cooking_method ?? ''} ${it.name_th}`),
      level: C.OIL_LEVELS.includes(it.oil_level) ? it.oil_level : undefined,
    });
    box.innerHTML = ed.html + '<div class="xcheck"></div>';
    const xcheck = () => {
      const v = ed.value(), mid = ((it.est_kcal_min ?? 0) + (it.est_kcal_max ?? 0)) / 2;
      $('.xcheck', box).innerHTML = mid && Math.abs(v.kcal - mid) / mid > 0.3
        ? `<div class="warn">ฐานข้อมูลได้ ${fmt(v.kcal)} แต่ AI ประเมิน ~${fmt(mid)} kcal (ต่างเกิน 30%) ช่วยเช็กปริมาณหน่อย</div>` : '';
    };
    box.addEventListener('entrychange', xcheck);
    ed.bind(box);
    state[i].ed = { food, ed };
  };

  items.forEach((_, i) => {
    $$(`[data-item="${i}"] [data-m]`).forEach((b) => (b.onclick = () => {
      const m = b.dataset.m; state[i].choice = m === 'ai' || m === 'skip' ? m : Number(m); paintItem(i);
    }));
    paintItem(i);
  });

  $('#saveAll').onclick = async (e) => {
    const w = when();
    if (!w.day) return toast('เลือกวันที่ให้ครบ');
    if (w.future) return toast('เลือกเวลาในอนาคตไม่ได้');
    const rows = [];
    e.currentTarget.disabled = true;
    // เมนูใหม่ที่เลือก "จำไว้" → เก็บเป็นเมนูของฉัน (ค่าต่อ 100 g จากที่ AI ประเมิน) ครั้งหน้าค้นหาเจอ
    const remembered = {};
    try {
      for (const [i, it] of items.entries()) {
        const st = state[i];
        if (st.choice !== 'ai' || !st.remember || !(it.est_grams > 0)) continue;
        const per = (v) => (v == null ? null : round1(v / it.est_grams * 100));
        const mid = kcalOf(i), edited = state[i].kcal != null || nameOf(i) !== it.name_th;
        const [food] = await q(sb.from('foods').insert({
          name_th: nameOf(i), name_en: it.name_en || null, source: 'ai_estimate',
          source_ref: edited ? 'Gemini จากรูป · แก้โดยผู้ใช้' : 'Gemini จากรูป',
          kcal_100g: round1(mid / it.est_grams * 100), protein_100g: per(it.est_protein_g), carb_100g: per(it.est_carb_g),
          fat_100g: per(it.est_fat_g), sodium_mg_100g: per(it.est_sodium_mg), includes_cooking_oil: true,
          default_serving_g: Math.round(it.est_grams),
        }).select('id'));
        remembered[i] = food.id;
      }
    } catch (err) { console.warn('remember food', err); }
    items.forEach((it, i) => {
      const st = state[i];
      if (st.choice === 'skip') return;
      const common = { meal: w.meal, eaten_at: w.eaten_at, ai_confidence: it.confidence ?? null, ai_raw: it };
      if (st.choice === 'ai') {
        const r = st.ratio ?? 1, { lo, hi, mid } = rangeOf(i, r);
        const m = (v) => (v == null ? null : round1(v * r));
        rows.push({ ...common, food_id: remembered[i] ?? null, label: nameOf(i), grams: it.est_grams ? round1(it.est_grams * r) : null,
          eaten_ratio: r, kcal: Math.round(mid), kcal_min: Math.round(lo), kcal_max: Math.round(hi),
          protein_g: m(it.est_protein_g), carb_g: m(it.est_carb_g), fat_g: m(it.est_fat_g), sodium_mg: m(it.est_sodium_mg),
          source: 'ai_estimate' });
      } else {
        const { food, ed } = st.ed, v = ed.value();
        rows.push({ ...common, food_id: food.id, label: food.name_th, grams: round1(v.grams), eaten_ratio: v.ratio, oil_tbsp_added: v.oil,
          kcal: Math.round(v.kcal),
          kcal_min: Math.round(Math.min(v.kcal_min, it.est_kcal_min ?? v.kcal_min)),
          kcal_max: Math.round(Math.max(v.kcal_max, it.est_kcal_max ?? v.kcal_max)),
          protein_g: round1(v.protein_g), carb_g: round1(v.carb_g), fat_g: round1(v.fat_g), sodium_mg: round1(v.sodium_mg),
          source: food.source });
      }
    });
    if (!rows.length) { $('#saveAll').disabled = false; return toast('ไม่มีรายการให้บันทึก'); }
    try {
      await q(sb.from('food_logs').insert(rows));
      const got = await awardOnce(5, `บันทึกมื้อ:${w.meal}:${w.day}`);
      const nNew = Object.keys(remembered).length;
      toast(`บันทึก ${rows.length} รายการ${nNew ? ` · จำเมนูใหม่ ${nNew} เมนู` : ''}${got ? ' +5 🪙' : ''}`);
      S.day = w.day; go('#home');
    } catch (err) { fail(err); $('#saveAll').disabled = false; }
  };
}

// ---------- น้ำหนัก ----------
function weightChart(trend, goal) {
  if (trend.length < 2) return '<div class="empty small">ชั่งอย่างน้อย 2 วันเพื่อดูกราฟ</div>';
  const W = 340, H = 190, padL = 30, padR = 8, padT = 10, padB = 22;
  const xs = trend.map((p) => new Date(p.day).getTime());
  const ys = trend.flatMap((p) => [p.kg, p.trend]).concat(goal ? [goal] : []);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = Math.floor(Math.min(...ys) - 0.5), y1 = Math.ceil(Math.max(...ys) + 0.5);
  const X = (t) => padL + (W - padL - padR) * (t - x0) / (x1 - x0 || 1);
  const Y = (v) => padT + (H - padT - padB) * (1 - (v - y0) / (y1 - y0 || 1));
  const line = trend.map((p, i) => `${X(xs[i])},${Y(p.trend)}`).join(' ');
  const area = `${X(xs[0])},${H - padB} ${line} ${X(xs[xs.length - 1])},${H - padB}`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="กราฟน้ำหนักและแนวโน้ม">
    <defs><linearGradient id="wfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--gold)" stop-opacity=".28"/><stop offset="1" stop-color="var(--gold)" stop-opacity="0"/></linearGradient></defs>
    ${[y0, (y0 + y1) / 2, y1].map((v) => `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${Y(v)}" y2="${Y(v)}"/><text x="2" y="${Y(v) + 3}">${fmt(v, 1)}</text>`).join('')}
    ${goal && goal >= y0 && goal <= y1 ? `<line class="goal" x1="${padL}" x2="${W - padR}" y1="${Y(goal)}" y2="${Y(goal)}"/>` : ''}
    <polygon class="area" points="${area}"/>
    ${trend.map((p, i) => `<circle class="dot" cx="${X(xs[i])}" cy="${Y(p.kg)}" r="3.5"/>`).join('')}
    <polyline class="trend" points="${line}"/>
    <text x="${padL}" y="${H - 5}">${C.thaiDate(trend[0].day, { short: true })}</text>
    <text x="${W - padR}" y="${H - 5}" text-anchor="end">${C.thaiDate(trend[trend.length - 1].day, { short: true })}</text>
  </svg>`;
}

async function renderWeight() {
  const rows = await q(sb.from('weights').select('*').order('measured_at', { ascending: false }).limit(400));
  const trend = C.weightTrend(rows).slice(-90);
  const rate = C.weeklyRate(trend);
  const last = trend[trend.length - 1];
  const fastLoss = rate != null && last && -rate > last.trend * 0.01;
  const goal = S.profile.goal_weight_kg ? Number(S.profile.goal_weight_kg) : null;
  page({
    tab: 'weight', title: 'น้ำหนัก',
    right: `<button class="icon-btn" id="add" aria-label="บันทึกน้ำหนัก">${icon('plus')}</button>`,
    body: `
    <section class="card hero">
      <div class="spread" style="align-items:flex-end">
        <div><div class="muted small">แนวโน้ม 7 วัน</div>
          <div style="font-size:2.8rem;font-weight:600;line-height:1.05" class="num">${last ? fmt(last.trend, 1) : '–'}<span class="muted" style="font-size:1rem;font-weight:400"> กก.</span></div></div>
        <div style="text-align:right"><div class="muted small">ต่อสัปดาห์</div>
          <div style="font-size:1.3rem;font-weight:600;color:${rate != null && rate < 0 ? 'var(--ok)' : 'var(--ink)'}" class="num">${rate == null ? '–' : `${rate > 0 ? '+' : ''}${fmt(rate, 2)}`}</div></div>
      </div>
      ${goal && last ? `<div class="small muted" style="margin-top:4px">${last.trend > goal ? `อีก ${fmt(last.trend - goal, 1)} กก. ถึงเป้า ${fmt(goal, 1)} กก.` : `ถึงเป้า ${fmt(goal, 1)} กก. แล้ว 🎉`}</div>` : ''}
      ${rate == null ? '<div class="small muted" style="margin-top:4px">อัตราเปลี่ยนต้องมีข้อมูลอย่างน้อย 7 วัน</div>' : ''}
      ${fastLoss ? '<div class="warn">ลดเร็วกว่า 1% ของน้ำหนักตัวต่อสัปดาห์ ลองเพิ่มแคลอรีเล็กน้อย ถ้าเป็นต่อเนื่องควรปรึกษาแพทย์</div>' : ''}
      <div style="margin-top:12px">${weightChart(trend, goal)}</div>
      <div class="xs muted center">จุด = ค่าที่ชั่ง · เส้น = ค่าเฉลี่ย 7 วัน${goal ? ' · เส้นประ = เป้า' : ''}</div>
    </section>
    <button class="btn gold block" id="add2">${icon('plus')} บันทึกน้ำหนัก</button>
    <div class="section-h">ประวัติ</div>
    <div class="group">${rows.slice(0, 30).map((r) => `
      <button class="cell" data-w="${r.id}"><span class="lbl">${C.thaiDate(C.ymd(new Date(r.measured_at)), { weekday: false })}
        <span class="sub">${C.hhmm(new Date(r.measured_at))} น.${r.source !== 'manual' ? ` · ${esc(r.source)}` : ''}</span></span>
        <span class="val" style="color:var(--ink);font-weight:500">${fmt(r.kg, 1)} กก.</span></button>`).join('') || '<div class="empty">ยังไม่มีข้อมูล</div>'}</div>`,
  });
  const openAdd = () => {
    const sheet = openSheet({
      title: 'บันทึกน้ำหนัก', done: 'บันทึก', body: `
        <div class="center" style="margin:10px 0">
          <input id="kg" type="number" inputmode="decimal" step="0.1" min="20" max="400" placeholder="${esc(S.latestKg ?? '00.0')}"
            style="font-size:3rem;font-weight:600;text-align:center;background:none;max-width:220px;padding:4px"><div class="muted">กิโลกรัม</div></div>
        <label class="f">วันที่และเวลา</label>
        ${datePicker('wd', C.ymd(), { minYear: Number(C.ymd().slice(0, 4)) - 1 })}
        <div style="margin-top:8px;max-width:180px">${timePicker('wd', C.hhmm())}</div>
        <p class="small muted">แนะนำให้ชั่งตอนเช้าหลังเข้าห้องน้ำ ก่อนกินอะไร</p>
        <button class="btn gold block" style="margin-top:10px" id="save">บันทึก</button>`,
    });
    const root = sheet.el;
    bindDatePicker(root, 'wd');
    setTimeout(() => $('#kg', root).focus(), 300);
    const save = async () => {
      const kg = Number($('#kg', root).value), day = readDate(root, 'wd');
      if (!(kg >= 20 && kg <= 400)) return toast('ใส่น้ำหนักให้ถูกต้อง');
      if (!day) return toast('เลือกวันที่ให้ครบ');
      const at = C.atBangkok(day, readTime(root, 'wd'));
      if (at.getTime() > Date.now() + 5 * 60000) return toast('เลือกเวลาในอนาคตไม่ได้');
      try {
        await q(sb.from('weights').insert({ kg, measured_at: at.toISOString() }));
        const got = await awardOnce(3, `ชั่งน้ำหนักตัว:${day}`);
        sheet.close();
        await loadProfile();
        await maybeRetarget(S.latestKg);
        await loadProfile();
        toast(`บันทึก ${fmt(kg, 1)} กก.${got ? ' +3 🪙' : ''}`);
        renderWeight();
      } catch (err) { fail(err); }
    };
    $('#save', root).onclick = save; $('[data-ok]', root).onclick = save;
  };
  $('#add').onclick = openAdd; $('#add2').onclick = openAdd;
  $$('[data-w]').forEach((b) => (b.onclick = async () => {
    const r = rows.find((x) => String(x.id) === b.dataset.w);
    if (!confirm(`ลบ ${fmt(r.kg, 1)} กก. ของ ${C.thaiDateTime(r.measured_at)}?`)) return;
    try { await q(sb.from('weights').delete().eq('id', r.id)); await loadProfile(); renderWeight(); } catch (e) { fail(e); }
  }));
}

// ---------- สรุปสัปดาห์ ----------
function weekBars(days, target) {
  const W = 340, H = 170, padB = 24, padT = 14, bw = 30;
  const max = Math.max(target * 1.25, ...days.map((d) => d.kcal));
  const Y = (v) => padT + (H - padT - padB) * (1 - v / max);
  const gap = (W - bw * 7) / 7;
  return `<svg class="chart bars" viewBox="0 0 ${W} ${H}" role="img" aria-label="แคลอรีรายวันเทียบเป้า">
    <defs><linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--gold-2)"/><stop offset="1" stop-color="var(--gold)"/></linearGradient>
      <linearGradient id="bg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E58B7B"/><stop offset="1" stop-color="#B23A2C"/></linearGradient></defs>
    ${days.map((d, i) => {
      const x = gap / 2 + i * (bw + gap), h = d.kcal ? Math.max(4, H - padB - Y(d.kcal)) : 0;
      return `<rect class="bar-bg" x="${x}" y="${padT}" width="${bw}" height="${H - padB - padT}" rx="9"/>
        ${h ? `<rect x="${x}" y="${H - padB - h}" width="${bw}" height="${h}" rx="9" fill="url(#${d.kcal > target * 1.1 ? 'bg2' : 'bg1'})"><animate attributeName="height" from="0" to="${h}" dur=".6s" fill="freeze"/><animate attributeName="y" from="${H - padB}" to="${H - padB - h}" dur=".6s" fill="freeze"/></rect>` : ''}
        <text x="${x + bw / 2}" y="${H - 7}" text-anchor="middle" class="${d.today ? 'today' : ''}">${C.TH_DAYS_SHORT[C.weekday(d.day)]}.</text>`;
    }).join('')}
    <line class="goal" x1="0" x2="${W}" y1="${Y(target)}" y2="${Y(target)}"/>
    <text x="${W - 2}" y="${Y(target) - 5}" text-anchor="end" class="goal-t">เป้า ${fmt(target)}</text>
  </svg>`;
}

async function renderInsights(params) {
  const off = Math.max(0, Number(params.get('w')) || 0);
  const endDay = C.addDays(C.ymd(), -7 * off), startDay = C.addDays(endDay, -6);
  const a = C.dayRange(startDay).start, b = C.dayRange(endDay).end;
  const [logs, weights, water] = await Promise.all([
    q(sb.from('food_logs').select('eaten_at, meal, label, kcal, protein_g, carb_g, fat_g').gte('eaten_at', a.toISOString()).lt('eaten_at', b.toISOString())),
    q(sb.from('weights').select('kg, measured_at').gte('measured_at', C.dayRange(C.addDays(startDay, -7)).start.toISOString()).lt('measured_at', b.toISOString())),
    q(sb.from('water_logs').select('ml, logged_at').gte('logged_at', a.toISOString()).lt('logged_at', b.toISOString())),
  ]);
  const target = Number(S.target.kcal_target);
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = C.addDays(startDay, i);
    const L = logs.filter((l) => C.ymd(new Date(l.eaten_at)) === day);
    return { day, today: isToday(day), n: L.length, kcal: L.reduce((s, l) => s + Number(l.kcal), 0),
      p: L.reduce((s, l) => s + Number(l.protein_g ?? 0), 0) };
  });
  const logged = days.filter((d) => d.n);
  const avg = logged.length ? logged.reduce((s, d) => s + d.kcal, 0) / logged.length : 0;
  const avgP = logged.length ? logged.reduce((s, d) => s + d.p, 0) / logged.length : 0;
  const onTarget = logged.filter((d) => d.kcal <= target * 1.1).length;
  const deficit = logged.reduce((s, d) => s + (Number(S.target.tdee) - d.kcal), 0);
  const total = logs.reduce((s, l) => s + Number(l.kcal), 0) || 1;
  const byMeal = Object.keys(MEALS).map((m) => [m, logs.filter((l) => l.meal === m).reduce((s, l) => s + Number(l.kcal), 0)]).filter(([, v]) => v);
  const MEAL_COL = { breakfast: 'var(--c)', lunch: 'var(--gold)', dinner: 'var(--p)', snack: 'var(--f)', drink: '#4F8FD6' };
  const foods = Object.values(logs.reduce((acc, l) => {
    const k = l.label ?? '–'; acc[k] ??= { label: k, kcal: 0, n: 0 }; acc[k].kcal += Number(l.kcal); acc[k].n++; return acc;
  }, {})).sort((x, y) => y.kcal - x.kcal).slice(0, 5);
  const tr = C.weightTrend(weights).filter((p) => p.day >= startDay);
  const wChange = tr.length >= 2 ? tr[tr.length - 1].trend - tr[0].trend : null;
  const waterAvg = water.reduce((s, w) => s + w.ml, 0) / 7;
  const range = `${C.thaiDate(startDay, { short: true, year: false })} – ${C.thaiDate(endDay, { short: true })}`;

  page({
    tab: 'home', title: 'สรุปสัปดาห์', small: 'สรุปสัปดาห์',
    left: `<a class="icon-btn" href="#home" aria-label="กลับ">${icon('chevL')}</a>`,
    right: `<button class="icon-btn" id="share" aria-label="แชร์สรุป">${icon('share')}</button>`,
    body: `
    <div class="daynav">
      <a class="icon-btn" href="#insights?w=${off + 1}" aria-label="สัปดาห์ก่อน">${icon('chevL')}</a>
      <div class="center"><div class="d">${range}</div></div>
      ${off ? `<a class="icon-btn" href="#insights?w=${off - 1}" aria-label="สัปดาห์ถัดไป">${icon('chevR')}</a>` : '<span class="icon-btn" style="opacity:.3">' + icon('chevR') + '</span>'}
    </div>
    <section class="card hero luxe">
      <div class="hero-chips"><span class="chip-lux">${icon('trophy')} ตรงเป้า <b>${onTarget}</b>/${logged.length || 0} วัน</span>
        <span class="chip-lux">${icon('calendar')} บันทึก <b>${logged.length}</b>/7 วัน</span></div>
      <div class="spread" style="align-items:flex-end;margin:6px 2px 10px">
        <div><div class="k-lux">เฉลี่ยต่อวัน</div><div class="big-lux"><span data-count="${Math.round(avg)}">${fmt(avg)}</span><small> kcal</small></div></div>
        <div style="text-align:right"><div class="k-lux">ขาดดุลรวม ≈</div><div class="mid-lux">${deficit > 0 ? fmt(deficit / C.KCAL_PER_KG, 2) : '0'} <small>กก.</small></div></div>
      </div>
      ${weekBars(days, target)}
    </section>

    <div class="tiles">
      <div class="tile-s"><span class="w-ic" style="background:var(--p)">${icon('target')}</span><b>${fmt(avgP)} g</b><span>โปรตีนเฉลี่ย / เป้า ${fmt(S.target.protein_g)}</span></div>
      <div class="tile-s"><span class="w-ic" style="background:#4F8FD6">${icon('drop')}</span><b>${fmt(waterAvg)} ml</b><span>น้ำเฉลี่ย / วัน</span></div>
      <div class="tile-s"><span class="w-ic" style="background:var(--ok)">${icon('scale')}</span><b>${wChange == null ? '–' : `${wChange > 0 ? '+' : ''}${fmt(wChange, 1)} กก.`}</b><span>น้ำหนัก (แนวโน้ม)</span></div>
      <div class="tile-s"><span class="w-ic" style="background:var(--gold)">${icon('flame')}</span><b>${fmt(Math.max(...days.map((d) => d.kcal)))}</b><span>วันที่กินมากสุด</span></div>
    </div>

    ${byMeal.length ? `<div class="section-h">สัดส่วนตามมื้อ</div>
    <div class="card" style="padding:16px">
      <div class="mstack">${byMeal.map(([m, v]) => `<i style="width:${v / total * 100}%;background:${MEAL_COL[m]}"></i>`).join('')}</div>
      <div class="legend">${byMeal.map(([m, v]) => `<span><i style="background:${MEAL_COL[m]}"></i>${MEALS_SHORT[m]} ${fmt(v / total * 100)}%</span>`).join('')}</div>
    </div>` : ''}

    <div class="section-h">เมนูที่ให้พลังงานมากที่สุด</div>
    <div class="group">${foods.map((f, i) => `
      <div class="cell"><span class="rank">${i + 1}</span><span class="lbl">${esc(f.label)}<span class="sub">${f.n} ครั้ง</span></span><span class="val">${fmt(f.kcal)} kcal</span></div>`).join('')
      || '<div class="empty">สัปดาห์นี้ยังไม่มีบันทึก</div>'}</div>
    <p class="note">"ตรงเป้า" = ไม่เกินเป้า 10% · ขาดดุลคิดจาก TDEE ${fmt(S.target.tdee)} kcal เป็นค่าประมาณ</p>`,
  });
  countUp();
  $('#share').onclick = async () => {
    const text = `ฟรานเชสก้า · ${range}\nเฉลี่ย ${fmt(avg)} kcal/วัน (เป้า ${fmt(target)})\nตรงเป้า ${onTarget}/${logged.length} วัน · โปรตีนเฉลี่ย ${fmt(avgP)} g`
      + (wChange != null ? `\nน้ำหนัก ${wChange > 0 ? '+' : ''}${fmt(wChange, 1)} กก.` : '');
    try {
      if (navigator.share) await navigator.share({ title: 'สรุปสัปดาห์', text });
      else { await navigator.clipboard.writeText(text); toast('คัดลอกสรุปแล้ว'); }
    } catch (e) { if (e.name !== 'AbortError') fail(e); }
  };
}

// ---------- ตั้งค่า ----------
function toCSV(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const cell = (v) => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');
}

async function renderSettings() {
  const st = S.settings ?? {};
  const T = S.target;
  const usage = await q(sb.from('ai_usage').select('calls').eq('day', C.ymd()));
  const rate = Math.max(0, (Number(T.tdee) - Number(T.kcal_target)) * 7 / C.KCAL_PER_KG);
  const EXPORTS = [['food_logs', 'บันทึกอาหาร'], ['weights', 'น้ำหนัก'], ['foods', 'เมนูของฉัน'], ['targets_history', 'ประวัติเป้า'], ['coins_ledger', 'เหรียญ']];
  page({
    tab: 'settings', title: 'ตั้งค่า',
    body: `
    <div class="group" style="margin-top:8px">
      <a class="cell" href="#profile" style="min-height:76px">
        <span style="width:54px;height:54px;border-radius:50%;background:var(--bg-2);display:grid;place-items:center;overflow:hidden">${francesca('normal', { size: 54 })}</span>
        <span class="lbl"><b style="font-size:1.1rem">${esc(S.profile.display_name)}</b>
          <span class="sub">เป้า ${fmt(T.kcal_target)} kcal · ลด ~${fmt(rate, 2)} กก./สัปดาห์</span></span>${icon('chevR', 'chev')}</a>
    </div>

    <div class="section-h">เป้าปัจจุบัน</div>
    <div class="group">
      <div class="cell ico"><span class="tile" style="background:var(--gold)">${icon('flame')}</span><span class="lbl">พลังงานต่อวัน</span><span class="val">${fmt(T.kcal_target)} kcal</span></div>
      <div class="cell ico"><span class="tile" style="background:#8B6B4A">${icon('bolt')}</span><span class="lbl">TDEE</span><span class="val">${fmt(T.tdee)} kcal</span></div>
      <div class="cell ico"><span class="tile" style="background:var(--p)">${icon('target')}</span><span class="lbl">โปรตีน / คาร์บ / ไขมัน</span><span class="val">${fmt(T.protein_g)}/${fmt(T.carb_g)}/${fmt(T.fat_g)} g</span></div>
      <div class="cell ico"><span class="tile" style="background:#7D8A99">${icon('calendar')}</span><span class="lbl">วิธีคำนวณ<span class="sub">ตั้งแต่ ${C.thaiDate(T.effective_from)}${T.weight_kg ? ` · ที่น้ำหนัก ${fmt(T.weight_kg, 1)} กก.` : ''}</span></span>
        <span class="val">${T.method === 'adaptive' ? 'จากน้ำหนักจริง' : 'จากสูตร'}</span></div>
    </div>
    <div class="foot">เป้าจะคำนวณใหม่อัตโนมัติเมื่อน้ำหนักเปลี่ยนตั้งแต่ 1 กก.</div>

    <div class="group" style="margin-top:14px">
      <a class="cell ico" href="#insights"><span class="tile" style="background:var(--f)">${icon('chart')}</span><span class="lbl">สรุปสัปดาห์<span class="sub">กราฟ 7 วัน · ตรงเป้ากี่วัน · เมนูที่ให้พลังงานมากสุด</span></span>${icon('chevR', 'chev')}</a>
      <div class="cell ico"><span class="tile" style="background:#4F8FD6">${icon('drop')}</span><span class="lbl">เป้าน้ำดื่ม<span class="sub">30 ml ต่อน้ำหนักตัว 1 กก.</span></span><span class="val">${fmt(waterGoal())} ml</span></div>
    </div>

    <div class="section-h">ผู้ช่วย AI</div>
    <div class="group">
      <div class="cell ico"><span class="tile" style="background:linear-gradient(135deg,var(--gold-2),var(--gold))">${icon('sparkle')}</span><span class="lbl">เพดานต่อวัน<span class="sub">วันนี้ใช้ไป ${fmt(usage[0]?.calls ?? 0)} ครั้ง</span></span>
        <input id="cap" type="number" inputmode="numeric" min="0" max="500" value="${esc(st.ai_daily_cap ?? 30)}" style="max-width:70px"></div>
      <div class="cell ico"><span class="tile" style="background:var(--ok)">${icon('flame')}</span><span class="lbl">นับ Active Energy เป็นโบนัส</span>
        <select id="ratio" style="max-width:96px">${[0, 0.25, 0.5, 0.75, 1].map((r) => `<option value="${r}" ${Number(st.active_kcal_credit_ratio ?? 0.5) === r ? 'selected' : ''}>${r * 100}%</option>`).join('')}</select></div>
    </div>

    <div class="section-h">ข้อมูลของฉัน · ส่งออก CSV</div>
    <div class="group">${EXPORTS.map(([t, th]) => `
      <button class="cell ico" data-exp="${t}"><span class="tile" style="background:#5E86C4">${icon('download')}</span><span class="lbl">${th}</span>${icon('chevR', 'chev')}</button>`).join('')}</div>

    ${isAnon()
      ? `<div class="section-h">บัญชี</div>
    <div class="group"><div class="cell ico"><span class="tile" style="background:#7D8A99">${icon('person')}</span>
      <span class="lbl">ใช้งานแบบไม่ล็อกอิน<span class="sub">ข้อมูลผูกกับแอปบนเครื่องนี้ ถ้าลบแอปหรือล้างข้อมูลเบราว์เซอร์ ข้อมูลจะเข้าไม่ได้อีก ส่งออก CSV เก็บไว้เป็นระยะ</span></span></div></div>`
      : '<div class="group" style="margin-top:26px"><button class="cell danger" id="logout">ออกจากระบบ</button></div>'}
    <p class="note">ฟรานเชสก้า v0.3 · ช่วยประมาณการ ไม่ใช่คำแนะนำทางการแพทย์<br>ข้อมูลอาหารอ้างอิง Thai FCD สถาบันโภชนาการ ม.มหิดล</p>`,
  });
  const saveSettings = async (patch) => {
    try { await q(sb.from('settings').upsert({ user_id: S.session.user.id, ...patch })); S.settings = { ...S.settings, ...patch }; toast('บันทึกแล้ว'); }
    catch (err) { fail(err); }
  };
  $('#cap').onchange = (e) => saveSettings({ ai_daily_cap: Math.max(0, Math.min(500, Number(e.target.value) || 0)) });
  $('#ratio').onchange = (e) => saveSettings({ active_kcal_credit_ratio: Number(e.target.value) });
  $$('[data-exp]').forEach((b) => (b.onclick = async () => {
    try {
      let query = sb.from(b.dataset.exp).select('*');
      if (b.dataset.exp === 'foods') query = query.not('user_id', 'is', null);
      const rows = await q(query.limit(10000));
      if (!rows.length) return toast('ยังไม่มีข้อมูล');
      const blob = new Blob(['﻿' + toCSV(rows)], { type: 'text/csv;charset=utf-8' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${b.dataset.exp}-${C.ymd()}.csv` });
      a.click(); URL.revokeObjectURL(a.href);
    } catch (err) { fail(err); }
  }));
  $('#logout')?.addEventListener('click', () => {
    if (!confirm('ออกจากระบบ?')) return;
    localStorage.setItem(MANUAL_LOGIN, '1'); // ออกเองแล้ว ไม่สร้างบัญชีนิรนามให้อัตโนมัติ
    sb.auth.signOut();
  });
}

// สำหรับทดสอบหน้าจอในเครื่องเท่านั้น
if (location.hostname === 'localhost') window.__fr = { S, route, showAiResult, showLabelResult, aiFallback, waterWidget, fastWidget, weekBars,renderProfile, renderHome, openLogSheet, openEditLog, page };

boot();
