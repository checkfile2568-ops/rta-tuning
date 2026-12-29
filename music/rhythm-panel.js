/* Rhythm player. Loaded by rhythm-tab.js (the จังหวะ tab and the phone remote) or by index.html?rhythm=1 (buttons above the player).
   Everything goes through MusicRhythm.do(action, value) and MusicRhythm.state(); changes fire 'music-rhythm-state'.
   A rhythm never plays on top of a song: a pad pauses the song first, and any song start stops the rhythm.
   YouTube audio is not read, mixed or changed; this file only calls play/pause and waits between songs. */
(()=>{'use strict';
const KEY='music-rhythm-panel-v1',E=window.RhythmEngine;
const saved=(()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return {}}})();
const cfg={
 gap:saved.gap===true,random:saved.random===true,open:saved.open!==false,
 rhythm:(saved.rhythm==='lukthung'||Object.hasOwn(E.SAMPLES,saved.rhythm))?saved.rhythm:'lukthung',
 seconds:E.LENGTHS.some(l=>l[0]===saved.seconds)?saved.seconds:15,
 volume:Number.isFinite(saved.volume)?Math.min(100,Math.max(0,saved.volume)):75,
 fadeIn:E.FADES.some(f=>f[0]===saved.fadeIn)?saved.fadeIn:2,
 fadeOut:E.FADES.some(f=>f[0]===saved.fadeOut)?saved.fadeOut:3,
 bpm:saved.bpm&&typeof saved.bpm==='object'?saved.bpm:{}
};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(cfg))}catch{}};
const bpmOf=k=>{const v=Number(cfg.bpm[k]);return v>=60&&v<=180?v:(E.R[k]?.bpm||E.SAMPLES[k]?.bpm||120)};
const choices=['lukthung',...Object.keys(E.SAMPLES)];

/* ---------- Audio ---------- */
let ctx=null,master=null;
const level=()=>(cfg.volume/100)**1.5*1.1;
// Browsers only allow sound after a tap, so this runs from taps (and once from the first tap on the page).
function wake(){try{if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();master=E.output(ctx,level());ctx.onstatechange=draw}if(ctx.state!=='running')ctx.resume().catch(()=>{});return true}catch{return false}}

/* ---------- Recorded rhythms ----------
   A few <audio> elements used in turn. The file streams, so it starts within a moment and only the part heard is downloaded. */
const tapes=[];
function idleTape(id){
 let t=tapes.find(t=>!t.owner&&t.id===id)||tapes.find(t=>!t.owner);
 if(!t&&tapes.length<3){
  t={el:new Audio(),id:null,owner:null,node:null};t.el.preload='auto';tapes.push(t);const own=t;
  own.el.addEventListener('ended',()=>{if(own.owner){own.el.currentTime=E.SAMPLES[own.id].start;own.el.play().catch(()=>{})}});
 }
 return t||tapes[0];
}
// Load the file and stand at its first sound (the recordings open with up to 2 s of silence).
function cue(t,id){
 const {file,start}=E.SAMPLES[id];
 if(t.id!==id||t.el.error){t.id=id;t.el.src=file}
 if(Math.abs(t.el.currentTime-start)>.05)t.el.currentTime=start;
 return t;
}

/* ---------- Rhythm run ----------
   run.then: 'next' = go to the next song, 'resume' = continue the paused song, null = nothing waits.
   Sound path: bus (fade in / fade out) → out (loudness of this rhythm, quick stop) → master (volume). */
