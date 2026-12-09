export const FLOORS=['Ground floor','1st floor','2nd floor','3rd floor'];
export const floorIndex=value=>FLOORS.findIndex(f=>f.toLowerCase()===String(value).trim().toLowerCase());
export function buildGraph(departments){
 const nodes={},edges=[],rooms=[];
 const add=(id,f,x,y,label)=>{nodes[id]={id,f,x,y,label};return id};
 const link=(a,b,kind='walk',weight)=>edges.push({a,b,kind,weight:weight??Math.hypot(nodes[a].x-nodes[b].x,nodes[a].y-nodes[b].y)});
 for(let f=0;f<4;f++){
  const n=k=>f+':'+k;
  add(n('lift'),f,320,190,'Lift');add(n('stairs'),f,560,190,'Stairs');
  add(n('hub'),f,320,140,'Main corridor');add(n('east'),f,560,140,'East corridor');
  add(n('west'),f,80,140,'West corridor');
  link(n('lift'),n('hub'));link(n('stairs'),n('east'));link(n('hub'),n('east'));link(n('hub'),n('west'));
  if(f){link((f-1)+':lift',n('lift'),'lift',100);link((f-1)+':stairs',n('stairs'),'stairs',65);}
  const ds=departments.filter(d=>floorIndex(d.floor)===f).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const groups=[[],[],[]];for(const d of ds){const w=String(d.wing).toLowerCase();groups[w.includes('west')||w.includes('north')?0:w.includes('east')?2:1].push(d);}
  groups.forEach((group,g)=>group.forEach((d,i)=>{
   const x=80+240*g, y=30+i*62, door='door:'+d.id, id='dept:'+d.id;
   // Each wing has a vertical corridor; rooms are offset to its side.
   const ry=y<140?y:230+(i-2)*62;
   add(door,f,x,ry+22,'Department entrance');add(id,f,x+18,ry+22,d.name);
   link(n(['west','hub','east'][g]),door);link(door,id);
   rooms.push({...d,id:String(d.id),f,x:x+18,y:ry,w:185,h:44});
  }));
 }
 add('reception',0,320,225,'Reception');link('reception','0:lift');
 return {nodes,edges,rooms};
}
export function shortestPath(graph,start,end,accessible=false){
 if(!graph.nodes[start]||!graph.nodes[end])return null;
 const dist={[start]:0},prev={},pending=new Set(Object.keys(graph.nodes));
 while(pending.size){
  let u=null;for(const id of pending)if(u===null||(dist[id]??Infinity)<(dist[u]??Infinity))u=id;
  if(!Number.isFinite(dist[u]))break;pending.delete(u);if(u===end)break;
  for(const e of graph.edges){if(accessible&&e.kind==='stairs')continue;const v=e.a===u?e.b:e.b===u?e.a:null;if(v===null||!pending.has(v))continue;const d=dist[u]+e.weight;if(d<(dist[v]??Infinity)){dist[v]=d;prev[v]={u,kind:e.kind};}}
 }
 if(!Number.isFinite(dist[end]))return null;
 const ids=[end],steps=[];while(ids[0]!==start){const p=prev[ids[0]];steps.unshift({from:p.u,to:ids[0],kind:p.kind});ids.unshift(p.u);}
 return {ids,steps,distance:dist[end]};
}
export function mapLinks(content,departments){
 if(!/\b(where|floor|wing|location|directions?|entrance|located)\b/i.test(content)||/call your local emergency|immediate danger|urgent care/i.test(content))return [];
 return departments.filter(d=>String(content).toLowerCase().includes(d.name.toLowerCase())&&floorIndex(d.floor)>=0);
}
