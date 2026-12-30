# engine/ v1 · contrato de API
ES modules sobre `three@0.170` (+ `esbuild`). Python: `numpy`, `scipy`, `Pillow`, `ffmpeg`. Todo se calcula desde `t`: `seek(t)` no depende del cuadro anterior.
Unidades: m, s, grados (salvo `*Rad`). Ejes: Y arriba, carriles a lo largo de Z, atleta mirando +Z, +X = su izquierda. `side` = `'left'|'right'` o `1|-1`.
Orden: **pose → ajustes anatómicos → `place()` → props → cámara → HUD → `stage.render()`**.
Las poses completas (`pose*`, `shiftWeight`, `applyThrowFollowThrough`) respetan `place()` en cualquier carril. Las primitivas IK (`poseBody`, `plantFoot`, `solveLeg`, `solveArm`) piden `a.g` en identidad: úsalas dentro de `inAthleteFrame(a,M=>…)`.

## tokens.css
Variables `--bg-dark --surface-1 --surface-2 --bg-cream --lime --teal --alert`; clases `.theme-dark .theme-cream .fill-lime .fill-teal .fill-alert .hud-safe-guide`. Fuentes en `engine/fonts/`.

## stage.js
- `createStage({width=1080,height=1920,fps=30,laneWidth=1.55,lanes=5,canvas})` → `stage`
- `stage.setTheme('dark'|'cream')`, `lightAt(punto,{key,rimA,rimB,top})`, `setTravel(m)` (avance de pista), `setCamera({pos,look,fov},roll)`, `render()`
- `await stage.ready([atletas])` antes del cuadro 0 (fuentes y texturas 4K en GPU). `project(v3)` → `[x,y]` px
- `getLaneCenterX(i)`, `getLaneBoundsX(i)` → `{left,right,center,width}`, `snapToLane(obj,i)` → `{left,right,ok}` holgura en m (`ok` ≥0.25)
- Curvas: `clamp mix smootherstep ramp(t,a,b) hermite(p0,m0,p1,m1,u) dampedSlerp(q0,q1,elapsed,halfLife) bezier3`
- Cámaras `(target,t,opts)` → `{pos,look,fov}`: `lowAngleDolly{az,R,y}`, `tactical34{az,R,y,drift}`, `pushInDetail{az,from,to,dur,y}`; `matchLoopCamera(camFn,t,{dur,blend})`
- `V(x,y,z)`, `DEG`, `PALETTE`, `neutralMaterial(mat)`

