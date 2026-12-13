import {createRoot} from 'react-dom/client'
import {useState,useRef,useEffect,useMemo} from 'react'
import {clock,SOURCE,decode,delta,matches,kinds,preferences,saveSettings,initialScope,distance,byChange} from './feed'
import {play,prime,quiet} from './tones'
import {Atlas} from './atlas'
import {I,Tool} from './Icon'
import {Panel,Overlay} from './surfaces'
import './signal.css'

function useQuery(rule){
  const media=useMemo(()=>window.matchMedia(rule),[rule])
  const [matches,set]=useState(media.matches)
  useEffect(()=>{
    const read=()=>set(media.matches)
    media.addEventListener('change',read)
    return ()=>media.removeEventListener('change',read)
  },[media])
  return matches
}
function usePolling(interval,onChange){
  const [feed,set]=useState(null)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState(false)
  const last=useRef(null)
  const send=useRef(onChange)
  send.current=onChange
  const run=useRef(null)
  useEffect(()=>{
    let controller,handle,closed=false,deadline
    function schedule(){
      clearTimeout(handle)
      if(!closed && !document.hidden) handle=setTimeout(load,interval*1000)
    }
    async function load(){
      if(closed||controller) return
      clearTimeout(handle)
      setBusy(true)
      controller=new AbortController()
      deadline=setTimeout(()=>controller?.abort(),11500)
      try{
        const response=await fetch(SOURCE,{cache:'no-store',signal:controller.signal,credentials:'omit',headers:{Accept:'application/json'}})
        if(!response.ok) throw Error('HTTP '+response.status)
        const result=decode(await response.json())
        if(closed) return
        if(result.sourceTime && last.current?.sourceTime && result.sourceTime<last.current.sourceTime) throw Error('outdated snapshot')
        const changes=delta(last.current,result)
        last.current=result
        set(result)
        setError(false)
        send.current(changes,result)
      }catch{
        if(!closed) setError(true)
      }finally{
        clearTimeout(deadline)
        controller=null
        if(!closed){setBusy(false);schedule()}
      }
    }
    function visible(){
      clearTimeout(handle)
      if(!document.hidden) load()
    }
    function offline(){setError(true)}
    document.addEventListener('visibilitychange',visible)
    window.addEventListener('online',load)
    window.addEventListener('offline',offline)
    run.current=load
    load()
    return ()=>{
      closed=true
      clearTimeout(handle);clearTimeout(deadline);controller?.abort()
      document.removeEventListener('visibilitychange',visible)
      window.removeEventListener('online',load)
      window.removeEventListener('offline',offline)
    }
  },[interval])
  return {feed,busy,error,reload:()=>run.current?.()}
}

