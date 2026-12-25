// ตรวจรูปแบบค่า + รั้วกันดอกพัง ค่าที่ไม่ผ่านจะไม่ถูกเขียนขึ้น Firebase
import { CHANNELS, CH_NAME, FILTERS, HOLDS, crossoverSum, peqPeak } from './model.mjs';

const clone = o => JSON.parse(JSON.stringify(o));
const slope = t => +(String(t).match(/\d+$/) || [0])[0];
const peqKey = a => JSON.stringify((a || []).map(b => [+b.f, +b.q, +b.g, b.t || 'PK']));

export function eqIsShared(p) {
  if (typeof p.eqGlobal === 'boolean') return p.eqGlobal;
  const k = peqKey(p.ch.sub.peq);
  return p.ch.sub.peq.length > 0 && k === peqKey(p.ch.mid.peq) && k === peqKey(p.ch.twe.peq);
}

const NUM = { hpf: [0, 20000], lpf: [0, 20000], gain: [-40, 12], delay: [0, 50], lim: [-40, 12] };

/** ตรวจว่าค่าครบและถูกชนิด (เกณฑ์เดียวกับ validateProfileImport ในหน้าเว็บ + ช่วงตัวเลข) */
export function validateChannels(ch) {
  for (const k of CHANNELS) {
    const c = ch?.[k], w = CH_NAME[k];
    if (!c || typeof c !== 'object') throw new Error(`${w}: ไม่พบข้อมูลช่อง`);
    for (const [n, [lo, hi]] of Object.entries(NUM))
      if (typeof c[n] !== 'number' || !Number.isFinite(c[n]) || c[n] < lo || c[n] > hi) throw new Error(`${w}: ${n} ต้องเป็นตัวเลข ${lo} ถึง ${hi}`);
    for (const n of ['hpfT', 'lpfT']) if (!FILTERS.includes(c[n])) throw new Error(`${w}: ${n} ต้องเป็น ${FILTERS.join(', ')}`);
    for (const n of ['hold', 'rel']) if (!HOLDS.includes(c[n])) throw new Error(`${w}: ${n} ต้องเป็น ${HOLDS.join(', ')}`);
    if (![0, 180].includes(c.phase)) throw new Error(`${w}: phase ต้องเป็น 0 หรือ 180`);
    if (!Array.isArray(c.peq) || c.peq.length > 8) throw new Error(`${w}: PEQ ได้ไม่เกิน 8 แบนด์`);
    c.peq.forEach((b, i) => {
      const bw = `${w} PEQ ${i + 1}`;
      for (const n of ['f', 'q', 'g']) if (typeof b?.[n] !== 'number' || !Number.isFinite(b[n])) throw new Error(`${bw}: ${n} ต้องเป็นตัวเลข`);
      if (b.f < 20 || b.f > 20000) throw new Error(`${bw}: ความถี่ต้องอยู่ใน 20–20000 Hz`);
      if (b.q < 0.1 || b.q > 20) throw new Error(`${bw}: Q ต้องอยู่ใน 0.1–20`);
      if (b.t != null && !['PK', 'LS', 'HS'].includes(b.t)) throw new Error(`${bw}: ชนิดต้องเป็น PK, LS หรือ HS`);
    });
  }
}

const FIELDS = ['hpf', 'hpfT', 'lpf', 'lpfT', 'gain', 'phase', 'delay', 'lim', 'hold', 'rel', 'peq'];

/** รวมค่าที่ขอเปลี่ยนเข้ากับชุดตั้งต้น คืน {ch, eqGlobal} โดยไม่แตะของเดิม */
export function applyChanges(base, changes) {
  const ch = clone(base.ch), shared = eqIsShared(base);
  for (const k of Object.keys(changes)) if (![...CHANNELS, 'peqAll'].includes(k)) throw new Error(`ไม่รู้จัก "${k}" ใน changes`);
  for (const k of CHANNELS) {
    ch[k].mute = false; // mute ใช้ตอนจำลองเท่านั้น ไม่ใช่ค่าจูน
    const x = changes[k]; if (!x) continue;
    for (const n of Object.keys(x)) if (!FIELDS.includes(n)) throw new Error(`${CH_NAME[k]}: ไม่รู้จักค่า "${n}"`);
    if (x.peq && (shared || changes.peqAll)) throw new Error('ชุดนี้ใช้ EQ รวมทุกช่อง (แบบ D-STACK) — ส่ง PEQ ผ่าน peqAll แทนการใส่แยกช่อง');
    Object.assign(ch[k], clone(x));
  }
  if (changes.peqAll) for (const k of CHANNELS) ch[k].peq = clone(changes.peqAll);
  validateChannels(ch);
  return { ch, eqGlobal: changes.peqAll ? true : shared };
}

