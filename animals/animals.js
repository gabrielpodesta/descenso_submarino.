import {closing} from './closing.js?v=short-v28';
import {bindAnimalGestures} from './gestures.js?v=gestos-v32';
import {intro} from './editorial.js?v=parrafos-v21';
import {animals} from './data.js?v=sin-preview-v36';

const root=document.querySelector('#animals');
root.innerHTML=`<header class="animals-intro"><p class="animals-eyebrow">${intro.eyebrow}</p><h2 id="animals-title">${intro.title}</h2>${[intro.copy,...intro.paragraphs].map(copy=>`<p class="animals-intro-copy">${copy}</p>`).join('')}</header>
<div id="animals-journey" class="animals-journey"><div class="animals-sticky"><button type="button" class="animals-arrow animals-prev" aria-label="Animal anterior">‹</button><button type="button" class="animals-arrow animals-next" aria-label="Animal siguiente">›</button><div class="animals-visual" tabindex="0" role="group" aria-label="Visor del animal: arrastrá para girar; usá más y menos para acercar o alejar"><div class="animals-object"><img class="animals-photo" alt="" draggable="false"></div><p class="animals-status" role="status"></p><div class="animals-tools"><span class="animals-rotate-symbol" role="img" aria-label="Se puede girar arrastrando"><svg viewBox="0 0 32 32" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M24 11a9.5 9.5 0 1 0 1 8M24 5v6h-6"/></g></svg></span><button type="button" data-action="in" aria-label="Acercar">+</button><button type="button" data-action="out" aria-label="Alejar">−</button></div></div>
<article class="animals-card"><p class="animals-count"></p><h3></h3><i class="animals-latin"></i><p class="animals-description"></p><div class="animals-meta"></div><p class="animals-instructions"></p></article>
</div></div><p class="animals-end">Las vistas se presentan sin escala comparativa de tamaño.</p>`;
const closingSection=document.createElement('section');
closingSection.className='animals-closing';closingSection.setAttribute('aria-labelledby','animals-closing-title');
const closingTitle=document.createElement('h2');closingTitle.id='animals-closing-title';closingTitle.textContent=closing.title;closingSection.appendChild(closingTitle);
for(const copy of closing.paragraphs){const p=document.createElement('p');p.className='animals-intro-copy';p.textContent=copy;closingSection.appendChild(p);}
const closingMedia=document.createElement('div');closingMedia.className='animals-closing-media';
if(closing.videoEmbed){
 const iframe=document.createElement('iframe');iframe.src=closing.videoEmbed;iframe.title=closing.videoTitle;iframe.loading='lazy';iframe.allow='accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen';iframe.allowFullscreen=true;iframe.referrerPolicy='strict-origin-when-cross-origin';closingMedia.appendChild(iframe);
}else if(closing.videoSrc){
 const video=document.createElement('video');video.src=closing.videoSrc;video.controls=true;video.playsInline=true;video.preload='metadata';video.setAttribute('aria-label',closing.videoTitle);closingMedia.appendChild(video);
}else{
 closingMedia.classList.add('is-placeholder');closingMedia.setAttribute('role','img');closingMedia.setAttribute('aria-label','Espacio reservado para un video vertical en formato 9:16');
 const label=document.createElement('p');label.textContent='Video vertical';const detail=document.createElement('small');detail.textContent='9:16 · Video por definir';closingMedia.append(label,detail);
}
const closingFrame=document.createElement('div');closingFrame.className='animals-video-frame';closingFrame.appendChild(closingMedia);closingSection.appendChild(closingFrame);
if(closing.videoLink){const link=document.createElement('a');link.className='animals-video-link';link.href=closing.videoLink;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Ver en YouTube';closingFrame.appendChild(link);}
root.appendChild(closingSection);
const $=s=>root.querySelector(s),journey=$('.animals-journey'),visual=$('.animals-visual'),object=$('.animals-object'),photo=$('.animals-photo'),card=$('.animals-card'),status=$('.animals-status');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
let current=-1,progress=0,visible=false,dirty=true,THREE,loader,renderer,scene,camera,activeObject,initPromise;
let gestureController,pepinoFill;
const mobileLayout=matchMedia('(max-width:600px)');
const maxZoom=()=>mobileLayout.matches?2:2.8;
const presentationScale=()=>mobileLayout.matches?1.24:1.22;
let pose={x:0,y:0,zoom:1};
const models=new Map(),pending=new Map();

function updateInteraction(){
 const model=!!animals[current]?.model;
 visual.classList.toggle('is-rotating',model);
 visual.setAttribute('aria-label',model?(mobileLayout.matches?'Arrastrá para girar. Con dos dedos podés girar y ampliar.':'Arrastrá para girar. Usá más y menos para ampliar.'):(mobileLayout.matches?'Imagen del animal. Pellizcá con dos dedos para ampliar.':'Imagen del animal. Usá más y menos para ampliar.'));
 $('.animals-rotate-symbol').hidden=!model;
 $('.animals-instructions').hidden=model;
 $('.animals-instructions').textContent=model?'':'Imagen de referencia';
}
function resetPose(){pose={x:0,y:0,z:0,zoom:1,...animals[current]?.initialView};gestureController?.reset();dirty=true;}
function select(index){
 current=index;resetPose();const a=animals[index];
 $('.animals-count').textContent=`${String(index+1).padStart(2,'0')} / ${String(animals.length).padStart(2,'0')}`;
 $('h3').textContent=a.name;$('.animals-latin').textContent=a.latin;$('.animals-description').textContent=a.description;
 const facts=[];
 if(a.depth)facts.push(`<p><strong>Profundidad:</strong> ${a.depth} m</p>`);
 if(a.location)facts.push(`<p><strong>Localización:</strong><br>${a.location}</p>`);
 if(a.taxonomists)facts.push(`<p><strong>Taxónomos:</strong> ${a.taxonomists}</p>`);
 if(a.status)facts.push(`<p>${a.status}</p>`);
 $('.animals-meta').innerHTML=facts.join('');
 updateInteraction();
 $('.animals-prev').disabled=index===0;$('.animals-next').disabled=index===animals.length-1;
 photo.hidden=true;photo.removeAttribute('src');photo.alt=a.name;
 if(a.image){photo.src=`assets/animals/images/${a.image}`;photo.hidden=false;}
 if(activeObject){scene.remove(activeObject);activeObject=null;}
 if(renderer)renderer.domElement.hidden=true;
 status.textContent=index===2&&a.model?'Cargando modelo 3D…':'';
 if(a.model){ensureScene().then(()=>loadModel(index)).catch(failed);}
 if(visible)preloadNext();
}
function failed(error){console.error('Visor de animales:',error);if(!animals[current]?.image){photo.hidden=true;status.textContent='No se pudo cargar el modelo 3D';}else{status.textContent='Se muestra la imagen de referencia';}}
function ensureScene(){
 if(initPromise)return initPromise;
 initPromise=(async()=>{
  const [three,addon,meshopt]=await Promise.all([import('three'),import('three/addons/loaders/GLTFLoader.js'),import('../vendor/meshopt_decoder.mjs')]);THREE=three;loader=new addon.GLTFLoader().setMeshoptDecoder(meshopt.MeshoptDecoder);
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(42,1,.01,100);camera.position.z=3;
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
  renderer.setClearColor(0,0);renderer.domElement.hidden=true;renderer.domElement.setAttribute('aria-hidden','true');object.prepend(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xffffff,0x263b49,2));
  const key=new THREE.DirectionalLight(0xfff5eb,2.3);key.position.set(-3,4,5);scene.add(key);
  const fill=new THREE.DirectionalLight(0xc9eaff,1.2);fill.position.set(3,1,-2);scene.add(fill);
  pepinoFill=new THREE.DirectionalLight(0xffffff,1.4);pepinoFill.position.set(0,-1,5);scene.add(pepinoFill);
  resize();
 })();return initPromise;
}
async function loadModel(index){
 const mobile=mobileLayout.matches,key=`${mobile?'mobile':'desktop'}:${index}`;
 const selected=()=>current===index&&mobileLayout.matches===mobile;
 if(models.has(key)){if(selected())showModel(models.get(key));return;}
 if(pending.has(key))return pending.get(key);
 const task=(async()=>{
  const gltf=await loader.loadAsync(`assets/animals/models/${mobile?'mobile/':''}${animals[index].model}?v=sin-perdida-v35`);
  gltf.scene.traverse(n=>{if(!n.isMesh)return;for(const m of(Array.isArray(n.material)?n.material:[n.material])){if(!m?.isMeshStandardMaterial)continue;m.metalness=0;if(index===0)m.aoMapIntensity=.35;m.roughness=Math.max(.55,m.roughness);if(index===1){m.transparent=false;m.opacity=1;m.depthWrite=true;m.side=THREE.DoubleSide;}m.needsUpdate=true;}});
  const box=new THREE.Box3().setFromObject(gltf.scene),size=box.getSize(new THREE.Vector3()),length=size.length();
  if(!Number.isFinite(length)||length<=0)throw Error('Modelo vacío');
  const group=new THREE.Group();gltf.scene.position.sub(box.getCenter(new THREE.Vector3()));group.add(gltf.scene);group.scale.setScalar(2/length);group.userData.size=size.multiplyScalar(2/length);group.userData.mobile=mobile;models.set(key,group);
  if(selected())showModel(group);
 })().catch(error=>{if(selected())failed(error);else console.error('Modelo de referencia:',error);}).finally(()=>pending.delete(key));pending.set(key,task);return task;
}
function showModel(group){
 if(activeObject)scene.remove(activeObject);activeObject=group;scene.add(group);photo.hidden=true;
 // Preparar el primer fotograma antes de mostrar el lienzo evita destellos del animal anterior.
 renderer.domElement.hidden=true;renderModel();renderer.domElement.hidden=false;status.textContent='';dirty=true;
}
function preloadNext(){if(mobileLayout.matches)return;const next=current+1;if(animals[next]?.model)ensureScene().then(()=>loadModel(next)).catch(()=>{});}
function resize(){
 pose.zoom=clamp(pose.zoom,.7,maxZoom());
 if(renderer){
  const w=visual.clientWidth,h=Math.max(1,visual.clientHeight),overscan=mobileLayout.matches?2:3;
  // Lienzo transparente más amplio que la columna: el animal puede salir de ella.
  const pixelBudget=mobileLayout.matches?1100000:3600000,maxPixelRatio=mobileLayout.matches?1.25:1.5;
  renderer.setPixelRatio(Math.min(devicePixelRatio,maxPixelRatio,Math.sqrt(pixelBudget/(w*h*overscan*overscan))));
  renderer.setSize(w*overscan,h*overscan,false);
  Object.assign(renderer.domElement.style,{width:(overscan*100)+'%',height:(overscan*100)+'%',left:((1-overscan)*50)+'%',top:((1-overscan)*50)+'%'});
  camera.aspect=w/h;camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(42)/2)*overscan));camera.updateProjectionMatrix();
 }
 dirty=true;
}
new ResizeObserver(resize).observe(visual);
mobileLayout.addEventListener('change',()=>{resize();updateInteraction();if(animals[current]?.model)ensureScene().then(()=>loadModel(current)).catch(failed);});
function scrollUpdate(){
 const r=journey.getBoundingClientRect(),travel=Math.max(1,r.height-innerHeight),total=animals.length;
 visible=r.top<innerHeight&&r.bottom>0;
 if(!visible)return;
 const at=clamp(-r.top/travel)*total,index=Math.min(total-1,Math.floor(at));progress=at-index;
 if(index!==current)select(index);
 const enter=smooth(progress/.18),cardEnter=smooth((progress-.08)/.16),exit=index<total-1?smooth((progress-.82)/.18):0;
 object.style.transform=reduced.matches?'none':`translateX(${((1-enter)*.85-exit)*visual.clientWidth}px) scale(${.88+.12*enter})`;
 object.style.opacity=String(reduced.matches?1:enter*(1-exit));
 card.style.opacity=String(reduced.matches?1:cardEnter*(1-exit));
 card.style.transform=reduced.matches?'none':`translateX(${(1-cardEnter)*32-exit*28}px)`;
 $('.animals-tools').style.opacity=String(reduced.matches?1:enter*(1-exit));
 $('.animals-tools').inert=!reduced.matches&&(enter<.95||exit>.05);
 dirty=true;
}
window.addEventListener('scroll',scrollUpdate,{passive:true});window.addEventListener('resize',scrollUpdate);reduced.addEventListener('change',scrollUpdate);
// Sólo se importa Three.js cuando el lector se aproxima a las fichas.
new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){if(current<0)select(0);else if(animals[current].model)ensureScene().then(()=>loadModel(current)).catch(failed);}},{rootMargin:'600px'}).observe(journey);
function goToAnimal(index){
 index=clamp(index,0,animals.length-1);
 const top=scrollY+journey.getBoundingClientRect().top,travel=journey.offsetHeight-innerHeight;
 window.scrollTo({top:top+travel*((index+.40)/animals.length),behavior:reduced.matches?'instant':'smooth'});
}
$('.animals-prev').addEventListener('click',()=>goToAnimal(current-1));
$('.animals-next').addEventListener('click',()=>goToAnimal(current+1));
function action(name){
 if(name==='in')pose.zoom=clamp(pose.zoom*1.15,.7,maxZoom());
 if(name==='out')pose.zoom=clamp(pose.zoom/1.15,.7,maxZoom());
 if(name==='left'&&animals[current]?.model)pose.y-=.28;
 if(name==='right'&&animals[current]?.model)pose.y+=.28;
 if(name==='reset'){resetPose();updateInteraction();}
 dirty=true;
}
$('.animals-tools').addEventListener('click',e=>{const b=e.target.closest('button');if(b)action(b.dataset.action);});
visual.addEventListener('keydown',e=>{const a={ArrowLeft:'left',ArrowRight:'right','+':'in','=':'in','-':'out','0':'reset'}[e.key];if(a){e.preventDefault();action(a);}});
gestureController=bindAnimalGestures(visual,{
 getPose:()=>pose,setPose:value=>{pose=value;dirty=true;},canRotate:()=>!!animals[current]?.model,
 getMaxZoom:maxZoom,onInteracted:()=>{},onReset:()=>{resetPose();updateInteraction();}
});
function frame(){
 requestAnimationFrame(frame);if(!visible||document.hidden||!dirty)return;dirty=false;
 if(!photo.hidden)photo.style.transform=`scale(${pose.zoom*presentationScale()})`;
 if(renderer&&activeObject&&!renderer.domElement.hidden)renderModel();
}
function renderModel(){
 activeObject.rotation.set(pose.x,pose.y,0);if(pose.z)activeObject.rotateOnWorldAxis(new THREE.Vector3(0,0,1),pose.z);const d=activeObject.userData.size;const vertical=THREE.MathUtils.degToRad(42)/2,horizontal=Math.atan(Math.tan(vertical)*camera.aspect);const fit=Math.max((d.x*.5+d.z*.18)/Math.tan(horizontal),(d.y*.5+d.z*.10)/Math.tan(vertical))+d.z*.5;camera.position.z=fit*1.08;camera.zoom=pose.zoom*presentationScale();renderer.toneMappingExposure=current===0?1.55:1;pepinoFill.visible=current===0;camera.updateProjectionMatrix();renderer.render(scene,camera);
}
scrollUpdate();requestAnimationFrame(frame);
