'use strict';
// Local disposable preview. This server does not access Google services or real accounts.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {createEnv}=require('../training/tests/gas-mock.cjs'),root=path.resolve(__dirname,'../../supply');
if(!process.env.GAS_TEST_DIR)throw Error('GAS_TEST_DIR required');
const env=createEnv({gasDir:process.env.GAS_TEST_DIR,strictLock:true});env.call('setup');env.call('setupDemo');env.call('assignSupplyHead','D002');
function call(token,action,data){const r=env.post({action,token,data,client_uuid:crypto.randomUUID(),real_epoch:env.call('realTrialEpoch_')});if(!r.ok)throw Error(JSON.stringify(r.error));return r.data}
const login=(code,pin)=>call('', 'login',{code,pin}).token, user=login('D001','1357'),head=login('D002','2468'),officer=login('D003','1470');
call(officer,'reqSignModeSave',{mode:'ESIGN',method:'DRAW'});
const mat=env.sheetRows('MATERIALS')[0];
const request=call(user,'submitRequest',{items:[{mat_id:mat.mat_id,qty:3}],purpose:'ตัวอย่างสำหรับตรวจการลงนาม ไม่ใช่ข้อมูลจริง'});
const issued=call(head,'approveRequest',{req_id:request.req_id});call(officer,'issueRequest',{req_id:request.req_id,receiver_name:'ผู้รับวัสดุ ตัวอย่าง'});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');res.setHeader('Cache-Control','no-store');
 if(url.pathname==='/api'&&req.method==='POST'){
  let b='';for await(const c of req)b+=c;if(b.length>200000){res.writeHead(413).end();return}
  let result;try{result=env.post(JSON.parse(b))}catch(e){result={ok:false,error:{code:'MOCK',message:e.message}}}
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;
 }
 if(url.pathname==='/fixture.json'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({req_id:request.req_id}));return}
 const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}
 try{let b=fs.readFileSync(file);if(file.endsWith('/config.js'))b=Buffer.from(b.toString().replace(/API_URL: '[^']*'/,"API_URL: '/api'"));res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(b)}catch{res.writeHead(404).end('Not found')}
}).listen(8916,'0.0.0.0',()=>console.log('Disposable preview http://localhost:8916; demo D001 / D002 / D003 / D004 only'));
