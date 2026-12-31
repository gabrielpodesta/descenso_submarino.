import {openingParagraphs} from './editorial/opening.js?v=apertura-v22';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from './vendor/meshopt_decoder.mjs';
const openingMetersPerUnit=110.6/15;
const inspectionDepthMeters=(14-.6)*openingMetersPerUnit;
// El nombre se pinta en el material original: no agrega geometría ni placas.
function paintRovName(object){
 object.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(object),center=bounds.getCenter(new THREE.Vector3()),dimensions=bounds.getSize(new THREE.Vector3()),factor=2/Math.max(dimensions.x,dimensions.y,dimensions.z);
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;const ctx=canvas.getContext('2d');ctx.fillStyle='#111514';ctx.fillRect(0,0,1024,256);ctx.fillStyle='#edbd3c';ctx.font='700 120px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('SUBASTIAN',512,134,930);
 const ink=new THREE.CanvasTexture(canvas);ink.colorSpace=THREE.SRGBColorSpace;ink.anisotropy=8;
 object.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const position=mesh.geometry.attributes.position,coordinates=new Float32Array(position.count*3),point=new THREE.Vector3();
  for(let i=0;i<position.count;i++){point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).sub(center).multiplyScalar(factor);point.toArray(coordinates,i*3);}
  mesh.geometry.setAttribute('rovLabelPosition',new THREE.BufferAttribute(coordinates,3));
  for(const material of (Array.isArray(mesh.material)?mesh.material:[mesh.material])){
   material.onBeforeCompile=shader=>{
    shader.uniforms.rovNameInk={value:ink};
    shader.vertexShader='attribute vec3 rovLabelPosition;varying vec3 vRovLabelPosition;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRovLabelPosition=rovLabelPosition;');
    shader.fragmentShader=`uniform sampler2D rovNameInk;varying vec3 vRovLabelPosition;
vec4 rovNamePaint(){vec3 p=vRovLabelPosition;float top=.545-.30*p.x;float side=step(.30,abs(p.z));float area=side*step(.48,p.x)*step(p.x,.95)*step(.155,p.y)*step(p.y,min(top,.315));vec2 uv=vec2((p.x-.49)/.45,(p.y-.18)/.105);if(p.z<0.)uv.x=1.-uv.x;vec3 color=texture2D(rovNameInk,clamp(uv,0.,1.)).rgb;return vec4(color,area);}
`+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nvec4 rovPaint=rovNamePaint();diffuseColor.rgb=mix(diffuseColor.rgb,rovPaint.rgb,rovPaint.a);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance=mix(totalEmissiveRadiance,rovPaint.rgb*.18,rovPaint.a);');
   };
   material.customProgramCacheKey=()=> 'rov-surface-name-v5';material.needsUpdate=true;
  }
 });
}

// Cuatro articulaciones independientes: bases y codos. Un solo gesto durante la inspección.
const rovJoints=[];

const jointAxis=new THREE.Vector3(0,0,-1),jointRotation=new THREE.Quaternion();
const jointGesture=[
 ['Brazo_01',-12,.340,.390,.500,.540],
 ['Antebrazo_01',36,.365,.440,.460,.515],
 ['Brazo_02',-12,.340,.390,.500,.540],
 ['Antebrazo_02',36,.365,.440,.460,.515]
];
function bindRovJoints(object){
 for(const [name,degrees,start,peak,hold,end] of jointGesture){
  const part=object.getObjectByName(name);
  if(part)rovJoints.push({part,rest:part.quaternion.clone(),angle:THREE.MathUtils.degToRad(degrees),start,peak,hold,end});
 }
}
function updateRovJoints(p){
 for(const joint of rovJoints){
  const amount=calmMotion?0:THREE.MathUtils.smootherstep(p,joint.start,joint.peak)*(1-THREE.MathUtils.smootherstep(p,joint.hold,joint.end));
  jointRotation.setFromAxisAngle(jointAxis,joint.angle*amount);
  joint.part.quaternion.copy(joint.rest).multiply(jointRotation);
 }
}

// Primera cota: número antes de la línea, con pausa lateral gobernada por scroll.
let rovLengthLabel;
const lengthFront=new THREE.Vector3(),lengthRear=new THREE.Vector3();
function prepareRovLengthLabel(){
 const ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg');svg.id='rov-length-dimension';
 svg.setAttribute('role','img');svg.setAttribute('aria-label','Largo del ROV: 2,7 metros');
 Object.assign(svg.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:'4',pointerEvents:'none',overflow:'visible'});
 svg.innerHTML='<g fill="none" stroke="#e4f5fc" stroke-width="1.3" stroke-linecap="round"><line id="rov-length-left"/><line id="rov-length-right"/></g><text id="rov-length-number" text-anchor="middle" fill="#e4f5fc" font-family="ui-monospace,SFMono-Regular,Consolas,monospace" font-weight="600" style="font-variant-numeric:tabular-nums">2,7 m</text>';
 host.appendChild(svg);rovLengthLabel=svg;
}
function updateRovLengthLabel(){
 if(!ready||!rovDimensionModel)return;
 if(progress<.275||progress>.435){if(rovLengthLabel)rovLengthLabel.style.opacity='0';return;}
 if(!rovLengthLabel)prepareRovLengthLabel();
 const w=host.clientWidth,h=host.clientHeight;
 rovLengthLabel.setAttribute('viewBox',`0 0 ${w} ${h}`);
 // Extremos del bastidor inferior, sin incluir los brazos extendidos.
 lengthFront.set(-.409,-.516,.42);lengthRear.set(.861,-.516,.42);
 rovDimensionModel.localToWorld(lengthFront);rovDimensionModel.localToWorld(lengthRear);
 lengthFront.project(camera);lengthRear.project(camera);
 const left=Math.min((lengthFront.x+1)*w*.5,(lengthRear.x+1)*w*.5);
 const right=Math.max((lengthFront.x+1)*w*.5,(lengthRear.x+1)*w*.5);
 const mid=(left+right)*.5;
 const y=Math.min(h-28,Math.max((1-lengthFront.y)*h*.5,(1-lengthRear.y)*h*.5)+48);
 const appearance=THREE.MathUtils.smootherstep(progress,.28,.29);
 const departure=1-THREE.MathUtils.smootherstep(progress,.415,.43);
 const draw=THREE.MathUtils.smootherstep(progress,.30,.325);
 const number=$('rov-length-number'),font=w<=500?14:16;
 number.setAttribute('text-anchor','start');number.setAttribute('x',mid-5*font*.6/2);number.setAttribute('y',y-20);
 number.setAttribute('font-size',font);number.style.opacity=String(appearance);
 typeRovMeasure(number,'2,7 m',.28,.30);
 for(const [id,end] of [['rov-length-left',left],['rov-length-right',right]]){
  const line=$(id);line.setAttribute('x1',mid);line.setAttribute('x2',THREE.MathUtils.lerp(mid,end,draw));
  line.setAttribute('y1',y);line.setAttribute('y2',y);line.style.opacity=draw>0?'1':'0';
 }
 rovLengthLabel.style.opacity=String(departure);
}

function typeRovMeasure(element,text,start,end){
 const fraction=THREE.MathUtils.clamp((progress-start)/(end-start),0,1);
 const count=Math.min(text.length,Math.floor(fraction*(text.length+1)));
 element.textContent=text.slice(0,count);
}
let rovHeightComparison;
const comparisonCorner=new THREE.Vector3();
function prepareRovHeightComparison(){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.id='rov-height-comparison';
 svg.setAttribute('role','img');svg.setAttribute('aria-label','Comparación de altura: ROV 2,2 metros; persona 1,8 metros');
 Object.assign(svg.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:'4',pointerEvents:'none'});
 svg.innerHTML='<image id="rov-human" href="assets/hombre.svg" preserveAspectRatio="xMidYMax meet"/><g stroke="#e4f5fc" stroke-width="1.3" stroke-linecap="round"><line id="rov-height-rule"/><line id="human-height-rule"/></g><g fill="#e4f5fc" font-family="ui-monospace,SFMono-Regular,Consolas,monospace" font-weight="600" text-anchor="end"><text id="rov-height-number"/><text id="human-height-number"/></g>';
 host.appendChild(svg);rovHeightComparison=svg;
}
function updateRovHeightComparison(){
 if(!ready||!rovDimensionModel)return;
 if(progress<.45||progress>.595){if(rovHeightComparison)rovHeightComparison.style.opacity='0';return;}
 if(!rovHeightComparison)prepareRovHeightComparison();
 const w=host.clientWidth,h=host.clientHeight,font=w<360?12:w<=500?13:16;
 rovHeightComparison.setAttribute('viewBox',`0 0 ${w} ${h}`);
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(const x of [-.409,.861])for(const y of [-.516,.514])for(const z of [-.451,.455]){
  comparisonCorner.set(x,y,z);rovDimensionModel.localToWorld(comparisonCorner);comparisonCorner.project(camera);
  const px=(comparisonCorner.x+1)*w*.5,py=(1-comparisonCorner.y)*h*.5;
  left=Math.min(left,px);right=Math.max(right,px);top=Math.min(top,py);bottom=Math.max(bottom,py);
 }
 const height=bottom-top,humanHeight=height*1.8/2.2,humanWidth=humanHeight*253/752;
 const humanX=right+(w<360?78:w<=500?84:110),humanTop=bottom-humanHeight;
 const human=$('rov-human');human.setAttribute('x',humanX);human.setAttribute('y',humanTop);
 human.setAttribute('width',humanWidth);human.setAttribute('height',humanHeight);
 human.style.opacity=String(THREE.MathUtils.smootherstep(progress,.497,.529));
 const drawVertical=(id,x,yTop,amount)=>{
  const line=$(id);line.setAttribute('x1',x);line.setAttribute('x2',x);line.setAttribute('y1',bottom);line.setAttribute('y2',THREE.MathUtils.lerp(bottom,yTop,amount));line.style.opacity=amount>0?'1':'0';
 };
 const rovRuleX=left-(w<360?26:w<=500?30:40),humanRuleX=humanX-12;
 drawVertical('rov-height-rule',rovRuleX,top,THREE.MathUtils.smootherstep(progress,.479,.495));
 drawVertical('human-height-rule',humanRuleX,humanTop,THREE.MathUtils.smootherstep(progress,.552,.568));
 for(const [id,text,x,y,start,end] of [['rov-height-number','2,2 m',rovRuleX-9,(top+bottom)*.5,.458,.475],['human-height-number','1,8 m',humanRuleX-9,(humanTop+bottom)*.5,.533,.548]]){
  const number=$(id);number.setAttribute('x',x);number.setAttribute('y',y);number.setAttribute('font-size',font);typeRovMeasure(number,text,start,end);
 }
 rovHeightComparison.style.opacity=String(1-THREE.MathUtils.smootherstep(progress,.575,.59));
}

// La flecha sigue un punto de la espuma amarilla durante la pausa superior.
let foamCallout;
const foamAnchor=new THREE.Vector3();
const foamCopy='Espuma sintáctica\nAporta flotabilidad\ny resistencia\na grandes\nprofundidades.';
function foamViewAmount(){return THREE.MathUtils.smootherstep(storyScrollProgress,.715,.735)*(1-THREE.MathUtils.smootherstep(storyScrollProgress,.835,.86));}
function updateFoamCallout(){
 if(!ready||!rovDimensionModel)return;
 if(storyScrollProgress<.73||storyScrollProgress>.86){if(foamCallout)foamCallout.style.opacity='0';return;}
 if(!foamCallout){
  foamCallout=document.createElement('div');foamCallout.id='foam-callout';
  Object.assign(foamCallout.style,{position:'absolute',inset:'0',zIndex:'4',pointerEvents:'none'});
  foamCallout.innerHTML='<p id="foam-copy" style="position:absolute;left:18px;top:12%;margin:0;max-width:calc(100% - 36px);white-space:pre-line;color:#d5e5ef;font:11px/1.7 ui-monospace,SFMono-Regular,Consolas,monospace;text-shadow:0 1px 8px #061424aa"></p><svg id="foam-arrow" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible" aria-hidden="true"><defs><marker id="foam-arrow-tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M2 1 L9 5 L2 9" fill="none" stroke="#e4f5fc" stroke-width="1.3"/></marker></defs><path id="foam-arrow-path" fill="none" stroke="#e4f5fc" stroke-width="1.3" stroke-linecap="round" pathLength="1" stroke-dasharray="1"/></svg>';
  host.appendChild(foamCallout);
 }
 const w=host.clientWidth,h=host.clientHeight,text=$('foam-copy');
 text.style.fontSize=(w<360?10:w<=500?11:12)+'px';text.style.left=(w<=500?18:24)+'px';
 const count=calmMotion?foamCopy.length:Math.floor(THREE.MathUtils.clamp((storyScrollProgress-.738)/.042,0,1)*(foamCopy.length+1));
 if(text.dataset.count!==String(count)){
  const shown=foamCopy.slice(0,count),split=foamCopy.indexOf('\n'),heading=document.createElement('strong');
  heading.textContent=shown.slice(0,split);text.replaceChildren(heading,document.createTextNode(shown.slice(split)));text.dataset.count=String(count);
 }
 foamAnchor.set(.30,.39,.16);rovDimensionModel.localToWorld(foamAnchor);foamAnchor.project(camera);
 const x=(foamAnchor.x+1)*w*.5,y=(1-foamAnchor.y)*h*.5;
 // Bloque editorial con cortes fijos y arco de exactamente 90 grados.
 const font=w<360?10:w<=500?11:12;
 const blockWidth=19*font*.61;
 const labelGap=w>800?24:16;
 const textLeft=w>800?Math.min(x+THREE.MathUtils.clamp(h*.105,64,104)+labelGap,w-18-blockWidth):Math.min(w*.63,w-18-blockWidth);
 const radius=Math.max(16,textLeft-labelGap-x),startX=x+radius,startY=y-radius;
 text.style.left=textLeft+'px';text.style.top=Math.max(24,startY-font*2.5)+'px';
 text.style.width=blockWidth+'px';text.style.lineHeight='1.45';text.style.maxWidth='none';
 const path=$('foam-arrow-path'),draw=THREE.MathUtils.smootherstep(storyScrollProgress,.783,.801);
 path.setAttribute('d',`M ${startX} ${startY} A ${radius} ${radius} 0 0 0 ${x} ${y}`);
 path.setAttribute('stroke-dashoffset',String(1-draw));
 path.setAttribute('marker-end',draw>.995?'url(#foam-arrow-tip)':'');path.style.opacity=draw>0?'1':'0';
 foamCallout.style.opacity=String(THREE.MathUtils.smoothstep(storyScrollProgress,.73,.738)*(1-THREE.MathUtils.smoothstep(storyScrollProgress,.805,.825)));
}

