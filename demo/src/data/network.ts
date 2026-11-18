import raw from './network.json';
import type {Point} from '../model';
export type Road={id:string;segment:number;name:string;arabic:string;points:Point[];sourcePoints:Point[];nodeIds:string[];lanes:number;lanesVerified:boolean;width:number;oneway:string;layer:number;length:number;tags:Record<string,string>};
export type Building={id:string;name:string;points:Point[];holes:Point[][];roofPoint:Point;height:number;heightVerified:boolean;tags:Record<string,string>};
export const network=raw as unknown as {origin:{longitude:number;latitude:number};bounds:number[];roads:Road[];buildings:Building[];parks:{id:string;points:Point[]}[];waters:{id:string;points:Point[]}[];trees:Point[];paths:Road[];mappedFeatures:{id:string;point:Point;tags:Record<string,string>}[];source:string;retrieved:string};
// Group assignment follows the road containing each OSM signal node. Groups are
// demonstration UI categories, not a claim about the installed controller topology.
const demoSignalGroups:Record<string,number>={'14333928477':0,'14333928495':1,'14333928476':2,'6788354466':3};
export const mappedSignals=network.mappedFeatures.filter(f=>f.tags.highway==='traffic_signals').map(f=>({...f,group:demoSignalGroups[f.id]}));
