/* Rhythm control screen (trial). Loaded only by index.html?rhythm=1 — see README "Rhythm control screen".
   A rhythm never plays on top of a song: a pad pauses the song first, and any song start stops the rhythm.
   YouTube audio is not read, mixed or changed; this file only calls play/pause and waits between songs. */
(()=>{'use strict';
const KEY='music-rhythm-panel-v1',E=window.RhythmEngine;
const LENGTHS=[[8,'8 วินาที'],[15,'15 วินาที'],[30,'30 วินาที'],[60,'1 นาที'],[120,'2 นาที'],[180,'3 นาที'],[300,'5 นาที'],[0,'จนกว่าจะกดเล่นต่อ']];
const saved=(()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return {}}})();
const cfg={
 gap:saved.gap===true,random:saved.random===true,open:saved.open!==false,
 rhythm:E.R[saved.rhythm]?saved.rhythm:'samcha',
 seconds:LENGTHS.some(l=>l[0]===saved.seconds)?saved.seconds:15,
 volume:Number.isFinite(saved.volume)?Math.min(100,Math.max(0,saved.volume)):75,
 bpm:saved.bpm&&typeof saved.bpm==='object'?saved.bpm:{}
};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(cfg))}catch{}};
const bpmOf=k=>{const v=Number(cfg.bpm[k]);return v>=60&&v<=180?v:E.R[k].bpm};

/* ---------- Audio ---------- */
let ctx=null,master=null;
const level=()=>(cfg.volume/100)**1.5*1.1;
// Browsers only allow sound after a tap, so this runs from taps (and once from the first tap on the page).
function wake(){try{if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();master=E.output(ctx,level())}if(ctx.state!=='running')ctx.resume().catch(()=>{});return true}catch{return false}}

/* ---------- Rhythm run ----------
   run.then: 'next' = go to the next song, 'resume' = continue the paused song, null = nothing waits. */
let run=null,lastRandom='';
function begin(id,then,go){
 if(run)silence();
 const bus=ctx.createGain();bus.connect(master);
 run={id,then,go,bus,next:ctx.currentTime+.08,step:0,bar:0,fill:false,filling:false,ending:false,finishAt:0,
  endAt:then&&cfg.seconds?ctx.currentTime+cfg.seconds:0,
  // Real-time limit: if the phone suspends audio (a call, another app), the next song must still start.
  limit:then&&cfg.seconds?Date.now()+(cfg.seconds+8)*1000:0};
 run.timer=setInterval(pump,25);pump();draw();
}
function silence(){const r=run;if(!r)return;run=null;clearInterval(r.timer);r.bus.gain.setTargetAtTime(0,ctx.currentTime,.03);setTimeout(()=>r.bus.disconnect(),300);draw()}
function finish(){
 const r=run;if(!r)return;run=null;clearInterval(r.timer);setTimeout(()=>r.bus.disconnect(),2500);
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
  if(!r.filling)E.step(ctx,r.bus,r.id,r.bar,r.step,r.next);
  r.next+=sd;if(++r.step===16){r.step=0;r.bar++}
 }
 tick();
}

/* ---------- Links to the player ---------- */
const songBusy=()=>['playing','buffering','loading'].includes(window.MusicPlayback.state().state);
function pick(){
 if(!cfg.random)return cfg.rhythm;
 const all=Object.keys(E.R).filter(k=>k!==lastRandom);return lastRandom=all[Math.floor(Math.random()*all.length)];
}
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
let taps=[];
function tapTempo(){
 const now=performance.now();if(taps.length&&now-taps[taps.length-1]>2000)taps=[];
 taps.push(now);if(taps.length>8)taps.shift();
 if(taps.length<4){$('rpTap').textContent='เคาะอีก '+(4-taps.length);return}
 $('rpTap').textContent='เคาะจังหวะ';setBpm(60000*(taps.length-1)/(taps[taps.length-1]-taps[0]));
}
const current=()=>run?run.id:cfg.rhythm;
function setBpm(v){cfg.bpm[current()]=Math.round(Math.min(180,Math.max(60,v)));save();draw()}

