/* engine/stage.js · escenario determinista, carriles de competencia, cámaras y curvas. Carriles a lo largo de Z, atletas mirando +Z. */
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

export const PALETTE={dark:'#0B0C0E',surface1:'#17191C',surface2:'#2E323A',cream:'#EAE6DF',lime:'#A6F018',teal:'#22B8AE',alert:'#FF4D2A',ghost:'#FF4D2A'};
export const GHOST_OPACITY=[.36,.22,.11]; // estela de carrera: más cercana → más lejana
export const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), DEG=Math.PI/180;
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), mix=(a,b,k)=>a+(b-a)*k;
export const smootherstep=x=>{x=clamp(x);return x*x*x*(x*(6*x-15)+10)};
/** 0→1 con continuidad C2 entre los segundos a y b */
export const ramp=(t,a,b)=>smootherstep((t-a)/(b-a));
export const hermite=(p0,m0,p1,m1,u)=>{const u2=u*u,u3=u2*u;return (2*u3-3*u2+1)*p0+(u3-2*u2+u)*m0+(-2*u3+3*u2)*p1+(u3-u2)*m1};
/** amortiguación analítica (no depende del cuadro anterior): elapsed y halfLife en s */
export const dampedSlerp=(from,to,elapsed,halfLife=.08,out=new THREE.Quaternion())=>out.copy(from).slerp(to,1-Math.pow(2,-Math.max(0,elapsed)/halfLife));
export const bezier3=(p0,p1,p2,p3,u)=>{const v=1-u;return V().addScaledVector(p0,v*v*v).addScaledVector(p1,3*v*v*u).addScaledVector(p2,3*v*u*u).addScaledVector(p3,u*u*u)};

/* ---------- cámaras: devuelven {pos, look, fov} en función de t ---------- */
const orbit=(c,az,R,y)=>V(c.x+Math.sin(az)*R,y,c.z+Math.cos(az)*R);
export const lowAngleDolly=(target,t,{az=.9,R=7.3,y=.75,speed=.35,fov=34}={})=>({pos:orbit(target,az,R,y+.012*Math.sin(t*2.1)),look:V(target.x,target.y+1.5,target.z+speed*0),fov});
export const tactical34=(target,t,{az=.8,R=8.6,y=3.4,drift=.035,fov=34}={})=>({pos:orbit(target,az+drift*t,R,y),look:V(target.x,target.y+1.1,target.z),fov});
export const pushInDetail=(target,t,{az=.7,from=4.2,to=2.8,dur=2,y=1.3,fov=34}={})=>({pos:orbit(target,az,mix(from,to,ramp(t,0,dur)),y),look:target.clone(),fov});
/** envuelve una cámara para que t=dur coincida exactamente con t=0 (bucle invisible) */
export const matchLoopCamera=(camFn,t,{dur,blend=1.2})=>{const a=camFn(t),k=ramp(t,dur-blend,dur);if(k<=0)return a;const b=camFn(t-dur);return{pos:a.pos.lerp(b.pos,k),look:a.look.lerp(b.look,k),fov:mix(a.fov,b.fov,k)}};

const gray=m=>{m.onBeforeCompile=q=>{q.fragmentShader=q.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.2126,.7152,.0722))),.85);\n#include <opaque_fragment>')};return m};
export const neutralMaterial=gray;

const FLOOR_GLSL=`
varying vec3 vW;uniform sampler2D uR;uniform vec2 uRes;uniform float uK,uL,uLW,uHalf,uTravel;
float h2(vec2 p){p=mod(p,240.);return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float ln(float d,float w){float a=fwidth(d);return clamp((w-abs(d))/max(a,1e-4)+.5,0.,1.)*min(1.,w*2./max(a,1e-4)+.15);}
float rp(float x,float p){return mod(x+p*.5,p)-p*.5;}`;

/** renderGhostTrails({renderer,scene,camera},atleta,poses,now,{opacity,color}): estelas sin rayos-X ni traslapes internos.
    Dibujar antes la escena. poses = funciones que colocan al atleta en poses pasadas, de la más cercana a la más
    lejana; now() lo devuelve a la actual, que se redibuja encima. Cada estela: pre-pase de profundidad + color con EqualDepth */
