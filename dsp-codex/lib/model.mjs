// แบบจำลอง DSP ชุดเดียวกับหน้าเว็บ RTA (../index.html)
// ถ้าแก้สูตรในหน้าเว็บ ต้องแก้ที่นี่ด้วย — test/parity.test.mjs จะฟ้องเมื่อสองฝั่งไม่ตรงกัน

export const CHANNELS = ['sub', 'mid', 'twe'];
export const CH_NAME = { sub: 'ซับ 10″', mid: 'กลาง 4″', twe: 'แหลม 2″' };
export const FILTERS = ['OFF', 'LR12', 'LR24', 'LR48', 'BW6', 'BW12', 'BW18', 'BW24', 'BW30', 'BW36', 'BW48', 'Bessel12', 'Bessel24'];
export const HOLDS = ['SLOW', 'NORMAL', 'FAST'];

export function centers(perOct) {
  const ratio = Math.pow(2, 1 / perOct); let f = 1000; const low = [];
  while (f >= 18) { low.push(f); f /= ratio; } low.reverse();
  f = 1000 * ratio; const high = []; while (f <= 20500) { high.push(f); f *= ratio; }
  return low.concat(high).map(x => Math.round(x));
}

export const TARGETS = {
  flat: () => 0,
  music: f => { if (f <= 100) return 4; if (f >= 10000) return -4; const l = Math.log10(f); return f < 1000 ? 4 * (1 - (l - 2)) : -4 * (l - 3); },
  vocal: f => { if (f < 80) return -8; if (f < 160) return -3; if (f >= 2000 && f <= 4500) return 3; if (f > 8000) return -3; return 0; },
  dstack: f => { if (f < 38) return -12; if (f <= 90) return 5; if (f <= 160) return 2; if (f < 340) return 0; if (f >= 2000 && f <= 4500) return 2; if (f > 12000) return -2; return 0; },
  bass: f => { if (f < 38) return -12; if (f <= 70) return 7; if (f <= 120) return 5; if (f <= 180) return 3; if (f < 340) return 0; if (f >= 2000 && f <= 4000) return 1; if (f > 10000) return -2; return 0; },
};
export const TARGET_NAME = { dstack: 'ดีสแต็ก', bass: 'เน้นเบส', music: 'ฟังเพลิน', vocal: 'ประกาศ/พูด', flat: 'Flat' };