let thrusterCallout;
const thrusterCopy='5 propulsores\nPermiten maniobrar en distintas direcciones\ny mantener la posición del vehículo\nbajo el agua';
const thrusterMarkers=[
 {center:[.745,.052,.289],plane:'x'}, {center:[.745,.052,-.289],plane:'x'},
 {center:[.10,.015,.425],plane:'z'},
 {center:[.10,.455,-.27],plane:'y'}, {center:[.10,.455,.27],plane:'y'}
];
const thrusterPoint=new THREE.Vector3();
function updateThrusterCallout(){
 if(!ready||!rovDimensionModel)return;
 const q=storyScrollProgress;
 if(q<.875||q>1.065){if(thrusterCallout)thrusterCallout.style.opacity='0';return;}
 if(!thrusterCallout){
  thrusterCallout=document.createElement('div');thrusterCallout.id='thruster-callout';
  Object.assign(thrusterCallout.style,{position:'absolute',inset:'0',zIndex:'4',pointerEvents:'none'});
  thrusterCallout.innerHTML='<svg id="thruster-circles" style="position:absolute;inset:0;width:100%;height:100%" aria-hidden="true">'+thrusterMarkers.map((_,i)=>`<path id="thruster-circle-${i}" fill="none" stroke="#ef3434" stroke-width="2.4" pathLength="1" stroke-dasharray="1"/><text id="thruster-number-${i}" fill="#e4f5fc" font-family="ui-monospace,SFMono-Regular,Consolas,monospace" font-weight="400" dominant-baseline="middle">${i+1}</text>`).join('')+'</svg><p id="thruster-copy" style="position:absolute;left:18px;right:18px;margin:0;text-align:center;white-space:pre-line;color:#d5e5ef;font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;text-shadow:0 1px 8px #061424aa"></p>';
  host.appendChild(thrusterCallout);
 }
 const w=host.clientWidth,h=host.clientHeight,text=$('thruster-copy'),font=w<360?10:w<=500?11:12;
 const count=calmMotion?thrusterCopy.length:Math.floor(THREE.MathUtils.clamp((q-.877)/.021,0,1)*(thrusterCopy.length+1));
 if(text.dataset.count!==String(count)){
  const shown=thrusterCopy.slice(0,count),split=thrusterCopy.indexOf('\n'),heading=document.createElement('strong');heading.textContent=shown.slice(0,split);text.replaceChildren(heading,document.createTextNode(shown.slice(split)));text.dataset.count=String(count);
 }
 text.style.fontSize=font+'px';
 let bottom=0;
 for(const x of [-.409,.861])for(const y of [-.516,.514])for(const z of [-.455,.455]){
  thrusterPoint.set(x,y,z);rovDimensionModel.localToWorld(thrusterPoint);thrusterPoint.project(camera);bottom=Math.max(bottom,(1-thrusterPoint.y)*h*.5);
 }
 text.style.top=Math.min(h-5*font*1.5-22,bottom+48)+'px';
 const stage=q<.937?0:q<1.002?1:2;
 const draw=THREE.MathUtils.smootherstep(q,...(stage===0?[.902,.914]:stage===1?[.958,.970]:[1.018,1.030]));
 const stageAlpha=stage===0?1-THREE.MathUtils.smoothstep(q,.921,.935):stage===1?1-THREE.MathUtils.smoothstep(q,.983,1.001):1;
 thrusterMarkers.forEach((marker,i)=>{
  const active=stage===0?i<2:stage===1?i===2:i>2,path=$('thruster-circle-'+i),number=$('thruster-number-'+i);
  if(!active){path.style.opacity='0';number.style.opacity='0';return;}
  const points=[];let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(let j=0;j<=48;j++){
   const a=j/48*Math.PI*2,c=Math.cos(a)*.12,t=Math.sin(a)*.12,[x,y,z]=marker.center;
   thrusterPoint.set(x+(marker.plane==='x'?0:c),y+(marker.plane==='y'?0:marker.plane==='x'?c:t),z+(marker.plane==='z'?0:t));
   rovDimensionModel.localToWorld(thrusterPoint);thrusterPoint.project(camera);const px=(thrusterPoint.x+1)*w*.5,py=(1-thrusterPoint.y)*h*.5;points.push(`${px},${py}`);minX=Math.min(minX,px);maxX=Math.max(maxX,px);minY=Math.min(minY,py);maxY=Math.max(maxY,py);
  }
  path.setAttribute('d','M'+points.join(' L'));path.setAttribute('stroke-dashoffset',String(1-draw));path.style.opacity=String(draw>0?stageAlpha:0);
  const labelFont=w<=500?14:16,gap=w<=500?12:15;
  let numberX=(minX+maxX)*.5,numberY=(minY+maxY)*.5,anchor='middle';
  if(i===0){numberX=minX-gap;anchor='end';}
  else if(i===1||i===2){numberX=maxX+gap;anchor='start';}
  else if(i===3)numberY=minY-gap;
  else numberY=maxY+gap;
  number.setAttribute('x',THREE.MathUtils.clamp(numberX,16,w-16));number.setAttribute('y',THREE.MathUtils.clamp(numberY,20,h-20));
  number.setAttribute('text-anchor',anchor);number.setAttribute('font-size',labelFont);
  const numberIn=THREE.MathUtils.smoothstep(q,...(stage===0?[.914,.918]:stage===1?[.970,.975]:[1.030,1.035]));
  number.style.opacity=String(stageAlpha*numberIn);

 });
 thrusterCallout.style.opacity=String(1-THREE.MathUtils.smoothstep(q,1.047,1.065));
}

let umbilicalCallout;
const umbilicalAnchor=new THREE.Vector3(),umbilicalTipWorld=new THREE.Vector3();
const umbilicalCopy='Cable umbilical\nConecta el ROV con el buque,\nsuministra energía y permite transmitir\ndatos e imágenes en tiempo real.';
function updateUmbilicalCallout(){
 if(!ready||!rovDimensionModel)return;
 const q=storyScrollProgress;
 if(q<1.065||progress>.78){if(umbilicalCallout)umbilicalCallout.style.opacity='0';return;}
 if(!umbilicalCallout){
  umbilicalCallout=document.createElement('div');umbilicalCallout.id='umbilical-callout';
  Object.assign(umbilicalCallout.style,{position:'absolute',inset:'0',zIndex:'4',pointerEvents:'none'});
  umbilicalCallout.innerHTML='<svg id="umbilical-diagram" style="position:absolute;inset:0;width:100%;height:100%" aria-hidden="true"><defs><linearGradient id="umbilical-fade" x1="0" y1="1" x2="0" y2="0"><stop id="umbilical-stop-base" offset="0" stop-color="#006bed"/><stop id="umbilical-stop-middle" offset=".55" stop-color="#006bed" stop-opacity=".8"/><stop id="umbilical-stop-top" offset="1" stop-color="#006bed" stop-opacity="0"/></linearGradient></defs><clipPath id="umbilical-reveal" clipPathUnits="userSpaceOnUse"><rect id="umbilical-reveal-rect"/></clipPath><image id="umbilical-connector" href="assets/cable-umbilical.svg" clip-path="url(#umbilical-reveal)"/><path id="umbilical-extension" fill="none" stroke="url(#umbilical-fade)" stroke-width="2.5" stroke-linecap="round" pathLength="1" stroke-dasharray="1"/></svg><p id="umbilical-copy" style="position:absolute;left:18px;right:18px;margin:0;text-align:center;white-space:pre-line;color:#d5e5ef;font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;text-shadow:0 1px 8px #061424aa"></p>';
  host.appendChild(umbilicalCallout);
 }
 const w=host.clientWidth,h=host.clientHeight,font=w<360?10:w<=500?11:12;
 umbilicalAnchor.set(.10,.485,0);rovDimensionModel.localToWorld(umbilicalAnchor);umbilicalAnchor.project(camera);
 const x=(umbilicalAnchor.x+1)*w*.5,y=(1-umbilicalAnchor.y)*h*.5;
 // Conserva el dibujo original, apoyado en la parte superior del ROV.
 const fitClose=Math.max(1.8,1.45/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov)/2)*Math.min(camera.aspect,1.1)*.78));
 const magnification=THREE.MathUtils.clamp(fitClose*Math.hypot(.55,.035,1)/camera.position.distanceTo(rov.position)*rov.scale.x,.005,1);
 const height=Math.max(.8,(w<=500?58:80)*magnification),width=height*18/103,top=y-height;
 const zoom=THREE.MathUtils.smootherstep(progress,.59,.66),handoff=THREE.MathUtils.smootherstep(progress,.69,.76);
 const extensionTop=THREE.MathUtils.lerp(Math.max(8,top-(w<=500?115:155)),-20,zoom);
 const connector=$('umbilical-connector');connector.setAttribute('x',x-width*.5);connector.setAttribute('y',top);connector.setAttribute('width',width);connector.setAttribute('height',height);
 const reveal=THREE.MathUtils.smootherstep(q,1.067,1.082),clip=$('umbilical-reveal-rect');
 clip.setAttribute('x',x-width*.5-2);clip.setAttribute('width',width+4);clip.setAttribute('y',y-height*reveal);clip.setAttribute('height',height*reveal+1);
 connector.style.opacity=String(.55*THREE.MathUtils.smoothstep(height,1.2,7));
 const tipY=top+height*1.7/103;
 // El extremo del cable tridimensional coincide con la punta del conector en pantalla.
 umbilicalTipWorld.set(x/w*2-1,1-tipY/h*2,umbilicalAnchor.z).unproject(camera);
 const cablePoints=cable.geometry.attributes.position;cablePoints.setXYZ(cablePoints.count-1,umbilicalTipWorld.x,umbilicalTipWorld.y,umbilicalTipWorld.z);cablePoints.needsUpdate=true;
 const cableColor=`rgb(${Math.round(65+119*zoom)},${Math.round(127+91*zoom)},${Math.round(170+55*zoom)})`;
 for(const id of ['umbilical-stop-base','umbilical-stop-middle','umbilical-stop-top'])$(id).setAttribute('stop-color',cableColor);
 $('umbilical-stop-middle').setAttribute('offset',String(THREE.MathUtils.lerp(.55,.88,zoom)));
 const gradient=$('umbilical-fade');gradient.setAttribute('gradientUnits','userSpaceOnUse');gradient.setAttribute('x1',x);gradient.setAttribute('x2',x);gradient.setAttribute('y1',tipY);gradient.setAttribute('y2',extensionTop);
 const extension=$('umbilical-extension'),draw=THREE.MathUtils.smootherstep(q,1.088,1.108);
 // Adopta antes la misma curva que la geometría del cable: ambos trazados coinciden al relevarse.
 const curvature=THREE.MathUtils.smootherstep(progress,.60,.67),projected=[{x,y:tipY}];
 let previous=projected[0];
 for(let i=cablePoints.count-2;i>=0;i--){
  umbilicalTipWorld.fromBufferAttribute(cablePoints,i).project(camera);
  if(!Number.isFinite(umbilicalTipWorld.x)||umbilicalTipWorld.z>=1||umbilicalTipWorld.z<=-1)break;
  const point={x:(umbilicalTipWorld.x+1)*w*.5,y:(1-umbilicalTipWorld.y)*h*.5};
  if(point.y<extensionTop){const t=(extensionTop-previous.y)/(point.y-previous.y);projected.push({x:THREE.MathUtils.lerp(previous.x,point.x,t),y:extensionTop});break;}
  projected.push(point);previous=point;
 }
 if(projected.length<2)projected.push({x,y:extensionTop});
 const pathPoints=projected.map((point,i)=>({x:THREE.MathUtils.lerp(x,point.x,curvature),y:THREE.MathUtils.lerp(THREE.MathUtils.lerp(tipY,extensionTop,i/(projected.length-1)),point.y,curvature)}));
 extension.setAttribute('stroke-width',String(THREE.MathUtils.lerp(1.5,1,zoom)));
 extension.setAttribute('d','M'+pathPoints.map(point=>point.x+','+point.y).join(' L'));
 extension.setAttribute('stroke-dashoffset',String(1-draw));
 // Una sola línea visible: el relevo ocurre cuando su forma ya es idéntica.
 extension.style.opacity=draw>0&&progress<.69?'1':'0';
 $('umbilical-stop-base').setAttribute('stop-opacity',String(THREE.MathUtils.lerp(.65,.75,curvature)));
 $('umbilical-stop-middle').setAttribute('stop-opacity',String(THREE.MathUtils.lerp(.45,.75,curvature)));
 $('umbilical-stop-top').setAttribute('stop-opacity',String(.75*curvature));
 const text=$('umbilical-copy'),count=calmMotion?umbilicalCopy.length:Math.floor(THREE.MathUtils.clamp((q-1.110)/.027,0,1)*(umbilicalCopy.length+1));
 if(text.dataset.count!==String(count)){
  const shown=umbilicalCopy.slice(0,count),split=umbilicalCopy.indexOf('\n'),heading=document.createElement('strong');heading.textContent=shown.slice(0,split);text.replaceChildren(heading,document.createTextNode(shown.slice(split)));text.dataset.count=String(count);
 }
 let bottom=0;
 for(const bx of [-.409,.861])for(const by of [-.516,.514])for(const bz of [-.455,.455]){
  umbilicalAnchor.set(bx,by,bz);rovDimensionModel.localToWorld(umbilicalAnchor);umbilicalAnchor.project(camera);bottom=Math.max(bottom,(1-umbilicalAnchor.y)*h*.5);
 }
 text.style.fontSize=font+'px';text.style.top=Math.min(h-5*font*1.5-22,bottom+48)+'px';
 text.style.opacity=String(1-THREE.MathUtils.smoothstep(q,1.145,1.165));
 umbilicalCallout.style.opacity=String(1-handoff);
}

let componentCallout;
const componentPoint=new THREE.Vector3();
const componentSteps=[
 {start:.86,end:.97,typeStart:.875,typeEnd:.908,arrowStart:.910,arrowEnd:.922,fadeStart:.957,title:'Sistema de iluminación',body:'400000 lúmenes, equivalentes a las luces altas de 150 autos'},
 {start:.97,end:1.055,typeStart:.979,typeEnd:1.003,arrowStart:1.006,arrowEnd:1.018,fadeStart:1.043,title:'Cámaras y sensores científicos',body:''},
 {start:1.055,end:1.16,typeStart:1.065,typeEnd:1.100,arrowStart:1.103,arrowEnd:1.115,fadeStart:1.146,title:'Plataforma de carga modular',body:'Permite transportar instrumentos científicos y almacenar muestras'}
];
function lightingScrollFlash(){const t=THREE.MathUtils.clamp((detailScrollProgress-.927)/.027,0,1);return THREE.MathUtils.smootherstep(t,0,.35)*(1-THREE.MathUtils.smootherstep(t,.65,1));}
function componentScreenPoint(x,y,z,lights=false){
 componentPoint.set(x,y,z);(lights?frontLights:rovDimensionModel).localToWorld(componentPoint);componentPoint.project(camera);
 return {x:(componentPoint.x+1)*host.clientWidth*.5,y:(1-componentPoint.y)*host.clientHeight*.5};
}
function updateComponentCallout(){
 if(!ready||!rovDimensionModel||!frontLights)return;
 const q=detailScrollProgress,index=componentSteps.findIndex(step=>q>=step.start&&q<step.end);
 if(index<0){if(componentCallout)componentCallout.style.opacity='0';return;}
 if(!componentCallout){
  componentCallout=document.createElement('div');componentCallout.id='rov-component-callout';
  Object.assign(componentCallout.style,{position:'absolute',inset:'0',zIndex:'5',pointerEvents:'none'});
  componentCallout.innerHTML='<svg style="position:absolute;inset:0;width:100%;height:100%" aria-hidden="true"><defs><marker id="component-arrow-tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M2 1 L9 5 L2 9" fill="none" stroke="#e4f5fc" stroke-width="1.3"/></marker></defs><path id="component-arrow" fill="none" stroke="#e4f5fc" stroke-width="1.3" stroke-linecap="round" pathLength="1" stroke-dasharray="1"/><g id="component-sensor-outlines" fill="none" stroke="#ef3434" stroke-width="2.2"></g></svg><p id="component-copy" style="position:absolute;margin:0;color:#d5e5ef;font:11px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;white-space:pre-line;text-shadow:0 1px 8px #061424aa"></p>';
  host.appendChild(componentCallout);
 }
 const step=componentSteps[index],w=host.clientWidth,h=host.clientHeight,font=w<360?10:w<=500?11:12,mobile=w<=500,text=$('component-copy');
 let title=index===1?'Cámaras y sensores\ncientíficos':step.title,body=step.body;
 if(index===2)body='Permite transportar instrumentos\ncientíficos y almacenar muestras';
 if(mobile){
  if(index===0){title='Sistema de\niluminación';body='400000 lúmenes,\nequivalentes a las\nluces altas de\n150 autos';}
  else if(index===1)title='Cámaras y sensores\ncientíficos';
  else body='Permite transportar instrumentos\ncientíficos y almacenar muestras';
 }
 const full=title+(body?'\n'+body:''),count=calmMotion?full.length:Math.floor(THREE.MathUtils.clamp((q-step.typeStart)/(step.typeEnd-step.typeStart),0,1)*(full.length+1));
 const key=index+':'+mobile+':'+count;
 if(text.dataset.key!==key){const shown=full.slice(0,count),heading=document.createElement('strong');heading.textContent=shown.slice(0,title.length);text.replaceChildren(heading,document.createTextNode(shown.slice(title.length)));text.dataset.key=key;}
 text.style.fontSize=font+'px';text.style.textAlign=index===2?'center':'left';
 const arrow=$('component-arrow'),draw=THREE.MathUtils.smootherstep(q,step.arrowStart,step.arrowEnd);
 let target,start;
 if(index===0){
  target=componentScreenPoint(-.44,.23,.33,true);const left=w*.60;
  text.style.left=left+'px';text.style.width=(w-left-18)+'px';text.style.top=(target.y-font*1.1)+'px';
  start={x:left-12,y:target.y};target.x+=mobile?3:6;
 }else if(index===1){
  target=componentScreenPoint(-.48,.04,-.22);
  let rovLeft=Infinity;
  for(const x of [-.409,.861])for(const y of [-.516,.514])for(const z of [-.455,.455])rovLeft=Math.min(rovLeft,componentScreenPoint(x,y,z).x);
  const textRight=Math.min(target.x-(mobile?32:52)-12,rovLeft-(mobile?34:40));
  const width=Math.min(18*font*.61,Math.max(96,textRight-18)),left=Math.max(18,textRight-width);
  text.style.left=left+'px';text.style.width=width+'px';text.style.top=(target.y-2*font*1.45*.5)+'px';
  start={x:left+width+12,y:target.y};
 }else{
  target=componentScreenPoint(-.05,-.516,0);let bottom=0;
  for(const x of [-.409,.861])for(const y of [-.516,.514])for(const z of [-.455,.455])bottom=Math.max(bottom,componentScreenPoint(x,y,z).y);
  const textTop=Math.min(h-7*font*1.45-20,bottom+76);
  const blockWidth=Math.min(w-36,32*font*.61);
  text.style.left=((w-blockWidth)*.5)+'px';text.style.width=blockWidth+'px';text.style.top=textTop+'px';
  target.y=bottom+8;start={x:target.x,y:textTop-14};
 }
 arrow.setAttribute('d',`M ${start.x} ${start.y} L ${target.x} ${target.y}`);arrow.setAttribute('stroke-dashoffset',String(1-draw));arrow.setAttribute('marker-end',draw>.995?'url(#component-arrow-tip)':'');arrow.style.opacity=draw>0?'1':'0';
 const outlines=$('component-sensor-outlines');
 if(index===1){
  const shapes=[];
  const indicatedSensor=[[-.48,.11,-.22],[-.48,.11,-.15],[-.48,.035,-.15],[-.48,-.035,-.19],[-.48,-.025,-.235],[-.48,.04,-.22]];
  shapes.push('<path stroke-width="2.6" d="M'+indicatedSensor.map(v=>{const p=componentScreenPoint(...v);return p.x+','+p.y;}).join(' L')+' Z"/>');
  const stack=[[-.45,.49,-.035],[-.45,.49,.035],[-.45,.36,.035],[-.45,.345,.048],[-.45,.29,.048],[-.45,.275,.035],[-.45,.20,.035],[-.45,.20,-.035]];
  shapes.push('<path d="M'+stack.map(v=>{const p=componentScreenPoint(...v);return p.x+','+p.y;}).join(' L')+' Z"/>');
  for(const [y,z,r] of [[.235,-.14,.029],[.235,.14,.029],[-.15,-.035,.023],[-.15,.035,.023]]){
   const points=[];for(let j=0;j<=32;j++){const a=j/32*Math.PI*2,p=componentScreenPoint(-.45,y+Math.cos(a)*r,z+Math.sin(a)*r);points.push(p.x+','+p.y);}shapes.push('<path d="M'+points.join(' L')+'"/>');
  }
  outlines.innerHTML=shapes.join('');outlines.style.opacity=String(draw);
 }else if(index===2){
  const box=[[-.36,-.265,.055],[-.36,-.265,.285],[-.36,-.44,.285],[-.36,-.44,.055]];
  outlines.innerHTML='<path d="M'+box.map(v=>{const p=componentScreenPoint(...v);return p.x+','+p.y;}).join(' L')+' Z"/>';
  outlines.style.opacity=String(draw);
 }else outlines.style.opacity='0';
 componentCallout.style.opacity=String(THREE.MathUtils.smoothstep(q,step.start,step.typeStart)*(1-THREE.MathUtils.smoothstep(q,step.fadeStart,step.end)));
}

