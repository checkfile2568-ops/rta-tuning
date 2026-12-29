/* Rhythms and effects for the rhythm control screen. R is synthesised with Web Audio; SAMPLES are recorded files in rhythm-audio/ (level = loudness, start = seconds of silence to skip).
   16 steps = one 4/4 bar. A pattern is a string (x loud, o medium, - soft, . silent) or a list of [step, note, volume].
   Patterns are our own approximations of the styles; edit bpm/bars here to correct one. */
window.RhythmEngine=(()=>{'use strict';
const S=s=>[...s.replace(/\s/g,'')].map((c,i)=>c==='.'?null:[i,c==='x'?1:c==='o'?.55:.3]).filter(Boolean); // x loud, o medium, - soft
// Each bar: {inst: pattern | [[step,note,vol]...]}
const R={
 samcha:{name:'สามช่า',color:'#2f7d38',bpm:128,bars:[
  {kick:S('x.....o.x.....o.'),snare:S('....o.......o.o.'),hat:S('o.-.o.-.o.-.o.-.'),bell:S('x...o...x...o...'),guiro:S('x...o.o.x...o.o.'),conga:[[0,'m',.4],[2,'m',.3],[4,'s',.9],[6,'m',.3],[8,'m',.4],[10,'m',.3],[12,'o',1],[14,'o',1]],bass:[[0,45,1],[6,52,.8],[8,57,.9],[12,52,.8],[14,55,.7]]},
  {kick:S('x.....o.x.....o.'),snare:S('....o.......o.o.'),hat:S('o.-.o.-.o.-.o.-.'),bell:S('x...o...x...o...'),guiro:S('x...o.o.x...o.o.'),conga:[[0,'m',.4],[2,'m',.3],[4,'s',.9],[6,'m',.3],[8,'l',.8],[10,'l',.6],[12,'o',1],[14,'o',1]],bass:[[0,50,1],[6,57,.8],[8,52,.9],[12,55,.8],[14,52,.7]]}]},
 morlam:{name:'หมอลำ',color:'#bd3540',bpm:136,bars:[
  {kick:S('x..o..x.x..o..x.'),snare:S('....x..-....x..-'),hat:S('..x...x...x...x.'),ching:S('o...x...o...x...'),bass:[[0,45,1],[3,45,.6],[6,48,.8],[8,50,.9],[11,48,.7],[14,43,.8]],phin:[[0,69,1],[2,72,.8],[3,74,.7],[4,76,1],[6,74,.8],[8,72,.9],[10,69,.8],[11,72,.7],[12,74,1],[14,72,.7],[15,69,.6]]},
  {kick:S('x..o..x.x..o..x.'),snare:S('....x..-....x.oo'),hat:S('..x...x...x...x.'),ching:S('o...x...o...x...'),bass:[[0,45,1],[3,45,.6],[6,48,.8],[8,43,.9],[11,43,.7],[14,43,.8]],phin:[[0,76,1],[2,79,.8],[3,76,.7],[4,74,1],[6,72,.8],[8,74,.9],[10,72,.7],[11,69,.8],[12,67,.9],[14,69,1]]}]},
 ramwong:{name:'รำวง',color:'#8a5a1c',bpm:104,bars:[
  {tone:[[0,'pa',1],[4,'ton',1],[8,'pa',.9],[10,'ton',.8],[12,'ton',1]],ching:[[0,'chap',.9],[8,'ching',.9]],shaker:S('o.-.o.-.o.-.o.-.'),clap:S('........-.......'),bass:[[0,48,.9],[8,43,.8],[12,45,.7]]},
  {tone:[[0,'pa',1],[4,'ton',1],[7,'pa',.5],[8,'pa',.9],[10,'ton',.8],[12,'ton',1],[14,'ton',.6]],ching:[[0,'chap',.9],[8,'ching',.9]],shaker:S('o.-.o.-.o.-.o.-.'),bass:[[0,43,.9],[8,45,.8],[12,47,.7]]}]},
 klongyao:{name:'กลองยาว',color:'#b3560f',bpm:112,bars:[
  {boom:[[0,'b',1],[3,'p',.7],[4,'p',.9],[6,'b',.8],[8,'b',1],[10,'p',.8],[12,'p',1],[14,'p',.6]],cym:[[4,'c',.6],[12,'c',.8]],ching:[[0,'chap',.6],[8,'ching',.8]],clap:S('....-.......o...')},
  {boom:[[0,'b',1],[3,'p',.7],[4,'p',.9],[6,'b',.8],[8,'p',.9],[9,'p',.6],[10,'p',.9],[12,'b',1],[14,'b',.8]],cym:[[4,'c',.6],[10,'c',.5],[12,'c',.8]],ching:[[0,'chap',.6],[8,'ching',.8]],clap:S('....-.......o...')}]},
 disco:{name:'ดิสโก้',color:'#1f6f9c',bpm:124,bars:[
  {kick:S('x...x...x...x...'),clap:S('....x.......x...'),hat:S('o.-o..-oo.-o..-o'),ohat:S('..x...x...x...x.'),bass:[[0,45,.9],[2,57,.7],[4,45,.9],[6,57,.7],[8,45,.9],[10,57,.7],[12,43,.9],[14,55,.7]]},
  {kick:S('x...x...x...x...'),clap:S('....x.......x..-'),hat:S('o.-o..-oo.-o..-o'),ohat:S('..x...x...x...x.'),bass:[[0,41,.9],[2,53,.7],[4,41,.9],[6,53,.7],[8,43,.9],[10,55,.7],[12,43,.9],[14,55,.7]]}]},
 lukthung:{name:'ลูกทุ่งช้า',color:'#6a4bb0',bpm:88,bars:[
  {kick:S('x.......x.o.....'),snare:S('....o.......o...'),shaker:S('x.o-o.o.x.o-o.o.'),conga:[[0,'m',.5],[4,'s',.7],[6,'m',.4],[8,'m',.5],[12,'o',.9],[14,'o',.7]],ching:[[8,'ching',.4]],bass:[[0,48,1],[6,48,.5],[8,55,.8],[12,52,.8]]},
  {kick:S('x.......x.o.....'),snare:S('....o.......o...'),shaker:S('x.o-o.o.x.o-o.o.'),conga:[[0,'m',.5],[4,'s',.7],[6,'m',.4],[8,'l',.7],[12,'o',.9],[14,'o',.7]],ching:[[8,'ching',.4]],bass:[[0,45,1],[6,45,.5],[8,43,.8],[12,47,.8]]}]}
};
const SAMPLES={
 newrhythm:{name:'จังหวะใหม่',color:'#294a79',bpm:120,level:.95,start:1.94,file:'rhythm-audio/new-rhythm.m4a'},
 lumzing:{name:'ลำซิ่ง',color:'#a33750',bpm:120,level:1.8,start:1.26,file:'rhythm-audio/lum-zing.m4a'},
 ramwongfile:{name:'รำวง',color:'#947027',bpm:100,level:.5,start:1.45,file:'rhythm-audio/ramwong.m4a'},
 laehae:{name:'ลายแห่',color:'#236f72',bpm:120,level:.5,start:.3,file:'rhythm-audio/lae-hae.m4a'}
};
const nb=new WeakMap();
const noise=c=>{let b=nb.get(c);if(!b){b=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;nb.set(c,b)}return b};
const hz=m=>440*2**((m-69)/12);
const env=(c,o,t,v,a,d)=>{const g=c.createGain();v=Math.max(v,.0002);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d);g.connect(o);return g};
const fl=(c,o,type,f,q=.7)=>{const b=c.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.connect(o);return b};
const nz=(c,o,t,d)=>{const s=c.createBufferSource();s.buffer=noise(c);s.loop=true;s.connect(o);s.start(t,Math.random()*1.5);s.stop(t+d+.03)};
const os=(c,o,type,f,t,d,to,td)=>{const s=c.createOscillator();s.type=type;s.frequency.setValueAtTime(f,t);if(to)s.frequency.exponentialRampToValueAtTime(to,t+td);s.connect(o);s.start(t);s.stop(t+d+.03);return s};
const skin=(c,o,t,v,f,d,bend=1.5,slap=.25)=>{os(c,env(c,o,t,v,.002,d),'sine',f*bend,t,d,f,.05);os(c,env(c,o,t,v*.3,.002,d*.5),'triangle',f*1.6*bend,t,d*.5,f*1.6,.04);if(slap)nz(c,fl(c,env(c,o,t,v*slap,.001,.03),'bandpass',f*9,1),t,.03)};
const metal=(c,o,t,v,fs,d)=>fs.forEach((f,i)=>os(c,env(c,o,t,v/(1+i*.6),.001,d/(1+i*.35)),'sine',f,t,d));
const I={
 kick:(c,o,t,v)=>{os(c,env(c,o,t,v*.95,.002,.26),'sine',150,t,.26,48,.09);nz(c,fl(c,env(c,o,t,v*.2,.001,.015),'lowpass',3000),t,.015)},
 snare:(c,o,t,v)=>{nz(c,fl(c,env(c,o,t,v*.5,.001,.14),'highpass',1500),t,.14);os(c,env(c,o,t,v*.35,.001,.09),'triangle',240,t,.09,170,.05)},
 hat:(c,o,t,v)=>nz(c,fl(c,env(c,o,t,v*.24,.001,.04),'highpass',8000),t,.04),
 ohat:(c,o,t,v)=>nz(c,fl(c,env(c,o,t,v*.2,.002,.2),'highpass',7000),t,.2),
 clap:(c,o,t,v)=>[0,.011,.023].forEach((d,i)=>nz(c,fl(c,env(c,o,t+d,v*.42,.001,i==2?.14:.012),'bandpass',1300,1.1),t+d,i==2?.14:.012)),
 bell:(c,o,t,v)=>{const b=fl(c,env(c,o,t,v*.2,.001,.16),'bandpass',1500,1.5);os(c,b,'square',562,t,.16);os(c,b,'square',845,t,.16)},
 guiro:(c,o,t,v)=>{const n=v>.8?9:4;for(let i=0;i<n;i++)nz(c,fl(c,env(c,o,t+i*.013,v*.13,.001,.008),'bandpass',3800,2),t+i*.013,.008)},
 shaker:(c,o,t,v)=>nz(c,fl(c,env(c,o,t,v*.17,.012,.05),'bandpass',6500,.9),t,.065),
 conga:(c,o,t,v,k)=>k=='o'?skin(c,o,t,v*.6,285,.24):k=='l'?skin(c,o,t,v*.6,195,.28):k=='s'?(skin(c,o,t,v*.3,340,.05,1.3,1.4)):skin(c,o,t,v*.3,240,.05,1.2,.4),
 ching:(c,o,t,v,k)=>metal(c,o,t,v*.13,[2790,2812,5960,8420],k=='chap'?.07:1.1),
 cym:(c,o,t,v)=>{nz(c,fl(c,env(c,o,t,v*.24,.002,.3),'highpass',4200),t,.3);metal(c,o,t,v*.03,[3170,4410,6230],.25)},
 tone:(c,o,t,v,k)=>k=='pa'?skin(c,o,t,v*.45,390,.06,1.4,1.3):skin(c,o,t,v*.85,142,.42,1.35,.1),
 boom:(c,o,t,v,k)=>k=='b'?skin(c,o,t,v*.95,92,.5,1.5,.1):skin(c,o,t,v*.5,310,.08,1.5,1.4),
 bass:(c,o,t,v,m)=>{const e=env(c,o,t,v*.42,.006,.24),f=fl(c,e,'lowpass',620,2);os(c,f,'triangle',hz(m-12),t,.25);os(c,f,'sawtooth',hz(m-12),t,.25)},
 phin:(c,o,t,v,m)=>{const e=env(c,o,t,v*.15,.002,.22),f=fl(c,e,'lowpass',3600,3);f.frequency.setValueAtTime(5200,t);f.frequency.exponentialRampToValueAtTime(900,t+.2);os(c,f,'sawtooth',hz(m),t,.23);os(c,f,'square',hz(m)*1.004,t,.23)},
 tom:(c,o,t,v,f)=>skin(c,o,t,v*.7,f,.22,1.5,.3)
};
const crash=(c,o,t)=>{nz(c,fl(c,env(c,o,t,.3,.002,1.5),'highpass',4000),t,1.5);I.kick(c,o,t,1)};
function step(c,o,id,bar,i,t){const b=R[id].bars[bar%R[id].bars.length];for(const k in b){for(const h of b[k])if(h[0]===i)typeof h[1]==='number'&&h.length===2?I[k](c,o,t,h[1]):I[k](c,o,t,h[2],h[1])}}
function fill(c,o,t,sd){[[0,280],[2,280],[3,280],[4,220],[6,220],[7,220],[8,170],[10,170],[12,120],[13,120],[14,120],[15,120]].forEach(([i,f],n)=>I.tom(c,o,t+i*sd,.65+n*.03,f));[0,4,8,12].forEach(i=>I.kick(c,o,t+i*sd,.7))}
function output(c,vol){const g=c.createGain(),l=c.createDynamicsCompressor();g.gain.value=vol;l.threshold.value=-10;l.ratio.value=12;l.attack.value=.002;l.release.value=.12;const m=c.createGain();m.gain.value=.66;g.connect(l).connect(m).connect(c.destination);return g}
// One-shot effects: (context, output, time)
const slide=(c,o,type,f,t,d,to,v,a=.01)=>os(c,env(c,o,t,v,a,d),type,f,t,d+a,to,d);
const effects={
 ching:(c,o,t)=>I.ching(c,o,t,2.4,'ching'),
 chap:(c,o,t)=>{nz(c,fl(c,env(c,o,t,.32,.002,1.3),'highpass',4200),t,1.3);metal(c,o,t,.05,[3170,4410,6230],.9)},
 clap:(c,o,t)=>{for(let i=0;i<90;i++){const x=Math.random(),u=t+x*2.4;nz(c,fl(c,env(c,o,u,(.25+Math.random()*.5)*Math.min(1,x*8)*(1-x)**.7,.002,.05),'bandpass',900+Math.random()*1700,1.3),u,.05)}},
 // A small crowd: detuned voices through two vowel bands.
 hey:(c,o,t)=>{ // Short layered crowd shout, with a crisp "ฮ" onset and changing "เอ" formants.
  for(let i=0;i<7;i++){
   const start=t+i*.011+Math.random()*.018,dur=.38+Math.random()*.13,f=145+Math.random()*100;
   const voice=env(c,o,start,.075,.022,dur),lo=fl(c,voice,'bandpass',520,1.4),hi=fl(c,voice,'bandpass',1850,2.2);
   lo.frequency.setValueAtTime(510,start);lo.frequency.linearRampToValueAtTime(730,start+.19);
   hi.frequency.setValueAtTime(1950,start);hi.frequency.linearRampToValueAtTime(1450,start+.2);
   for(const band of [lo,hi])os(c,band,'sawtooth',f,start,dur,f*1.12,.22);
  }
  nz(c,fl(c,env(c,o,t,.07,.006,.1),'bandpass',1800,.8),t,.12)
 },
 horn:(c,o,t)=>[[0,.13],[.19,.13],[.38,.7]].forEach(([d,l])=>{const g=env(c,o,t+d,.2,.01,l),f=fl(c,g,'lowpass',2600,1);[466,587,698].forEach(h=>os(c,f,'sawtooth',h,t+d,l))}),
 laser:(c,o,t)=>[0,.13,.26].forEach(d=>slide(c,o,'square',2400,t+d,.12,220,.3,.002)),
 rocket:(c,o,t)=>{slide(c,o,'sine',700,t,.8,2600,.1,.05);nz(c,fl(c,env(c,o,t,.06,.1,.7),'bandpass',3000,2),t,.8);const b=t+.95;slide(c,o,'sine',130,b,.7,34,.8,.002);nz(c,fl(c,env(c,o,b,.4,.002,.8),'lowpass',900),b,.8);nz(c,fl(c,env(c,o,b+.08,.12,.01,1.1),'highpass',5000),b+.08,1.1)}
};
const EFFECT_NAMES=[['ching','ฉิ่ง'],['chap','ฉาบ'],['clap','ปรบมือ'],['hey','เฮ!'],['horn','แตร'],['laser','เลเซอร์'],['rocket','จรวด'],['fill','ลูกส่ง']];
// Seconds a rhythm plays before the music continues; 0 = until someone presses the button.
const LENGTHS=[[8,'8 วินาที'],[15,'15 วินาที'],[30,'30 วินาที'],[60,'1 นาที'],[120,'2 นาที'],[180,'3 นาที'],[300,'5 นาที'],[0,'จนกว่าจะกดเล่นต่อ']];
const FADES=[[0,'ไม่ใช้'],[1,'1 วินาที'],[2,'2 วินาที'],[3,'3 วินาที'],[5,'5 วินาที'],[8,'8 วินาที']];
return {R,SAMPLES,step,fill,crash,output,effects,EFFECT_NAMES,LENGTHS,FADES};
})();
