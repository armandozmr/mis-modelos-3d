/* agarre de barra para sentadilla trasera (Mixamo 65 huesos). Usado por poseBackSquat(). */
import * as THREE from 'three';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),D=d=>d*Math.PI/180;
const R={wp:(c,n)=>c.b[n].getWorldPosition(V()),setWorldQ:(b,q)=>{b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));b.updateMatrixWorld(true)}};
const Q=()=>new THREE.Quaternion(),cl=(x,a,b)=>Math.min(b,Math.max(a,x));
const basis=(a,b,c)=>Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a,b,c));
/* marco de la palma: u = muñeca→nudillo medio, n = normal que SALE de la palma */
export function palm(c,s){const a=R.wp(c,s+'hand'),b=R.wp(c,s+'handmiddle1'),i=R.wp(c,s+'handindex1'),p=R.wp(c,s+'handpinky1');const u=b.sub(a).normalize(),v=i.sub(p).normalize();const n=(s==='left'?u.clone().cross(v):v.clone().cross(u)).normalize();n.addScaledVector(u,-n.dot(u)).normalize();return{u,n}}
function rotW(b,dq){R.setWorldQ(b,dq.clone().multiply(b.getWorldQuaternion(Q())))}
/* orienta la mano (u,n) repartiendo 65 % de la torsión al antebrazo */
export function orientHand(c,s,u,n,maxTw=Math.PI,out){const h=c.b[s+'hand'],f=c.b[s+'forearm'];n=n.clone().addScaledVector(u,-n.dot(u)).normalize();
  h.quaternion.copy(c.bind[s+'hand'].q);h.updateMatrixWorld(true);
  const ax=R.wp(c,s+'hand').sub(R.wp(c,s+'forearm')).normalize();
  for(let k=0;k<2;k++){const q=palm(c,s);const dq=basis(u,n.clone().cross(u),n).multiply(basis(q.u,q.n.clone().cross(q.u),q.n).invert());
    if(k===0){ // swing-twist alrededor del antebrazo
      let d=ax.x*dq.x+ax.y*dq.y+ax.z*dq.z,tw=new THREE.Quaternion(ax.x*d,ax.y*d,ax.z*d,dq.w).normalize();if(tw.w<0)tw.set(-tw.x,-tw.y,-tw.z,-tw.w);const ang=2*Math.atan2(d,dq.w<0?-dq.w:dq.w)*(dq.w<0?-1:1),fw=cl(ang*.65,-maxTw,maxTw);if(out){out.fore=fw*180/Math.PI;out.hand=(ang-fw)*180/Math.PI}rotW(f,Q().setFromAxisAngle(ax,fw));f.updateMatrixWorld(true)}
    else rotW(h,dq)}
  h.updateMatrixWorld(true)}
