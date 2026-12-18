import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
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
const cable=new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({length:32},()=>new THREE.Vector3())),new THREE.LineBasicMaterial({color:0xb8dae1,transparent:true,opacity:.75}));scene.add(cable);
const lamp=new THREE.SpotLight(0xc0f5f3,20,10,Math.PI/4,.6,1);
let userYaw=0,userPitch=0,orbitYaw=0,orbitPitch=0,lightsOn=true,lightStrength=0,routeYawTarget=0,rovHalfHeight=.55,rovRadius=.72;let surfaceMarker,frontLights,canyonHatching;let geographyData,referenceData,referenceAreaData,terrainBins;let terrain,rov,ship,grid,route=[],routeDepths=[],boatPos=new THREE.Vector3(),playing=false,progress=0,last=performance.now(),ready=false;const contourGroup=new THREE.Group();scene.add(contourGroup);contourGroup.visible=false;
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
const [data,gltf,shipTex,deepRoute,geography,references,referenceArea]=await Promise.all([fetch('assets/terrain-calibrated.json').then(r=>{if(!r.ok)throw Error('No se pudo cargar el terreno');return r.json();}),new GLTFLoader().loadAsync('assets/rov.glb?v=20261218-detalle'),new THREE.TextureLoader().loadAsync('assets/falkor.png'),fetch('assets/route-calibrated.json').then(r=>{if(!r.ok)throw Error('No se pudo cargar el recorrido');return r.json();}),fetch('assets/geography.json').then(r=>r.json()),fetch('assets/canyon-references.json').then(r=>r.json()),fetch('assets/reference-area.json').then(r=>r.json())]);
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
rov=new THREE.Group();const obj=gltf.scene;obj.traverse(part=>{if(!part.isMesh)return;for(const material of (Array.isArray(part.material)?part.material:[part.material])){material.fog=false;material.opacity=1;if(material.isMeshStandardMaterial){material.metalness=0;material.roughness=.8;material.emissive.set(0xffffff);material.emissiveMap=material.map;material.emissiveIntensity=.4;}material.needsUpdate=true;}});paintRovName(obj);const box=new THREE.Box3().setFromObject(obj),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),scale=1.45/Math.max(size.x,size.y,size.z);rovHalfHeight=size.y*scale*.5;rovRadius=Math.hypot(size.x,size.z)*scale*.5;obj.position.sub(center);const inner=new THREE.Group();inner.add(obj);inner.scale.setScalar(scale);rov.add(inner);scene.add(rov);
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
 const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:lensTexture,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));halo.position.copy(origin).addScaledVector(lightDirection,.025);halo.scale.set(.16,.16,1);halo.userData.frontFixture=true;frontLights.add(halo);

 const beam=new THREE.Mesh(new THREE.CylinderGeometry(.95,.023,3.8,48,1,true),beamMaterial);beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),lightDirection);beam.position.copy(origin).addScaledVector(lightDirection,1.9);frontLights.add(beam);
}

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
function updatePosition(){if(!ready)return;const p=keepRovAboveTerrain(positionAt(progress),rov.scale.x);rov.position.copy(p);let depthReference;
if(progress<.24)depthReference=1200*THREE.MathUtils.smoothstep(progress,0,.24);
else if(progress<.64)depthReference=1200;
else if(progress<.91)depthReference=THREE.MathUtils.lerp(1200,routeDepths[0]-50,THREE.MathUtils.smoothstep(progress,.64,.88));
else {const f=THREE.MathUtils.clamp((progress-.91)/.07,0,1)*(routeDepths.length-1),i=Math.min(routeDepths.length-2,Math.floor(f));depthReference=THREE.MathUtils.lerp(routeDepths[i],routeDepths[i+1],f-i)-50;}
depthReference=Math.min(4500,Math.max(0,depthReference));const simulatedMeters=Math.round(depthReference/10)*10;$('depth-value').textContent=new Intl.NumberFormat('es-AR').format(simulatedMeters)+' m';if(progress>.91){const before=positionAt(Math.max(.91,Math.min(.972,progress-.008))),after=positionAt(Math.min(.9799,progress+.008));const dx=after.x-before.x,dz=after.z-before.z;if(dx*dx+dz*dz>1e-8)routeYawTarget=Math.atan2(dx,dz)+Math.PI/2;}else{routeYawTarget=0;}const a=boatPos.clone().add(new THREE.Vector3(0,.1,0)),b=p.clone().add(new THREE.Vector3(0,rovHalfHeight*rov.scale.x,0));const points=[];for(let i=0;i<32;i++){const t=i/31,v=a.clone().lerp(b,t);v.x+=Math.sin(t*Math.PI)*Math.min(1,(a.y-b.y)*.05);points.push(v);}cable.geometry.setFromPoints(points);lamp.position.copy(p).add(new THREE.Vector3(0,.1,.3));lamp.target.position.copy(p).add(new THREE.Vector3(0,-2,1));$('percent').textContent=Math.round(progress*100)+' %';$('progress').value=Math.round(progress*1000);$('phase').textContent=progress===0?'En superficie':progress<.58?'Descendiendo':progress<.65?'Llegada al fondo':progress<1?'Dentro del canal':'Recorrido completo';}
$('play').onclick=()=>{if(progress>=1)progress=0;playing=!playing;$('play').textContent=playing?'Pausar':progress===0?'Iniciar descenso':'Continuar';};$('restart').onclick=()=>{playing=false;progress=0;updatePosition();$('play').textContent='Iniciar descenso';};$('progress').oninput=e=>{playing=false;progress=Number(e.target.value)/1000;updatePosition();$('play').textContent=progress===0?'Iniciar descenso':'Continuar';};$('contours').onchange=e=>contourGroup.visible=e.target.checked;$('overview').onclick=()=>{$('follow').checked=false;camera.position.set(36,12,48);controls.target.set(0,-10,0);};controls.addEventListener('start',()=>{$('follow').checked=false;});
const cameraGoal=new THREE.Vector3(),targetGoal=new THREE.Vector3();
const terrainCenter=new THREE.Vector3(0,-40,0);
const canyonSystemAnchors=[];
// Burbujas decorativas: nacen al avanzar el descenso y siguen subiendo al parar.
const bubbleCount=42,bubblePositions=new Float32Array(bubbleCount*3),bubbleAlpha=new Float32Array(bubbleCount),bubbleSizes=new Float32Array(bubbleCount);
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
 const emitting=(descending||inspecting)&&now<bubbleEmitUntil&&!calmMotion;
 bubbleEmission=emitting?Math.min(4,bubbleEmission+dt*15):0;
 for(let i=0;i<bubbleCount;i++){
  const bubble=bubbleParticles[i],j=i*3;
  if(bubble.life<=0&&bubbleEmission>=1){
   bubbleEmission-=1;bubble.maxLife=2.3+Math.random()*1.4;bubble.life=bubble.maxLife;bubble.speed=.8+Math.random()*.65;bubble.driftX=(Math.random()-.5)*.35;bubble.driftZ=(Math.random()-.5)*.35;
   bubblePositions[j]=rov.position.x+(Math.random()-.5)*.65*rov.scale.x;bubblePositions[j+1]=rov.position.y+rovHalfHeight*rov.scale.x+Math.random()*.55;bubblePositions[j+2]=rov.position.z+(Math.random()-.5)*.5*rov.scale.x;
   bubbleSizes[i]=(inspecting?3.5:2.8)+Math.random()*(inspecting?3.5:2.6);
  }
  if(bubble.life>0){bubble.life=Math.max(0,bubble.life-dt);bubblePositions[j]+=bubble.driftX*dt;bubblePositions[j+1]+=bubble.speed*dt;bubblePositions[j+2]+=bubble.driftZ*dt;const age=1-bubble.life/bubble.maxLife;bubbleAlpha[i]=Math.sin(age*Math.PI)*.85+.2*(1-age);}else bubbleAlpha[i]=0;
 }
 bubbles.visible=progress<1&&bubbleParticles.some(b=>b.life>0);
 bubbleGeometry.attributes.position.needsUpdate=true;bubbleGeometry.attributes.bubbleAlpha.needsUpdate=true;bubbleGeometry.attributes.bubbleSize.needsUpdate=true;
}

