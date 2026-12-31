// Un dedo horizontal gira; el movimiento vertical conserva el scroll de lectura.
// Con dos dedos, el centro del gesto gira y su separación controla el zoom.
export function bindAnimalGestures(surface,{getPose,setPose,canRotate,getMaxZoom,onInteracted,onReset}){
 let drag=null,pinch=null;
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
 const angle=t=>Math.atan2(t[1].clientY-t[0].clientY,t[1].clientX-t[0].clientX);
 const center=t=>({x:(t[0].clientX+t[1].clientX)*.5,y:(t[0].clientY+t[1].clientY)*.5});
 const startDrag=(p,id,active=false)=>({id,x:p.clientX,y:p.clientY,startX:p.clientX,startY:p.clientY,active,scrolling:false});
 function reset(){drag=null;pinch=null;}
 function moveDrag(point,event){
  if(!drag||pinch)return;
  const totalX=point.clientX-drag.startX,totalY=point.clientY-drag.startY;
  if(!drag.active&&!drag.scrolling){
   if(Math.abs(totalX)>=4&&Math.abs(totalX)>Math.abs(totalY)*1.05)drag.active=true;
   else if(Math.abs(totalY)>=8&&Math.abs(totalY)>Math.abs(totalX)*1.2)drag.scrolling=true;
  }
  if(drag.active&&canRotate()){
   if(event.cancelable)event.preventDefault();
   const p=getPose();setPose({...p,y:p.y+(point.clientX-drag.x)*.01,x:clamp(p.x+(point.clientY-drag.y)*.01,-1.3,1.3)});onInteracted();
  }
  drag.x=point.clientX;drag.y=point.clientY;
 }
 // Mouse y lápiz; los dedos se manejan juntos con Touch Events, sin duplicarlos.
 surface.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'||e.target.closest?.('button')||e.button>0||pinch)return;
  drag=startDrag(e,e.pointerId,true);surface.setPointerCapture?.(e.pointerId);
 });
 surface.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||drag?.id!==e.pointerId)return;moveDrag(e,e);});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(name,e=>{if(e.pointerType!=='touch'&&drag?.id===e.pointerId)drag=null;});
 surface.addEventListener('touchstart',e=>{
  if(e.target.closest?.('button'))return;
  if(e.touches.length===1){drag=startDrag(e.touches[0],'touch');return;}
  if(e.touches.length!==2)return;
  if(e.cancelable)e.preventDefault();drag=null;
  pinch={angle:angle(e.touches),distance:Math.max(1,distance(e.touches)),center:center(e.touches),pose:{...getPose()}};
 },{passive:false});
 surface.addEventListener('touchmove',e=>{
  if(e.touches.length===1){moveDrag(e.touches[0],e);return;}
  if(e.touches.length!==2||!pinch)return;
  if(e.cancelable)e.preventDefault();
  const p=getPose(),c=center(e.touches),rotating=canRotate(),turn=angle(e.touches)-pinch.angle;
  const twist=Math.atan2(Math.sin(turn),Math.cos(turn));
  setPose({...p,zoom:clamp(pinch.pose.zoom*distance(e.touches)/pinch.distance,.7,getMaxZoom()),
   x:rotating?clamp(pinch.pose.x+(c.y-pinch.center.y)*.01,-1.3,1.3):p.x,
   y:rotating?pinch.pose.y+(c.x-pinch.center.x)*.01:p.y,
   z:rotating?(pinch.pose.z||0)-twist:p.z});onInteracted();
 },{passive:false});
 surface.addEventListener('touchend',e=>{pinch=null;drag=e.touches.length===1?startDrag(e.touches[0],'touch'):null;});
 surface.addEventListener('touchcancel',reset);
 surface.addEventListener('dblclick',e=>{if(!e.target.closest?.('button')){reset();onReset();}});
 return{reset};
}