export function renderGhostTrails({renderer:R,scene,camera},athlete,poses,now,{opacity=GHOST_OPACITY,color=PALETTE.ghost}={}){
  const root=athlete.g||athlete,isIt=o=>{for(;o;o=o.parent)if(o===root)return true;return false},off=[],bg=scene.background,auto=R.autoClear,shadow=R.shadowMap.autoUpdate,over=scene.overrideMaterial;
  scene.traverse(o=>{if((o.isMesh||o.isSprite||o.isLine||o.isPoints)&&o.visible&&!isIt(o)){off.push(o);o.visible=false}});
  const depth=new THREE.MeshBasicMaterial({colorWrite:false}),fill=new THREE.MeshStandardMaterial({color:'#5a1c10',emissive:color,emissiveIntensity:.85,roughness:.85,transparent:true,depthWrite:false,depthFunc:THREE.EqualDepth,toneMapped:false,fog:false});
  scene.background=null;R.autoClear=false;R.shadowMap.autoUpdate=false;
  for(let i=poses.length-1;i>=0;i--){poses[i]();root.updateMatrixWorld(true);R.clearDepth();scene.overrideMaterial=depth;R.render(scene,camera);fill.opacity=opacity[i]??opacity.at(-1);scene.overrideMaterial=fill;R.render(scene,camera)}
  scene.overrideMaterial=over;now();root.updateMatrixWorld(true);R.clearDepth();R.render(scene,camera);
  scene.background=bg;R.autoClear=auto;R.shadowMap.autoUpdate=shadow;for(const o of off)o.visible=true;depth.dispose();fill.dispose()}

/** createStage({width,height,fps,laneWidth,lanes,canvas}) → escenario. lanes = número impar de carriles (carril 0 al centro). */
/** z0 fondo/piso/sombras · z1 back-HUD (titulares) · z2 atleta+props (canvas transparente) · z3 front-HUD (datos, etiquetas, subtítulos) */
export function createLayers(container,{width=1080,height=1920}={}){
  const add=(tag,z)=>{const e=document.createElement(tag);e.style.cssText=`position:absolute;left:0;top:0;width:${width}px;height:${height}px;z-index:${z};pointer-events:none`;if(tag==='canvas'){e.width=width;e.height=height}container.appendChild(e);return e};
  return{bg:add('canvas',0),back:add('div',1),hero:add('canvas',2),front:add('div',3)}}
