/* engine/props.js · props oficiales .glb, tubo sin pellizcos y equipo PBR. +Z = hacia donde mira el atleta */
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {V,PALETTE,neutralMaterial,DEG} from './stage.js';
import {assetUrl,loadGLB,SKI_PULLEYS} from './character.js';
export const material=(c,roughness=.5,metalness=.25,x={})=>{const m=new THREE.MeshStandardMaterial({color:c,roughness,metalness,...x});return c===PALETTE.lime||c===PALETTE.teal?m:neutralMaterial(m)};
const shadows=o=>{o.traverse(q=>{if(q.isMesh){q.castShadow=q.receiveShadow=true;q.frustumCulled=false}});return o};
const toLane=(g,stage,laneIndex)=>{if(stage&&laneIndex!==undefined)stage.snapToLane(g,laneIndex);return g};

/* ---------- tubo con marcos de rotación mínima (Bishop, doble reflexión) ---------- */
function transport(r,t0,p0,t1,p1){const v1=p1.clone().sub(p0),c1=v1.lengthSq()||1e-12,rL=r.clone().addScaledVector(v1,-2/c1*v1.dot(r)),tL=t0.clone().addScaledVector(v1,-2/c1*v1.dot(t0)),v2=t1.clone().sub(tL),c2=v2.lengthSq()||1e-12;rL.addScaledVector(v2,-2/c2*v2.dot(rL));return rL.addScaledVector(t1,-rL.dot(t1)).normalize()}
/** buildParallelTransportTubeGeometry(points, radius, tubularSegments, radialSegments, geometry?) — pasar geometry para actualizar en sitio */
export function buildParallelTransportTubeGeometry(points,radius=.017,tubularSegments=300,radialSegments=10,geometry){const n=tubularSegments,m=radialSegments,N=(n+1)*(m+1);
  let g=geometry;if(!g){g=new THREE.BufferGeometry();for(const [k,s] of [['position',3],['normal',3],['uv',2]])g.setAttribute(k,new THREE.BufferAttribute(new Float32Array(N*s),s));const ix=[];for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=i*(m+1)+j,b=a+m+1;ix.push(a,b,a+1,b,b+1,a+1)}g.setIndex(ix)}
  const P=g.attributes.position,Q=g.attributes.normal,U=g.attributes.uv,ds=[0];for(let i=1;i<points.length;i++)ds.push(ds[i-1]+points[i].distanceTo(points[i-1]));const L=ds.at(-1);let k=0;
  const p=[];for(let i=0;i<=n;i++){const s=L*i/n;while(k<points.length-2&&ds[k+1]<s)k++;p.push(points[k].clone().lerp(points[k+1],Math.min(1,Math.max(0,(s-ds[k])/((ds[k+1]-ds[k])||1)))))}
  let N_=null,T_=null;
  for(let i=0;i<=n;i++){const t=p[Math.min(n,i+1)].clone().sub(p[Math.max(0,i-1)]).normalize(),x=N_?transport(N_,T_,p[i-1],t,p[i]):V().crossVectors(Math.abs(t.y)>.95?V(1,0,0):V(0,1,0),t).normalize(),y=V().crossVectors(t,x);N_=x;T_=t;
    for(let j=0;j<=m;j++){const a=j/m*Math.PI*2,q=i*(m+1)+j,c=Math.cos(a),s=Math.sin(a),nx=x.x*c+y.x*s,ny=x.y*c+y.y*s,nz=x.z*c+y.z*s;P.setXYZ(q,p[i].x+nx*radius,p[i].y+ny*radius,p[i].z+nz*radius);Q.setXYZ(q,nx,ny,nz);U.setXY(q,j/m,L*i/n/(radius*8))}}
  P.needsUpdate=Q.needsUpdate=U.needsUpdate=true;g.computeBoundingSphere();return g}
