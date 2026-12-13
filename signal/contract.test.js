import { describe, test, expect, vi, afterEach } from 'vitest'
import {decode, parseKST, stamp, clock, age, position, delta, matches, byChange, initialScope, distance, preferences, saveSettings} from './feed'
import {play,phrases} from './tones'

const row={
  val1:'demo-id',val2:'20261213010708',updt:'2026-12-13 01:09:00',
  val3:'화재',val5:'예시 자료',val7:'서울특별시 종로구 가상동',val8:'가상로',
  lttdVal:200000,lgtdVal:450000,val13:'출동중',val14:'예시소방서'
}
const batch=(...rows)=>decode({code:200,object:rows,lines:rows.length,time:1797134988847})
const sample=batch(row).rows[0]
afterEach(()=>vi.unstubAllGlobals())

describe('Seoul public feed',()=>{
  test('Seoul clock is independent of browser timezone',()=>{
    const t=parseKST(row.val2)
    expect(t).toBe(Date.UTC(2026,11,12,16,7,8))
    expect(stamp(t)).toBe('2026-12-13 01:07:08')
    expect(clock(parseKST(row.updt))).toBe('01:09')
    expect(parseKST('2026-12-12T16:07:08Z')).toBe(t)
    expect(age(t,t+125000)).toBe('2분 전')
  })
  test('rejects impossible dates, accepts epoch milliseconds',()=>{
    expect(parseKST('20260230120708')).toBe(0)
    expect(parseKST('bad')).toBe(0)
    expect(batch().sourceTime).toBe(1797134988847)
    expect(stamp(batch().sourceTime)).toBe('2026-12-13 13:09:48')
  })
  test('projects X/Y TM coordinates without reversing them',()=>{
    expect(sample.point[0]).toBeCloseTo(37.54949,3)
    expect(sample.point[1]).toBeCloseTo(127,5)
    expect(position({...row,lttdVal:450000,lgtdVal:200000})).toBeNull()
  })
  test.each(['',null,'NaN','-2','1e309'])('invalid point %s remains in list',x=>{
    const invalid=batch({...row,lttdVal:x}).rows[0]
    expect(invalid.point).toBeNull()
    expect(matches(invalid,initialScope,false,null,Date.now())).toBe(true)
  })
  test('ignores malformed rows and keeps newest repeated ID',()=>{
    const same={...row,updt:'2026-12-13 02:00:00',val13:'완진'}
    const r=batch(same,{},row,null)
    expect(r.rows).toHaveLength(1)
    expect(r.rows[0].status).toBe('완진')
  })
  test('empty and error responses are different',()=>{
    expect(batch().rows).toHaveLength(0)
    expect(()=>decode({code:500,object:[]})).toThrow()
    expect(()=>decode({code:200,lines:2,object:[]})).toThrow()
    expect(()=>decode({code:200,object:[{}]})).toThrow()
    expect(()=>decode(null)).toThrow()
  })
  test('sorts by occurrence or by update',()=>{
    const later={...row,val1:'second',val2:'20261213010800',updt:'2026-12-13 01:08:30'}
    const feed=batch(later,row)
    expect(feed.rows[0].id).toBe('second')
    expect([...feed.rows].sort(byChange)[0].id).toBe(row.val1)
  })
  test('initial receipt silent, later fresh rows counted without truncation',()=>{
    const feed=batch(...Array.from({length:12},(_,i)=>({...row,val1:'item'+i})))
    expect(delta(null,feed)).toEqual([])
    expect(delta(batch(),feed)).toHaveLength(12)
    expect(delta(feed,feed)).toEqual([])
  })
  test.each(['val10','val11','val12','val13','updt'])('detects %s changes',field=>{
    const modified=batch({...row,[field]:field==='updt'?'2026-12-13 02:00:00':'변경'})
    expect(delta(batch(row),modified)[0]).toMatchObject({kind:'update',from:'출동중'})
  })
})
describe('Filter composition',()=>{
  const accepts=(patch,record=sample,hide=true)=>matches(record,{...initialScope,...patch},hide,{contains:p=>p[1]>126},sample.created+1200000)
  test('search combines name, status, district and category',()=>{
    expect(accepts({q:'예시 소방서',statuses:['출동중','이송중'],area:'종로구',type:'화재'})).toBe(true)
    expect(accepts({q:'DEMO-id'})).toBe(true)
    expect(accepts({q:'가상로'})).toBe(true)
    expect(accepts({area:'중구'})).toBe(false)
    expect(accepts({type:'기타'})).toBe(false)
  })
  test.each(['상황종료','병원도착','완진'])('explicit %s selection overrides hidden completed default',status=>{
    const closed=batch({...row,val13:status}).rows[0]
    expect(accepts({},closed)).toBe(false)
    expect(accepts({statuses:[status]},closed)).toBe(true)
    expect(accepts({},closed,false)).toBe(true)
  })
  test('window and visible-only filters',()=>{
    expect(accepts({window:15})).toBe(false)
    expect(accepts({window:30,within:true})).toBe(true)
    expect(accepts({within:true},{...sample,point:null})).toBe(false)
  })
  test('great circle distances in metres',()=>{
    expect(distance([37,127],[37.01,127])).toBeCloseTo(1111.95,1)
    expect(distance(null,[37,127])).toBe(Infinity)
  })
})
describe('Consent and sounds',()=>{
  test('invalid preferences leave sounds off; interval allowlist enforced',()=>{
    vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify({sound:'yes',interval:1})})
    const config=preferences()
    expect(config.sound).toBe(false)
    expect(config.interval).toBe(30)
    expect(config.hide).toBe(true)
  })
  test('storage unavailable does not prevent use',()=>{
    vi.stubGlobal('localStorage',{getItem(){throw Error()},setItem(){throw Error()}})
    expect(()=>saveSettings(preferences())).not.toThrow()
  })
  test('no audio is created while opted out',async()=>{
    const AudioContext=vi.fn()
    vi.stubGlobal('window',{AudioContext})
    expect(await play('new',false)).toBe(false)
    expect(AudioContext).not.toHaveBeenCalled()
  })
  test('five distinctive bounded, non-siren sound sequences',()=>{
    expect(Object.keys(phrases)).toHaveLength(5)
    const phrasesList=Object.values(phrases)
    expect(new Set(phrasesList.map(p=>JSON.stringify(p))).size).toBe(5)
    for(const [offset,hz,duration,amplitude] of phrasesList.flat()){
      expect(offset+duration).toBeLessThan(.6)
      expect(hz).toBeLessThan(1400)
      expect(amplitude).toBeLessThan(.1)
    }
  })
  test('missing audio API does not break a preview',async()=>{
    vi.stubGlobal('window',{})
    expect(await play('new',false,true)).toBe(false)
  })
})