let armsCallout;
const armsCopy='Brazos robóticos\nDos brazos articulados, con\nsiete grados de libertad\ncada uno, permiten manipular\nherramientas y recolectar\nmuestras del fondo marino.';
function updateArmsCallout(){
 if(!ready||!rovDimensionModel)return;
 const q=detailScrollProgress;
 if(q<1.17||q>1.30){if(armsCallout)armsCallout.style.opacity='0';return;}
 if(!armsCallout){
  armsCallout=document.createElement('p');armsCallout.id='robotic-arms-copy';
  Object.assign(armsCallout.style,{position:'absolute',margin:'0',zIndex:'5',pointerEvents:'none',color:'#d5e5ef',fontFamily:'ui-monospace,SFMono-Regular,Consolas,monospace',lineHeight:'1.45',whiteSpace:'pre-line',textAlign:'center',textShadow:'0 1px 8px #061424aa'});
  host.appendChild(armsCallout);
 }
 const w=host.clientWidth,h=host.clientHeight,font=w<360?10:w<=500?11:12,width=Math.min(w-36,32*font*.61);
 const count=calmMotion?armsCopy.length:Math.floor(THREE.MathUtils.clamp((q-1.174)/.031,0,1)*(armsCopy.length+1));
 if(armsCallout.dataset.count!==String(count)){
  const shown=armsCopy.slice(0,count),split=armsCopy.indexOf('\n'),heading=document.createElement('strong');heading.textContent=shown.slice(0,split);armsCallout.replaceChildren(heading,document.createTextNode(shown.slice(split)));armsCallout.dataset.count=String(count);
 }
 let bottom=0;
 for(const x of [-.409,.861])for(const y of [-.516,.514])for(const z of [-.455,.455])bottom=Math.max(bottom,componentScreenPoint(x,y,z).y);
 Object.assign(armsCallout.style,{left:((w-width)*.5)+'px',width:width+'px',top:Math.min(h-7*font*1.45-20,bottom+48)+'px',fontSize:font+'px',opacity:String(THREE.MathUtils.smoothstep(q,1.17,1.178)*(1-THREE.MathUtils.smoothstep(q,1.28,1.298)))});
}

const $=id=>document.getElementById(id),host=$('view');
const scene=new THREE.Scene();scene.background=null;const waterColor=new THREE.Color('#276f98');scene.fog=new THREE.FogExp2('#08263c',.008);
const camera=new THREE.PerspectiveCamera(44,host.clientWidth/host.clientHeight,.03,500);camera.position.set(36,12,48);
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(host.clientWidth,host.clientHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0x000000,0);host.prepend(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,-10,0);controls.enableDamping=true;controls.enabled=false;renderer.domElement.style.touchAction="pan-y";controls.maxDistance=150;controls.minDistance=3;controls.maxPolarAngle=Math.PI*.89;
scene.add(new THREE.HemisphereLight(0xa2e8f5,0x082031,1.8));const sun=new THREE.DirectionalLight(0xc3efff,2.3);sun.position.set(-30,35,18);scene.add(sun);
const oceanMaterial=new THREE.ShaderMaterial({
 uniforms:{time:{value:0}},transparent:true,side:THREE.DoubleSide,depthWrite:false,
 vertexShader:`uniform float time;varying vec3 worldPos;varying vec3 waveNormal;
 void main(){vec3 p=position;float x=p.x,z=-p.y;
 float a=x*.9+z*.32-time*.65,b=x*1.8-z*.8+time*.9,c=x*3.5+z*1.9-time*1.3;
 p.z=.075*sin(a)+.033*sin(b)+.012*sin(c);
 float dx=.0675*cos(a)+.0594*cos(b)+.042*cos(c);
 float dz=.024*cos(a)-.0264*cos(b)+.0228*cos(c);
 worldPos=(modelMatrix*vec4(p,1.)).xyz;waveNormal=normalize(vec3(-dx,1.,-dz));
 gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);}`,
 fragmentShader:`uniform float time;varying vec3 worldPos;varying vec3 waveNormal;
 void main(){vec3 n=normalize(waveNormal),v=normalize(cameraPosition-worldPos);
 float fresnel=pow(1.-abs(dot(n,v)),3.);
 vec3 light=normalize(vec3(-.5,1.,.45));float shine=pow(max(dot(reflect(-light,n),v),0.),80.);
 float ripples=sin(worldPos.x*3.5+worldPos.z*1.9-time*1.3)*.5+.5;
 vec3 color=mix(vec3(.015,.19,.30),vec3(.06,.48,.61),.35+fresnel*.65);
 color+=vec3(.13,.35,.42)*pow(ripples,14.)*.36+vec3(.75,.94,1.)*shine*.8;
 gl_FragColor=vec4(color,.42+fresnel*.26);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
const oceanGroup=new THREE.Group();oceanGroup.visible=false;const water=new THREE.Mesh(new THREE.PlaneGeometry(160,120,240,180),oceanMaterial);water.rotation.x=-Math.PI/2;water.position.z=-60;oceanGroup.add(water);
const edgeGeo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-80,0,0),new THREE.Vector3(80,0,0)]);const surfaceEdge=new THREE.Line(edgeGeo,new THREE.LineBasicMaterial({color:0x66cbdc,transparent:true,opacity:.4}));oceanGroup.add(surfaceEdge);
const cable=new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({length:32},()=>new THREE.Vector3())),new THREE.LineBasicMaterial({color:0xb8dae1,transparent:true,opacity:.75}));scene.add(cable);cable.frustumCulled=false;
const lamp=new THREE.SpotLight(0xc0f5f3,20,10,Math.PI/4,.6,1);
const orbitYaw=0,orbitPitch=0;let userYaw=0,lightsOn=true,lightStrength=0,routeYawTarget=0,rovHalfHeight=.55,rovRadius=.72;let surfaceMarker,frontLights,canyonHatching,canyonSearchLights,rovDimensionModel;let geographyData,referenceData,referenceAreaData,terrainBins;let terrain,rov,ship,grid,route=[],routeDepths=[],boatPos=new THREE.Vector3(),playing=false,progress=0,last=performance.now(),ready=false;const contourGroup=new THREE.Group();scene.add(contourGroup);contourGroup.visible=false;
function floats(b){return new Float32Array(Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer);}
function buildTerrainLookup(){
 const cells=64,p=grid.positions;grid.xmin=Infinity;grid.xmax=-Infinity;grid.zmin=Infinity;grid.zmax=-Infinity;
 for(let i=0;i<p.length;i+=3){grid.xmin=Math.min(grid.xmin,p[i]);grid.xmax=Math.max(grid.xmax,p[i]);grid.zmin=Math.min(grid.zmin,p[i+2]);grid.zmax=Math.max(grid.zmax,p[i+2]);}
 terrainBins={cells,bins:new Map()};
 const bin=(x,z)=>[Math.floor((x-grid.xmin)/(grid.xmax-grid.xmin)*cells),Math.floor((z-grid.zmin)/(grid.zmax-grid.zmin)*cells)];
 for(let row=0;row<grid.ny-1;row++)for(let col=0;col<grid.nx-1;col++){
  const a=row*grid.nx+col,b=a+1,c=a+grid.nx,d=c+1;
  for(const tri of [[a,c,b],[b,c,d]]){
   const xs=tri.map(i=>p[i*3]),zs=tri.map(i=>p[i*3+2]),lo=bin(Math.min(...xs),Math.min(...zs)),hi=bin(Math.max(...xs),Math.max(...zs));
   for(let z=lo[1];z<=hi[1];z++)for(let x=lo[0];x<=hi[0];x++){const key=x+','+z;if(!terrainBins.bins.has(key))terrainBins.bins.set(key,[]);terrainBins.bins.get(key).push(tri);}
  }
 }
}
function terrainSample(x,z){
 const p=grid.positions,cells=terrainBins.cells,key=Math.floor((x-grid.xmin)/(grid.xmax-grid.xmin)*cells)+','+Math.floor((z-grid.zmin)/(grid.zmax-grid.zmin)*cells);
 for(const [a,b,c] of terrainBins.bins.get(key)||[]){
  const ax=p[a*3],az=p[a*3+2],bx=p[b*3],bz=p[b*3+2],cx=p[c*3],cz=p[c*3+2];
  const den=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(den)<1e-10)continue;
  const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/den,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/den,t=1-u-v;
  if(u>=-1e-5&&v>=-1e-5&&t>=-1e-5)return {y:u*p[a*3+1]+v*p[b*3+1]+t*p[c*3+1],depth:u*geographyData.depths[a]+v*geographyData.depths[b]+t*geographyData.depths[c]};
 }
 let nearest=0,distance=Infinity;
 for(let i=0;i<p.length/3;i++){const d=(p[i*3]-x)**2+(p[i*3+2]-z)**2;if(d<distance){nearest=i;distance=d;}}
 return {y:p[nearest*3+1],depth:geographyData.depths[nearest]};
}
function height(x,z){return terrainSample(x,z).y;}
function buildContours(){const p=grid.positions;const segments=[];for(let depth=250;depth<=6000;depth+=250){const level=-40+(geographyData.depth_datum_m-depth)/geographyData.horizontal_m_per_unit*6;for(let y=0;y<grid.ny-1;y++)for(let x=0;x<grid.nx-1;x++){const ids=[y*grid.nx+x,y*grid.nx+x+1,(y+1)*grid.nx+x+1,(y+1)*grid.nx+x],pts=[];for(let k=0;k<4;k++){const a=ids[k]*3,b=ids[(k+1)%4]*3,ha=p[a+1],hb=p[b+1];if((ha<level)!==(hb<level)){const t=(level-ha)/(hb-ha);pts.push([THREE.MathUtils.lerp(p[a],p[b],t),level+.035,THREE.MathUtils.lerp(p[a+2],p[b+2],t)]);}}if(pts.length===2)segments.push(...pts[0],...pts[1]);else if(pts.length===4)segments.push(...pts[0],...pts[1],...pts[2],...pts[3]);}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(segments,3));contourGroup.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xa4d9df,transparent:true,opacity:.55})));}
try{
const [data,gltf,shipTex,deepRoute,geography,references,referenceArea]=await Promise.all([fetch('assets/terrain-calibrated.json').then(r=>{if(!r.ok)throw Error('No se pudo cargar el terreno');return r.json();}),new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('assets/rov.glb?v=sin-perdida-v33'),new THREE.TextureLoader().loadAsync('assets/falkor.png'),fetch('assets/route-calibrated.json').then(r=>{if(!r.ok)throw Error('No se pudo cargar el recorrido');return r.json();}),fetch('assets/geography.json').then(r=>r.json()),fetch('assets/canyon-references.json').then(r=>r.json()),fetch('assets/reference-area.json').then(r=>r.json())]);
geographyData=geography;referenceData=references;referenceAreaData=referenceArea;
const p=floats(data.positions);for(let i=1;i<p.length;i+=3)p[i]=p[i]*6-40;
grid={...data,positions:p,xmin:p[0],xmax:p[(data.nx-1)*3],zmin:p[2],zmax:p[(data.ny-1)*data.nx*3+2]};
buildTerrainLookup();
const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(p,3));geo.setAttribute('uv',new THREE.BufferAttribute(floats(data.uv),2));const idx=[];for(let y=0;y<data.ny-1;y++)for(let x=0;x<data.nx-1;x++){const a=y*data.nx+x,b=a+1,c=a+data.nx,e=c+1;idx.push(a,c,b,b,c,e);}geo.setIndex(idx);geo.computeVertexNormals();
const texture=await new THREE.TextureLoader().loadAsync('assets/terrain.jpg');texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=renderer.capabilities.getMaxAnisotropy();terrain=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:texture,color:0x6cbbce,roughness:1,metalness:0,side:THREE.DoubleSide}));scene.add(terrain);
// Rayado ilustrativo de depresiones locales; no delimita cañones oficialmente.
const valley=new Float32Array(data.nx*data.ny);
for(let row=5;row<data.ny-5;row++)for(let col=5;col<data.nx-5;col++){
 const i=row*data.nx+col,h=p[i*3+1];let dip=0;
 for(const [dx,dz] of [[4,0],[0,4],[3,3],[3,-3]]){
  const a=((row+dz)*data.nx+col+dx)*3+1,b=((row-dz)*data.nx+col-dx)*3+1;
  dip=Math.max(dip,Math.min(p[a],p[b])-h);
 }
 const latitude=geographyData.latitude[i],longitude=geographyData.longitude[i];
 valley[i]=(latitude>-46&&latitude<-42.6&&longitude>-59.5&&longitude<-56.2)?THREE.MathUtils.smoothstep(dip,.005,.032):0;
}
geo.setAttribute('valley',new THREE.BufferAttribute(valley,1));
const hatchMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
 uniforms:{opacity:{value:0}},
 vertexShader:`attribute float valley;varying float valleyMask;varying vec2 hatchPosition;void main(){valleyMask=valley;hatchPosition=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform float opacity;varying float valleyMask;varying vec2 hatchPosition;void main(){float stripe=abs(fract((hatchPosition.x+hatchPosition.y)*1.7)-.5);float aa=fwidth(stripe);float ink=1.-smoothstep(.11-aa,.11+aa,stripe);float alpha=ink*smoothstep(.06,.5,valleyMask)*opacity;if(alpha<.002)discard;gl_FragColor=vec4(1.,.22,.17,alpha);}`});
canyonHatching=new THREE.Mesh(geo,hatchMaterial);canyonHatching.renderOrder=2;scene.add(canyonHatching);
buildContours();terrain.material.transparent=true;terrain.material.opacity=0;
// Illustrative path to a deeper sector; reference depths sampled from GEBCO.
for(const point of deepRoute.points){route.push(new THREE.Vector3(point.x,point.y+1.5,point.z));routeDepths.push(point.depth_m);}
boatPos.set(route[0].x,0,route[0].z);oceanGroup.position.copy(boatPos);shipTex.colorSpace=THREE.SRGBColorSpace;ship=new THREE.Sprite(new THREE.SpriteMaterial({map:shipTex,transparent:true,alphaTest:.05,depthWrite:false}));ship.material.color.set(0x9fadc0);ship.material.fog=false;ship.renderOrder=3;ship.material.depthTest=false;ship.scale.set(15,5,1);ship.position.copy(boatPos).add(new THREE.Vector3(0,2.1,0));scene.add(ship);const surfaceCanvas=document.createElement('canvas');surfaceCanvas.width=512;surfaceCanvas.height=32;const ctx=surfaceCanvas.getContext('2d');const glow=ctx.createLinearGradient(0,0,0,32);glow.addColorStop(0,'rgba(110,220,250,0)');glow.addColorStop(.43,'rgba(110,220,250,.12)');glow.addColorStop(.5,'rgba(195,247,255,.9)');glow.addColorStop(.57,'rgba(110,220,250,.12)');glow.addColorStop(1,'rgba(110,220,250,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,512,32);const surfaceTexture=new THREE.CanvasTexture(surfaceCanvas);surfaceMarker=new THREE.Sprite(new THREE.SpriteMaterial({map:surfaceTexture,transparent:true,depthWrite:false,depthTest:false}));surfaceMarker.scale.set(30,.35,1);surfaceMarker.renderOrder=2;surfaceMarker.position.copy(boatPos);surfaceMarker.visible=false;scene.add(surfaceMarker);
rov=new THREE.Group();const obj=gltf.scene;rovDimensionModel=obj;obj.traverse(part=>{if(!part.isMesh)return;for(const material of (Array.isArray(part.material)?part.material:[part.material])){material.fog=false;material.opacity=1;if(material.isMeshStandardMaterial){material.metalness=0;material.roughness=.8;if(material.map){material.emissive.set(0xffffff);material.emissiveMap=material.map;material.emissiveIntensity=.4;}else{material.emissive.copy(material.color);material.emissiveIntensity=.12;}}material.needsUpdate=true;}});if(!obj.getObjectByName('SUBASTIAN_lateral_01'))paintRovName(obj);bindRovJoints(obj);const box=new THREE.Box3().setFromObject(obj),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),scale=1.45/Math.max(size.x,size.y,size.z);rovHalfHeight=size.y*scale*.5;rovRadius=Math.hypot(size.x,size.z)*scale*.5;obj.position.sub(center);const inner=new THREE.Group();inner.add(obj);inner.scale.setScalar(scale);rov.add(inner);scene.add(rov);
// The Meshy vehicle faces local -X. Four fixtures sit across its front bar.
frontLights=new THREE.Group();frontLights.scale.setScalar(1/scale);inner.add(frontLights);
const beamMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
 uniforms:{glow:{value:1}},
 vertexShader:`varying vec2 beamUV;varying vec3 beamN;varying vec3 beamView;void main(){beamUV=uv;vec4 mv=modelViewMatrix*vec4(position,1.);beamN=normalize(normalMatrix*normal);beamView=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`uniform float glow;varying vec2 beamUV;varying vec3 beamN;varying vec3 beamView;void main(){float face=abs(dot(normalize(beamN),normalize(beamView)));float plume=pow(max(0.,sin(beamUV.y*3.14159)),.45);float alpha=.075*pow(1.-beamUV.y,1.8)*pow(face,2.)*plume*glow;gl_FragColor=vec4(.24,.85,.94,alpha);}`});
const lensCanvas=document.createElement('canvas');lensCanvas.width=lensCanvas.height=64;
const lensContext=lensCanvas.getContext('2d'),lensGradient=lensContext.createRadialGradient(32,32,0,32,32,32);
lensGradient.addColorStop(0,'rgba(235,252,255,.95)');lensGradient.addColorStop(.16,'rgba(180,234,255,.65)');lensGradient.addColorStop(.5,'rgba(130,213,255,.13)');lensGradient.addColorStop(1,'rgba(100,190,255,0)');lensContext.fillStyle=lensGradient;lensContext.fillRect(0,0,64,64);
const lensTexture=new THREE.CanvasTexture(lensCanvas);
const lightDirection=new THREE.Vector3(-1,-.10,0).normalize();
for(const z of [-.33,-.13,.13,.33]){
 const origin=new THREE.Vector3(-.44,.23,z);
 const frontLamp=new THREE.SpotLight(0xbceaff,6,7,.31,.8,1.2);frontLamp.position.copy(origin);frontLamp.target.position.copy(origin).addScaledVector(lightDirection,5);frontLights.add(frontLamp,frontLamp.target);
 const lens=new THREE.Mesh(new THREE.SphereGeometry(.022,12,8),new THREE.MeshBasicMaterial({color:0xe6faff,transparent:true,opacity:0,toneMapped:false}));lens.position.copy(origin);lens.userData.frontFixture=true;frontLights.add(lens);
 const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:lensTexture,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));halo.position.copy(origin).addScaledVector(lightDirection,.025);halo.scale.set(.16,.16,1);halo.userData.frontFixture=true;halo.userData.lampHalo=true;frontLights.add(halo);

 const beam=new THREE.Mesh(new THREE.CylinderGeometry(.95,.023,3.8,48,1,true),beamMaterial);beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),lightDirection);beam.position.copy(origin).addScaledVector(lightDirection,1.9);frontLights.add(beam);
}

