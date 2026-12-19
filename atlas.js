'use strict'
const $=s=>document.querySelector(s), el=id=>$('#'+id)
const {maps,eras,names,checked,version,sha}=window.snapshot
const canvas=$('canvas'),ctx=canvas.getContext('2d'),img=new Image()
let map,rows=[],hits=[],scale,x,y,w,h,drag,points=[],selection
const clean=s=>s.replace(/^t[12]_/,'').replaceAll('_',' ')
const name=u=>names[u.name]||clean((u.name||'Unknown').split('/').pop().replace(/_ai_|_ai$/,'_')).replace(/_$/,'').trim().toUpperCase()
const color=s=>s.team==1?'#61d8ff':s.team==2?'#ff8878':'#ffda85'
const screen=([a,_,b])=>[x+a*scale,y-b*scale]
const world=(a,b)=>[(a-x)/scale,0,(y-b)/scale]
const on=id=>el(id).checked
const symbols=new Map()
function siteRole(s){
 const id=s.name.slice(3)
 for(const [prefix,type] of Object.entries({airfield:'airport',aircraftcarrier:'aircraft_carrier',longrange:'radar_station',tactical:'tbm',base:'tank_storage',strongpoint:'pillbox',coastal:'artillery',short_sam:'sam',long_sam:'sam',sam_cover:'spaa',spaa:'spaa',fuel:'fuel_storage',ammo:'ammo_storage',destroyer:'destroyer',frigate:'frigate',mlrs:'mlrs'})){
  if(id.startsWith(prefix))return type
 }
 return 'structure'
}
function siteCategory(s){
 const id=s.name.slice(3)
 if(id.startsWith('sam_cover')||id.startsWith('spaa'))return 'short_sam'
 if(id.startsWith('tactical'))return 'mlrs'
 return LEGEND.map(([prefix])=>prefix).find(prefix=>id.startsWith(prefix))||'other'
}
let legendType=null
const framed=new Map()
const LEGEND=[['strongpoint','Strongpoints'],['base','Vehicle depots'],['fuel','Fuel depots'],['ammo','Ammo depots'],['short_sam','Short SAM sites'],['long_sam','Long SAM sites'],['longrange','Radar sites'],['airfield','Airfields'],['coastal','Coastal sites'],['mlrs','Mobile sites']]
// Site summary symbols get a dark plate with a keyline (team colour; yellow for long-range sites) so they read as "sites" and are distinct from the bare unit icons drawn when zoomed in.
function siteIcon(s){
  const type=siteRole(s)
  const key='site'+el('symbols').value+s.team+type+(/^(long_sam|longrange)/.test(s.name.slice(3))?'!':'')
  if(framed.has(key))return framed.get(key)
  const icon=symbol(s,null),w=icon.naturalWidth||22,h=icon.naturalHeight||17,pad=3
  const outline=key.endsWith('!')?'#f6e05e':color(s)
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w+2*pad}" height="${h+2*pad}"><rect width="${w+2*pad}" height="${h+2*pad}" rx="2.5" fill="#000c"/><rect x=".75" y=".75" width="${w+2*pad-1.5}" height="${h+2*pad-1.5}" rx="2" fill="none" stroke="${outline}" stroke-width="1.5"/><image x="${pad}" y="${pad}" width="${w}" height="${h}" xlink:href="${icon.src}"/></svg>`
  const image=new Image();image.onload=queueDraw;image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);framed.set(key,image)
  return image
}
const basic={aircraft_carrier:'ship',frigate:'ship',destroyer:'ship',tank:'medium_tank',ifv:'light_tank',sam:'airdefence',radar_station:'scouting',artillery:'tracked',mlrs:'tracked',tbm:'wheeled'}
function symbol(s,u){
 const style=el('symbols').value
 const preset=style==='nato'?(s.team==1?'iconsNATO':'iconsNATOenemy'):style==='ussr'?'iconsUSSR':'wt'
 const assignment=u&&window.snapshot.assignments[u.name]
 const type=assignment?assignment[preset]:siteRole(s)
 const prefix=style==='nato'?(s.team==1?'nato_ally_':'nato_enemy_'):style==='ussr'?'ussr_':''
 const icons=window.snapshot.icons
 const svg=assignment?icons[type]:icons[prefix+type]||icons[basic[type]||type]||icons.structure
 const key=style+s.team+(assignment?'unit':'site')+type
 if(!symbols.has(key)){
  const image=new Image()
  image.onload=queueDraw
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace(/#(?:fdfcff|fff)\b/gi,color(s)))
  symbols.set(key,image)
 }
 return symbols.get(key)
}
let queued=false
function queueDraw(){
 if(!queued)requestAnimationFrame(()=>{queued=false;draw()})
 queued=true
}

function fit(){scale=Math.min(w,h)/map.size;x=w/2;y=h/2;draw()}
function zoom(f,a=w/2,b=h/2){
 f=Math.max(.75,Math.min(512,scale*map.size/Math.min(w,h)*f))*Math.min(w,h)/map.size/scale
 x=a+(x-a)*f;y=b+(y-b)*f;scale*=f;draw()
}
const tip=el('hoverName')
function nearest(a,b){
 let best,limit=13
  for(const hit of hits){
  if(legendType&&siteCategory(hit.s)!==legendType)continue
  const distance=Math.hypot(hit.a-a,hit.b-b)
  if(distance<=limit){best=hit;limit=distance}
 }
 return best
}
function hover(a,b){
 const hit=nearest(a,b)
 if(!hit||el('measure').classList.contains('active')){tip.hidden=true;return}
 const {s,u}=hit
 const group=rows.find(row=>row.s===s).us
 const shown=u?group.filter(v=>v.world_pos&&v.world_pos[0]===u.world_pos[0]&&v.world_pos[2]===u.world_pos[2]):group
 const labels=[...new Set(shown.map(name))]
 const fallback=shown.some(v=>window.snapshot.assignments[v.name].source==='class')
 const lines=[...labels.slice(0,6)]
 if(labels.length>6)lines.push('+'+(labels.length-6)+' more')
 if(!u)lines.unshift(clean(s.name))
 if(fallback)lines.push('Class-based icon')
 tip.textContent=lines.join('\n')
 tip.style.borderColor=color(s)
 tip.hidden=false
 tip.style.left=Math.max(4,Math.min(a+16,w-tip.offsetWidth-5))+'px'
 tip.style.top=Math.max(4,b+18+tip.offsetHeight>h?b-tip.offsetHeight-15:b+18)+'px'
}
function draw(){
 tip.hidden=true
 ctx.clearRect(0,0,w,h);hits=[]
 const d=map.size*scale
 if(img.naturalWidth)ctx.drawImage(img,x-d/2,y-d/2,d,d)
 ctx.lineWidth=1.5
 for(const {s,us} of rows){
 ctx.strokeStyle=color(s)
 if(on('routes')&&s.route?.points?.length){
 ctx.beginPath();ctx.setLineDash([6,4]);for(const p of s.route.points)ctx.lineTo(...screen(p.world_pos));ctx.stroke();ctx.setLineDash([])
 }
 if(on('rings'))for(const u of us)if(u.world_pos&&u.threat_range>0){
 ctx.beginPath();ctx.arc(...screen(u.world_pos),u.threat_range*scale,0,7);ctx.globalAlpha=.32;ctx.stroke();ctx.globalAlpha=1
 }
 }
  function mark(s,u,representative=u){
  const [a,b]=screen((u||s).world_pos)
  if(a< -10||a>w+10||b< -10||b>h+10)return
  const icon=u?symbol(s,representative):siteIcon(s)
  if(!icon.naturalWidth)return
  const size=Math.min(26,15+3*Math.log2(Math.max(1,d/Math.min(w,h))))*(u ? 0.9 : 1)
  const ratio=size/Math.max(icon.naturalWidth,icon.naturalHeight)
  const iw=icon.naturalWidth*ratio,ih=icon.naturalHeight*ratio
  if(legendType&&siteCategory(s)!==legendType)ctx.globalAlpha=.15
  ctx.drawImage(icon,Math.round(a-iw/2),Math.round(b-ih/2),iw,ih);ctx.globalAlpha=1
  hits.push({a,b,s,u})
  }
  const zoomed=d/Math.min(w,h)>=3
  // Zoomed out: framed site symbols only. Zoomed in: site symbols are removed and only unit icons remain, whatever the Units checkbox says.
  if(zoomed){if(on('units'))for(const {s,us} of rows)for(const u of us)if(u.world_pos&&!u.unplaced)mark(s,u)}
  else for(const {s} of rows)mark(s,null,null)
  if(legendType)for(const {s} of rows)if(siteCategory(s)===legendType){ctx.strokeStyle='#f6e05e';ctx.lineWidth=2;ctx.beginPath();ctx.arc(...screen(s.world_pos),18,0,Math.PI*2);ctx.stroke();ctx.lineWidth=1.5}
 if(selection&&hits.some(hit=>(hit.u||hit.s)===selection)){
  ctx.strokeStyle='white';ctx.beginPath();ctx.arc(...screen(selection.world_pos),14,0,Math.PI*2);ctx.stroke()
 }
 ctx.strokeStyle='#ffe190';ctx.fillStyle='#ffe190';ctx.lineWidth=3;ctx.beginPath()
 for(const p of points){const [a,b]=screen(p);ctx.lineTo(a,b);ctx.fillRect(a-4,b-4,8,8)}ctx.stroke()
 $('output').textContent=points.length===2?(Math.hypot(points[0][0]-points[1][0],points[0][2]-points[1][2])/1000).toFixed(2)+' km · Click to restart':el('measure').classList.contains('active')?'Pick '+(points.length?'end':'start')+' point':(d/Math.min(w,h)).toFixed(1)+'×  ·  '+(100/scale/1000).toFixed(2)+' km per 100 px'
}
function inspect(s,u){
 selection=u||s
 $('article').hidden=false;el('title').textContent=u?name(u):clean(s.name)
 const [a,alt,b]=(u||s).world_pos
 const group=rows.find(r=>r.s===s).us
 const counts=new Map()
 for(const v of group)counts.set(name(v),(counts.get(name(v))||0)+1)
 el('info').textContent=[(s.team?'Team '+s.team:'Neutral')+' · '+clean(s.name),s.kind,'X '+Math.round(a)+'   Z '+Math.round(b)+' m',u&&!s.kind?clean(u.role||'')+(u.threat_range?' · Range '+u.threat_range/1000+' km':''):'',...Array.from(counts,([n,c])=>c+' × '+n)].filter(Boolean).join('\n')
 draw()
}
function filter(){
 selection=null;$('article').hidden=true
 const term=el('query').value.toLowerCase().trim()
 rows=[];el('list').replaceChildren()
 for(const s of map.sides[el('side').selectedIndex]){
 if(s.team==1&&!on('one')||s.team==2&&!on('two'))continue
 const us=s.units_by_era?.[eras[el('era').selectedIndex].id]||[]
 if(s.kind&&!us.length)continue
 if(![s.name,clean(s.name),...us.flatMap(u=>[name(u),u.name,u.role])].join(' ').toLowerCase().includes(term))continue
 const representative=us.length&&us.every(v=>v.name===us[0].name)?us[0]:null
 rows.push({s,us,representative})
 const btn=document.createElement('button')
 btn.textContent=clean(s.name)+'  ·  '+us.length;btn.style.color=color(s)
 const badge=new Image()
 badge.src=symbol(s,representative).src;badge.alt='';btn.prepend(badge)
 btn.onclick=()=>{el('units').checked=true;scale=Math.min(w,h)*28/map.size;x=w/2-s.world_pos[0]*scale;y=h/2+s.world_pos[2]*scale;inspect(s)}
 el('list').append(btn)
 }
 el('count').textContent=rows.length+' sites · '+rows.reduce((n,r)=>n+r.us.length,0)+' unit records'
 draw()
}
function load(){
 map=maps[el('region').selectedIndex];points=[];img.src=map.src;fit();filter()
}
function resize(){
  const oldW=w,oldH=h
  const center=oldW&&oldH?world(oldW/2,oldH/2):null
  w=canvas.clientWidth;h=canvas.clientHeight;canvas.width=w*devicePixelRatio;canvas.height=h*devicePixelRatio;ctx.scale(devicePixelRatio,devicePixelRatio)
  if(center){x=w/2-center[0]*scale;y=h/2+center[2]*scale;draw()}else fit()
}
for(const [prefix,label] of LEGEND){
  const btn=document.createElement('button'),icon=new Image()
  icon.src=siteIcon({name:'t1_'+prefix,team:1}).src;icon.alt=''
  btn.dataset.type=prefix;btn.append(icon,document.createTextNode(label))
  btn.onclick=()=>{legendType=legendType===prefix?null:prefix;renderLegend();draw()}
  el('legendItems').append(btn)
}
function renderLegend(){for(const b of el('legendItems').children){b.classList.toggle('active',b.dataset.type===legendType);b.setAttribute('aria-pressed',String(b.dataset.type===legendType))}}
el('siteLegend').open=true
maps.forEach(m=>el('region').add(new Option(m.label)))
eras.forEach(e=>el('era').add(new Option(e.label)))
el('meta').textContent='Unofficial fan map · War Thunder © Gaijin Entertainment · Missions v'+version+' · Updated '+new Date(checked).toLocaleDateString()+' · '
const link=document.createElement('a');link.href='https://github.com/gszabi99/War-Thunder-Datamine/tree/'+sha;link.textContent='War Thunder Datamine';el('meta').append(link)
el('region').onchange=load
el('symbols').onchange=filter
for(const id of ['era','side','one','two','query'])el(id).oninput=filter
for(const id of ['rings','routes','units'])el(id).onchange=draw
el('sidebarToggle').onclick=()=>{
 const hidden=document.body.classList.toggle('sidebar-hidden')
 el('sidebarToggle').textContent=hidden?'Show menu':'Hide menu'
 el('sidebarToggle').setAttribute('aria-expanded',String(!hidden))
 resize()
}
el('fit').onclick=fit;el('plus').onclick=()=>zoom(2);el('minus').onclick=()=>zoom(.5)
function clearSelection(){
 selection=null
 $('article').hidden=true
 draw()
}
el('close').onclick=clearSelection
el('measure').onclick=e=>{e.target.classList.toggle('active');points=[];draw()}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.offsetX,e.offsetY)}
canvas.onpointerdown=e=>{tip.hidden=true;canvas.setPointerCapture(e.pointerId);drag=[e.offsetX,e.offsetY,x,y]}
canvas.onpointerleave=()=>{tip.hidden=true}
canvas.onpointermove=e=>{if(!drag){hover(e.offsetX,e.offsetY);return}
 {x=drag[2]+e.offsetX-drag[0];y=drag[3]+e.offsetY-drag[1];draw()}}
canvas.onpointercancel=()=>drag=null
canvas.onpointerup=e=>{
 const a=e.offsetX,b=e.offsetY,start=drag;drag=null
 if(!start||Math.hypot(start[0]-a,start[1]-b)>5)return
 if(el('measure').classList.contains('active')){if(points.length===2)points=[];points.push(world(a,b));draw();return}
 const hit=nearest(a,b)
 if(hit)inspect(hit.s,hit.u)
 else if(selection)clearSelection()
}
img.onload=draw;map=maps[0];resize();load();window.onresize=resize