## character.js
- `await loadAthlete('male'|'female',baseUrl='.',{renderer})` → `a{g,bones,H,clips}` (1.80 / 1.70 m, textura 4K obligatoria). `'.'` = junto al HTML (offline); remoto: pasar `CDN`. `assetUrl(base,ruta)`
- `await loadClip(a,clave,{loop=true,seam=8})`; claves en `ANIMS` (26). `a.clips[k].strideLength`, `.drift`, `.duration`, `.loopGapDeg` (>25° = no cierra en ciclo)
- `sampleClip(a,clave,fase)`; `createStridePhase({distanceAt,strideLength,duration,phase0})` → `fase(t)` monotónica
- `home(a) place(a,x,z,yawRad,y) bindPose(a) boneWorld(a,hueso) twist(a,hueso,eje,grados) snapshot(a) blendTo(a,snap,k)`
- IK: `poseBody(a,{hip,pel,sp,yaw,roll,neck,head,clav,protract})`, `plantFoot(a,side,x,z,{y,yaw,heel,knee})`, `solveLeg`, `solveArm(a,side,muñeca,pole,dirDedos,normalPalma)`, `shiftWeight(a,{dx,dy,dz,yaw,feet})`
### Muñeca y manos (llamar después del IK)
- Límites `WRIST_LIMITS`: flexión 35, extensión 28, radial 12, cubital 18; torsión 65 % ForeArm / 35 % Hand
- `clampAnatomicalWrist(a,side,quatLocal,twistRad,weight=1)`; `limitWrist(a,side)`; `orientPalm(a,side,normal,{flex,dev,weight})`; `wristLocal`, `wristAngles` → `{flex,dev,twist}`
- `setFingers(a,side,curl,open)`; `setHandGrip(a,side,modo,gripWeight,{orient})` modos `neutral rope pronated ball throwFollowThrough flat relaxed`
- `getGripSocketWorld(a,side,{propRadius=.017,barrelAxialOffset})` → `{position,axis,palmNormal,fingerDir}`; `wristForGrip(a,centro,fd,pn,radio)`
- `smoothTangentialCatch(fase01,inicio,contacto,velTangente,{startVel,duration=.45,closeTime=.18})` → `{position,fingerCurl,gripWeight,contact}`
- `applyThrowFollowThrough(a,segDesdeSuelta,{target,lowerArms,lag})`
### Mirada, torso, ciclos
- `dampedLookAt(a,punto,peso,{up,down,yaw})`, `applyTorsoHeadCompensation(a,ratio .25–.35)`, `applyPartnerAttention(a,atletaOPunto,{weight,spineShare})`
- `applyTargetThenProjectileGaze(a,diana,proyectil,mezcla01)`, `applyWholeBodyLookTurn(a,punto,peso)`, `poseExhaustedRecovery(a,t,intensidad)`
- Sockets devueltos en **mundo**; `.local` = marco del atleta
- `poseSkiErg(a,fase,{grip})` → 2 `{position,axis,local}`; la máquina copia posición/rotación del atleta y recibe `ski.setHandle(i,h.local.position,h.local.axis)`; `SKI_PERIOD=1.35`
- `poseSledPull(a,t,{hook})` → `{hands,front,rear,hook,local}`; `hook` se pasa en marco del atleta; `SLED_PERIOD=1.45`
- `poseRowErg(a,fase,rowErg)` → `{hands,handle,seatOffset,legs,torso,arms}`; coloca al atleta en la máquina y mueve asiento, maneral y cable. 0 = catch, .2 = drive, .43 = finish; `ROW.period=2.4`
- `poseWallBall(a,fase,{distance:.98,targetHeight:3,radius:.172,gaze,projectile,gazeBlend})` (pide `loadClip(a,'airSquat')`) → `{ball,released,sinceRelease,release:{t,position,velocity},target,hands}`. `WALLBALL.duration=2.6`; suelta en fase `WALLBALL.release`. `release.t` en el reloj de `WALLBALL.t0`
- `poseWallBallRest(a,t,{reach,chest,fatigue,ball})`: recepción frustrada / descanso, codos bajos
- `poseBackSquat(a,fase,barra,{grip:null})` (pecho abierto, escápulas retraídas y agarre pronado de `grip.js`; `grip` null = semiancho .306 a 1.80; húmero alineado en parte con la bisagra del codo, ForeArm torsión ≤12°) (pide `loadClip(a,'backSquat')`) → `{bar,hands,error}`; barra apoyada en trapecios
- `poseStairsDown(a,s,escalera)`: `s` = peldaños (1 … steps−2), piernas por IK → `{contacts}`. Trayectorias C2 y periódicas; tobillo limitado (`ANKLE_LIMITS`: dorsi 18°, plantar 20°), el talón gira sobre ToeBase; `ankleDorsi(a,±1)` para auditar
- `poseOnGround(a,clave,distancia,{track,x,z,yaw})`: trote/caminata en plano o rampa, apoyos fijos; en bajada aterriza con talón, flexiona 3.5 cm más y limita la flexión plantar a 21° → `{contacts}`; `footClearance(a,side,hAt)`
### Colisiones
- `athleteCapsules(a)`, `closestOnSegment(p,a,b)`, `surfacePoints(obj,{spacing,minY})`
- `auditClearance(atletas,[{name,points|box,radius,ignore:['hand']}])` → `{minClearance (mm),worst,maxWristAngleDeg,wristOk}`. `box` solo para props convexos.

## props.js
- `await loadSkiErg(base='.',{offsetZ=.10})` → `{group,handles,pulleys,setHandle(i,centro,eje),box}` (2.38 m)
- `await loadRowErg(base='.')` → `{group,handle,seat,setStroke(posManeral,desplAsientoZ),cableOutlet,box}` (2.42 m)
- `createHeavySled({plates,stage,laneIndex})` (`userData.hook` local), `createMedicineBall({radius})`, `createWallBallRig({targetHeight:3})` (`userData.target`)
- `createBarbell({plates})`, `createStairs({tread:.33,riser:.165,steps,width})`, `createStairsFromClip(clip,{steps,width})`, `createRampTrack(grados,{length,width})` (negativo = baja; `userData.heightAt(z)`)
- `buildParallelTransportTubeGeometry(puntos,radio,segTub,segRad,geometria?)`, `createRope({radius,segments,mat})` → `{mesh,set(puntos)}`, `braidMaterial()`, `material(color,rough,metal)`

