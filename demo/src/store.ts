import {create} from 'zustand';
import {traffic} from './traffic';
export type Layer='lanes'|'flows'|'labels'|'signals'|'buildings';
export const clock={time:0};
type State={time:number;running:boolean;speed:number;demand:number;selected:number;resetId:number;cameraAction:string;cameraId:number;layers:Record<Layer,boolean>;toggleRun:()=>void;setSpeed:(v:number)=>void;setDemand:(v:number)=>void;select:(v:number)=>void;toggleLayer:(v:Layer)=>void;reset:()=>void;camera:(action:string)=>void};
export const useDemo=create<State>((set)=>({time:0,running:!window.matchMedia('(prefers-reduced-motion: reduce)').matches,speed:1,demand:1,selected:0,resetId:0,cameraAction:'reset',cameraId:0,layers:{lanes:true,flows:false,labels:true,signals:true,buildings:true},toggleRun:()=>set(s=>({running:!s.running})),setSpeed:speed=>set({speed}),setDemand:demand=>set({demand}),select:selected=>set({selected}),toggleLayer:layer=>set(s=>({layers:{...s.layers,[layer]:!s.layers[layer]}})),reset:()=>{clock.time=0;traffic.reset();set(s=>({time:0,resetId:s.resetId+1}));},camera:cameraAction=>set(s=>({cameraAction,cameraId:s.cameraId+1}))}));
export function startClock() {
  let last=performance.now(),published=0,frame=0;
  function update(now:number) {
    const delta=Math.min((now-last)/1000,.1);last=now;
    const {running,speed,demand}=useDemo.getState();
    if(running&&!document.hidden) clock.time+=delta*speed;
    traffic.advanceTo(clock.time,demand);
    if(now-published>200){useDemo.setState({time:clock.time});published=now;}
    frame=requestAnimationFrame(update);
  }
  frame=requestAnimationFrame(update);
  return ()=>cancelAnimationFrame(frame);
}
