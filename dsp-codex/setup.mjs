#!/usr/bin/env node
// ตั้งค่าครั้งเดียว: วางลิงก์จากหน้าเว็บ → ทดสอบ Firebase → ได้ข้อความตั้งค่า Codex
import { createInterface } from 'node:readline/promises';
import { writeFileSync, chmodSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONFIG_PATH, Store, parseShareLink } from './lib/store.mjs';

if (+process.versions.node.split('.')[0] < 20) { console.error('ต้องใช้ Node.js 20 ขึ้นไป — ดาวน์โหลดที่ https://nodejs.org'); process.exit(1); }
try {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log('ในหน้าเว็บ RTA กด “ซิงก์” → “🔗 คัดลอกลิงก์ตั้งค่าไปอีกเครื่อง”');
  const cfg = parseShareLink(await rl.question('วางลิงก์ที่นี่แล้วกด Enter: ')); rl.close();
  const S = await new Store(cfg).load();
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 1), { mode: 0o600 }); chmodSync(CONFIG_PATH, 0o600);
  console.log(`\n✔ เชื่อมห้อง ${cfg.room} ได้ — พบชุดจูน ${S.profiles.length} ชุด ผลวัด ${S.log.length} ครั้ง`);
  if (!S.profiles.length) console.log('⚠ ห้องนี้ยังว่าง เช็กว่าหน้าเว็บขึ้น “ออนไลน์” และใช้ห้องเดียวกัน');
  console.log(`✔ บันทึกค่าไว้ที่ ${CONFIG_PATH} (อยู่นอก GitHub)\n\nขั้นสุดท้าย: เพิ่มข้อความนี้ท้ายไฟล์ ~/.codex/config.toml แล้วเปิด Codex ใหม่\n`);
  console.log(`[mcp_servers.dstack]\ncommand = "node"\nargs = ['${fileURLToPath(new URL('./server.mjs', import.meta.url))}']\ndefault_tools_approval_mode = "writes"\n`);
} catch (e) { console.error('✘ ' + e.message); process.exit(1); }
