// เปิด server.mjs จริง คุยผ่าน stdio กับ Firebase จำลองในเครื่อง
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { room } from './fixture.mjs';

const ROOM = 'test-room-01', here = f => fileURLToPath(new URL(f, import.meta.url));
let db = { rta: { [ROOM]: room() } }, deny = false, writes = 0, http, dir, env, url;
test.before(async () => {
  http = createServer(async (q, s) => {
    const path = new URL(q.url, 'http://x').pathname.replace(/\.json$/, '').split('/').filter(Boolean); s.setHeader('content-type', 'application/json');
    if (deny) { s.statusCode = 401; return s.end('{"error":"Permission denied"}'); }
    if (q.method === 'PUT') { let b = ''; for await (const c of q) b += c; let o = db; for (const k of path.slice(0, -1)) o = o[k] ??= {}; if (o[path.at(-1)] && q.headers['if-match']) { s.statusCode = 412; return s.end('{}'); } o[path.at(-1)] = JSON.parse(b); writes++; return s.end(b); }
    s.end(JSON.stringify(path.reduce((o, k) => o?.[k], db) ?? null));
  });
  await new Promise(r => http.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${http.address().port}`;
  dir = mkdtempSync(join(tmpdir(), 'dstack-')); env = { ...process.env, DSTACK_CONFIG: join(dir, 'c.json') };
});
test.after(() => { http.close(); http.closeAllConnections(); rmSync(dir, { recursive: true }); });

async function session(calls) {
  const p = spawn(process.execPath, [here('../server.mjs')], { env, stdio: ['pipe', 'pipe', 'inherit'] }), wait = new Map(); let n = 0;
  createInterface({ input: p.stdout }).on('line', l => { const m = JSON.parse(l); wait.get(m.id)?.(m); });
  const rpc = (method, params) => new Promise(r => { const id = ++n; wait.set(id, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const call = async (name, args) => { const { result: r } = await rpc('tools/call', { name, arguments: args }); return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); };
  try { return await calls(call, rpc); } finally { p.kill(); }
}
const setup = link => new Promise(r => { const p = spawn(process.execPath, [here('../setup.mjs')], { env }); let o = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', c => r({ c, o })); p.stdin.end(link + '\n'); });

test('setup รับลิงก์จากหน้าเว็บ และปฏิเสธลิงก์เสีย', async () => {
  assert.equal((await setup('https://example.com')).c, 1);
  await session(async call => assert.match((await call('dsp_status', {})).error, /setup\.mjs/));
  const link = 'https://x.github.io/rta-tuning/#sync=' + Buffer.from(JSON.stringify({ c: { apiKey: 'k', databaseURL: url }, r: ROOM })).toString('base64') + '&role=remote';
  const r = await setup(link); assert.equal(r.c, 0, r.o); assert.match(r.o, /ชุดจูน 1 ชุด ผลวัด 1 ครั้ง/); assert.match(r.o, /\[mcp_servers\.dstack\]/);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(env.DSTACK_CONFIG))), ['databaseURL', 'room']);
  if (process.platform !== 'win32') assert.equal(statSync(env.DSTACK_CONFIG).mode & 0o777, 0o600);
});
test('อ่าน วิเคราะห์ จำลอง เสนอ — ชุดเดิมไม่ถูกแตะ', () => session(async (call, rpc) => {
  const tools = (await rpc('tools/list')).result.tools; assert.deepEqual(tools.filter(t => !t.annotations.readOnlyHint).map(t => t.name), ['dsp_propose']);
  assert.equal((await rpc('nope')).error.code, -32601);
  const st = await call('dsp_status', {}); assert.equal(st.latest_measurement.id, 'm1'); assert.equal(st.current_settings.settings.sub.hpf, 38);
  const an = await call('dsp_analyze', {}); assert.ok(an.problems.some(p => p.worst_hz === 62 && p.off_target_db > 5), JSON.stringify(an.problems));
  const changes = { peqAll: [{ t: 'PK', f: 63, q: 1.4, g: -9 }, { t: 'PK', f: 6300, q: 1.2, g: -5 }] };
  const sim = await call('dsp_simulate', { changes }); assert.equal(sim.predicted.verdict, 'ดีขึ้น'); assert.equal(writes, 0);
  const orig = JSON.stringify(db.rta[ROOM].sync.profiles.pbase), ok = await call('dsp_propose', { name: 'ลดโหนก 63', reason: 'ตู้โหนก', changes });
  assert.equal(writes, 1); assert.equal(JSON.stringify(db.rta[ROOM].sync.profiles.pbase), orig);
  const p = JSON.parse(db.rta[ROOM].sync.profiles[ok.saved.id].j); assert.equal(p.isBase, false); assert.equal(p.eqGlobal, true); assert.equal(p.ch.twe.peq[0].g, -9);
}));
test('ค่าเสี่ยงและ input ผิดไม่ถูกเขียน', () => session(async call => {
  const w = writes, x = { name: 'n', reason: 'r' };
  assert.match((await call('dsp_propose', { ...x, changes: { twe: { hpf: 1000 } } })).error, /เสี่ยง/);
  assert.match((await call('dsp_propose', { ...x, changes: { mid: { gain: 0 } } })).error, /เหมือนเดิม/);
  assert.match((await call('dsp_propose', { ...x, changes: {} })).error, /อย่างน้อย 1/);
  assert.match((await call('dsp_simulate', { changes: { __proto__x: 1 } })).error, /ไม่รู้จัก/);
  deny = true; assert.match((await call('dsp_status', {})).error, /ไม่อนุญาต/); deny = false; assert.equal(writes, w);
}));
