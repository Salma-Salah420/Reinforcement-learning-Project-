import {network} from '../data/network';
import {phaseAt,CYCLE} from '../model';
import {createTrafficRoutes,sampleRoute} from './routes';
import {TrafficEngine} from './engine';

export const trafficRoutes=createTrafficRoutes(network);
export const traffic=new TrafficEngine(trafficRoutes);
export const controlPoints=['tahrir','bridge','kornish','charles','nil'].map(origin=>{
 const route=trafficRoutes.find(r=>r.origin===origin&&!r.freeTurn)!;
 return {id:origin,group:route.group,pose:sampleRoute(route,route.gate!),gate:route.gate!,route};
});
export function metricsAt(time:number,_demand=1){
 const snapshot=time>=traffic.time-1?traffic.snapshot():traffic.snapshotAt(time);
 const delay=+snapshot.delay.toFixed(1);
 return {...snapshot,delay,phase:phaseAt(time),score:Math.max(0,Math.round(99-delay*.6)),reward:+(-delay/8).toFixed(2),episode:2400+Math.floor(time/CYCLE),progress:Math.min(100,80+time/1000)};
}