## physics.js (dt = 1/120 s, pre-simular una vez)
- `new VerletRope1D({particles:50–65,segment,radius,muStatic=.85,damping=.85,sleep=.0015})`
  `.simulate({t0,t1,initial:u=>v3,pinsAt:t=>[{index,position,axis?}],capsulesAt:t=>[]})`; `.pointsAt(t)`; `.renderPoints(t,{prefix,grips})`
- `findRelease(manosAt,t0,t1)` → `{t,vy,position,velocity}` (pico de velocidad ascendente)
- `new BallisticProjectile({t0,position,velocity,radius,spin,planes:[{axis,value,side,restitution}]}).at(t)` → `{position,spin}`
- `new DryFrictionSled({forceAt:t=>N,mass,mu,duration}).distanceAt(t)`
- `new ElasticHandleRetractor({rest,duration,sway}).at(segDesdeSuelta,desde)` → `{position,swing,taut}`
- `smoothPolyline(puntos,{step,grips})`, `G`, `DT`

## Estelas de carrera
Naranja `#FF4D2A` (`PALETTE.ghost`), opacidades `GHOST_OPACITY` (.36/.22/.11), pre-pase de profundidad sin traslapes internos. Después de `stage.render()`: `stage.renderGhostTrails(atleta,[pose1,pose2,pose3],poseActual)` (o `renderGhostTrails({renderer,scene,camera},…)`; `renderGhosts` sigue como alias), con `pose1` la más cercana; el atleta actual queda encima. Nunca sobre estaciones de equipo.

## Brillo anatómico 3D (énfasis muscular; nunca cajas, mira ni escáner 2D)
- `setMuscleHighlight(a,grupo,intensidad,{side:'both'|'left'|'right',color})`; grupos `quads hamstrings calves biceps triceps` (`MUSCLES`). Cada cuadro, después de posar y `place()`. 0 apaga; ~1.5 = dolor; color por defecto alerta. Máx. 8 músculos×lado.

## Caminadora (atleta fijo)
- `const ciclo=bakeGaitCycle(a,'jogForward',{slopes:[0,-.7,-1.4,-2.1,-2.9,-3.6,-4.3,-5,-5.71]})` una vez, tras `loadClip`; por cuadro `ciclo.apply(distancia,{slope,x,y,z,yaw})`, con `distancia` monotónica (sin `% stride`) y `(x,y,z)` = superficie de la banda bajo el atleta.
- `poseOnGround` sigue siendo para avance real sobre suelo o rampa.

## Regla universal de capas (obligatoria)
El atleta y los props que sujeta pasan **por encima** de los titulares; el texto nunca tapa al personaje.
z0 fondo/piso/sombras · z1 back-HUD (titulares) · z2 atleta+props (canvas transparente) · z3 front-HUD (datos, etiquetas, subtítulos; fuera del rostro).
```js
const stage=E.createStage({canvas:document.createElement('canvas')}),layers=E.createLayers(contenedor);
const hud=E.createHud(layers.front,{back:layers.back});   // title() va a z1
stage.renderLayers(layers,[atleta,barra]);                // en lugar de stage.render()
```

## hud.js — `createHud(contenedor,{theme,safeGuide,back})`
`setTheme`, `clear`, `frame(t,cortina01|null)`, `sectionLabel(a,b,{x,y}).set(o)`, `title([líneas],{x,y,size,color}).set(in,out)`,
`badge('A'|'B',texto).set(x,y,o)`, `comparisonBar({x,y,width}).set(fracA,o)`, `stopwatchDial({cx,cy,r,period}).set(seg,{lost:[[a,b]]})`,
`dualCurveChart({a,b,labels,colors:['alert',['teal','lime']],ticks:[[t,'txt']]}).set(p)`, `notEqual({x,y,size}).set(p)`, `projectBoneReticle().set(stage,atleta,hueso,p,'MÚSCULO',{to:otroHueso})` (solo línea indicadora `MÚSCULO ───•`; sin texto no dibuja nada). Easings: `silk inOut bezier`.

