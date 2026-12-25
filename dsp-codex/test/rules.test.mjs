import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChanges, diffLines, safety } from '../lib/rules.mjs';
import { channels } from './fixture.mjs';

const sweep = { peakF: 54, subsonic: 38 };
const run = (changes, base = { ch: channels() }, o = {}) => safety(applyChanges(base, changes).ch, base.ch, { sweep, ...o });
const blocks = (changes, re, base) => assert.match(run(changes, base).block.join('\n'), re);

test('ค่าเดิมไม่มีข้อห้าม', () => assert.deepEqual(run({}).block, []));
test('บล็อกค่าที่ทำดอกพัง', () => {
  blocks({ twe: { hpf: 0 } }, /ไม่มี HPF/); blocks({ twe: { hpfT: 'OFF' } }, /ไม่มี HPF/); blocks({ twe: { hpf: 2800 } }, /3000/); blocks({ twe: { hpfT: 'LR12' } }, /ลาดไม่พอ/);
  blocks({ sub: { hpf: 0 } }, /Subsonic/); blocks({ sub: { hpf: 32 } }, /Sweep/); blocks({ sub: { hpfT: 'BW12' } }, /ลาดไม่พอ/);
  blocks({ mid: { hpf: 60 } }, /80 Hz/); blocks({ mid: { hpfT: 'OFF' } }, /80 Hz/);
  for (const k of ['sub', 'mid', 'twe']) { blocks({ [k]: { lim: -1 } }, /Limiter/); blocks({ [k]: { gain: 2 } }, /เกน/); }
  blocks({ sub: { lpf: 30 } }, /ไม่มีเสียง/);
});
test('บล็อก PEQ บูสต์เกิน บูสต์ใต้ตู้ และบูสต์ซ้อน', () => {
  blocks({ peqAll: [{ f: 1000, q: 1, g: 4 }] }, /เกิน \+3/); blocks({ peqAll: [{ f: 42, q: 1, g: 2 }] }, /ตู้เล่นไม่ถึง/);
  blocks({ peqAll: [{ f: 1000, q: 1, g: 3 }, { f: 1050, q: 1, g: 3 }] }, /รวมกันบูสต์/);
  assert.deepEqual(run({ peqAll: [{ f: 63, q: 1.4, g: -8 }] }).block, []);
});
test('ค่าเสี่ยงที่ผู้ใช้ตั้งเองอยู่แล้วเป็นแค่คำเตือน', () => {
  const ch = channels(); ch.sub.gain = 2; ch.sub.peq = [{ f: 42, q: 1, g: 3 }];
  const s = run({ mid: { gain: -1 } }, { ch }); assert.deepEqual(s.block, []); assert.ok(s.warn.length >= 2);
});
test('EQ รวมต้องแก้ผ่าน peqAll และไม่แก้ของเดิม', () => {
  const ch = channels(); for (const k in ch) ch[k].peq = [{ t: 'PK', f: 63, q: 1, g: -3 }]; const base = { ch }, was = JSON.stringify(base);
  assert.throws(() => applyChanges(base, { sub: { peq: [] } }), /peqAll/);
  const n = applyChanges(base, { peqAll: [{ t: 'PK', f: 63, q: 1, g: -6 }], twe: { gain: -2 } });
  assert.equal(JSON.stringify(base), was); assert.deepEqual(n.ch.sub.peq, n.ch.twe.peq);
  assert.deepEqual(diffLines(base, n), ['แหลม 2″ Gain (dB): 0 → -2', 'EQ รวม แบนด์ 1: Peak 63 Hz · Q1 · -3 dB → Peak 63 Hz · Q1 · -6 dB']);
});
test('ปฏิเสธค่าผิดชนิด', () => { for (const x of [{ sub: { gain: '3' } }, { sub: { gain: NaN } }, { sub: { phase: 90 } }, { sub: { zz: 1 } }, { woof: {} }]) assert.throws(() => applyChanges({ ch: channels() }, x)); });