export function createStage({width=1080,height=1920,fps=30,laneWidth=1.55,lanes=5,canvas=document.querySelector('canvas')}={}){
  const R=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true});R.setPixelRatio(1);R.setSize(width,height,false);
  R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.05;R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(34,width/height,.05,120);
  const hemi=new THREE.HemisphereLight('#dfe3ea','#17191C',.85),dl=(c,i)=>new THREE.DirectionalLight(c,i);
  const lights={hemi,key:dl('#fff4e8',2.3),rimA:dl(PALETTE.lime,3.8),rimB:dl(PALETTE.teal,4.2),top:dl(PALETTE.cream,1.4)};
  const k=lights.key;k.castShadow=true;k.shadow.mapSize.set(2048,2048);Object.assign(k.shadow.camera,{left:-6,right:6,top:5,bottom:-5,near:.5,far:30});k.shadow.radius=4;k.shadow.bias=-.0004;k.shadow.normalBias=.01;
  scene.add(hemi);for(const n of ['key','rimA','rimB','top'])scene.add(lights[n],lights[n].target);
  const trackW=Math.max(7.4,lanes*laneWidth),halfLines=Math.max(1,Math.floor(lanes/2))+.5;
  const rt=new THREE.WebGLRenderTarget(width/2,height/2,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
  const fu={uR:{value:rt.texture},uRes:{value:new THREE.Vector2(width,height)},uK:{value:.75},uL:{value:.5},uLW:{value:laneWidth},uHalf:{value:halfLines*laneWidth+.05},uTravel:{value:0}};
  const fm=new THREE.MeshStandardMaterial({color:'#15171b',roughness:.42,metalness:.15,envMapIntensity:.25});
  fm.onBeforeCompile=s=>{Object.assign(s.uniforms,fu);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>','#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>'+FLOOR_GLSL)
    .replace('#include <color_fragment>',`#include <color_fragment>
float zz=vW.z+uTravel,n1=ns(vec2(vW.x*7.,zz*2.)),n2=ns(vec2(vW.x,zz)*40.);
diffuseColor.rgb*=.82+.26*n1+.10*(n2-.5);
float inTrack=step(abs(vW.x),uHalf),L=ln(rp(vW.x+uLW*.5,uLW),.022)*inTrack;
L=max(L,ln(rp(zz,6.),.02)*inTrack*.8);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.77,.72),L*uL);`)
    .replace('#include <opaque_fragment>',`
{float g=dot(outgoingLight,vec3(.2126,.7152,.0722));outgoingLight=mix(outgoingLight,vec3(g)*vec3(.98,1.,1.04),uK>0.?.88:0.);if(uK>0.)outgoingLight/=1.+11.*g;}
if(uK>0.){vec2 u=gl_FragCoord.xy/uRes;u.y=1.-u.y;vec3 vv=normalize(vViewPosition);float fr=.10+.90*pow(1.-clamp(dot(vv,normal),0.,1.),3.);
 vec2 j=(vec2(n2,n1)-.5)*.006;float lo=2.1+1.3*n1;vec3 r=textureLod(uR,u+j,lo).rgb*2.+textureLod(uR,u+vec2(.006,.004)+j,lo).rgb+textureLod(uR,u+vec2(-.006,.004)+j,lo).rgb+textureLod(uR,u+vec2(0.,-.008)+j,lo).rgb;
 outgoingLight+=min(r/5.,vec3(2.))*fr*uK*(1.-.5*L*uL);}
#include <opaque_fragment>`)};
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),fm);floor.receiveShadow=true;scene.add(floor);
  /* arena oscura: módulos cada 6 m a lo largo de la pista */
  const arena=new THREE.Group();scene.add(arena);{const N=17,m4=new THREE.Matrix4(),x0=trackW/2+1.2;
    const inst=(geo,mat,ps)=>{const I=new THREE.InstancedMesh(geo,mat,N*ps.length);let n=0;for(let i=0;i<N;i++)for(const p of ps)I.setMatrixAt(n++,m4.makeTranslation(p[0],p[1],(i-8)*6+(p[2]||0)));I.frustumCulled=false;arena.add(I)};
    const led=new THREE.MeshBasicMaterial({color:new THREE.Color(PALETTE.cream).multiplyScalar(2.2)}),dk=gray(new THREE.MeshStandardMaterial({color:PALETTE.surface2,roughness:.5,metalness:.5})),pn=gray(new THREE.MeshStandardMaterial({color:PALETTE.surface1,roughness:.6,metalness:.2}));
    inst(new THREE.BoxGeometry(2*x0-.6,.05,.10),led,[[0,5.6]]);inst(new THREE.BoxGeometry(2*x0,.16,.34),dk,[[0,5.75]]);
    inst(new THREE.BoxGeometry(.05,3.4,.05),led,[[x0+1,2.4,3],[-x0-1,2.4,3]]);inst(new THREE.BoxGeometry(.28,6,.28),dk,[[x0+1.25,3,3],[-x0-1.25,3,3]]);
    inst(new THREE.BoxGeometry(.06,.92,5.86),pn,[[x0,.5],[-x0,.5]]);}
  let env=null,theme='dark';const mirror=new THREE.PerspectiveCamera(),look=V(),hidden=[];
  const stage={renderer:R,scene,camera,lights,floor,arena,width,height,fps,laneWidth,trackWidth:trackW,get theme(){return theme},
    setTheme(t){theme=t;const d=t==='dark';
      scene.background=new THREE.Color(d?PALETTE.dark:PALETTE.cream);scene.fog=d?new THREE.Fog(PALETTE.dark,9,32):null;
      if(!d){env??=new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture;scene.environment=env;scene.environmentIntensity=.85}else scene.environment=null;
      hemi.color.set(d?'#dfe3ea':'#ffffff');hemi.groundColor.set(d?'#17191C':'#d8d2c7');hemi.intensity=d?.85:.65;
      k.color.set(d?'#fff4e8':'#fffaf2');k.intensity=d?2.3:1.45;lights.rimA.intensity=d?3.8:0;lights.rimB.intensity=d?4.2:0;lights.top.intensity=d?1.4:.35;
      floor.scale.set(d?160:trackW,1,d?160:60);fm.color.set(d?'#15171b':'#17191C');fm.roughness=d?.42:.7;fu.uK.value=d?.75:0;fu.uL.value=d?.5:.75;arena.visible=d},
    /** luces relativas a un punto: offsets opcionales {key:[x,y,z], rimA, rimB, top} */
    lightAt(p,o={}){const def={key:[4.2,4.8,3.4],rimA:[-3.6,2.8,-3.2],rimB:[3.4,2.8,-3.6],top:[-1,6,0]};for(const n in def){const l=lights[n],[x,y,z]=o[n]||def[n];l.target.position.copy(p);l.position.set(p.x+x,p.y+y,p.z+z);l.target.updateMatrixWorld()}},
    /** avance de la pista acoplado a distancia real recorrida (m) */
    setTravel(d){fu.uTravel.value=d;arena.position.z=-(((d%6)+6)%6)},
    setCamera({pos,look:l,fov=34},roll=0){camera.fov=fov;camera.updateProjectionMatrix();camera.position.copy(pos);camera.up.set(0,1,0);camera.lookAt(l);camera.rotateZ(roll);camera.updateMatrixWorld(true);look.copy(l);camera.userData.roll=roll},
    getLaneCenterX:i=>i*laneWidth,
    getLaneBoundsX:i=>({left:(i-.5)*laneWidth,right:(i+.5)*laneWidth,center:i*laneWidth,width:laneWidth}),
    /** centra obj en el carril i. Atletas (con .g y .bones) por la cadera; lo demás por su caja. Devuelve la holgura en m a cada línea. */
    snapToLane(obj,i){const g=obj.g||obj,line=.022;g.updateMatrixWorld(true);
      let box,cx;if(obj.bones){box=new THREE.Box3();for(const n of ['lefttoebase','righttoebase','leftfoot','rightfoot'])box.expandByPoint(obj.bones[n].getWorldPosition(V()));box.expandByScalar(.055);cx=obj.bones.hips.getWorldPosition(V()).x}
      else{box=new THREE.Box3().setFromObject(g,true);cx=(box.min.x+box.max.x)/2}
      const dx=i*laneWidth-cx;g.position.x+=dx;g.updateMatrixWorld(true);const b=this.getLaneBoundsX(i),clearance={left:box.min.x+dx-b.left-line,right:b.right-line-(box.max.x+dx)};
      return{...clearance,ok:Math.min(clearance.left,clearance.right)>=.25}},
    project(p){const q=p.clone().project(camera);return[(q.x*.5+.5)*width,(-q.y*.5+.5)*height]},
    /** espera shaders y sube a GPU las texturas 4K ya decodificadas; llamar antes del cuadro 0 */
    async ready(athletes=[]){/* las fuentes se piden antes del cuadro 0: si no, el HUD mide con la de reserva */await Promise.all(['600 34px "Geist Mono"','500 124px "Geist Mono"','900 140px Archivo'].map(f=>document.fonts?.load(f)));await document.fonts?.ready;for(const a of athletes)for(const m of a.meshes){const t=m.material.map;await t.image.decode?.().catch(()=>{});R.initTexture(t)}await R.compileAsync(scene,camera)},
    /** REGLA UNIVERSAL DE CAPAS: el atleta y los props que sujeta pasan POR ENCIMA de los titulares.
        layers = createLayers(contenedor); heroes = [atleta, barra, balón…]. Usar createStage({canvas:document.createElement('canvas')}) */
    renderLayers(layers,heroes=[]){const roots=heroes.map(h=>h.g||h.group||h),isHero=o=>{for(;o;o=o.parent)if(roots.includes(o))return true;return false},put=c=>{const x=c.getContext('2d');x.clearRect(0,0,width,height);x.drawImage(R.domElement,0,0,width,height)};
      this.render();put(layers.bg);
      const off=[],bg=scene.background,alpha=R.getClearAlpha();scene.traverse(o=>{if(o.isMesh&&o.visible&&!isHero(o)){off.push(o);o.visible=false}});
      scene.background=null;R.setClearAlpha(0);R.render(scene,camera);put(layers.hero);scene.background=bg;R.setClearAlpha(alpha);for(const o of off)o.visible=true},
    /** estelas naranjas (ver renderGhostTrails). Llamar DESPUÉS de render() */
    renderGhostTrails(athlete,poses,now,opts){renderGhostTrails(this,athlete,poses,now,opts)},
    renderGhosts(athlete,poses,now,opts){renderGhostTrails(this,athlete,poses,now,opts)},
    render(){if(theme==='dark'){scene.traverse(o=>{if(o.visible&&(o===floor||o.userData.noReflection)){hidden.push(o);o.visible=false}});
        mirror.copy(camera,false);mirror.position.set(camera.position.x,-camera.position.y,camera.position.z);mirror.up.set(0,1,0);mirror.lookAt(look.x,-look.y,look.z);mirror.rotateZ(-(camera.userData.roll||0));mirror.updateMatrixWorld(true);
        R.setRenderTarget(rt);R.clear();R.render(scene,mirror);R.setRenderTarget(null);for(const o of hidden)o.visible=true;hidden.length=0;R.shadowMap.autoUpdate=false}
      R.render(scene,camera);R.shadowMap.autoUpdate=true}};
  stage.setTheme('dark');stage.lightAt(V(0,1,0));stage.setCamera({pos:V(5,2,6),look:V(0,1.2,0)});
  return stage}
