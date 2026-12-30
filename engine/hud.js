/* engine/hud.js · Swiss-HUD. Todo es función pura de su argumento de progreso (compatible con seek). */
import {clamp,mix} from './stage.js';
import {boneWorld} from './character.js';
export const bezier=(a,b,c,d)=>x=>{if(x<=0)return 0;if(x>=1)return 1;let l=0,h=1,t=x;for(let i=0;i<22;i++){t=(l+h)/2;const u=1-t;3*u*u*t*a+3*u*t*t*c+t*t*t<x?l=t:h=t}const u=1-t;return 3*u*u*t*b+3*u*t*t*d+t*t*t};
export const silk=bezier(.22,1,.36,1),inOut=bezier(.65,0,.2,1);
const C={lime:'var(--lime)',teal:'var(--teal)',alert:'var(--alert)',ink:'var(--ink)',paper:'var(--paper)'};
const el=(root,cls,style,html='')=>{const e=document.createElement('div');e.className=cls;e.style.cssText=style;e.innerHTML=html;root.appendChild(e);return e};
const show=(e,o)=>{e.style.opacity=o;e.style.visibility=o<=.003?'hidden':'visible'};
const svg=(root,inner='')=>el(root,'hud','',`<svg width="1080" height="1920" fill="none">${inner}</svg>`);

