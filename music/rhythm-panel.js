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
 bpm:saved.bpm&&typeof saved.bpm==='object'?saved.bpm:{}
};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(cfg))}catch{}};
const bpmOf=k=>{const v=Number(cfg.bpm[k]);return v>=60&&v<=180?v:(E.R[k]?.bpm||E.SAMPLES[k]?.bpm||120)};
const choices=['lukthung',...Object.keys(E.SAMPLES)];
const sampleCache=new Map();
function sampleUrl(id){
 const files=E.SAMPLES[id].files;
 if(files.length===1)return Promise.resolve(files[0]);
 if(!sampleCache.has(id))sampleCache.set(id,Promise.all(files.map(async file=>{
  const response=await fetch(file);if(!response.ok)throw Error('audio '+response.status);
  return response.arrayBuffer();
 })).then(parts=>URL.createObjectURL(new Blob(parts,{type:'audio/mp4'}))).catch(error=>{sampleCache.delete(id);throw error}));
 return sampleCache.get(id);
}

/* ---------- Audio ---------- */
let ctx=null,master=null;
const level=()=>(cfg.volume/100)**1.5*1.1;
// Browsers only allow sound after a tap, so this runs from taps (and once from the first tap on the page).
function wake(){try{if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();master=E.output(ctx,level());ctx.onstatechange=draw}if(ctx.state!=='running')ctx.resume().catch(()=>{});return true}catch{return false}}

/* ---------- Rhythm run ----------
   run.then: 'next' = go to the next song, 'resume' = continue the paused song, null = nothing waits. */
let run=null,lastRandom='',sampleError='';
function sampleFailed(r){
 if(run!==r)return;
 const next=r.then==='next'?r.go:null,resume=r.then==='resume';
 silence();sampleError='เปิดเสียงจังหวะไม่ได้ · แตะอีกครั้ง';draw();
 if(next)next();else if(resume)window.MusicPlayback.play();
}
function begin(id,then,go){
 if(run)silence();
 sampleError='';
 const bus=ctx.createGain();bus.gain.value=E.SAMPLES[id]?.level||1;bus.connect(master);
 const sample=!!E.SAMPLES[id];
 run={id,then,go,bus,next:ctx.currentTime+.08,step:0,bar:0,fill:false,filling:false,ending:false,finishAt:0,
  loading:sample,endAt:!sample&&then&&cfg.seconds?ctx.currentTime+cfg.seconds:0,
  limit:!sample&&then&&cfg.seconds?Date.now()+(cfg.seconds+8)*1000:0};
 const r=run;
 if(!sample){r.timer=setInterval(pump,25);pump();draw();return}
 r.loadTimer=setTimeout(()=>sampleFailed(r),30000);draw();
 sampleUrl(id).then(url=>{
  if(run!==r)return;
  const audio=new Audio(url);audio.preload='auto';audio.loop=true;
  const source=ctx.createMediaElementSource(audio);source.connect(bus);
  r.sample=audio;r.sampleSource=source;
  return audio.play().then(()=>{
   if(run!==r){audio.pause();source.disconnect();return}
   clearTimeout(r.loadTimer);r.loading=false;r.next=ctx.currentTime+.08;
   r.endAt=then&&cfg.seconds?ctx.currentTime+cfg.seconds:0;
   r.limit=then&&cfg.seconds?Date.now()+(cfg.seconds+8)*1000:0;
   r.timer=setInterval(pump,25);pump();draw();
  });
 }).catch(()=>sampleFailed(r));
}
function silence(){const r=run;if(!r)return;run=null;clearInterval(r.timer);clearTimeout(r.loadTimer);r.bus.gain.setTargetAtTime(0,ctx.currentTime,.03);setTimeout(()=>{r.sample?.pause();r.sampleSource?.disconnect();r.bus.disconnect()},300);draw()}
function finish(){
 const r=run;if(!r)return;run=null;clearInterval(r.timer);clearTimeout(r.loadTimer);r.sample?.pause();r.sampleSource?.disconnect();setTimeout(()=>r.bus.disconnect(),2500);
 // Hiding the video means "no music now", so do not bring it back.
 if(r.then&&!window.MusicPlayback.state().videoHidden){if(r.then==='next')r.go();else window.MusicPlayback.play()}
 draw();
}
function pump(){
 const r=run;if(!r)return;
 if(r.finishAt){if(ctx.currentTime>=r.finishAt||Date.now()>r.finishWall)finish();return}
 if(r.limit&&Date.now()>r.limit){finish();return}
 if(ctx.state!=='running')return;
 // Hidden pages get slow timers, so schedule further ahead there.
 const ahead=document.hidden?1.6:.15;
 if(r.next<ctx.currentTime)r.next=ctx.currentTime+.03;
 while(r.next<ctx.currentTime+ahead){
  const sd=60/bpmOf(r.id)/4;
  if(r.step===0){
   if(r.ending&&r.filling){E.crash(ctx,r.bus,r.next);r.finishAt=r.next;r.finishWall=Date.now()+(r.next-ctx.currentTime)*1000+1500;return}
   if(r.filling){r.filling=false;E.crash(ctx,r.bus,r.next)}
   if(r.switchTo){r.id=r.switchTo;r.switchTo=null;r.bar=0;draw()}
   if(r.endAt&&r.next+sd*16>=r.endAt-sd*8)r.ending=true;
   if(r.fill||r.ending){r.fill=false;r.filling=true;E.fill(ctx,r.bus,r.next,sd)}
  }
  if(!r.filling&&!E.SAMPLES[r.id])E.step(ctx,r.bus,r.id,r.bar,r.step,r.next);
  r.next+=sd;if(++r.step===16){r.step=0;r.bar++}
 }
}