const empty=[]
function Seoul(){
  const phone=useQuery('(max-width: 759px) and (orientation: portrait), (max-width: 639px)')
  const systemCalm=useQuery('(prefers-reduced-motion: reduce)')
  const [settings,save]=useState(preferences)
  const [scope,setScope]=useState(initialScope)
  const [frame,frameChanged]=useState(null)
  const [overlay,show]=useState('')
  const [stage,setStage]=useState('peek')
  const [order,setOrder]=useState('created')
  const [focus,setFocus]=useState(null)
  const [detail,setDetail]=useState(null)
  const [groupIds,setGroupIds]=useState(null)
  const [location,setLocation]=useState(null)
  const [locating,setLocating]=useState(false)
  const [now,time]=useState(Date.now)
  const [notice,setNotice]=useState(null)
  const [archive,record]=useState([])
  const [unseen,setUnseen]=useState(0)
  const [searching,search]=useState(false)
  const [lit,highlight]=useState('')
  const lastScroll=useRef(0)
  const panel=useRef(null)
  const view=useRef(null)
  const lastView=useRef(null)
  const overlayScroll=useRef(0)
  const returnFocus=useRef(null)
  const motion=!systemCalm&&!settings.calm
  function tell(text,item=null){setNotice({text,item})}
  function sound(name){void play(name,settings.sound)}
  function configure(patch){
    const next={...settings,...patch}
    if(patch.sound===false) quiet()
    if(patch.sound===true) void prime().then(ok=>{if(!ok) tell('이 브라우저에서 소리를 재생하지 못했습니다.')})
    save(next);saveSettings(next)
  }
  useEffect(()=>{
    const id=setInterval(()=>time(Date.now()),15000)
    return ()=>clearInterval(id)
  },[])
  useEffect(()=>{
    if(!notice) return
    const clear=setTimeout(()=>setNotice(null),notice.item?6200:4300)
    return ()=>clearTimeout(clear)
  },[notice])
  useEffect(()=>{
    if(!settings.sound) return
    const unlock=()=>void prime()
    document.addEventListener('pointerdown',unlock,{once:true})
    document.addEventListener('keydown',unlock,{once:true})
    return ()=>{document.removeEventListener('pointerdown',unlock);document.removeEventListener('keydown',unlock)}
  },[settings.sound])
  const {feed,busy,error,reload}=usePolling(settings.interval,(changes,result)=>{
    time(result.at)
    if(!changes.length) return
    const relevant=changes.filter(c=>matches(c.item,scope,settings.hide,frame,result.at))
    const selectedChange=changes.find(c=>c.item.id===detail?.item.id)
    if(selectedChange) setDetail(d=>d && {...d,item:selectedChange.item})
    record(log=>[...changes,...log].slice(0,250))
    if(overlay==='alerts'||!relevant.length||document.hidden) return
    setUnseen(n=>Math.min(250,n+relevant.length))
    if(!overlay){
      const n=relevant.filter(c=>c.kind==='new').length
      const top=relevant[0].item
      tell([n?'신규 '+n+'건':'',relevant.length-n?'변경 '+(relevant.length-n)+'건':''].filter(Boolean).join(' · '),top)
      sound(n?'new':'update')
    }
  })
  const sourceOld=Boolean(feed?.sourceTime && now-feed.sourceTime>Math.max(120000,settings.interval*2000))
  const rows=feed?.rows||empty
  const base=useMemo(()=>rows.filter(i=>matches(i,scope,settings.hide,frame,now,true)),[rows,scope,settings.hide,frame,now])
  const items=useMemo(()=>scope.type==='전체'?base:base.filter(i=>i.type===scope.type),[base,scope.type])
  const totals=useMemo(()=>{
    const out={전체:base.length,화재:0,구조:0,구급:0,기타:0}
    for(const item of base) out[item.type]++
    return out
  },[base])
  const visible=useMemo(()=>{
    const list=groupIds?items.filter(i=>groupIds.has(i.id)):[...items]
    if(order==='modified') list.sort(byChange)
    if(order==='distance' && location) list.sort((a,b)=>distance(a.point,location.point)-distance(b.point,location.point))
    return list
  },[items,groupIds,order,location])
  const chosen=detail && (feed?.index.get(detail.item.id)||detail.item)
  const expired=detail&&!feed?.index.has(detail.item.id)
  const selected=chosen?.id||lit
  const filters=Number(Boolean(scope.window))+scope.statuses.length+Number(Boolean(scope.q))+Number(scope.within)+Number(Boolean(scope.area))
  function collapse(){
    setDetail(null);setGroupIds(null);setStage('peek');search(false);highlight('')
  }
  function patch(data){
    setScope(prev=>({...prev,...data}))
    if(Object.hasOwn(data,'area')) setFocus({area:data.area})
    if(!Object.hasOwn(data,'q')) sound('switch')
    if(detail){setStage(detail.back);setDetail(null)}
    setGroupIds(null)
    highlight('')
    if(panel.current) panel.current.scrollTop=0
  }
  function reset(){
    patch(initialScope)
    search(false)
  }
  function choose(item,origin){
    if(!item) return
    const back=detail?.back||(stage==='full'?'full':'peek')
    if(!detail){
      lastScroll.current=panel.current?.scrollTop||0
      lastView.current=view.current
      returnFocus.current=document.activeElement
    }
    if(origin==='archive') overlayScroll.current=document.querySelector('.modal-content')?.scrollTop||0
    show('');setNotice(null)
    setDetail({item,back,origin})
    setStage('detail')
    setFocus(item.point?{point:item.point,zoom:14}:null)
    highlight(item.id)
    sound('mark')
  }
  function closeDetail(){
    const last=detail
    setDetail(null)
    setStage(last?.back||'peek')
    if(lastView.current && (scope.within||last?.back==='full'||last?.origin==='list'))setFocus({...lastView.current})
    if(last?.origin==='archive') show('alerts')
    requestAnimationFrame(()=>{
      if(panel.current) panel.current.scrollTop=lastScroll.current
      if(last?.origin==='archive'){
        const box=document.querySelector('.modal-content')
        if(box) box.scrollTop=overlayScroll.current
      }else if(returnFocus.current?.isConnected){
        returnFocus.current.focus?.({preventScroll:true})
      }else{
        const line=Array.from(panel.current?.querySelectorAll('[data-key]')||[]).find(el=>el.dataset.key===last.item.id)
        line?.focus({preventScroll:true})
      }
    })
  }
  function locate(){
    if(!navigator.geolocation){tell('이 브라우저에서 위치를 사용할 수 없습니다.');return}
    setLocating(true)
    navigator.geolocation.getCurrentPosition(({coords})=>{
      setLocating(false)
      const point=[coords.latitude,coords.longitude]
      if(point[0]<37.18||point[0]>37.96||point[1]<126.42||point[1]>127.62){
        tell('서울 지도 범위를 벗어난 위치입니다.');return
      }
      setLocation({point,radius:coords.accuracy})
      collapse()
      setFocus({point,zoom:14})
      tell('내 위치를 표시했습니다. 목록에서 거리순을 선택할 수 있어요.')
    },e=>{
      setLocating(false)
      tell(e.code===1?'브라우저에서 위치 권한을 허용해 주세요.':'위치를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    },{timeout:9500,maximumAge:30000,enableHighAccuracy:false})
  }
  function goList(focusSearch=false){
    setDetail(null);setStage('full')
    if(focusSearch){search(true);requestAnimationFrame(()=>document.getElementById('term')?.focus())}
  }
  function pathToMap(){
    const point=chosen?.point
    setDetail(null);setStage('peek');setGroupIds(null);search(false)
    if(point) setFocus({point})
  }
  function jumpAlerts(){setUnseen(0);show('alerts');setNotice(null)}
  function refresh(){sound('sync');reload()}
  // Native Android back and Escape close the foreground surface; the URL stays free of incident data.
  const backAction=useRef(null)
  backAction.current=()=>{
    if(overlay) return
    if(stage==='read'){setStage('detail');return}
    if(detail){closeDetail();return}
    collapse()
  }
  useEffect(()=>{
    if(overlay || stage==='peek') return
    if(typeof window.CloseWatcher==='function'){
      const close=new window.CloseWatcher()
      close.onclose=()=>backAction.current()
      return ()=>close.destroy()
    }
    const key=e=>{if(e.key==='Escape')backAction.current()}
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[stage,overlay])
  const model={
    scope,settings,configure,systemCalm,motion,patch,reset,stage,setStage,phone,feed,items,totals,filters,now,rows,error,busy,refresh,
    view,frame,frameChanged,focus,selected,location,locate,locating,collapse,choose,
    group(list){setGroupIds(new Set(list.map(i=>i.id)));goList()},
    areaPicker:()=>show('area'),toggleLayer:layer=>{configure({layer});sound('switch')},
    groupIds,setGroupIds,order,setOrder,detail,chosen,expired,closeDetail,visible,goList,panel,searching,search,pathToMap,
    notice,tell,overlay,show,archive,jumpAlerts
  }
  return <main className={'shell '+stage+(motion?'':' calm')}>
    <header className="mast">
      <div className="wordmark"><img width="38" height="38" src={import.meta.env.BASE_URL+'mark.svg'} alt=""/>
        <h1>서울 <b>119</b><small>비공식 상황지도</small></h1>
      </div>
      <div className="mast-meta"><span>서울시 공개 자료</span><span>긴급 신고는 119</span></div>
      <button type="button" onClick={refresh} disabled={busy} className={'update'+(error||sourceOld?' warning':'')+(busy?' busy':'')} title="자료 새로고침" aria-label="자료 새로고침">
        <span className="indicator"/><span className="update-label">{error?'연결 오류':sourceOld?'자료 지연':feed?'수신':'연결 중'}</span>
        <time>{clock(feed?.at,true)}</time><I name="refresh" size={16}/>
      </button>
      <Tool name="bell" label="알림 기록" className="bell" onClick={jumpAlerts} size={23}>{unseen>0&&<small>{unseen>99?'99+':unseen}</small>}</Tool>
      <Tool name="gear" label="설정" size={22} onClick={()=>show('settings')}/>
    </header>
    {(error||sourceOld)&& <div className="warning-line" role="status">
      <span>{error?(feed?'연결 실패 · '+clock(feed.at,true)+' 수신분 표시 중':'서울시 자료 연결 실패 · 지도는 계속 이용할 수 있어요.'):'자료 지연 · API 시각 '+clock(feed.sourceTime,true)}</span>
      <button onClick={refresh} disabled={busy}>{busy?'조회 중':'다시 조회'}</button>
    </div>}
    <div className="workspace">
      <div className="categories" role="group" aria-label="유형별 표시 건수">
        {kinds.map(kind=><button key={kind} data-type={kind} className="category" aria-pressed={scope.type===kind} onClick={()=>patch({type:kind})}>
          <span><I name={kind} size={15}/>{kind}</span><strong>{feed?totals[kind]:'–'}</strong>
        </button>)}
      </div>
      <Atlas model={model}/>
      <Panel model={model}/>
    </div>
    {notice && !overlay && <Notice key={notice.text} notice={notice} dismiss={()=>setNotice(null)} open={()=>choose(notice.item,'notification')}/>}
    {overlay && <Overlay key={overlay} model={model}/>}
  </main>
}

function Notice({notice,dismiss,open}){
  const y=useRef(null),swiped=useRef(false)
  return <aside className="notice" role="status" onPointerDown={e=>{y.current=e.clientY;swiped.current=false}}
    onPointerUp={e=>{if(y.current!=null&&y.current-e.clientY>30){swiped.current=true;dismiss()}y.current=null}}
    onPointerCancel={()=>{y.current=null}}>
    {notice.item?<button className="notice-open" onClick={()=>{if(!swiped.current)open()}}><b>{notice.text}</b> {notice.item.type} · {notice.item.area} {notice.item.status}<I name="right" size={16}/></button>:<span>{notice.text}</span>}
    <Tool name="close" label="알림 닫기" onClick={dismiss} size={17}/>
  </aside>
}
createRoot(document.getElementById('root')).render(<Seoul/>)