## sfx.py y qa
- `python3 engine/sfx.py timeline.json audio.m4a --voice voz.mp3` · JSON: `{dur,ticks,thuds,air,voice_spans}` (s). con voz: −14 LUFS, pico ≤ −1 dBTP. Sin voz no normaliza: cama −38 LUFS, ticks −22 y thuds −16 dBFS
- `auditFrame({stage,athletes,props,lanes:[{obj,lane,name}]})` en navegador; `python3 engine/qa.py audit.json --frames *.png --loop f0.png fDUR.png`

## Plantilla de episodio (4 capas por defecto)
HTML: `<link rel="stylesheet" href="engine/tokens.css">` + `<div id="stage" style="position:relative;width:1080px;height:1920px"></div>` + bundle.
```js
import * as E from './engine/index.js';
const box=document.getElementById('stage');
const stage=E.createStage({canvas:document.createElement('canvas')}),layers=E.createLayers(box);   // z0 fondo · z1 titulares · z2 atleta+props · z3 datos
const hud=E.createHud(layers.front,{back:layers.back});
(async()=>{
  const a=await E.loadAthlete('male','.',{renderer:stage.renderer}),b=await E.loadAthlete('female','.',{renderer:stage.renderer});
  await E.loadClip(b,'turning');
  const ski=await E.loadSkiErg();
  stage.scene.add(a.g,b.g,ski.group);
  await stage.ready([a,b]);
  const titulo=hud.title(['TURNOS','CORTOS']),sec=hud.sectionLabel('REGLA 01','SKIERG'),bA=hud.badge('A','ACTIVO'),bB=hud.badge('B','DESCANSO');
  window.seek=t=>{
    E.home(a);
    E.poseSkiErg(a,t/E.SKI_PERIOD).forEach((h,i)=>ski.setHandle(i,h.local.position,h.local.axis));
    E.home(b);E.sampleClip(b,'turning',t/b.clips.turning.duration);
    E.limitWrist(b,'left');E.limitWrist(b,'right');
    E.place(b,1.55,-.5,0);E.applyPartnerAttention(b,a);
    E.setMuscleHighlight(a,'triceps',1.5*E.ramp(t,1,1.6));
    stage.lightAt(E.V(.5,1,0));
    stage.setCamera(E.tactical34(E.V(.6,.6,0),t,{az:.95,R:8.2,y:2.5}));
    sec.set(E.ramp(t,0,.4));titulo.set(E.ramp(t,.2,.8));
    for(const [badge,c] of [[bA,a],[bB,b]]){const [x,y]=stage.project(E.boneWorld(c,'headtop_end'));badge.set(x,y-70,1)}
    hud.frame(t);
    stage.renderLayers(layers,[a,b,ski.group])};   // en lugar de stage.render()
  window.ready=1})();
```
## Verificado y límites de v1
Visto en pantalla (`engine_visual_qa.png`): remo, dial, curvas, barra comparadora, `≠`, Back squat, escalera, rampa −11°, suelta de wall ball. Ninguna escena aprobada se ha re-renderizado completa con `engine/`.
- `anims/Descending Stairs.glb` (nombre exacto, con S mayúscula) está defectuoso (pies al mismo nivel, 93° de salto entre cuadros extremos): usa `createStairs` + `poseStairsDown` hasta re-exportarlo de Mixamo.
- Wall ball: el motor limita la muñeca a 28° en la carga; el Bloque B v8 llegaba a ~38° (tras soltar, las manos difieren 15–20 mm por el eje real de muñeca).
- Cubierto con un atleta: wall ball y Back squat solo `male`; remo en ambos. `surfacePoints` muestrea (error ~3 cm). Los clips no se recortan a los límites de muñeca: usa `limitWrist`.

## v1.2
- `ANIMS.descendingStairs` = `'Descending Stairs'` (antes 404 en servidores que distinguen mayúsculas).
- Nuevos: `setMuscleHighlight`, `bakeGaitCycle`, `renderGhostTrails`.
- `projectBoneReticle()` ya no dibuja arcos, mira ni escáner: solo línea indicadora.
- `retargetClip`/`loadClip`: costura C1 (pose y velocidad) en los últimos `seam=8` cuadros; recorta el cuadro final duplicado.
- `grip.js` + `poseBackSquat`; `poseStairsDown` sin hundimiento de pies.
