import proj4 from 'proj4'
import shapes from './areas.json'

export const SOURCE = 'https://scpm.seoul.go.kr/api/grip-proxy/data/360862'
export const kinds = ['전체', '화재', '구조', '구급', '기타']
export const districts = shapes.features.map(f=>f.properties.name).sort((a,b)=>a.localeCompare(b,'ko'))
const district = new RegExp('(?:^|\\s)('+districts.join('|')+')(?=\\s|$)')
const converter = proj4('+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=500000 +ellps=GRS80 +units=m +no_defs','WGS84')
export const ended = new Set(['상황종료','완진','병원도착'])
export const trim = x=>x == null ? '' : String(x).trim()
export const initialScope = { type:'전체', area:'', q:'', statuses:[], within:false, window:0 }
const bearing = x=>trim(x).toLocaleLowerCase('ko').replace(/\s+/g,'')

export function parseKST(value) {
  const s=trim(value)
  if (/^\d{13}$/.test(s)) return +s
  if (/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:?\d\d)$/.test(s)) return Date.parse(s)||0
  const m=s.match(/^(\d{4})-?(\d\d)-?(\d\d)[ T]?(\d\d):?(\d\d):?(\d\d)(?:\.\d+)?$/)
  if (!m) return 0
  const [,y,mo,d,h,mi,sec]=m
  const elapsed=Date.parse(y+'-'+mo+'-'+d+'T'+h+':'+mi+':'+sec+'+09:00')
  return Number.isFinite(elapsed) && korean(elapsed).slice(0,19)===y+'-'+mo+'-'+d+' '+h+':'+mi+':'+sec ? elapsed : 0
}
const korean = t=>new Date(t+32400000).toISOString().replace('T',' ')
export const clock = (t,seconds=false)=> t ? korean(t).slice(11,seconds?19:16) : seconds?'--:--:--':'--:--'
export const stamp = t=>t ? korean(t).slice(0,19) : '시각 미제공'
export function age(t,now=Date.now()){
  if(!t || t-now>60e3) return ''
  const min=Math.floor((now-t)/60000)
  return min<1?'방금':min<60?min+'분 전':min<1440?Math.floor(min/60)+'시간 전':Math.floor(min/1440)+'일 전'
}

// SCPM's lttdVal and lgtdVal are projected X/Y in this dataset, not lat/lng.
export function position(row){
  const x=trim(row.lttdVal), y=trim(row.lgtdVal)
  if(!x||!y||!Number.isFinite(+x)||!Number.isFinite(+y)) return null
  try {
    const [lon,lat]=converter.forward([+x,+y])
    if(lat>=37.38 && lat<=37.74 && lon>=126.72 && lon<=127.24) return [lat,lon]
  } catch { /* Keep invalid coordinates off the map, not out of the list. */ }
  return null
}
export function decode(payload){
  if(+payload?.code!==200 || !Array.isArray(payload.object)) throw Error('invalid response')
  if(!payload.object.length && +payload.lines>0) throw Error('incomplete response')
  const index=new Map()
  for (const raw of payload.object){
    if(!raw || typeof raw!=='object') continue
    const id=trim(raw.val1)||trim(raw.pk)||trim(raw.amnDataSqno)
    if(!id || !(trim(raw.val3)||trim(raw.val13)||trim(raw.val7))) continue
    const primary=trim(raw.val7), secondary=trim(raw.val8)
    const address=primary||secondary
    const area=address.match(district)?.[1] || districts.find(name=>address.startsWith(name)) || ''
    const type=kinds.slice(1).includes(trim(raw.val3))?trim(raw.val3):'기타'
    const status=trim(raw.val13)||'상태 미상'
    const content=trim(raw.val5), station=trim(raw.val14)
    const created=parseKST(raw.val2), modified=parseKST(raw.updt)
    if((index.get(id)?.modified??-1)>modified) continue
    const point=position(raw)
    const tokens=bearing([id,type,raw.val3,status,content,station,primary,secondary,area].join(' '))
    const changeKey=JSON.stringify([status,modified,content,station,raw.val10,raw.val11,raw.val12,primary,secondary])
    index.set(id,{id,created,modified,type,status,content,station,primary,secondary,address,area,point,tokens,changeKey,raw})
  }
  if(payload.object.length && !index.size) throw Error('missing rows')
  const rows=Array.from(index.values()).sort((a,b)=>b.created-a.created||b.modified-a.modified)
  return { rows, index, sourceTime:parseKST(payload.time), lines:payload.lines??payload.object.length, at:Date.now() }
}
export const byChange=(a,b)=>(b.modified||b.created)-(a.modified||a.created)||b.created-a.created
export function delta(prev,next){
  if(!prev) return []
  return next.rows.flatMap(item=>{
    const old=prev.index.get(item.id)
    if(old?.changeKey===item.changeKey) return []
    return [{item,from:old?.status,kind:old?'update':'new',at:next.at}]
  }).sort((a,b)=>byChange(a.item,b.item))
}
export function matches(item,scope,hide,frame,now,ignoreType=false){
  if (!ignoreType && scope.type!=='전체' && scope.type!==item.type) return false
  if (scope.area && scope.area!==item.area) return false
  if (scope.statuses.length && !scope.statuses.includes(item.status)) return false
  if (hide && ended.has(item.status) && !scope.statuses.includes(item.status)) return false
  if (scope.window && (!item.created || item.created<now-scope.window*60000)) return false
  if (scope.within && frame && (!item.point || !frame.contains(item.point))) return false
  return !scope.q || item.tokens.includes(bearing(scope.q))
}
export function preferences(){
  let saved={}
  try { saved=JSON.parse(localStorage.getItem('seoul119:settings:v1'))||{} } catch {}
  return {
    hide:saved.hide!==false, pulse:saved.pulse!==false, sound:saved.sound===true,
    calm:saved.calm===true, interval:[15,30,60,300].includes(saved.interval)?saved.interval:30,
    layer:saved.layer==='atlas'?'atlas':'streets'
  }
}
export const saveSettings=p=>{try{localStorage.setItem('seoul119:settings:v1',JSON.stringify(p))}catch{}}
export function distance(a,b){
  if(!a||!b) return Infinity
  const rad=Math.PI/180
  const h=Math.sin((b[0]-a[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2
  return 12742000*Math.asin(Math.sqrt(Math.min(1,h)))
}
