import { FILTERS, HOLDS, TARGETS, TARGET_NAME, centers, predict, rmsDev } from './model.mjs';
import { applyChanges, diffLines, eqIsShared, safety, validateChannels } from './rules.mjs';

const r1 = v => Math.round(v * 10) / 10;
const when = t => new Date(t).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' });

// ---------- schema ----------
const num = (minimum, maximum, description) => ({ type: 'number', minimum, maximum, description });
const PEQ = {
  type: 'array', maxItems: 8, description: 'รายการ PEQ ทั้งหมดที่ต้องการ (แทนที่ของเดิมทั้งชุด ต้องส่งแบนด์เดิมที่อยากเก็บมาด้วย)',
  items: { type: 'object', additionalProperties: false, required: ['f', 'q', 'g'], properties: { t: { enum: ['PK', 'LS', 'HS'] }, f: num(20, 20000, 'Hz'), q: num(0.1, 20), g: num(-12, 4, 'dB') } },
};
const CH = {
  type: 'object', additionalProperties: false, properties: {
    hpf: num(0, 20000, 'Hz, 0 = OFF'), hpfT: { enum: FILTERS }, lpf: num(0, 20000, 'Hz, 0 = OFF'), lpfT: { enum: FILTERS },
    gain: num(-40, 12, 'dB'), phase: { enum: [0, 180] }, delay: num(0, 50, 'ms'), lim: num(-40, 12, 'dB'), hold: { enum: HOLDS }, rel: { enum: HOLDS }, peq: PEQ,
  },
};
const CHANGES = {
  type: 'object', additionalProperties: false, minProperties: 1,
  description: 'ใส่เฉพาะค่าที่จะเปลี่ยน sub=ซับ mid=กลาง twe=แหลม · D-STACK ใช้ EQ ชุดเดียวทุกช่อง ให้ส่งผ่าน peqAll',
  properties: { sub: CH, mid: CH, twe: CH, peqAll: PEQ },
};
const STYLE = { enum: Object.keys(TARGETS), description: 'แนวเสียง: ' + Object.entries(TARGET_NAME).map(([k, v]) => `${k}=${v}`).join(', ') + ' (ไม่ใส่ = แนวที่เลือกไว้ในหน้าเว็บ)' };
const MEAS = { type: 'string', description: 'รหัสผลวัดจาก dsp_measurements (ไม่ใส่ = ผลวัดล่าสุด)' };
const BASE = { type: 'string', description: 'รหัสชุดจูนตั้งต้น (ไม่ใส่ = ค่าที่อยู่ในเครื่องตอนนี้)' };
const obj = (properties, required = []) => ({ type: 'object', additionalProperties: false, properties, required });

// ---------- เลือกข้อมูล ----------
function pickBase(S, id) {
  const p = id ? S.profiles.find(x => x.id === id) : S.device || S.profiles.find(x => x.isBase) || S.profiles[0];
  if (!p) throw new Error(id ? `ไม่พบชุดจูน ${id}` : 'ยังไม่มีชุดจูนในห้องนี้ — เปิดหน้าเว็บแล้วเชื่อมซิงก์ก่อน');
  validateChannels(p.ch);
  const source = id ? 'ชุดที่เลือก' : S.device ? 'ค่าในเครื่อง' : 'ชุด Base — ยังไม่รู้ค่าจริงในเครื่อง ให้ผู้ใช้กด “📥 อ่านค่าปัจจุบันจากเครื่อง” ในหน้าเว็บก่อน';
  return { name: p.name, ch: p.ch, eqGlobal: eqIsShared(p), source };
}
function pickMeas(S, id) {
  let m;
  if (id) { m = S.log.find(x => x.id === id); if (!m) throw new Error(`ไม่พบผลวัด ${id}`); }
  else {
    const L = S.last, f = L && centers(L.perOct || 3);
    // sync/last ไม่มีรายละเอียดคุณภาพ — ใช้รายการในประวัติแทนเมื่อเป็นครั้งเดียวกัน
    m = L && Array.isArray(L.d) && L.d.length === f.length ? S.log.find(x => x.id === L.lid) || { id: 'last', t: L.t, from: L.from, f, d: L.d, base: L.base } : S.log[0];
    if (!m) throw new Error('ยังไม่มีผลวัดในห้องนี้ — กดวัดในหน้าเว็บก่อน แล้วรอซิงก์');
  }
  const base = m.base || S.device?.ch;
  if (!base) throw new Error('ผลวัดนี้ไม่ได้บันทึกว่าวัดตอนตั้งค่าอะไร จึงทำนายไม่ได้ — กด “📥 อ่านค่าปัจจุบันจากเครื่อง” ในหน้าเว็บ แล้ววัดใหม่');
  return { ...m, base, baseGuessed: !m.base };
}
const pickStyle = (S, s) => s || (TARGETS[S.style?.k] ? S.style.k : 'dstack');
const pickSweep = S => S.last?.sweep || S.profiles.find(p => p.isBase && p.sweep)?.sweep || S.profiles.find(p => p.sweep)?.sweep || null;

