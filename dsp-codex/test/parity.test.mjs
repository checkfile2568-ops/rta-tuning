// สูตรใน lib/model.mjs ต้องให้ผลเท่ากับหน้าเว็บ (../../index.html)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FILTERS, TARGETS, centers, sysResp } from '../lib/model.mjs';
import { channels } from './fixture.mjs';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); assert.ok(i > 0 && j > i, `หาโค้ด "${a}" ในหน้าเว็บไม่เจอ`); return html.slice(i, j); };
const app = new Function(`${cut('function centers(perOct)', 'function niceLabel')}${cut('const TARGETS={', 'const targetNames')}${cut('const C=(re,im)', 'function simCurves')}${cut("const FT=['OFF'", 'const HOLDS')}return {centers,TARGETS,sysResp,FT};`)();
const same = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${v} ≠ ${b[i]}`));

test('ย่านความถี่ เป้า และชนิดฟิลเตอร์ตรงกัน', () => {
  for (const n of [3, 6, 12]) assert.deepEqual(centers(n), app.centers(n));
  assert.deepEqual(FILTERS, [...app.FT]); assert.deepEqual(Object.keys(TARGETS).sort(), Object.keys(app.TARGETS).sort());
  for (const k in TARGETS) same(centers(12).map(TARGETS[k]), centers(12).map(app.TARGETS[k]));
});
test('ผลตอบสนองทุกฟิลเตอร์ + PEQ + เฟส + ดีเลย์ตรงกัน', () => {
  for (const t of FILTERS) {
    const ch = channels(); Object.assign(ch.sub, { hpfT: t, lpfT: t, gain: -2.5, delay: 1.5 }); Object.assign(ch.mid, { hpfT: t, lpfT: t, phase: 180, peq: [{ t: 'PK', f: 800, q: 2, g: -6 }, { t: 'LS', f: 200, q: .7, g: 3 }, { t: 'HS', f: 2500, q: .7, g: -4 }] });
    const a = sysResp(ch, centers(12)), b = app.sysResp(ch, centers(12)); for (const k in a) same(a[k], b[k]);
  }
});
