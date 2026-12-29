/* Phone remote. Opened from the QR on the main page; it plays nothing itself. See remote-link.js for how messages are protected. */
(()=>{'use strict';
const $=id=>document.getElementById(id),M=window.MusicRemoteLink,pair=M.parse(location.hash);
let box=null,ref=null,online=false,host=false,last=0,songsAt=0,state=null,songs=[],held=0;
const send=async(action,value)=>{if(!host||!online)return;try{await ref.child('cmd').push(await box.seal('cmd',{action,value}))}catch{$('link').textContent='ส่งไม่สำเร็จ กรุณาลองใหม่'}};
const drawRhythm=window.RhythmView($('rpBody'),(action,value)=>send('rhythm',[action,value]));
drawRhythm({on:null,then:null,left:0,chosen:'lukthung',gap:false,seconds:15,fadeIn:2,fadeOut:3,random:false,volume:75,bpm:window.RhythmEngine.R.lukthung.bpm});
function connection(){
 const ready=online&&host;$('main').classList.toggle('off',!ready);$('player').inert=$('rhythmPanel').inert=$('songs').inert=!ready;
 $('link').textContent=!pair?'ลิงก์ไม่ครบ':!online?'กำลังเชื่อมต่อ…':host?'เชื่อมต่อแล้ว':'ไม่พบจอหลัก';$('link').classList.toggle('ok',ready);
 $('help').hidden=!!pair&&(ready||!online);$('help').textContent='ที่จอหลัก กดไอคอนควบคุมด้วยมือถือ แล้วสแกน QR ใหม่';
}
const LABEL={idle:'พร้อมเลือกเพลง',loading:'กำลังโหลดเพลง…',buffering:'กำลังโหลดเพลง…',playing:'กำลังเล่น',paused:'พักอยู่',stopped:'หยุดแล้ว',ended:'เพลงจบแล้ว',error:'เล่นเพลงนี้ไม่ได้ · เลือกเพลงอื่น'};
const PLAY='M7 4.5v15L20 12z',PAUSE='M6.5 5h4v14h-4zM13.5 5h4v14h-4z';
const busy=()=>['playing','loading','buffering'].includes(state?.state);
function draw(){
 $('title').textContent=state.title||'ยังไม่ได้เลือกเพลง';$('state').textContent=state.rhythm.then==='next'?'กำลังคั่นจังหวะ':LABEL[state.state]||'';
 $('play').querySelector('path').setAttribute('d',busy()?PAUSE:PLAY);$('play').querySelector('span').textContent=busy()?'พัก':'เล่น';
 for(const k of ['shuffle','repeat'])$(k).setAttribute('aria-pressed',String(state[k]));
 if(Date.now()>held){$('volume').value=state.volume;$('volumeText').textContent=state.volume+'%'}
 $('unlock').hidden=state.rhythm.audio;drawRhythm(state.rhythm);mark();
}
const mark=()=>{for(const b of $('list').querySelectorAll('button'))b.setAttribute('aria-current',String(b.dataset.id===state?.id))};
function drawSongs(){
 const q=$('find').value.trim().toLocaleLowerCase(),hits=songs.filter(s=>!q||s[1].toLocaleLowerCase().includes(q));
 $('found').textContent=!songs.length?'ยังไม่มีเพลงในคลัง':hits.length?hits.length+' เพลง':'ไม่พบเพลงนี้ในคลัง';
 $('list').replaceChildren(...hits.map(([id,title])=>{const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.dataset.id=id;b.textContent=title;b.onclick=()=>send('song',id);li.append(b);return li}));mark();
}
$('play').onclick=()=>send(busy()?'pause':'play');$('next').onclick=()=>send('next');$('previous').onclick=()=>send('previous');
$('shuffle').onclick=()=>send('shuffle');$('repeat').onclick=()=>send('repeat');
let timer=0;$('volume').oninput=e=>{held=Date.now()+900;const v=Number(e.target.value);$('volumeText').textContent=v+'%';clearTimeout(timer);timer=setTimeout(()=>send('volume',v),90)};
$('find').oninput=drawSongs;
const tab=songsOn=>{$('songs').hidden=!songsOn;$('rhythmPanel').hidden=songsOn;$('tabSongs').setAttribute('aria-selected',String(songsOn));$('tabRhythm').setAttribute('aria-selected',String(!songsOn))};
$('tabSongs').onclick=()=>tab(true);$('tabRhythm').onclick=()=>tab(false);
connection();if(!pair)return;
(async()=>{try{
 box=await M.box(pair.room,pair.secret);const db=await M.database();ref=db.ref(M.ROOT+'/'+pair.room);const me=ref.child('phones/'+M.hex(8));
 // Register only in a room the main page has opened, so an old QR leaves nothing behind.
 const join=async()=>{if(!online||!host)return;try{await me.onDisconnect().remove();if(!host)return;await me.set(true);send('hello')}catch{}};
 db.ref('.info/connected').on('value',s=>{online=s.val()===true;connection();join()});
 ref.child('host').on('value',s=>{host=s.val()===true;connection();if(host)join();else me.remove().catch(()=>{})});
 ref.child('state').on('value',async s=>{const v=s.val();if(typeof v!=='string')return;const x=await box.open('state',v);if(x&&x.n>last){last=x.n;state=x;draw()}});
 ref.child('songs').on('value',async s=>{const v=s.val();if(typeof v!=='string')return;const x=await box.open('songs',v);if(x&&x.n>songsAt){songsAt=x.n;songs=x.songs;drawSongs()}});
}catch(e){$('link').textContent=e.message||'เชื่อมต่อไม่สำเร็จ'}})();
// Scanning a new QR in the same tab only changes the part after #.
addEventListener('hashchange',()=>location.reload());
})();
