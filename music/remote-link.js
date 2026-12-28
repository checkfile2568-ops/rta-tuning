/* Link between the main page and the phone remote.
   Messages are end-to-end encrypted with a key that exists only in the QR link (after #, which browsers never send to a
   server). Only a phone that has the QR can read or send commands. */
window.MusicRemoteLink=(()=>{'use strict';
const DB='https://court-media-controller-default-rtdb.asia-southeast1.firebasedatabase.app',ROOT='music_remote_v1';
const text=new TextEncoder(),hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('');
const bytes=h=>Uint8Array.from(h.match(/../g),x=>parseInt(x,16));
const b64=a=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)};
function script(src){return new Promise((ok,no)=>{const e=document.createElement('script');e.src=src;e.async=false;e.onload=ok;e.onerror=()=>{e.remove();no(Error('โหลดส่วนเชื่อมต่อไม่สำเร็จ กรุณาลองใหม่'))};document.head.append(e)})}
async function database(){
 if(!window.firebase)await script('../assets/run/firebase-app-compat.js');
 if(!window.firebase.database)await script('../assets/run/firebase-database-compat.js');
 const app=window.firebase.apps.find(a=>a.name==='music-remote')||window.firebase.initializeApp({databaseURL:DB},'music-remote');return app.database();
}
// The purpose ('cmd', 'state', 'songs') and room are bound to each message, so one kind cannot be passed off as another.
async function box(room,secret){
 const key=await crypto.subtle.importKey('raw',bytes(secret),'AES-GCM',false,['encrypt','decrypt']),bind=p=>text.encode(p+'/'+room);
 return {
  async seal(purpose,value){const iv=crypto.getRandomValues(new Uint8Array(12)),data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bind(purpose)},key,text.encode(JSON.stringify(value)));return b64(iv)+'.'+b64(new Uint8Array(data))},
  async open(purpose,sealed){try{const [iv,data]=sealed.split('.').map(x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0)));return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:bind(purpose)},key,data)))}catch{return null}}
 };
}
return {ROOT,script,database,box,hex,pair:()=>({room:hex(16),secret:hex(16)}),
 parse:hash=>{const m=/^#([a-f0-9]{32})\.([a-f0-9]{32})$/.exec(hash);return m?{room:m[1],secret:m[2]}:null}};
})();