/** createHud(contenedor, {theme,safeGuide}) */
/** con capas (createLayers): createHud(layers.front,{back:layers.back}) → title() se dibuja detrás del atleta */
export function createHud(container,{theme='dark',safeGuide=false,back=null}={}){
  const backRoot=back?el(back,'hud',''):null;
  const root=el(container,'hud','');/* con capas, la viñeta va bajo los titulares (z1): así oscurece el fondo y no apaga el texto */if(theme==='dark')el(backRoot||root,'hud-vignette','');const layer=el(root,'hud',''),grain=el(root,'hud-grain','');const wipe=el(root,'hud-wipe','');show(wipe,0);const guide=el(root,'hud-safe-guide','');guide.style.display=safeGuide?'':'none';
  const setTheme=t=>{for(const c of [container,back]){if(!c)continue;c.classList.remove('theme-dark','theme-cream');c.classList.add('theme-'+t);if(back)c.style.background='transparent'}};setTheme(theme);
  return{root,layer,setTheme,clear(){layer.innerHTML='';if(backRoot)backRoot.innerHTML=''},
    /** grano determinista y cortina vertical (wipeP 0..1 o null) */
    frame(t,wipeP=null,fps=30){const f=Math.round(t*fps);grain.style.transform=`translate(${(f*73)%180-90}px,${(f*131)%180-90}px)`;if(wipeP===null||wipeP<=0||wipeP>=1)show(wipe,0);else{show(wipe,1);wipe.style.left=mix(0,1078,inOut(wipeP))+'px'}},
    sectionLabel(text,sub,{x=80,y=304}={}){const e=el(layer,'hud-label',`left:${x}px;top:${y}px`,`${text} <b>//</b> ${sub}`);return{el:e,set:p=>show(e,.85*clamp(p))}},
    /** titular por líneas con máscara: set(entrada, salida) 0..1 */
    title(lines,{x=78,y=360,size=140,color='inherit'}={}){const e=el(backRoot||layer,'hud-title',`left:${x}px;top:${y}px;font-size:${size}px;color:${color}`,lines.map(s=>`<span class="hud-mask"><i>${s}</i></span>`).join(''));const is=[...e.querySelectorAll('i')];
      const set=(p,out=0)=>{is.forEach((i,n)=>{const q=silk(clamp(p*1.25-n*.25));i.style.transform=`translateY(${(1-q)*150-out*150}%)`});show(e,p<=0||out>=1?0:1)};set(0);return{el:e,set}},
    /** badge «A · …» / «B · …» anclado a un punto de pantalla */
    badge(letter,label,{fill=letter==='A'?'lime':'teal'}={}){const e=el(layer,`hud-badge fill-${fill}`,'',label?`${letter} · ${label}`:letter);show(e,0);
      return{el:e,set(x,y,o=1){const w=e.offsetWidth;e.style.transform=`translate(${Math.round(clamp(x-w/2,78,948-w))}px,${Math.round(clamp(y,292,1480))}px)`;show(e,o)}}},
    /** barra comparadora A|B: set(fracciónA, opacidad) */
    comparisonBar({x=88,y=704,width=850,height=194,labels=['ATLETA A','ATLETA B']}={}){const e=el(layer,'',`position:absolute;left:${x}px;top:${y}px;width:${width}px;height:${height+60}px`,
        `<div style="position:absolute;left:0;top:0;height:${height}px;background:${C.lime}"></div><div style="position:absolute;right:0;top:0;height:${height}px;background:${C.teal}"></div><div style="position:absolute;top:-17px;width:8px;height:${height+34}px;background:${C.ink}"></div>
         <div class="hud-num" style="position:absolute;left:26px;top:44px;font-size:124px;color:${C.ink}"></div><div class="hud-num" style="position:absolute;right:26px;top:44px;font-size:124px;color:${C.ink}"></div>
         <div class="hud-label" style="left:0;top:${height+28}px">${labels[0]}</div><div class="hud-label" style="right:0;top:${height+28}px">${labels[1]}</div>`);
      const [a,b,d,na,nb]=e.children;return{el:e,set(f,o=1){f=clamp(f,.02,.98);a.style.width=f*width+'px';b.style.width=(1-f)*width+'px';d.style.left=f*width-4+'px';na.textContent=Math.round(f*100)+'%';nb.textContent=100-Math.round(f*100)+'%';show(e,o);/* el número se ajusta a su segmento: nunca cruza el divisor */for(const [n,w] of [[na,f*width],[nb,(1-f)*width]]){n.style.fontSize='124px';const fs=Math.min(124,124*Math.max(0,w-52)/(n.offsetWidth||1));n.style.fontSize=fs+'px';n.style.top=44+(124-fs)*.45+'px'}}}},
    /** cronómetro radial: set(segundos, {lost:[[ini,fin],…]}) sobre una vuelta de `period` s */
    stopwatchDial({cx=513,cy=900,r=300,period=60}={}){const e=svg(layer),s=e.firstChild,P=(u,rr)=>[cx+rr*Math.sin(u*2*Math.PI),cy-rr*Math.cos(u*2*Math.PI)],arc=(a,b,c,w)=>{const big=b-a>.5?1:0,[x0,y0]=P(a,r),[x1,y1]=P(Math.min(b,a+.9999),r);return b>a?`<path d="M${x0} ${y0}A${r} ${r} 0 ${big} 1 ${x1} ${y1}" stroke="${c}" stroke-width="${w}"/>`:''};
      return{el:e,set(sec,{lost=[],opacity=1}={}){const u=sec/period;let h=`<circle cx="${cx}" cy="${cy}" r="${r}" stroke="${C.paper}" stroke-opacity=".25" stroke-width="3"/>`;for(let i=0;i<60;i++){const [a,b]=P(i/60,r-18),[c,d]=P(i/60,r-(i%5?30:44));h+=`<path d="M${a} ${b}L${c} ${d}" stroke="${C.paper}" stroke-width="${i%5?2:4}"/>`}
        h+=arc(0,u%1,C.lime,14);for(const [a,b] of lost)h+=arc(a/period,Math.min(b,sec)/period,C.alert,14);const [hx,hy]=P(u,r-52);h+=`<path d="M${cx} ${cy}L${hx} ${hy}" stroke="${C.paper}" stroke-width="7"/><circle cx="${cx}" cy="${cy}" r="12" fill="${C.paper}"/>`;s.innerHTML=h;show(e,opacity)}}},
    /** gráfica de doble curva: a,b = [[t,v],…] con v 0..1; set(progreso) las dibuja */
    /** gráfica de doble curva: a,b = [[t,v],…] con v 0..1; set(progreso) las dibuja.
        colors: un color por curva, o [desde,hasta] para degradado; ticks: [[t,'texto'],…] en el eje X */
    dualCurveChart({x=88,y=1080,width=850,height=380,a,b,labels=['A','B'],colors=['lime','teal'],ticks=[]}){const t1=Math.max(...a.concat(b).map(p=>p[0])),X=t=>x+t/t1*width,path=d=>d.map(([t,v],i)=>`${i?'L':'M'}${X(t)} ${y+height-v*height}`).join('');
      const uid='g'+Math.round(x+y*7+width*13),stroke=colors.map((c,i)=>Array.isArray(c)?`url(#${uid}${i})`:C[c]||c),ink=colors.map(c=>Array.isArray(c)?C[c[1]]:C[c]||c);
      const defs=colors.map((c,i)=>Array.isArray(c)?`<linearGradient id="${uid}${i}" gradientUnits="userSpaceOnUse" x1="${x}" x2="${x+width}" y1="0" y2="0"><stop offset="0" style="stop-color:${C[c[0]]}"/><stop offset="1" style="stop-color:${C[c[1]]}"/></linearGradient>`:'').join('');
      let lx=x+4;const legend=labels.map((l,i)=>{const at=lx;lx+=(l.length+2)*19+56;return`<text x="${at}" y="${y+height+(ticks.length?100:48)}" fill="${ink[i]}" style="font:500 31px var(--font-mono)">— ${l}</text>`}).join('');
      const axis=ticks.map(([t,l])=>`<path d="M${X(t)} ${y+height}v12" stroke="${C.paper}" stroke-opacity=".5" stroke-width="2"/><text x="${X(t)}" y="${y+height+44}" text-anchor="${t<=0?'start':t>=t1?'end':'middle'}" fill="${C.paper}" fill-opacity=".65" style="font:500 26px var(--font-mono)">${l}</text>`).join('');
      const e=svg(layer,`<defs>${defs}</defs><path d="M${x} ${y}V${y+height}H${x+width}" stroke="${C.paper}" stroke-opacity=".4" stroke-width="2"/>${[a,b].map((d,i)=>`<path pathLength="1" stroke-dasharray="1 1" d="${path(d)}" stroke="${stroke[i]}" stroke-width="7" stroke-linejoin="round"/>`).join('')}${axis}${legend}`);
      const ps=[...e.querySelectorAll('path[pathLength]')];return{el:e,set(p,o=1){ps.forEach(q=>q.style.strokeDashoffset=1-clamp(p));show(e,p>0?o:0)}}},
    notEqual({x=513,y=900,size=220,color=C.alert}={}){const k=size/2,e=svg(layer,`<g stroke="${color}" stroke-width="${size*.13}" stroke-linecap="square"><path d="M${x-k} ${y-k*.35}H${x+k}M${x-k} ${y+k*.35}H${x+k}"/><path pathLength="1" stroke-dasharray="1 1" d="M${x-k*.45} ${y+k*.85}L${x+k*.45} ${y-k*.85}"/></g>`),slash=e.querySelector('[pathLength]');
      return{el:e,set(p){show(e,clamp(p*3));slash.style.strokeDashoffset=1-silk(clamp(p*1.4-.4))}}},
    /** etiqueta anatómica limpia (línea + punto, sin corchetes, mira ni escáner): set(stage, atleta, hueso, progreso, etiqueta).
     *  El énfasis muscular se hace con brillo 3D sobre la malla, no con cajas 2D. */
    projectBoneReticle(){const e=svg(layer);show(e,0);return{el:e,set(stage,athlete,bone,p=1,label='',{to=null}={}){const q=boneWorld(athlete,bone);if(to)q.lerp(boneWorld(athlete,to),.5);const [x,y]=stage.project(q),k=silk(clamp(p)),c=C.alert,
        x0=x>540?96:950,xm=x0+(x>540?220:-220),ly=y-90;
        e.firstChild.innerHTML=label?`<path d="M${x0} ${ly}H${xm}L${mix(xm,x,k)} ${mix(ly,y,k)}" fill="none" stroke="${c}" stroke-width="3"/><circle cx="${x}" cy="${y}" r="${8*k}" fill="${c}"/><text x="${x0}" y="${ly-18}" text-anchor="${x>540?'start':'end'}" fill="${c}" style="font:700 30px var(--font-mono)">${label}</text>`:'';show(e,clamp(p*4))}}}}}