// Haz de búsqueda ligado al avance de cada trazado geográfico.
canyonSearchLights=Array.from({length:1},()=>{
 const spot=new THREE.SpotLight(0xbcefff,0,150,.11,.85,0);spot.castShadow=false;
 const material=beamMaterial.clone();material.uniforms.glow.value=0;
 const beam=new THREE.Mesh(new THREE.CylinderGeometry(1,.02,1,32,1,true),material);
 beam.visible=false;beam.frustumCulled=false;beam.renderOrder=1;
 scene.add(spot,spot.target,beam);return {spot,beam};
});

const pathGeo=new THREE.BufferGeometry().setFromPoints(route);const path=new THREE.Line(pathGeo,new THREE.LineDashedMaterial({color:0x83d5bc,dashSize:.2,gapSize:.2,transparent:true,opacity:.35}));path.computeLineDistances();scene.add(path);
camera.position.copy(boatPos).add(new THREE.Vector3(29,13,52));controls.target.copy(boatPos).add(new THREE.Vector3(0,-2,0));camera.lookAt(controls.target);ready=true;$('loading').classList.add('hidden');['play','restart','progress'].forEach(id=>$(id).disabled=false);updatePosition();
}catch(e){$('loading').innerHTML='<strong>No se pudo cargar la escena</strong><span>Comprobá tu conexión y recargá la página.</span>';console.error(e);}
function positionAt(t){
 const first=route[0],inspectionY=-14;
 const ease=q=>{q=THREE.MathUtils.clamp(q,0,1);return q*q*(3-2*q);};
 if(t<.24)return new THREE.Vector3(first.x,THREE.MathUtils.lerp(-.6,inspectionY,ease(t/.24)),first.z);
 // A dedicated close-up chapter: scroll moves the camera, not the depth.
 if(t<.64)return new THREE.Vector3(first.x,inspectionY,first.z);
 if(t<.82)return new THREE.Vector3(first.x,THREE.MathUtils.lerp(inspectionY,first.y+3,ease((t-.64)/.18)),first.z);
 if(t<.91)return new THREE.Vector3(first.x,THREE.MathUtils.lerp(first.y+3,first.y,ease((t-.82)/.06)),first.z);
 const f=THREE.MathUtils.clamp((t-.91)/.07,0,1)*(route.length-1),i=Math.min(route.length-2,Math.floor(f));
 const point=route[i].clone().lerp(route[i+1],f-i);const clearance=THREE.MathUtils.lerp(1.5,.32,THREE.MathUtils.smoothstep(t,.91,.98));point.y=height(point.x,point.z)+clearance;return point;
}

function keepRovAboveTerrain(point,modelScale=1){
 if(progress<.80)return point;
 let floor=height(point.x,point.z);
 const radius=rovRadius*modelScale;
 for(let i=0;i<12;i++){const angle=i*Math.PI/6;floor=Math.max(floor,height(point.x+Math.cos(angle)*radius,point.z+Math.sin(angle)*radius));}
 point.y=Math.max(point.y,floor+rovHalfHeight*modelScale+.16);
 return point;
}
// The opening view uses the ship (110.6 m, displayed at 15 scene units)
// as its scale reference. The close-up changes magnification, not depth.
function depthAt(t){
 const first=route[0],arrivalDepth=routeDepths[0]-50;
 if(t<.64){
  return Math.max(0,(-positionAt(t).y-.6)*openingMetersPerUnit);
 }
 if(t<.91){
  const fraction=THREE.MathUtils.clamp((-14-positionAt(t).y)/(-14-first.y),0,1);
  return THREE.MathUtils.lerp(inspectionDepthMeters,arrivalDepth,fraction);
 }
 const f=THREE.MathUtils.clamp((t-.91)/.07,0,1)*(routeDepths.length-1);
 const i=Math.min(routeDepths.length-2,Math.floor(f));
 return THREE.MathUtils.lerp(routeDepths[i],routeDepths[i+1],f-i)-50;
}
const depthNumberFormat=new Intl.NumberFormat('es-AR',{useGrouping:false,maximumFractionDigits:0});
let shownDepthMeters=0,lastDepthInteger=-1;
function updateDepthCounter(dt){
 const target=Math.min(4500,Math.max(0,depthAt(progress)));
 // El contador recorre metros enteros y acompaña el movimiento con una breve transición.
 if(progress===0||calmMotion)shownDepthMeters=target;
 else shownDepthMeters+=(target-shownDepthMeters)*(1-Math.exp(-dt*14));
 if(Math.abs(target-shownDepthMeters)<.04)shownDepthMeters=target;
 const meters=Math.round(shownDepthMeters);
 if(meters!==lastDepthInteger){$('depth-value').textContent=depthNumberFormat.format(meters)+' m';lastDepthInteger=meters;}
}
function updatePosition(){if(!ready)return;const p=keepRovAboveTerrain(positionAt(progress),rov.scale.x);rov.position.copy(p);
if(progress>.91){const before=positionAt(Math.max(.91,Math.min(.972,progress-.008))),after=positionAt(Math.min(.9799,progress+.008));const dx=after.x-before.x,dz=after.z-before.z;if(dx*dx+dz*dz>1e-8)routeYawTarget=Math.atan2(dx,dz)+Math.PI/2;}else{routeYawTarget=0;}const a=boatPos.clone().add(new THREE.Vector3(0,.1+openingSurfaceLift(progress),0)),b=p.clone().add(new THREE.Vector3(0,rovHalfHeight*rov.scale.x,0));const points=[];for(let i=0;i<32;i++){const t=i/31,v=a.clone().lerp(b,t);v.x+=Math.sin(t*Math.PI)*Math.min(1,(a.y-b.y)*.05);points.push(v);}cable.geometry.setFromPoints(points);lamp.position.copy(p).add(new THREE.Vector3(0,.1,.3));lamp.target.position.copy(p).add(new THREE.Vector3(0,-2,1));$('percent').textContent=Math.round(progress*100)+' %';$('progress').value=Math.round(progress*1000);$('phase').textContent=progress===0?'En superficie':progress<.58?'Descendiendo':progress<.65?'Llegada al fondo':progress<1?'Dentro del canal':'Recorrido completo';}
$('play').onclick=()=>{if(progress>=1)progress=0;playing=!playing;$('play').textContent=playing?'Pausar':progress===0?'Iniciar descenso':'Continuar';};$('restart').onclick=()=>{playing=false;progress=0;updatePosition();$('play').textContent='Iniciar descenso';};$('progress').oninput=e=>{playing=false;progress=Number(e.target.value)/1000;updatePosition();$('play').textContent=progress===0?'Iniciar descenso':'Continuar';};$('contours').onchange=e=>contourGroup.visible=e.target.checked;$('overview').onclick=()=>{$('follow').checked=false;camera.position.set(36,12,48);controls.target.set(0,-10,0);};controls.addEventListener('start',()=>{$('follow').checked=false;});
const cameraGoal=new THREE.Vector3(),targetGoal=new THREE.Vector3();
const terrainCenter=new THREE.Vector3(0,-40,0);
const canyonSystemAnchors=[];
// Burbujas decorativas: nacen al avanzar el descenso y siguen subiendo al parar.
const bubbleCount=88,bubblePositions=new Float32Array(bubbleCount*3),bubbleAlpha=new Float32Array(bubbleCount),bubbleSizes=new Float32Array(bubbleCount);
const bubbleParticles=Array.from({length:bubbleCount},()=>({life:0,maxLife:2,speed:.4,driftX:0,driftZ:0}));
const bubbleGeometry=new THREE.BufferGeometry();bubbleGeometry.setAttribute('position',new THREE.BufferAttribute(bubblePositions,3));bubbleGeometry.setAttribute('bubbleAlpha',new THREE.BufferAttribute(bubbleAlpha,1));bubbleGeometry.setAttribute('bubbleSize',new THREE.BufferAttribute(bubbleSizes,1));
const bubbleMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pixelRatio:{value:renderer.getPixelRatio()}},
 vertexShader:`attribute float bubbleAlpha;attribute float bubbleSize;varying float alpha;uniform float pixelRatio;void main(){alpha=bubbleAlpha;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=bubbleSize*pixelRatio;gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`varying float alpha;void main(){vec2 p=gl_PointCoord-.5;float r=length(p);if(r>.49)discard;float ring=smoothstep(.29,.39,r)*(1.-smoothstep(.39,.49,r));float shine=exp(-length(p-vec2(-.17,.19))*20.);gl_FragColor=vec4(.69,.88,1.,alpha*(ring*.48+shine*.30));}`});
const bubbles=new THREE.Points(bubbleGeometry,bubbleMaterial);bubbles.frustumCulled=false;scene.add(bubbles);
// Partículas suspendidas: la luz frontal revela suavemente las que cruza.
const marineCount=260,marinePositions=new Float32Array(marineCount*3),marineSizes=new Float32Array(marineCount);
for(let i=0;i<marineCount;i++){marinePositions[i*3]=(Math.random()-.5)*12;marinePositions[i*3+1]=(Math.random()-.5)*9;marinePositions[i*3+2]=(Math.random()-.5)*12;marineSizes[i]=.7+Math.random()*1.8;}
const marineGeometry=new THREE.BufferGeometry();marineGeometry.setAttribute('position',new THREE.BufferAttribute(marinePositions,3));marineGeometry.setAttribute('particleSize',new THREE.BufferAttribute(marineSizes,1));
const marineMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{time:{value:0},lightOrigin:{value:new THREE.Vector3()},lightForward:{value:new THREE.Vector3(-1,0,0)},strength:{value:0},pixelRatio:{value:renderer.getPixelRatio()}},
 vertexShader:`attribute float particleSize;uniform float time;uniform float pixelRatio;uniform vec3 lightOrigin;uniform vec3 lightForward;uniform float strength;varying float brightness;void main(){vec3 p=position;p.x+=sin(time*.18+position.y)*.12;p.y+=sin(time*.13+position.z)*.16;vec4 world=modelMatrix*vec4(p,1.);vec3 ray=world.xyz-lightOrigin;float d=length(ray);float cone=smoothstep(.88,.98,dot(normalize(ray),lightForward));brightness=.035+cone*exp(-d*.27)*strength*.7;vec4 mv=viewMatrix*world;gl_PointSize=clamp(particleSize*pixelRatio*7./max(3.,-mv.z),.7,4.);gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`varying float brightness;void main(){float r=length(gl_PointCoord-.5);float a=1.-smoothstep(.06,.5,r);gl_FragColor=vec4(.65,.9,1.,a*brightness);}`});
const marineParticles=new THREE.Points(marineGeometry,marineMaterial);marineParticles.frustumCulled=false;scene.add(marineParticles);
let bubblePreviousProgress=0,bubbleEmitUntil=0,bubbleEmission=0,bubblePreviousYaw=null;
let armBubbleEmission=0,armBubbleSource=0;
const armBubbleOrigin=new THREE.Vector3();
function updateRovBubbles(dt,now){
 const descending=progress>.015&&(progress<.24||(progress>.64&&progress<.98));
 if(descending&&progress>bubblePreviousProgress+.00001){bubbleEmitUntil=now+350;bubbleEmission+=Math.min(4,Math.max(2,(progress-bubblePreviousProgress)*180));}
 bubblePreviousProgress=progress;
 const inspecting=progress>=.24&&progress<=.64;
 const yaw=rov.rotation.y+(rov.children[0]?.rotation.y||0);
 const yawChange=bubblePreviousYaw===null?0:Math.abs(THREE.MathUtils.euclideanModulo(yaw-bubblePreviousYaw+Math.PI,Math.PI*2)-Math.PI);
 bubblePreviousYaw=yaw;
 const turning=inspecting&&yawChange/Math.max(dt,.001)>.045;
 if(turning)bubbleEmitUntil=now+180;
 const movingJoints=[];
 for(const joint of rovJoints){
  const previous=joint.bubblePrevious||(joint.bubblePrevious=joint.part.quaternion.clone());
  const speed=previous.angleTo(joint.part.quaternion)/Math.max(dt,.001);
  previous.copy(joint.part.quaternion);
  if(inspecting&&!calmMotion&&speed>.025)movingJoints.push(joint);
 }
 armBubbleEmission=movingJoints.length?Math.min(4,armBubbleEmission+dt*22):0;
 const emitting=(descending||inspecting)&&now<bubbleEmitUntil&&!calmMotion;
 bubbleEmission=emitting?Math.min(4,bubbleEmission+dt*15):0;
 for(let i=0;i<bubbleCount;i++){
  const bubble=bubbleParticles[i],j=i*3;
  if(bubble.life<=0&&(bubbleEmission>=1||armBubbleEmission>=1)){
   const fromArm=armBubbleEmission>=1&&movingJoints.length>0;
   bubble.maxLife=fromArm?1.8+Math.random():2.3+Math.random()*1.4;bubble.life=bubble.maxLife;
   bubble.speed=fromArm?.32+Math.random()*.28:.8+Math.random()*.65;
   bubble.driftX=(Math.random()-.5)*(fromArm?.16:.35);bubble.driftZ=(Math.random()-.5)*(fromArm?.16:.35);
   if(fromArm){
    armBubbleEmission-=1;
    const joint=movingJoints[armBubbleSource++%movingJoints.length];
    armBubbleOrigin.set(-.07,joint.part.name.startsWith('Antebrazo')?-.04:.10,0);
    joint.part.localToWorld(armBubbleOrigin);
    bubblePositions[j]=armBubbleOrigin.x+(Math.random()-.5)*.065;
    bubblePositions[j+1]=armBubbleOrigin.y+Math.random()*.045;
    bubblePositions[j+2]=armBubbleOrigin.z+(Math.random()-.5)*.065;
   }else{
    bubbleEmission-=1;
    bubblePositions[j]=rov.position.x+(Math.random()-.5)*.65*rov.scale.x;bubblePositions[j+1]=rov.position.y+rovHalfHeight*rov.scale.x+Math.random()*.55;bubblePositions[j+2]=rov.position.z+(Math.random()-.5)*.5*rov.scale.x;
   }
   bubbleSizes[i]=fromArm?4+Math.random()*3:(inspecting?3.5:2.8)+Math.random()*(inspecting?3.5:2.6);
  }
  if(bubble.life>0){bubble.life=Math.max(0,bubble.life-dt);bubblePositions[j]+=bubble.driftX*dt;bubblePositions[j+1]+=bubble.speed*dt;bubblePositions[j+2]+=bubble.driftZ*dt;const age=1-bubble.life/bubble.maxLife;bubbleAlpha[i]=Math.sin(age*Math.PI)*.85+.2*(1-age);}else bubbleAlpha[i]=0;
 }
 bubbles.visible=progress<1&&bubbleParticles.some(b=>b.life>0);
 bubbleGeometry.attributes.position.needsUpdate=true;bubbleGeometry.attributes.bubbleAlpha.needsUpdate=true;bubbleGeometry.attributes.bubbleSize.needsUpdate=true;
}

