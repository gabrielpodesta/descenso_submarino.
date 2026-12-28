// Un dedo horizontal gira; el desplazamiento vertical queda a cargo de la página.
// El pellizco se resuelve con Touch Events para conservar compatibilidad con Safari.
export function bindAnimalGestures(surface,{getPose,setPose,canRotate,getMaxZoom,onInteracted,onReset}){
 let drag=null,pinch=null;
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const distance=touches=>Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY);
 function reset(){drag=null;pinch=null;}
 surface.addEventListener('pointerdown',e=>{
  if(e.target.closest?.('button')||e.button>0||pinch)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,active:e.pointerType==='mouse'};
  surface.setPointerCapture?.(e.pointerId);
 });
 surface.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||pinch)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.active&&Math.abs(e.clientX-drag.startX)>8&&Math.abs(e.clientX-drag.startX)>Math.abs(e.clientY-drag.startY)*1.3)drag.active=true;
  if(drag.active&&canRotate()){
   const p=getPose();setPose({...p,y:p.y+dx*.009,x:clamp(p.x+dy*.009,-1.3,1.3)});onInteracted();
  }
  drag.x=e.clientX;drag.y=e.clientY;
 });
 for(const name of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(name,e=>{if(drag?.id===e.pointerId)drag=null;});
 surface.addEventListener('touchstart',e=>{
  if(e.touches.length!==2)return;
  e.preventDefault();drag=null;pinch={distance:Math.max(1,distance(e.touches)),zoom:getPose().zoom};
 },{passive:false});
 surface.addEventListener('touchmove',e=>{
  if(e.touches.length!==2||!pinch)return;
  e.preventDefault();const p=getPose();setPose({...p,zoom:clamp(pinch.zoom*distance(e.touches)/pinch.distance,.7,getMaxZoom())});onInteracted();
 },{passive:false});
 for(const name of ['touchend','touchcancel'])surface.addEventListener(name,e=>{if(e.touches.length<2)pinch=null;drag=null;});
 surface.addEventListener('dblclick',e=>{if(!e.target.closest?.('button')){reset();onReset();}});
 return{reset};
}
