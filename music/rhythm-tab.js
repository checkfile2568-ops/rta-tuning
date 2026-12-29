/* The "จังหวะ" tab beside คลังเพลง / Playlist: the rhythm buttons on this device, no second phone needed.
   Also the only loader of the rhythm files (remote-host.js uses it too), so they are never loaded twice.
   Nothing is downloaded until the tab, the phone remote or a saved "คั่นจังหวะ" setting needs it. */
(()=>{'use strict';
const V='?v=20261229-rhythm2',tab=document.querySelector('[data-music-menu="rhythm"]'),nav=tab.parentElement,note=document.getElementById('rhythmTabNote');
const add=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src+V;s.onload=ok;s.onerror=()=>{s.remove();no(Error('load'))};document.head.append(s)});
let loading=null,render=null;
window.loadMusicRhythm=()=>loading||=(async()=>{
 if(!window.RhythmEngine)await add('rhythm-engine.js');
 if(!window.MusicRhythm)await add('rhythm-panel.js');
})().catch(e=>{loading=null;throw e});

async function open(){
 if(render)return;
 note.hidden=false;note.textContent='กำลังเปิดจังหวะ…';
 try{
  if(!document.getElementById('rhythmStyle')){const l=document.createElement('link');l.id='rhythmStyle';l.rel='stylesheet';l.href='rhythm-panel.css'+V;document.head.append(l)}
  await window.loadMusicRhythm();if(!window.RhythmView)await add('rhythm-view.js');
  if(render)return;
  render=window.RhythmView(document.getElementById('rpBody'),window.MusicRhythm.do);
  window.addEventListener('music-rhythm-state',e=>render(e.detail));render(window.MusicRhythm.state());
  note.hidden=true;document.getElementById('rhythmPanel').hidden=false;
 }catch{note.textContent='เปิดจังหวะไม่สำเร็จ · ตรวจสอบอินเทอร์เน็ต แล้วแตะแท็บจังหวะอีกครั้ง'}
}
window.openMusicRhythm=open;

// ?rhythm=1 already shows the same buttons above the player.
if(new URLSearchParams(location.search).get('rhythm')==='1'){tab.hidden=true;document.getElementById('rhythmPanel').remove()}
// A saved "คั่นจังหวะก่อนขึ้นเพลงใหม่" keeps working after a reload without opening the tab.
else window.addEventListener('music-session',e=>{
 if(!e.detail.signedIn)return;
 try{if(JSON.parse(localStorage.getItem('music-rhythm-panel-v1'))?.gap===true)window.loadMusicRhythm().catch(()=>{})}catch{}
});

/* ---------- Sliding menu strip ---------- */
const edges=()=>{const max=nav.scrollWidth-nav.clientWidth;nav.classList.toggle('more-left',nav.scrollLeft>4);nav.classList.toggle('more-right',max-nav.scrollLeft>4)};
nav.addEventListener('scroll',edges,{passive:true});new ResizeObserver(edges).observe(nav);
nav.addEventListener('click',e=>{
 const t=e.target.closest('.music-menu-tab');if(!t||nav.scrollWidth<=nav.clientWidth)return;
 nav.scrollTo({left:t.offsetLeft-nav.offsetLeft-(nav.clientWidth-t.offsetWidth)/2,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
});
edges();
})();