let run=null,lastRandom='',upcoming=null,sampleError='';
// Fades share the chosen length when they do not both fit in it.
function fades(r){const k=r.then&&cfg.seconds?Math.min(1,cfg.seconds/((cfg.fadeIn+cfg.fadeOut)||1)):1;return [cfg.fadeIn*k,cfg.fadeOut*k]}
function begin(id,then,go,note=''){
 if(run)silence();
 sampleError=note;
 const bus=ctx.createGain(),out=ctx.createGain(),sample=E.SAMPLES[id];
 bus.gain.value=0;out.gain.value=sample?.level||1;bus.connect(out).connect(master);
 const r=run={id,then,go,bus,out,next:0,step:0,bar:0,loading:!!sample,endAt:0,limit:0,finishAt:0};
 if(!sample){started(r);return}
 r.loadTimer=setTimeout(()=>sampleFailed(r),10000);draw();
 const t=r.tape=idleTape(id);t.owner=r;
 try{
  cue(t,id);t.node||=ctx.createMediaElementSource(t.el);t.node.disconnect();t.node.connect(bus);
  t.el.play().then(()=>{if(run===r)started(r)},()=>sampleFailed(r));
 }catch{sampleFailed(r)}
}
function started(r){
 clearTimeout(r.loadTimer);r.loading=false;
 const t=ctx.currentTime+.03,rise=fades(r)[0],g=r.bus.gain;
 r.next=t+.05;r.risen=t+rise;
 if(r.then&&cfg.seconds){r.endAt=t+cfg.seconds;r.limit=Date.now()+(cfg.seconds+8)*1000}
 g.setValueAtTime(rise?0:1,t);if(rise)g.linearRampToValueAtTime(1,r.risen);
 r.timer=setInterval(pump,25);pump();draw();
}
// The next song must never wait for a file that does not open: use the built-in rhythm instead.
function sampleFailed(r){
 if(run!==r)return;
 if(r.then==='next'){begin('lukthung','next',r.go,'เปิดไฟล์เสียงไม่ได้ · ใช้ลูกทุ่งช้าแทน');return}
 const resume=r.then==='resume';silence();sampleError='เปิดเสียงจังหวะไม่ได้ · แตะอีกครั้ง';draw();
 if(resume)window.MusicPlayback.play();
}
function fadeOut(r,start,end){
 const now=ctx.currentTime,g=r.bus.gain;
 if(start>now&&start>=r.risen-.01)g.setValueAtTime(1,start);
 else{const v=g.value;g.cancelScheduledValues(now);g.setValueAtTime(v,now)}
 g.linearRampToValueAtTime(0,end);
 r.ending=true;r.finishAt=end;r.finishWall=Date.now()+(end-now)*1000+1500;
}
// ring = let the last drum hit fade by itself.
function drop(r,ring){
 clearInterval(r.timer);clearTimeout(r.loadTimer);
 if(!ring)for(const n of [r.out,r.fx])n?.gain.setTargetAtTime(0,ctx.currentTime,.03);
 setTimeout(()=>{
  if(r.tape?.owner===r){r.tape.el.pause();r.tape.node?.disconnect();r.tape.owner=null}
  r.bus.disconnect();r.out.disconnect();r.fx?.disconnect();
 },ring?2500:300);
}
function silence(){const r=run;if(!r)return;run=null;drop(r);draw()}
function finish(){
 const r=run;if(!r)return;run=null;drop(r,r.closed);
 // Hiding the video means "no music now", so do not bring it back.
 if(r.then&&!window.MusicPlayback.state().videoHidden){if(r.then==='next')r.go();else window.MusicPlayback.play()}
 draw();
}
function pump(){
 const r=run;if(!r)return;
 if(r.finishAt?ctx.currentTime>=r.finishAt||Date.now()>r.finishWall:r.limit&&Date.now()>r.limit){finish();return}
 if(ctx.state!=='running')return;
 // Hidden pages get slow timers, so schedule further ahead there.
 const ahead=document.hidden?1.6:.15,sample=!!E.SAMPLES[r.id];
 if(r.endAt&&!r.ending){
  const fall=Math.max(fades(r)[1],sample?.06:0);
  if(fall&&ctx.currentTime+ahead>=r.endAt-fall)fadeOut(r,r.endAt-fall,r.endAt);
 }
 if(sample||r.closed)return;
 if(r.next<ctx.currentTime)r.next=ctx.currentTime+.03;
 while(r.next<ctx.currentTime+ahead){
  const sd=60/bpmOf(r.id)/4;
  if(r.step===0){
   // Without a fade-out the built-in rhythm ends with a drum fill and a cymbal.
   if(r.ending&&!r.finishAt&&r.filling){E.crash(ctx,r.bus,r.next);r.closed=true;r.finishAt=r.next;r.finishWall=Date.now()+(r.next-ctx.currentTime)*1000+1500;return}
   if(r.filling){r.filling=false;E.crash(ctx,r.bus,r.next)}
   if(r.endAt&&!r.ending&&!cfg.fadeOut&&r.next+sd*16>=r.endAt-sd*8)r.ending=true;
   if(r.fill||(r.ending&&!r.finishAt)){r.fill=false;r.filling=true;E.fill(ctx,r.bus,r.next,sd)}
  }
  if(!r.filling)E.step(ctx,r.bus,r.id,r.bar,r.step,r.next);
  r.next+=sd;if(++r.step===16){r.step=0;r.bar++}
 }
}

/* ---------- Links to the player ---------- */
const songBusy=()=>['playing','buffering','loading'].includes(window.MusicPlayback.state().state);
// The rhythm of the next gap is chosen early, so its file is ready when the song ends.
function pick(){
 if(!cfg.random)return cfg.rhythm;
 if(!upcoming){const all=choices.filter(k=>k!==lastRandom);upcoming=all[Math.floor(Math.random()*all.length)]}
 return upcoming;
}
function prepare(){if(!cfg.gap||run)return;const id=pick();if(E.SAMPLES[id])cue(idleTape(id),id)}
// Called by index.html when a song ends. true = this screen will call go() itself.
window.MusicBetweenSongs=go=>{
 if(!cfg.gap||!ctx||ctx.state!=='running')return false;
 const id=pick();lastRandom=id;upcoming=null;begin(id,'next',go);return true;
};
window.addEventListener('music-song-start',()=>{silence();prepare()});
window.addEventListener('music-profile-changed',silence);
window.addEventListener('music-player-state',e=>{
 // A gap waits at 'ended' and our own pause reports 'paused'. Anything else is the person or the song.
 const fits={next:['ended'],resume:['paused'],null:['paused','ended','idle','stopped','error']};
 if(run&&!fits[run.then].includes(e.detail.state))silence();
 draw();
});

