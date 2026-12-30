/* engine/character.js · atletas 4K, retargeting, IK, anatomía, agarres y colisiones.
   Marco del atleta: origen en el piso, mirando +Z, +X = izquierda. Las funciones de pose trabajan con a.g en identidad; colocar al final con place(). */
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as skClone} from 'three/addons/utils/SkeletonUtils.js';
import {gripBar} from './grip.js';
import {V,DEG,clamp,mix,smootherstep,ramp} from './stage.js';

/** base remota opcional; por defecto los cargadores usan '.' (assets junto a la página, funciona sin red) */
export const CDN='https://cdn.jsdelivr.net/gh/armandozmr/mis-modelos-3d@main/';
export const assetUrl=(base,path)=>base.replace(/\/?$/,'/')+path;
export const ANIMS={airSquat:'Air squat',backSquat:'Back squat',bicepCurls:'Bicep Curls',boxJump:'Box-jump',cleanAndJerk:'Clean and jerk',descendingStairs:'Descending Stairs',dribble:'Dribble',farmerCarriers:'Farmer Carriers',idle:'Iddle',jogForward:'Jog forward',jogBackwards:'Jog-Backwards',kettlebellSwing:'Kettlebell-swing',leftTurn:'Left-turn',overheadSquat:'Overhead squat',pikeWalk:'Pike walk',pushUp:'Push up',rightTurn:'Right-turn',running:'Running',snatch:'Snatch',transition:'Transition',turning:'Turning',walkBackwards:'Walk-Backwards',walkingFemale:'Walking female',walkingMale:'Walking male',burpee:'burpee',pushing:'pushing'};
export const HEIGHT={male:1.80,female:1.70};
/* centro hueco palmar desde la muñeca: [a lo largo de los dedos, hacia la palma] (m), calibrado con radio .017 */
const PALM={male:[.070,.018],female:[.062,.017]};

export const loader=new GLTFLoader();const cache=new Map();
export const loadGLB=u=>{if(!cache.has(u))cache.set(u,loader.loadAsync(u));return cache.get(u)};
const Q=()=>new THREE.Quaternion(),norm=n=>n.replace(/^mixamorig\d*:?/i,'').toLowerCase();
const boneMap=o=>{const m={};o.traverse(n=>{if(/^mixamorig/i.test(n.name))m[norm(n.name)]=n});return m};
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
export const SD=s=>s===1||s==='left'?'left':'right';
const sign=s=>SD(s)==='left'?1:-1;

function skinnedBox(meshes,step=1){const b=new THREE.Box3(),v=V();for(const m of meshes){m.skeleton.update();const n=m.geometry.attributes.position.count;for(let i=0;i<n;i+=step)b.expandByPoint(m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld))}return b}

/** loadAthlete('male'|'female', baseUrl, {renderer}) → atleta con pies en y=0 y altura normalizada por vértices */
export async function loadAthlete(gender,baseUrl='.',{renderer}={}){
  const gl=await loadGLB(assetUrl(baseUrl,gender==='male'?'Male_4k.glb':'Female_4k.glb')),root=skClone(gl.scene),g=new THREE.Group(),meshes=[];g.add(root);
  root.traverse(o=>{if(!o.isMesh)return;meshes.push(o);o.castShadow=o.receiveShadow=true;o.frustumCulled=false;o.material=o.material.clone();const m=o.material;m.vertexColors=false;
    if(!m.map?.image||m.map.image.width<4096)throw Error('textura 4K ausente: '+gender);
    m.map.colorSpace=THREE.SRGBColorSpace;m.map.anisotropy=renderer?renderer.capabilities.getMaxAnisotropy():8;m.needsUpdate=true});
  g.updateMatrixWorld(true);const H=HEIGHT[gender];let b=skinnedBox(meshes);root.scale.multiplyScalar(H/(b.max.y-b.min.y));g.updateMatrixWorld(true);b=skinnedBox(meshes);root.position.y-=b.min.y;g.updateMatrixWorld(true);
  const a={gender,H,g,root,meshes,bones:boneMap(root),clips:{},palm:PALM[gender],baseUrl};
  for(const n in a.bones){const o=a.bones[n];o.userData.bind={q:o.quaternion.clone(),p:o.position.clone(),wq:o.getWorldQuaternion(Q()),wp:o.getWorldPosition(V())}}
  return a}

export const home=a=>{a.g.position.set(0,0,0);a.g.rotation.set(0,0,0);a.g.updateMatrixWorld(true)};
export const place=(a,x,z,yaw=0,y=0)=>{a.g.position.set(x,y,z);a.g.rotation.set(0,yaw,0);a.g.updateMatrixWorld(true)};
/** ejecuta fn con el atleta en identidad (donde trabaja el IK) y restaura su place(). fn recibe la matriz local→mundo */
export function inAthleteFrame(a,fn){a.g.updateMatrixWorld(true);const p=a.g.position.clone(),q=a.g.quaternion.clone(),M=a.g.matrixWorld.clone();home(a);
  try{return fn(M)}finally{a.g.position.copy(p);a.g.quaternion.copy(q);a.g.updateMatrixWorld(true)}}
export const bindPose=a=>{for(const n in a.bones){const o=a.bones[n];o.quaternion.copy(o.userData.bind.q);o.position.copy(o.userData.bind.p)}a.g.updateMatrixWorld(true)};
export const boneWorld=(a,n)=>{a.bones[n].updateWorldMatrix(true,false);return V().setFromMatrixPosition(a.bones[n].matrixWorld)};
const wq=b=>b.getWorldQuaternion(Q()),bind=(a,n)=>a.bones[n].userData.bind,dist=(a,p,q)=>bind(a,p).wp.distanceTo(bind(a,q).wp);
export const snapshot=a=>{const o={h:a.bones.hips.position.clone(),q:{}};for(const n in a.bones)o.q[n]=a.bones[n].quaternion.clone();return o};
export const blendTo=(a,s,k)=>{a.bones.hips.position.lerp(s.h,k);for(const n in a.bones)a.bones[n].quaternion.slerp(s.q[n],k);a.g.updateMatrixWorld(true)};
/** giro adicional de un hueso alrededor de un eje del personaje (grados) */
export function twist(a,n,axis,deg){const b=a.bones[n];a.g.updateMatrixWorld(true);const ax=axis.clone().applyQuaternion(wq(a.g)).applyQuaternion(wq(b.parent).invert());b.quaternion.premultiply(Q().setFromAxisAngle(ax,deg*DEG));b.updateMatrixWorld(true)}

/* ================= RETARGETING ================= */
/** retargetClip(atleta, gltf, {loop,seam}) → clip listo: solo rotaciones + Hips.position escalada; t=0; avance extraído a .drift/.strideLength */
export function retargetClip(a,gltf,{loop=true,seam=8}={}){
  const clip=gltf.animations[0],S=gltf.scene,src=boneMap(S),tgt=a.bones,v=V(),keep={p:a.g.position.clone(),q:a.g.quaternion.clone()};
  for(const n in src){const o=src[n];o.userData.rest??={q:o.quaternion.clone(),p:o.position.clone()};o.quaternion.copy(o.userData.rest.q);o.position.copy(o.userData.rest.p)}
  S.updateMatrixWorld(true);bindPose(a);home(a);
  const low=m=>Math.min(...Object.entries(m).filter(([n])=>n.includes('toe')).map(([,b])=>b.getWorldPosition(v).y));
  const sH=src.hips.getWorldPosition(V()).y-low(src),tHip=tgt.hips.getWorldPosition(V()),r=(tHip.y-low(tgt))/sH;
  const sP=src.hips.parent.matrixWorld,inv=tgt.hips.parent.matrixWorld.clone().invert();
  const T0=Math.min(...clip.tracks.map(t=>t.times[0])),dur=clip.duration-T0,N=Math.max(2,Math.round(dur*30)+1),rot={},hipY=[];let hip=[],drift=V();
  for(const t of clip.tracks){const i=t.name.lastIndexOf('.'),n=norm(t.name.slice(0,i)),p=t.name.slice(i+1);if(!tgt[n])continue;const it=t.createInterpolant();
    const at=k=>Array.from(it.evaluate(T0+dur*k/(N-1)));
    if(p==='quaternion'){rot[n]=[];for(let k=0;k<N;k++){const q=Q().fromArray(at(k)).normalize();if(k&&q.dot(rot[n][k-1])<0)q.set(-q.x,-q.y,-q.z,-q.w);rot[n].push(q)}}
    else if(p==='position'&&n==='hips'){const w=[];for(let k=0;k<N;k++)w.push(V().fromArray(at(k)).applyMatrix4(sP));drift=w[N-1].clone().sub(w[0]);
      hip=w.map((q,k)=>{const u=k/(N-1),x=q.x-drift.x*u,z=q.z-drift.z*u,y=q.y-(a.clipStairs?drift.y*u:0);return V(tHip.x+(x-w[0].x)*r,y*r,tHip.z+(z-w[0].z)*r)})}}
  /* salto de piernas entre el primer y el último cuadro: > 25° = el clip no es un ciclo */
  const loopGapDeg=Math.max(...['leftupleg','rightupleg','leftleg','rightleg'].map(n=>rot[n]?rot[n][0].angleTo(rot[n][N-1])/DEG:0));
  let M=N;if(loop){M=N-1;const S_=Math.max(1,Math.min(seam,M-2));
    /* costura periódica C1: los últimos `seam` cuadros absorben con un Hermite el error de pose (E) y de velocidad (V);
       el cuadro final duplicado se recorta, así que M-1 → 0 es continuo en posición y en velocidad angular */
    const fix=(arr,keys)=>{const k0=N-1-S_,E={},Vd={};for(const c of keys){E[c]=arr[0][c]-arr[N-1][c];Vd[c]=(arr[1][c]-arr[0][c])-(arr[N-1][c]-arr[N-2][c])}
      for(let k=k0+1;k<N;k++){const u=(k-k0)/S_,h=u*u*(3-2*u),d=(u*u*u-u*u)*S_;for(const c of keys)arr[k][c]+=E[c]*h+Vd[c]*d}arr.length=M};
    for(const n in rot){const q=rot[n];if(q[0].dot(q[N-1])<0)q[N-1].set(-q[N-1].x,-q[N-1].y,-q[N-1].z,-q[N-1].w);fix(q,['x','y','z','w']);q.forEach(x=>x.normalize())}
    fix(hip,['x','y','z'])}
  const c={rot,hip,frames:M,loop,duration:dur,inv,drift:drift.clone().multiplyScalar(r),strideLength:Math.hypot(drift.x,drift.z)*r,offsetY:0,loopGapDeg};
  a.clips.__tmp=c;let min=1e9;for(let i=0;i<24;i++){sampleClip(a,'__tmp',i/24);a.g.updateMatrixWorld(true);min=Math.min(min,skinnedBox(a.meshes,2).min.y)}c.offsetY=-min;delete a.clips.__tmp;
  bindPose(a);a.g.position.copy(keep.p);a.g.quaternion.copy(keep.q);a.g.updateMatrixWorld(true);return c}
/** loadClip(atleta,'walkingMale',{loop,seam,stairs}) */
export async function loadClip(a,key,{stairs=false,...o}={}){if(!ANIMS[key])throw Error('clip desconocido: '+key);const gl=await loadGLB(assetUrl(a.baseUrl,'anims/'+encodeURIComponent(ANIMS[key])+'.glb'));a.clipStairs=stairs||key==='descendingStairs';a.clips[key]=retargetClip(a,gl,o);a.clipStairs=false;return a.clips[key]}
const cr=(p0,p1,p2,p3,f)=>.5*(2*p1+(p2-p0)*f+(2*p0-5*p1+4*p2-p3)*f*f+(3*p1-p0-3*p2+p3)*f*f*f);
/** sampleClip(atleta,key,phase): Catmull-Rom (C1) sobre fase 0..1 */
export function sampleClip(a,key,phase){const c=a.clips[key],M=c.frames,u=c.loop?(((phase%1)+1)%1)*M:clamp(phase)*(M-1),i=Math.min(Math.floor(u),M-1),f=u-i,id=k=>c.loop?((k%M)+M)%M:clamp(k,0,M-1),I=[id(i-1),id(i),id(i+1),id(i+2)];
  for(const n in c.rot){const [p0,p1,p2,p3]=I.map(k=>c.rot[n][k]),q=a.bones[n].quaternion;q.set(cr(p0.x,p1.x,p2.x,p3.x,f),cr(p0.y,p1.y,p2.y,p3.y,f),cr(p0.z,p1.z,p2.z,p3.z,f),cr(p0.w,p1.w,p2.w,p3.w,f)).normalize()}
  const h=['x','y','z'].map(k=>cr(c.hip[I[0]][k],c.hip[I[1]][k],c.hip[I[2]][k],c.hip[I[3]][k],f));a.bones.hips.position.set(h[0],h[1]+c.offsetY,h[2]).applyMatrix4(c.inv)}