const measInfo = m => ({
  id: m.id, time: when(m.t), method: m.method, signal: m.sig?.type, song: m.sig?.name || undefined, position: m.pos || undefined, note: m.note || undefined, from: m.from,
  quality: m.q === undefined ? 'ไม่ทราบ' : m.q.length ? m.q : 'ปกติ', low_snr_bands: m.snrLow ?? undefined, settings_when_measured: m.devName || undefined,
  settings_guessed: m.baseGuessed ? 'ไม่ได้บันทึกค่าตอนวัด ใช้ค่าในเครื่องปัจจุบันแทน ผลทำนายอาจคลาด' : undefined,
});
function regions(f, d, style, th = 3) {
  const out = []; let cur = null;
  f.forEach((x, i) => {
    const e = x < 30 || x > 16000 || d[i] <= -100 ? 0 : d[i] - TARGETS[style](x), s = e > th ? 1 : e < -th ? -1 : 0;
    if (!s) { cur = null; return; }
    if (!cur || cur.s !== s) { cur = { s, lo: x, hi: x, pk: e, at: x }; out.push(cur); }
    cur.hi = x; if (Math.abs(e) > Math.abs(cur.pk)) { cur.pk = e; cur.at = x; }
  });
  return out.sort((a, b) => Math.abs(b.pk) - Math.abs(a.pk)).map(r => ({ from_hz: r.lo, to_hz: r.hi, worst_hz: r.at, off_target_db: r1(r.pk), meaning: r.s > 0 ? 'ดังเกินเป้า' : 'เบากว่าเป้า' }));
}
const curve = (f, d, style) => f.map((x, i) => [x, r1(d[i]), r1(TARGETS[style](x))]);

function evaluate(S, a) {
  const base = pickBase(S, a.base_profile), style = pickStyle(S, a.style), next = applyChanges(base, a.changes), sweep = pickSweep(S);
  let m = null, noMeas; try { m = pickMeas(S, a.measurement); } catch (e) { if (a.measurement) throw e; noMeas = e.message; }
  const safe = safety(next.ch, base.ch, { style, sweep });
  const before = m && predict(m.f, m.d, m.base, base.ch), after = m && predict(m.f, m.d, m.base, next.ch);
  return { base, style, next, sweep, m, noMeas, safe, before, after, diff: diffLines(base, next) };
}
function report(e) {
  const b = e.m && rmsDev(e.m.f, e.before, e.style), a = e.m && rmsDev(e.m.f, e.after, e.style);
  return {
    based_on: `${e.base.name} (${e.base.source})`, style: TARGET_NAME[e.style],
    predicted: e.m ? { deviation_before_db: r1(b), deviation_after_db: r1(a), verdict: a < b - 0.2 ? 'ดีขึ้น' : a > b + 0.2 ? 'แย่ลง' : 'แทบไม่ต่าง', remaining_problems: regions(e.m.f, e.after, e.style).slice(0, 6), measurement: measInfo(e.m) } : `ทำนายไม่ได้: ${e.noMeas}`,
    changes_to_type_in_dspico: e.diff, blocked: e.safe.block, warnings: e.safe.warn,
  };
}

