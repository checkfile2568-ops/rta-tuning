/* The rhythm buttons, drawn the same way on the main page (?rhythm=1) and on the phone remote.
   RhythmView(root, send) builds the screen and returns render(state). It plays nothing itself: every tap is send(action, value). */
window.RhythmView=(root,send)=>{'use strict';
const E=window.RhythmEngine,$=s=>root.querySelector(s);let state=null,endsAt=0;
root.innerHTML='<div class="rp-gap"><button type="button" id="rpGap" role="switch"><i aria-hidden="true"></i><span>คั่นจังหวะก่อนขึ้นเพลงใหม่</span></button>'+
 '<label class="rp-field"><span>เล่นจังหวะนาน</span><select id="rpSeconds"></select></label>'+
 '<div class="rp-fades"><label><span>เฟดอิน · ค่อยดังขึ้น</span><select id="rpFadeIn"></select></label><label><span>เฟดเอาต์ · ค่อยเบาลง</span><select id="rpFadeOut"></select></label></div></div>'+
 '<div class="rp-pads" id="rpRhythms" role="group" aria-label="จังหวะ"></div>'+
 '<p id="rpStatus" role="status"></p>'+
 '<div class="rp-now"><button type="button" id="rpGo"></button><button type="button" id="rpStop">หยุดเสียง</button></div>'+
 '<div class="rp-pads rp-fx" id="rpFx" role="group" aria-label="เสียงพิเศษ"></div>'+
 '<details class="rp-more"><summary>ปรับความเร็วและเสียง</summary>'+
 '<div class="rp-tempo"><button type="button" id="rpSlow" aria-label="ช้าลง">−</button><output id="rpBpm"></output><button type="button" id="rpFast" aria-label="เร็วขึ้น">+</button><button type="button" id="rpTap">เคาะจังหวะ</button><button type="button" id="rpReset">ค่าเดิม</button></div>'+
 '<label class="rp-field"><span>ความดังจังหวะ</span><input type="range" id="rpVolume" min="0" max="100"></label>'+
 '<label class="rp-check"><input type="checkbox" id="rpRandom"><span>สุ่มจังหวะใหม่ทุกครั้งที่คั่นเพลง</span></label></details>';
for(const [id,r] of [['lukthung',E.R.lukthung],...Object.entries(E.SAMPLES)]){const b=document.createElement('button');b.type='button';b.className='rp-rhythm';b.dataset.id=id;b.style.setProperty('--pad',r.color);b.textContent=r.name;b.onclick=()=>send('tap',id);$('#rpRhythms').append(b)}
for(const [id,name] of E.EFFECT_NAMES){const b=document.createElement('button');b.type='button';b.dataset.fx=id;b.textContent=name;b.onclick=()=>send('effect',id);$('#rpFx').append(b)}
for(const [id,list] of [['#rpSeconds',E.LENGTHS],['#rpFadeIn',E.FADES],['#rpFadeOut',E.FADES]])for(const [v,t] of list){const o=document.createElement('option');o.value=v;o.textContent=t;$(id).append(o)}
$('#rpGap').onclick=()=>send('gap',!state?.gap);
$('#rpSeconds').onchange=e=>send('seconds',Number(e.target.value));
$('#rpFadeIn').onchange=e=>send('fadeIn',Number(e.target.value));$('#rpFadeOut').onchange=e=>send('fadeOut',Number(e.target.value));
$('#rpGo').onclick=()=>send('go');$('#rpStop').onclick=()=>send('stop');
$('#rpSlow').onclick=()=>state&&send('bpm',state.bpm-2);$('#rpFast').onclick=()=>state&&send('bpm',state.bpm+2);$('#rpReset').onclick=()=>send('bpm',0);
let volumeTimer=0,volumeHeld=0;
$('#rpVolume').oninput=e=>{volumeHeld=Date.now()+900;const v=Number(e.target.value);clearTimeout(volumeTimer);volumeTimer=setTimeout(()=>send('volume',v),90)};
$('#rpRandom').onchange=e=>send('random',e.target.checked);
let taps=[];
$('#rpTap').onclick=()=>{
 const now=performance.now();if(taps.length&&now-taps[taps.length-1]>2000)taps=[];
 taps.push(now);if(taps.length>8)taps.shift();
 if(taps.length<4){$('#rpTap').textContent='เคาะอีก '+(4-taps.length);return}
 $('#rpTap').textContent='เคาะจังหวะ';send('bpm',60000*(taps.length-1)/(taps[taps.length-1]-taps[0]));
};
// The countdown sits on the button, outside the live status, so screen readers are not interrupted every second.
function count(){
 if(!state)return;const label=state.then==='next'?'ขึ้นเพลงใหม่เลย':'เล่นเพลงต่อเลย';
 const left=state.then&&endsAt?Math.max(0,Math.ceil((endsAt-Date.now())/1000)):null;
 const text=label+(left===null?'':' ('+Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+')');
 if($('#rpGo').textContent!==text)$('#rpGo').textContent=text;
}
setInterval(count,250);
return next=>{
 state=next;endsAt=state.left?Date.now()+state.left*1000:0;
 $('#rpGap').setAttribute('aria-checked',String(state.gap));$('#rpSeconds').value=state.seconds;$('#rpFadeIn').value=state.fadeIn;$('#rpFadeOut').value=state.fadeOut;$('#rpRandom').checked=state.random;
 if(Date.now()>volumeHeld)$('#rpVolume').value=state.volume;
 for(const b of $('#rpRhythms').children){b.setAttribute('aria-pressed',String(b.dataset.id===state.on));b.classList.toggle('is-chosen',!state.on&&!state.random&&b.dataset.id===state.chosen)}
 const name=k=>E.R[k]?.name||E.SAMPLES[k]?.name||'';
 const recorded=!!E.SAMPLES[state.on||state.chosen];
 $('#rpBpm').textContent=name(state.on||state.chosen)+(recorded?' · เสียงต้นฉบับ':' '+state.bpm+' BPM');
 for(const id of ['rpSlow','rpFast','rpTap','rpReset'])$('#'+id).disabled=recorded;
 // Always in place (disabled when idle) so the pads never move under a finger.
 $('#rpStop').disabled=!state.on;$('#rpGo').disabled=!state.then;
 const text=state.loading?'กำลังโหลดไฟล์เสียง…':state.error|| (state.on?name(state.on)+(state.then==='next'?' · แล้วขึ้นเพลงใหม่':state.then==='resume'?' · พักเพลงไว้ แล้วเล่นต่อ':' · แตะซ้ำเพื่อหยุด')
  :state.gap?'เพลงจบแล้วจะคั่นด้วย'+(state.random?'จังหวะแบบสุ่ม':' '+name(state.chosen)):'แตะจังหวะเพื่อเริ่ม');
 if($('#rpStatus').textContent!==text)$('#rpStatus').textContent=text;
 count();
};
};