/** integrador monotónico: phase += |ds|/strideLength. distanceAt(t) en m → phaseAt(t) */
export function createStridePhase({distanceAt,strideLength,duration,phase0=0,dt=1/120}){const T=[phase0];let prev=distanceAt(0),acc=phase0;for(let i=1;i<=Math.ceil(duration/dt)+1;i++){const d=distanceAt(i*dt);acc+=Math.abs(d-prev)/strideLength;prev=d;T.push(acc)}
  return t=>{const u=clamp(t/dt,0,T.length-1),i=Math.min(Math.floor(u),T.length-2);return mix(T[i],T[i+1],u-i)}}

/* ================= IK ================= */
const frame=(d,h)=>{const x=d.clone().normalize(),y=h.clone().addScaledVector(x,-h.dot(x)).normalize();return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,x.clone().cross(y)))};
const rel=(d1,h1,d0,h0)=>frame(d1,h1).multiply(frame(d0,h0).invert());
export const euler=(pitch,yaw=0,roll=0)=>Q().setFromEuler(new THREE.Euler(pitch*DEG,yaw*DEG,roll*DEG,'YXZ'));
/* fija la orientación de un hueso como delta respecto a la pose base (marco del atleta) */
const setDelta=(a,n,D)=>{const b=a.bones[n];b.quaternion.copy(wq(b.parent).invert().multiply(D.clone().multiply(bind(a,n).wq)));b.updateMatrixWorld(true)};
const delta=(a,n)=>wq(a.bones[n]).multiply(bind(a,n).wq.clone().invert());
function two(A,T,l1,l2,pole,soft){const d=T.clone().sub(A);let L=d.length();const m=l1+l2;if(soft&&L>.966*m)L=.966*m+.026*m*(1-Math.exp(-(L-.966*m)/(.026*m)));L=clamp(L,Math.abs(l1-l2)+.01,m*.998);d.normalize();
  const p=pole.clone().addScaledVector(d,-pole.dot(d)).normalize(),x=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-x*x));return{K:A.clone().addScaledVector(d,x).addScaledVector(p,h),E:A.clone().addScaledVector(d,L),p}}
/** torso: pel [pitch,yaw,roll], sp pitch extra por vértebra, cuello y cabeza absolutos (grados) */
export function poseBody(a,{hip,pel=[0,0,0],sp=[0,0,0],yaw=0,roll=0,neck=0,head=0,headYaw=null,clav=[4,4],protract=0}){
  const h=a.bones.hips;h.position.copy(h.parent.worldToLocal(hip.clone()));setDelta(a,'hips',euler(...pel));
  let p=pel[0];[['spine',.33],['spine1',.67],['spine2',1]].forEach(([n,k],i)=>{p+=sp[i];setDelta(a,n,euler(p,pel[1]+yaw*k,pel[2]*(1-k)+roll*k))});
  const T=euler(p,pel[1]+yaw,roll),hy=headYaw??(pel[1]+yaw);setDelta(a,'neck',euler(neck,hy*.6,roll*.5));setDelta(a,'head',euler(head,hy));
  for(const s of [1,-1])setDelta(a,SD(s)+'shoulder',T.clone().multiply(Q().setFromEuler(new THREE.Euler(0,-s*protract*DEG,-s*clav[s>0?0:1]*DEG))))}
export function solveLeg(a,side,ankle,pole,Qfoot,Qtoe){const n=SD(side),u=n+'upleg',k=n+'leg',f=n+'foot',b=q=>bind(a,q).wp,r=two(boneWorld(a,u),ankle,dist(a,u,k),dist(a,k,f),pole);
  setDelta(a,u,rel(r.K.clone().sub(boneWorld(a,u)),r.p,b(k).clone().sub(b(u)),Z));setDelta(a,k,rel(r.E.clone().sub(r.K),r.p,b(f).clone().sub(b(k)),Z));setDelta(a,f,Qfoot);setDelta(a,n+'toebase',Qtoe||Qfoot);return r}
/** pie apoyado: metatarso en (x,y,z), yaw y talón elevado en grados */
export function plantFoot(a,side,x,z,{y=0,yaw=0,heel=0,knee=null}={}){const n=SD(side),A=bind(a,n+'foot').wp,B=bind(a,n+'toebase').wp,Qy=euler(0,yaw),Qf=euler(heel,yaw),ball=V(x,y+B.y,z);return solveLeg(a,side,ball.clone().add(A.clone().sub(B).applyQuaternion(Qf)),knee||Z.clone().applyQuaternion(Qy),Qf,Qy)}
/** brazo por IK: fd = dirección de los dedos, pn = normal de la palma; la torsión se reparte 65/35 */
export function solveArm(a,side,wrist,pole,fd,pn,{soft=true,twistShare=.65}={}){const n=SD(side),u=n+'arm',k=n+'forearm',h=n+'hand',b=q=>bind(a,q).wp,A=boneWorld(a,u),r=two(A,wrist,dist(a,u,k),dist(a,k,h),pole,soft),f=r.E.clone().sub(r.K).normalize(),back=V(0,0,-1);
  setDelta(a,u,rel(r.K.clone().sub(A),r.p,b(k).clone().sub(b(u)),back));const Qf=rel(f,r.p,b(h).clone().sub(b(k)),back),Qh=rel(fd,pn,b(n+'handmiddle1').clone().sub(b(h)),V(0,-1,0)),q=Qh.clone().multiply(Qf.clone().invert()),d=q.x*f.x+q.y*f.y+q.z*f.z,t=Q().set(f.x*d,f.y*d,f.z*d,q.w).normalize();if(t.w<0)t.set(-t.x,-t.y,-t.z,-t.w);
  setDelta(a,k,Q().slerp(t,twistShare).multiply(Qf));setDelta(a,h,Qh);return r}

/* ================= MUÑECA (regla universal) ================= */
export const WRIST_LIMITS={flex:35,ext:28,radial:12,ulnar:18,twist:100};
/* referencia neutra: antebrazo con la palma "abajo" del brazo actual; ax = eje real codo→muñeca del rig en pose base */
function neutralForearm(a,side){const n=SD(side),s=sign(side),ax=bind(a,n+'hand').wp.clone().sub(bind(a,n+'forearm').wp).normalize(),G=wq(a.g).invert(),Du=G.clone().multiply(delta(a,n+'arm'));
  const f=boneWorld(a,n+'hand').sub(boneWorld(a,n+'forearm')).normalize().applyQuaternion(G),D0=Q().setFromUnitVectors(ax.clone().applyQuaternion(Du),f).multiply(Du),R=Q().setFromUnitVectors(ax,V(s,0,0));return{n,s,ax,D0,f,R}}
/** orientación actual de la mano respecto a la neutra del antebrazo (cuaternión local) */
export function wristLocal(a,side){const {n,D0}=neutralForearm(a,side);return D0.clone().invert().multiply(wq(a.g).invert().multiply(delta(a,n+'hand')))}
function split(q,ax){const d=q.x*ax.x+q.y*ax.y+q.z*ax.z,t=Q().set(ax.x*d,ax.y*d,ax.z*d,q.w);if(t.lengthSq()<1e-9)t.identity();t.normalize();if(t.w<0)t.set(-t.x,-t.y,-t.z,-t.w);
  const sw=t.clone().invert().multiply(q),th=2*Math.atan2(t.x*ax.x+t.y*ax.y+t.z*ax.z,t.w);return{twist:th,swing:sw}}
const angles=(sw,{ax,R,s})=>{const v=ax.clone().applyQuaternion(sw).applyQuaternion(R);return{flex:Math.atan2(-v.y,s*v.x)/DEG,dev:Math.atan2(v.z,s*v.x)/DEG}};
const swingFor=({ax,R,s},flex,dev)=>Q().setFromUnitVectors(ax,V(s,-Math.tan(flex*DEG),Math.tan(dev*DEG)).normalize().applyQuaternion(R.clone().invert()));
/** ángulos actuales {flex (+palmar/−dorsal), dev (+radial/−cubital), twist} en grados */
export function wristAngles(a,side){const F=neutralForearm(a,side),p=split(wristLocal(a,side),F.ax);return{...angles(p.swing,F),twist:p.twist/DEG}}
/** REGLA UNIVERSAL post-IK. desiredLocalQuat: orientación de Hand en el marco neutro del antebrazo; desiredTwistRad: pronosupinación extra.
    65 % del twist al ForeArm, 35 % (más el swing limitado) a Hand. weight mezcla con la pose actual. */
export function clampAnatomicalWrist(a,side,desiredLocalQuat=Q(),desiredTwistRad=0,weight=1){
  const F=neutralForearm(a,side),{n,D0,f}=F,p=split(desiredLocalQuat,F.ax),L=WRIST_LIMITS;
  const th=clamp(p.twist+desiredTwistRad,-L.twist*DEG,L.twist*DEG),w=angles(p.swing,F),flex=clamp(w.flex,-L.ext,L.flex),dev=clamp(w.dev,-L.ulnar,L.radial);
  const Df=Q().setFromAxisAngle(f,th*.65).multiply(D0),Dh=Q().setFromAxisAngle(f,th).multiply(D0).multiply(swingFor(F,flex,dev));
  const G=wq(a.g),set=(name,D)=>{const b=a.bones[name],q=wq(b.parent).invert().multiply(G.clone().multiply(D).multiply(bind(a,name).wq));b.quaternion.slerp(q,weight);b.updateMatrixWorld(true)};
  if(weight>0){set(n+'forearm',Df);set(n+'hand',Dh)}
  return{flex,dev,twist:th/DEG,clamped:Math.abs(w.flex-flex)+Math.abs(w.dev-dev)>1e-3}}
/** aplica los límites a la pose actual; si ya está dentro, la mano no se mueve (solo se reparte la torsión) */
export const limitWrist=(a,side)=>clampAnatomicalWrist(a,side,wristLocal(a,side));
/** orienta la palma hacia palmNormal (marco del atleta) con flex/dev en grados, respetando límites */
export function orientPalm(a,side,palmNormal,{flex=0,dev=0,weight=1}={}){const F=neutralForearm(a,side),{D0,f}=F,proj=v=>v.clone().addScaledVector(f,-v.dot(f)).normalize(),p0=proj(V(0,-1,0).applyQuaternion(D0)),p1=proj(palmNormal);
  const th=Math.atan2(p0.clone().cross(p1).dot(f),p0.dot(p1)),sw=swingFor(F,flex,dev);
  return clampAnatomicalWrist(a,side,sw,th,weight)}