// ---------- เครื่องมือ ----------
const RO = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
export const TOOLS = [
  {
    name: 'dsp_status', title: 'ดูสถานะระบบ', annotations: RO, inputSchema: obj({}),
    description: 'เริ่มที่นี่: ค่าที่อยู่ในเครื่อง D-STACK ตอนนี้ แนวเสียงที่เลือก ผลวัดล่าสุด ผล Sweep รายชื่อชุดจูน และเครื่องที่ออนไลน์',
    run(S) {
      let m; try { m = measInfo(pickMeas(S)); } catch (e) { m = e.message; }
      let b; try { const x = pickBase(S); b = { name: x.name, source: x.source, eq_mode: x.eqGlobal ? 'EQ รวมทุกช่อง (ใช้ peqAll)' : 'EQ แยกช่อง', settings: x.ch }; } catch (e) { b = e.message; }
      return {
        current_settings: b, set_at: S.device?.at ? when(S.device.at) : undefined, style: TARGET_NAME[pickStyle(S)], latest_measurement: m, box_sweep: pickSweep(S) || 'ยังไม่ได้ Sweep หาจูนตู้',
        profiles: S.profiles.map(p => ({ id: p.id, name: p.name, base: !!p.isBase, style: TARGET_NAME[p.target], updated: when(p.updated) })), online: S.online,
      };
    },
  },
  {
    name: 'dsp_profile', title: 'ดูชุดจูน', annotations: RO, inputSchema: obj({ id: { type: 'string' } }, ['id']),
    description: 'ดูค่าทั้งหมดของชุดจูนหนึ่งชุด (รหัสจาก dsp_status)',
    run(S, a) { const p = S.profiles.find(x => x.id === a.id); if (!p) throw new Error(`ไม่พบชุดจูน ${a.id}`); return { id: p.id, name: p.name, style: TARGET_NAME[p.target], note: p.note || undefined, eq_mode: eqIsShared(p) ? 'รวมทุกช่อง' : 'แยกช่อง', sweep: p.sweep || undefined, settings: p.ch }; },
  },
  {
    name: 'dsp_measurements', title: 'ดูประวัติผลวัด', annotations: RO, inputSchema: obj({ limit: { type: 'integer', minimum: 1, maximum: 30 } }),
    description: 'รายการผลวัดย้อนหลัง ใหม่สุดก่อน พร้อมค่าคลาดจากเป้า ใช้เทียบก่อน–หลัง',
    run(S, a) { const style = pickStyle(S); return { style: TARGET_NAME[style], total: S.log.length, items: S.log.slice(0, a.limit || 10).map(m => ({ ...measInfo(m), deviation_db: r1(rmsDev(m.f, m.d, style) ?? NaN) })) }; },
  },
  {
    name: 'dsp_analyze', title: 'วิเคราะห์ผลวัด', annotations: RO, inputSchema: obj({ measurement: MEAS, style: STYLE }),
    description: 'เทียบผลวัดกับเป้าของแนวเสียง: ย่านไหนดังเกิน/เบาไป กราฟทุกย่าน และจุดเสี่ยงของค่าที่ใช้อยู่',
    run(S, a) {
      const m = pickMeas(S, a.measurement), style = pickStyle(S, a.style), base = pickBase(S), safe = safety(base.ch, base.ch, { style, sweep: pickSweep(S) });
      return { style: TARGET_NAME[style], measurement: measInfo(m), deviation_db: r1(rmsDev(m.f, m.d, style)), problems: regions(m.f, m.d, style), current_risks: [...safe.block, ...safe.warn], curve_hz_measured_target: curve(m.f, m.d, style) };
    },
  },
  {
    name: 'dsp_simulate', title: 'จำลองก่อนปรับ', annotations: RO, inputSchema: obj({ changes: CHANGES, base_profile: BASE, measurement: MEAS, style: STYLE }, ['changes']),
    description: 'ลองเปลี่ยนค่าแล้วทำนายผลโดยไม่บันทึกอะไร ใช้ซ้ำได้จนกว่าจะได้ค่าที่ดี ก่อนเรียก dsp_propose',
    run(S, a) { return report(evaluate(S, a)); },
  },
  {
    name: 'dsp_propose', title: 'ส่งชุดจูนใหม่ขึ้นหน้าเว็บ', annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    inputSchema: obj({ name: { type: 'string', minLength: 1, maxLength: 60 }, reason: { type: 'string', minLength: 1, maxLength: 600, description: 'เหตุผลสั้นๆ ภาษาไทย จะแสดงเป็นหมายเหตุของชุด' }, changes: CHANGES, base_profile: BASE, measurement: MEAS, style: STYLE }, ['name', 'reason', 'changes']),
    description: 'บันทึกเป็นชุดจูน “ใหม่” ให้โผล่ในหน้าเว็บทุกเครื่อง ไม่ทับชุดเดิม ไม่เปลี่ยนเสียงในเครื่องจริง ผู้ใช้ต้องกรอกลง DSPico เอง ค่าที่เสี่ยงดอกพังจะถูกปฏิเสธ',
    async run(S, a, store) {
      const e = evaluate(S, a);
      if (e.safe.block.length) throw new Error('ไม่ได้บันทึก เพราะเสี่ยงทำอุปกรณ์เสียหาย:\n- ' + e.safe.block.join('\n- '));
      if (!e.diff.length) throw new Error('ไม่ได้บันทึก เพราะค่าเหมือนเดิมทุกอย่าง');
      const now = new Date();
      const p = {
        id: 'cx' + now.getTime().toString(36) + Math.random().toString(36).slice(2, 6), name: '🤖 ' + a.name.trim(), isBase: false, updated: now.toISOString(), target: e.style,
        note: `Codex: ${a.reason.trim()}\nตั้งต้นจาก: ${e.base.name}`, sweep: e.sweep ? { peakF: e.sweep.peakF, subsonic: e.sweep.subsonic } : null,
        curve: e.m ? { v: 2, f: e.m.f, d: e.m.d } : null, ch: e.next.ch, eqGlobal: e.next.eqGlobal, ...(e.m ? { curveBase: e.m.base } : {}),
      };
      await store.addProfile(p);
      return { saved: { id: p.id, name: p.name }, ...report(e), next_steps: ['เปิดหน้าเว็บ RTA → แท็บ 💾 ชุดจูน → โหลดชุดนี้ ดูกราฟจำลอง', 'ลดวอลุ่ม แล้วกรอกค่าใน DSPico ตามรายการ', 'กด “✔ กรอกชุดนี้ลง DSPico แล้ว” ในหน้าเว็บ แล้ววัดซ้ำที่ตำแหน่งเดิม'] };
    },
  },
];

