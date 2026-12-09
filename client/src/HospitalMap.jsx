import React,{useMemo,useState,useEffect} from 'react';
import {useSearchParams} from 'react-router-dom';
import {FLOORS,buildGraph,shortestPath} from './navigation.js';
export default function HospitalMap({departments}){
 const [params,setParams]=useSearchParams(),id=params.get('department')||'';
 const graph=useMemo(()=>buildGraph(departments),[departments]);
 const selected=graph.rooms.find(r=>r.id===id);
 const [floor,setFloor]=useState(0),[query,setQuery]=useState(''),[start,setStart]=useState('reception'),[accessible,setAccessible]=useState(false),[zoom,setZoom]=useState(1);
 useEffect(()=>{if(selected)setFloor(selected.f)},[selected?.f,id]);
 const route=selected?shortestPath(graph,start,'dept:'+id,accessible):null;
 const choose=r=>{setParams({department:r.id});setFloor(r.f);setQuery('')};
 const rooms=graph.rooms.filter(r=>r.f===floor),height=Math.max(300,...rooms.map(r=>r.y+r.h+20));
 const results=graph.rooms.filter(r=>(r.name+' '+r.wing+' '+r.floor).toLowerCase().includes(query.toLowerCase()));
 return <section className="hospital-map"><div className="section-heading"><div><div className="eyebrow">HOSPITAL WAYFINDING</div><h1>Hospital Map</h1><p>Fictional demonstration layouts and routes. Not for real navigation or emergency use.</p></div></div>
 <div className="card map-controls"><label>Search departments<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name, floor or wing"/></label>
 <label>Destination<select value={selected?id:''} onChange={e=>{const r=graph.rooms.find(r=>r.id===e.target.value);if(r)choose(r);else setParams({})}}><option value="">Choose department</option>{results.map(r=><option key={r.id} value={r.id}>{r.name} · {r.floor} · {r.wing}</option>)}{selected&&!results.includes(selected)&&<option value={id}>{selected.name}</option>}</select></label>
 {query&&<div className="map-results">{results.length?results.map(r=><button key={r.id} onClick={()=>choose(r)}>{r.name} · {r.floor}</button>):<p>No mapped departments match.</p>}</div>}
 <label>Starting point<select value={start} onChange={e=>setStart(e.target.value)}><option value="reception">Ground floor reception</option>{FLOORS.map((f,i)=><option key={f} value={i+':lift'}>{f} lift</option>)}</select></label>
 <label className="map-check"><input type="checkbox" checked={accessible} onChange={e=>setAccessible(e.target.checked)}/> Wheelchair route (avoid stairs)</label>
 <div className="map-tabs" aria-label="Floor selection">{FLOORS.map((f,i)=><button key={f} aria-pressed={floor===i} onClick={()=>setFloor(i)}>{f}</button>)}</div>
 <div className="map-tabs"><button aria-label="Zoom out" disabled={zoom<=1} onClick={()=>setZoom(z=>Math.max(1,z-.25))}>−</button><span>{Math.round(zoom*100)}%</span><button aria-label="Zoom in" disabled={zoom>=2} onClick={()=>setZoom(z=>Math.min(2,z+.25))}>+</button><button onClick={()=>setZoom(1)}>Reset zoom</button></div></div>
 <div className="card map-scroll" tabIndex={0} aria-label="Scrollable floor map"><svg role="group" aria-label={FLOORS[floor]+' fictional floor plan'} viewBox={'0 0 780 '+height} style={{width:Math.round(100*zoom)+'%',minWidth:Math.round(520*zoom)+'px'}}><rect x="5" y="5" width="770" height={height-10} rx="12" fill="#f0fdfa" stroke="#9abfbc"/>
 {graph.edges.filter(e=>graph.nodes[e.a].f===floor&&graph.nodes[e.b].f===floor).map(e=><line key={e.a+e.b} x1={graph.nodes[e.a].x} y1={graph.nodes[e.a].y} x2={graph.nodes[e.b].x} y2={graph.nodes[e.b].y} stroke="#d3e3e3" strokeWidth="24" strokeLinecap="round"/>)}
 {rooms.map(r=><g key={r.id} role="button" tabIndex={0} aria-label={'Show '+r.name} aria-pressed={id===r.id} onClick={()=>choose(r)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(r)}}}><rect x={r.x} y={r.y} width={r.w} height={r.h} rx="6" fill={id===r.id?'#99e5d8':'#fff'} stroke="#087f7e" strokeWidth="2"/><text x={r.x+8} y={r.y+18} fontSize="12" fill="#174d51">{r.name}</text><text x={r.x+8} y={r.y+34} fontSize="10" fill="#174d51">{r.wing}</text></g>)}
 <rect x="20" y="180" width="140" height="42" rx="6" fill="#e0f2fe"/><text x="30" y="205" fontSize="12">Waiting area</text>
 {Object.values(graph.nodes).filter(n=>n.f===floor&&['Lift','Stairs','Reception'].includes(n.label)).map(n=><g key={n.id}><rect x={n.x-35} y={n.y-13} width="70" height="26" rx="5" fill="#cce9e5" stroke="#087f7e"/><text x={n.x} y={n.y+4} textAnchor="middle" fontSize="11">{n.label}</text></g>)}
 {route?.steps.filter(s=>graph.nodes[s.from].f===floor&&graph.nodes[s.to].f===floor).map(s=><line pointerEvents="none" key={s.from+s.to} x1={graph.nodes[s.from].x} y1={graph.nodes[s.from].y} x2={graph.nodes[s.to].x} y2={graph.nodes[s.to].y} stroke="#087f7e" strokeWidth="5" strokeDasharray="8 4" strokeLinecap="round"/>)}</svg></div>
 <div className="card map-directions" aria-live="polite"><h2>Directions</h2>{id&&!selected?<p>Department has no mapped location.</p>:!selected?<p>Select a department to see a route.</p>:!route?<p>No route available.</p>:<><p>{selected.name} · {selected.floor} · {selected.wing}</p><ol>{route.steps.filter(s=>s.kind!=='walk').map((s,i)=><li key={i}>Take the {s.kind} to {FLOORS[graph.nodes[s.to].f]}.</li>)}<li>Follow the highlighted corridors to {selected.name}.</li></ol><p>Switch floors to view each route segment. Accessibility is illustrative, not verified.</p></>}</div>
 {departments.some(d=>!graph.rooms.some(r=>r.id===String(d.id)))&&<p>Some departments have no supported floor mapping.</p>}</section>
}