/* ================= DEDOS Y AGARRES ================= */
const OPENED={index:[6,8,5],middle:[7,9,6],ring:[9,11,7],pinky:[11,13,8]},RELAX={index:[18,28,16],middle:[24,34,20],ring:[30,40,24],pinky:[36,48,28]},FIST={index:[52,74,45],middle:[54,76,46],ring:[56,78,48],pinky:[58,80,50]},SPREAD={index:1,middle:0,ring:-1,pinky:-1.5};
/** curl 0 relajado … 1 puño; open 0…1 extiende la palma */
export function setFingers(a,side,curl,open=0){const n=SD(side),s=sign(side),B=a.bones,inB=(q,v)=>v.clone().applyQuaternion(bind(a,q).wq.clone().invert()),seg=(p,q)=>bind(a,q).wp.clone().sub(bind(a,p).wp).normalize(),qa=(v,r)=>Q().setFromAxisAngle(v,r),m=seg(n+'handmiddle1',n+'handmiddle3');
  for(const f in RELAX){const d=seg(n+'hand'+f+1,n+'hand'+f+3),par=Math.atan2(m.x,m.z)-Math.atan2(d.x,d.z);for(let j=0;j<3;j++){const q=n+'hand'+f+(j+1),x=open?mix(RELAX[f][j],OPENED[f][j],open):mix(RELAX[f][j],FIST[f][j],curl),o=B[q].quaternion.copy(bind(a,q).q);if(!j)o.multiply(qa(inB(q,Y),par+s*SPREAD[f]*DEG));o.multiply(qa(inB(q,Z),-s*x*DEG))}}
  const t=n+'handthumb1',g=V(s*mix(.80,.62,curl),mix(-.38,-.62,curl),mix(.46,.40,curl)).normalize(),q=Q().setFromUnitVectors(seg(t,n+'handthumb3'),g),w=bind(a,t).wq;B[t].quaternion.copy(bind(a,t).q).multiply(w.clone().invert().multiply(q).multiply(w));
  for(const [j,x,y] of [[2,8,34],[3,10,40]]){const q2=n+'handthumb'+j;B[q2].quaternion.copy(bind(a,q2).q).multiply(qa(inB(q2,Y),s*mix(x,y,curl)*DEG))}a.g.updateMatrixWorld(true)}
const PRE=.38;
const MODES={neutral:{curl:1,open:0,palm:s=>V(-s,0,0)},rope:{curl:.98,open:0,palm:s=>V(-s*.55,-.8,0)},pronated:{curl:1,open:0,palm:()=>V(0,-1,0)},ball:{curl:0,open:.55,palm:s=>V(-s,.3,0)},
  throwFollowThrough:{curl:0,open:.6,palm:s=>V(-s*.55,-.35,.76),orient:true},flat:{curl:0,open:1,palm:()=>V(0,-1,0),orient:true},relaxed:{curl:0,open:0,palm:s=>V(-s,0,0),orient:true}};
/** setHandGrip(atleta, lado, modo, gripWeight). 1 = agarre cerrado; 0 = pre-agarre (muñeca neutra, dedos 38 %).
    Con brazos ya resueltos por IK. Los modos de agarre no reorientan la muñeca salvo {orient:true}. */
export function setHandGrip(a,side,mode,gripWeight=1,{orient}={}){const m=MODES[mode];if(!m)throw Error('modo de agarre desconocido: '+mode);const w=clamp(gripWeight),s=sign(side);
  if(orient??m.orient)orientPalm(a,side,m.palm(s).normalize());
  limitWrist(a,side);if(w<1&&!m.orient)clampAnatomicalWrist(a,side,Q(),0,1-w);
  if(m.open)setFingers(a,side,PRE*(1-w),m.open*w);else setFingers(a,side,mix(PRE,m.curl,w))}
/** centro hueco de la palma cerrada en el mundo: {position, axis (hacia el pulgar), palmNormal, fingerDir} */
export function getGripSocketWorld(a,side,{propRadius=.017,barrelAxialOffset=0}={}){const n=SD(side),D=delta(a,n+'hand'),G=wq(a.g);
  const fingerDir=boneWorld(a,n+'handmiddle1').sub(boneWorld(a,n+'hand')).normalize(),palmNormal=V(0,-1,0).applyQuaternion(bind(a,n+'hand').wq.clone().invert()).applyQuaternion(wq(a.bones[n+'hand'])).normalize();
  const axis=boneWorld(a,n+'handindex1').sub(boneWorld(a,n+'handpinky1'));axis.addScaledVector(fingerDir,-axis.dot(fingerDir)).normalize();
  const position=boneWorld(a,n+'hand').addScaledVector(fingerDir,a.palm[0]).addScaledVector(palmNormal,a.palm[1]+(propRadius-.017)).addScaledVector(axis,barrelAxialOffset);
  return{position,axis,palmNormal,fingerDir}}
export const wristForGrip=(a,center,fd,pn,propRadius=.017)=>center.clone().addScaledVector(fd,-a.palm[0]).addScaledVector(pn,-a.palm[1]-(propRadius-.017));

/** re-agarre cíclico. reachPhase 0..1; ropeTangentVel en m por unidad de fase, sobre la línea de tiro.
    Quíntica: acelera desde startPos y llega con velocidad solo axial (normal 0) y aceleración 0. */
export function smoothTangentialCatch(reachPhase,startPos,ropeAttachPos,ropeTangentVel,{startVel=V(),duration=.45,closeTime=.18}={}){const u=clamp(reachPhase),u3=u*u*u,u4=u3*u,u5=u4*u;
  const h0=1-10*u3+15*u4-6*u5,g0=u-6*u3+8*u4-3*u5,g1=-4*u3+7*u4-3*u5,h1=10*u3-15*u4+6*u5;
  const position=V().addScaledVector(startPos,h0).addScaledVector(startVel,g0).addScaledVector(ropeTangentVel,g1).addScaledVector(ropeAttachPos,h1);
  const close=ramp(u,1-Math.min(1,closeTime/duration),1);return{position,fingerCurl:mix(PRE,1,close),gripWeight:close,contact:u>=1}}

/** al soltar un proyectil. tr = segundos desde la liberación. target (marco del atleta) orienta las palmas.
    lowerArms baja los brazos hasta junto a los muslos. Llamar con los brazos en su pose de lanzamiento. */
export function applyThrowFollowThrough(a,tr,o={}){if(tr<=0)return;inAthleteFrame(a,()=>followThrough(a,tr,o))}
function followThrough(a,tr,{target=null,lowerArms=false,lag=.05}){const k=ramp(tr,0,.16),u=ramp(tr,.28,1.68);
  for(const s of [1,-1]){const n=SD(s),d=ramp(tr-(s<0?lag:0),.14,1.58),S=boneWorld(a,n+'arm');
    if(lowerArms){const h=boneWorld(a,n+'hand'),sp=.085*ramp(tr,0,.14)*(1-ramp(tr,.53,.98)),o=h.clone().add(V(s*sp,0,0)),v=1-d;
      const P1=S.clone().add(V(-s*.02,.10,.47)),P2=S.clone().add(V(0,-.32,.30)),P3=S.clone().add(V(s*.10,-.522,.03));
      const w=o.multiplyScalar(v*v*v).addScaledVector(P1,3*v*v*d).addScaledVector(P2,3*v*d*d).addScaledVector(P3,d*d*d);
      const fd=V(0,.62,.78).lerp(V(0,.1,1),ramp(d,0,.5)).lerp(V(0,-1,.14),ramp(d,.5,1)).normalize(),pn=V(-s,0,0).addScaledVector(fd,s*fd.x).normalize();
      solveArm(a,s,w,V(s*.26,-.55,.2).lerp(V(s*.32,-.35,-.9),ramp(d,.05,.8)),fd,pn)}
    let palm=V(-s*.55,-.35,.76);if(target)palm=target.clone().sub(S).normalize().add(V(-s*.55,-.2,0));
    orientPalm(a,s,palm.lerp(V(-s,0,0),u).normalize(),{flex:mix(8*ramp(tr,.02,.22),3,u),weight:k});
    const snapF=ramp(tr,0,.14)*(1-ramp(tr,.2,.8));setFingers(a,s,.22*d,Math.max(.55*(1-d),.6*snapF))}}

/* ================= MIRADA Y TORSO ================= */
function headForward(a){const h=a.bones.head;return Z.clone().applyQuaternion(wq(h).multiply(bind(a,'head').wq.clone().invert())).applyQuaternion(wq(a.g).invert())}
/** mirada 35 % cuello / 65 % cabeza hacia un punto del mundo, con límites */
export function dampedLookAt(a,target,weight=1,{up=38,down=46,yaw=62}={}){if(weight<=0)return;a.g.updateMatrixWorld(true);
  const f=headForward(a),d=target.clone().sub(boneWorld(a,'head').add(V(0,.09,0))).applyQuaternion(wq(a.g).invert()),yw=v=>Math.atan2(v.x,v.z)/DEG,pt=v=>Math.atan2(-v.y,Math.hypot(v.x,v.z))/DEG;
  const dy=(clamp(yw(d),-yaw,yaw)-yw(f))*weight,dp=(clamp(pt(d),-up,down)-pt(f))*weight;
  for(const [b,w] of [['neck',.35],['head',.65]]){twist(a,b,Y,dy*w);const az=(yw(f)+dy)*DEG;twist(a,b,V(Math.cos(az),0,-Math.sin(az)),dp*w)}}
/** compensa el cabeceo del torso: 25–35 %, tope 20°, repartido 35 % Neck / 65 % Head */
export function applyTorsoHeadCompensation(a,pitchRatio=.30){const v=boneWorld(a,'neck').sub(boneWorld(a,'hips')).applyQuaternion(wq(a.g).invert()),pitch=Math.atan2(v.z,v.y)/DEG,c=clamp(pitch*clamp(pitchRatio,.25,.35),-20,20);
  twist(a,'neck',X,-c*.35);twist(a,'head',X,-c*.65);return{torsoPitch:pitch,compensation:c}}
const targetPoint=t=>t.bones?boneWorld(t,'spine2').multiplyScalar(.7).addScaledVector(boneWorld(t,'lefthand'),.15).addScaledVector(boneWorld(t,'righthand'),.15):t;
const yawTo=(a,p)=>{const f=headForward(a),d=p.clone().sub(boneWorld(a,'head')).applyQuaternion(wq(a.g).invert()),y=Math.atan2(d.x,d.z)-Math.atan2(f.x,f.z);return Math.atan2(Math.sin(y),Math.cos(y))/DEG};
/** espera atenta: 12 % de yaw en Spine2 + mirada 35/65. Aplicar sobre Turning o Iddle */
export function applyPartnerAttention(a,target,{weight=1,spineShare=.12}={}){if(weight<=0)return;const p=targetPoint(target);twist(a,'spine2',Y,spineShare*clamp(yawTo(a,p),-65,65)*weight);dampedLookAt(a,p,weight)}
/** blendPhase 0 = mira la diana, 1 = sigue el proyectil */
export function applyTargetThenProjectileGaze(a,targetPos,projectilePos,blendPhase,{weight=1,up=42}={}){const k=smootherstep(blendPhase);twist(a,'spine1',X,-5*(1-k)*weight);twist(a,'spine2',X,-8*(1-k)*weight);dampedLookAt(a,targetPos.clone().lerp(projectilePos,k),weight,{up})}
/** giro de cuerpo entero para mirar: cadera 7°, Spine..Spine2 16°, peso y talón contrario */
export function applyWholeBodyLookTurn(a,targetPos,weight=1){if(weight<=0)return;const s=Math.sign(yawTo(a,targetPos))||1;
  shiftWeight(a,{dx:.036*s*weight,dy:-.014*weight,yaw:7*s*DEG*weight,feet:{[-s]:{heel:7*weight}}});for(const [n,d] of [['spine',4],['spine1',5],['spine2',7]])twist(a,n,Y,d*s*weight);dampedLookAt(a,targetPos,weight)}