export function braidMaterial(){const k=document.createElement('canvas');k.width=k.height=128;const g=k.getContext('2d');g.fillStyle='#8f8a80';g.fillRect(0,0,128,128);
  for(let d=-1;d<=1;d+=2)for(let i=-4;i<8;i++){g.save();g.translate(64,64);g.scale(d,1);g.translate(-64,-64);g.strokeStyle=d>0?PALETTE.cream:'#3b3d42';g.lineWidth=d>0?11:7;g.beginPath();g.moveTo(-10,i*32-10);g.lineTo(138,i*32+138);g.stroke();g.restore()}
  const t=new THREE.CanvasTexture(k);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return new THREE.MeshStandardMaterial({map:t,roughness:.85,metalness:0})}
/** cuerda/cable: {mesh, set(points)} */
export function createRope({radius=.017,segments=300,radial=10,mat=braidMaterial()}={}){let geo=buildParallelTransportTubeGeometry([V(),V(0,0,.1)],radius,segments,radial);const mesh=new THREE.Mesh(geo,mat);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;return{mesh,radius,set(points){buildParallelTransportTubeGeometry(points,radius,segments,radial,geo)}}}

/* hornea las mallas del GLB (invierte caras en espejo) y agrupa por material */
function bake(scene,N,skip,extract){const by={},picked=[];scene.updateMatrixWorld(true);
  scene.traverse(o=>{if(!o.isMesh||skip?.test(o.name))return;const mw=N.clone().multiply(o.matrixWorld);let q=o.geometry;if(!q.index){q=q.clone();q.setIndex([...Array(q.attributes.position.count).keys()])}const g=new THREE.BufferGeometry();
    for(const k of ['position','normal'])if(q.attributes[k]){const at=q.attributes[k];g.setAttribute(k,new THREE.BufferAttribute(Float32Array.from({length:at.count*3},(_,i)=>at.getComponent(i/3|0,i%3)),3))}
    const ix=Array.from(q.index.array);if(mw.determinant()<0)for(let i=0;i<ix.length;i+=3)[ix[i],ix[i+1]]=[ix[i+1],ix[i]];g.setIndex(ix);g.applyMatrix4(mw);if(!g.attributes.normal)g.computeVertexNormals();
    const name=extract?.(o);if(name){picked.push({name,src:o.name,g});return}(by[o.material.name]??=[]).push(g)});
  return{by,picked}}
const normalizer=(scene,k,yaw,offsetZ,box)=>{const c=box.getCenter(V());return new THREE.Matrix4().makeRotationY(yaw).premultiply(new THREE.Matrix4().makeTranslation(0,0,offsetZ)).multiply(new THREE.Matrix4().makeScale(k,k,k)).multiply(new THREE.Matrix4().makeTranslation(-c.x,-box.min.y,-c.z))};

/** SkiErg a 2.38 m, base en y=0, frente al atleta en el origen. handleGripCenterLocal = centro del cilindro entre ojal y tope. */
export async function loadSkiErg(baseUrl='.',{offsetZ=.10}={}){const S=(await loadGLB(assetUrl(baseUrl,'props/skierg.glb'))).scene;S.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(S),k=2.38/b.getSize(V()).y;
  const {by,picked}=bake(S,normalizer(S,k,Math.PI,offsetZ,b),/113/,o=>/118|119/.test(o.name)?'handle':null);
  const M={Allum:material('#2E323A',.42,.45,{emissive:'#2E323A',emissiveIntensity:.10}),Allum1:material('#3a3f48',.4,.45,{emissive:'#2E323A',emissiveIntensity:.12}),metal:material('#17191C',.35,.6),Display:material('#0B0C0E',.2,.1),Fanera:material('#17191C',.75,.05),grin:material(PALETTE.lime,.5,.05)};
  const group=new THREE.Group();for(const n in by)group.add(new THREE.Mesh(mergeGeometries(by[n]),M[n]||M.metal));
  const handles=picked.map(({g})=>{const p=g.attributes.position,ys=Array.from({length:p.count},(_,i)=>p.getY(i)),lo=Math.min(...ys),hi=Math.max(...ys),top=V(),bot=V();let nt=0,nb=0;
      for(let i=0;i<p.count;i++){const v=V().fromBufferAttribute(p,i);if(v.y>hi-.02){top.add(v);nt++}else if(v.y<lo+.018){bot.add(v);nb++}}top.divideScalar(nt);bot.divideScalar(nb);
      const ax=top.clone().sub(bot).normalize(),c=top.clone().addScaledVector(ax,-.062);g.translate(-c.x,-c.y,-c.z);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(ax,V(0,1,0)));g.scale(.95,1,.95);g.computeVertexNormals();
      const mesh=new THREE.Mesh(g,M.grin);mesh.userData={park:c,parkAxis:ax};return mesh})
    .sort((a,b)=>b.userData.park.x-a.userData.park.x);
  const cables=handles.map(()=>createRope({radius:.004,segments:4,radial:6,mat:material('#EAE6DF',.6,.1)}));handles.forEach(h=>group.add(h));cables.forEach(c=>group.add(c.mesh));shadows(group);
  const setHandle=(i,center,axis)=>{const h=handles[i];h.position.copy(center);h.quaternion.setFromUnitVectors(V(0,1,0),axis);cables[i].set([SKI_PULLEYS[i],center.clone().addScaledVector(axis,.057)])};
  handles.forEach((h,i)=>setHandle(i,h.userData.park,h.userData.parkAxis));
  return{group,handles,pulleys:SKI_PULLEYS,handleGripCenterLocal:V(0,0,0),setHandle,box:new THREE.Box3().setFromObject(group).expandByScalar(.05)}}