const C = (re, im) => ({ re, im });
const cmul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const cdiv = (a, b) => { const d = b.re * b.re + b.im * b.im || 1e-30; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const cadd = (a, b) => C(a.re + b.re, a.im + b.im);
const cabs = a => Math.hypot(a.re, a.im);

function sec2(s, Q, hp) { const den = cadd(cadd(cmul(s, s), C(s.re / Q, s.im / Q)), C(1, 0)); return cdiv(hp ? cmul(s, s) : C(1, 0), den); }
function sec1(s, hp) { return cdiv(hp ? s : C(1, 0), cadd(s, C(1, 0))); }
const FTQ = {
  LR12: [['2', .5]], LR24: [['2', .7071], ['2', .7071]], LR48: [['2', .5412], ['2', 1.3066], ['2', .5412], ['2', 1.3066]],
  BW6: [['1']], BW12: [['2', .7071]], BW18: [['1'], ['2', 1]], BW24: [['2', .5412], ['2', 1.3066]], BW30: [['1'], ['2', .618], ['2', 1.618]],
  BW36: [['2', .5176], ['2', .7071], ['2', 1.9319]], BW48: [['2', .5098], ['2', .6013], ['2', .9], ['2', 2.5629]], Bessel12: [['2', .5774]], Bessel24: [['2', .5219], ['2', .8055]],
};
function filt(f, fc, type, hp) {
  if (!fc || !type || type === 'OFF') return C(1, 0);
  const s = C(0, f / fc); let h = C(1, 0);
  for (const sec of (FTQ[type] || [])) h = cmul(h, sec[0] === '1' ? sec1(s, hp) : sec2(s, sec[1], hp));
  return h;
}
function peq(f, b) {
  if (!b || !b.f || !b.g) return C(1, 0);
  const A = Math.pow(10, b.g / 40), Q = b.q || 1, s = C(0, f / b.f), ss = cmul(s, s), k = Math.sqrt(A) / Q;
  if (b.t === 'HS') return cmul(C(A, 0), cdiv(cadd(cadd(cmul(C(A, 0), ss), C(s.re * k, s.im * k)), C(1, 0)), cadd(cadd(ss, C(s.re * k, s.im * k)), C(A, 0))));
  if (b.t === 'LS') return cmul(C(A, 0), cdiv(cadd(cadd(ss, C(s.re * k, s.im * k)), C(A, 0)), cadd(cadd(cmul(C(A, 0), ss), C(s.re * k, s.im * k)), C(1, 0))));
  return cdiv(cadd(cadd(ss, C(s.re * A / Q, s.im * A / Q)), C(1, 0)), cadd(cadd(ss, C(s.re / (A * Q), s.im / (A * Q))), C(1, 0)));
}
function chResp(f, c) {
  if (c.mute) return C(0, 0);
  let h = cmul(filt(f, +c.hpf, c.hpfT, true), filt(f, +c.lpf, c.lpfT, false));
  for (const b of (c.peq || [])) h = cmul(h, peq(f, b));
  const g = Math.pow(10, (+c.gain || 0) / 20) * (+c.phase === 180 ? -1 : 1), ph = -2 * Math.PI * f * ((+c.delay || 0) / 1000);
  return cmul(C(h.re * g, h.im * g), C(Math.cos(ph), Math.sin(ph)));
}
export function sysResp(ch, fs) {
  const out = { sub: [], mid: [], twe: [], tot: [] }, db = x => 20 * Math.log10(Math.max(cabs(x), 1e-6));
  for (const f of fs) {
    const a = chResp(f, ch.sub), b = chResp(f, ch.mid), c = chResp(f, ch.twe);
    out.sub.push(db(a)); out.mid.push(db(b)); out.twe.push(db(c)); out.tot.push(db(cadd(cadd(a, b), c)));
  }
  return out;
}
export function normRef(arr, fs) { let s = 0, c = 0; for (let i = 0; i < fs.length; i++) if (fs[i] >= 200 && fs[i] <= 2000) { s += arr[i]; c++; } return c ? s / c : 0; }

/** ทำนายกราฟเมื่อเปลี่ยนจากค่าที่ใช้ตอนวัด (baseCh) ไปเป็น newCh */
export function predict(f, d, baseCh, newCh) {
  const now = sysResp(newCh, f).tot, was = sysResp(baseCh, f).tot;
  const p = f.map((_, i) => d[i] > -100 ? d[i] + now[i] - was[i] : d[i]);
  const r = normRef(p.map(v => v > -100 ? v : 0), f);
  return p.map(v => v > -100 ? v - r : v);
}
/** ค่าคลาดจากเป้า (RMS dB) ช่วง 40 Hz–16 kHz เหมือนตัวเลข “คลาด ±” ในหน้าเว็บ */
export function rmsDev(f, d, target) {
  let s = 0, c = 0;
  f.forEach((x, i) => { if (x < 40 || x > 16000 || !Number.isFinite(d[i]) || d[i] <= -100) return; const e = d[i] - TARGETS[target](x); s += e * e; c++; });
  return c ? Math.sqrt(s / c) : null;
}
/** ผลรวมไฟฟ้าที่จุดตัด เทียบผลรวมกำลัง (dB) — ต่ำกว่า −3 แปลว่าเฟสหักล้างกัน */
export function crossoverSum(ch, a, b, f) {
  const ha = chResp(f, ch[a]), hb = chResp(f, ch[b]), pw = Math.hypot(cabs(ha), cabs(hb));
  return pw < 1e-4 ? null : 20 * Math.log10(Math.max(cabs(cadd(ha, hb)), 1e-6) / pw);
}
/** ยอดบูสต์สูงสุดของ PEQ ทุกแบนด์รวมกัน */
export function peqPeak(list) {
  let m = 0;
  for (let f = 20; f <= 20000; f *= 1.03) { let h = C(1, 0); for (const b of list) h = cmul(h, peq(f, b)); m = Math.max(m, 20 * Math.log10(cabs(h))); }
  return m;
}