function animate(now){
 requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.05);last=now;
 if(ship){ship.position.y=2.1+Math.sin(now*.00065)*.035;const surfaceFade=1-THREE.MathUtils.smoothstep(progress,.18,.26);ship.material.opacity=1;ship.visible=surfaceFade>.005;}
 if(ready){
  const inspectionScale=THREE.MathUtils.smoothstep(progress,.24,.34)*(1-THREE.MathUtils.smoothstep(progress,.54,.64));
  const displayScale=THREE.MathUtils.lerp(.55,1,inspectionScale);
  rov.scale.setScalar(displayScale);
  rov.position.copy(keepRovAboveTerrain(positionAt(progress),displayScale));
  const cablePositions=cable.geometry.attributes.position;
  if(cablePositions){cablePositions.setXYZ(cablePositions.count-1,rov.position.x,rov.position.y+rovHalfHeight*displayScale,rov.position.z);cablePositions.needsUpdate=true;}
  const close=THREE.MathUtils.smoothstep(progress,.24,.34)*(1-THREE.MathUtils.smoothstep(progress,.54,.64));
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
  const travelDistance=THREE.MathUtils.lerp(52,10,THREE.MathUtils.smoothstep(progress,.91,.98));const distance=THREE.MathUtils.lerp(travelDistance,fitClose,close);
  targetGoal.copy(rov.position);targetGoal.y+=close>.2?.05:.6;
  const offset=new THREE.Vector3(distance*.55,THREE.MathUtils.lerp(distance*(.23+orbitPitch),distance*.035,close),distance);
  if(progress>=.64)offset.applyAxisAngle(new THREE.Vector3(0,1,0),orbitYaw);
  cameraGoal.copy(rov.position).add(offset);
  const overviewScale=Math.max(1,.88/camera.aspect);
  const overviewOffset=new THREE.Vector3(24,34+orbitPitch*25,42).multiplyScalar(overviewScale).applyAxisAngle(new THREE.Vector3(0,1,0),orbitYaw);
  cameraGoal.lerp(terrainCenter.clone().add(overviewOffset),general);
  targetGoal.lerp(terrainCenter,general);
  if(progress>=.54){const descentView=THREE.MathUtils.smoothstep(progress,.64,.80);cameraGoal.y=THREE.MathUtils.lerp(-11.8,-24,descentView)+orbitPitch*12;if(progress>.91)cameraGoal.y=THREE.MathUtils.lerp(-24,rov.position.y+4,THREE.MathUtils.smoothstep(progress,.91,.98))+orbitPitch*12;}
  // Tras la llegada, vuelve a encuadrar todo el terreno antes del fundido.
  const finalOverview=THREE.MathUtils.smoothstep(progress,.99,1.075);
  const finalDistance=40/Math.sin(THREE.MathUtils.degToRad(camera.fov)*.5)*Math.max(1,1/camera.aspect)*1.05;
  const finalOffset=new THREE.Vector3(0,.85,1).normalize().multiplyScalar(finalDistance).applyAxisAngle(new THREE.Vector3(0,1,0),orbitYaw);
  cameraGoal.lerp(terrainCenter.clone().add(finalOffset),finalOverview);
  targetGoal.lerp(terrainCenter,finalOverview);
  // El ROV conserva el tamaño reducido en la vista general.
  cable.material.opacity=THREE.MathUtils.lerp(.75,.95,finalOverview);
  const darkening=THREE.MathUtils.smoothstep(progress,1.13,1.22);
  terrain.material.color.set(0x6cbbce).lerp(new THREE.Color(0x24425d),darkening*.7);
  contourGroup.children.forEach(line=>line.material.opacity=.55*reveal*(1-darkening*.55));
  const smooth=1-Math.exp(-dt*4);camera.position.lerp(cameraGoal,smooth);controls.target.lerp(targetGoal,smooth);
  camera.lookAt(controls.target);
  // Sigue el rumbo por el arco más corto y conserva la orientación al detenerse.
  const routeTurn=THREE.MathUtils.euclideanModulo(routeYawTarget-rov.rotation.y+Math.PI,Math.PI*2)-Math.PI;
  rov.rotation.y+=THREE.MathUtils.clamp(routeTurn*(1-Math.exp(-dt*1.8)),-dt*.55,dt*.55);
  const vehicle=rov.children[0];
  const inspecting=progress>=.24&&progress<=.64;
  if(vehicle){
   const turn=THREE.MathUtils.clamp((progress-.34)/.20,0,1);
   const cameraYaw=Math.atan2(camera.position.x-rov.position.x,camera.position.z-rov.position.z);
   const desiredYaw=(inspecting?cameraYaw+turn*Math.PI*2:0)+userYaw;
   vehicle.rotation.x=0;vehicle.rotation.z=0;
   const yawDelta=inspecting?desiredYaw-vehicle.rotation.y:THREE.MathUtils.euclideanModulo(desiredYaw-vehicle.rotation.y+Math.PI,Math.PI*2)-Math.PI;
   vehicle.rotation.y+=yawDelta*(1-Math.exp(-dt*(inspecting?11:1.8)));
  }
  const forward=new THREE.Vector3(-1,0,0).applyQuaternion(vehicle.getWorldQuaternion(new THREE.Quaternion())).normalize();
  const toCamera=camera.position.clone().sub(rov.position);toCamera.y=0;toCamera.normalize();
  const frontal=THREE.MathUtils.smoothstep(forward.dot(toCamera),.25,.82);
  const targetStrength=lightsOn?(inspecting?frontal:1):0;
  lightStrength+=(targetStrength-lightStrength)*(1-Math.exp(-dt*5));
  const strength=lightStrength;
  if(frontLights){frontLights.visible=strength>.005;frontLights.traverse(part=>{if(part.isSpotLight)part.intensity=6*strength*(1+finalOverview*.6);if(part.userData.frontFixture)part.material.opacity=strength;if(part.material?.uniforms?.glow)part.material.uniforms.glow.value=strength*(1+finalOverview);});}
  marineParticles.position.copy(rov.position);
  marineParticles.visible=progress>.02&&progress<1.16;
  marineMaterial.uniforms.time.value=calmMotion?0:now/1000;
  marineMaterial.uniforms.lightOrigin.value.copy(rov.position);
  marineMaterial.uniforms.lightForward.value.copy(forward);
  marineMaterial.uniforms.strength.value=strength;
  updateRovBubbles(dt,now);
  $('light-toggle').hidden=close<.3||(inspecting&&frontal<.1);const closingFade=THREE.MathUtils.smoothstep(progress,1.20,1.30);$('scene-fade').style.opacity=closingFade;$('depth-counter').style.opacity=1-closingFade;
 }
 controls.update();updateHorizon();updateStoryLabels();renderer.render(scene,camera);
}
requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight);});

