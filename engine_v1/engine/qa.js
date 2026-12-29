/* engine/qa.js · auditoría en el navegador; el mosaico y el veredicto los hace qa.py */
import {auditClearance} from './character.js';
/** elementos HUD visibles fuera de la zona segura x 76–950, y 290–1536 */
export function auditSafeZone(root=document){const bad=[];for(const e of root.querySelectorAll('.hud-title,.hud-label,.hud-badge,.hud-num,[data-safe]')){const c=getComputedStyle(e);if(c.visibility==='hidden'||+c.opacity<.05||!e.getClientRects().length)continue;const r=document.createRange();r.selectNodeContents(e);const q=r.getBoundingClientRect();
    if(q.width&&(q.left<75||q.right>951||q.top<289||q.bottom>1537))bad.push({el:e.textContent.slice(0,30),box:[q.left|0,q.top|0,q.right|0,q.bottom|0]})}return bad}
/** items: [{obj, lane}] → holgura mínima (cm) de cada uno dentro de su carril; negativo = fuera */
export function auditLanes(stage,items){return items.map(({obj,lane,name})=>{const g=obj.g||obj;g.updateMatrixWorld(true);const b=stage.getLaneBoundsX(lane);let min=Infinity,max=-Infinity;
    if(obj.bones)for(const n of ['lefttoebase','righttoebase','leftfoot','rightfoot']){const x=obj.bones[n].matrixWorld.elements[12];min=Math.min(min,x-.055);max=Math.max(max,x+.055)}
    else g.traverseVisible(m=>{if(!m.isMesh)return;m.geometry.computeBoundingBox();const q=m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);min=Math.min(min,q.min.x);max=Math.max(max,q.max.x)});
    return{name:name??g.name,lane,clearanceCm:Math.round((Math.min(min-b.left,b.right-max)-.022)*1000)/10}})}
export function auditFrame({stage,athletes=[],props=[],lanes=[]}){const c=auditClearance(athletes,props),l=auditLanes(stage,lanes);return{safe:auditSafeZone(),minClearance:c.minClearance,worst:c.worst,maxWristAngleDeg:c.maxWristAngleDeg,wristOk:c.wristOk,lanes:l}}