/**
 * รั้วความปลอดภัย: block = ห้ามส่ง, warn = ส่งได้แต่ต้องบอกผู้ใช้
 * หลักคือ “ห้ามเสี่ยงกว่าค่าที่ใช้อยู่” — ค่าเดิมที่ผู้ใช้ตั้งเองไว้จะไม่ถูกบล็อกย้อนหลัง
 */
export function safety(ch, baseCh, { style = 'dstack', sweep = null } = {}) {
  const block = [], warn = [], { sub: S, mid: M, twe: T } = ch, B = baseCh;

  // ซับ: subsonic
  if (!S.hpf || S.hpfT === 'OFF') block.push('ซับไม่มี Subsonic HPF — ดอกหลุดใต้จูนตู้');
  else {
    const floor = Math.min(B.sub.hpf || Infinity, sweep?.subsonic || Infinity);
    if (S.hpf < 25 || S.hpf < floor) block.push(`Subsonic ${S.hpf} Hz ต่ำกว่าค่าที่ใช้อยู่/ผล Sweep (${Number.isFinite(floor) ? floor : 25} Hz) — ต้อง Sweep ใหม่ก่อนลด`);
    if (slope(S.hpfT) < 24) (slope(S.hpfT) < slope(B.sub.hpfT) ? block : warn).push(`Subsonic ${S.hpfT} ลาดไม่พอ — ใช้ BW24 หรือ LR24`);
    if (!sweep) warn.push('ยังไม่มีผล Sweep หาจูนตู้ — Subsonic เป็นค่าประมาณ');
  }
  // แหลม: ดอกเปราะสุด
  if (!T.hpf || T.hpfT === 'OFF') block.push('แหลม 2″ ไม่มี HPF — ดอกขาดได้ทันที');
  else {
    if (T.hpf < 2500 || (T.hpf < 3000 && T.hpf < B.twe.hpf)) block.push(`แหลม 2″ HPF ${T.hpf} Hz ต่ำเกิน — ต้องไม่ต่ำกว่า 3000 Hz`);
    if (slope(T.hpfT) < 24) (slope(T.hpfT) < slope(B.twe.hpfT) ? block : warn).push(`แหลม HPF ${T.hpfT} ลาดไม่พอ — ใช้ LR24 ขึ้นไป`);
  }
  // กลาง
  if (!M.hpf || M.hpfT === 'OFF' || M.hpf < 80) {
    const worse = B.mid.hpf && B.mid.hpfT !== 'OFF' && (!M.hpf || M.hpfT === 'OFF' || M.hpf < B.mid.hpf);
    (worse ? block : warn).push('กลาง 4″ ต้องมี HPF ไม่ต่ำกว่า 80 Hz');
  }
  if (M.lim > -3) warn.push('กลาง 4″ (50W) ต่อแอมป์ 80W — ควรตั้ง Limiter ≤ −3 dB');

  const lowEdge = Math.max(45, Math.round(S.hpf * 1.3));
  for (const k of CHANNELS) {
    const c = ch[k], b = B[k], n = CH_NAME[k], had = new Set(b.peq.map(x => `${x.f}|${x.g}`));
    if (c.hpf && c.lpf && c.hpfT !== 'OFF' && c.lpfT !== 'OFF' && c.hpf >= c.lpf) block.push(`${n}: HPF ${c.hpf} สูงกว่า LPF ${c.lpf} — ช่องนี้จะไม่มีเสียง`);
    if (c.lim > b.lim) block.push(`${n}: ห้ามยก Limiter ขึ้น (${b.lim} → ${c.lim} dB) — ผู้ใช้ต้องแก้เองในหน้าเว็บ`);
    if (c.gain > 0) (c.gain > b.gain ? block : warn).push(`${n}: เกน +${c.gain} dB — ลดช่องอื่นแทนการดันขึ้น`);
    const max = style === 'bass' && k === 'sub' ? 4 : 3;
    for (const x of c.peq) {
      if (x.g > max) (had.has(`${x.f}|${x.g}`) ? warn : block).push(`${n}: PEQ ${x.f} Hz บูสต์ +${x.g} dB เกิน +${max} dB`);
      if (x.g < -12) block.push(`${n}: PEQ ${x.f} Hz ตัด ${x.g} dB ลึกเกิน −12 dB`);
      if (k === 'sub' && x.g > 0 && x.f < lowEdge && x.t !== 'HS') (had.has(`${x.f}|${x.g}`) ? warn : block).push(`ซับ: บูสต์ ${x.f} Hz ต่ำกว่า ${lowEdge} Hz — ตู้เล่นไม่ถึง มีแต่แตก`);
    }
    const pk = peqPeak(c.peq);
    if (pk > max + 1.5 && pk > peqPeak(b.peq) + 0.1) block.push(`${n}: PEQ หลายแบนด์รวมกันบูสต์ถึง +${pk.toFixed(1)} dB`);
  }
  // จุดตัด
  if (S.lpf && M.hpf && M.hpf / S.lpf > 1.5) warn.push(`ช่องว่างซับ ${S.lpf} → กลาง ${M.hpf} Hz กว้าง — ย่าน 150–300 Hz จะบาง`);
  for (const [a, b, f] of [['sub', 'mid', Math.sqrt((S.lpf || 100) * (M.hpf || 120))], ['mid', 'twe', Math.sqrt((M.lpf || 3910) * (T.hpf || 3910))]]) {
    const d = crossoverSum(ch, a, b, f);
    if (d != null && d < -3) warn.push(`จุดตัด ${Math.round(f)} Hz (${CH_NAME[a]}/${CH_NAME[b]}) ผลรวมยุบ ${d.toFixed(1)} dB — ลองสลับเฟสหรือปรับดีเลย์`);
  }
  // EQ รวมทุกช่องทำให้ข้อความเดียวกันซ้ำ 3 ช่องได้ — ตัดตัวซ้ำพอ
  return { block: [...new Set(block)], warn: [...new Set(warn)] };
}