/** mueve la pelvis dejando los pies anclados (o dando un paso). yaw en rad; feet[1|-1]={dx,dz,y,yaw,heel} */
export function shiftWeight(a,o={}){inAthleteFrame(a,()=>shift(a,o))}
function shift(a,{dx=0,dy=0,dz=0,yaw=0,feet={}}){a.g.updateMatrixWorld(true);const G=wq(a.g),loc=v=>v.applyQuaternion(G),L={};
  for(const s of [1,-1]){const n=SD(s);L[s]={a:boneWorld(a,n+'foot'),k:boneWorld(a,n+'leg'),h:boneWorld(a,n+'upleg'),t:boneWorld(a,n+'toebase'),f:delta(a,n+'foot'),q:delta(a,n+'toebase')}}
  const h=a.bones.hips,hw=boneWorld(a,'hips').add(loc(V(dx,dy,dz)));h.position.copy(h.parent.worldToLocal(hw));h.quaternion.copy(wq(h.parent).invert().multiply(Q().setFromAxisAngle(loc(V(0,1,0)),yaw).multiply(wq(h))));h.updateMatrixWorld(true);
  for(const s of [1,-1]){const o=L[s],m=feet[s]||{},d=loc(V(m.dx||0,m.y||0,m.dz||0)),an=o.a.clone().add(d),ball=o.t.clone().add(d);let f=o.f,q=o.q;
    if(m.yaw){const r=Q().setFromAxisAngle(loc(V(0,1,0)),m.yaw);f=r.clone().multiply(f);q=r.clone().multiply(q);an.sub(ball).applyQuaternion(r).add(ball)}
    if(m.heel){const r=Q().setFromAxisAngle(loc(V(1,0,0)),m.heel*DEG);f=r.clone().multiply(f);an.sub(ball).applyQuaternion(r).add(ball)}
    const pole=o.k.clone().sub(o.h.clone().lerp(o.a,.5)).add(loc(V(0,0,.06))).normalize();solveLeg(a,s,an,pole,G.clone().invert().multiply(f),G.clone().invert().multiply(q))}}

/** cansancio humano: clavículas bajas, codos bajos, brazos colgando, palmas a los muslos. intensity 0..1 */
export function poseExhaustedRecovery(a,t,intensity=1){inAthleteFrame(a,()=>exhausted(a,t,intensity))}
function exhausted(a,t,intensity){const i=clamp(intensity),br=Math.sin(t*4.6),k=a.H/1.8,h=bind(a,'hips').wp;bindPose(a);
  poseBody(a,{hip:V(0,h.y-.02-.035*i,h.z-.02*i),pel:[5*i,0,0],sp:[3*i,4*i+1.8*br*i,3.5*i+.8*br*i],neck:6*i,head:2*i,clav:[-9*i+1.7*br*i,-9*i+1.7*br*i],protract:5*i});
  for(const s of [1,-1]){const F=bind(a,SD(s)+'toebase').wp;plantFoot(a,s,s*.14*k,F.z,{yaw:s*7,knee:V(s*.1,0,1)})}
  for(const s of [1,-1]){const S=boneWorld(a,SD(s)+'arm');solveArm(a,s,S.clone().add(V(s*.10,-.52*k,.03+.012*br*i)),V(s*.25,-.6,-.5),V(0,-1,.14).normalize(),V(-s,0,0));orientPalm(a,s,V(-s,0,0));setFingers(a,s,.1)}}

/* ================= CICLOS IK ================= */
function spline(ts,ys){const n=ts.length,h=ts.map((t,i)=>(i<n-1?ts[i+1]:ts[0]+1)-t),A=[],r=[];
  for(let i=0;i<n;i++){const p=(i+n-1)%n,q=(i+1)%n,row=Array(n).fill(0);row[p]+=h[p];row[i]+=2*(h[p]+h[i]);row[q]+=h[i];A.push(row);r.push(6*((ys[q]-ys[i])/h[i]-(ys[i]-ys[p])/h[p]))}
  for(let k=0;k<n;k++)for(let i=k+1;i<n;i++){const f=A[i][k]/A[k][k];for(let j=k;j<n;j++)A[i][j]-=f*A[k][j];r[i]-=f*r[k]}
  const M=Array(n);for(let i=n-1;i>=0;i--){let v=r[i];for(let j=i+1;j<n;j++)v-=A[i][j]*M[j];M[i]=v/A[i][i]}
  return x=>{x=(((x-ts[0])%1)+1)%1+ts[0];let i=n-1;while(i>0&&ts[i]>x)i--;const q=(i+1)%n,H=h[i],u=ts[i]+H-x,v=x-ts[i];return(M[i]*u*u*u+M[q]*v*v*v)/(6*H)+(ys[i]/H-M[i]*H/6)*u+(ys[q]/H-M[q]*H/6)*v}}
/* coloca la cadera para cumplir rodilla, retroceso y ángulo real de torso */
function solveStance(a,{lean,ty,tz,tx=0,knee,back,ankZ=0,ankY,build}){const L1=dist(a,'leftupleg','leftleg'),L2=dist(a,'leftleg','leftfoot');let hy=bind(a,'hips').wp.y-.1,hz=ankZ-(back||0),Lp=lean;
  for(let i=0;i<4;i++){home(a);build(V(tx,hy,hz),Lp);const u=boneWorld(a,'leftupleg').add(boneWorld(a,'rightupleg')).multiplyScalar(.5);let Ty=ty,Tz=tz;
    if(knee!==undefined){const d=Math.sqrt(L1*L1+L2*L2-2*L1*L2*Math.cos(knee*DEG));Tz=ankZ-back;Ty=ankY+Math.sqrt(Math.max(.01,d*d-back*back))}
    const v=boneWorld(a,'neck').sub(boneWorld(a,'hips'));hy+=Ty-u.y;hz+=Tz-u.z;Lp+=lean-Math.atan2(v.z,v.y)/DEG}}
const SKI_T=[0,.18,.32,.45,.60,.75,.87],K=y=>spline(SKI_T,y);
const SKI={lean:K([14,38,48,50,40,24,15]),knee:K([160,132,126,124,136,151,161]),back:K([-.01,.15,.21,.21,.15,.07,.01]),hz:K([.29,.39,.11,-.19,.20,.45,.43]),hy:K([.53,.22,-.35,-.63,-.45,-.15,.22]),hx:K([.20,.17,.22,.29,.27,.21,.20]),px:K([.80,.50,.55,.70,.70,.65,.75]),py:K([-.50,-.85,-.40,-.15,-.30,-.65,-.60]),pz:K([.30,0,-.78,-.75,-.68,-.35,.05]),heel:K([10,0,0,0,0,1,6]),arm:K([0,.25,.70,1,.80,.45,.15])};
export const SKI_PERIOD=1.35,SKI_PULLEYS=[V(.262,2.335,.605),V(-.262,2.335,.605)];
function grabPole(a,s,center,pulley,pole,curl){const pn=V(-s,0,0);let f=center.clone().sub(boneWorld(a,SD(s)+'arm')).normalize(),fd;
  for(let i=0;i<5;i++){const y=V(0,f.y,f.z).normalize(),th=V(0,y.z,-y.y),cab=V(0,pulley.y-center.y,pulley.z-center.z).normalize(),g=Math.atan2(th.y*cab.z-th.z*cab.y,th.y*cab.y+th.z*cab.z),ax=th.applyAxisAngle(X,.7*Math.tanh(g/.7));fd=V(0,-ax.z,ax.y);
    const r=solveArm(a,s,wristForGrip(a,center,fd,pn),pole,fd,pn);f=r.E.clone().sub(r.K).normalize()}
  limitWrist(a,s);setFingers(a,s,curl)}
/* sockets del marco del atleta (identidad) → mundo */
const toWorld=(M,h)=>{const q=Q().setFromRotationMatrix(M),r={...h,position:h.position.clone().applyMatrix4(M)};for(const n of ['axis','palmNormal','fingerDir'])if(h[n])r[n]=h[n].clone().applyQuaternion(q);return r};
/** poseSkiErg(atleta, fase 0..1) → [{position,axis}] izquierda, derecha EN MUNDO. Respeta place().
    La máquina va en el mismo marco que el atleta: copia position/rotation a ski.group y pasa a setHandle los sockets .local */
export function poseSkiErg(a,phase,o={}){return inAthleteFrame(a,M=>skiErg(a,phase,o).map(h=>({...toWorld(M,h),local:h})))}
function skiErg(a,phase,{grip=1,pulleys=SKI_PULLEYS}){bindPose(a);const k=a.H/1.8,p=((phase%1)+1)%1,v={};for(const n in SKI)v[n]=SKI[n](p);const hd=SKI.lean(p-.035),ar=clamp(v.arm),heel=Math.max(0,v.heel),ankle=bind(a,'leftfoot').wp.y,comp=Math.min(18,.30*hd);
  solveStance(a,{lean:v.lean,knee:Math.min(168,v.knee),back:v.back*k,ankY:ankle+.012*heel/10,build:(hip,L)=>poseBody(a,{hip,pel:[L*.6,0,0],sp:[L*.14,L*.14,L*.12],neck:hd-.35*comp,head:hd-comp,clav:[-15+13*(1-ar),-15+13*(1-ar)],protract:4+6*(1-Math.abs(2*ar-1))})});
  for(const s of [1,-1])plantFoot(a,s,s*.135*k,.11*k,{yaw:s*7,heel,knee:V(s*.1,0,1)});
  const reach=(dist(a,'leftarm','leftforearm')+dist(a,'leftforearm','lefthand'))/.55;
  return [1,-1].map((s,i)=>{const S=boneWorld(a,SD(s)+'arm');grabPole(a,s,V(s*v.hx*k,S.y+v.hy*reach,S.z+v.hz*reach),pulleys[i],V(s*v.px,v.py,v.pz),grip);const g=getGripSocketWorld(a,s);return{position:g.position,axis:g.axis}})}

export const SLED_PERIOD=1.45;
/* puño sobre la cuerda (eje del puño = tangente); con grip<1 la muñeca se suelta a neutro */
function ropeHand(a,s,center,pole,grip,curl,dir){const t=dir.clone().normalize(),pf=V(-s*.55,-.8,0);pf.addScaledVector(t,-pf.dot(t)).normalize();const fd=pf.addScaledVector(t,.3).normalize(),ax=t.clone().addScaledVector(fd,-t.dot(fd)).normalize(),pn=ax.cross(fd).multiplyScalar(-s);
  solveArm(a,s,wristForGrip(a,center,fd,pn),pole,fd,pn);limitWrist(a,s);if(grip<1)clampAnatomicalWrist(a,s,Q(),0,1-grip);setFingers(a,s,curl*.98)}
/** poseSledPull(atleta, t, {hook}) · hook = gancho del trineo en el marco del atleta (V(0,.17,z)).
    → {hands:[izq,der]:{position,axis,weight}, front, rear, hook}. La cuerda pasa hook → front → rear → cola. */
export function poseSledPull(a,t,o={}){return inAthleteFrame(a,M=>{const r=sledPull(a,t,o),hands=r.hands.map(h=>toWorld(M,h));
  return{hands,front:hands[r.hands.indexOf(r.front)],rear:hands[r.hands.indexOf(r.rear)],hook:r.hook.clone().applyMatrix4(M),local:r}})}