function point(c,bone,child,dir){const d=R.wp(c,child).sub(R.wp(c,bone)).normalize();rotW(c.b[bone],Q().setFromUnitVectors(d,dir.clone().normalize()));c.b[bone].updateMatrixWorld(true)}
const resetFingers=(c,s)=>{for(const f of['thumb','index','middle','ring','pinky'])for(const j of[1,2,3])c.b[s+'hand'+f+j].quaternion.copy(c.bind[s+'hand'+f+j].q);c.b[s+'hand'].updateMatrixWorld(true)};
/* agarre de barra (eje X por 'bar', radio r): palma detrás/debajo, dedos por encima, pulgar por debajo */
export const GRIP={x:.29,hf:.38,wy:-.064,wz:-.0256,ret:18,dep:4,ex:.085,tw:0,fc:12,ext:13,fr:.0125,tr:.0128};
export function gripBar(c,s,bar,r=.0145,{k=1,x=GRIP.x*k}={}){const g=s==='left'?1:-1,hn=s+'hand',sb=c.b[s+'shoulder'];resetFingers(c,s);
  const C=V(g*x,bar.y,bar.z);
  // marco del torso (spine2 respecto al reposo)
  const Dt=c.b.spine2.getWorldQuaternion(Q()).multiply(c.bind.spine2.wq.clone().invert()),ax3=(x,y,z)=>V(x,y,z).applyQuaternion(Dt).normalize();
  // retracción y depresión de clavícula
  sb.updateMatrixWorld(true);
  rotW(sb,Q().setFromAxisAngle(ax3(0,1,0),g*D(GRIP.ret)));rotW(sb,Q().setFromAxisAngle(ax3(0,0,1),-g*D(GRIP.dep)));sb.updateMatrixWorld(true);
  const ab=c.b[s+'arm'],fb=c.b[s+'forearm'];ab.quaternion.copy(c.bind[s+'arm'].q);fb.quaternion.copy(c.bind[s+'forearm'].q);ab.updateMatrixWorld(true);
  const sh=R.wp(c,s+'arm'),l1=sh.distanceTo(R.wp(c,s+'forearm')),l2=R.wp(c,s+'forearm').distanceTo(R.wp(c,hn));
  const w=V(C.x,bar.y+GRIP.wy*k,bar.z+GRIP.wz*k);
  const d=w.clone().sub(sh),L=Math.min(d.length(),(l1+l2)*.995);d.normalize();const a=(l1*l1-l2*l2+L*L)/(2*L),rad=Math.sqrt(Math.max(0,l1*l1-a*a)),o=sh.clone().addScaledVector(d,a);
  const T=V(sh.x+g*GRIP.ex*k,w.y-.25*k,bar.z-.03*k),e=T.sub(o);e.addScaledVector(d,-e.dot(d)).normalize();const el=o.addScaledVector(e,rad);
  // húmero: arco mínimo desde el brazo relajado (torsión 0) + torsión pedida, acotada a ±20°
  point(c,s+'arm',s+'forearm',el.clone().sub(sh));
  // bisagra natural del codo (en T-pose flexiona hacia delante): cuánto debe rotar el húmero para que coincida con el plano real de flexión
  const up=el.clone().sub(sh).normalize(),want=up.clone().cross(w.clone().sub(el)).normalize();
  const have=V(0,-g,0).applyQuaternion(c.bind[s+'arm'].wq.clone().invert()).applyQuaternion(ab.getWorldQuaternion(Q()));have.addScaledVector(up,-have.dot(up)).normalize();
  const th=Math.atan2(have.clone().cross(want).dot(up),have.dot(want));
  rotW(ab,Q().setFromAxisAngle(up,th*GRIP.hf+D(GRIP.tw)));ab.updateMatrixWorld(true);
  point(c,s+'forearm',hn,w.clone().sub(R.wp(c,s+'forearm')));
  // mano en línea con el antebrazo (desviación 0°), extensión dorsal suave, palma al frente
  const fa=R.wp(c,hn).sub(R.wp(c,s+'forearm')).normalize(),back=V(0,0,-1);back.addScaledVector(fa,-back.dot(fa)).normalize();
  const u=fa.clone().multiplyScalar(Math.cos(D(GRIP.ext))).addScaledVector(back,Math.sin(D(GRIP.ext)));
  // desviación radial suave (≤14°) para que los nudillos queden paralelos a la barra
  u.applyAxisAngle(V(0,0,1),g*Math.max(0,Math.min(D(12),Math.atan2(g*u.x,u.y))));
  const n=V(0,0,1);n.addScaledVector(u,-n.dot(u)).normalize();const tw={};orientHand(c,s,u,n,D(GRIP.fc),tw);
  const info={elbow:el.toArray(),wrist:w.toArray(),shift:0,twist:tw,hinge:th*180/Math.PI};
  const dist=p=>Math.hypot(p.y-C.y,p.z-C.z);const uf=V(u.x*.25,u.y,u.z).normalize(); // los dedos suben casi perpendiculares a la barra
  const ex=Math.max(0,k-1)*.12+.001,rho=r+GRIP.fr+ex,xm=R.wp(c,s+'handmiddle1').x,OFF={index:-g*.0165,middle:0,ring:g*.016,pinky:g*.03};
  for(const f of['index','middle','ring','pinky']){let prev=0;for(let j=1;j<=3;j++){const P=R.wp(c,s+'hand'+f+j),L=P.distanceTo(R.wp(c,s+'hand'+f+(j+1)));let best=null;
      const fx=cl((xm+OFF[f]-P.x)/L,-.5,.5),base=V(0,uf.y,uf.z).normalize(),nb=n.clone().setX(0).normalize(),kx=Math.sqrt(1-fx*fx);
      for(let a=prev-D(25);a<=Math.max(prev-D(25),Math.min(prev+D(j>1?75:105),D(150)));a+=D(1)){const d=base.clone().multiplyScalar(Math.cos(a)).addScaledVector(nb,Math.sin(a)).multiplyScalar(kx).setX(fx);const e=P.clone().addScaledVector(d,L),m=dist(e),mid=dist(P.clone().addScaledVector(d,L*.5));
        // ni el extremo ni la mitad del segmento pueden meterse en el metal
        const sc=Math.abs(m-rho)+8*Math.max(0,rho-m)+8*Math.max(0,r+(f==='pinky'?.0122:.0096)+ex-mid)+(f==='pinky'?8*Math.max(0,rho+.002-m):0)+(a-prev<0?.002:0)+a*1e-4;if(!best||sc<best.sc)best={sc,d,a}}
      prev=best.a;point(c,s+'hand'+f+j,s+'hand'+f+(j+1),best.d)}}
  // pulgar: nace abajo/detrás y envuelve por debajo de la barra, junto al índice
  const tr=r+GRIP.tr+ex;const ix=R.wp(c,s+'handindex1').x;
  // como en la referencia: sube en diagonal por el lado interno y frontal, junto al índice
  [[.010,-1.25,.05],[.014,-.55,.8],[.018,.15,.95]].forEach((t,k)=>{const j=k+1,P=R.wp(c,s+'handthumb'+j),T=V(ix-g*t[0],C.y+t[1]*tr,C.z+t[2]*tr);const L=P.distanceTo(R.wp(c,s+'handthumb'+(j+1))),d=T.sub(P).normalize();
    for(let it=0;it<6;it++)for(const f of[.5,1]){const q=P.clone().addScaledVector(d,L*f),m=dist(q),min=r+ex+(f<1?.0152:.0142);if(m<min){const rad=V(0,q.y-C.y,q.z-C.z).normalize();d.copy(q.addScaledVector(rad,min-m).sub(P)).normalize()}}
    if(k===0){const q=P.clone().addScaledVector(d,L);d.addScaledVector(V(0,q.y-C.y,q.z-C.z).normalize(),.03).normalize()}
    point(c,s+'handthumb'+j,s+'handthumb'+(j+1),d)});
  c.grip??={};c.grip[s]={...info,wristBend:R.wp(c,hn).sub(R.wp(c,s+'forearm')).angleTo(u)*180/Math.PI,fa:R.wp(c,hn).sub(R.wp(c,s+'forearm')).toArray(),n:n.toArray()};return c.grip[s]}