/* ---------- Screen ---------- */
const $=id=>document.getElementById(id);
let root=null,section=null;
function build(){
 section=$('classicRecord');const deck=section?.querySelector('.record-console');if(!deck)return;
 root=document.createElement('div');root.id='rhythmPanel';
 root.innerHTML='<div class="rp-head"><strong>จอควบคุมจังหวะ <span class="rp-trial">ทดลอง</span></strong><button type="button" id="rpOpen" aria-controls="rpBody"></button></div>'+
 '<div id="rpBody"><div class="rp-gap"><button type="button" id="rpGap" role="switch"><i aria-hidden="true"></i><span>คั่นจังหวะก่อนขึ้นเพลงใหม่</span></button>'+
 '<label class="rp-field"><span>เล่นจังหวะนาน</span><select id="rpSeconds"></select></label></div>'+
 '<div class="rp-pads" id="rpRhythms" role="group" aria-label="จังหวะ"></div>'+
 '<p id="rpStatus" role="status"></p>'+
 '<div class="rp-now" id="rpNow"><button type="button" id="rpGo"></button><button type="button" id="rpStop">หยุดเสียง</button></div>'+
 '<div class="rp-pads rp-fx" id="rpFx" role="group" aria-label="เสียงพิเศษ"></div>'+
 '<details class="rp-more"><summary>ปรับความเร็วและเสียง</summary>'+
 '<div class="rp-tempo"><button type="button" id="rpSlow" aria-label="ช้าลง">−</button><output id="rpBpm"></output><button type="button" id="rpFast" aria-label="เร็วขึ้น">+</button><button type="button" id="rpTap">เคาะจังหวะ</button><button type="button" id="rpReset">ค่าเดิม</button></div>'+
 '<label class="rp-field"><span>ความดังจังหวะ</span><input type="range" id="rpVolume" min="0" max="100"></label>'+
 '<label class="rp-check"><input type="checkbox" id="rpRandom"><span>สุ่มจังหวะใหม่ทุกครั้งที่คั่นเพลง</span></label></details></div>';
 deck.before(root);
 for(const [id,r] of Object.entries(E.R)){const b=document.createElement('button');b.type='button';b.className='rp-rhythm';b.dataset.id=id;b.style.setProperty('--pad',r.color);b.textContent=r.name;b.onclick=()=>tapRhythm(id);$('rpRhythms').append(b)}
 for(const [id,name] of [['ching','ฉิ่ง'],['chap','ฉาบ'],['clap','ปรบมือ'],['hey','เฮ!'],['horn','แตร'],['laser','เลเซอร์'],['rocket','จรวด'],['fill','ลูกส่ง']]){const b=document.createElement('button');b.type='button';b.dataset.fx=id;b.textContent=name;b.onclick=()=>tapEffect(id);$('rpFx').append(b)}
 for(const [v,t] of LENGTHS){const o=document.createElement('option');o.value=v;o.textContent=t;$('rpSeconds').append(o)}
 $('rpSeconds').value=cfg.seconds;$('rpVolume').value=cfg.volume;$('rpRandom').checked=cfg.random;
 $('rpOpen').onclick=()=>{cfg.open=!cfg.open;save();draw()};
 $('rpGap').onclick=()=>{wake();cfg.gap=!cfg.gap;save();draw()};
 $('rpSeconds').onchange=e=>{cfg.seconds=Number(e.target.value);save();if(run?.then&&!run.ending){run.endAt=cfg.seconds?ctx.currentTime+cfg.seconds:0;run.limit=cfg.seconds?Date.now()+(cfg.seconds+8)*1000:0}draw()};
 $('rpGo').onclick=()=>{if(run?.then)finish()};
 $('rpStop').onclick=()=>silence();
 $('rpSlow').onclick=()=>setBpm(bpmOf(current())-2);$('rpFast').onclick=()=>setBpm(bpmOf(current())+2);
 $('rpReset').onclick=()=>{delete cfg.bpm[current()];save();draw()};$('rpTap').onclick=tapTempo;
 $('rpVolume').oninput=e=>{cfg.volume=Number(e.target.value);if(master)master.gain.value=level()};$('rpVolume').onchange=save;
 $('rpRandom').onchange=e=>{cfg.random=e.target.checked;save();draw()};
 document.addEventListener('pointerdown',wake,{once:true,capture:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&run&&ctx.state!=='running')ctx.resume().catch(()=>{})});
 draw();
}
function draw(){
 if(!root)return;
 section.classList.toggle('rp-open',cfg.open);$('rpBody').hidden=!cfg.open;
 $('rpOpen').textContent=cfg.open?'ย่อ':'เปิด';$('rpOpen').setAttribute('aria-expanded',String(cfg.open));
 $('rpGap').setAttribute('aria-checked',String(cfg.gap));
 const on=run&&(run.switchTo||run.id);
 for(const b of $('rpRhythms').children){b.setAttribute('aria-pressed',String(b.dataset.id===on));b.classList.toggle('is-chosen',!run&&!cfg.random&&b.dataset.id===cfg.rhythm)}
 $('rpBpm').textContent=E.R[current()].name+' '+bpmOf(current())+' BPM';
 // Always in place (disabled when idle) so the pads never move under a finger.
 $('rpStop').disabled=!run;$('rpGo').disabled=!run?.then;$('rpGo').textContent=run?.then==='next'?'ขึ้นเพลงใหม่เลย':'เล่นเพลงต่อเลย';
 const chosen=cfg.random?'จังหวะแบบสุ่ม':E.R[cfg.rhythm].name;
 $('rpStatus').textContent=run?(E.R[on].name+(run.then==='next'?' · แล้วขึ้นเพลงใหม่':run.then==='resume'?' · พักเพลงไว้ แล้วเล่นต่อ':' · แตะซ้ำเพื่อหยุด')):cfg.gap?'เพลงจบแล้วจะคั่นด้วย'+(cfg.random?'':' ')+chosen:'แตะจังหวะเพื่อเริ่ม';
 lastLeft=null;tick();
}
let lastLeft=null;
// The countdown sits on the button, outside the live status, so screen readers are not interrupted every second.
function tick(){
 if(!root||!run?.then)return;
 const left=run.endAt?Math.max(0,Math.ceil(run.endAt-ctx.currentTime)):null;if(left===lastLeft)return;lastLeft=left;
 $('rpGo').textContent=(run.then==='next'?'ขึ้นเพลงใหม่เลย':'เล่นเพลงต่อเลย')+(left===null?'':' ('+Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+')');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
