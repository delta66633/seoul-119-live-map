import {useEffect,useRef,useState} from 'react'
import {age,clock,stamp,ended,districts,distance,SOURCE,initialScope,matches} from './feed'
import {I,Tool} from './Icon'
import {play} from './tones'

const timing={created:'발생순',modified:'변경순',distance:'거리순'}
const windows=[[0,'전체 시간'],[15,'15분'],[30,'30분'],[60,'1시간'],[180,'3시간']]
const areaText=item=>{
  const street=item.address.replace(/^(서울특별시|서울시|서울)\s*/,'')
  const neighborhood=street.match(/(?:^|\s)([가-힣\d.·]+(?:동|가|리))(?=\s|\d|$)/)?.[1]
  return [item.area,neighborhood].filter(Boolean).join(' ')||item.station||'위치 미제공'
}
function Range({item,model}){
  const d=distance(item.point,model.location?.point)
  return Number.isFinite(d)? <span className="miles">{d<1000?Math.round(d)+'m':(d/1000).toFixed(1)+'km'}</span>:null
}
function Entry({item,model,origin='list',note}){
  const t=origin==='archive'||model.order==='modified'&&origin==='list'?item.modified||item.created:item.created
  return <button type="button" data-key={item.id} className={'entry'+(item.id===model.selected?' lit':'')} data-type={item.type} onClick={()=>model.choose(item,origin)}>
    <span className="type-badge"><I name={item.type} size={20}/></span>
    <span className="lead">
      <span className="headline"><strong>{areaText(item)}</strong><em className={ended.has(item.status)?'closed':''}>{item.status}</em></span>
      <span className="caption">{note||[item.type,item.content||item.station].filter(Boolean).join(' · ')}{!item.point?' · 좌표 없음':''}</span>
    </span>
    <span className="at"><time>{clock(t)}</time><small>{model.order==='distance'&&item.point?<Range item={item} model={model}/>:age(t,model.now)}</small></span>
    <I name="right" size={16}/>
  </button>
}
function Empty({model}){
  const {feed,error,settings,scope,reset,groupIds,filters}=model
  const constrained=filters||scope.type!=='전체'||groupIds
  const label=!feed?(error?'자료를 불러오지 못했어요':'서울시 자료를 불러오는 중'):
    !feed.rows.length?'서울시가 제공한 목록이 비어 있어요':constrained?'조건에 맞는 사건이 없어요':'표시할 사건이 없어요'
  return <div className="empty">
    <span>{label}</span>
    {feed&&constrained?<button className="sub-link" onClick={reset}>필터 해제</button>:feed?.rows.length&&settings.hide?<button className="sub-link" onClick={()=>model.configure({hide:false})}>종료도 보기</button>:null}
  </div>
}
function Grip({model}){
  const pointer=useRef(null),suppress=useRef(false)
  const {stage,setStage,goList,collapse,detail,closeDetail}=model
  const expanded=stage==='full'||stage==='read'
  function flip(up){
    if(detail){
      if(up) setStage('read')
      else if(stage==='read') setStage('detail')
      else closeDetail()
    }else if(up) goList()
    else collapse()
  }
  return <button className="grip" aria-label={detail?(expanded?'상세 축소':'상세 펼치기'):(expanded?'목록 접기':'목록 펼치기')} aria-expanded={expanded}
    onPointerDown={e=>{suppress.current=false;pointer.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}}
    onPointerUp={e=>{
      if(pointer.current===null) return
      const offset=e.clientY-pointer.current
      pointer.current=null
      if(Math.abs(offset)>24){suppress.current=true;flip(offset<0)}
    }}
    onPointerCancel={()=>{pointer.current=null}}
    onClick={e=>{if(!suppress.current||e.detail===0)flip(!expanded);suppress.current=false}}><i/></button>
}

