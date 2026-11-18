export const APPROACHES = ['Al Tahrir Street', "Al Gala' Bridge", 'Kornish Al Nil Street', 'Al Nil Street'] as const;
export const SIGNAL_STAGES = [
  {groups: [0, 2] as readonly number[], green: 20, amber: 3, clearance: 2},
  {groups: [1, 3] as readonly number[], green: 20, amber: 3, clearance: 2},
] as const;
const stageLength = (stage: typeof SIGNAL_STAGES[number]) => stage.green + stage.amber + stage.clearance;
export const CYCLE = SIGNAL_STAGES.reduce((sum, stage) => sum + stageLength(stage), 0);
export type SignalColor = 'green' | 'amber' | 'red';
export type SignalPhase = {index: number; amber: boolean; allRed?: boolean; groups?: readonly number[]};

export function signalColor(phase: SignalPhase, group: number): SignalColor {
  if (phase.allRed || !(phase.groups ? phase.groups.includes(group) : phase.index === group)) return 'red';
  return phase.amber ? 'amber' : 'green';
}

export function phaseAt(time: number) {
  let elapsed = ((time % CYCLE) + CYCLE) % CYCLE;
  let index = 0;
  while (index < SIGNAL_STAGES.length - 1 && elapsed >= stageLength(SIGNAL_STAGES[index])) {
    elapsed -= stageLength(SIGNAL_STAGES[index++]);
  }
  const stage = SIGNAL_STAGES[index], duration = stageLength(stage);
  const amber = elapsed >= stage.green && elapsed < stage.green + stage.amber;
  const allRed = elapsed >= stage.green + stage.amber;
  const indicationDuration = allRed ? stage.clearance : amber ? stage.amber : stage.green;
  const indicationEnd = allRed ? duration : amber ? stage.green + stage.amber : stage.green;
  return {
    index, groups: stage.groups, elapsed, duration,
    next: (index + 1) % SIGNAL_STAGES.length,
    remaining: Math.ceil(indicationEnd - elapsed), indicationDuration, amber, allRed,
    cycle: CYCLE,
  };
}
export function roadGroup(name: string) {
  if (name.includes('Tahrir')) return 0;
  if (name.includes('Bridge')) return 1;
  if (name.includes('Kornish') || name.includes('Agouza')) return 2;
  if (name.includes('Nil') || name.includes('Gaulle')) return 3;
  return -1;
}
export type Point = [number,number];
export function pointAlong(points: Point[], distance: number): {x:number;z:number;angle:number} {
  let remaining=distance;
  for(let i=1;i<points.length;i++) {
    const [ax,az]=points[i-1], [bx,bz]=points[i];
    const len=Math.hypot(bx-ax,bz-az);
    if(remaining<=len || i===points.length-1) {
      const f=Math.min(1,Math.max(0,remaining/Math.max(len,.0001)));
      return {x:ax+(bx-ax)*f,z:az+(bz-az)*f,angle:Math.atan2(bx-ax,bz-az)};
    }
    remaining-=len;
  }
  return {x:points[0][0],z:points[0][1],angle:0};
}
