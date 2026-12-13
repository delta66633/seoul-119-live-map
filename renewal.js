import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './renewal.css';
import districts from './seoul-districts.json';
import {INCIDENT_API_URL,normalizeIncidentSet,filterIncidents,findIncidentChanges,formatFullDateTime,getObservedStatuses,sortIncidentsByAlertTime} from './src/lib/incidents.ts';
import {sound} from './seoul-sound.js';

const paths={
 pulse:'<path d="M2 12h5l3-6 4 13 3-7h5"/>', map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
 bell:'<path d="M5 17h14l-2-4V9a5 5 0 0 0-10 0v4l-2 4Zm5 3h4"/>',
 config:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="17" r="2" fill="currentColor"/>',
 reload:'<path d="M20 7v5h-5M20 12a8 8 0 1 0-2.5 5.8"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
 center:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
 home:'<path d="m3 11 9-8 9 8M6 10v10h12V10"/>', expand:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
 arrow:'<path d="m9 18 6-6-6-6"/>', close:'<path d="m6 6 12 12M6 18 18 6"/>', up:'<path d="m6 15 6-6 6 6"/>',
 plus:'<path d="M5 12h14m-7-7v14"/>', minus:'<path d="M5 12h14"/>',
 fire:'<path d="M13 3c2 5-2 6 1 9 1 0 2-1 2-3a6 6 0 1 1-10 5c0-3 3-5 3-7 0 3 1 3 2 4 1-2 2-5 2-8Z"/>',
 rescue:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="m6 6 4 4m4 4 4 4m0-12-4 4m-4 4-4 4"/>',
 medical:'<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6Z"/>',
 other:'<path d="M12 6v8m0 4h.01"/>'
};
const icon=(n,size=20)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[n]+'</svg>';
const types=['전체','화재','구조','구급','기타'];
const kinds={화재:'fire',구조:'rescue',구급:'medical',기타:'other'};
const get=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaultPrefs={poll:30000,hide:true,pulse:true,motion:false,tiles:0};
let prefs={...defaultPrefs};
try{const p=JSON.parse(localStorage.getItem('seoul119-prefs-v2')||'{}');for(const k of ['hide','pulse','motion'])if(typeof p[k]==='boolean')prefs[k]=p[k];if([15000,30000,60000,300000].includes(p.poll))prefs.poll=p.poll;if([0,1].includes(p.tiles))prefs.tiles=p.tiles;}catch{}
const save=()=>{try{localStorage.setItem('seoul119-prefs-v2',JSON.stringify(prefs));}catch{}};
const state={rows:[],previous:null,filtered:[],tab:'map',type:'전체',statuses:[],district:'',query:'',visibleOnly:false,fetched:0,sourceTime:0,error:'',busy:false,limit:35,selected:null,changes:new Map(),seen:new Map(),count:0};
const dt=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const formatKST=t=>t?dt.format(t):'—';
function infoTime(inc){
 const x=inc.occurredAt;
 if(!/^\d{14}$/.test(x))return NaN;
 return Date.parse(x.slice(0,4)+'-'+x.slice(4,6)+'-'+x.slice(6,8)+'T'+x.slice(8,10)+':'+x.slice(10,12)+':'+x.slice(12,14)+'+09:00');
}
function ago(inc){
 const t=infoTime(inc);if(!Number.isFinite(t))return '';
 const m=Math.floor((Date.now()-t)/60000);
 if(m<0)return '발생 시각 기준';if(m<1)return '방금';if(m<60)return m+'분 전';if(m<1440)return Math.floor(m/60)+'시간 전';return Math.floor(m/1440)+'일 전';
}
const control=(id,label,i)=>'<button class="iconbutton" id="'+id+'" type="button" title="'+label+'" aria-label="'+label+'">'+icon(i)+'</button>';
const nav=(key,label,i)=>'<button type="button" data-tab="'+key+'" aria-pressed="false">'+icon(i)+'<span>'+label+'</span>'+(key==='alerts'?'<b id="unread" hidden></b>':'')+'</button>';
get('root').innerHTML=[
 '<a class="skip" href="#records">목록으로 건너뛰기</a><div class="workspace" data-tab="map">',
 '<header class="mast"><a class="brand" href="./" aria-label="서울 119 상황지도 홈"><span class="emblem">'+icon('pulse',24)+'</span><span><small>SEOUL PUBLIC DATA</small><strong>서울 119 상황지도</strong></span></a>',
 '<div class="mast-right"><div class="connection" role="status"><i id="dot"></i><span id="connection">데이터 연결 중</span></div>'+control('refresh','새로고침','reload')+'</div></header>',
 '<section class="dashboard"><aside class="rail" aria-label="출동 목록">',
 '<div class="rail-top"><div class="eyebrow"><span>01</span> DISPATCH MONITOR</div><div class="title-row"><h1 id="rail-title">출동 현황</h1><small id="clock">서울 · KST</small></div>',
 '<p class="subtext" id="rail-desc">서울시 공개 출동 기록을 확인하세요.</p>',
 '<div class="searchbox">'+icon('search',19)+'<input id="search" type="search" placeholder="주소, 내용, 출동소 검색" aria-label="주소, 내용, 출동소, 사건 번호 검색"><button id="filter-toggle" type="button" aria-expanded="false" aria-controls="extra" title="상태와 자치구 필터">'+icon('config',19)+'<span class="sr">추가 필터</span><b id="filter-count" hidden></b></button></div>',
 '<div id="types" class="types" aria-label="유형 필터"></div><section id="extra" class="extra" hidden><label for="district">자치구</label><select id="district"></select><div class="sr" id="status-label">상태 필터</div><div id="statuses" class="chips" role="group" aria-labelledby="status-label"></div><button id="clear" type="button" class="plain">필터 초기화</button></section>',
 '<div id="rail-metrics" class="rail-metrics"><div><strong id="count">—</strong><span id="count-label">표시 건수</span></div><div><strong id="total">—</strong><span>수신 기록</span></div><button id="latest" type="button" class="plain">최신 사건 '+icon('arrow',16)+'</button></div></div>',
 '<div id="records" class="records" tabindex="-1" aria-label="출동 기록"></div>',
 '<footer class="rail-foot"><a href="https://scpm.seoul.go.kr/now/safety" rel="noopener noreferrer" target="_blank">서울시 스마트서울뷰 ↗</a><span>비공식 참고용 · 긴급 신고 119</span></footer></aside>',
 '<section class="map-area" aria-label="서울 출동 지도"><div id="map" aria-label="서울 지도"></div><div class="map-cap"><span class="eyebrow">02 &nbsp; MAP VIEW</span><strong>서울 · SEOUL</strong><small id="map-subtitle">표시할 기록 확인 중</small></div>',
 '<div class="map-tools">'+control('zoom-in','확대','plus')+control('zoom-out','축소','minus')+control('map-home','서울 전체 보기','home')+control('locate','내 위치 보기','center')+'</div>',
 '<div class="types map-types" id="map-types" aria-label="지도 유형 필터">'+types.map(t=>'<button type="button" class="type-choice '+(kinds[t]||'all')+'" data-type="'+t+'" aria-pressed="'+(t==='전체')+'">'+(kinds[t]?icon(kinds[t],14):'')+t+'</button>').join('')+'</div>',
 '<div class="map-bottom"><label class="scope"><input id="bounds" type="checkbox"> 보이는 지도만</label><button id="layer" type="button" class="scope">지도 바꾸기</button></div><div id="map-state" class="map-state" role="status" hidden></div>',
 '<div id="map-preview" class="map-preview" hidden></div></section></section>',
 '<nav class="dock" aria-label="하단 탐색">'+nav('map','지도','map')+nav('list','목록','list')+nav('alerts','알림','bell')+nav('settings','설정','config')+'</nav>',
 '<div id="toast" class="toast" role="status" hidden></div>',
 '<dialog id="details" aria-labelledby="detail-title"><div class="dialog-body" id="detail-body"></div></dialog><div class="sr" aria-live="polite" id="notice"></div>',
 '</div>'
].join('');
const frame=document.querySelector('.workspace');
const records=get('records');
const reduce=()=>prefs.motion||matchMedia('(prefers-reduced-motion: reduce)').matches;
function typeBadge(i){return '<span class="typebadge '+kinds[i.type]+'">'+icon(kinds[i.type],19)+'</span>';}
const districtNames='종로구 중구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 마포구 양천구 강서구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구'.split(' ');
const districtOf=i=>districtNames.includes(i.districtName)?i.districtName:districtNames.find(d=>(i.address1||'').includes(d))||'미상';
const showNotice=t=>{get('notice').textContent=t;const e=get('map-state');if(state.tab==='map'){e.textContent=t;e.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(paintTileState,2800);} };
let map, tiles, outlines, districtLabels, markers, userPin, tileSuccess=false,tileError=0,tileFailed=false, noticeTimer, pendingLayerTimer, timer, toastTimer, tileCycle=0, lastFocus, endSwipe=null;
const provider={url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',credit:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'};
const outlineCredit='경계: <a href="https://github.com/southkorea/seoul-maps">통계청 2013 / seoul-maps</a>';
function paintTileState(){
 const e=get('map-state');
 if(tileFailed){e.textContent='도로 타일 연결이 끊겨 자치구 경계로 표시합니다.';e.hidden=false;}
 else if(!tileSuccess){e.textContent='배경 지도 불러오는 중…';e.hidden=false;}
 else e.hidden=true;
}
function chooseTiles(i,saveChoice=false){
 if(!map)return;
 if(saveChoice){prefs.tiles=i;save();}
 const id=++tileCycle;tileFailed=false;tileSuccess=false;tileError=0;clearTimeout(pendingLayerTimer);
 if(tiles)map.removeLayer(tiles);
 get('layer').textContent=i===1?'도로 지도 ↔':'자치구 지도 ↔';
 get('layer').onclick=()=>chooseTiles(1-i,true);
 if(i===1){
 tileSuccess=true;map.addLayer(districtLabels);paintTileState();return;
 }
 map.removeLayer(districtLabels);
 tiles=L.tileLayer(provider.url,{maxZoom:19,attribution:provider.credit,keepBuffer:2});
 const evaluate=()=>{
 if(id!==tileCycle||tileSuccess)return;
 tileFailed=true;map.addLayer(districtLabels);paintTileState();
 };
 tiles.on('tileload',()=>{if(id!==tileCycle)return;tileSuccess=true;tileFailed=false;map.removeLayer(districtLabels);paintTileState();});
 tiles.on('tileerror',()=>{if(id!==tileCycle)return;if(++tileError>=3&&!tileSuccess){clearTimeout(pendingLayerTimer);pendingLayerTimer=setTimeout(evaluate,650);}});
 tiles.addTo(map);pendingLayerTimer=setTimeout(evaluate,9000);paintTileState();
}
function initMap(){
 try{
 map=L.map('map',{zoomControl:false,scrollWheelZoom:false,preferCanvas:true,minZoom:8,maxZoom:19,worldCopyJump:true,zoomSnap:.5,tapHold:true}).setView([37.5665,126.978],10.5);
 map.attributionControl.setPrefix(false);
 map.createPane('districtBackdrop');map.getPane('districtBackdrop').style.zIndex='190';
 outlines=L.geoJSON(districts,{pane:'districtBackdrop',interactive:false,attribution:outlineCredit,style:{color:'#6e9e8d',weight:1.1,fillColor:'#c7e0cf',fillOpacity:.76}}).addTo(map);
 districtLabels=L.layerGroup();
 outlines.eachLayer(g=>{
  const p=g.getCenter();
  L.marker(p,{interactive:false,keyboard:false,zIndexOffset:-2000,icon:L.divIcon({className:'district-name',html:esc(g.feature.properties.name),iconSize:[70,18],iconAnchor:[35,9]})}).addTo(districtLabels);
 });
 markers=L.layerGroup().addTo(map);
 map.on('moveend',()=>{if(state.visibleOnly)apply();else drawMap();});
 chooseTiles(prefs.tiles);
 new ResizeObserver(()=>map.invalidateSize({pan:false})).observe(get('map'));
 }catch{tileFailed=true;paintTileState();}
}
function valid(i){return i?.geo.valid&&Number.isFinite(i.geo.latitude)&&Number.isFinite(i.geo.longitude);}
function focusMap(i){
 if(!map||!valid(i))return;
 const p=[i.geo.latitude,i.geo.longitude],z=Math.max(13,map.getZoom());
 if(reduce())map.setView(p,z,{animate:false});else map.flyTo(p,z,{duration:.6});
}
function drawMap(){
 get('map-subtitle').textContent=state.filtered.filter(valid).length.toLocaleString('ko-KR')+'건 지도 표시';
 const quick=get('map-types');if(quick)for(const b of quick.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.type===state.type));
 if(!map||!markers)return;
 markers.clearLayers();
 const groups=new Map();
 for(const i of state.filtered){if(!valid(i))continue;const p=map.project([i.geo.latitude,i.geo.longitude]);const z=map.getZoom();const step=z<12?53:z<14?38:0;const k=step?Math.floor(p.x/step)+','+Math.floor(p.y/step):i.geo.latitude.toFixed(4)+','+i.geo.longitude.toFixed(4);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);}
 for(const bucket of groups.values()){
 const i=bucket[0];
 const selected=bucket.some(x=>x.id===state.selected?.id),pulse=prefs.pulse&&!reduce()&&bucket.some(x=>state.seen.has(x.id)&&Date.now()-state.seen.get(x.id)<120000);
 const centroid=[bucket.reduce((s,x)=>s+x.geo.latitude,0)/bucket.length,bucket.reduce((s,x)=>s+x.geo.longitude,0)/bucket.length];
 const cluster=bucket.length>1&&map.getZoom()<14;
 const m=L.marker(centroid,{
 title:[i.type,districtOf(i),bucket.length>1?bucket.length+'건':''].filter(Boolean).join(' · '),
 icon:L.divIcon({className:'incident-marker '+(cluster?'marker-cluster':kinds[i.type])+(selected?' is-selected':'')+(pulse?' pulse':''),
 html:cluster?'<span>'+bucket.length+'</span>':icon(kinds[i.type],16)+(bucket.length>1?'<b>'+bucket.length+'</b>':''),iconSize:[31,31],iconAnchor:[15,15]})
 });
 m.on('click',()=>{
 if(bucket.length===1){openDetail(i.id);return;}
 if(cluster){map.setView(centroid,Math.min(14,map.getZoom()+1.5),{animate:!reduce()});return;}
 const host=document.createElement('div');host.className='overlap';
 const title=document.createElement('strong');title.textContent='같은 위치 '+bucket.length+'건';host.append(title);
 for(const item of bucket){const b=document.createElement('button');b.type='button';b.textContent=item.type+' · '+(item.detail||districtOf(item));b.onclick=()=>{map.closePopup();openDetail(item.id);};host.append(b);}
 m.bindPopup(host).openPopup();
 });markers.addLayer(m);
 }
 const p=state.filtered[0],v=get('map-preview');
 v.hidden=!p;
 if(p){v.innerHTML='<button type="button" data-open="'+esc(p.id)+'">'+typeBadge(p)+'<span><small>가장 최근 · '+esc(ago(p))+'</small><strong>'+esc(districtOf(p)+' · '+(p.detail||p.type))+'</strong></span>'+icon('arrow',17)+'</button>';}
}
function updateConnection(){
 const el=get('connection'),dot=get('dot');
 let label='데이터 연결 중',tone='waiting';
 if(state.error){label=state.fetched?'연결 끊김 · 이전 기록':'데이터 연결 실패';tone='bad';}
 else if(!navigator.onLine){label='오프라인';tone='bad';}
 else if(state.sourceTime&&Date.now()-state.sourceTime>Math.max(120000,prefs.poll*2)){label='데이터 갱신 지연';tone='waiting';}
 else if(state.fetched){label='데이터 연결됨';tone='good';}
 el.textContent=label;dot.dataset.tone=tone;
 get('clock').textContent=state.fetched?'수신 '+formatKST(state.fetched)+' KST':'서울 · KST';
 get('refresh').disabled=state.busy;get('refresh').classList.toggle('spinning',state.busy&&!reduce());
}
function apply(){
 const opts={type:state.type,statuses:state.statuses,search:state.query,hideEnded:prefs.hide};
 let seq=filterIncidents(state.rows,opts);
 if(state.district)seq=seq.filter(i=>districtOf(i)===state.district);
 if(state.visibleOnly&&map)seq=seq.filter(i=>valid(i)&&map.getBounds().contains([i.geo.latitude,i.geo.longitude]));
 state.filtered=seq;drawMap();render();
}
function renderFilters(){
 const selection=state.district;
 const districts=[...new Set([...districtNames,...state.rows.map(districtOf)])].sort((a,b)=>a.localeCompare(b,'ko'));
 get('district').innerHTML='<option value="">전체 자치구</option>'+districts.map(d=>'<option value="'+esc(d)+'">'+esc(d)+'</option>').join('');
 get('district').value=selection;
 get('statuses').innerHTML=getObservedStatuses(state.rows).map(v=>'<button type="button" data-status="'+esc(v)+'" aria-pressed="'+state.statuses.includes(v)+'">'+esc(v)+'</button>').join('')||'<span class="muted">기록이 수신되면 상태를 선택할 수 있습니다.</span>';
 get('types').innerHTML=types.map(t=>'<button type="button" class="type-choice '+(kinds[t]||'all')+'" data-type="'+t+'" aria-pressed="'+(state.type===t)+'">'+(kinds[t]?icon(kinds[t],15):'')+t+'</button>').join('');
 const n=state.statuses.length+Number(!!state.district);get('filter-count').textContent=n;get('filter-count').hidden=!n;
}
function row(i,alert){
 return '<button type="button" class="record" data-open="'+esc(i.id)+'">'+typeBadge(i)+'<span class="record-copy"><strong>'+esc(i.detail||i.type)+'</strong><span>'+esc([districtOf(i),i.address1&&i.address1!==districtOf(i)?i.address1:'',i.station].filter(Boolean).join(' · '))+'</span></span><span class="record-meta"><span class="status-pill">'+esc(i.status)+'</span><small>'+esc(alert?i.updatedAt?.slice(-8)||i.occurredLabel:i.occurredLabel)+(alert?'':' · '+esc(ago(i)))+'</small></span></button>';
}
function settings(){
 return '<div class="setting-page"><div class="setting-group"><h2>갱신 간격</h2><div class="chips">'+[15,30,60,300].map(v=>'<button type="button" data-poll="'+(v*1000)+'" aria-pressed="'+(prefs.poll===v*1000)+'">'+(v===300?'5분':v+'초')+'</button>').join('')+'</div></div>'+
 '<div class="setting-group"><h2>화면과 알림</h2>'+
 [['hide','종료 기록 숨기기','상황종료·병원도착·완진'],['pulse','새 마커 강조','변경 직후 지도에 표시'],['motion','모션 줄이기','지도 이동과 시각 효과 최소화'],['sound','알림 효과음','이 기기에서 직접 켠 뒤에만 재생']].map(([k,label,sub])=>'<label class="toggle"><span><strong>'+label+'</strong><small>'+sub+'</small></span><input type="checkbox" data-setting="'+k+'" '+((k==='sound'?sound.active:prefs[k])?'checked':'')+'></label>').join('')+
 '<button type="button" id="sound-test" class="plain">효과음 미리 듣기</button></div><div class="setting-group"><h2>데이터 연결 정보</h2><p>마지막 수신: '+formatKST(state.fetched)+' KST<br>출처 응답: '+formatKST(state.sourceTime)+' KST<br>출처 기록: '+(state.fetched?state.count.toLocaleString('ko-KR'):'—')+'건</p><a href="'+INCIDENT_API_URL+'" target="_blank" rel="noopener noreferrer">서울시 원문 API ↗</a><p>새 알림은 사이트가 열려 있을 때만 제공됩니다. 이 앱은 공식 신고 채널이 아닙니다.</p></div></div>';
}
function render(){
 const alerts=state.tab==='alerts',config=state.tab==='settings';
 get('rail-title').textContent=alerts?'최근 변경':config?'설정':'출동 현황';
 get('rail-desc').textContent=alerts?'서울시 자료의 업데이트 시각 기준입니다.':config?'갱신과 알림을 내 기기에 맞게 설정합니다.':'서울시 공개 출동 기록을 확인하세요.';
 get('count').textContent=state.fetched?state.filtered.length.toLocaleString('ko-KR'):'—';
 get('total').textContent=state.fetched?state.count.toLocaleString('ko-KR'):'—';
 get('latest').disabled=!state.filtered.length;
 for(const el of [get('types'),document.querySelector('.searchbox'),get('rail-metrics')])el.hidden=config;
 if(config)get('extra').hidden=true;else get('extra').hidden=get('filter-toggle').getAttribute('aria-expanded')!=='true';
 updateConnection();
 if(config){records.innerHTML=settings();return;}
 const seq=alerts?sortIncidentsByAlertTime(state.filtered):state.filtered;
 const hold=records.scrollTop;
 const err=state.error?'<div class="inline-error" role="status">서울시 데이터 연결에 실패했습니다.'+(state.fetched?' 마지막 수신 기록을 표시 중입니다.':'')+' <button type="button" data-retry>다시 시도</button></div>':'';
 const body=seq.slice(0,state.limit).map(i=>row(i,alerts)).join('');
 const fallback=state.fetched?'조건에 맞는 기록이 없습니다.':state.error?'연결을 확인한 뒤 다시 시도해 주세요.':'서울시 공개 기록을 불러오는 중입니다.';
 records.innerHTML=err+(body||'<div class="empty"><span>'+icon(alerts?'bell':'list',26)+'</span><strong>'+fallback+'</strong>'+(state.fetched?'<button type="button" data-reset class="plain">필터 초기화</button>':'')+'</div>')+(seq.length>state.limit?'<button type="button" id="more" class="more">기록 더 보기 · '+Math.min(35,seq.length-state.limit)+'건</button>':'');
 records.scrollTop=hold;
}
function switchTab(tab){
 const prev=state.tab;
 state.tab=tab;frame.dataset.tab=tab;
 for(const b of document.querySelectorAll('[data-tab]'))if(b instanceof HTMLButtonElement)b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
 if(tab==='alerts'){state.changes.clear();unread();}
 if(tab!==prev){state.limit=35;records.scrollTop=0;}
 render();
 if(tab==='map')requestAnimationFrame(()=>map?.invalidateSize({pan:false}));
}
function unread(){const e=get('unread');e.hidden=!state.changes.size;e.textContent=state.changes.size>9?'9+':String(state.changes.size);}
function showToast(changes){
 const i=changes[0].incident,e=get('toast');
 e.hidden=false;
 e.innerHTML='<button type="button" data-open="'+esc(i.id)+'">'+typeBadge(i)+'<span><strong>'+esc(changes.length>1?changes.length+'건 새로 갱신':changes[0].kind==='new'?'신규 출동 기록':'출동 상태 변경')+'</strong><small>'+esc(districtOf(i)+' · '+(i.detail||i.type))+'</small></span></button><button type="button" id="toast-close" aria-label="알림 닫기">'+icon('close',19)+'</button>';
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.hidden=true,6600);
}
function setQuery(v){state.query=v;state.limit=35;records.scrollTop=0;apply();}
function reset(){
 state.type='전체';state.statuses=[];state.district='';state.visibleOnly=false;get('bounds').checked=false;get('search').value='';
 renderFilters();setQuery('');sound.play('filter');
}
function openDetail(id){
 const i=state.rows.find(x=>x.id===id);
 if(!i){showNotice('현재 공개 목록에 없는 기록입니다.');return;}
 state.selected=i;lastFocus=document.activeElement;
 sound.play('select');if(state.tab==='map')focusMap(i);drawMap();
 const coordinates=valid(i)?i.geo.latitude.toFixed(6)+', '+i.geo.longitude.toFixed(6):'제공 좌표 없음 / 서울 범위 밖';
 const link=valid(i)?'<a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query='+encodeURIComponent(i.geo.latitude+','+i.geo.longitude)+'">외부 지도 ↗</a>':'';
 const fields=[['발생 시각',formatFullDateTime(i.occurredAt)+' KST'+(ago(i)?' · '+ago(i):'')],['출처 갱신',i.updatedAt||'—'],['주소',[i.address1,i.address2].filter(Boolean).join(' · ')||districtOf(i)],['출동소',i.station||'—'],['사건 번호',i.id],['지도 좌표',coordinates],['출처 좌표',[i.sourceCoord.x,i.sourceCoord.y].join(', ')+' · '+i.sourceCoord.crs]];
 get('detail-body').innerHTML='<header class="detail-head">'+typeBadge(i)+'<span><small>'+esc(i.type+' · '+districtOf(i))+'</small><h2 id="detail-title">'+esc(i.detail||i.type)+'</h2></span>'+control('close-detail','상세 닫기','close')+'</header><p class="live-status">공개 자료 상태 <b>'+esc(i.status)+'</b></p><dl>'+fields.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl><div class="detail-actions">'+(valid(i)?'<button type="button" id="show-on-map">지도에서 보기</button>':'')+link+'<a target="_blank" rel="noopener noreferrer" href="'+INCIDENT_API_URL+'">원문 API ↗</a></div><details><summary>원본 데이터 (API)</summary><button type="button" id="copy-raw" class="plain">원문 복사</button><pre>'+esc(JSON.stringify(i.raw,null,2))+'</pre></details>';
 const d=get('details');if(!d.open)d.showModal();
 get('close-detail').onclick=()=>d.close();
 if(valid(i))get('show-on-map').onclick=()=>{d.close();switchTab('map');requestAnimationFrame(()=>focusMap(i));};
 get('copy-raw').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(i.raw,null,2));get('copy-raw').textContent='복사됨';}catch{get('copy-raw').textContent='복사 권한 없음 · 아래에서 직접 선택';}};
}
get('details').addEventListener('click',e=>{if(e.target===get('details'))get('details').close();});
get('details').addEventListener('close',()=>{if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});else records.focus({preventScroll:true});});
async function refresh(manual=false){
 if(state.busy)return;
 clearTimeout(timer);state.busy=true;updateConnection();if(manual)sound.play('refresh');
 try{
 const controller=new AbortController();const deadline=setTimeout(()=>controller.abort(),12000);
 let r;try{r=await fetch(INCIDENT_API_URL,{headers:{Accept:'application/json'},cache:'no-store',signal:controller.signal});}finally{clearTimeout(deadline);}
 if(!r.ok)throw Error('HTTP '+r.status);
 const data=await r.json();
 if(data.code!==200||!Array.isArray(data.object))throw Error('unexpected data');
 const next=normalizeIncidentSet(data.object);
 const changes=findIncidentChanges(state.previous,next);
 state.error='';state.rows=[...new Map(next.map(x=>[x.id,x])).values()];
 state.previous=state.rows;state.fetched=Date.now();state.count=Number(data.lines)||state.rows.length;
 const upstream=Number(data.time);state.sourceTime=upstream>1e12&&upstream<state.fetched+120000?upstream:0;
 for(const [id,t] of state.seen)if(Date.now()-t>=120000)state.seen.delete(id);
 if(changes.length){
 for(const ch of changes){if(state.tab!=='alerts')state.changes.set(ch.incident.id,ch.kind);state.seen.set(ch.incident.id,Date.now());}unread();
 if(!document.hidden){sound.play(changes.some(c=>c.kind==='new')?'new':'updated');showToast(changes);}
 }
 renderFilters();apply();
 }catch{state.error='데이터 연결 실패';render();}
 finally{state.busy=false;updateConnection();schedule();}
}
function schedule(){clearTimeout(timer);timer=setTimeout(()=>refresh(),document.hidden?Math.max(prefs.poll,300000):prefs.poll);}
document.querySelector('.skip').onclick=e=>{e.preventDefault();switchTab('list');records.focus();};
get('refresh').onclick=()=>refresh(true);
get('latest').onclick=()=>{if(state.filtered[0])openDetail(state.filtered[0].id);};
get('filter-toggle').onclick=()=>{const b=get('filter-toggle'),v=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(v));get('extra').hidden=!v;};
get('search').addEventListener('input',e=>setQuery(e.target.value));
get('district').onchange=e=>{state.district=e.target.value;renderFilters();setQuery(state.query);sound.play('filter');};
get('bounds').onchange=e=>{state.visibleOnly=e.target.checked;setQuery(state.query);sound.play('filter');};
get('clear').onclick=reset;
get('zoom-in').onclick=()=>map?.zoomIn();
get('zoom-out').onclick=()=>map?.zoomOut();
get('map-home').onclick=()=>map?.setView([37.5665,126.978],10.5,{animate:!reduce()});
get('locate').onclick=()=>{
 if(!navigator.geolocation||!map){showNotice('이 브라우저에서 현재 위치를 사용할 수 없습니다.');return;}
 navigator.geolocation.getCurrentPosition(pos=>{
 const p=[pos.coords.latitude,pos.coords.longitude];
 if(userPin)map.removeLayer(userPin);
 userPin=L.circleMarker(p,{radius:8,color:'#fff',weight:3,fillColor:'#246bd0',fillOpacity:1}).addTo(map);
 map.setView(p,14,{animate:!reduce()});
 },()=>showNotice('위치를 확인할 수 없습니다. 브라우저의 위치 권한을 확인해 주세요.'),{timeout:8000,maximumAge:60000});
};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.tab)switchTab(b.dataset.tab);
 if(b.dataset.open){get('toast').hidden=true;openDetail(b.dataset.open);}
 if(b.dataset.type){state.type=b.dataset.type;renderFilters();setQuery(state.query);(b.closest('#map-types')?b:get('types').querySelector('[data-type="'+b.dataset.type+'"]'))?.focus({preventScroll:true});sound.play('filter');}
 if(b.dataset.status){const v=b.dataset.status;state.statuses=state.statuses.includes(v)?state.statuses.filter(x=>x!==v):[...state.statuses,v];renderFilters();[...get('statuses').querySelectorAll('button')].find(x=>x.dataset.status===v)?.focus({preventScroll:true});setQuery(state.query);sound.play('filter');}
 if(b.dataset.poll){prefs.poll=Number(b.dataset.poll);save();schedule();render();records.querySelector('[data-poll="'+prefs.poll+'"]')?.focus({preventScroll:true});}
 if(b.hasAttribute('data-retry'))refresh(true);
 if(b.hasAttribute('data-reset'))reset();
 if(b.id==='more'){state.limit+=35;render();}
 if(b.id==='toast-close')get('toast').hidden=true;
 if(b.id==='sound-test')void (async()=>{if(sound.active||await sound.enable()){sound.play('test');render();get('sound-test')?.focus();}else showNotice('오디오 재생이 차단됐습니다.');})();
});
records.addEventListener('change',async e=>{
 const k=e.target.dataset.setting;if(!k)return;
 if(k==='sound'){if(!e.target.checked)sound.disable();else if(await sound.enable())sound.play('test');else showNotice('오디오 재생이 차단됐습니다.');}
 else {prefs[k]=e.target.checked;save();}
 frame.classList.toggle('less-motion',reduce());apply();records.querySelector('[data-setting="'+k+'"]')?.focus({preventScroll:true});
});
get('toast').addEventListener('touchstart',e=>{endSwipe=e.touches[0].clientY;},{passive:true});
get('toast').addEventListener('touchend',e=>{if(endSwipe!=null&&endSwipe-e.changedTouches[0].clientY>36)get('toast').hidden=true;endSwipe=null;},{passive:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();else schedule();});
window.addEventListener('online',()=>refresh());
window.addEventListener('offline',updateConnection);
frame.classList.toggle('less-motion',reduce());
initMap();renderFilters();switchTab('map');refresh();