/** RowErg a 2.42 m de largo, base en y=0, volante y monitor hacia +Z. setStroke(posiciónManeral, desplazamientoAsiento). */
export async function loadRowErg(baseUrl='.'){const S=(await loadGLB(assetUrl(baseUrl,'props/Rowing-machine.glb'))).scene;S.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(S),k=2.42/b.getSize(V()).z;
  const {by,picked}=bake(S,normalizer(S,k,Math.PI,0,b),/^Strap$/,o=>/^(Handle|Handle_clip\d+|Rope_clip\d+)$/.test(o.name)?'handle':/^(Chair_pillow|Pillow_connector|Bumper00[5-9]|Bumper010|Medium_sort_bolt01[345]|Washer00[2-7])$/.test(o.name)?'seat':null);
  const frame=material('#2E323A',.42,.45),dark=material('#17191C',.55,.35),group=new THREE.Group(),nodes={},mats={handle:material(PALETTE.lime,.6,.1),seat:material('#0B0C0E',.6,.1)};
  for(const n in by)group.add(new THREE.Mesh(mergeGeometries(by[n]),/part2/.test(n)?dark:frame));
  for(const n of ['handle','seat']){const gs=picked.filter(q=>q.name===n).map(q=>q.g);if(!gs.length)throw Error('RowErg: falta el nodo '+n);const g=mergeGeometries(gs);g.computeBoundingBox();const c=g.boundingBox.getCenter(V());g.translate(-c.x,-c.y,-c.z);
    const m=new THREE.Mesh(g,mats[n]);m.position.copy(c);m.userData.rest=c.clone();nodes[n]=m;group.add(m)}
  /* eje de la barra respecto al centro del mesh (el grupo incluye clips) */
  {const h=picked.find(q=>q.src==='Handle');h.g.computeBoundingBox();nodes.handle.userData.grip=h.g.boundingBox.getCenter(V()).sub(nodes.handle.userData.rest)}
  group.updateMatrixWorld(true);const wheel=new THREE.Box3().setFromObject(group),outlet=V(0,nodes.handle.userData.rest.y,Math.min(wheel.max.z-.35,nodes.handle.userData.rest.z+.28));
  const cable=createRope({radius:.006,segments:4,radial:6,mat:material('#EAE6DF',.6,.1)});group.add(cable.mesh);
  const setStroke=(handlePos=nodes.handle.userData.rest,seatOffset=0)=>{nodes.handle.position.copy(handlePos);nodes.seat.position.copy(nodes.seat.userData.rest);nodes.seat.position.z+=seatOffset;cable.set([outlet,handlePos.clone()])};
  setStroke();shadows(group);return{group,handle:nodes.handle,seat:nodes.seat,cableOutlet:outlet,setStroke,box:new THREE.Box3().setFromObject(group).expandByScalar(.05)}}