let rovInViewport=true;
new IntersectionObserver(entries=>{rovInViewport=entries[0].isIntersecting;}).observe(host);
function animate(now){
 requestAnimationFrame(animate);const dt=Number.isFinite(now-last)?Math.max(0,Math.min((now-last)/1000,.05)):0;last=now;
 if(!rovInViewport||document.hidden)return;
 if(ship){ship.position.y=2.1+openingSurfaceLift(progress)+Math.sin(now*.00065)*.035;const surfaceFade=1-THREE.MathUtils.smoothstep(progress,.075,.085);ship.material.opacity=1;ship.visible=surfaceFade>.005;}
 if(ready){
  if(!camera.position.toArray().every(Number.isFinite)){camera.position.copy(rov.position).add(new THREE.Vector3(4,2,7));controls.target.copy(rov.position);}
  updateDepthCounter(dt);
  const inspectionScale=THREE.MathUtils.smoothstep(progress,.19,.28)*(1-THREE.MathUtils.smoothstep(progress,.59,.64));
  const mobileCanyonFocus=host.clientWidth<=500?THREE.MathUtils.smoothstep(progress,.94,.98)*(1-THREE.MathUtils.smootherstep(progress,1.015,1.085)):0;
  const readingAmount=openingReadingAmount(progress);
  const displayScale=THREE.MathUtils.lerp(THREE.MathUtils.lerp(.55,1.8,readingAmount),1,inspectionScale);
  rov.scale.setScalar(displayScale);
  rov.position.copy(keepRovAboveTerrain(positionAt(progress),displayScale));
  const cablePositions=cable.geometry.attributes.position;
  if(cablePositions){cablePositions.setXYZ(cablePositions.count-1,rov.position.x,rov.position.y+rovHalfHeight*displayScale,rov.position.z);cablePositions.needsUpdate=true;}
  const close=THREE.MathUtils.smoothstep(progress,.19,.28)*(1-THREE.MathUtils.smoothstep(progress,.59,.64));
  const reveal=THREE.MathUtils.smoothstep(progress,.63,.77);
  const general=THREE.MathUtils.smoothstep(progress,.65,.80)*(1-THREE.MathUtils.smoothstep(progress,.86,.94));
  terrain.material.opacity=reveal;terrain.visible=reveal>.005;
  const hatchStage=THREE.MathUtils.smoothstep(progress,.79,.845)*(1-THREE.MathUtils.smoothstep(progress,.91,.95));
  const hatchPulse=progress>=.78?1:(calmMotion?.6:(.25+.75*Math.pow(.5+.5*Math.sin(now*.0011),1.3)));
  canyonHatching.material.uniforms.opacity.value=.78*hatchStage*hatchPulse;
  canyonHatching.visible=hatchStage>.005;
  contourGroup.visible=reveal>.02;
  contourGroup.children.forEach(line=>line.material.opacity=.55*reveal);
  const fitClose=Math.max(1.8,1.45/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov)/2)*Math.min(camera.aspect,1.1)*.78));
  const comparison=THREE.MathUtils.smootherstep(progress,.425,.455)*(1-THREE.MathUtils.smootherstep(progress,.575,.595));
  const travelDistance=THREE.MathUtils.lerp(52,10,THREE.MathUtils.smoothstep(progress,.91,.98));const distance=(progress<.34?travelDistance*Math.pow(fitClose/travelDistance,close):THREE.MathUtils.lerp(travelDistance,fitClose,close))*(1-comparison*(host.clientWidth<=500?.02:.10));
  targetGoal.copy(rov.position);targetGoal.y+=close>.2?.05:.6;
  const offset=new THREE.Vector3(distance*.55,THREE.MathUtils.lerp(distance*(.23+orbitPitch),distance*.035,close),distance);
  if(progress>=.64)offset.applyAxisAngle(new THREE.Vector3(0,1,0),orbitYaw);
  cameraGoal.copy(rov.position).add(offset);
  if(comparison>0){
   const right=new THREE.Vector3(offset.z,0,-offset.x).normalize();
   const shift=2*offset.length()*Math.tan(THREE.MathUtils.degToRad(camera.fov)*.5)*camera.aspect*(host.clientWidth<360?.05:.08)*comparison;
   cameraGoal.addScaledVector(right,shift);targetGoal.addScaledVector(right,shift);
  }
  const overviewScale=Math.max(1,.88/camera.aspect);
  const overviewOffset=new THREE.Vector3(24,34+orbitPitch*25,42).multiplyScalar(overviewScale).applyAxisAngle(new THREE.Vector3(0,1,0),orbitYaw);
  cameraGoal.lerp(terrainCenter.clone().add(overviewOffset),general);
  targetGoal.lerp(terrainCenter,general);
  if(progress>=.59){const descentView=THREE.MathUtils.smoothstep(progress,.64,.80);cameraGoal.y=THREE.MathUtils.lerp(-11.8,-24,descentView)+orbitPitch*12;if(progress>.91)cameraGoal.y=THREE.MathUtils.lerp(-24,rov.position.y+4,THREE.MathUtils.smoothstep(progress,.91,.98))+orbitPitch*12;}
  const foamView=foamViewAmount();
  if(foamView>0){
   const upperOffset=new THREE.Vector3(offset.x*.8,distance*.85,offset.z*.8).multiplyScalar(.66);
   const right=new THREE.Vector3(upperOffset.z,0,-upperOffset.x).normalize();
   const shift=2*upperOffset.length()*Math.tan(THREE.MathUtils.degToRad(camera.fov)*.5)*camera.aspect*.12;
   cameraGoal.lerp(rov.position.clone().add(upperOffset).addScaledVector(right,shift),foamView);
   targetGoal.lerp(rov.position.clone().add(new THREE.Vector3(0,.08,0)).addScaledVector(right,shift),foamView);
  }
  // Después de la espuma recupera la vista nivelada de la presentación.
  const levelTour=THREE.MathUtils.smootherstep(storyScrollProgress,.835,.86)*(1-THREE.MathUtils.smootherstep(storyScrollProgress,1.17,1.21));
  if(levelTour>0){
   cameraGoal.lerp(rov.position.clone().add(offset),levelTour);
   targetGoal.lerp(rov.position.clone().add(new THREE.Vector3(0,.05,0)),levelTour);
  }
  const thrusterTop=THREE.MathUtils.smootherstep(storyScrollProgress,.987,1.012)*(1-THREE.MathUtils.smootherstep(storyScrollProgress,1.045,1.065));
  if(thrusterTop>0){
   const overhead=new THREE.Vector3(offset.x*.015,distance*1.12,offset.z*.015);
   cameraGoal.lerp(rov.position.clone().add(overhead),thrusterTop);
   targetGoal.lerp(rov.position.clone(),thrusterTop);
  }
  // Las tres fichas nuevas mantienen el ROV frontal y dejan espacio al texto.
  const armsView=THREE.MathUtils.smootherstep(detailScrollProgress,1.16,1.18)*(1-THREE.MathUtils.smootherstep(detailScrollProgress,1.28,1.30));
  const detailView=THREE.MathUtils.smootherstep(detailScrollProgress,.855,.873)*(1-THREE.MathUtils.smootherstep(detailScrollProgress,1.15,1.17));
  if(detailView>0){
   const detailOffset=offset.clone().multiplyScalar(.90),right=new THREE.Vector3(offset.z,0,-offset.x).normalize();
   const lightPan=.20*THREE.MathUtils.smootherstep(detailScrollProgress,.86,.875)*(1-THREE.MathUtils.smootherstep(detailScrollProgress,.96,.98));
   const sensorPan=-.18*THREE.MathUtils.smootherstep(detailScrollProgress,.97,.985)*(1-THREE.MathUtils.smootherstep(detailScrollProgress,1.045,1.065));
   const shift=2*detailOffset.length()*Math.tan(THREE.MathUtils.degToRad(camera.fov)*.5)*camera.aspect*(lightPan+sensorPan);
   cameraGoal.lerp(rov.position.clone().add(detailOffset).addScaledVector(right,shift),detailView);
   targetGoal.lerp(rov.position.clone().add(new THREE.Vector3(0,.05,0)).addScaledVector(right,shift),detailView);
  }
  if(armsView>0){
   cameraGoal.lerp(rov.position.clone().add(offset.clone().multiplyScalar(.86)),armsView);
   targetGoal.lerp(rov.position.clone().add(new THREE.Vector3(0,.05,0)),armsView);
  }
  // Tras la llegada, vuelve a encuadrar todo el terreno antes del fundido.
  const mobileLayout=host.clientWidth<=500;
  const finalOverview=THREE.MathUtils.smoothstep(progress,mobileLayout?1.015:.99,mobileLayout?1.085:1.075);
  const finalDistance=40/Math.sin(THREE.MathUtils.degToRad(camera.fov)*.5)*Math.max(1,1/camera.aspect)*1.05;
  const finalOffset=new THREE.Vector3(0,.85,1).normalize().multiplyScalar(finalDistance).applyAxisAngle(new THREE.Vector3(0,1,0),orbitYaw);
  cameraGoal.lerp(terrainCenter.clone().add(finalOffset),finalOverview);
  targetGoal.lerp(terrainCenter,finalOverview);
  // En móvil conservamos la misma distancia cercana del recorrido de escritorio.
  // No calculamos una distancia para abarcar el relieve ni todos los trazados.
  if(mobileCanyonFocus>0){
   const closeOffset=new THREE.Vector3(5.5,5.5,10).applyAxisAngle(new THREE.Vector3(0,1,0),orbitYaw);
   const direction=closeOffset.clone().normalize(),right=new THREE.Vector3(direction.z,0,-direction.x).normalize();
   const up=new THREE.Vector3().crossVectors(direction,right).normalize();
   const shift=closeOffset.length()*Math.tan(THREE.MathUtils.degToRad(camera.fov)*.5)*.25;
   const focusTarget=rov.position.clone().addScaledVector(up,-shift);
   cameraGoal.lerp(focusTarget.clone().add(closeOffset),mobileCanyonFocus);
   targetGoal.lerp(focusTarget,mobileCanyonFocus);
  }
  // El ROV conserva el tamaño reducido en la vista general.
  cable.material.opacity=THREE.MathUtils.lerp(.75,.95,finalOverview)*(progress>=.69?1:1-THREE.MathUtils.smoothstep(storyScrollProgress,1.06,1.07));
  const darkening=THREE.MathUtils.smoothstep(progress,1.13,1.22);
  terrain.material.color.set(0x6cbbce).lerp(new THREE.Color(0x24425d),darkening*.7);
  contourGroup.children.forEach(line=>line.material.opacity=.55*reveal*(1-darkening*.55));
  // Durante la lectura el ROV pequeño desciende por delante de los párrafos.
  if(readingAmount>0){
   const readingProgress=THREE.MathUtils.clamp((progress-.08)/.145,0,1);
   const viewDirection=cameraGoal.clone().sub(targetGoal),viewDistance=viewDirection.length();
   const right=new THREE.Vector3(viewDirection.z,0,-viewDirection.x).normalize();
   const up=new THREE.Vector3().crossVectors(viewDirection,right).normalize();
   const shift=2*viewDistance*Math.tan(THREE.MathUtils.degToRad(camera.fov)*.5)*(.28*readingProgress)*readingAmount*(1-THREE.MathUtils.smoothstep(progress,.19,.28));
   cameraGoal.addScaledVector(up,shift);targetGoal.addScaledVector(up,shift);
  }
  // En pantallas anchas conserva la cobertura horizontal de la plataforma,
  // acercando la cámara al relieve original, sin estirar la geografía.
  const wideTerrainCover=host.clientWidth>800?THREE.MathUtils.smootherstep(progress,.64,.74)*(1-THREE.MathUtils.smootherstep(progress,1.015,1.09)):0;
  if(wideTerrainCover>0){
   const coverageDistance=THREE.MathUtils.lerp(1,800/host.clientWidth,wideTerrainCover);
   cameraGoal.sub(targetGoal).multiplyScalar(coverageDistance).add(targetGoal);
  }
  const smooth=1-Math.exp(-dt*4);camera.position.lerp(cameraGoal,smooth);controls.target.lerp(targetGoal,smooth);
  camera.lookAt(controls.target);
  // Sigue el rumbo por el arco más corto y conserva la orientación al detenerse.
  const routeTurn=THREE.MathUtils.euclideanModulo(routeYawTarget-rov.rotation.y+Math.PI,Math.PI*2)-Math.PI;
  rov.rotation.y+=THREE.MathUtils.clamp(routeTurn*(1-Math.exp(-dt*1.8)),-dt*.55,dt*.55);
  const vehicle=rov.children[0];
  const inspecting=progress>=.24&&progress<=.64;
  const canyonSweep=canyonLightSweep(now);
  // Un único gesto de base y codo, ligado al scroll de la ficha de brazos.
  const armsPhase=THREE.MathUtils.clamp((detailScrollProgress-1.183)/.09,0,1);
  updateRovJoints(armsView>0?.34+armsPhase*.20:0);
  if(vehicle){
   if(!Number.isFinite(vehicle.rotation.y))vehicle.rotation.y=0;
   const tourTurn=storyScrollProgress<.925
    ?THREE.MathUtils.lerp(.25,.75,THREE.MathUtils.smootherstep(storyScrollProgress,.86,.885))
    :THREE.MathUtils.lerp(.75,1,THREE.MathUtils.smootherstep(storyScrollProgress,.925,.947));
   const turn=(storyScrollProgress>=.86?tourTurn:progress<.455?.25*THREE.MathUtils.smootherstep(progress,.425,.455):.25+.75*THREE.MathUtils.smootherstep(progress,.59,.64))+.10*armsView;
   const cameraYaw=Math.atan2(camera.position.x-rov.position.x,camera.position.z-rov.position.z);
   const sweepDirection=canyonSweep?canyonSweep.aim.clone().sub(rov.position):null;
   let desiredYaw=(sweepDirection?Math.atan2(sweepDirection.z,-sweepDirection.x)-rov.rotation.y:(inspecting?cameraYaw+turn*Math.PI*2:0))+userYaw*(1-Math.max(detailView,armsView));
   if(canyonSweep)desiredYaw=canyonSweep.yaw-rov.rotation.y+userYaw;
   const desiredPitch=sweepDirection?-Math.atan2(sweepDirection.y,Math.hypot(sweepDirection.x,sweepDirection.z)):0;
   vehicle.rotation.order='YXZ';vehicle.rotation.x=0;
   if(canyonSweep)vehicle.rotation.z=desiredPitch;
   else vehicle.rotation.z+=(desiredPitch-vehicle.rotation.z)*(1-Math.exp(-dt*4));
   const yawDelta=inspecting?desiredYaw-vehicle.rotation.y:THREE.MathUtils.euclideanModulo(desiredYaw-vehicle.rotation.y+Math.PI,Math.PI*2)-Math.PI;
   if(canyonSweep||(inspecting&&progress>=.335&&progress<=.64))vehicle.rotation.y=desiredYaw;
   else vehicle.rotation.y+=yawDelta*(1-Math.exp(-dt*(inspecting?11:canyonSweep?5:1.8)));
  }
  const forward=new THREE.Vector3(-1,0,0).applyQuaternion(vehicle.getWorldQuaternion(new THREE.Quaternion())).normalize();
  const toCamera=camera.position.clone().sub(rov.position);toCamera.y=0;toCamera.normalize();
  const frontal=THREE.MathUtils.smoothstep(forward.dot(toCamera),.25,.82);
  const targetStrength=lightsOn?(inspecting?frontal:1):0;
  lightStrength+=(targetStrength-lightStrength)*(1-Math.exp(-dt*5));
  const strength=lightStrength,inspectionFlash=lightsOn&&!calmMotion?lightingScrollFlash():0;
  if(frontLights){frontLights.visible=strength>.005;frontLights.traverse(part=>{if(part.isSpotLight)part.intensity=6*strength*(1+finalOverview*.6)*(1+inspectionFlash*1.2);if(part.userData.frontFixture)part.material.opacity=strength;if(part.userData.lampHalo){part.scale.set(.16*(1+inspectionFlash*.7),.16*(1+inspectionFlash*.7),1);part.material.opacity=strength*(1+inspectionFlash*.65);}if(part.material?.uniforms?.glow)part.material.uniforms.glow.value=strength*(1+finalOverview)*(1+inspectionFlash*.5);});}
  updateCanyonSearchLights(canyonSweep,lightsOn?strength:0,dt);
  marineParticles.position.copy(rov.position);
  marineParticles.visible=progress>.02&&progress<1.16;
  marineMaterial.uniforms.time.value=calmMotion?0:now/1000;
  marineMaterial.uniforms.lightOrigin.value.copy(rov.position);
  marineMaterial.uniforms.lightForward.value.copy(forward);
  marineMaterial.uniforms.strength.value=strength;
  updateRovBubbles(dt,now);
  $('light-toggle').hidden=close<.3||(inspecting&&frontal<.1);const closingFade=THREE.MathUtils.smoothstep(progress,1.20,1.30);$('scene-fade').style.opacity=closingFade;const comparisonCounterFade=THREE.MathUtils.smoothstep(progress,.425,.45)*(1-THREE.MathUtils.smoothstep(progress,.59,.615));$('depth-counter').style.opacity=(1-closingFade)*(1-Math.max(comparisonCounterFade,foamView,levelTour,readingAmount));$('depth-counter').style.marginTop=(host.clientWidth<=500?-130*comparison:0)+'px';
 }
 controls.update();updateOpeningReading();updateHorizon();updateStoryLabels();updateRovLengthLabel();updateRovHeightComparison();updateFoamCallout();updateThrusterCallout();updateUmbilicalCallout();updateComponentCallout();updateArmsCallout();renderer.render(scene,camera);
}
requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight);});