function sledPull(a,t,{hook=V(0,.17,2.4),period=SLED_PERIOD,feetWidth=.235}){bindPose(a);const p=t/period,k=a.H/1.8,c2=(x,o=0)=>Math.cos(2*Math.PI*(x-o)),mod=x=>((x%1)+1)%1;
  const near=V(0,.70*k,.02),dir=hook.clone().sub(near).normalize(),ankle=bind(a,'leftfoot').wp.y;
  const torso=(lean,y,sh,bk)=>{const comp=Math.min(18,.32*lean);solveStance(a,{lean,ty:.60*k,tz:-.36*k+bk,tx:sh,ankY:ankle,build:(hip,L)=>poseBody(a,{hip,pel:[L*.52,y*.25,0],sp:[L*.16,L*.17,L*.17],yaw:y*.75,neck:lean-.35*comp,head:lean-comp+2.6*c2(2*p,.14),headYaw:y*.12,clav:[2+y*.18,2-y*.18],protract:9})});
    for(const s of [1,-1])plantFoot(a,s,s*feetWidth*k,(s>0?.17:.07)*k,{yaw:s*15,knee:V(s*.34,0,1)})};
  const reach=s=>{torso(43,-12*s,0,0);const l1=dist(a,SD(s)+'arm',SD(s)+'forearm'),l2=dist(a,SD(s)+'forearm',SD(s)+'hand'),L=Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(172*DEG)),fd=V(0,-1,0).addScaledVector(dir,dir.y).normalize().multiplyScalar(.62).addScaledVector(dir,.78).normalize(),o=near.clone().add(fd.multiplyScalar(-a.palm[0]).add(V(s*a.palm[1],0,0))).sub(boneWorld(a,SD(s)+'arm')),b=o.dot(dir);return -b+Math.sqrt(Math.max(0,b*b-(o.lengthSq()-L*L)))};
  const R={},H={};for(const s of [1,-1]){R[s]=near.clone().addScaledVector(dir,reach(s)+.06*k);H[s]=near.clone().addScaledVector(dir,-.015*k)}
  torso(40+3.5*c2(2*p,.02),-12*c2(p,.02),.016*Math.sin(2*Math.PI*p),.022*c2(2*p,.05));
  /* recorrido libre de cada mano según su fase f (0 = alcance, .5 = cadera) */
  const path=(s,f)=>{const ph=2*Math.PI*f+.161*(Math.cos(2*Math.PI*f)-1),q=(1-Math.cos(ph))/2,sn=Math.sin(ph),out=ramp(f,.522,.60)*(1-ramp(f,.925,.99)),g=R[s].clone().lerp(H[s],q);g.x+=s*(.035-.012*sn+.16*out);g.y+=.012*sn-.11*out;return g};
  const F={1:mod(p),[-1]:mod(p+.5)},G={},W={},E=.82,GT=.10/period,GC=.18/period;
  for(const s of [1,-1]){const f=F[s];let g=path(s,f),curl;
    W[s]=f<.52?1:f<.52+GT?1-smootherstep((f-.52)/GT):f<1-GC?0:smootherstep((f-1+GC)/GC);curl=W[s];
    if(f>E){const other=path(-s,mod(f+.5)),u=(f-E)/(1-E),end=path(s,.999999),lineU=(end.z-hook.z)/(other.z-hook.z),contact=hook.clone().lerp(other,lineU);
      const vel=path(s,.03).sub(path(s,0)).multiplyScalar((1-E)/.03),line=contact.clone().sub(hook).normalize(),axial=line.multiplyScalar(vel.dot(line));
      const c=smoothTangentialCatch(u,path(s,E),contact,axial,{startVel:path(s,E+.002).sub(path(s,E-.002)).multiplyScalar((1-E)/.004),duration:(1-E)*period});g=c.position;curl=c.gripWeight}
    else if(f<.25){const other=path(-s,mod(f+.5)),u=(g.z-hook.z)/(other.z-hook.z);g.lerp(hook.clone().lerp(other,u),1-ramp(f,0,.25))}
    G[s]=g;ropeHand(a,s,g,V(s*(.42+(f>.5?.1*ramp(f,.5,.65)*(1-ramp(f,.85,1)):0)),-.30,-.86),W[s],curl,hook.clone().sub(g))}
  const hands=[1,-1].map(s=>({...getGripSocketWorld(a,s),weight:W[s]}));
  const [L_,Rr]=hands,front=W[1]>.5&&(W[-1]<=.5||L_.position.z>=Rr.position.z)?L_:Rr;return{hands,front,rear:front===L_?Rr:L_,hook:hook.clone()}}

/* ---------- WALL BALL (biomecánica aprobada en Doubles · Bloque B v8) ---------- */
/** phase 0..1 ↔ `duration` s: carga (0) → extensión → suelta (`release`) → follow-through → brazos abajo (1) */
export const WALLBALL={duration:2.6,release:(40.62-39.70)/2.6,t0:39.70,releaseAt:40.62};
const WB_R=.172,G_=9.81,ARMS=['leftarm','rightarm','leftforearm','rightforearm'];
function wbArms(a,tt,o,push){const REL=WALLBALL.releaseAt,br=Math.sin(tt*4.4);
  bindPose(a);sampleClip(a,'airSquat',.40+.58*ramp(tt,39.70,REL+.90));a.g.updateMatrixWorld(true);
  const catch_=ramp(tt,40.88,41.28)-ramp(tt,41.30,41.95),live=ramp(tt,40.9,41.5);
  shift(a,{dx:.022*Math.sin((tt-40.9)*2.7)*live,dy:-.052*catch_-live*(.016+.006*Math.sin(tt*4.3)),dz:-.018*catch_});
  twist(a,'spine',X,5*catch_);twist(a,'spine1',X,1.3*br*live);twist(a,'spine2',Z,1.2*Math.sin((tt-41.02)*2.7)*live);twist(a,'leftshoulder',Z,1.2*br*live);twist(a,'rightshoulder',Z,-1.2*br*live);
  const k=a.H/1.8,hold=boneWorld(a,'spine2').add(V(0,.055*k,.352*k)),e=ramp(tt,40.14,REL+.10),R=o.radius??WB_R;
  let cen=hold;if(push&&tt>push.a){if(tt<REL){const u=(tt-push.a)/push.T,u2=u*u,u3=u2*u;cen=V().addScaledVector(push.p0,2*u3-3*u2+1).addScaledVector(push.m0,(u3-2*u2+u)*push.T).addScaledVector(push.p1,-2*u3+3*u2).addScaledVector(push.v1,(u3-u2)*push.T)}
    else cen=push.p1.clone().addScaledVector(push.v1,.05*(1-Math.exp(-(tt-REL)/.05)))}
  for(const s of [1,-1]){const n0=SD(s),d=ramp(tt-(s<0?.05:0),40.76,42.20),n=V(s*.97,mix(-.18,-.20,e),mix(-.12,-.06,e)).normalize();let fd=V(0,.80,.60).lerp(V(0,.62,.78),ramp(tt,REL,REL+.3));fd.addScaledVector(n,-fd.dot(n)).normalize();
    const cup=()=>cen.clone().addScaledVector(n,R+.016).addScaledVector(fd,-.075);let w=cup(),pn=n.clone().negate(),pole=V(s*mix(.22,.26,e),mix(-.85,-.5,e),mix(-.25,.2,e));
    twist(a,n0+'shoulder',Z,s*13*e*(1-d));
    /* cuna: la palma se orienta con el antebrazo real (muñeca neutra, tangente al balón) */
    for(let it=0;it<5&&d<1;it++){solveArm(a,s,w,pole,fd,pn,{twistShare:.5});const f=boneWorld(a,n0+'hand').sub(boneWorld(a,n0+'forearm')).normalize();fd.copy(f.addScaledVector(n,-f.dot(n)).normalize());w=cup()}
    if(d>0){const S=boneWorld(a,n0+'arm'),P1=S.clone().add(V(-s*.02,.10,.47)),P2=S.clone().add(V(0,-.32,.30)),P3=S.clone().add(V(s*(s>0?.095:.10),-.522,(s>0?.015:.04)+.012*br)),u=1-d;
      w=w.multiplyScalar(u*u*u).addScaledVector(P1,3*u*u*d).addScaledVector(P2,3*u*d*d).addScaledVector(P3,d*d*d);
      fd=d<.5?fd.lerp(V(0,.1,1),ramp(d,0,.5)).normalize():V(0,.1,1).lerp(V(0,-1,.14),ramp(d,.5,1)).normalize();
      pn=pn.lerp(V(-s,0,0),ramp(d,.05,.75)).normalize();fd.addScaledVector(pn,-fd.dot(pn)).normalize();pole=pole.lerp(V(s*.32,-.35,-.9),ramp(d,.05,.8))}
    solveArm(a,s,w,pole,fd,pn,{twistShare:.5});if(tt<=REL)limitWrist(a,s);setFingers(a,s,.22*d,.55*(1-d))}
  return{cen,hold}}
/* datos de la suelta (una vez por atleta/diana): trayectoria de empuje Hermite que llega con la velocidad de vuelo */
function wbPush(a,o){const D=o.distance??.98,H=o.targetHeight??3.0,R=o.radius??WB_R,key=`${D}|${H}|${R}`,C=a.wallBall??={};if(C[key])return C[key];
  const REL=WALLBALL.releaseAt,k=a.H/1.8,hold=t=>wbArms(a,t,o,null).hold;wbArms(a,REL,o,null);
  const p1=V(0,boneWorld(a,'leftarm').y+.45*k,.34*k),vy=Math.sqrt(2*G_*(H-p1.y)),v1=V(0,vy,(D-R-p1.z)/(vy/G_)),T=clamp(2*(p1.y-hold(REL-.36).y)/vy,.26,.44),aa=REL-T,p0=hold(aa),m0=hold(aa+.004).sub(hold(aa-.004)).multiplyScalar(125);
  const push={a:aa,T,p0,m0,p1,v1,D,H},grab=t=>{wbArms(a,t,o,push);return Object.fromEntries(ARMS.map(n=>[n,a.bones[n].quaternion.clone()]))};push.q0=grab(REL-1/30);push.q1=grab(REL);return C[key]=push}
/** tras soltar, los brazos conservan su velocidad angular y la amortiguan */
function wbMomentum(a,u,{q0,q1}){if(u>.45)return;const w=1-ramp(u,.10,.42),m=30*.075*(1-Math.exp(-u/.075));
  for(const n of ARMS){const d=q0[n].clone().invert().multiply(q1[n]),amt=m*(n.includes('forearm')?.35:.85),ang=2*Math.acos(Math.min(1,Math.abs(d.w))),ex=q1[n].clone();
    if(ang>1e-4)ex.multiply(Q().setFromAxisAngle(V(d.x,d.y,d.z).normalize().multiplyScalar(d.w<0?-1:1),ang*amt));a.bones[n].quaternion.slerp(ex,w)}a.g.updateMatrixWorld(true)}
/** manos que se abren al soltar para no seguir el balón */
function wbSpread(a,tt){const sp=.085*ramp(tt,WALLBALL.releaseAt,WALLBALL.releaseAt+.14)*(1-ramp(tt,41.15,41.60));if(sp<=.001)return;a.g.updateMatrixWorld(true);
  for(const s of [1,-1]){const n=SD(s),h=boneWorld(a,n+'hand'),f=boneWorld(a,n+'handmiddle1').sub(h).normalize();solveArm(a,s,h.clone().add(V(s*sp,0,0)),V(s*.26,-.55,.2),f,V(-s,0,0),{twistShare:.5})}}
/** poseWallBall(a, phase, opts) — requiere loadClip(a,'airSquat'). Respeta place(); la diana está al frente (+Z del atleta).
    opts: {distance:.98, targetHeight:3.0, radius:.172, gaze:true, projectile:Vector3 mundo, gazeBlend:0..1}
    → {ball (centro en mundo, mientras no se ha soltado), released, sinceRelease, release:{t,position,velocity}, target, hands} */
export function poseWallBall(a,phase,o={}){if(!a.clips.airSquat)throw Error("poseWallBall: falta loadClip(a,'airSquat')");
  const tt=WALLBALL.t0+clamp(phase)*WALLBALL.duration,REL=WALLBALL.releaseAt;let ball,push;
  const M=inAthleteFrame(a,M=>{push=wbPush(a,o);ball=wbArms(a,tt,o,push).cen;if(tt>REL){wbMomentum(a,tt-REL,push);wbSpread(a,tt);followThrough(a,tt-REL,{})}return M});
  const q=Q().setFromRotationMatrix(M),target=V(0,push.H,push.D).applyMatrix4(M),position=push.p1.clone().applyMatrix4(M),velocity=push.v1.clone().applyQuaternion(q);
  if(o.gaze??true){const up=31+11*ramp(tt,40.15,40.60);applyTargetThenProjectileGaze(a,target,o.projectile??target,o.gazeBlend??0,{up})}
  return{ball:ball.clone().applyMatrix4(M),released:tt>=REL,sinceRelease:tt-REL,release:{t:REL-WALLBALL.t0,position,velocity},target,hands:[1,-1].map(s=>getGripSocketWorld(a,s))}}
/** recepción frustrada / descanso: estira los brazos al balón (reach), se retracta al pecho (chest) y queda
    colgando con codos bajos (fatigue). ball = posición del balón en mundo (solo para reach). Respeta place(). */
