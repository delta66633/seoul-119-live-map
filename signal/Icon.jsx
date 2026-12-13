// 24-unit monoline drawing set shared by the app and map markers.
const paths={
  화재:'M13 2c1 6-6 6-4 12-2-1-3-3-3-5-5 6-1 13 6 13s11-7 6-14l-1 4c0-4-1-8-4-10Z M10 21c-2-3 1-4 2-6 2 2 4 4 2 6',
  구조:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM5.6 5.6l3.6 3.6m5.6 5.6 3.6 3.6M5.6 18.4l3.6-3.6m5.6-5.6 3.6-3.6',
  구급:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  기타:'m10.2 4.4-8 13.8Q1.3 20 3.7 20h16.6q2.4 0 1.5-1.8l-8-13.8q-1.8-2.8-3.6 0ZM12 10v3.5m0 3v.1',
  전체:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  bell:'M4 17h16c-4-5 1-12-8-13-9 1-4 8-8 13Zm6 3q2 2 4 0M12 3V2',
  refresh:'M20 10a8 8 0 1 0-1.3 6M20 4v6h-6',
  gear:'m10 2 4 .1.7 2.5 2 .9 2.2-1.2 2.4 3.4-1.7 2 .1 2.4 2 1.6-1.7 3.9-2.6-.3-1.7 1.6-.2 2.7h-5l-.7-2.4-2.2-1-2.1.9-2.8-3.6 1.5-2.1v-2.1L2 9.5l1.9-4 2.4.4L8 4.5 8.8 2Zm5.6 10a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0Z',
  close:'m6 6 12 12M6 18 18 6',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  filter:'M3 7h5m5 0h8M3 17h10m5 0h3M8 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Zm5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Z',
  map:'m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2Zm6-2v15m6-12v15',
  pin:'M12 22C10 19 4 14 4 10a8 8 0 0 1 16 0c0 4-6 9-8 12Zm3-12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  center:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  layers:'m2 8 10-5 10 5-10 5Zm1 4 9 5 9-5M3 16l9 5 9-5',
  locate:'m12 2 .01 4M12 18v4M2 12h4m12 0h4M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM13.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',down:'m6 9 6 6 6-6',up:'m6 15 6-6 6 6',
  right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',tick:'m4 12 5 5L20 6',
  link:'M13 4h7v7m0-7L9 15m1-10H4v15h15v-6',
  copy:'M9 9h12v12H9zm-5 6H3V3h12v2',
  sound:'M3 9h4l6-5v16l-6-5H3Zm13.5-.5a5 5 0 0 1 0 7m3-10a10 10 0 0 1 0 13',
  timer:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',
  sort:'M6 4v15m-3-4 3 4 3-4M13 5h8m-8 6h6m-6 6h3',
  history:'M4 9a8.5 8.5 0 1 1 1 8M4 4v6h6m2-3v5l4 2',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5M12 7.5v.1',
  pulse:'M2 12h5l3-8 4 16 3-8h5'
}
export function glyph(name){
  if(!Object.hasOwn(paths,name)) return ''
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
}
export function I({name,size=20}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}
export function Tool({name,label,children,size,className='',...props}){
  return <button type="button" className={'tool '+className} title={label} aria-label={label} {...props}><I name={name} size={size}/>{children}</button>
}
