import SheratonReference from './SheratonReference';
import {network} from '../data/network';
import {traffic,controlPoints} from '../traffic';
import {roadGroup,phaseAt,signalColor} from '../model';
import {useDemo} from '../store';
export default function NetworkMap({large=false}:{large?:boolean}){
 const selected=useDemo(s=>s.selected),time=useDemo(s=>s.time);const phase=phaseAt(time);const select=useDemo(s=>s.select);
 return <div className={`network-map ${large?'large':''}`}><svg viewBox="-185 -180 405 370" role="img" aria-label="OpenStreetMap road geometry of Galaa Square, north up">
 <defs><pattern id="mapgrid" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="#25313c" strokeWidth=".5"/></pattern></defs><rect x="-185" y="-180" width="405" height="370" fill="url(#mapgrid)"/>
 {network.waters.map((w,i)=><polygon key={i} points={w.points.map(p=>p.join(',')).join(' ')} fill="#183842"/>)}
 {network.buildings.map(b=><polygon key={b.id} points={b.points.map(p=>p.join(',')).join(' ')} fill="#22313e" stroke="#3a4c59" strokeWidth=".7"/>)}
 {network.parks.map(p=><polygon key={p.id} points={p.points.map(p=>p.join(',')).join(' ')} fill="#254839"/>)}
 {network.roads.map(r=><polyline key={r.id+'-'+r.segment} points={r.points.map(p=>p.join(',')).join(' ')} stroke={roadGroup(r.name)===selected?'#66d9bf':r.layer<0?'#61778b':'#526b7a'} strokeWidth={r.width} fill="none" strokeLinejoin="round" opacity={r.layer<0?.35:1} onClick={()=>{const i=roadGroup(r.name);if(i>=0)select(i);}}/>)}
 {controlPoints.map(({pose,group:i,id})=><g key={id} onClick={()=>select(i)}><title>{`${id} inbound only · demo group ${i+1}`}</title><circle cx={pose.x} cy={pose.z} r={4} fill={{green:'#6ee0b6',amber:'#f0ba6a',red:'#e47d75'}[signalColor(phase,i)]} stroke="#0c1721" strokeWidth="1.5"/></g>)}
 {large&&traffic.vehicles.map(v=><rect key={v.id} x={-(v.width??2.32)/2} y={-v.length/2} width={v.width??2.32} height={v.length} rx=".6" transform={`translate(${v.pose.x} ${v.pose.z}) rotate(${-v.pose.angle*180/Math.PI})`} fill={v.color} opacity={v.opacity}><title>{v.route.id}</title></rect>)}
 <circle r="3" fill="#8adbb4"/><text x="190" y="-146" fill="#b6cbd6" fontSize="16">N</text><path d="M196 -133v25m-5-20 5-8 5 8" stroke="#b6cbd6" fill="none" strokeWidth="2"/>
 </svg>{large&&<SheratonReference compact/>}<span className="map-scale">50 m ━━━━━</span><span className="map-credit">© OpenStreetMap contributors</span></div>;
}