const waterPalette=[{p:0,c:new THREE.Color('#276f98')},{p:.25,c:new THREE.Color('#195780')},{p:.55,c:new THREE.Color('#0b2c4c')},{p:1,c:new THREE.Color('#020a17')}];
function updateWaterColor(){const descentColor=progress<.24?progress/.24*.32:progress<.64?.32:.32+(progress-.64)/.36*.68;let i=0;while(i<waterPalette.length-2&&descentColor>waterPalette[i+1].p)i++;const a=waterPalette[i],b=waterPalette[i+1],t=THREE.MathUtils.smoothstep(descentColor,a.p,b.p);waterColor.copy(a.c).lerp(b.c,t);scene.fog.color.copy(waterColor);}
let descentHintDismissed=false;
function scrollPosition(){const track=document.getElementById('scroll-track'),r=track.getBoundingClientRect();if(-r.top>2)descentHintDismissed=true;const scrollFraction=THREE.MathUtils.clamp(-r.top/Math.max(1,r.height-innerHeight),0,1);const descentFraction=Math.min(scrollFraction/.60,1);progress=scrollFraction<=.60?(descentFraction<.45?descentFraction/.45*.24:.24+(descentFraction-.45)/.55*.76):1+(scrollFraction-.60)/.40*.50;updateWaterColor();updatePosition();}
addEventListener('scroll',scrollPosition,{passive:true});addEventListener('resize',scrollPosition);scrollPosition();
let drag=null;renderer.domElement.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY};if(e.pointerType==='mouse')renderer.domElement.setPointerCapture(e.pointerId);});renderer.domElement.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(e.pointerType==='mouse'||Math.abs(dx)>Math.abs(dy)){if(progress>=.64){orbitYaw+=dx*.01;orbitPitch=THREE.MathUtils.clamp(orbitPitch+dy*.003,-.15,.8);}else{userYaw+=dx*.012;userPitch=0;}}drag={x:e.clientX,y:e.clientY};});for(const event of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(event,()=>drag=null);
document.getElementById('light-toggle').onclick=()=>{lightsOn=!lightsOn;if(frontLights)frontLights.visible=lightsOn;document.getElementById('light-toggle').setAttribute('aria-pressed',String(lightsOn));document.getElementById('light-toggle').setAttribute('aria-label',lightsOn?'Apagar luces del ROV':'Encender luces del ROV');};

const horizonCanvas=document.createElement('canvas');
horizonCanvas.setAttribute('aria-hidden','true');
Object.assign(horizonCanvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'0'});
host.prepend(horizonCanvas);
Object.assign(renderer.domElement.style,{position:'relative',zIndex:'1'});
$('light-toggle').style.zIndex='3';$('loading').style.zIndex='4';
const horizonContext=horizonCanvas.getContext('2d');
const calmMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
let horizonPaintTime=0,lastSurfaceY=NaN;
function updateHorizon(){
 camera.updateMatrixWorld();
 const w=host.clientWidth,h=host.clientHeight,dpr=Math.min(devicePixelRatio,1.5);
 const surfaceY=progress>=.26?-12:(ready?(1-boatPos.clone().project(camera).y)/2:.5)*h;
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
const terrainCopy="Talud continental\nfrente a Chubut\nRecorrido ilustrativo\nFondo: 3.400–4.300 m";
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
 intro.style.opacity=1-THREE.MathUtils.smoothstep(progress,.035,.14);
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
 label.style.opacity=labelAlpha*.65*timedFade;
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
 const systemAlpha=THREE.MathUtils.smoothstep(progress,1.025,1.075)*(1-THREE.MathUtils.smoothstep(progress,1.115,1.16));
 $('canyon-system-labels').style.opacity=systemAlpha;
 $('scale-note').style.opacity=systemAlpha;
 ['ameghino-system','brown-system'].forEach((id,i)=>{
  const feature=referenceData.features[i];const q=new THREE.Vector3(feature.x,height(feature.x,feature.z)+.04,feature.z).project(camera);
  const x=(q.x+1)*w/2,y=(1-q.y)*h/2;
  const group=$(id),labelX=Math.max(18,x-Math.min(180,w*.29)),labelY=y-12;
  const line=group.querySelector('line'),dot=group.querySelector('circle'),text=group.querySelector('text');
  line.setAttribute('x1',x);line.setAttribute('y1',y);line.setAttribute('x2',labelX+100);line.setAttribute('y2',y);
  dot.setAttribute('cx',x);dot.setAttribute('cy',y);
  text.setAttribute('transform',`translate(${labelX},${labelY})`);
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
 $('reference-area-outline').style.opacity=THREE.MathUtils.smoothstep(progress,1.025,1.075)*(1-THREE.MathUtils.smoothstep(progress,1.30,1.34));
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
