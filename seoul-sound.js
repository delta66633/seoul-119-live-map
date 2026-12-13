// Original locally synthesized mallet cues. No asset or network dependency.
const cues=new Map([
 ['select',[[0,660,.075,.044]]],['filter',[[0,523.25,.09,.040],[.048,659.25,.105,.034]]],
 ['refresh',[[0,783.99,.12,.043],[.083,587.33,.18,.041]]],
 ['new',[[0,523.25,.22,.073],[.125,783.99,.28,.064],[.255,987.77,.38,.050]]],
 ['updated',[[0,698.46,.15,.053],[.115,587.33,.21,.044]]],
 ['test',[[0,587.33,.18,.058],[.115,880,.28,.047]]]
]);
let ctx,bus,enabled=false,epoch=0;
const last=new Map();
function hush(){if(bus){bus.disconnect();bus=null;}last.clear();}
export const sound={
 get active(){return enabled&&ctx?.state==='running';},
 async enable(){
 const id=++epoch;
 try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;
 if(!ctx||ctx.state==='closed')ctx=new AC();
 if(ctx.state!=='running')await ctx.resume();
 if(id!==epoch)return false;
 return enabled=ctx.state==='running';
 }catch{if(id===epoch)enabled=false;return false;}
 },
 disable(){++epoch;enabled=false;hush();},
 play(name){
 const seq=cues.get(name);if(!seq||!sound.active||document.hidden)return false;
 const now=ctx.currentTime;if(now-(last.get(name)??-Infinity)<(name==='new'?1.5:.075))return false;
 last.set(name,now);
 if(!bus){bus=ctx.createGain();bus.gain.value=.65;bus.connect(ctx.destination);}
 for(const [delay,pitch,dur,level] of seq) for(const [ratio,amp,decay] of [[1,1,1],[2.007,.14,.48]]){
 const o=ctx.createOscillator(),g=ctx.createGain(),t=now+.008+delay,end=t+dur*decay;
 o.frequency.value=pitch*ratio;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level*amp,t+.006);
 g.gain.exponentialRampToValueAtTime(.00001,end);o.connect(g);g.connect(bus);
 o.onended=()=>{o.disconnect();g.disconnect();};o.start(t);o.stop(end+.005);
 }return true;
 }
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)hush();});