const sgn = v => (v > 0 ? '+' : '') + v;
const hz = f => (f ? `${f} Hz` : 'OFF');
const band = b => `${({ PK: 'Peak', LS: 'L-Shelf', HS: 'H-Shelf' })[b.t || 'PK']} ${b.f} Hz · Q${b.q} · ${sgn(b.g)} dB`;

/** รายการ “เดิม → ใหม่” สำหรับกรอกใน DSPico */
export function diffLines(base, next) {
  const out = [], label = { gain: 'Gain (dB)', phase: 'Phase (°)', delay: 'Delay (ms)', lim: 'Limiter (dB)', hold: 'Hold', rel: 'Release' };
  const bandsDiff = (name, a, b) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const x = a[i] ? band(a[i]) : 'ว่าง', y = b[i] ? band(b[i]) : 'ปิด/ลบ';
      if (x !== y) out.push(`${name} แบนด์ ${i + 1}: ${x} → ${y}`);
    }
  };
  for (const k of CHANNELS) {
    const a = base.ch[k], b = next.ch[k], n = CH_NAME[k];
    for (const [f, t, l] of [['hpf', 'hpfT', 'HPF'], ['lpf', 'lpfT', 'LPF']])
      if (a[f] !== b[f] || a[t] !== b[t]) out.push(`${n} ${l}: ${hz(a[f])} ${a[t]} → ${hz(b[f])} ${b[t]}`);
    for (const [f, l] of Object.entries(label)) if (a[f] !== b[f]) out.push(`${n} ${l}: ${a[f]} → ${b[f]}`);
    if (!next.eqGlobal) bandsDiff(`${n} PEQ`, a.peq, b.peq);
  }
  if (next.eqGlobal) bandsDiff('EQ รวม', base.ch.sub.peq, next.ch.sub.peq);
  return out;
}