/* ---------- equipo PBR ---------- */
const beveled=(w,h,d,r=.012)=>{const s=new THREE.Shape(),x=w/2-r,y=h/2-r;s.moveTo(-x,-h/2);s.lineTo(x,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-y);s.lineTo(w/2,y);s.quadraticCurveTo(w/2,h/2,x,h/2);s.lineTo(-x,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,y);s.lineTo(-w/2,-y);s.quadraticCurveTo(-w/2,-h/2,-x,-h/2);
  const g=new THREE.ExtrudeGeometry(s,{depth:Math.max(.001,d-2*r),bevelEnabled:true,bevelSize:r*.6,bevelThickness:r,bevelSegments:2,curveSegments:4});g.translate(0,0,-d/2+r);return g};
const adder=G=>(g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);G.add(o);return o};
const plate=(R,h)=>new THREE.LatheGeometry([[.026,0],[.07,0],[.075,.006],[.10,.008],[.105,0],[R-.05,0],[R-.035,.01],[R-.012,.01],[R,.018],[R,h-.018],[R-.012,h-.01],[R-.035,h-.01],[R-.05,h],[.105,h],[.10,h-.008],[.075,h-.006],[.07,h],[.026,h]].map(p=>new THREE.Vector2(...p)),56);
/** trineo pesado; el gancho (userData.hook, local) queda en −Z, hacia el atleta que tira */
export function createHeavySled({plates=5,stage,laneIndex}={}){const G=new THREE.Group(),I=new THREE.Group(),A=adder(I),st=material('#2E323A',.38,.6,{emissive:'#2E323A',emissiveIntensity:.08}),dk=material('#17191C',.55,.35),rb=material('#1d1f23',.7,.1);
  for(const s of [-1,1]){A(beveled(1.02,.09,.075),st,0,.055,s*.29);for(const x of [-.43,.43]){A(new THREE.CylinderGeometry(.024,.024,.98,20),st,x,.59,s*.29);A(new THREE.CylinderGeometry(.027,.027,.02,20),dk,x,1.085,s*.29)}}
  A(beveled(.62,.035,.60),dk,0,.115,0);A(new THREE.CylinderGeometry(.025,.025,.55,20),st,0,.40,0);for(let i=0;i<plates;i++)A(plate(.225,.052),rb,0,.135+i*.054,0);
  A(new THREE.TorusGeometry(.158,.0035,8,60),material(PALETTE.lime,.5,0),0,.135+plates*.054+.001,0,Math.PI/2);A(new THREE.TorusGeometry(.035,.009,10,24),st,.43,.17,0,Math.PI/2);
  I.rotation.y=Math.PI/2;G.add(I);G.userData.hook=V(0,.17,-.465);return toLane(shadows(G),stage,laneIndex)}
export function createMedicineBall({radius=.172}={}){const G=new THREE.Group(),A=adder(G);A(new THREE.SphereGeometry(radius,48,32),material('#24272c',.72,.05));const seam=material('#0B0C0E',.8,0),ring=new THREE.TorusGeometry(radius*1.001,.0035,8,72);
  for(const [x,y] of [[0,0],[Math.PI/2,0],[0,Math.PI/2]])A(ring,seam,0,0,0,x,y,0);A(new THREE.CylinderGeometry(radius*1.004,radius*1.004,.03,64,1,true),material(PALETTE.lime,.5,0),0,0,0,0,0,.35);G.userData.radius=radius;return shadows(G)}