export function poseWallBallRest(a,t,{reach=0,chest=0,fatigue=1,ball=null}={}){const F_=clamp(fatigue),br=Math.sin(t*4.6),A1=clamp(reach),A2=clamp(chest);
  inAthleteFrame(a,M=>{exhausted(a,t,F_*.6);const lb=ball?ball.clone().applyMatrix4(M.clone().invert()):V(0,1.4,1.2);
    for(const s of [1,-1]){const n=SD(s),S=boneWorld(a,n+'arm'),h0=boneWorld(a,n+'hand'),l1=dist(a,n+'arm',n+'forearm'),l2=dist(a,n+'forearm',n+'hand'),len=d=>Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(d*DEG));
      const d=lb.clone().sub(S).normalize();d.y=Math.min(d.y,.18);d.z=Math.max(d.z,.6);d.normalize();
      const tg=h0.clone().lerp(S.clone().addScaledVector(d,len(128)).add(V(s*.05,-.02,0)),A1).lerp(S.clone().add(V(s*.08,-.25,.36)),A2).lerp(S.clone().addScaledVector(V(s*.21,-.97,.09).normalize(),len(161)),F_);
      const fd=V(s*.10,.62,.78).lerp(V(s*.04,.50,.86),A2).lerp(V(s*.05,-.98,.16),F_).normalize(),pn=V(-s,0,.20).lerp(V(-s,-.05,.05),F_);pn.addScaledVector(fd,-fd.dot(pn)).normalize();
      solveArm(a,s,tg,V(s*.25,-.60,-.22).lerp(V(s*.30,-.15,-1),F_).normalize(),fd,pn,{twistShare:.65});
      orientPalm(a,s,V(-s*.85,.45,.28).lerp(V(-s,0,0),F_).normalize(),{flex:-12+15*F_});setFingers(a,s,0,.45*(1-F_))}})}

/* ---------- REMO (RowErg) ---------- */
/** fase 0 = catch · .02–.42 drive (piernas → torso → brazos) · .45–.98 recobro (brazos → torso → rodillas) */
export const ROW={period:2.4,finish:.43,leanCatch:25,leanFinish:-22,barRadius:.023};
const rowBlend=p=>({legs:ramp(p,0,.27)*(1-ramp(p,.63,.98)),torso:ramp(p,.13,.37)*(1-ramp(p,.52,.76)),arms:ramp(p,.24,.43)*(1-ramp(p,.45,.64))});
/* punto más bajo de glúteos (vértices de cadera/muslo bajo la articulación) */
function seatContact(a){a.glutes??=a.meshes.map(m=>{const I=m.geometry.attributes.skinIndex,W=m.geometry.attributes.skinWeight,own=new Set(['hips','leftupleg','rightupleg'].map(n=>a.bones[n])),list=[];for(let i=0;i<I.count;i++){let w=0;for(let k=0;k<4;k++)if(own.has(m.skeleton.bones[I.getComponent(i,k)]))w+=W.getComponent(i,k);if(w>.7)list.push(i)}return{m,list}});
  a.g.updateMatrixWorld(true);const h=boneWorld(a,'hips'),v=V();let y=9;for(const {m,list} of a.glutes){m.skeleton.update();for(const i of list){m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);if(Math.abs(v.z-h.z)<.12&&Math.abs(v.x-h.x)<.16&&v.y<h.y&&v.y<y)y=v.y}}return y}
function rowErg_(a,p,rower){const k=a.H/1.8,{legs,torso,arms}=rowBlend(p),lean=mix(ROW.leanCatch,ROW.leanFinish,torso),seatTop=.422,plate=V(0,.328,.292),up=V(0,.788,.615),nrm=V(0,.615,-.788);
  bindPose(a);const L1=dist(a,'leftupleg','leftleg'),L2=dist(a,'leftleg','leftfoot'),A=bind(a,'leftfoot').wp,B=bind(a,'lefttoebase').wp;
  /* pies: metatarso apoyado sobre el estribo inclinado; el talón se despega en el catch */
  const heel=14*(1-legs),Qs=euler(-52),Qf=euler(-52+heel),ball=plate.clone().addScaledVector(up,.085*k).addScaledVector(nrm,B.y+.012),ankle=ball.clone().add(A.clone().sub(B).applyQuaternion(Qf));
  /* cadera: distancia real al tobillo entre rodilla a 62° (catch) y casi extendida (finish) */
  const d=mix(Math.sqrt(L1*L1+L2*L2-2*L1*L2*Math.cos(62*DEG)),.99*(L1+L2),legs);let hipY=seatTop+mix(.095,.165,torso)*k;
  const off=bind(a,'leftupleg').wp.y-bind(a,'hips').wp.y,legsIK=()=>{for(const s of [1,-1])solveLeg(a,s,V(s*.157,ankle.y,ankle.z),V(s*.10,1,.25),Qf,Qs)};
  let hz,Lp;const body=()=>poseBody(a,{hip:V(0,hipY,hz),pel:[Lp*.55,0,0],sp:[Lp*.15,Lp*.15,Lp*.15],neck:lean*.55,head:lean*.35,clav:[-12+4*arms,-12+4*arms],protract:9-17*arms});
  /* altura de cadera medida sobre la piel: el glúteo apoya en el asiento en todas las fases */
  for(let j=0;j<3;j++){const dy0=hipY+off-ankle.y;hz=ankle.z-Math.sqrt(Math.max(.01,d*d-dy0*dy0));Lp=lean;
    for(let i=0;i<4;i++){body();const u=boneWorld(a,'leftupleg').add(boneWorld(a,'rightupleg')).multiplyScalar(.5),v=boneWorld(a,'neck').sub(boneWorld(a,'hips')),dy=u.y-ankle.y;
      hz+=ankle.z-Math.sqrt(Math.max(.01,d*d-dy*dy))-u.z;Lp+=lean-Math.atan2(v.z,v.y)/DEG}
    body();legsIK();const err=seatTop-.006-seatContact(a);if(Math.abs(err)<.002)break;hipY+=err}
  /* maneral: brazos largos hacia la guía del cable → costillas bajas */
  const S=boneWorld(a,'leftarm').add(boneWorld(a,'rightarm')).multiplyScalar(.5),reach=dist(a,'leftarm','leftforearm')+dist(a,'leftforearm','lefthand')+a.palm[0]*.7;
  const long=S.clone().add(V(0,.70,.66).sub(S).setX(0).normalize().multiplyScalar(reach*.985)),ribs=boneWorld(a,'spine1');ribs.z+=.185*k;ribs.y+=.01;
  const bar=long.lerp(ribs,arms),socks=[];
  for(const s of [1,-1]){const n=SD(s),goal=V(s*.215*k,bar.y,bar.z),aim=goal.clone(),pole=V(s*mix(.45,.62,arms),mix(-.85,-.45,arms),mix(-.15,-.75,arms));
    let f=goal.clone().sub(boneWorld(a,n+'arm')).normalize(),so;
    for(let i=0;i<7;i++){const fd=f.clone(),pn=V(0,-1,0).addScaledVector(fd,fd.y).normalize(),r=solveArm(a,s,wristForGrip(a,aim,fd,pn,ROW.barRadius),pole,fd,pn);limitWrist(a,s);
      f=r.E.clone().sub(r.K).normalize();so=getGripSocketWorld(a,s,{propRadius:ROW.barRadius});aim.add(goal.clone().sub(so.position))}
    setFingers(a,s,.9);socks.push(getGripSocketWorld(a,s,{propRadius:ROW.barRadius}))}
  const handle=socks[0].position.clone().add(socks[1].position).multiplyScalar(.5),seat=hz-.005-rower.seat.userData.rest.z;
  rower.setStroke(handle.clone().sub(rower.handle.userData.grip),seat);return{hands:socks,handle,seatOffset:seat,legs,torso,arms}}
/** poseRowErg(a, fase, rowErg) — coloca al atleta en el marco de la máquina (cualquier carril), mueve asiento,
    maneral y cable, y devuelve {hands (mundo), handle (mundo), seatOffset, legs, torso, arms} */
export function poseRowErg(a,phase,rower){const g=rower.group;a.g.position.copy(g.position);a.g.rotation.set(0,g.rotation.y,0);
  return inAthleteFrame(a,M=>{const r=rowErg_(a,((phase%1)+1)%1,rower);return{...r,hands:r.hands.map(h=>toWorld(M,h)),handle:r.handle.clone().applyMatrix4(M)}})}

/* ---------- terreno: escalera, rampa y barra ---------- */
/** bajada de escaleras por IK sobre createStairs/createStairsFromClip. s = peldaños recorridos (1 ≤ s ≤ steps−2),
    continuo. Cada pie pisa un peldaño de cada dos; contactos fijos por construcción. Devuelve {contacts} en mundo */
/** límites anatómicos del tobillo en escalera (grados respecto al pie neutro) */
export const ANKLE_LIMITS={dorsi:18,plantar:20,soft:5};
const softMax=(v,max)=>{const m=ANKLE_LIMITS.soft,k=max-m;return v<=k?v:k+m*Math.tanh((v-k)/m)};// C2
export function ankleDorsi(a,side){const n=SD(side),ang=(k,f,t)=>k.clone().sub(f).angleTo(t.clone().sub(f))/DEG,b=m=>bind(a,n+m).wp;
  return ang(b('leg'),b('foot'),b('toebase'))-ang(boneWorld(a,n+'leg'),boneWorld(a,n+'foot'),boneWorld(a,n+'toebase'))}
/** bajada de escaleras con trayectorias C2 y periódicas; el talón gira sobre ToeBase para no forzar el tobillo */
export function poseStairsDown(a,s,stairs){const g=stairs.group||stairs,{tread,riser,steps}=g.userData,k=a.H/1.8,top=i=>(steps-i)*riser,S=smootherstep,US=.6;
  const r=(x,p,q)=>S(clamp((x-p)/(q-p)));a.g.position.copy(g.position);a.g.rotation.set(0,g.rotation.y,0);
  return inAthleteFrame(a,M=>{bindPose(a);const hb=bind(a,'hips').wp,A=bind(a,'leftfoot').wp,B=bind(a,'lefttoebase').wp,contacts=[];
    const foot=side=>{const par=side>0?0:1,n=Math.floor((s-par)/2)*2+par,u=(s-n)/2,q=clamp((u-US)/(1-US)),land=i=>i*tread+.075*k;
      const z=mix(land(n),land(n+2),.12*r(q,0,.35)+.88*r(q,0,.86)),y=top(n)-2*riser*r(q,.37,1)+.078*k*r(q,0,.32)*(1-r(q,.32,.66));
      const pitch=18*(1-r(u,0,.17))+36*r(u,.30,.66)*(1-r(u,.66,.93))+18*r(u,.80,1),curl=pitch*r(u,US,US+.12)*(1-r(u,.86,1));return{z,y,pitch,curl,planted:u<=US}};
    const f=s-Math.floor(s),absorb=r(f,0,.24)*(1-r(f,.24,1));// recepción: 2.5 cm
    const F={1:foot(1),[-1]:foot(-1)},hip=V(0,top(0)-riser*s+hb.y-(.035+.025*absorb)*k+.012*Math.cos(2*Math.PI*s),s*tread-.225*k);
    poseBody(a,{hip,pel:[5,6*Math.sin(Math.PI*s),0],sp:[1,2,2],yaw:-8*Math.sin(Math.PI*s),neck:6,head:10});
    for(const side of [1,-1]){const f=F[side],yaw=side*6,ball=V(side*.11*k,f.y+B.y+.003*k,f.z),pole=V(Math.sin(yaw*DEG),0,Math.cos(yaw*DEG));
      const solve=p=>{const Q_=euler(p,yaw);solveLeg(a,side,ball.clone().add(A.clone().sub(B).applyQuaternion(Q_)),pole,Q_,euler(f.curl,yaw));return ankleDorsi(a,side)};
      let p=f.pitch;const d=solve(p),want=d>=0?softMax(d,ANKLE_LIMITS.dorsi):-softMax(-d,ANKLE_LIMITS.plantar);for(let i=0;i<10;i++)p+=(solve(p)-want)*.8;solve(p);
      if(f.planted)contacts.push(V(side*.11*k,f.y,f.z).applyMatrix4(M))}
    for(const side of [1,-1]){const Sh=boneWorld(a,SD(side)+'arm'),sw=side*Math.sin(Math.PI*s);
      solveArm(a,side,Sh.clone().add(V(side*.13*k,-.54*k,.03-.10*sw)),V(side*.25,-.3,-1),V(0,-1,.12-.15*sw).normalize(),V(-side,0,0));limitWrist(a,side);setFingers(a,side,.15)}
    return{contacts}})}
