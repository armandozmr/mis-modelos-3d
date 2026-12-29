/* engine/physics.js · física determinista pre-simulada a 1/120 s; consultar con seek(t) */
import {clamp,mix,smootherstep} from './stage.js';
import {closestOnSegment} from './character.js';
export const G=9.81,DT=1/120;
const sampleIndex=(t,t0,fps,n)=>Math.round(clamp((t-t0)*fps,0,n-1));

/** cuerda 1D (PBD/Verlet). pinsAt(t) → [{index, position, axis?}] (índices de nodos fijados por manos/anclajes);
    capsulesAt(t) → cápsulas de athleteCapsules(). Simula t0..t1 y guarda un estado por cuadro. */
export class VerletRope1D{
  constructor({particles=58,segment=.05,radius=.017,muStatic=.85,damping=.85,sleep=.0015,bend=.36,iterations=16,fps=30}={}){
    if(particles<50||particles>65)throw Error('VerletRope1D: 50–65 partículas');Object.assign(this,{n:particles,seg:segment,r:radius,mu:muStatic,damping,sleep,bend,iterations,fps,frames:null,t0:0})}
  simulate({t0,t1,initial,pinsAt,capsulesAt=()=>[]}){const {n,seg,r}=this,P=Array.from({length:n},(_,i)=>initial(i/(n-1)).clone()),Q=P.map(p=>p.clone()),F=Math.ceil((t1-t0)*this.fps)+1,sub=Math.round(1/(DT*this.fps));
    this.t0=t0;this.frames=[];
    for(let f=0;f<F;f++){this.frames.push(P.map(p=>p.clone()));
      for(let st=0;st<sub;st++){const t=t0+f/this.fps+(st+1)*DT,pins=pinsAt(t),caps=capsulesAt(t),pinned=new Set(pins.map(p=>p.index)),S0=P.map(p=>p.clone()),floor=P.map(p=>p.y<=r+.002);
        for(let i=0;i<n;i++){if(pinned.has(i))continue;const p=P[i],v=p.clone().sub(Q[i]).multiplyScalar(.985);Q[i].copy(p);if(v.y>0)v.y*=.6;
          if(floor[i]){v.x*=1-this.damping;v.z*=1-this.damping;const l=Math.hypot(v.x,v.z),fr=this.mu*G*DT*DT,m=l>fr?(l-fr)/l:0;v.x*=m;v.z*=m}p.add(v);p.y-=G*DT*DT;if(p.y<r)p.y=r}
        const pin=()=>{for(const q of pins){P[q.index].copy(q.position);if(q.axis&&q.index+1<n&&!pinned.has(q.index+1))P[q.index+1].lerp(q.position.clone().addScaledVector(q.axis,-seg),.85)}};
        for(let it=0;it<this.iterations;it++){pin();
          for(let i=0;i<n-1;i++){const A=P[i],B=P[i+1],d=B.clone().sub(A),l=d.length()||1e-6,e=(l-seg)/l,wa=pinned.has(i)?0:pinned.has(i+1)?1:.5,wb=pinned.has(i+1)?0:pinned.has(i)?1:.5;A.addScaledVector(d,e*wa);B.addScaledVector(d,-e*wb)}
          for(const [gap,min,k] of [[2,1.92,this.bend],[4,3.55,.025]])for(let i=0;i<n-gap;i++){const A=P[i],B=P[i+gap],d=B.clone().sub(A),l=d.length()||1e-6;if(l<seg*min&&A.y+B.y>.16){const e=(l-seg*min)/l*k;if(!pinned.has(i))A.addScaledVector(d,e);if(!pinned.has(i+gap))B.addScaledVector(d,-e)}}
          if(it%2)for(let i=0;i<n;i++){if(pinned.has(i))continue;const p=P[i];for(const c of caps){if(c.name==='hand'&&pins.some(q=>Math.abs(q.index-i)<6))continue;const q=closestOnSegment(p,c.a,c.b),d=p.clone().sub(q),l=d.length(),m=c.r+r+.012;if(l<m){if(l<1e-5)d.set(0,0,-1);if(c.name==='forearm'||c.name==='arm'||c.name==='upleg')d.y=-Math.abs(d.y)-.004;p.addScaledVector(d.normalize(),m-l)}}if(p.y<r)p.y=r}}
        pin();for(let i=0;i<n;i++){const p=P[i];if(p.y<r)p.y=r;if(!pinned.has(i)&&floor[i]&&p.y<=r+.002&&Math.hypot(p.x-S0[i].x,p.z-S0[i].z)<this.sleep){p.x=S0[i].x;p.z=S0[i].z;Q[i].x=p.x;Q[i].z=p.z}}}}
    return this}
  pointsAt(t){return this.frames[sampleIndex(t,this.t0,this.fps,this.frames.length)].map(p=>p.clone())}
  /** línea lista para el tubo: sin pliegues; fija cerca de grips; prefix = tramo tenso previo (trineo → mano) */
  renderPoints(t,{prefix=[],grips=[]}={}){return smoothPolyline([...prefix,...this.pointsAt(t)],{grips,minY:this.r})}}