export function Panel({model:m}){
  const {stage,phone,detail,visible,items,show,scope,patch,reset,filters,panel,groupIds,goList,search,feed,order,setOrder,location}=m
  const peek=phone&&stage==='peek'
  const [limit,more]=useState(60)
  const [openSort,sort]=useState(false)
  const total=visible.length
  const latest=items[0]
  const criteria=[scope.area,...scope.statuses,scope.window&&'최근 '+scope.window+'분',scope.within&&'화면 안',scope.q&&'검색: '+scope.q].filter(Boolean)
  useEffect(()=>{more(60);sort(false)},[scope,order])
  useEffect(()=>{sort(false)},[stage])
  function sortBy(key){setOrder(key);sort(false);if(panel.current) panel.current.scrollTop=0}
  return <section className="drawer" aria-label="사건 목록과 상세">
    <Grip model={m}/>
    {detail?<Detail model={m}/>:<>
      <div className="row-title">
        {peek?<button className="group-title" onClick={()=>goList()} title="목록 펼치기">최근 상황 <strong>{feed?total:'–'}</strong><I name="up" size={17}/></button>:
          <h2 className="group-title">{groupIds?'같은 위치':'사건 목록'} <strong>{feed?total:'–'}</strong></h2>}
        {peek?<Tool name="search" label="검색" onClick={()=>goList(true)}/>:groupIds?<button className="sub-link" onClick={()=>m.setGroupIds(null)}>전체 목록</button>:<button className="latest" disabled={!latest} onClick={()=>m.choose(latest,'latest')}><I name="pulse" size={17}/>최신 사건</button>}
        <Tool name="filter" label="필터" className={criteria.length?'filtered':''} onClick={()=>show('filters')}>{filters>0&&<small>{filters}</small>}</Tool>
        {phone && <button className="list-switch" onClick={peek?()=>goList():m.collapse}><I name={peek?'list':'map'} size={17}/>{peek?'목록':'지도'}</button>}
      </div>
      {peek?<div className="preview">{latest?<Entry item={latest} model={m} origin="latest"/>:<Empty model={m}/>}</div>:<>
        <div className="search-line">
          <label className="search">
            <I name="search" size={18}/>
            <input id="term" type="text" placeholder="지역, 내용, 소방서, 사건 ID" aria-label="사건 검색" value={scope.q} autoComplete="off"
              onFocus={()=>search(true)} onBlur={()=>search(false)} onChange={e=>patch({q:e.target.value})} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
            {scope.q&&<Tool name="close" label="검색어 지우기" size={16} onClick={()=>patch({q:''})}/>}
          </label>
          <button className="order" aria-expanded={openSort} onClick={()=>sort(!openSort)}>{timing[order]} <I name="down" size={15}/></button>
        </div>
        {openSort && <div className="sort-segment">{Object.entries(timing).map(([key,text])=><button key={key} disabled={key==='distance'&&!location} aria-pressed={order===key} onClick={()=>sortBy(key)}>{text}</button>)}{!location&&<button className="near" onClick={m.locate}>내 위치 켜기</button>}</div>}
        {criteria.length>0?<div className="filters-line"><span>{criteria.join(' · ')}</span><button onClick={reset}>필터 해제</button></div>:
        <div className="tally"><span>전체 {feed?feed.rows.length:'–'}건 · {m.items.filter(i=>i.point).length}건 지도 표시</span><button aria-pressed={m.settings.hide} onClick={()=>m.configure({hide:!m.settings.hide})}><i/>{m.settings.hide?'종료 숨김':'종료 포함'}</button></div>}
        <div className="stream" ref={panel} onScroll={e=>{
          const el=e.currentTarget
          if(el.scrollTop+el.clientHeight>el.scrollHeight-200&&limit<total)more(n=>n+60)
        }}>
          {visible.slice(0,limit).map(item=><Entry key={item.id} item={item} model={m}/>)}
          {!visible.length && <Empty model={m}/>}
          {total>limit&&<button className="more" onClick={()=>more(n=>n+60)}>다음 {Math.min(total-limit,60)}건 보기</button>}
        </div>
      </>}
    </>}
  </section>
}