const waterPalette=[{p:0,c:new THREE.Color('#276f98')},{p:.25,c:new THREE.Color('#195780')},{p:.55,c:new THREE.Color('#0b2c4c')},{p:1,c:new THREE.Color('#020a17')}];
function updateWaterColor(){const descentColor=progress<.24?progress/.24*.32:progress<.64?.32:.32+(progress-.64)/.36*.68;let i=0;while(i<waterPalette.length-2&&descentColor>waterPalette[i+1].p)i++;const a=waterPalette[i],b=waterPalette[i+1],t=THREE.MathUtils.smoothstep(descentColor,a.p,b.p);waterColor.copy(a.c).lerp(b.c,t);scene.fog.color.copy(waterColor);}
let descentHintDismissed=false;
const canyonScrollStart=1.295,canyonScrollEnd=1.405;
let storyScrollProgress=0,detailScrollProgress=0;
// Más recorrido para leer la iluminación, ver el destello y después los sensores.
// La secuencia sigue siendo reversible y depende solamente del scroll.
function detailProgressWithReadingPauses(value){
 if(value<=.86)return value;
 if(value<=1.05)return .86+(value-.86)*(.11/.19);
 if(value<=1.215)return .97+(value-1.05)*(.085/.165);
 return value-.16;
}

function storyProgressWithDetails(value){return value<.86?value:value<=1.30?.86:value-.44;}
function canyonScrollClock(){
 return THREE.MathUtils.clamp((storyScrollProgress-canyonScrollStart)/(canyonScrollEnd-canyonScrollStart),0,1)*(canyonRevealDelay+canyonSequenceDuration);
}
function inspectionProgressFromScroll(value){
 if(value<=.34)return value;
 if(value<=.46)return .34;
 if(value<=.71)return THREE.MathUtils.lerp(.34,.59,(value-.46)/.25);
 if(value<=1.17)return .59;
 if(value<=1.21)return THREE.MathUtils.lerp(.59,.64,(value-1.17)/.04);
 if(value<canyonScrollStart)return THREE.MathUtils.lerp(.64,.985,(value-1.21)/(canyonScrollStart-1.21));
 return value;
}
function sceneProgressFromScroll(value){
 if(value<canyonScrollStart)return inspectionProgressFromScroll(value);
 if(value<=canyonScrollEnd)return THREE.MathUtils.lerp(.985,1.005,(value-canyonScrollStart)/(canyonScrollEnd-canyonScrollStart));
 return THREE.MathUtils.lerp(1.005,1.5,(value-canyonScrollEnd)/(1.68-canyonScrollEnd));
}
function scrollPosition(event){
 const track=document.getElementById('scroll-track'),r=track.getBoundingClientRect();
 if(-r.top>2)descentHintDismissed=true;
 const travel=Math.max(1,r.height-innerHeight);
 const scrollFraction=THREE.MathUtils.clamp(-r.top/travel,0,1),descentFraction=Math.min(scrollFraction/.60,1);
 let requestedProgress=scrollFraction<=.60?(descentFraction<.45?descentFraction/.45*.24:.24+(descentFraction-.45)/.55*.76):1+(scrollFraction-.60)/.40*1.28;
 detailScrollProgress=detailProgressWithReadingPauses(requestedProgress);
 storyScrollProgress=storyProgressWithDetails(detailScrollProgress);
 progress=sceneProgressFromScroll(storyScrollProgress);
 updateWaterColor();updatePosition();
}
addEventListener('scroll',scrollPosition,{passive:true});addEventListener('resize',scrollPosition);scrollPosition();
// El arrastre sólo gira el ROV sobre su eje vertical, sin inclinarlo ni mover la cámara.
let drag=null;
renderer.domElement.addEventListener('pointerdown',e=>{
 if(e.button>0)return;
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,active:false};
 if(e.pointerType==='mouse')renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const horizontal=Math.abs(e.clientX-drag.startX),vertical=Math.abs(e.clientY-drag.startY);
 if(!drag.active&&horizontal>4&&horizontal>vertical*1.1)drag.active=true;
 if(drag.active)userYaw+=(e.clientX-drag.x)*.012;
 drag.x=e.clientX;drag.y=e.clientY;
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
document.getElementById('light-toggle').onclick=()=>{lightsOn=!lightsOn;if(frontLights)frontLights.visible=lightsOn;document.getElementById('light-toggle').setAttribute('aria-pressed',String(lightsOn));document.getElementById('light-toggle').setAttribute('aria-label',lightsOn?'Apagar luces del ROV':'Encender luces del ROV');};

const horizonCanvas=document.createElement('canvas');
horizonCanvas.setAttribute('aria-hidden','true');
Object.assign(horizonCanvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'0'});
host.prepend(horizonCanvas);
Object.assign(renderer.domElement.style,{position:'relative',zIndex:'2'});
$('light-toggle').style.zIndex='3';$('loading').style.zIndex='4';
// El texto queda sobre el agua y debajo del lienzo transparente del ROV.
const openingReading=document.createElement('section');openingReading.id='opening-reading';openingReading.setAttribute('aria-label','Presentación de la expedición');openingReading.hidden=true;
const openingReadingCopy=document.createElement('div');openingReadingCopy.className='opening-reading-copy';
for(const copy of openingParagraphs){const paragraph=document.createElement('p');paragraph.textContent=copy;openingReadingCopy.appendChild(paragraph);}
openingReading.appendChild(openingReadingCopy);host.appendChild(openingReading);
function openingSurfaceLift(value){return 60*THREE.MathUtils.smootherstep(value,.015,.08);}
function openingReadingAmount(value){return THREE.MathUtils.smootherstep(value,.075,.085)*(1-THREE.MathUtils.smootherstep(value,.225,.24));}
function updateOpeningReading(){
 const amount=openingReadingAmount(progress),active=amount>.001;
 openingReading.hidden=!active;
 renderer.domElement.style.pointerEvents=active?'none':'';
 if(!active)return;
 const h=host.clientHeight,travel=h+openingReadingCopy.offsetHeight+80;
 const readingProgress=THREE.MathUtils.clamp((progress-.08)/.145,0,1);
 openingReading.style.opacity=String(amount);
 openingReadingCopy.style.transform=`translateY(${h+40-readingProgress*travel}px)`;
}
const horizonContext=horizonCanvas.getContext('2d');
const calmMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
let horizonPaintTime=0,lastSurfaceY=NaN;
function updateHorizon(){
 camera.updateMatrixWorld();
 const w=host.clientWidth,h=host.clientHeight,dpr=Math.min(devicePixelRatio,1.5);
 const naturalSurfaceY=ready?(1-boatPos.clone().add(new THREE.Vector3(0,openingSurfaceLift(progress),0)).project(camera).y)/2*h:.5*h;
 const surfaceY=THREE.MathUtils.lerp(naturalSurfaceY,-12,THREE.MathUtils.smootherstep(progress,.225,.24));
 const now=performance.now();
 if(now-horizonPaintTime<32&&Math.abs(surfaceY-lastSurfaceY)<.3)return;
 horizonPaintTime=now;lastSurfaceY=surfaceY;
 if(horizonCanvas.width!==Math.round(w*dpr)||horizonCanvas.height!==Math.round(h*dpr)){horizonCanvas.width=Math.round(w*dpr);horizonCanvas.height=Math.round(h*dpr);}
 const ctx=horizonContext;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const sky=ctx.createLinearGradient(0,0,0,Math.max(1,surfaceY));sky.addColorStop(0,'#071523');sky.addColorStop(1,'#173b55');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
 if(surfaceY>h+6)return;
 const time=calmMotion?0:now*.00048;
 const wave=x=>surfaceY+2.2*Math.sin(x*.045-time)+.75*Math.sin(x*.086+time*.7);
 const trace=()=>{ctx.moveTo(-4,wave(-4));for(let x=0;x<=w+4;x+=4)ctx.lineTo(x,wave(x));};
 const water=ctx.createLinearGradient(0,Math.max(0,surfaceY),0,h);water.addColorStop(0,waterColor.getStyle());water.addColorStop(1,waterColor.clone().multiplyScalar(.70).getStyle());
 ctx.beginPath();trace();ctx.lineTo(w+4,h+4);ctx.lineTo(-4,h+4);ctx.closePath();ctx.fillStyle=water;ctx.fill();
 if(surfaceY>=-6){
  ctx.beginPath();trace();ctx.strokeStyle='rgba(120,225,248,.28)';ctx.lineWidth=4;ctx.shadowColor='rgba(109,224,255,.60)';ctx.shadowBlur=9;ctx.stroke();
  ctx.shadowBlur=0;ctx.strokeStyle='rgba(190,244,255,.70)';ctx.lineWidth=1.3;ctx.stroke();
 }
}

