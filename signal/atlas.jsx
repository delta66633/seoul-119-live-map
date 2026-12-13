import {useEffect,useRef,useState} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import shapes from './areas.json'
import {glyph,I,Tool} from './Icon'
import {kinds} from './feed'

const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const palettes = {화재:'#e74b31',구조:'#047d6c',구급:'#365ed7',기타:'#975723'}
const fitOptions={paddingTopLeft:[19,55],paddingBottomRight:[34,24],maxZoom:13,animate:false}
const city=L.latLngBounds([37.432,126.785],[37.698,127.183])
const limits=L.latLngBounds([37.18,126.42],[37.96,127.62])
function frameCity(map,area){
  const feature=area && shapes.features.find(f=>f.properties.name===area)
  const compact=map.getSize().x<640 && map.getSize().y<435
  map.fitBounds(feature ? L.geoJSON(feature).getBounds() : city,
    compact?{...fitOptions,paddingBottomRight:[25,78],paddingTopLeft:[17,55]}:fitOptions)
}
function pointGroups(map,items,selected){
  const groups=[]
  const extent=map.getBounds().pad(.07)
  const radius=map.getZoom()<11?32:38
  const points=items.filter(i=>i.point && extent.contains(i.point))
  for(const item of points){
    if(item.id===selected) continue
    const pixel=map.latLngToLayerPoint(item.point)
    const group=groups.find(g=>g.origin.distanceTo(pixel)<radius)
    if(group){
      group.items.push(item)
      group.bounds.extend(item.point)
    }else groups.push({bounds:L.latLngBounds([item.point]),origin:pixel,items:[item]})
  }
  // Centroids shift after grouping. Resolve any collisions between the final badges.
  let merged=true
  while(merged){
    merged=false
    for(let i=0;i<groups.length;i++){
      const owner=groups[i]
      let center=map.latLngToLayerPoint(owner.bounds.getCenter())
      for(let j=groups.length-1;j>i;j--){
        const other=groups[j]
        const min=owner.items.length>=10||other.items.length>=10?44:40
        if(center.distanceTo(map.latLngToLayerPoint(other.bounds.getCenter()))>=min) continue
        owner.items.push(...other.items)
        owner.bounds.extend(other.bounds)
        center=map.latLngToLayerPoint(owner.bounds.getCenter())
        groups.splice(j,1)
        merged=true
      }
    }
  }
  const active=points.find(i=>i.id===selected)
  if(active) groups.push({items:[active],bounds:L.latLngBounds([active.point])})
  return groups
}
function paintIcon(list,active,pulsing){
  const count=list.length
  const size=count===1 ? (active?39:29) : (count<10 ?35 :40)
  const color=palettes[list[0].type]
  let html
  if(count===1){
    html='<span class="dot" style="--dot:'+color+'">'+glyph(list[0].type)+'</span>'
  }else{
    let start=0
    const segments=[]
    for(const k of kinds.slice(1)){
      const n=list.filter(i=>i.type===k).length
      if(!n) continue
      const end=start+n/count*360
      segments.push(palettes[k]+' '+start+'deg '+end+'deg')
      start=end
    }
    html='<span class="dial" style="background:conic-gradient('+segments.join(',')+')"><b>'+count+'</b></span>'
  }
  return L.divIcon({className:'point'+(active?' selected':'')+(pulsing?' beats':''),html,iconSize:[size,size],iconAnchor:[size/2,size/2]})
}

