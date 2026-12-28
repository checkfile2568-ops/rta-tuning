/* Main page side of the phone remote. The header button appears only after a PIN sign-in; nothing is loaded or opened
   until it is pressed. Signing out, closing the page or "เลิกควบคุม" ends the link and the old QR stops working. */
(()=>{'use strict';
const V='?v=20261228-remote1',$=id=>document.getElementById(id),button=$('remoteOpen');if(!button)return;
let link=null,dialog=null,starting=null;
const loaded=()=>window.MusicRemoteLink&&window.MusicRhythm&&window.qrcode;
async function load(){
 const add=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.async=false;s.onload=ok;s.onerror=()=>{s.remove();no(Error('โหลดส่วนเชื่อมต่อไม่สำเร็จ กรุณาลองใหม่'))};document.head.append(s)});
 if(!window.MusicRemoteLink)await add('remote-link.js'+V);if(!window.qrcode)await add('../assets/run/qrcode.js');
 if(!window.RhythmEngine)await add('rhythm-engine.js'+V);if(!window.MusicRhythm)await add('rhythm-panel.js'+V);
}
function snapshot(){
 const s=window.MusicPlayback.state(),now=window.MusicLibraryView.current();
 return {n:++link.n,state:s.state,title:now?s.title:'',id:now?.id||'',volume:Number($('volume').value),shuffle:$('shuffle').getAttribute('aria-pressed')==='true',repeat:$('repeat').getAttribute('aria-pressed')==='true',rhythm:window.MusicRhythm.state()};
}
function publish(){
 const l=link;if(!l?.online||l.timer)return;
 l.timer=setTimeout(async()=>{l.timer=0;if(link!==l||!l.online)return;const sealed=await l.box.seal('state',snapshot());if(link===l&&l.online)l.ref.child('state').set(sealed).catch(()=>{})},80);
}
async function publishSongs(force){
 const l=link;if(!l?.online)return;const songs=window.MusicLibraryView.songs().slice(0,1000).map(s=>[s.id,s.title.slice(0,160)]),print=JSON.stringify(songs);
 if(!force&&print===l.songs)return;l.songs=print;const sealed=await l.box.seal('songs',{n:++l.n,songs});if(link===l&&l.online)l.ref.child('songs').set(sealed).catch(()=>{});
}
const commands={
 play:()=>window.MusicPlayback.play(),pause:()=>window.MusicPlayback.pause(),next:()=>$('next').click(),previous:()=>$('prev').click(),
 shuffle:()=>$('shuffle').click(),repeat:()=>$('repeat').click(),
 volume:v=>{if(!Number.isFinite(v))return;$('volume').value=Math.min(100,Math.max(0,v));$('volume').dispatchEvent(new Event('input',{bubbles:true}))},
 song:id=>{if(window.MusicLibraryView.songs().some(s=>s.id===id))window.MusicLibraryView.play(id)},
 rhythm:v=>{if(Array.isArray(v))window.MusicRhythm.do(String(v[0]),v[1])},
 hello:()=>publishSongs(true)
};
async function receive(l,sealed){
 // Each message is used once: a copied message sent again is ignored.
 if(typeof sealed!=='string'||sealed.length>3000||l.seen.has(sealed))return;
 const c=await l.box.open('cmd',sealed);if(!c||link!==l||document.documentElement.classList.contains('pin-locked'))return;
 l.seen.add(sealed);if(!Object.hasOwn(commands,c.action))return;
 try{commands[c.action](c.value)}catch(e){console.error(e)}publish();
}
async function start(){
 const M=window.MusicRemoteLink,{room,secret}=M.pair(),db=await M.database(),l={room,secret,box:await M.box(room,secret),ref:db.ref(M.ROOT+'/'+room),online:false,n:Date.now(),seen:new Set(),songs:'',phones:0,queue:Promise.resolve(),timer:0};
 link=l;l.info=db.ref('.info/connected');db.goOnline();
 l.info.on('value',async s=>{
  l.online=s.val()===true;paint();if(!l.online)return;
  // The server clears the room by itself if this page disappears.
  try{await l.ref.onDisconnect().remove();if(link!==l)return;await l.ref.child('host').set(true);publish();publishSongs(true)}catch{if(link===l){l.failed=true;paint()}}
 });
 l.ref.child('cmd').on('child_added',s=>{const v=s.val();s.ref.remove().catch(()=>{});l.queue=l.queue.then(()=>receive(l,v))});
 l.ref.child('phones').on('value',s=>{const n=s.numChildren(),first=n>0&&!l.phones;l.phones=n;paint();if(first)setTimeout(()=>{if(link===l&&l.phones&&dialog?.open)dialog.close()},1600)});
 l.songTimer=setInterval(()=>publishSongs(false),4000);
 window.MusicRhythm.enable(true);window.MusicRhythm.do('wake');
}
function stop(){
 const l=link;if(!l)return;link=null;clearInterval(l.songTimer);clearTimeout(l.timer);l.info.off();l.ref.child('cmd').off();l.ref.child('phones').off();
 l.ref.remove().then(()=>l.ref.onDisconnect().cancel()).catch(()=>{});window.MusicRhythm.enable(false);paint();
}
function build(){
 dialog=document.createElement('dialog');dialog.id='remoteDialog';dialog.setAttribute('aria-labelledby','remoteTitle');
 dialog.innerHTML='<h2 id="remoteTitle">ควบคุมด้วยมือถือ</h2><p>เปิดกล้องมือถือ แล้วสแกน QR นี้</p><div id="remoteQr"></div><p id="remoteStatus" role="status"></p>'+
 '<div class="remote-actions"><button type="button" id="remoteCopy">คัดลอกลิงก์</button><button type="button" id="remoteNew">สร้าง QR ใหม่</button><button type="button" id="remoteEnd">เลิกควบคุม</button><button type="button" id="remoteClose">ปิด</button></div>'+
 '<p class="remote-note">ผู้ที่มี QR นี้ควบคุมเพลงได้ จนกว่าจะเลิกควบคุม ออกจากระบบ หรือปิดหน้านี้ แต่ดูรหัสหรือแก้คลังเพลงไม่ได้</p>';
 document.body.append(dialog);
 $('remoteClose').onclick=()=>dialog.close();$('remoteEnd').onclick=()=>{stop();dialog.close()};
 $('remoteNew').onclick=async()=>{stop();await begin()};
 $('remoteCopy').onclick=async()=>{const b=$('remoteCopy');try{await navigator.clipboard.writeText(address());b.textContent='คัดลอกแล้ว'}catch{b.textContent='คัดลอกไม่ได้'}setTimeout(()=>b.textContent='คัดลอกลิงก์',1800)};
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
}
const address=()=>new URL('remote.html#'+link.room+'.'+link.secret,location.href.split(/[?#]/)[0]).href;
function paint(message){
 button.classList.toggle('on',!!link?.phones);button.setAttribute('aria-label',link?.phones?'ควบคุมด้วยมือถือ · เชื่อมต่ออยู่ '+link.phones+' เครื่อง':'ควบคุมด้วยมือถือ');
 if(!dialog)return;const qr=$('remoteQr');for(const id of ['remoteCopy','remoteNew','remoteEnd'])$(id).disabled=!link;
 if(!link)qr.replaceChildren();else if(qr.dataset.room!==link.room||!qr.firstChild){qr.dataset.room=link.room;const q=window.qrcode(0,'M');q.addData(address());q.make();qr.innerHTML=q.createSvgTag({cellSize:4,margin:16,scalable:true})}
 $('remoteStatus').textContent=message||(!link?'กำลังสร้าง QR…':link.failed?'เชื่อมต่อไม่สำเร็จ · กดสร้าง QR ใหม่':!link.online?'กำลังเชื่อมต่อ…':link.phones?'เชื่อมต่อแล้ว '+link.phones+' เครื่อง':'รอมือถือสแกน');
}
function begin(){
 if(link){paint();return Promise.resolve()}
 paint();return starting||=(async()=>{try{if(!loaded())await load();await start();if(button.hidden)stop();paint()}catch(e){stop();paint(e.message||'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่')}finally{starting=null}})();
}
button.onclick=()=>{if(!dialog)build();if(!dialog.open)dialog.showModal();begin()};
// Sent by accounts-client.js. Signed out = the remote must stop too.
window.addEventListener('music-session',e=>{button.hidden=!e.detail.signedIn;if(!e.detail.signedIn){stop();if(dialog?.open)dialog.close()}});
for(const name of ['music-player-state','music-song-start','music-rhythm-state'])window.addEventListener(name,publish);
for(const id of ['shuffle','repeat'])$(id).addEventListener('click',()=>setTimeout(publish));$('volume').addEventListener('input',publish);
})();
