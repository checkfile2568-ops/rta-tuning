import { centers, sysResp, normRef } from '../lib/model.mjs';
const c = (o) => ({ hpf: 0, hpfT: 'OFF', lpf: 0, lpfT: 'OFF', gain: 0, phase: 0, delay: 0, lim: -3, hold: 'NORMAL', rel: 'NORMAL', peq: [], ...o });
export const channels = () => ({
  sub: c({ hpf: 38, hpfT: 'BW24', lpf: 100, lpfT: 'LR24', lim: -3 }),
  mid: c({ hpf: 120, hpfT: 'LR24', lpf: 3910, lpfT: 'LR24', lim: -4 }),
  twe: c({ hpf: 3910, hpfT: 'LR24', lim: -6 }),
});
/** ห้องตัวอย่าง: ตู้มีโหนก 63 Hz และเสียงแหลมล้น */
export function room(now = Date.now()) {
  const f = centers(3), ch = channels(), tot = sysResp(ch, f).tot;
  const bump = (x, at, w, g) => g * Math.exp(-((Math.log2(x / at) / w) ** 2));
  let d = f.map((x, i) => Math.max(-60, tot[i]) + bump(x, 63, .5, 14) + bump(x, 6300, .6, 7)); const r = normRef(d, f); d = d.map(v => Math.round((v - r) * 10) / 10);
  const iso = new Date(now - 1e6).toISOString(), wrap = (o, t) => ({ j: JSON.stringify(o), t });
  const base = { id: 'pbase', name: 'Base', isBase: true, updated: iso, target: 'dstack', note: '', sweep: { peakF: 54, subsonic: 38 }, curve: null, ch };
  const meas = { v: 2, q: [], snrLow: 0, id: 'm1', t: now - 5000, up: now - 5000, from: 'มือถือ', method: 'มาตรฐาน 20 วิ', sig: { type: 'pink', name: '' }, pos: 'จุดฟังกลาง', note: '', style: 'dstack', perOct: 3, f, d, dev: 5, base: ch, devName: 'Base' };
  return { sync: { profiles: { pbase: wrap(base, now) }, device: wrap({ ch, name: 'Base', at: iso }, now), style: { k: 'dstack', s: 'normal', t: now }, meas: { m1: wrap(meas, now) }, last: wrap({ t: now - 5000, lid: 'm1', from: 'มือถือ', perOct: 3, d, base: ch, sweep: { peakF: 54, subsonic: 38 } }, now) } };
}