// ---------- ตรวจ input ตาม schema (เฉพาะคีย์เวิร์ดที่ใช้ในไฟล์นี้) ----------
export function check(s, v, w = 'input') {
  const bad = m => { throw new Error(`${w}: ${m}`); };
  if (s.enum) { if (!s.enum.includes(v)) bad(`ต้องเป็น ${s.enum.join(', ')}`); return; }
  if (s.type === 'object') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) bad('ต้องเป็น object');
    for (const r of s.required || []) if (v[r] === undefined) bad(`ขาด ${r}`);
    if (s.minProperties && Object.keys(v).length < s.minProperties) bad('ต้องมีอย่างน้อย 1 ค่า');
    for (const [k, x] of Object.entries(v)) { if (!Object.hasOwn(s.properties, k)) bad(`ไม่รู้จัก ${k}`); check(s.properties[k], x, `${w}.${k}`); }
  } else if (s.type === 'array') {
    if (!Array.isArray(v)) bad('ต้องเป็น array'); if (v.length > s.maxItems) bad(`ได้ไม่เกิน ${s.maxItems}`); v.forEach((x, i) => check(s.items, x, `${w}[${i}]`));
  } else if (s.type === 'string') {
    if (typeof v !== 'string') bad('ต้องเป็นข้อความ'); if (s.minLength && !v.trim()) bad('ห้ามว่าง'); if (v.length > (s.maxLength ?? Infinity)) bad(`ยาวเกิน ${s.maxLength}`);
  } else {
    if (typeof v !== 'number' || !Number.isFinite(v) || (s.type === 'integer' && !Number.isInteger(v))) bad('ต้องเป็นตัวเลข');
    if (v < s.minimum || v > s.maximum) bad(`ต้องอยู่ใน ${s.minimum} ถึง ${s.maximum}`);
  }
}