// Check only currently visible tiles. A successful earlier viewport should never mask a later outage.
function attachStreets(map,fail,ready){
  const tiles=L.tileLayer(OSM,{maxZoom:18,noWrap:true,updateWhenIdle:true,keepBuffer:1})
  let timer,pending=false,closed=false
  const settle=()=>{
    if(closed) return
    const viewport=map.getContainer().getBoundingClientRect()
    const visible=[...tiles.getContainer().querySelectorAll('img')].filter(el=>{
      const r=el.getBoundingClientRect()
      return r.height && r.right>viewport.left && r.left<viewport.right && r.top<viewport.bottom && r.bottom>viewport.top
    })
    if(!visible.length || visible.some(el=>!el.complete||!el.naturalWidth)){
      if(!pending) return
      fail()
    }else ready()
  }
  function arm(){
    pending=true
    clearTimeout(timer)
    timer=setTimeout(settle,8500)
  }
  function done(){
    if(closed) return
    clearTimeout(timer)
    timer=setTimeout(settle,350)
  }
  tiles.on('loading',arm).on('load',done)
  map.on('moveend',arm).on('moveend',check)
  function check(){if(!tiles.isLoading()) done()}
  arm()
  tiles.addTo(map)
  return ()=>{
    closed=true
    clearTimeout(timer)
    map.off('moveend',arm).off('moveend',check)
    tiles.off('loading',arm).off('load',done)
    map.removeLayer(tiles)
  }
}
export function Atlas({model}){
  const {scope,settings,items,focus,selected,motion,location,areaPicker,patch,locate,locating,toggleLayer,collapse,stage}=model
  const toggle=scope.within
  const refs=useRef({}),element=useRef(null)
  const current=useRef(model)
  current.current=model
  const [revision,mark]=useState(0)
  const [failed,setFailed]=useState(false)
  const [loading,setLoading]=useState(false)
  const atlas=settings.layer==='atlas'||failed
  useEffect(()=>{
    const map=L.map(element.current,{
      zoomControl:false,attributionControl:false,zoomSnap:.25,zoomDelta:1,
      minZoom:9,maxZoom:18,maxBounds:limits,maxBoundsViscosity:.9,
      preferCanvas:true,zoomAnimation:false,fadeAnimation:false,inertia:current.current.motion,
      keyboard:true
    })
    const pins=L.layerGroup().addTo(map)
    const user=L.layerGroup().addTo(map)
    const districts=L.layerGroup().addTo(map)
    refs.current={map,pins,user,districts}
    const report=()=>{
      if(!element.current?.clientWidth||!element.current?.clientHeight) return
      current.current.view.current={center:map.getCenter(),zoom:map.getZoom()}
      current.current.frameChanged(map.getBounds())
      mark(v=>v+1)
    }
    map.on('moveend',report)
    map.on('click',()=>current.current.collapse())
    frameCity(map,'')
    const resize=new ResizeObserver(()=>{
      if(element.current?.clientWidth && element.current?.clientHeight){map.invalidateSize({animate:false});report()}
    })
    resize.observe(element.current)
    return ()=>{resize.disconnect();map.remove()}
  },[])
  useEffect(()=>{
    if(atlas){setLoading(false);return}
    setLoading(true)
    return attachStreets(refs.current.map,()=>setFailed(true),()=>setLoading(false))
  },[atlas])
  useEffect(()=>{
    const {map,districts}=refs.current
    districts.clearLayers()
    const highlighted=scope.area
    for(const feature of shapes.features){
      const label=feature.properties.name
      const pick=label===highlighted
      if(!atlas && !pick) continue
      const shape=L.geoJSON(feature,{interactive:false,style:{
        fillColor:pick?'#63d4b3':'#fafbf6',fillOpacity:pick?.24:atlas?.85:0,
        weight:pick?2:1.05,opacity:pick?.85:.68,color:pick?'#087b68':'#91a9aa'
      }}).addTo(districts)
      if(atlas && (map.getZoom()>=10.75 || pick)){
        L.marker(shape.getBounds().getCenter(),{
          icon:L.divIcon({className:'district-label',html:label,iconSize:[68,16]}),
          keyboard:false,interactive:false,pane:'overlayPane'
        }).addTo(districts)
      }
    }
  },[atlas,scope.area,revision])
  useEffect(()=>{
    const {map}=refs.current
    map.options.inertia=motion
  },[motion])
  useEffect(()=>{
    const {map,user}=refs.current
    user.clearLayers()
    if(!location) return
    L.circle(location.point,{radius:location.radius,color:'#1574cc',opacity:.42,weight:1,fillOpacity:.1,interactive:false}).addTo(user)
    L.circleMarker(location.point,{color:'#fff',weight:3,radius:8,fillOpacity:1,fillColor:'#1574cc',interactive:false}).addTo(user)
  },[location])
  useEffect(()=>{
    const {map,pins}=refs.current
    pins.clearLayers()
    for(const {items:list,bounds} of pointGroups(map,items,selected)){
      const item=list[0]
      const single=list.length===1
      const active=single && selected===item.id
      const marker=L.marker(single?item.point:bounds.getCenter(),{
        icon:paintIcon(list,active,motion&&settings.pulse&&(active||single&&item.id===items[0]?.id)),
        zIndexOffset:active?2000:0,autoPanOnFocus:false,riseOnHover:true
      }).addTo(pins)
      const el=marker.getElement()
      const title=single?[item.type,item.area,item.status].filter(Boolean).join(' '):'이 위치 '+list.length+'건 보기'
      el.setAttribute('aria-label',title)
      el.title=title
      const activate=()=>{
        if(single){current.current.choose(item,'pin');return}
        const tiny=bounds.getNorthEast().distanceTo(bounds.getSouthWest())<12
        if(tiny||map.getZoom()>=17.75){current.current.group(list);return}
        map.setView(bounds.getCenter(),Math.min(18,map.getZoom()+1.75),{animate:false})
      }
      marker.on('click',activate)
      el.addEventListener('keydown',e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();activate()}
      })
    }
  },[items,selected,motion,settings.pulse,revision])
  useEffect(()=>{
    if(!focus) return
    const {map}=refs.current
    if(focus.center){map.setView(focus.center,focus.zoom,{animate:false});return}
    if(focus.area!==undefined){frameCity(map,focus.area);return}
    if(!focus.point) return
    const z=Math.max(map.getZoom(),focus.zoom||14)
    const aim=map.project(focus.point,z)
    const panel=document.querySelector('.drawer')
    const extra=panel ? Math.max(0,element.current.getBoundingClientRect().bottom-panel.getBoundingClientRect().top):0
    const offset=extra>0 && window.matchMedia('(max-width: 759px) and (orientation: portrait), (max-width: 639px)').matches?extra*.51:0
    aim.y+=offset-14
    const target=map.unproject(aim,z)
    map.setView(target,z,{animate:false})
  },[focus])
  function layer(){
    if(failed){setFailed(false);return}
    toggleLayer(atlas?'streets':'atlas')
  }
  const locked=stage==='full' || stage==='read'
  return <section className={'atlas '+(atlas?'outline':'streets')} aria-label="서울 상황지도" inert={locked && model.phone}>
    <div className="map-canvas" ref={element} aria-label="지도에서 사건 선택"/>
    <div className="map-tools">
      <button className={'float region'+(scope.area?' on':'')} onClick={areaPicker}><I name="pin" size={17}/>{scope.area || '서울 전체'}<I name="down" size={15}/></button>
      <button className={'float within'+(toggle?' on':'')} aria-pressed={toggle} onClick={()=>patch({within:!toggle})}><I name={toggle?'tick':'center'} size={17}/>화면 안</button>
      <button className="float layer" onClick={layer} aria-label={failed?'도로지도 다시 시도':atlas?'도로지도로 전환':'자치구 지도로 전환'} title={atlas?'도로지도로 전환':'자치구 지도로 전환'}><I name="layers"/><span>{failed?'재시도':atlas?'도로지도':'경계지도'}</span></button>
    </div>
    {(failed||loading) && <div className="tile-note" role="status">{failed?<button onClick={layer}>도로 연결 실패 · 경계지도 사용 중 ↻</button>:'도로지도 불러오는 중'}</div>}
    <div className="zoom-tools">
      <div className="float stepper">
        <Tool label="확대" name="plus" onClick={()=>refs.current.map.zoomIn(1,{animate:false})}/>
        <Tool label="축소" name="minus" onClick={()=>refs.current.map.zoomOut(1,{animate:false})}/>
      </div>
      <Tool className="float" label="지도 범위 초기화" name="center" onClick={()=>{collapse();frameCity(refs.current.map,scope.area)}}/>
      <Tool className={'float'+(location?' own':'')} label="내 위치 찾기" name="locate" disabled={locating} onClick={locate}/>
    </div>
    <div className="attribution">
      {atlas?<a href="https://github.com/southkorea/seoul-maps" target="_blank" rel="noreferrer">자치구 참고 경계 · 통계청 2013 / Lucy Park</a>:<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>}
    </div>
  </section>
}