function gaitInfo(a,key){const c=a.clips[key],C=a.gait??={};if(C[key])return C[key];const N=96,S=c.strideLength;if(!(S>.2))throw Error(key+': el clip no trae avance (strideLength)');
  return inAthleteFrame(a,()=>{const feet={};for(const s of [1,-1]){const n=SD(s)+'toebase',P=[];for(let i=0;i<N;i++){bindPose(a);sampleClip(a,key,i/N);a.g.updateMatrixWorld(true);P.push(boneWorld(a,n))}
      const low=Math.min(...P.map(p=>p.y)),on=P.map(p=>p.y<low+.03*a.H/1.8),runs=[];const i0=on.indexOf(false);
      for(let j=1;j<=N;j++){const i=i0+j;if(on[i%N]){const last=runs.at(-1);last&&last.e===i-1?last.e=i:runs.push({s:i,e:i})}}
      feet[s]={low,runs:runs.filter(r=>r.e-r.s>=3).map(r=>{let z=0,m=0;for(let i=r.s;i<=r.e;i++){z+=P[i%N].z+i/N*S;m++}return{a:r.s/N,b:r.e/N,anchor:z/m}})}}
    bindPose(a);return C[key]={stride:S,feet}})}
/** punto más bajo del pie (vértices de piel) respecto al suelo hAt(z+offset); negativo = hundido */
export function footClearance(a,side,hAt=()=>0,offset=0,lift=0){const C=a.soles??={},n=SD(side);
  if(!C[n]){const own=new Set([n+'foot',n+'toebase',n+'toe_end'].map(k=>a.bones[k]).filter(Boolean));C[n]=a.meshes.map(m=>{const I=m.geometry.attributes.skinIndex,W=m.geometry.attributes.skinWeight,list=[];for(let i=0;i<I.count;i++){let w=0;for(let k=0;k<4;k++)if(own.has(m.skeleton.bones[I.getComponent(i,k)]))w+=W.getComponent(i,k);if(w>.6)list.push(i)}return{m,list}})}
  a.g.updateMatrixWorld(true);const v=V();let min=1;for(const {m,list} of C[n]){m.skeleton.update();for(const i of list){m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);min=Math.min(min,v.y+lift-hAt(v.z+offset))}}return min}
/** carrera/caminata sobre suelo plano o createRampTrack. distance = avance horizontal (m); los pies en apoyo
    quedan fijos en el mundo y siguen la pendiente. Devuelve {contacts:{side,position}} en mundo */
/** solveLeg con tope de flexión plantar (grados respecto al pie neutro de pie) */
export function limitPlantar(a,side,ankle,pole,Qf,Qt,max=21){const n=SD(side),ang=(k,f,t)=>k.clone().sub(f).angleTo(t.clone().sub(f)),b=m=>bind(a,n+m).wp,neutral=ang(b('leg'),b('foot'),b('toebase'));
  let qf=Qf.clone(),qt=Qt.clone();for(let i=0;i<4;i++){solveLeg(a,side,ankle,pole,qf,qt);const ex=ang(boneWorld(a,n+'leg'),boneWorld(a,n+'foot'),boneWorld(a,n+'toebase'))-neutral-max*DEG;if(ex<=.2*DEG)break;const r=euler(-ex/DEG);qf.premultiply(r);qt.premultiply(r)}}
export function poseOnGround(a,key,distance,{track=null,x=0,z=0,yaw=0}={}){const info=gaitInfo(a,key),S=info.stride,g=track?.group||track,hAt=z=>g?g.userData.heightAt(z):0,slope=g?g.userData.angle:0;
  /* el origen sale siempre de la pista o de las opciones: llamar dos veces con la misma distancia da la misma pose */
  if(g){x=g.position.x;z=g.position.z;yaw=g.rotation.y}a.g.position.set(x,0,z);a.g.rotation.set(0,yaw,0);
  const origin=a.g.position.clone();
  const res=inAthleteFrame(a,()=>{bindPose(a);const n=Math.floor(distance/S),phi=distance/S-n;sampleClip(a,key,phi);a.g.updateMatrixWorld(true);
    const base=hAt(distance+(slope<0?.22:0))-(slope<0?.035:0),contacts=[],plan=[1,-1].map(s=>{const name=SD(s),F=info.feet[s],toe=boneWorld(a,name+'toebase'),ankle=boneWorld(a,name+'foot'),knee=boneWorld(a,name+'leg'),hip=boneWorld(a,name+'upleg');
      let w=0,dz=0,kk=0;for(const r of F.runs)for(const [p,c] of [[phi,n],[phi+1,n-1]])if(p>=r.a&&p<=r.b){const e=Math.min(.25,(r.b-r.a)/2+1e-3)*(r.b-r.a);w=Math.min(ramp(p,r.a-e*.2,r.a+e),1-ramp(p,r.b-e,r.b+e*.2));dz=(r.anchor+c*S-(distance+toe.z))*w;kk=clamp((p-r.a)/Math.max(1e-3,r.b-r.a))}
      const z=distance+toe.z+dz,dy=hAt(z)-base-w*(toe.y-F.low);
      return{s,w,kk,contact:V(toe.x,hAt(z),z),ankle:ankle.clone().add(V(0,dy,dz)),pole:knee.sub(hip.lerp(ankle,.5)).add(V(0,0,.05)).normalize(),Qf:delta(a,name+'foot'),Qt:delta(a,name+'toebase')}});
    const tilt=euler(-slope);for(const f of plan){/* en bajada el contacto es 7° más horizontal que la rampa (talón/mediopié) y rueda a planta completa */
      const land=slope<0?euler(-7*(1-smootherstep(clamp(f.kk/.3)))*f.w):Q(),q=Q().slerp(tilt,f.w).premultiply(land),Qf=q.clone().multiply(f.Qf),Qt=q.multiply(f.Qt),solve=()=>limitPlantar(a,f.s,f.ankle,f.pole,Qf,Qt);solve();
      for(let i=0;i<2;i++){const c=footClearance(a,f.s,hAt,distance,base);if(c>=-.002)break;f.ankle.y-=c;solve()}if(f.w>.98)contacts.push({side:f.s,position:f.contact})}
    return{base,contacts}});
  const R=new THREE.Matrix4().makeRotationY(yaw);a.g.position.set(origin.x,res.base,origin.z).add(V(0,0,distance).applyMatrix4(R));a.g.updateMatrixWorld(true);
  return{contacts:res.contacts.map(c=>({side:c.side,position:c.position.applyMatrix4(R).add(V(origin.x,0,origin.z))}))}}
/** sentadilla trasera: clip backSquat + pecho abierto, escápulas retraídas, barra sobre trapecios y agarre pronado (grip.js).
    Requiere loadClip(a,'backSquat') y createBarbell(). grip = semiancho en m a 1.80 (null = .306). Devuelve {bar (mundo), hands, error (m, muñeca vs objetivo)} */
export function poseBackSquat(a,phase,barbell,{grip=null}={}){const g=barbell.group||barbell,k=a.H/1.8,ks=a.H/1.7,half=grip==null?.29*ks:grip*k;
  return inAthleteFrame(a,M=>{bindPose(a);sampleClip(a,'backSquat',phase);a.g.updateMatrixWorld(true);
    for(const n of ['spine1','spine2'])setDelta(a,n,Q().setFromAxisAngle(X,-3.25*DEG).multiply(delta(a,n)));
    const D=delta(a,'spine2'),bar=boneWorld(a,'leftarm').add(boneWorld(a,'rightarm')).multiplyScalar(.5).add(V(0,.055*k,-.105*k).applyQuaternion(D)),R=.0145,axis=X.clone().applyQuaternion(D),socks=[];
    const c={b:a.bones,bind:Object.fromEntries(Object.entries(a.bones).map(([n,b])=>[n,b.userData.bind]))},clav=['leftshoulder','rightshoulder'].map(n=>[a.bones[n],a.bones[n].quaternion.clone()]),miss=[];
    a.traps??=a.meshes.map(m=>{const I=m.geometry.attributes.skinIndex,W=m.geometry.attributes.skinWeight,own=new Set(['spine1','spine2','neck','leftshoulder','rightshoulder'].map(n=>a.bones[n])),list=[];for(let i=0;i<I.count;i++){let w=0;for(let j=0;j<4;j++)if(own.has(m.skeleton.bones[I.getComponent(i,j)]))w+=W.getComponent(i,j);if(w>.6)list.push(i)}return{m,list}});
    const contact=()=>{a.g.updateMatrixWorld(true);const v=V(),p=V(),best={d:9,n:V()};for(const {m,list} of a.traps){m.skeleton.update();for(const i of list){m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);const u=clamp(p.subVectors(v,bar).dot(axis),-.2,.2);p.copy(bar).addScaledVector(axis,u);const d=v.distanceTo(p);if(d<best.d){best.d=d;best.n.subVectors(v,p)}}}return best};
    for(let pass=0;pass<4;pass++){socks.length=0;miss.length=0;for(const [b,q] of clav)b.quaternion.copy(q);a.g.updateMatrixWorld(true);
      for(const s of [1,-1]){const n=SD(s),r=gripBar(c,n,bar,R,{k:ks,x:half});miss.push(boneWorld(a,n+'hand').distanceTo(V().fromArray(r.wrist)));socks.push(getGripSocketWorld(a,s,{propRadius:R}))}
      /* la barra apoya en los trapecios (2 mm de compresión), medido sobre la piel */
      const t=contact(),err=t.d-(R-.002);if(Math.abs(err)<.002||pass===3)break;bar.addScaledVector(t.n.normalize(),err)}
    const world=bar.clone().applyMatrix4(M),q=Q().setFromRotationMatrix(M).multiply(Q().setFromUnitVectors(X,X.clone().applyQuaternion(D)));g.position.copy(g.parent?g.parent.worldToLocal(world.clone()):world);g.quaternion.copy(q);
    return{bar:world,hands:socks.map(h=>toWorld(M,h)),error:miss}})}

/* ================= COLISIONES ================= */
/** cápsulas óseas en el mundo: [{name,side,a,b,r}] */
export function athleteCapsules(a){a.g.updateMatrixWorld(true);const k=a.H/1.8,P=n=>boneWorld(a,n),o=[],C=(name,p,q,r,side='')=>o.push({name,side,a:p,b:q,r:r*k});
  C('hips',P('hips'),P('spine1'),.122);C('spine',P('spine1'),P('neck'),.128);C('head',P('head').add(V(0,.06*k,0)),P('headtop_end'),.092);
  for(const d of ['left','right']){C('arm',P(d+'arm'),P(d+'forearm'),.052,d);C('forearm',P(d+'forearm'),P(d+'hand'),.038,d);C('hand',P(d+'hand'),P(d+'handmiddle2'),.034,d);C('upleg',P(d+'upleg'),P(d+'leg'),.078,d);C('leg',P(d+'leg'),P(d+'foot'),.052,d);C('foot',P(d+'foot'),P(d+'toebase'),.045,d)}
  return o}
export const closestOnSegment=(p,a,b)=>{const d=b.clone().sub(a),u=clamp(p.clone().sub(a).dot(d)/(d.lengthSq()||1));return a.clone().addScaledVector(d,u)};
const segSeg=(c,d)=>{let m=1e9;for(let i=0;i<=10;i++){const p=c.a.clone().lerp(c.b,i/10);m=Math.min(m,p.distanceTo(closestOnSegment(p,d.a,d.b)));const q=d.a.clone().lerp(d.b,i/10);m=Math.min(m,q.distanceTo(closestOnSegment(q,c.a,c.b)))}return m-c.r-d.r};
/** muestrea la superficie de un prop en el mundo (para objetos cóncavos, donde una caja no sirve); omitir pisos con minY */
export function surfacePoints(obj,{spacing=.03,minY=.06}={}){const out=[],seen=new Set();obj.updateMatrixWorld(true);obj.traverseVisible(m=>{if(!m.isMesh)return;const P=m.geometry.attributes.position,ix=m.geometry.index,n=ix?ix.count:P.count,at=i=>V().fromBufferAttribute(P,ix?ix.getX(i):i).applyMatrix4(m.matrixWorld),add=p=>{if(p.y<minY)return;const k=`${Math.round(p.x/spacing)},${Math.round(p.y/spacing)},${Math.round(p.z/spacing)}`;if(!seen.has(k)){seen.add(k);out.push(p)}};
  for(let i=0;i+2<n;i+=3){const a=at(i),b=at(i+1),c=at(i+2),N=Math.min(40,Math.max(1,Math.ceil(Math.max(a.distanceTo(b),a.distanceTo(c),b.distanceTo(c))/spacing)));for(let u=0;u<=N;u++)for(let v=0;v<=N-u;v++)add(a.clone().multiplyScalar(1-(u+v)/N).addScaledVector(b,u/N).addScaledVector(c,v/N))}});return out}