/* ---------- Links to the player ---------- */
const songBusy=()=>['playing','buffering','loading'].includes(window.MusicPlayback.state().state);
function pick(){if(!cfg.random)return cfg.rhythm;const all=choices.filter(k=>k!==lastRandom);return lastRandom=all[Math.floor(Math.random()*all.length)]}
// Called by index.html when a song ends. true = this screen will call go() itself.
window.MusicBetweenSongs=go=>{
 if(!cfg.gap||!ctx||ctx.state!=='running')return false;
 begin(pick(),'next',go);return true;
};
window.addEventListener('music-song-start',silence);
window.addEventListener('music-profile-changed',silence);
window.addEventListener('music-player-state',e=>{
 // Our own pause reports 'paused', and a gap starts at 'ended'. Anything else is the person or the song.
 if(run&&!['paused','ended'].includes(e.detail.state)&&!(run.then===null&&['idle','stopped','error'].includes(e.detail.state)))silence();
 draw();
});

/* ---------- Actions ---------- */
function tapRhythm(id){
 if(!wake())return;
 cfg.rhythm=id;save();
 if(run){
  if((run.switchTo||run.id)!==id&&(E.SAMPLES[id]||E.SAMPLES[run.id])){const then=run.then,go=run.go;silence();begin(id,then,go);return}
  if((run.switchTo||run.id)!==id){run.switchTo=id===run.id?null:id;draw();return}
  if(!run.then){silence();return}
  return;
 }
 const wasPlaying=songBusy();if(wasPlaying)window.MusicPlayback.pause();
 begin(id,wasPlaying?'resume':null);
}
function tapEffect(id){
 if(!wake())return;
 if(id!=='fill'){E.effects[id](ctx,master,ctx.currentTime+.02);return}
 if(run){run.fill=true;return}
 const sd=60/bpmOf(cfg.rhythm)/4,t=ctx.currentTime+.03;E.fill(ctx,master,t,sd);E.crash(ctx,master,t+sd*16);
}
const current=()=>run?run.switchTo||run.id:cfg.rhythm;
const actions={
 wake,tap:id=>{if(choices.includes(id))tapRhythm(id)},effect:id=>{if(id==='fill'||Object.hasOwn(E.effects,id))tapEffect(id)},
 gap:v=>{wake();cfg.gap=!!v},random:v=>{cfg.random=!!v},
 seconds:v=>{if(!E.LENGTHS.some(l=>l[0]===v))return;cfg.seconds=v;if(run?.then&&!run.ending){run.endAt=v?ctx.currentTime+v:0;run.limit=v?Date.now()+(v+8)*1000:0}},
 volume:v=>{if(!Number.isFinite(v))return;cfg.volume=Math.min(100,Math.max(0,Math.round(v)));if(master)master.gain.value=level()},
 bpm:v=>{if(!Number.isFinite(v)||E.SAMPLES[current()])return;if(v)cfg.bpm[current()]=Math.round(Math.min(180,Math.max(60,v)));else delete cfg.bpm[current()]}, // 0 = original speed
 go:()=>{if(run?.then)finish()},stop:silence
};
const state=()=>({on:run?current():null,then:run?.then||null,left:run?.endAt?Math.max(.1,run.endAt-ctx.currentTime):0,chosen:cfg.rhythm,gap:cfg.gap,seconds:cfg.seconds,random:cfg.random,volume:cfg.volume,bpm:bpmOf(current()),audio:ctx?.state==='running',loading:!!run?.loading,error:sampleError});
function draw(){window.dispatchEvent(new CustomEvent('music-rhythm-state',{detail:state()}))}
window.MusicRhythm=Object.freeze({state,
 do(action,value){if(!Object.hasOwn(actions,action)||document.documentElement.classList.contains('pin-locked'))return;actions[action](value);if(action!=='wake')save();draw()},
});
if(cfg.gap&&E.SAMPLES[cfg.rhythm])sampleUrl(cfg.rhythm).catch(()=>{});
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
