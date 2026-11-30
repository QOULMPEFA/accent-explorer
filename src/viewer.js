import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const $=id=>document.getElementById(id);
const versions={
 ice:{label:'燃油版',spec:'1.5 L 汽油机 · 六速手动 · 前轮驱动',order:['engine','transmission','cooling','fuelTank','exhaust','chassis','body'],pins:['engine','transmission','cooling','fuelTank']},
 mhev:{label:'48V 轻混版',spec:'1.5 L 汽油机 · 48V ISG · 前轮驱动',order:['engine','transmission','isg','battery48v','cooling','fuelTank','exhaust','chassis','body'],pins:['engine','transmission','isg','battery48v']},
 bev:{label:'纯电版',spec:'50 kWh 动力电池 · 后轮驱动',order:['motor','controller','battery','modules','cooling','chassis','body'],pins:['motor','controller','battery','modules']}
};
const params=new URLSearchParams(location.search);
const initialModel=Object.hasOwn(versions,params.get('model'))?params.get('model'):'mhev';
const assetVersion='axis-paths-1';
const pathFor=k=>'./models/accent-'+k+'.glb?v='+assetVersion;
const stillFor=k=>'./assets/studio-'+k+'.jpg?v='+assetVersion;
const status=$('status');
function errorMessage(message,k){
 status.replaceChildren(document.createTextNode(message+' '));const a=document.createElement('a');a.href=pathFor(k);a.textContent='下载 GLB';status.append(a);
}
function start(){
 const canvas=$('canvas'),view=$('viewport'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0x000000,0);
 renderer.toneMapping=T.AgXToneMapping;renderer.toneMappingExposure=1.06;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.VSMShadowMap;
 const scene=new T.Scene(),pm=new T.PMREMGenerator(renderer),room=new RoomEnvironment(),fallback=pm.fromScene(room,.04);
 scene.environment=fallback.texture;scene.environmentIntensity=.83;room.dispose();
 new HDRLoader().load('./assets/studio.hdr',hdr=>{
  hdr.mapping=T.EquirectangularReflectionMapping;const studio=pm.fromEquirectangular(hdr);
  scene.environment=studio.texture;scene.environmentRotation.y=.42;hdr.dispose();fallback.dispose();pm.dispose();refresh();
 },undefined,()=>pm.dispose());
 const hemi=new T.HemisphereLight(0xf4faff,0xb9beb4,.61);scene.add(hemi);
 const key=new T.DirectionalLight(0xffedd6,2.35);key.position.set(-2.8,9.2,3.8);key.target.position.set(0,.9,0);
 key.castShadow=true;const sh=key.shadow;sh.mapSize.setScalar(512);sh.radius=17;sh.blurSamples=14;
 Object.assign(sh.camera,{left:-5.7,right:5.7,top:6.0,bottom:-5.3,near:.1,far:24});sh.camera.updateProjectionMatrix();sh.normalBias=.014;sh.bias=-.00017;scene.add(key,key.target);
 const rim=new T.DirectionalLight(0xd9e9ff,1.35);rim.position.set(4,5,-3);scene.add(rim);
 const fill=new T.DirectionalLight(0xffffff,.42);fill.position.set(2,3,5);scene.add(fill);
 const ground=new T.Mesh(new T.PlaneGeometry(120,120),new T.ShadowMaterial({color:0x384740,opacity:.18,depthWrite:false}));
 ground.rotation.x=-Math.PI/2;ground.position.y=-.004;ground.receiveShadow=true;scene.add(ground);
 const contactLayer=new T.Group();scene.add(contactLayer);
 const ct=document.createElement('canvas');ct.width=ct.height=96;const ctx=ct.getContext('2d'),gr=ctx.createRadialGradient(48,48,0,48,48,46);gr.addColorStop(0,'rgba(22,29,27,.42)');gr.addColorStop(.38,'rgba(33,41,37,.24)');gr.addColorStop(1,'rgba(33,41,37,0)');ctx.fillStyle=gr;ctx.fillRect(0,0,96,96);
 const contactMaterial=new T.MeshBasicMaterial({map:new T.CanvasTexture(ct),transparent:true,depthWrite:false,toneMapped:false});
 function updateContact(root){
  for(const child of [...contactLayer.children]){contactLayer.remove(child);child.geometry.dispose();}
  root.updateMatrixWorld(true);
  root.traverse(n=>{if(!n.isMesh||!n.name.includes('轮胎'))return;
   const b=new T.Box3().setFromObject(n),v=b.getCenter(new T.Vector3());const patch=new T.Mesh(new T.PlaneGeometry(.53,.80),contactMaterial);
   patch.rotation.x=-Math.PI/2;patch.position.set(v.x,-.002,v.z);patch.renderOrder=1;patch.userData.wheel=n.parent;contactLayer.add(patch);
  });
 }
 const camera=new T.OrthographicCamera(-4,4,3,-3,.02,160);
 const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.14;controls.minZoom=.24;controls.maxZoom=20;
 const angle=new T.Vector3(7,4.8,7.8).normalize(),ray=new T.Raycaster(),pointer=new T.Vector2();
 const loader=new GLTFLoader();let model=null,parts=new Map(),current=initialModel,selected='',solo=false,showLabels=true,version=0;
 let upperParts=[],upperPins=[],motionStops=[0,.5,1];
 let mixer=null,action=null,anim=null,dirty=true,raf=0,width=1,height=1,span=5,labels=[],selectionMats=[];
 const tParam=params.get('explode'),initial=tParam!==null&&tParam.trim()!==''&&Number.isFinite(Number(tParam))?Number(tParam):0;
 let t=T.MathUtils.clamp(initial,0,1),upper=params.get('view')==='upper';
 const upperAngle=new T.Vector3(7,8.4,7.8).normalize();
 function refresh(){dirty=true;if(!raf)raf=requestAnimationFrame(draw);}
 controls.addEventListener('change',refresh);
 const project=new T.Vector3(),bounds=new T.Vector3(),local=new T.Vector3();
 function setSize(){
  width=Math.max(view.clientWidth,1);height=Math.max(view.clientHeight,1);renderer.setSize(width,height,false);
  if(model)fit();else projection();refresh();
 }
 function projection(){const aspect=width/height;camera.left=-span*aspect/2;camera.right=-camera.left;camera.top=span/2;camera.bottom=-camera.top;camera.updateProjectionMatrix();}
 function corners(obj,fn){
  obj.traverseVisible(child=>{
   if(!child.isMesh)return;
   const g=child.geometry;if(!g.boundingBox)g.computeBoundingBox();
   const b=g.boundingBox;
   for(let i=0;i<8;i++){local.set(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z);fn(local.applyMatrix4(child.matrixWorld));}
  });
 }
 function fit(){
  if(!model)return;
  const old=t,dir=upper?upperAngle:angle;
  camera.position.copy(dir).multiplyScalar(16);camera.up.set(0,1,0);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const low=new T.Vector3(Infinity,Infinity,Infinity),high=new T.Vector3(-Infinity,-Infinity,-Infinity);
  for(const f of (solo?[old]:upper?motionStops.filter(f=>f>=.5):motionStops)){
   positionParts(f);scene.updateMatrixWorld(true);
   corners(model,p=>{bounds.copy(p).applyMatrix4(camera.matrixWorldInverse);low.min(bounds);high.max(bounds);});
  }
  if(!solo)positionParts(old);if(!Number.isFinite(low.x))return;
  const target=low.clone().add(high).multiplyScalar(.5).applyMatrix4(camera.matrixWorld);
  if(upper&&!solo&&old<.5)target.y-=(1-2*old)*parts.get('body').meta.layer_lift;controls.target.copy(target);camera.position.copy(target).addScaledVector(dir,16);camera.zoom=1;
  const mobile=width<510, reserve=solo?1.30:upper?1.14:mobile?1.24:1.25;
  span=Math.max(.16,(high.y-low.y)*(solo?1.35:1.14),(high.x-low.x)/(width/height)*reserve);
  projection();controls.update();refresh();
 }
 function positionParts(f){if(!action)return;action.time=f*action.getClip().duration;mixer.update(0);}
 function setAmount(f){const previous=t;t=T.MathUtils.clamp(f,0,1);positionParts(t);
  if(upper&&!solo&&parts.has('body')){const dy=(Math.min(t,.5)-Math.min(previous,.5))*2*parts.get('body').meta.layer_lift;controls.target.y+=dy;camera.position.y+=dy;}
  for(const patch of contactLayer.children){patch.userData.wheel.getWorldPosition(local);patch.position.set(local.x,-.002,local.z);}
  if((previous<=.5)!==(t<=.5))makePins();
  const stage=t===0?'整车装配':t<=.5?'垂直分层':'沿装配方向展开';
  $('amount').setAttribute('aria-valuetext',Math.round(t*100)+'% · '+stage);
  for(const b of document.querySelectorAll('[data-stop]'))b.setAttribute('aria-pressed',String(Number(b.dataset.stop)===t));
  $('amount').value=Math.round(t*100);$('percent').textContent=Math.round(t*100)+'%';refresh();}
 function stop(){anim=null;$('play').textContent='▶';$('play').setAttribute('aria-label','播放拆解或复原');}
 function dispose(root){
  if(!root)return;
  const mats=new Set(),geometries=new Set(),textures=new Set();
  root.traverse(n=>{if(n.isMesh){geometries.add(n.geometry);for(const m of [].concat(n.material))mats.add(m);}});
  for(const m of mats){for(const value of Object.values(m))if(value?.isTexture)textures.add(value);m.dispose();}
  textures.forEach(tx=>{tx.dispose();tx.source?.data?.close?.();});geometries.forEach(g=>g.dispose());
 }
 function clearHighlight(){for(const [obj,original,list] of selectionMats){obj.material=original;list.forEach(m=>m.dispose());}selectionMats=[];}
 function readUpperParts(){
  const children=[...parts.values()].filter(p=>p.meta.parent_part==='body');
  const order=p=>Number.isFinite(p.meta.list_order)?p.meta.list_order:Infinity;
  children.sort((a,b)=>order(a)-order(b));
  upperParts=children.map(p=>p.meta.part_id);
  if(!upperParts.length)throw Error('缺少车身与座舱子总成');
  const marked=children.filter(p=>Number.isFinite(p.meta.pin_order));
  marked.sort((a,b)=>a.meta.pin_order-b.meta.pin_order);
  const fixed=upperParts.filter(id=>id==='frame'||/seat|座椅/i.test(id+' '+parts.get(id).meta.label_zh));
  const pairedDoors=upperParts.filter(id=>/door|车门/i.test(id+' '+parts.get(id).meta.label_zh));
  const fallback=[...fixed,...pairedDoors,...upperParts.filter(id=>id==='roof')];
  upperPins=[...new Set([...marked.map(p=>p.meta.part_id),...fallback,...upperParts])].slice(0,4);
 }
 function renderList(){
  $('still').href=stillFor(upper?'upper':current);
  const order=upper?upperParts:versions[current].order;$('parts').replaceChildren();
  for(const part of parts.values())part.button=null;
  for(const [i,id] of order.entries()){
   const p=parts.get(id);if(!p)throw Error('缺少部件 '+id);
   const b=document.createElement('button');b.dataset.part=id;b.addEventListener('click',()=>choose(id));
   const sw=document.createElement('span');sw.className='swatch';sw.style.background=p.meta.color;
   const num=document.createElement('span');num.className='num';num.textContent=String(i+1).padStart(2,'0');
   b.append(sw,document.createTextNode(p.meta.label_zh),num);$('parts').append(b);p.button=b;
  }
  $('count').textContent=order.length+' 组';$('list-title').textContent=upper?'上层零件':'可选总成';
  $('upper').setAttribute('aria-pressed',String(upper));$('upper').textContent=upper?'显示整车':'只看上层';
 }
 function changeView(value,id){
  if(!model)return;stop();upper=value;solo=false;renderList();choose(id||(upper?(upperParts.includes('frame')?'frame':upperParts[0]):'body'));fit();
 }
 function choose(id){
  if(!parts.has(id))return;if(!upper&&parts.get(id).meta.parent_part==='body'){changeView(true,id);return;}selected=id;clearHighlight();const p=parts.get(id);
  p.node.traverse(n=>{
   if(!n.isMesh)return;const original=n.material;
   const list=[].concat(original).map(base=>{const m=base.clone();if(m.emissive){m.emissive.set(p.meta.color);m.emissiveIntensity=.05;}return m;});
   n.material=Array.isArray(original)?list:list[0];selectionMats.push([n,original,list]);
  });
  for(const [k,part] of parts){
   part.button?.setAttribute('aria-pressed',String(k===id));
   const child=part.meta.parent_part==='body';
   if(child)part.node.visible=!solo||id==='body'||k===id;
   else if(k==='body')part.node.visible=!solo||id==='body'||p.meta.parent_part==='body';
   else part.node.visible=!upper&&(!solo||k===id);
  }
  $('selection').textContent=p.meta.label_zh;$('description').textContent=p.meta.description_zh;
  $('isolate').textContent=solo?(upper?'返回上层':'返回整车'):'单独查看';$('isolate').setAttribute('aria-pressed',String(solo));
  contactLayer.visible=!upper&&(!solo||selected==='chassis');ground.visible=contactLayer.visible;if(solo)fit();makePins();refresh();
 }
 function toggleSolo(){if(!model)return;solo=!solo;choose(selected);if(!solo)fit();}
 function makePins(){
  const wrap=$('pins'),layer=$('leaders');wrap.replaceChildren();layer.replaceChildren();labels=[];
  if(!model||!showLabels)return;const ns='http://www.w3.org/2000/svg';
  const middle=current==='bev'?'battery':'engine';
  const layers=t<=.5&&!solo&&!upper;
  const ids=solo?[selected]:upper?[...new Set([...(t>.5?upperPins:[]),selected])]:layers?[...new Set(['body',middle,'chassis',...(selected?[selected]:[])])]:[...new Set([...versions[current].pins,...upperPins.slice(0,2),selected])];
  for(const id of ids){const p=parts.get(id);if(!p)continue;
   const el=document.createElement('button');el.textContent=layers&&id==='body'?'上层 · 车身与座舱':layers&&id===middle?'中层 · '+p.meta.label_zh:layers&&id==='chassis'?'底层 · 车轮与底盘':p.meta.label_zh;el.classList.toggle('chosen',id===selected);el.addEventListener('click',()=>choose(id));wrap.append(el);
   const line=document.createElementNS(ns,'line'),dot=document.createElementNS(ns,'circle');dot.setAttribute('r','3.1');dot.setAttribute('fill',p.meta.color);layer.append(line,dot);
   labels.push({el,line,dot,p});
  }
 }
 function updatePins(){
  if(!labels.length)return;
  const left=[],right=[];
  for(const it of labels){
   const {node}=it.p;node.getWorldPosition(project).project(camera);
   it.x=(project.x*.5+.5)*width;it.y=(.5-project.y*.5)*height;
   const visible=it.x>3&&it.x<width-3&&it.y>3&&it.y<height-3&&project.z>-1&&project.z<1;
   it.el.style.display=visible?'':'none';it.line.style.display=it.dot.style.display=visible?'':'none';if(!visible)continue;
   (it.x<width*.50?left:right).push(it);
  }
  for(const [leftSide,list] of [[true,left],[false,right]]){
   list.sort((a,b)=>a.y-b.y);let last=40;
   for(const it of list){it.hy=Math.max(last+15,it.y-13);last=it.hy+12;}
   let bottom=height-16;for(const it of [...list].reverse()){it.hy=Math.min(it.hy,bottom);bottom=it.hy-29;}
   for(const it of list){
    const w=it.el.offsetWidth,eh=it.el.offsetHeight;
    const lead=width<480?20:Math.min(65,width*.075);
    const px=T.MathUtils.clamp(leftSide?it.x-lead-w:it.x+lead,5,width-w-5);
    const cy=T.MathUtils.clamp(it.hy,14,height-14),edge=leftSide?px+w:px;
    it.el.style.left=px+'px';it.el.style.top=(cy-eh/2)+'px';
    for(const [k,v] of Object.entries({x1:it.x,y1:it.y,x2:edge,y2:cy}))it.line.setAttribute(k,v);
    it.dot.setAttribute('cx',it.x);it.dot.setAttribute('cy',it.y);
   }
  }
 }
 function draw(now){
  raf=0;if(anim){const a=Math.min(1,(now-anim.start)/(4000*Math.abs(anim.to-anim.from)||1));setAmount(anim.from+(anim.to-anim.from)*a);if(a===1)stop();}
  controls.update();if(dirty){dirty=false;renderer.render(scene,camera);updatePins();}
 }
 async function load(k){
  const ticket=++version;stop();clearHighlight();if(model){scene.remove(model);dispose(model);model=null;}
  for(const patch of contactLayer.children){patch.visible=false;}
  if(mixer)mixer.stopAllAction();mixer=null;action=null;parts=new Map();labels=[];solo=false;current=k;$('pins').replaceChildren();$('leaders').replaceChildren();$('parts').replaceChildren();
  $('detail').hidden=true;$('count').textContent='';$('version').textContent=versions[k].label;$('spec').textContent=versions[k].spec;
  $('still').href=stillFor(k);document.querySelectorAll('[data-model]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.model===k)));
  status.textContent='正在载入'+versions[k].label+'…';refresh();
  try{
   const gltf=await loader.loadAsync(pathFor(k));if(ticket!==version){dispose(gltf.scene);return;}
   model=gltf.scene;scene.add(model);
   const clip=T.AnimationClip.findByName(gltf.animations,'Explode');if(!clip)throw Error('缺少拆解动画');
   mixer=new T.AnimationMixer(model);action=mixer.clipAction(clip);action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;model.traverse(n=>{if(n.isMesh){const allMaterials=[].concat(n.material);n.castShadow=allMaterials.every(m=>!m.transparent);n.receiveShadow=true;}const m=n.userData;if(m.part_id)parts.set(m.part_id,{node:n,meta:m});});
   readUpperParts();
   const stops=new Set([0,.5,1]);
   for(const track of clip.tracks)for(const time of track.times)stops.add(T.MathUtils.clamp(time/clip.duration,0,1));
   motionStops=[...stops].sort((a,b)=>a-b);
   renderList();$('detail').hidden=false;status.textContent='';
   updateContact(model);setAmount(t);choose(upper?(upperParts.includes('frame')?'frame':upperParts[0]):versions[k].order[0]);fit();
  }catch(err){if(ticket===version){console.error(err);errorMessage('模型加载失败。请通过 HTTP(S) 打开页面。',k);}}
 }
 const down={x:0,y:0};canvas.addEventListener('pointerdown',e=>{down.x=e.clientX;down.y=e.clientY;});
 canvas.addEventListener('pointerup',e=>{
  if(!model||e.button!==0||Math.hypot(e.clientX-down.x,e.clientY-down.y)>4)return;
  const b=canvas.getBoundingClientRect();pointer.set(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height);ray.setFromCamera(pointer,camera);
  const visible=[];model.traverseVisible(n=>{if(n.isMesh)visible.push(n);});const hits=ray.intersectObjects(visible,false);if(!hits.length)return;
  let obj=hits[0].object;while(obj&&!obj.userData.part_id)obj=obj.parent;if(obj)choose(obj.userData.part_id);
 });
 canvas.addEventListener('keydown',e=>{
  if(!e.key.startsWith('Arrow'))return;e.preventDefault();const s=new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  if(e.key==='ArrowLeft')s.theta-=.13;if(e.key==='ArrowRight')s.theta+=.13;if(e.key==='ArrowUp')s.phi-=.13;if(e.key==='ArrowDown')s.phi+=.13;
  s.makeSafe();camera.position.copy(controls.target).add(new T.Vector3().setFromSpherical(s));controls.update();refresh();
 });
 $('upper').onclick=()=>changeView(!upper);
 $('home').onclick=()=>{if(!model)return;if(solo)toggleSolo();else fit();};
 $('labels').onclick=()=>{showLabels=!showLabels;$('labels').setAttribute('aria-pressed',String(showLabels));makePins();refresh();};
 $('isolate').onclick=toggleSolo;$('amount').oninput=e=>{stop();if(solo)toggleSolo();setAmount(Number(e.target.value)/100);};
 $('play').onclick=()=>{if(!model)return;if(anim){stop();return;}if(solo)toggleSolo();anim={start:performance.now(),from:t,to:t===1?0:1};$('play').textContent='Ⅱ';$('play').setAttribute('aria-label','暂停');refresh();};
 for(const b of document.querySelectorAll('[data-model]'))b.onclick=()=>{if(current!==b.dataset.model)load(b.dataset.model);};
 for(const b of document.querySelectorAll('[data-stop]'))b.onclick=()=>{stop();if(solo)toggleSolo();setAmount(Number(b.dataset.stop));};
 new ResizeObserver(setSize).observe(view);setSize();load(initialModel);
}
try{start();}catch(err){console.error(err);errorMessage('此浏览器未能启动 WebGL 2。',initialModel);}