/** auditClearance(atletas, props) · prop = {name, points?, radius?, box?, ignore?:['hand',...]} → {minClearance (mm), worst, maxWristAngleDeg, wristOk} */
export function auditClearance(athletes,props=[]){let min=Infinity,worst=null,maxW=0,wristOk=true;const C=athletes.map(athleteCapsules),upd=(v,w)=>{if(v<min){min=v;worst=w}};
  C.forEach((caps,i)=>{for(const pr of props)for(const c of caps){if(pr.ignore?.includes(c.name))continue;const id=`${pr.name}↔${i}:${c.side}${c.name}`;
      for(const p of pr.points||[])upd(p.distanceTo(closestOnSegment(p,c.a,c.b))-c.r-(pr.radius||0),id);
      if(pr.box)for(let j=0;j<=8;j++){const p=c.a.clone().lerp(c.b,j/8);upd(pr.box.distanceToPoint(p)-c.r,id)}}
    for(let j=i+1;j<C.length;j++)for(const c of caps)for(const d of C[j])upd(segSeg(c,d),`${i}:${c.side}${c.name}↔${j}:${d.side}${d.name}`)});
  const L=WRIST_LIMITS;for(const a of athletes)for(const s of [1,-1]){const w=wristAngles(a,s);maxW=Math.max(maxW,Math.abs(w.flex),Math.abs(w.dev));if(w.flex>L.flex+.5||w.flex<-L.ext-.5||w.dev>L.radial+.5||w.dev<-L.ulnar-.5)wristOk=false}
  return{minClearance:min*1000,worst,maxWristAngleDeg:maxW,wristOk}}

/* ================= CAMINADORA: ciclo sin costura ================= */
/** bakeGaitCycle(a,clave,{slopes:[0,…,-5.71],harmonics,samples}) → {stride, apply(distancia,{slope,x,y,z,yaw})}
    Para atleta FIJO sobre una banda: resuelve un ciclo con poseOnGround, lo filtra como serie periódica
    (sin costura ni enganches de IK) y añade una elevación suave para que la suela no se hunda.
    Requiere loadClip(a,clave). slopes en grados (negativo = baja), en orden; apply interpola entre ellas.
    (x,y,z) = punto de la superficie de la banda bajo el atleta. Hornear una vez, antes del cuadro 0. */
export function bakeGaitCycle(a,key,{slopes=[0],harmonics=8,samples=360}={}){
  const names=Object.keys(a.bones),N=samples,stride=gaitInfo(a,key).stride,L=names.length*4,W=L+4,tables=[];
  const keep={p:a.g.position.clone(),q:a.g.quaternion.clone()};
  const write=row=>{names.forEach((n,b)=>a.bones[n].quaternion.set(row[b*4],row[b*4+1],row[b*4+2],row[b*4+3]).normalize());a.bones.hips.position.set(row[L],row[L+1],row[L+2])};
  for(const deg of slopes){const tn=Math.tan(deg*DEG),track={position:V(),rotation:{y:0},userData:{angle:deg,heightAt:z=>z*tn}},raw=[];
    for(let i=0;i<N;i++){const d=stride*(i/N+4);poseOnGround(a,key,d,{track});const row=new Float64Array(W);names.forEach((n,b)=>a.bones[n].quaternion.toArray(row,b*4));a.bones.hips.position.toArray(row,L);row[L+3]=a.g.position.y-d*tn;
      if(i)for(let b=0;b<names.length;b++){let dot=0;for(let c=0;c<4;c++)dot+=row[b*4+c]*raw[i-1][b*4+c];if(dot<0)for(let c=0;c<4;c++)row[b*4+c]*=-1}raw.push(row)}
    const sm=Array.from({length:N},()=>new Float64Array(W));
    for(let c=0;c<W;c++){let m=0;for(let i=0;i<N;i++)m+=raw[i][c]/N;for(let i=0;i<N;i++)sm[i][c]=m;
      for(let k=1;k<=harmonics;k++){let p=0,q=0;const x=Math.PI*k/(harmonics+1),sigma=Math.sqrt(Math.sin(x)/x);for(let i=0;i<N;i++){const w=2*Math.PI*k*i/N;p+=raw[i][c]*Math.cos(w)*2/N;q+=raw[i][c]*Math.sin(w)*2/N}
        for(let i=0;i<N;i++){const w=2*Math.PI*k*i/N;sm[i][c]+=(p*Math.cos(w)+q*Math.sin(w))*sigma}}}
    const need=new Float64Array(N);for(let i=0;i<N;i++){write(sm[i]);a.g.position.set(0,sm[i][L+3],0);a.g.rotation.set(0,0,0);a.g.updateMatrixWorld(true);need[i]=Math.max(0,-Math.min(...['left','right'].map(sd=>footClearance(a,sd,z=>z*tn))))}
    const half=Math.round(N/36),env=need.map((_,i)=>{let m=0;for(let d=-half;d<=half;d++)m=Math.max(m,need[(i+d+N)%N]);return m});
    for(let i=0;i<N;i++){let s=0,w=0;for(let d=-half;d<=half;d++){const g=Math.exp(-d*d/(.4*half*half));s+=g*env[(i+d+N)%N];w+=g}sm[i][L+3]+=s/w}
    tables.push(sm)}
  a.g.position.copy(keep.p);a.g.quaternion.copy(keep.q);bindPose(a);
  const row=new Float64Array(W);
  return{stride,slopes,apply(distance,{slope=slopes[0],x=0,y=0,z=0,yaw=0}={}){
    let s0=0,k=0;if(slopes.length>1){while(s0<slopes.length-2&&(slope-slopes[s0+1])*(slopes[s0+1]-slopes[s0])>0)s0++;k=clamp((slope-slopes[s0])/(slopes[s0+1]-slopes[s0]))}
    const u=(((distance/stride)%1)+1)%1*N,i=Math.floor(u)%N,j=(i+1)%N,f=u-Math.floor(u),A=tables[s0],B=tables[Math.min(s0+1,tables.length-1)];
    for(let c=0;c<W;c++)row[c]=mix(mix(A[i][c],A[j][c],f),mix(B[i][c],B[j][c],f),k);
    write(row);a.g.position.set(x,y+row[L+3],z);a.g.rotation.set(0,yaw,0);a.g.updateMatrixWorld(true)}}}

/* ================= BRILLO ANATÓMICO 3D ================= */
/* [hueso proximal, hueso distal, cara (+1 frente, -1 detrás), centro, semilargo, ancho lateral, radio] a 1.80 m */
export const MUSCLES={quads:['upleg','leg',1,.56,.21,.056,.135],hamstrings:['upleg','leg',-1,.50,.24,.060,.135],calves:['leg','foot',-1,.30,.18,.050,.100],biceps:['arm','forearm',1,.55,.22,.035,.075],triceps:['arm','forearm',-1,.50,.25,.040,.075]};
const SLOTS=8;
function initHighlight(a){const vs=()=>Array.from({length:SLOTS},()=>V()),u={hlA:{value:vs()},hlB:{value:vs()},hlN:{value:vs()},hlC:{value:vs()},hlP:{value:Array.from({length:SLOTS},()=>new THREE.Vector4())}};
  for(const mesh of a.meshes)for(const m of [].concat(mesh.material)){const prev=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
    m.onBeforeCompile=(sh,r)=>{prev.call(m,sh,r);Object.assign(sh.uniforms,u);
      sh.vertexShader='varying vec3 hlW;varying vec3 hlV;\n'+sh.vertexShader.replace('#include <project_vertex>','hlW=(modelMatrix*vec4(transformed,1.)).xyz;hlV=normalize((vec4(transformedNormal,0.)*viewMatrix).xyz);\n#include <project_vertex>');
      sh.fragmentShader=`varying vec3 hlW;varying vec3 hlV;uniform vec3 hlA[${SLOTS}];uniform vec3 hlB[${SLOTS}];uniform vec3 hlN[${SLOTS}];uniform vec3 hlC[${SLOTS}];uniform vec4 hlP[${SLOTS}];\n`+sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      for(int i=0;i<${SLOTS};i++){if(dot(hlC[i],vec3(1.))<=0.)continue;vec3 ab=hlB[i]-hlA[i];float L=length(ab);vec3 d=ab/L,q=hlW-hlA[i];float s=dot(q,d)/L;vec3 rr=q-d*s*L;float al=(s-hlP[i].x)/hlP[i].y,lat=length(rr-hlN[i]*dot(rr,hlN[i]));
        float k=exp(-al*al)*exp(-pow(lat/hlP[i].z,2.))*smoothstep(.05,.75,dot(normalize(hlV),hlN[i]))*step(length(rr),hlP[i].w)*smoothstep(-.03,.02,dot(rr,hlN[i]));
        totalEmissiveRadiance+=hlC[i]*k*mix(vec3(1.),diffuseColor.rgb*2.,.35);}`)};
    m.customProgramCacheKey=()=>key()+'|hl';m.needsUpdate=true}
  return a.highlight={u,keys:[]}}
/** setMuscleHighlight(atleta,'quads'|'hamstrings'|'calves'|'biceps'|'triceps',intensidad,{side:'both',color})
    Brillo sobre la propia malla (sin cajas 2D). Llamar cada cuadro DESPUÉS de posar y place(). intensidad 0 lo apaga;
    ~1.5 = fase de dolor. color por defecto: alerta. Hasta 8 músculos×lado a la vez. */
export function setMuscleHighlight(a,group,intensity,{side='both',color=null}={}){const G=MUSCLES[group];if(!G)throw Error('grupo muscular desconocido: '+group);
  const H=a.highlight||initHighlight(a),[prox,dist_,face,mid,half,lat,rad]=G,k=a.H/1.8,leg=prox==='upleg'||prox==='leg';
  const c=color?new THREE.Color(color):new THREE.Color().setRGB(1,.075,.02);
  for(const sd of side==='both'?['left','right']:[SD(side)]){const id=group+':'+sd;let i=H.keys.indexOf(id);
    if(i<0){i=H.keys.findIndex((_,j)=>H.u.hlC.value[j].lengthSq()===0);if(i<0){if(H.keys.length>=SLOTS){if(intensity>0)throw Error('máximo '+SLOTS+' brillos simultáneos');continue}i=H.keys.length}H.keys[i]=id}
    const [j0,j1,j2]=(leg?['upleg','leg','foot']:['arm','forearm','hand']).map(n=>boneWorld(a,sd+n)),A=boneWorld(a,sd+prox),B=boneWorld(a,sd+dist_),axis=B.clone().sub(A).normalize();
    /* frente = opuesto al doblez de la rodilla (o a favor del doblez del codo); extremidad recta: frente del atleta */
    const d0=j1.clone().sub(j0).normalize(),bend=j2.clone().sub(j1).normalize();bend.addScaledVector(d0,-bend.dot(d0));
    const n=V(0,0,1).applyQuaternion(wq(a.g));n.addScaledVector(d0,-n.dot(d0)).multiplyScalar(.35).addScaledVector(bend,leg?-1:1);n.addScaledVector(axis,-n.dot(axis)).normalize().multiplyScalar(face);
    H.u.hlA.value[i].copy(A);H.u.hlB.value[i].copy(B);H.u.hlN.value[i].copy(n);H.u.hlP.value[i].set(mid,half,lat*k,rad*k);
    H.u.hlC.value[i].set(c.r,c.g,c.b).multiplyScalar(Math.max(0,intensity)*1.25)}}