/* ---------- Actions ---------- */
function tapRhythm(id){
 if(!wake())return;
 cfg.rhythm=id;save();
 if(run){
  if(run.id!==id){begin(id,run.then,run.go);return}
  if(!run.then){silence();return}
  return;
 }
 const wasPlaying=songBusy();if(wasPlaying)window.MusicPlayback.pause();
 begin(id,wasPlaying?'resume':null);
}
function tapEffect(id){
 if(!wake())return;
 if(id!=='fill'){E.effects[id](ctx,master,ctx.currentTime+.02);return}
 if(run&&!E.SAMPLES[run.id]){run.fill=true;return}
 // Over a recording the fill stops together with it, so it never runs into the next song.
 let to=master;if(run){to=run.fx;if(!to){to=run.fx=ctx.createGain();to.connect(master)}}
 const sd=60/bpmOf(cfg.rhythm)/4,t=ctx.currentTime+.03;E.fill(ctx,to,t,sd);E.crash(ctx,to,t+sd*16);
}
const current=()=>run?run.id:cfg.rhythm;
const actions={
 wake,tap:id=>{if(choices.includes(id))tapRhythm(id)},effect:id=>{if(id==='fill'||Object.hasOwn(E.effects,id))tapEffect(id)},
 gap:v=>{wake();cfg.gap=!!v;prepare()},random:v=>{cfg.random=!!v;upcoming=null;prepare()},
 fadeIn:v=>{if(E.FADES.some(f=>f[0]===v))cfg.fadeIn=v},fadeOut:v=>{if(E.FADES.some(f=>f[0]===v))cfg.fadeOut=v},
 seconds:v=>{if(!E.LENGTHS.some(l=>l[0]===v))return;cfg.seconds=v;if(run?.then&&!run.ending&&!run.loading){run.endAt=v?ctx.currentTime+v:0;run.limit=v?Date.now()+(v+8)*1000:0}},
 volume:v=>{if(!Number.isFinite(v))return;cfg.volume=Math.min(100,Math.max(0,Math.round(v)));if(master)master.gain.value=level()},
 bpm:v=>{if(!Number.isFinite(v)||E.SAMPLES[current()])return;if(v)cfg.bpm[current()]=Math.round(Math.min(180,Math.max(60,v)));else delete cfg.bpm[current()]}, // 0 = original speed
 // A timed rhythm stops at once. One without a time has no other ending, so it fades out first; a second press skips that.
 go:()=>{
  const r=run;if(!r?.then)return;
  if(cfg.fadeOut&&!cfg.seconds&&!r.loading&&!r.ending&&ctx.state==='running'){fadeOut(r,ctx.currentTime,ctx.currentTime+cfg.fadeOut);r.endAt=r.finishAt}else finish();
 },stop:silence
};
const state=()=>({on:run?current():null,then:run?.then||null,left:run?.endAt?Math.max(.1,run.endAt-ctx.currentTime):0,chosen:cfg.rhythm,gap:cfg.gap,seconds:cfg.seconds,random:cfg.random,volume:cfg.volume,fadeIn:cfg.fadeIn,fadeOut:cfg.fadeOut,bpm:bpmOf(current()),audio:ctx?.state==='running',loading:!!run?.loading,error:sampleError});
function draw(){window.dispatchEvent(new CustomEvent('music-rhythm-state',{detail:state()}))}
window.MusicRhythm=Object.freeze({state,
 do(action,value){if(!Object.hasOwn(actions,action)||document.documentElement.classList.contains('pin-locked'))return;actions[action](value);if(action!=='wake')save();draw()},
});
prepare();
const trial=new URLSearchParams(location.search).get('rhythm')==='1';
// Sound can start only after a tap on this device, and phones may suspend it again.
document.addEventListener('pointerdown',()=>{if(ctx?.state!=='running')wake()},true);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&run&&ctx.state!=='running')ctx.resume().catch(()=>{})});

/* ---------- Buttons on this page (trial address only) ---------- */
function build(){
 const section=document.getElementById('classicRecord'),deck=section?.querySelector('.record-console');if(!trial||!deck||!window.RhythmView)return;
 const root=document.createElement('div');root.id='rhythmPanel';
 root.innerHTML='<div class="rp-head"><strong>จอควบคุมจังหวะ <span class="rp-trial">ทดลอง</span></strong><button type="button" id="rpOpen" aria-controls="rpBody"></button></div><div id="rpBody"></div>';
 deck.before(root);
 const render=window.RhythmView(document.getElementById('rpBody'),window.MusicRhythm.do),open=document.getElementById('rpOpen');
 const fold=()=>{section.classList.toggle('rp-open',cfg.open);document.getElementById('rpBody').hidden=!cfg.open;open.textContent=cfg.open?'ย่อ':'เปิด';open.setAttribute('aria-expanded',String(cfg.open))};
 open.onclick=()=>{cfg.open=!cfg.open;save();fold()};
 window.addEventListener('music-rhythm-state',e=>render(e.detail));fold();draw();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
