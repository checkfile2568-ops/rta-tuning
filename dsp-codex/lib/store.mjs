// อ่าน/เขียนห้องซิงก์ rta/<ห้อง> ผ่าน Firebase REST — โครงข้อมูลเดียวกับหน้าเว็บ
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const CONFIG_PATH = process.env.DSTACK_CONFIG || join(homedir(), '.dstack-codex.json');
export const ROOM_RE = /^[A-Za-z0-9_-]{6,40}$/;

export function checkConfig(c) {
  let u; try { u = new URL(c?.databaseURL); } catch { throw new Error('ไม่พบ databaseURL ที่ถูกต้อง'); }
  const local = ['127.0.0.1', 'localhost'].includes(u.hostname);
  if (!local && !(u.protocol === 'https:' && /\.(firebaseio\.com|firebasedatabase\.app)$/.test(u.hostname))) throw new Error('databaseURL ต้องลงท้าย .firebaseio.com หรือ .firebasedatabase.app');
  if (!ROOM_RE.test(c.room || '')) throw new Error('ชื่อห้องใช้ a-z 0-9 - _ ยาว 6–40 ตัว');
  return { databaseURL: c.databaseURL, room: c.room };
}
/** แกะลิงก์จากปุ่ม “🔗 คัดลอกลิงก์ตั้งค่าไปอีกเครื่อง” ในหน้าเว็บ */
export function parseShareLink(text) {
  const m = String(text).match(/#sync=([^&\s]+)/);
  if (!m) throw new Error('ไม่ใช่ลิงก์ตั้งค่าจากหน้าเว็บ RTA (ต้องมี #sync=)');
  let o; try { o = JSON.parse(Buffer.from(decodeURIComponent(m[1]), 'base64').toString('utf8')); } catch { throw new Error('ลิงก์ไม่ครบ — คัดลอกใหม่ทั้งเส้น'); }
  return checkConfig({ databaseURL: o?.c?.databaseURL, room: o?.r });
}
export function loadConfig() {
  let raw; try { raw = readFileSync(CONFIG_PATH, 'utf8'); } catch { throw new Error('ยังไม่ได้ตั้งค่า — รัน node setup.mjs ในโฟลเดอร์ dsp-codex ก่อน'); }
  return checkConfig(JSON.parse(raw));
}

const inner = v => { try { return JSON.parse(v.j); } catch { return null; } };

export class Store {
  constructor(cfg) { this.cfg = cfg; }
  url(path) { const u = new URL(this.cfg.databaseURL); u.pathname = `/rta/${this.cfg.room}/${path}.json`; return u; }
  async req(path, init) {
    let r;
    try { r = await fetch(this.url(path), { ...init, signal: AbortSignal.timeout(10000) }); }
    catch (e) { throw new Error(`ต่อ Firebase ไม่ได้ (${e.cause?.code || e.name}) — เช็กเน็ต ถ้าคอมต่อ WiFi ของบอร์ดอยู่จะไม่มีเน็ต ให้ใช้ WIFI Client Mode`); }
    if (r.status === 401 || r.status === 403) throw new Error('Firebase ไม่อนุญาต — เช็กกฎ "rta" ใน Realtime Database Rules');
    if (!r.ok) throw new Error(`Firebase ตอบ HTTP ${r.status}`);
    return r.json();
  }
  /** สถานะทั้งหมดที่ต้องใช้ แกะ JSON ชั้นในแล้ว */
  async load() {
    const [sync, presence] = await Promise.all([this.req('sync'), this.req('presence')]);
    const S = sync || {}, tomb = S.tomb || {}, mtomb = S.mtomb || {};
    const profiles = Object.values(S.profiles || {}).map(inner).filter(p => p?.id && p.ch && !(tomb[p.id] >= (Date.parse(p.updated) || 0)));
    const log = Object.values(S.meas || {}).map(inner).filter(m => m?.id && Array.isArray(m.f) && Array.isArray(m.d) && !mtomb[m.id]).sort((a, b) => b.t - a.t);
    const online = Object.values(presence || {}).filter(p => p && Date.now() - (p.at || 0) < 50000).map(p => ({ name: p.name, role: p.role }));
    return { profiles, log, last: S.last ? inner(S.last) : null, device: S.device ? inner(S.device) : null, style: S.style || null, online };
  }
  /** เพิ่มชุดใหม่เท่านั้น: if-match กันเขียนทับของที่มีอยู่ */
  async addProfile(p) {
    const path = `sync/profiles/${p.id}`;
    await this.req(path, { method: 'PUT', headers: { 'if-match': 'null_etag' }, body: JSON.stringify({ j: JSON.stringify(p), t: Date.parse(p.updated) }) });
    const back = await this.req(path);
    if (inner(back || {})?.id !== p.id) throw new Error('เขียนแล้วแต่อ่านกลับไม่ตรง — ลองใหม่');
  }
}