function Detail({model:m}){
  const item=m.chosen
  const [copied,copy]=useState('')
  const ref=useRef(null)
  const raw=JSON.stringify(item.raw,null,2)
  const changes=m.archive.filter(entry=>entry.item.id===item.id)
  const known=Boolean(item.point)
  const records=[
    ['발생',stamp(item.created)],['변경',stamp(item.modified)],['출동소',item.station],
    ['내용',item.content],['주소',[item.primary,item.secondary].filter(Boolean).join(' · ')],
    ['사건 ID',item.id],
    ['위도 · 경도',known?item.point.map(n=>n.toFixed(6)).join(', '):'좌표 미제공 또는 서울 범위 밖'],
    ['원좌표',[item.raw.lttdVal,item.raw.lgtdVal].filter(Boolean).join(', ')+' · EPSG:5181']
  ]
  async function copyRaw(){
    try{await navigator.clipboard.writeText(raw);copy('원문을 복사했어요.')}
    catch{copy('복사가 차단됐습니다. 아래 원문을 길게 눌러 복사하세요.');if(ref.current)ref.current.open=true}
  }
  useEffect(()=>{
    copy('')
    document.getElementById('detail-back')?.focus({preventScroll:true})
    document.getElementById('details')?.scrollTo(0,0)
  },[item.id])
  return <>
    <div className="detail-top">
      <Tool id="detail-back" name="left" label="이전 화면" onClick={m.closeDetail}/>
      <b>사건 상세</b>
      {known&&<button className="sub-link" onClick={m.pathToMap}><I name="map" size={17}/>지도 보기</button>}
      <Tool name="close" label="상세 닫기" onClick={m.closeDetail}/>
    </div>
    <div className="detail-body" id="details">
      <div className="summary" data-type={item.type}><span className="type-badge"><I name={item.type} size={23}/></span>
        <div><h2>{areaText(item)}</h2><span>{item.type} · {item.status} · {clock(item.created)} <Range item={item} model={m}/></span></div>
      </div>
      {m.expired?<p className="expired">현재 목록에서 빠진 사건입니다. 마지막으로 수신한 정보를 표시합니다.</p>:!m.items.some(i=>i.id===item.id)&&<p className="expired">현재 필터 바깥의 사건입니다. <button onClick={m.reset}>필터 해제</button></p>}
      <dl>{records.map(([term,value])=><div key={term}><dt>{term}</dt><dd>{value||'정보 없음'}</dd></div>)}</dl>
      <h3>상태 기록 <small>열람 중 확인한 변동만 표시</small></h3>
      <ol className="history">
        {changes.length?changes.slice(0,24).map(({at,item,from},i)=><li key={i}><time>{clock(at,true)}</time>{from&&from!==item.status?from+' → ':''}{item.status}</li>):<li><time>{clock(item.modified||item.created,true)}</time>{item.status}</li>}
      </ol>
      <div className="detail-actions">
        <a href={SOURCE} target="_blank" rel="noreferrer"><I name="link" size={16}/>원문 API</a>
        <button onClick={copyRaw}><I name="copy" size={16}/>원문 복사</button>
        {known&&<a href={'https://www.google.com/maps/search/?api=1&query='+item.point.join(',')} target="_blank" rel="noreferrer"><I name="link" size={16}/>외부 지도</a>}
      </div>
      {copied&&<p role="status">{copied}</p>}
      <details ref={ref}><summary>원본 데이터</summary><pre>{raw}</pre></details>
    </div>
  </>
}
const titles={area:'자치구 선택',filters:'표시 필터',alerts:'알림 기록',settings:'설정'}
export function Overlay({model:m}){
  const ref=useRef(null)
  const close=()=>m.show('')
  useEffect(()=>{
    const dlg=ref.current
    const previous=document.activeElement
    dlg.showModal()
    return ()=>{
      dlg.close()
      if(previous?.isConnected)previous.focus?.({preventScroll:true})
    }
  },[])
  return <dialog ref={ref} aria-labelledby="dialog-heading" onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <section>
      <header><h2 id="dialog-heading">{titles[m.overlay]}</h2><Tool name="close" label="닫기" onClick={close}/></header>
      {m.overlay==='filters'?<Filter model={m} close={close}/>:<div className="modal-content">
        {m.overlay==='area'&&<div className="areas">{['',...districts].map(area=><button key={area} aria-pressed={area===m.scope.area} onClick={()=>{m.patch({area});close()}}>{area||'서울 전체'}</button>)}</div>}
        {m.overlay==='settings'&&<Settings model={m}/>}
        {m.overlay==='alerts'&&<>
          <p className="explain">이 탭을 연 뒤 들어온 신규·변경 기록입니다. 최근 250건까지 이 탭에만 남습니다.</p>
          {m.archive.length?m.archive.map(({kind,item,from,at},idx)=><Entry model={m} key={item.id+'-'+at+'-'+idx} item={item} origin="archive" note={(kind==='new'?'신규':'변경')+' · '+item.type+(from&&from!==item.status?' · '+from+' → '+item.status:'')}/>):<div className="empty">아직 새 변경이 없어요.</div>}
        </>}
      </div>}
    </section>
  </dialog>
}
function Filter({model:m,close}){
  const [draft,edit]=useState(m.scope)
  const [hide,setHide]=useState(m.settings.hide)
  const statuses=[...new Set([...draft.statuses,...m.rows.map(i=>i.status)])].sort((a,b)=>a.localeCompare(b,'ko'))
  const n=m.rows.filter(i=>matches(i,draft,hide,m.frame,m.now)).length
  return <>
    <div className="modal-content options">
      <h3>발생 시각</h3>
      <div className="picks">{windows.map(([min,label])=><button key={min} aria-pressed={draft.window===min} onClick={()=>edit({...draft,window:min})}>{label}</button>)}</div>
      <h3>자치구</h3>
      <select value={draft.area} aria-label="자치구" onChange={e=>edit({...draft,area:e.target.value})}>
        <option value="">서울 전체</option>{districts.map(a=><option key={a}>{a}</option>)}
      </select>
      <h3>상태 <small>여러 개 선택</small></h3>
      <div className="picks"><button aria-pressed={!draft.statuses.length} onClick={()=>edit({...draft,statuses:[]})}>전체</button>
        {statuses.map(s=>{
          const has=draft.statuses.includes(s)
          return <button key={s} aria-pressed={has} onClick={()=>edit({...draft,statuses:has?draft.statuses.filter(st=>st!==s):[...draft.statuses,s]})}>{s}</button>
        })}
      </div>
      <Switch label="종료 숨기기" note="상황종료 · 완진 · 병원도착. 직접 선택한 상태는 표시합니다." value={hide} onChange={setHide}/>
      <Switch label="지도 화면 안만" value={draft.within} onChange={v=>edit({...draft,within:v})}/>
    </div>
    <footer><button className="reset" onClick={()=>{edit(initialScope);setHide(false)}}>모두 초기화</button>
      <button className="apply" onClick={()=>{
        m.configure({hide})
        const out={...draft}
        if(out.area===m.scope.area) delete out.area
        m.patch(out)
        close()
      }}>{n}건 보기</button></footer>
  </>
}
function Switch({label,value,onChange,note,disabled}){
  return <button className="toggle" role="switch" aria-checked={value} aria-label={label} disabled={disabled} onClick={()=>onChange(!value)}>
    <span>{label}{note&&<small>{note}</small>}</span><i/>
  </button>
}
function Settings({model:m}){
  const {configure,settings:s,feed}=m
  const [preview,set]=useState('')
  const demo=async name=>{
    const ok=await play(name,false,true)
    set(ok?'미리듣기 재생 · 알림 설정 유지':'이 브라우저에서 재생할 수 없습니다.')
  }
  return <div className="options">
    <h3>자동 조회 간격</h3>
    <div className="picks intervals">
      {[15,30,60,300].map(sec=><button key={sec} aria-pressed={s.interval===sec} onClick={()=>configure({interval:sec})}>{sec<60?sec+'초':sec/60+'분'}</button>)}
    </div>
    <p className="explain">화면을 벗어나면 조회를 멈추고 돌아오면 바로 갱신합니다.</p>
    <Switch label="종료 숨기기" note="상황종료 · 병원도착 · 완진" value={s.hide} onChange={hide=>configure({hide})}/>
    <Switch label="효과음" note="보고 있는 조건의 신규·변경 알림과 버튼 조작음" value={s.sound} onChange={sound=>configure({sound})}/>
    <div className="demos"><button onClick={()=>demo('new')}><I name="sound" size={16}/>신규음 듣기</button><button onClick={()=>demo('update')}><I name="sound" size={16}/>변경음 듣기</button></div>
    {preview&&<p className="explain" role="status">{preview}</p>}
    <Switch label="지도 핀 강조" note="선택한 핀과 최근 단일 핀에 파동을 표시합니다." value={s.pulse} onChange={pulse=>configure({pulse})}/>
    <Switch label="움직임 줄이기" note={m.systemCalm?'기기 설정에 따라 켜져 있습니다.':'핀 파동과 화면 전환 효과를 줄입니다.'} value={s.calm||m.systemCalm} disabled={m.systemCalm} onChange={calm=>configure({calm})}/>
    <div className="credits">
      <h3>자료 안내</h3>
      <p>서울시가 공개한 자료를 보여 주는 비공식 참고용 지도입니다. 지연·누락이 있을 수 있습니다. 긴급 신고는 119입니다.</p>
      <p>원본 {feed?.lines??'–'}건 · 목록 {feed?.rows.length??'–'}건 · 표시 {m.items.length}건<br/>API 시각 {stamp(feed?.sourceTime)} (한국)<br/>마지막 수신 {stamp(feed?.at)}</p>
      <p>위치는 내 위치를 눌렀을 때만 읽습니다. 사건·위치는 기기에 따로 저장하지 않습니다. 도로지도는 보이는 지역의 타일을 OpenStreetMap에서 가져옵니다.</p>
      <a href={SOURCE} target="_blank" rel="noreferrer">서울시 공개 원문 ↗</a>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
      <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">지도 오류 제보 ↗</a>
      <a href="https://github.com/southkorea/seoul-maps" target="_blank" rel="noreferrer">경계 자료 · 통계청 2013 / Lucy Park</a>
      <a href={import.meta.env.BASE_URL+'districts-license.txt'} target="_blank" rel="noreferrer">경계 라이선스 · Apache 2.0</a>
    </div>
  </div>
}