/** torre con diana(s) a targetHeight; cara hacia −Z (el atleta la ve hacia +Z) */
export function createWallBallRig({targetHeight=3.0,stage,laneIndex}={}){const G=new THREE.Group(),A=adder(G),st=material('#2E323A',.42,.4,{emissive:'#2E323A',emissiveIntensity:.35}),dk=material('#2E323A',.7,.05,{emissive:'#2E323A',emissiveIntensity:.25}),H=targetHeight+.5;
  for(const x of [-.62,.62]){A(beveled(.09,H,.09),st,x,H/2,.12);A(beveled(.12,.05,.7),st,x,.025,.35)}for(const y of [.35,2.2,H-.05])A(beveled(1.33,.07,.07),st,0,y,.12);
  A(beveled(.72,.72,.04),dk,0,targetHeight,.045);[[.30,PALETTE.cream,.012],[.25,PALETTE.dark,.010],[.11,PALETTE.cream,.008]].forEach(([r,c,z])=>A(new THREE.CircleGeometry(r,64),material(c,.6,0,{emissive:c,emissiveIntensity:c===PALETTE.cream?.55:0}),0,targetHeight,z,0,Math.PI,0));
  G.userData.target=V(0,targetHeight,0);return toLane(shadows(G),stage,laneIndex)}
/** barra olímpica (2.2 m) con discos biselados; eje en X, centro en el origen del grupo */
export function createBarbell({plates=2,stage,laneIndex}={}){const G=new THREE.Group(),A=adder(G),bar=material('#9a9ea6',.3,.85),rb=material('#1d1f23',.7,.1);
  A(new THREE.CylinderGeometry(.0145,.0145,1.31,24),bar,0,0,0,0,0,Math.PI/2);for(const s of [-1,1]){A(new THREE.CylinderGeometry(.025,.025,.445,24),bar,s*.8775,0,0,0,0,Math.PI/2);A(new THREE.CylinderGeometry(.04,.04,.03,32),bar,s*.67,0,0,0,0,Math.PI/2);
    for(let i=0;i<plates;i++)A(plate(.225,.05),rb,s*(.69+i*.056),0,0,0,0,-s*Math.PI/2)}G.userData.gripRadius=.0145;return toLane(shadows(G),stage,laneIndex)}
/** escalera maciza que baja hacia +Z. userData={tread,riser,steps,top} */
export function createStairs({tread=.33,riser=.165,steps=8,width=1.3,stage,laneIndex}={}){
  const G=new THREE.Group(),A=adder(G),st=material('#2E323A',.55,.35),nose=material(PALETTE.lime,.5,0);for(let i=0;i<steps;i++){const h=(steps-i)*riser;A(beveled(width,h,tread,.008),st,0,h/2,i*tread);A(new THREE.BoxGeometry(width,.006,.02),nose,0,h+.003,i*tread+tread/2-.012)}
  G.userData={tread,riser,steps,top:V(0,steps*riser,0)};return toLane(shadows(G),stage,laneIndex)}
/** escalera medida del clip retargeteado: huella ΔZ/2, peralte |ΔY|/2. Avisa si el clip no es un ciclo */
export function createStairsFromClip(clip,o={}){const tread=Math.abs(clip.drift.z)/2,riser=Math.abs(clip.drift.y)/2;if(!(tread>.05&&riser>.05))throw Error('el clip no tiene desplazamiento de escalera');
  if(clip.loopGapDeg>25)console.warn(`createStairsFromClip: el clip no cierra en ciclo (${clip.loopGapDeg.toFixed(0)}° en piernas); los pies no coincidirán. Usa createStairs + poseStairsDown.`);
  return createStairs({tread,riser,...o})}
/** rampa de `length` m a lo largo de +Z; angleDeg < 0 baja (arranca elevada). userData={angle,length,heightAt(z)} */
export function createRampTrack(angleDeg,{length=6,width=1.3,stage,laneIndex}={}){const G=new THREE.Group(),A=adder(G),a=angleDeg*DEG,rise=Math.tan(a)*length,base=rise<0?-rise:0,slant=length/Math.cos(a);
  const at=z=>base+Math.min(length,Math.max(0,z))*Math.tan(a);
  A(beveled(width,.08,slant,.01),material('#17191C',.7,.15),0,at(length/2)-.04/Math.cos(a),length/2+.04*Math.sin(a),-a,0,0);for(const s of [-1,1])A(new THREE.BoxGeometry(.03,.008,slant),material(PALETTE.teal,.5,0),s*(width/2-.05),at(length/2)+.002,length/2,-a,0,0);
  G.userData={angle:angleDeg,length,heightAt:at};return toLane(shadows(G),stage,laneIndex)}
