// Original, non-siren earcons. No asset requests or autoplay on first load.
export const phrases={
  new:    [[0,659,.17,.087],[.085,988,.25,.073],[.20,1318,.31,.045]],
  update: [[0,880,.18,.066],[.105,659,.23,.049]],
  mark:   [[0,523,.100,.047],[.046,784,.125,.033]],
  switch: [[0,740,.063,.036]],
  sync:   [[0,392,.1,.04],[.065,587,.14,.036]]
}
let ctx
let bus
export async function prime(){
  const Device=window.AudioContext||window.webkitAudioContext
  if(!Device) return false
  try {
    if(!ctx||ctx.state==='closed'){
      ctx=new Device()
      bus=ctx.createGain()
      bus.connect(ctx.destination)
      bus.gain.value=.75
    }
    if(ctx.state!=='running') await ctx.resume()
    return ctx.state==='running'
  } catch {return false}
}
export function quiet(){
  if(ctx && bus){bus.gain.cancelScheduledValues(ctx.currentTime);bus.gain.setTargetAtTime(0,ctx.currentTime,.008)}
}
export async function play(phrase,enabled,preview=false){
  if((!preview && !enabled)||!(await prime())) return false
  const t=ctx.currentTime+.012
  bus.gain.cancelScheduledValues(t)
  bus.gain.setValueAtTime(.75,t)
  for(const [offset,hz,length,level] of phrases[phrase]){
    const at=t+offset
    for(const [ratio,weight] of [[1,1],[2.003,.13]]){
      const oscillator=ctx.createOscillator(), gain=ctx.createGain()
      oscillator.frequency.value=hz*ratio
      oscillator.type='sine'
      gain.gain.setValueAtTime(.00001,at)
      gain.gain.exponentialRampToValueAtTime(level*weight,at+.008)
      gain.gain.exponentialRampToValueAtTime(.00001,at+length)
      oscillator.connect(gain).connect(bus)
      oscillator.start(at)
      oscillator.stop(at+length+.02)
    }
  }
  return true
}
