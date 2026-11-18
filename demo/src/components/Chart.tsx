import {useEffect,useRef} from 'react';
import * as echarts from 'echarts/core';
import {LineChart,BarChart} from 'echarts/charts';
import {GridComponent,TooltipComponent} from 'echarts/components';
import {CanvasRenderer} from 'echarts/renderers';
echarts.use([LineChart,BarChart,GridComponent,TooltipComponent,CanvasRenderer]);
type Props={values:number[];secondary?:number[];color?:string;type?:'line'|'bar';height?:number;labels?:string[];name:string;min?:number;max?:number};
export default function Chart({values,secondary,color='#62cce3',type='line',height=120,labels,name,min,max}:Props){
  const el=useRef<HTMLDivElement>(null);const instance=useRef<echarts.EChartsType|null>(null);
  useEffect(()=>{if(!el.current)return;const chart=echarts.init(el.current);instance.current=chart;const ro=new ResizeObserver(()=>chart.resize());ro.observe(el.current);return()=>{ro.disconnect();chart.dispose();instance.current=null;};},[]);
  useEffect(()=>{instance.current?.setOption({animation:false,grid:{top:10,left:30,right:8,bottom:24},textStyle:{fontFamily:'Manrope',fontSize:10},tooltip:{trigger:'axis',backgroundColor:'#121f2d',borderColor:'#354757',textStyle:{color:'#dce6ec',fontSize:11},confine:true},xAxis:{type:'category',boundaryGap:type==='bar',data:labels||values.map((_,i)=>`${i*5}m`),axisLabel:{color:'#8392a3',fontSize:9,hideOverlap:true},axisLine:{lineStyle:{color:'#293542'}},axisTick:{show:false}},yAxis:{type:'value',min,max,splitNumber:3,axisLabel:{color:'#8191a2',fontSize:9},splitLine:{lineStyle:{color:'#27323e',type:'dashed'}}},series:[{name,type,data:values,smooth:.25,symbol:'none',barMaxWidth:12,itemStyle:{color,borderRadius:[2,2,0,0]},lineStyle:{width:2,color},areaStyle:type==='line'?{color:new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:color+'38'},{offset:1,color:color+'00'}])}:undefined},...(secondary?[{name:'Fixed-time baseline',type:'line',data:secondary,symbol:'none',lineStyle:{color:'#738497',width:1.5,type:'dashed'}}]:[])]},true);},[values,secondary,color,type,labels,name,min,max]);
  return <div ref={el} style={{height}} className="chart" role="img" aria-label={`${name}: ${values.map(v=>v.toFixed(1)).join(', ')}`}/>;
}