let rovNameStarted=0,introTypingStarted=0,introTypedCount=-1,terrainTypingStarted=0,terrainTypedCount=-1,calloutAnchorIndex=-1;
const canyonNames=[['Cañón Ameghino',''],['Cañón','Almirante Brown']];
const canyonCharacterMs=110;
const canyonTraceCoordinates=[[[[-3.126153,-4.33921],[-2.836537,-4.821123],[-2.139368,-5.348812],[-1.290045,-6.086268],[-0.381851,-6.589926],[-0.091447,-7.197662],[-0.070642,-8.11041],[0.384342,-8.50379],[1.261276,-8.833381],[1.67228,-9.429632],[2.203883,-10.014399],[2.432953,-10.462735],[2.543,-11.174202],[2.952328,-11.50308],[3.387985,-11.219631],[3.641906,-10.819722],[4.199248,-10.697794],[4.771479,-10.544941],[5.09985,-9.990406],[5.748997,-10.076123],[6.308409,-10.284481],[7.098271,-11.161365],[7.490835,-11.222338]]],[[[-6.973975,0.198891],[-5.732975,-0.278734],[-4.871733,-0.292706],[-4.303907,-0.486684],[-3.671978,-0.982013],[-3.522997,-1.521555],[-3.186872,-1.535336],[-2.53856,-0.751095],[-2.518554,-0.47453],[-2.120485,-0.192127],[-1.680016,-0.018149],[-1.661166,0.578524],[-1.515421,0.935284],[-1.537585,1.256253],[-1.09804,1.686318],[-0.782924,1.673398],[-0.132993,2.009488],[0.432136,2.562428],[1.01835,3.093165],[1.542466,3.370401],[1.899598,3.355759],[2.384318,2.90914],[2.700976,2.46941],[2.703443,1.786514],[2.979549,0.943037],[2.983711,-0.209351],[3.407335,-1.186899],[3.978938,-2.426563],[4.318068,-3.272624],[4.887898,-4.021455],[5.058041,-4.60454],[5.564309,-5.201404],[6.070499,-5.776928],[6.554294,-5.967461],[6.72359,-6.3158],[7.123971,-6.673612],[7.609076,-7.226934],[7.631394,-7.590584],[7.822237,-8.089168],[7.992226,-8.629571],[8.372909,-9.349311],[8.730812,-9.577357],[9.382901,-9.838802],[9.782665,-10.025891]]]];
const canyonRevealDelay=900,canyonTurnDuration=4200;
const canyonTraceStart=[0,3400+Math.max(canyonNames[0].join('').length*canyonCharacterMs+500,canyonTurnDuration+330)];
const canyonNameStart=[3400,canyonTraceStart[1]+3800];
const canyonSequenceDuration=canyonNameStart[1]+canyonNames[1].join('').length*canyonCharacterMs;
let canyonTraceGraphics;
function prepareCanyonTraces(){
 const ns='http://www.w3.org/2000/svg',host=$('canyon-system-labels');
 canyonTraceGraphics=canyonTraceCoordinates.map((branches,i)=>branches.map((coordinates,j)=>{
  const curve=new THREE.CatmullRomCurve3(coordinates.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal');
  const points=curve.getPoints(240).map(p=>new THREE.Vector3(p.x,height(p.x,p.z)+.045,p.z));
  const path=document.createElementNS(ns,'path'),head=document.createElementNS(ns,'circle');
  path.setAttribute('fill','none');path.setAttribute('stroke','#edbd3c');path.setAttribute('stroke-width','3.5');path.setAttribute('stroke-opacity','.65');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');
  head.setAttribute('r','2.5');head.setAttribute('fill','#edbd3c');
  host.insertBefore(path,host.firstElementChild);host.insertBefore(head,host.firstElementChild);
  return {points,path,head,start:0,duration:i===0?3400:3800};
 }));
}
// Remove tiny screen-space loops where a draped annotation folds back
// over itself in an oblique view. Geographic control points remain unchanged.
const qgisDepthProfile=[[0.0,0],[0.003177,0],[0.006354,0],[0.009531,0],[0.012709,0],[0.015885,0.006559],[0.019062,0.021058],[0.022239,0.030525],[0.025416,0.042205],[0.028593,0.051872],[0.03177,0.057511],[0.034948,0.060934],[0.038125,0.062344],[0.041302,0.056302],[0.044479,0.059323],[0.047655,0.062546],[0.050832,0.061136],[0.054009,0.065969],[0.057187,0.065969],[0.060364,0.063351],[0.063541,0.06758],[0.066718,0.07181],[0.069895,0.075636],[0.073072,0.078053],[0.076248,0.079664],[0.079426,0.079865],[0.082603,0.07906],[0.08578,0.07765],[0.088957,0.078456],[0.092134,0.082484],[0.095311,0.085303],[0.098488,0.088325],[0.101665,0.092151],[0.104842,0.095574],[0.108019,0.098595],[0.111196,0.101817],[0.114373,0.104436],[0.11755,0.106651],[0.120727,0.108061],[0.123904,0.108463],[0.127082,0.109672],[0.130259,0.11088],[0.133436,0.1137],[0.136612,0.117325],[0.139789,0.119943],[0.142966,0.121755],[0.146143,0.124576],[0.149321,0.126992],[0.152498,0.130415],[0.155675,0.134645],[0.158852,0.136256],[0.162029,0.137061],[0.165205,0.137464],[0.168382,0.137464],[0.17156,0.141492],[0.174737,0.141492],[0.177914,0.146728],[0.181091,0.146326],[0.184268,0.148742],[0.187445,0.151965],[0.190622,0.157804],[0.193799,0.160222],[0.196976,0.165257],[0.200153,0.167472],[0.20333,0.168882],[0.206507,0.171298],[0.209684,0.174521],[0.212861,0.177944],[0.216039,0.181771],[0.219216,0.187813],[0.222393,0.189827],[0.225569,0.195667],[0.228746,0.204326],[0.231923,0.207348],[0.2351,0.208153],[0.238278,0.21923],[0.241455,0.22648],[0.244632,0.228091],[0.247809,0.228494],[0.250986,0.229903],[0.254162,0.249641],[0.257339,0.259106],[0.260517,0.264745],[0.263694,0.256488],[0.266871,0.246821],[0.270048,0.244404],[0.273225,0.24662],[0.276402,0.249841],[0.279579,0.255682],[0.282756,0.26253],[0.285933,0.258703],[0.28911,0.243599],[0.292287,0.233931],[0.295464,0.226883],[0.298641,0.235543],[0.301818,0.241988],[0.304995,0.246821],[0.308173,0.259308],[0.31135,0.232924],[0.314526,0.232321],[0.317703,0.223257],[0.32088,0.219834],[0.324057,0.224869],[0.327234,0.23071],[0.330412,0.233328],[0.333589,0.235744],[0.336766,0.237356],[0.339943,0.23957],[0.343119,0.241786],[0.346296,0.243599],[0.349473,0.243397],[0.352651,0.250648],[0.355828,0.250848],[0.359005,0.254474],[0.362182,0.28146],[0.365359,0.32174],[0.368536,0.345906],[0.371712,0.319322],[0.37489,0.292336],[0.378067,0.29012],[0.381244,0.292336],[0.384421,0.276627],[0.387598,0.265147],[0.390775,0.234536],[0.393952,0.225876],[0.397129,0.225473],[0.400306,0.223862],[0.403483,0.224466],[0.40666,0.223862],[0.409837,0.233529],[0.413014,0.239168],[0.416191,0.243599],[0.419369,0.244807],[0.422546,0.244404],[0.425723,0.247023],[0.4289,0.253467],[0.432077,0.267565],[0.435253,0.277232],[0.43843,0.290524],[0.441608,0.306837],[0.444785,0.321336],[0.447962,0.335233],[0.451139,0.353963],[0.454316,0.374102],[0.457493,0.386185],[0.460669,0.404714],[0.463847,0.412971],[0.467024,0.416596],[0.470201,0.422033],[0.473378,0.427068],[0.476555,0.357386],[0.479732,0.326573],[0.482909,0.312676],[0.486086,0.301802],[0.489263,0.295558],[0.49244,0.291128],[0.495617,0.287099],[0.498794,0.295759],[0.501971,0.289315],[0.505148,0.288308],[0.508325,0.287906],[0.511503,0.287301],[0.51468,0.286697],[0.517857,0.287503],[0.521034,0.289113],[0.52421,0.286092],[0.527387,0.285085],[0.530564,0.315899],[0.533742,0.28126],[0.536919,0.281864],[0.540096,0.282266],[0.543273,0.28428],[0.54645,0.28126],[0.549626,0.277232],[0.552803,0.281864],[0.555981,0.285085],[0.559158,0.324761],[0.562335,0.313483],[0.565512,0.297572],[0.568689,0.301398],[0.571866,0.303816],[0.575043,0.303614],[0.57822,0.307239],[0.581397,0.309051],[0.584574,0.308448],[0.587751,0.312476],[0.590928,0.318718],[0.594105,0.322545],[0.597282,0.323149],[0.600459,0.324358],[0.603637,0.324358],[0.606814,0.320129],[0.609991,0.318517],[0.613167,0.328386],[0.616344,0.335233],[0.619521,0.329594],[0.622699,0.334628],[0.625876,0.341074],[0.629053,0.345504],[0.63223,0.344497],[0.635407,0.351345],[0.638584,0.351948],[0.64176,0.355171],[0.644938,0.362421],[0.648115,0.365844],[0.651292,0.3739],[0.654469,0.381554],[0.657646,0.389609],[0.660823,0.401693],[0.664,0.397665],[0.667177,0.399477],[0.670354,0.413575],[0.673531,0.413978],[0.676708,0.419415],[0.679885,0.419617],[0.683062,0.41418],[0.686239,0.411159],[0.689416,0.408943],[0.692594,0.406929],[0.695771,0.405116],[0.698948,0.403707],[0.702124,0.402902],[0.705301,0.403506],[0.708478,0.405116],[0.711655,0.40713],[0.714833,0.410152],[0.71801,0.414582],[0.721187,0.420019],[0.724364,0.426061],[0.727541,0.432707],[0.730717,0.440562],[0.733894,0.447006],[0.737072,0.450631],[0.740249,0.454458],[0.743426,0.4605],[0.746603,0.467348],[0.74978,0.475201],[0.752957,0.482654],[0.756134,0.489702],[0.759311,0.495744],[0.762488,0.501181],[0.765665,0.506216],[0.768842,0.513466],[0.772019,0.5183],[0.775196,0.522328],[0.778373,0.525147],[0.78155,0.527765],[0.784728,0.529981],[0.787905,0.532397],[0.791081,0.534815],[0.794258,0.537634],[0.797435,0.541661],[0.800612,0.545891],[0.803789,0.551933],[0.806967,0.556363],[0.810144,0.560391],[0.813321,0.565225],[0.816498,0.570461],[0.819674,0.575496],[0.822851,0.58053],[0.826029,0.586371],[0.829206,0.592614],[0.832383,0.596843],[0.83556,0.599059],[0.838737,0.604094],[0.841914,0.608323],[0.845091,0.611948],[0.848268,0.614969],[0.851445,0.616781],[0.854622,0.6194],[0.857799,0.623427],[0.860976,0.629671],[0.864153,0.637524],[0.86733,0.644977],[0.870507,0.655449],[0.873685,0.659276],[0.876862,0.671561],[0.880038,0.678609],[0.883215,0.685658],[0.886392,0.691297],[0.889569,0.694519],[0.892746,0.688074],[0.895924,0.682436],[0.899101,0.676797],[0.902278,0.670956],[0.905455,0.669345],[0.908631,0.671359],[0.911808,0.676393],[0.914985,0.682839],[0.918163,0.691096],[0.92134,0.699957],[0.924517,0.71063],[0.927694,0.721708],[0.930871,0.732986],[0.934047,0.742653],[0.937224,0.747888],[0.940402,0.754736],[0.943579,0.759771],[0.946756,0.764201],[0.949933,0.768028],[0.95311,0.771451],[0.956287,0.773869],[0.959464,0.774876],[0.962641,0.775278],[0.965819,0.776084],[0.968995,0.777494],[0.972172,0.779508],[0.975349,0.781925],[0.978526,0.78555],[0.981703,0.790383],[0.98488,0.797431],[0.988058,0.808509],[0.991235,0.820592],[0.994412,0.833079],[0.997588,0.844155]];
let depthProfilePanel,depthProfileLayoutWidth=0,depthProfilePlotSpan=291;
const depthProfileX=fraction=>38+fraction*depthProfilePlotSpan;
function layoutDepthProfile(){
 const svg=depthProfilePanel.querySelector('svg'),desktop=host.clientWidth>500;
 // Se ensancha el eje horizontal conservando la altura y el cuerpo de letra.
 const scale=366/340,width=desktop?Math.max(340,svg.getBoundingClientRect().width/scale):340;
 if(Math.abs(width-depthProfileLayoutWidth)<.1)return;
 depthProfileLayoutWidth=width;depthProfilePlotSpan=width-49;
 svg.setAttribute('viewBox',`0 0 ${width} 128`);svg.style.height=desktop?(128*scale)+'px':'';
 const right=width-11,middle=depthProfileX(132/291),far=depthProfileX(265/291);
 svg.querySelector('g path').setAttribute('d',`M38 18H${right} M38 55H${right} M38 92H${right} M38 105H${right} M38 12V105 M${middle} 12V105 M${far} 12V105`);
 const ticks=svg.querySelectorAll('g')[1].querySelectorAll('text');
 ticks[4].setAttribute('x',middle-13);ticks[5].setAttribute('x',far-17);
 $('profile-context').setAttribute('d',qgisDepthProfile.map((p,i)=>(i?'L':'M')+depthProfileX(p[0]).toFixed(2)+','+(12+p[1]*93).toFixed(2)).join(''));
 $('profile-key-depths').querySelectorAll('g').forEach(group=>{
  const x=depthProfileX(Number(group.dataset.reveal));group.querySelector('circle').setAttribute('cx',x);group.querySelector('text').setAttribute('x',x+Number(group.dataset.labelDx));
 });
}
function prepareDepthProfile(){
 const ns='http://www.w3.org/2000/svg';
 const panel=document.createElement('div');panel.id='canyon-depth-profile';panel.setAttribute('aria-label','Corte transversal de profundidad exportado de QGIS');
 panel.innerHTML=`<div class="profile-heading"><span>Corte transversal</span><span id="profile-active-canyon"></span></div><svg viewBox="0 0 340 128" role="img" aria-label="Perfil del fondo: distancia en kilómetros y profundidad en metros"><g fill="none" stroke="#b9dbe5" stroke-opacity=".38" stroke-width=".75"><path d="M38 18H329 M38 55H329 M38 92H329 M38 105H329 M38 12V105 M170 12V105 M303 12V105"/></g><g fill="#a8c3d2" font-size="10" font-family="monospace"><text x="1" y="21">−1000</text><text x="1" y="58">−3000</text><text x="1" y="95">−5000</text><text x="38" y="120">0</text><text x="157" y="120">100</text><text x="286" y="120">200 km</text></g><path id="profile-context" fill="none" stroke="#c8dbe1" stroke-opacity=".16" stroke-width="1.1"/><path id="profile-reveal" fill="none" stroke="#edbd3c" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle id="profile-tip" r="2.5" fill="#fff0ad"/><g id="profile-key-depths" fill="#e4edf3" font-family="monospace" font-size="13" font-weight="600" style="paint-order:stroke;stroke:#10395a;stroke-width:1.2px;stroke-linejoin:round"></g></svg>`;
 $('view').appendChild(panel);depthProfilePanel=panel;
 const full=qgisDepthProfile.map((p,i)=>(i?'L':'M')+depthProfileX(p[0]).toFixed(2)+','+(12+p[1]*93).toFixed(2)).join('');
 $('profile-context').setAttribute('d',full);
 const keyDepths=[{x:.368536,y:.345906,label:'2450 m',dx:-3,dy:18,anchor:'end'},{x:.473378,y:.427068,label:'2850 m',dx:3,dy:18,anchor:'start'},{x:.889569,y:.694519,label:'4200 m',dx:8,dy:18,anchor:'end'}];
 keyDepths.forEach((key,i)=>{
  const group=document.createElementNS(ns,'g');group.dataset.reveal=key.x;group.dataset.labelDx=key.dx;
  const x=38+key.x*291,y=12+key.y*93;
  const dot=document.createElementNS(ns,'circle');dot.setAttribute('cx',x);dot.setAttribute('cy',y);dot.setAttribute('r','1.7');dot.setAttribute('fill','#fff0ad');
  const text=document.createElementNS(ns,'text');text.setAttribute('x',x+key.dx);text.setAttribute('y',y+key.dy);text.setAttribute('text-anchor',key.anchor);text.textContent=key.label;
  group.append(dot,text);$('profile-key-depths').appendChild(group);
 });
}
function updateDepthProfile(elapsed,alpha){
 if(!depthProfilePanel)prepareDepthProfile();
 layoutDepthProfile();
 const brown=elapsed>=canyonTraceStart[1];
 const fraction=calmMotion?1:(brown?THREE.MathUtils.lerp(.57,1,THREE.MathUtils.clamp((elapsed-canyonTraceStart[1])/3800,0,1)):THREE.MathUtils.lerp(0,.57,THREE.MathUtils.clamp(elapsed/3400,0,1)));
 const panelFade=1-THREE.MathUtils.smootherstep(progress,1.006,1.04);
 const chapterFade=1-THREE.MathUtils.smoothstep(progress,1.13,1.17);
 depthProfilePanel.style.opacity=THREE.MathUtils.smoothstep(progress,.965,.985)*panelFade*chapterFade;
 $('profile-active-canyon').textContent=brown?'Cañón Almirante Brown':'Cañón Florentino Ameghino';
 const visible=qgisDepthProfile.filter(p=>p[0]<=fraction);
 const next=qgisDepthProfile.find(p=>p[0]>fraction);
 if(visible.length&&next){const last=visible[visible.length-1],t=(fraction-last[0])/(next[0]-last[0]);visible.push([fraction,THREE.MathUtils.lerp(last[1],next[1],t)]);}
 const d=visible.map((p,i)=>(i?'L':'M')+depthProfileX(p[0]).toFixed(2)+','+(12+p[1]*93).toFixed(2)).join('');
 $('profile-reveal').setAttribute('d',d);
 $('profile-key-depths').querySelectorAll('g').forEach(g=>g.style.opacity=THREE.MathUtils.smoothstep(fraction,Number(g.dataset.reveal),Number(g.dataset.reveal)+.018));
 const tip=visible[visible.length-1];$('profile-tip').style.opacity=tip?'1':'0';
 if(tip){$('profile-tip').setAttribute('cx',depthProfileX(tip[0]));$('profile-tip').setAttribute('cy',12+tip[1]*93);}
}
function canyonTraceYaw(trace,fraction,origin,anchor){
 const angle=p=>Math.atan2(p.z-origin.z,-(p.x-origin.x));
 const wrap=a=>THREE.MathUtils.euclideanModulo(a+Math.PI,Math.PI*2)-Math.PI;
 let yaw=anchor+wrap(angle(trace.points[0])-anchor);
 const count=Math.floor(THREE.MathUtils.clamp(fraction,0,1)*(trace.points.length-1));
 for(let i=1;i<=count;i++)yaw+=wrap(angle(trace.points[i])-yaw);
 return yaw+wrap(angle(canyonSweepPoint(trace,fraction))-yaw);
}
function canyonSweepPoint(trace,fraction){
 // Mira una pequeña franja del recorrido, sin fijar un foco en el punto amarillo.
 const f=THREE.MathUtils.clamp(fraction+.025*Math.sin(Math.PI*fraction),0,1)*(trace.points.length-1);
 const index=Math.min(trace.points.length-2,Math.floor(f));
 const point=trace.points[index].clone().lerp(trace.points[index+1],f-index);
 let y=0,count=0;
 for(let n=Math.max(0,index-5);n<=Math.min(trace.points.length-1,index+5);n++){y+=trace.points[n].y;count++;}
 point.y=THREE.MathUtils.lerp(point.y,y/count,Math.sin(Math.PI*fraction)*.7);
 return point;
}
function canyonLightSweep(now){
 if(progress<.94||progress>=1.115||calmMotion)return null;
 if(!canyonTraceGraphics)prepareCanyonTraces();
 const clock=canyonScrollClock();
 const elapsed=Math.max(0,clock-canyonRevealDelay);
 const first=canyonTraceGraphics[0][0],brown=canyonTraceGraphics[1];
 const brownStart=brown[0].points[0].clone();
 let aim,phase,turnFraction=0,spread=.14;
 if(clock<canyonRevealDelay){aim=first.points[0].clone();phase='pre';}
 else if(elapsed<canyonTraceStart[1]-canyonTurnDuration){
  aim=canyonSweepPoint(first,THREE.MathUtils.clamp(elapsed/first.duration,0,1));phase='ameghino';
 }else if(elapsed<canyonTraceStart[1]){
  aim=brownStart;phase='turn';
  turnFraction=THREE.MathUtils.clamp((elapsed-(canyonTraceStart[1]-canyonTurnDuration))/canyonTurnDuration,0,1);
 }else{
  const local=elapsed-canyonTraceStart[1];phase='brown';
  aim=canyonSweepPoint(brown[0],THREE.MathUtils.clamp(local/3800,0,1));
 }
 const fade=THREE.MathUtils.smoothstep(progress,.94,.965)*(1-THREE.MathUtils.smootherstep(progress,1.025,1.085));
 const firstEnd=first.points[first.points.length-1];
 const angle=p=>Math.atan2(p.z-rov.position.z,-(p.x-rov.position.x));
 const firstYaw=angle(firstEnd),brownYaw=firstYaw-THREE.MathUtils.euclideanModulo(firstYaw-angle(brownStart),Math.PI*2);
 let yaw;
 if(phase==='turn')yaw=THREE.MathUtils.lerp(firstYaw,brownYaw,THREE.MathUtils.smootherstep(turnFraction,0,1));
 else if(phase==='brown')yaw=canyonTraceYaw(brown[0],THREE.MathUtils.clamp((elapsed-canyonTraceStart[1])/3800,0,1),rov.position,brownYaw);
 else yaw=canyonTraceYaw(first,phase==='pre'?0:THREE.MathUtils.clamp(elapsed/first.duration,0,1),rov.position,firstYaw);
 return {aim,phase,turnFraction,spread,fade,yaw};
}
const searchOrigin=new THREE.Vector3(),searchDirection=new THREE.Vector3(),searchUp=new THREE.Vector3(0,1,0),searchTarget=new THREE.Vector3();
let searchLength=1,searchWidth=.14;
function updateCanyonSearchLights(sweep,strength,dt){
 if(!canyonSearchLights)return;
 const {spot,beam}=canyonSearchLights[0],alpha=sweep?sweep.fade*strength:0;
 spot.intensity=1.9*alpha;beam.visible=alpha>.005;beam.material.uniforms.glow.value=alpha;
 if(!sweep||!frontLights)return;
 searchOrigin.set(-.44,.23,0);frontLights.localToWorld(searchOrigin);
 // El haz obedece a la orientación real del vehículo: no se separa ni salta al marcador.
 searchDirection.set(-1,0,0).applyQuaternion(rov.children[0].getWorldQuaternion(new THREE.Quaternion())).normalize();
 searchLength=Math.max(1,searchOrigin.distanceTo(sweep.aim));
 searchWidth=sweep.spread;
 const distance=searchLength;
 searchTarget.copy(searchOrigin).addScaledVector(searchDirection,distance);
 const radius=THREE.MathUtils.clamp(distance*searchWidth,.7,3.8);
 spot.position.copy(searchOrigin);spot.target.position.copy(searchTarget);
 spot.angle=Math.atan2(radius,distance);spot.distance=distance+5;
 beam.position.copy(searchOrigin).addScaledVector(searchDirection,distance*.5);
 beam.quaternion.setFromUnitVectors(searchUp,searchDirection);beam.scale.set(radius,distance,radius);
}

function cleanProjectedCanyon(points){
 const clean=[];
 for(const point of points){
  if(clean.length){
   const a=clean[clean.length-1],rx=point[0]-a[0],ry=point[1]-a[1];
   for(let j=clean.length-3;j>=Math.max(0,clean.length-40);j--){
    const b=clean[j],c=clean[j+1],sx=c[0]-b[0],sy=c[1]-b[1],den=rx*sy-ry*sx;
    if(Math.abs(den)<1e-7)continue;
    const dx=b[0]-a[0],dy=b[1]-a[1],t=(dx*sy-dy*sx)/den,u=(dx*ry-dy*rx)/den;
    if(t>0&&t<1&&u>0&&u<1){
     const loop=clean.slice(j+1).concat([point]);
     const xs=loop.map(p=>p[0]),ys=loop.map(p=>p[1]);
     if(Math.max(...xs)-Math.min(...xs)<45&&Math.max(...ys)-Math.min(...ys)<45){
      clean.splice(j+1,clean.length-j-1,[a[0]+t*rx,a[1]+t*ry]);break;
     }
    }
   }
  }
  clean.push(point);
 }
 return clean;
}
function drawCanyonTraces(elapsed,w,h){
 if(!canyonTraceGraphics)prepareCanyonTraces();
 // El alejamiento controla el desvanecimiento: no depende del tiempo transcurrido.
 const fade=THREE.MathUtils.lerp(1,.24,THREE.MathUtils.smootherstep(progress,1.035,1.115));
 canyonTraceGraphics.forEach((branches,i)=>branches.forEach(trace=>{
  const fraction=calmMotion?1:THREE.MathUtils.clamp((elapsed-canyonTraceStart[i]-trace.start)/trace.duration,0,1);
  const count=Math.floor(fraction*(trace.points.length-1));let d='',tip=null;const projected=[];
  for(let n=0;n<=count;n++){
   const q=trace.points[n].clone().project(camera);
   if(q.z<-1||q.z>1)continue;
   const x=(q.x+1)*w/2,y=(1-q.y)*h/2;
   projected.push([x,y]);
  }
  const clean=cleanProjectedCanyon(projected);
  d=clean.map((p,i)=>(i?'L':'M')+p[0].toFixed(2)+','+p[1].toFixed(2)).join('');tip=clean.length?clean[clean.length-1]:null;
  trace.path.setAttribute('d',d);trace.path.style.opacity=fraction>0?fade:0;
  trace.head.style.opacity=tip&&fraction>0&&fraction<1?fade:0;
  if(tip){trace.head.setAttribute('cx',tip[0]);trace.head.setAttribute('cy',tip[1]);}
 }));
}
const terrainCopy="TALUD CONTINENTAL\na 560 km de Chubut\nProfundidad: 3400–4300 m";
const rovInspectionCopy='ROV SuBastian\nVehículo operado en forma remota\nPeso: 3500 kg\nProfundidad máxima: 4500 m';
const introCopy='14 de febrero de 2027\n3.00 AM\na 600 km de la\ncosta de Chubut,\nel buque R/V Falkor (too)\ninicia una nueva\naventura';
// Las leyendas acompañan a los modelos y desaparecen con el descenso.
function updateStoryLabels(){
 if(!ready)return;
 const w=host.clientWidth,h=host.clientHeight;
 camera.updateMatrixWorld();
 const shipTop=ship.position.clone().add(new THREE.Vector3(0,2.5,0)).project(camera);
 const intro=$('ship-intro');
 if(!introTypingStarted)introTypingStarted=performance.now();
 const typedCount=calmMotion?introCopy.length:Math.min(introCopy.length,Math.floor((performance.now()-introTypingStarted)/42));
 if(typedCount!==introTypedCount){$('intro-typed').textContent=introCopy.slice(0,typedCount);introTypedCount=typedCount;}
 intro.style.top=Math.max(100,(1-shipTop.y)*h/2-60)+'px';
 intro.style.opacity=1-THREE.MathUtils.smoothstep(progress,.025,.06);
 const label=$('rov-name'),point=rov.position.clone().project(camera);
 const hint=$('descent-hint');
 hint.style.left=((point.x+1)*w/2)+'px';
 hint.style.top=((1-point.y)*h/2+24)+'px';
 hint.style.opacity=descentHintDismissed?'0':'.72';
 const labelAlpha=THREE.MathUtils.smoothstep(progress,.045,.075)*(1-THREE.MathUtils.smoothstep(progress,.18,.24));
 label.style.left=THREE.MathUtils.clamp((point.x+1)*w/2+36,16,w-125)+'px';
 label.style.top=THREE.MathUtils.clamp((1-point.y)*h/2,48,h-48)+'px';
 const nameVisible=labelAlpha>.01;
 if(nameVisible&&!rovNameStarted)rovNameStarted=performance.now();
 if(progress<.035)rovNameStarted=0;
 const elapsed=rovNameStarted?(performance.now()-rovNameStarted)/1000:0;
 const timedFade=1-THREE.MathUtils.smoothstep(elapsed,1.5,3);
 label.style.opacity=labelAlpha*.65*timedFade*(1-openingReadingAmount(progress));
 const inspection=$('rov-inspection-caption');
 const inspectionCount=calmMotion?rovInspectionCopy.length:Math.floor(THREE.MathUtils.clamp((storyScrollProgress-.275)/.025,0,1)*(rovInspectionCopy.length+1));
 inspection.textContent=rovInspectionCopy.slice(0,inspectionCount);
 inspection.style.opacity=String(THREE.MathUtils.smoothstep(storyScrollProgress,.27,.28)*(1-THREE.MathUtils.smoothstep(storyScrollProgress,.475,.49)));
 const caption=$('terrain-caption');
 const terrainAlpha=THREE.MathUtils.smoothstep(progress,.67,.72)*(1-THREE.MathUtils.smoothstep(progress,.79,.845));
 if(progress<.63){terrainTypingStarted=0;terrainTypedCount=-1;}
 if(terrainAlpha>.01&&!terrainTypingStarted)terrainTypingStarted=performance.now();
 const count=calmMotion?terrainCopy.length:Math.min(terrainCopy.length,Math.floor((performance.now()-terrainTypingStarted)/38));
 if(count!==terrainTypedCount&&terrainTypingStarted){caption.textContent=terrainCopy.slice(0,count);terrainTypedCount=count;}
 let edgeY=h*.4;
 for(let i=0;i<grid.nx*grid.ny;i++){
  const col=i%grid.nx,row=Math.floor(i/grid.nx);
  if(col!==0&&col!==grid.nx-1&&row!==0&&row!==grid.ny-1)continue;
  const q=new THREE.Vector3().fromArray(grid.positions,i*3).project(camera);
  if(q.z<1&&q.x>-.95&&q.x<-.15){const y=(1-q.y)*h/2;if(y>0)edgeY=Math.min(edgeY,y);}
 }
 caption.style.top=Math.max(150,edgeY-22)+'px';
 caption.style.opacity=terrainAlpha;
 const areaBox=$('area-reveal');
 const areaOpening=THREE.MathUtils.smoothstep(progress,1.055,1.105);
 const areaFade=1-THREE.MathUtils.smoothstep(progress,1.12,1.17);
 let minX=w,minY=h,maxX=0,maxY=0;
 for(let i=0;i<grid.nx*grid.ny;i++){
  const col=i%grid.nx,row=Math.floor(i/grid.nx);
  if(col!==0&&col!==grid.nx-1&&row!==0&&row!==grid.ny-1)continue;
  const q=new THREE.Vector3().fromArray(grid.positions,i*3).project(camera);
  if(q.z>=1)continue;
  const x=(q.x+1)*w/2,y=(1-q.y)*h/2;
  minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
 }
 const areaLeft=Math.max(14,minX-22),areaTop=Math.max(24,minY-24);
 const areaRight=Math.min(w-14,maxX+22),areaBottom=Math.min(h-24,maxY+112);
 const systemAlpha=THREE.MathUtils.smoothstep(progress,.965,.985)*(1-THREE.MathUtils.smoothstep(progress,1.16,1.20));
 $('canyon-system-labels').style.opacity=systemAlpha;
 const canyonTypingElapsed=Math.max(0,canyonScrollClock()-canyonRevealDelay);
 drawCanyonTraces(canyonTypingElapsed,w,h);
 updateDepthProfile(canyonTypingElapsed,systemAlpha);
 const scaleAlpha=THREE.MathUtils.smoothstep(progress,1.025,1.075)*(1-THREE.MathUtils.smoothstep(progress,1.115,1.16));
 $('scale-note').style.opacity=scaleAlpha;
 $('map-distance-scale').style.opacity=scaleAlpha;
 ['ameghino-system','brown-system'].forEach((id,i)=>{
  const feature=referenceData.features[i];const q=new THREE.Vector3(feature.x,height(feature.x,feature.z)+.04,feature.z).project(camera);
  const x=(q.x+1)*w/2,y=(1-q.y)*h/2;
  const group=$(id);let labelX=THREE.MathUtils.clamp(x-Math.min(180,w*.29),18,Math.max(18,w-150)),labelY=THREE.MathUtils.clamp(y-12,32,h-48);
  group.style.opacity=q.z>=-1&&q.z<=1&&x>=0&&x<=w&&y>=0&&y<=h?'1':'0';
  const line=group.querySelector('line'),dot=group.querySelector('circle'),text=group.querySelector('text');
  const closeBrown=i===1&&progress<1.005;
  const lines=closeBrown?['Cañón Almirante Brown','']:canyonNames[i],nameElapsed=canyonTypingElapsed-(closeBrown?canyonTraceStart[1]+150:canyonNameStart[i]),typed=closeBrown?(nameElapsed>=0?lines.join('').length:0):(calmMotion?lines.join('').length:Math.max(0,Math.floor(nameElapsed/canyonCharacterMs)));
  let remaining=typed;
  text.querySelectorAll('tspan').forEach((span,j)=>{span.textContent=lines[j].slice(0,Math.max(0,remaining));remaining-=lines[j].length;});
  // Los textos se centran sobre dos flechas estrictamente horizontales.
  const trace=canyonTraceGraphics[i][0],anchor=trace.points[Math.round((trace.points.length-1)*(i===0?.42:.40))].clone().project(camera);
  const targetX=(anchor.x+1)*w/2,targetY=(1-anchor.y)*h/2;
  if(closeBrown){
   const start=trace.points[0].clone().project(camera);
   labelX=THREE.MathUtils.clamp((start.x+1)*w/2,18,Math.max(18,w-210));
   labelY=THREE.MathUtils.clamp((1-start.y)*h/2-22,32,h-48);
   group.style.opacity=trace.points.some(p=>{const q=p.clone().project(camera);return q.z>=-1&&q.z<=1&&Math.abs(q.x)<=1&&Math.abs(q.y)<=1;})?'1':'0';
  }
  const labelBounds=text.getBBox(),rightward=targetX>labelX+labelBounds.width*.5;
  const alignedY=targetY-labelBounds.y-labelBounds.height*.5;
  const textY=THREE.MathUtils.lerp(labelY,alignedY,THREE.MathUtils.smootherstep(progress,1.005,1.025));
  text.setAttribute('transform',`translate(${labelX},${textY})`);
  const startX=labelX+(rightward?labelBounds.x+labelBounds.width+12:labelBounds.x-12);
  const dx=targetX-startX,length=Math.abs(dx);
  line.setAttribute('x1',startX);line.setAttribute('y1',targetY);line.setAttribute('x2',targetX-Math.sign(dx)*6);line.setAttribute('y2',targetY);
  const arrowReveal=THREE.MathUtils.smootherstep(progress,1.025,1.06);
  line.setAttribute('pathLength','1');line.setAttribute('stroke-dasharray','1');line.setAttribute('stroke-dashoffset',String(1-arrowReveal));
  line.style.opacity=length>18&&anchor.z>-1&&anchor.z<1?String(.8*arrowReveal):'0';
  dot.style.opacity=0;
 });
 const scaleA=new THREE.Vector3(-16,height(-16,13)+.05,13).project(camera),scaleB=new THREE.Vector3(-16+100000/geographyData.horizontal_m_per_unit,height(-16+100000/geographyData.horizontal_m_per_unit,13)+.05,13).project(camera);
 const scaleGroup=$('map-distance-scale'),scaleLine=scaleGroup.querySelector('line'),scaleText=scaleGroup.querySelector('text');
 const ax=(scaleA.x+1)*w/2,ay=(1-scaleA.y)*h/2,bxScale=(scaleB.x+1)*w/2,byScale=(1-scaleB.y)*h/2;
 scaleLine.setAttribute('x1',ax);scaleLine.setAttribute('y1',ay);scaleLine.setAttribute('x2',bxScale);scaleLine.setAttribute('y2',byScale);
 scaleText.setAttribute('x',(ax+bxScale)/2);scaleText.setAttribute('y',Math.max(ay,byScale)+16);
 const mapWidth=Math.min(w*.72,360,h*.38),mapHeight=mapWidth*537.6/269.1;
 const mapLeft=(w-mapWidth)/2,mapTop=(h-mapHeight)/2;
 const mapTarget=$('map-area-target'),svgMatrix=mapTarget.getScreenCTM(),hostBounds=host.getBoundingClientRect();
 const rawTargetPoints=mapTarget.getAttribute('points').trim().split(/[\s,]+/).map(Number);
 let localCorners=[];for(let i=0;i<rawTargetPoints.length;i+=2){const point=[rawTargetPoints[i],rawTargetPoints[i+1]];if(!localCorners.some(p=>p[0]===point[0]&&p[1]===point[1]))localCorners.push(point);}
 const centerX=localCorners.reduce((a,p)=>a+p[0],0)/localCorners.length,centerY=localCorners.reduce((a,p)=>a+p[1],0)/localCorners.length;
 localCorners.sort((a,b)=>Math.atan2(a[1]-centerY,a[0]-centerX)-Math.atan2(b[1]-centerY,b[0]-centerX));
 const firstCorner=localCorners.reduce((best,p,i)=>p[1]<localCorners[best][1]?i:best,0);localCorners=[...localCorners.slice(firstCorner),...localCorners.slice(0,firstCorner)];
 const mapDestinationCorners=localCorners.map(([x,y])=>{const p=new DOMPoint(x,y).matrixTransform(svgMatrix);return [p.x-hostBounds.left,p.y-hostBounds.top];});
 const minTargetX=Math.min(...mapDestinationCorners.map(p=>p[0])),minTargetY=Math.min(...mapDestinationCorners.map(p=>p[1]));
 const destination={left:minTargetX,top:minTargetY,width:Math.max(...mapDestinationCorners.map(p=>p[0]))-minTargetX,height:Math.max(...mapDestinationCorners.map(p=>p[1]))-minTargetY};
 mapTarget.setAttribute('opacity',THREE.MathUtils.smoothstep(progress,1.30,1.34));
 const shrinking=THREE.MathUtils.smoothstep(progress,1.135,1.30);
 const blend=(a,b)=>THREE.MathUtils.lerp(a,b,shrinking);
 Object.assign(areaBox.style,{left:areaLeft+'px',top:areaTop+'px',width:Math.max(1,areaRight-areaLeft)+'px',height:Math.max(1,areaBottom-areaTop)+'px',clipPath:`inset(0 0 ${(1-areaOpening)*100}% 0)`,opacity:areaOpening>0?areaFade:0});
 const destinationCorners=mapDestinationCorners;
 const referencePoints=referenceAreaData.corners.map((point,i)=>{const q=new THREE.Vector3(point.x,height(point.x,point.z)+.03,point.z).project(camera);return [blend((q.x+1)*w/2,destinationCorners[i][0]),blend((1-q.y)*h/2,destinationCorners[i][1])];});
 $('reference-area-poly').setAttribute('points',referencePoints.map(p=>p.join(',')).join(' '));
 // El único marco es el contorno rojo: se descubre de arriba hacia abajo con el scroll.
 const referenceOutline=$('reference-area-outline');
 const outlineTop=Math.min(...referencePoints.map(point=>point[1]));
 const outlineBottom=Math.max(...referencePoints.map(point=>point[1]));
 const outlineRevealY=THREE.MathUtils.lerp(outlineTop-2,outlineBottom+2,areaOpening);
 referenceOutline.style.clipPath=areaOpening>=1?'none':`inset(0 0 ${Math.max(0,h-outlineRevealY)}px 0)`;
 referenceOutline.style.opacity=areaOpening>0?1-THREE.MathUtils.smoothstep(progress,1.30,1.34):0;
 $('argentina-map').style.opacity=THREE.MathUtils.smoothstep(progress,1.20,1.31);
 const mapLabel=$('map-area-label');
 mapLabel.style.left=destination.left+'px';mapLabel.style.top=(destination.top+destination.height+10)+'px';
 mapLabel.style.opacity=THREE.MathUtils.smoothstep(progress,1.32,1.37);
 $('area-caption').style.opacity=THREE.MathUtils.smoothstep(progress,1.105,1.135);
 // El cuadrado se despliega hacia abajo según el avance del scroll.
 const box=$('canyon-reveal'),note=$('canyon-callout');
 // Explicación anclada al punto publicado de Almirante Brown.
 const valleyReference=referenceData.features[1];const valleyFocus=new THREE.Vector3(valleyReference.x,height(valleyReference.x,valleyReference.z)+.06,valleyReference.z).project(camera);
 const bx=(valleyFocus.x+1)*w/2,by=(1-valleyFocus.y)*h/2;
 box.style.left=(bx-box.offsetWidth*.5)+'px';
 box.style.top=(by-box.offsetHeight*.5)+'px';
 const opening=THREE.MathUtils.smoothstep(progress,.79,.845);
 box.style.clipPath=`inset(0 0 ${(1-opening)*100}% 0)`;
 box.style.opacity=opening>0&&valleyFocus.z<1?1-THREE.MathUtils.smoothstep(progress,.91,.95):0;
 note.style.opacity=THREE.MathUtils.smoothstep(progress,.845,.865)*(1-THREE.MathUtils.smoothstep(progress,.885,.905));
}