/** remuestrea a 2 cm y suaviza (radio de curvatura > radio de cuerda), incluida la tangente tras la mano trasera */
export function smoothPolyline(src,{step=.02,iterations=40,grips=[],minY=.017}={}){const o=[src[0].clone()];let acc=0;
  for(let i=1;i<src.length;i++){let a=src[i-1],l=a.distanceTo(src[i]);while(l>0&&acc+l>=step){a=a.clone().lerp(src[i],(step-acc)/l);o.push(a.clone());l=a.distanceTo(src[i]);acc=0}acc+=l}o.push(src.at(-1).clone());
  const w=o.map((p,i)=>i<2||i>o.length-3?0:grips.reduce((m,g)=>Math.min(m,smootherstep((p.distanceTo(g)-.035)/.055)),1));
  for(let it=0;it<iterations;it++)for(let i=1;i<o.length-1;i++){if(!w[i])continue;o[i].lerp(o[i-1].clone().add(o[i+1]).multiplyScalar(.5),.5*w[i]);if(o[i].y<minY)o[i].y=minY}return o}

/** instante y estado de máxima velocidad ascendente de handsAt(t) → liberación sin pausa */
export function findRelease(handsAt,t0,t1){let best={vy:-Infinity};for(let t=t0;t<=t1;t+=DT){const v=handsAt(t+DT/2).clone().sub(handsAt(t-DT/2)).divideScalar(DT);if(v.y>best.vy)best={t,vy:v.y,position:handsAt(t).clone(),velocity:v}}return best}
/** proyectil con gravedad, giro, rebotes y rodamiento. planes: [{axis:'x'|'y'|'z', value, side:±1, restitution}] */
export class BallisticProjectile{
  constructor({t0=0,position,velocity,radius=.172,spin=-8,planes=[],floorRestitution=.45,friction=.8,duration=6}){
    this.t0=t0;const p=position.clone(),v=velocity.clone(),all=[{axis:'y',value:0,side:1,restitution:floorRestitution},...planes];let ang=0,w=spin;this.states=[{p:p.clone(),a:0}];
    for(let i=1;i*DT<=duration;i++){v.y-=G*DT;p.addScaledVector(v,DT);p.y+=.5*G*DT*DT;
      for(const q of all){const k=q.axis,lim=q.value+q.side*radius;if((p[k]-lim)*q.side<0){p[k]=lim;const vn=v[k];v[k]=Math.abs(vn)<.6?0:-vn*q.restitution;for(const o of 'xyz')if(o!==k)v[o]*=Math.abs(vn)<.6?Math.exp(-2.6*DT):friction;w*=Math.abs(vn)<.6?Math.exp(-2.6*DT):-.5}}
      ang+=w*DT;this.states.push({p:p.clone(),a:ang})}}
  at(t){const u=clamp((t-this.t0)/DT,0,this.states.length-1),i=Math.min(Math.floor(u),this.states.length-2),f=u-i,A=this.states[i],B=this.states[i+1];return{position:A.p.clone().lerp(B.p,f),spin:mix(A.a,B.a,f)}}}
/** trineo con fricción seca: avanza solo con fuerza activa y se frena al cesar. forceAt(t) en N */
export class DryFrictionSled{
  constructor({forceAt,mass=100,mu=.55,duration,t0=0}){this.t0=t0;this.d=[0];let v=0,x=0;for(let i=1;i*DT<=duration+DT;i++){const F=forceAt(t0+i*DT),fr=mu*mass*G;v+=(F-(v>0||F>fr?fr:F))/mass*DT;v=Math.max(0,v);x+=v*DT;this.d.push(x)}}
  distanceAt(t){const u=clamp((t-this.t0)/DT,0,this.d.length-1),i=Math.min(Math.floor(u),this.d.length-2);return mix(this.d[i],this.d[i+1],u-i)}}
/** maneral que vuelve a la polea (~0.4 s) con micro-péndulo amortiguado */
export class ElasticHandleRetractor{
  constructor({rest,duration=.4,sway=.055}){Object.assign(this,{rest:rest.clone(),duration,sway})}
  at(tSinceRelease,from){const q=Math.max(0,tSinceRelease),k=smootherstep(q/this.duration),p=from.clone().lerp(this.rest,k),after=Math.max(0,q-this.duration),e=Math.exp(-after*1.7)*smootherstep(after/.12),s=Math.sin(after*6.4)*e;
    p.x+=this.sway*s;p.z+=.012*Math.sin(after*5.1)*e;p.y+=.02*Math.sin(after*19)*Math.exp(-after*8)*smootherstep(after/.08);return{position:p,swing:.17*s,taut:k}}}
