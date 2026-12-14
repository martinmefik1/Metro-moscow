import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import JSZip from 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm';

const $=id=>document.getElementById(id);
const canvas=$('view');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene(); scene.background=new THREE.Color('#0b111a');
const camera=new THREE.PerspectiveCamera(48,1,.1,2500); camera.position.set(68,58,75);
const orbit=new OrbitControls(camera,renderer.domElement); orbit.enableDamping=true; orbit.target.set(0,0,0); orbit.maxPolarAngle=Math.PI*.49;
scene.add(new THREE.HemisphereLight(0xd9e8ff,0x334153,1.8));
const keyLight=new THREE.DirectionalLight(0xffffff,2); keyLight.position.set(55,90,35); keyLight.castShadow=true; keyLight.shadow.mapSize.set(1024,1024); scene.add(keyLight);
scene.add(new THREE.GridHelper(500,100,0x40546b,0x243346));
const floor=new THREE.Mesh(new THREE.PlaneGeometry(500,500),new THREE.MeshStandardMaterial({color:0x101923,roughness:1}));
floor.rotation.x=-Math.PI/2; floor.position.y=-.06; floor.receiveShadow=true; scene.add(floor);
const root=new THREE.Group(); root.name='MMS_Station_Root'; scene.add(root);
const transform=new TransformControls(camera,renderer.domElement); scene.add(transform.getHelper()); transform.setMode('translate');
transform.addEventListener('dragging-changed',e=>{orbit.enabled=!e.value;if(!e.value)dirty()});
transform.addEventListener('objectChange',()=>{if(selected)$('saveStatus').textContent='● Есть изменения'});
let selected=null, objects=[], drawing=false, drawPoints=[], drawLine=null, signalClock=0, bulkLoading=false, stationReferenceInfo=null;
const defs={
 platform:['Платформа',[120,.35,10],'#777e87'], wall:['Стена',[10,4,.35],'#b6b1a4'], column:['Колонна',[.65,3.8,.65],'#a7a9ad'],
 ceiling:['Потолок',[120,.3,10],'#596675'], stairs:['Лестница',[5,2.2,3],'#858d98'], escalator:['Эскалатор',[12,4,2.2],'#424d5a'],
 bench:['Скамейка',[2.2,.5,.55],'#7b5940'], lamp:['Светильник',[3,.12,.35],'#fff1c2'], sign:['Указатель',[2,.8,.12],'#236eae'],
 track:['Рельсовый путь',[120,.12,1.6],'#535e6b'], signal:['Светофор',[.8,2.5,.65],'#26313d'],
 box:['Блок',[2,2,2],'#8996a6'], sphere:['Сфера',[2,2,2],'#8996a6'], cylinder:['Цилиндр',[1.5,2,1.5],'#8996a6'],
 cone:['Конус',[2,2,2],'#8996a6'], torus:['Тор',[2,2,.5],'#8996a6'], capsule:['Капсула',[1,2.5,1],'#8996a6'], custom:['Свободная форма',[4,2,4],'#8996a6']
};
function material(color,type='standard',rough=.75,metal=0){
 const m=new THREE.MeshStandardMaterial({color,roughness:type==='metal'?Math.min(rough,.35):type==='rubber'?.96:rough,metalness:type==='metal'?Math.max(metal,.65):metal,transparent:type==='glass',opacity:type==='glass'?.38:1,emissive:type==='emissive'?new THREE.Color(color):new THREE.Color(0),emissiveIntensity:type==='emissive'?1.5:0});
 return m;
}
function mesh(g,color,type){const m=new THREE.Mesh(g,material(color,type));m.castShadow=true;m.receiveShadow=true;return m}
function buildGeometry(type,size,meta={}){
 const [x,y,z]=size;
 if(type==='column'){const g=new THREE.Group();const base=mesh(new THREE.BoxGeometry(.8,.65,.8),'#183f36');base.position.y=-2.075;g.add(base);const shaft=mesh(new THREE.BoxGeometry(.6,3.65,.6),'#e0ddd4');shaft.position.y=-.025;g.add(shaft);const stripe=mesh(new THREE.BoxGeometry(.1,2.75,.615),'#174d3e');stripe.position.set(.12,.03,.005);g.add(stripe);const cap=mesh(new THREE.BoxGeometry(.76,.5,.76),'#eeeae0');cap.position.y=2.05;g.add(cap);const arm=mesh(new THREE.BoxGeometry(1.35,.09,.12),'#6e7474','metal');arm.position.set(0,2.23,0);g.add(arm);const globes=[-.48,0,.48].map(v=>{const geo=new THREE.SphereGeometry(.21,18,14);geo.translate(v,2.43,.02);return geo});const globeGeo=mergeGeometries(globes,false);globes.forEach(v=>v.dispose());g.add(mesh(globeGeo,'#fff5d8','emissive'));return g}
 if(type==='sphere'){const m=mesh(new THREE.SphereGeometry(1,32,20),'#8996a6');m.scale.set(x/2,y/2,z/2);return m}
 if(type==='cylinder'){const m=mesh(new THREE.CylinderGeometry(1,1,1,32),'#8996a6');m.scale.set(x/2,y,z/2);return m}
 if(type==='cone'){const m=mesh(new THREE.ConeGeometry(.5,1,32),'#8996a6');m.scale.set(x,y,z);return m}
 if(type==='torus'){const m=mesh(new THREE.TorusGeometry(.38,.12,18,48),'#8996a6');m.scale.set(x,y,z);return m}
 if(type==='capsule'){const m=mesh(new THREE.CapsuleGeometry(.5,1,8,24),'#8996a6');m.scale.set(x,y/2.0,z);return m}
 if(type==='stairs'){const g=new THREE.Group();const n=12;for(let i=0;i<n;i++){const h=y*(i+1)/n;const b=mesh(new THREE.BoxGeometry(x/n,h,z),'#858d98');b.position.set(-x/2+x/n*(i+.5),h/2-y/2,0);g.add(b)}return g}
 if(type==='escalator'){const g=new THREE.Group();const base=mesh(new THREE.BoxGeometry(x,.24,z),'#343f4c');base.rotation.z=-Math.atan2(y,x);g.add(base);for(let i=0;i<20;i++){const b=mesh(new THREE.BoxGeometry(.36,.08,z*.72),'#89939e','metal');b.position.set(-x/2+i*x/19,(i/19-.5)*y,0);g.add(b)}return g}
 if(type==='bench'){const g=new THREE.Group();const seat=mesh(new THREE.BoxGeometry(x,.14,z),'#8b6747');seat.position.y=.1;g.add(seat);for(const px of [-x*.4,x*.4]){const leg=mesh(new THREE.BoxGeometry(.12,.55,.12),'#515b68','metal');leg.position.set(px,-.2,0);g.add(leg)}return g}
 if(type==='lamp'){const g=new THREE.Group();g.add(mesh(new THREE.BoxGeometry(x,y,z),'#fff1c2','emissive'));const l=new THREE.PointLight(0xffe9b5,1.1,12);l.position.y=-.3;g.add(l);return g}
 if(type==='track'){const g=new THREE.Group();for(const pz of [-z*.32,z*.32]){const rail=mesh(new THREE.BoxGeometry(x,.12,.12),'#a1aab4','metal');rail.position.set(0,.12,pz);g.add(rail)}const count=Math.min(400,Math.ceil(x/.65)),ties=[];for(let i=0;i<count;i++){const tieGeo=new THREE.BoxGeometry(.18,.1,z);tieGeo.translate(-x/2+i*x/count,0,0);ties.push(tieGeo)}const mergedTies=mergeGeometries(ties,false);ties.forEach(v=>v.dispose());g.add(mesh(mergedTies,'#514a43'));return g}
 if(type==='signal'){const g=new THREE.Group();g.add(mesh(new THREE.BoxGeometry(x,y,z),'#202a35'));[['red',.65,'#ff293b'],['yellow',0,'#ffd33d'],['green',-.65,'#2de477']].forEach(a=>{const lens=mesh(new THREE.SphereGeometry(Math.min(x,z)*.27,20,16),a[2]);lens.position.set(0,a[1],z*.53);lens.userData.signalColor=a[0];g.add(lens)});return g}
 if(type==='custom'){const pts=meta.customPoints||[];if(pts.length<3)return mesh(new THREE.BoxGeometry(x,y,z),'#8996a6');const px=pts.map(p=>p[0]),pz=pts.map(p=>p[1]),bw=Math.max(.001,Math.max(...px)-Math.min(...px)),bd=Math.max(.001,Math.max(...pz)-Math.min(...pz)),sx=x/bw,sz=z/bd;const shape=new THREE.Shape();shape.moveTo(pts[0][0]*sx,-pts[0][1]*sz);pts.slice(1).forEach(p=>shape.lineTo(p[0]*sx,-p[1]*sz));shape.closePath();const geo=new THREE.ExtrudeGeometry(shape,{depth:y,bevelEnabled:false,curveSegments:2});geo.rotateX(-Math.PI/2);geo.translate(0,-y/2,0);geo.computeVertexNormals();return mesh(geo,'#8996a6')}
 return mesh(new THREE.BoxGeometry(x,y,z),'#8996a6');
}
function setSignal(obj,state){
 const s=obj.userData.signal;if(!s)return;s.state=state;
 obj.traverse(o=>{if(o.isMesh&&o.userData.signalColor){const c=o.userData.signalColor,hex=c==='red'?'#ff293b':c==='yellow'?'#ffd33d':'#2de477',on=c===state;o.material=material(on?hex:'#27313b','emissive',.2,0);o.material.emissiveIntensity=on?2.8:.015}});
 if(selected===obj&&!bulkLoading)renderInspector();dirty();
}
function restoreTexture(obj,data){
 const loader=new THREE.TextureLoader();loader.load(data,t=>{t.colorSpace=THREE.SRGBColorSpace;obj.traverse(o=>{if(o.isMesh&&!o.userData.signalColor){o.material=new THREE.MeshStandardMaterial({color:0xffffff,map:t,roughness:obj.userData.roughness??.75,metalness:obj.userData.metalness??0})}})},undefined,e=>console.warn('Texture restore failed',e));
}
function addSignTexture(obj,text,size){if(!text)return;const c=document.createElement('canvas');c.width=1024;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#152b3d';ctx.fillRect(0,0,c.width,c.height);ctx.strokeStyle='#c9d4dc';ctx.lineWidth=8;ctx.strokeRect(8,8,c.width-16,c.height-16);ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';let fs=74;ctx.font='bold '+fs+'px Arial';while(ctx.measureText(text).width>c.width-80&&fs>24){fs-=2;ctx.font='bold '+fs+'px Arial'}ctx.fillText(text,c.width/2,c.height/2);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const panel=new THREE.Mesh(new THREE.PlaneGeometry(size[0]*.92,size[1]*.72),new THREE.MeshBasicMaterial({map:tex,transparent:false,side:THREE.DoubleSide}));panel.position.z=size[2]/2+.012;panel.userData.generatedText=true;obj.add(panel)}
function addObject(type,config={}){
 const d=defs[type]||defs.box,size=config.size||d[1],obj=buildGeometry(type,size,{customPoints:config.customPoints});
 obj.userData={id:config.id||'asset-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),type,label:config.label||d[0],size:[...size],color:config.color||d[2],materialType:config.materialType||'standard',roughness:config.roughness??.75,metalness:config.metalness??0,customPoints:config.customPoints||null,textureDataUrl:config.textureDataUrl||null,text:config.text||null,signal:config.signal|| (type==='signal'?{state:'red',mode:'manual',phase:0,remainingMs:3000,durationsMs:[3000,900,3000,900]}:null)};
 obj.name=obj.userData.label+' '+obj.userData.id;const p=config.position||[0,size[1]/2,0];obj.position.set(...p);if(config.rotation)obj.rotation.set(...config.rotation);if(config.scale)obj.scale.set(...config.scale);
 if(type==='sign'&&config.text)addSignTexture(obj,config.text,size);root.add(obj);objects.push(obj);if(config.color){obj.traverse(o=>{if(o.isMesh&&!o.userData.signalColor&&o.material?.color)o.material.color.set(config.color)})}if(obj.userData.signal)setSignal(obj,obj.userData.signal.state);if(obj.userData.textureDataUrl)restoreTexture(obj,obj.userData.textureDataUrl);if(!bulkLoading){select(obj);dirty()}return obj;
}
function safe(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function xyz(prefix,v){return '<div class="fieldrow">'+['X','Y','Z'].map((a,i)=>'<div class="field"><label>'+a+'</label><input id="'+prefix+i+'" type="number" step=".1" value="'+Number(v[i]).toFixed(2)+'"></div>').join('')+'</div>'}
function signalMarkup(o){if(!o.userData.signal)return '';const s=o.userData.signal;return '<div class="panelTitle">Светофор</div><div class="signals"><i class="sred '+(s.state==='red'?'on':'')+'"></i><i class="syellow '+(s.state==='yellow'?'on':'')+'"></i><i class="sgreen '+(s.state==='green'?'on':'')+'"></i></div><div class="field"><label>Состояние</label><select id="sigState"><option value="red">Красный</option><option value="yellow">Жёлтый</option><option value="green">Зелёный</option></select></div><div class="field"><label>Режим</label><select id="sigMode"><option value="manual">Ручной</option><option value="automatic">Автоцикл предпросмотра</option></select></div><div class="fieldrow"><div class="field"><label>Красный, мс</label><input id="sigR" type="number" min="100" value="'+s.durationsMs[0]+'"></div><div class="field"><label>Жёлтый, мс</label><input id="sigY" type="number" min="100" value="'+s.durationsMs[1]+'"></div></div><div class="field"><label>Зелёный, мс</label><input id="sigG" type="number" min="100" value="'+s.durationsMs[2]+'"></div><button id="applySignal" class="wide primary">Применить аспекты и интервалы</button><p class="hint">Сигнальная логика экспортируется в JSON. Для игры нужен контроллер сигнализации Unreal Engine.</p>'}
function inspectorHTML(o){return '<div class="field"><label>Название объекта</label><input id="objName" value="'+safe(o.userData.label)+'"></div><div class="field"><label>ID</label><input value="'+safe(o.userData.id)+'" disabled></div><div class="panelTitle">Позиция, м</div>'+xyz('pos',o.position.toArray())+'<div class="panelTitle">Поворот, градусы</div>'+xyz('rot',[o.rotation.x*180/Math.PI,o.rotation.y*180/Math.PI,o.rotation.z*180/Math.PI])+'<div class="panelTitle">Размер, м</div>'+xyz('size',o.userData.size)+'<div class="actions"><button id="applyTransform" class="primary">Применить</button><button id="removeObject" class="danger">Удалить</button></div>'+signalMarkup(o)+(o.userData.textureDataUrl?'<p class="hint">Назначена пользовательская текстура.</p>':'')}
function renderInspector(){
 if(!selected){$('properties').innerHTML='<div class="empty">Выбери объект в сцене</div>';return}
 $('properties').innerHTML=inspectorHTML(selected);$('materialColor').value=selected.userData.color;$('materialType').value=selected.userData.materialType;$('roughness').value=selected.userData.roughness;$('metalness').value=selected.userData.metalness;
 $('applyTransform').onclick=applyTransform;$('removeObject').onclick=removeSelected;
 if(selected.userData.signal){$('sigState').value=selected.userData.signal.state;$('sigMode').value=selected.userData.signal.mode;$('applySignal').onclick=applySignal}
}
function select(obj){selected=obj;transform.detach();if(obj)transform.attach(obj);$('selectionLabel').textContent=obj?obj.userData.label:'Ничего не выбрано';renderInspector();refreshList()}
function refreshList(){$('objectCount').textContent=objects.length+' объектов';$('objectList').innerHTML=objects.length?objects.map(o=>'<div class="object '+(o===selected?'active':'')+'" data-id="'+safe(o.userData.id)+'"><span>'+safe(o.userData.label)+'</span><small>'+safe(o.userData.type)+'</small></div>').join(''):'<div class="empty">Сцена пуста</div>';document.querySelectorAll('.object').forEach(el=>el.onclick=()=>select(objects.find(o=>o.userData.id===el.dataset.id)))}
function dirty(){ if(bulkLoading)return; $('saveStatus').textContent='● Есть изменения';refreshList() }
function applyTransform(){
 if(!selected)return;const n=id=>Number($(id).value),sz=[n('size0'),n('size1'),n('size2')];
 if(sz.some(v=>!Number.isFinite(v)||v<=0||v>2000)){toast('Размеры должны быть от 0 до 2000 м');return}
 selected.userData.label=$('objName').value||selected.userData.label;selected.userData.size=sz;selected.position.set(n('pos0'),n('pos1'),n('pos2'));
 const old=selected.children.slice();old.forEach(c=>{selected.remove(c);c.traverse?.(x=>{if(x.geometry)x.geometry.dispose()})});
 const geo=buildGeometry(selected.userData.type,sz,{customPoints:selected.userData.customPoints});selected.add(geo);if(selected.userData.type==='sign'&&selected.userData.text)addSignTexture(selected,selected.userData.text,sz);selected.name=selected.userData.label+' '+selected.userData.id;
 if(selected.userData.signal)setSignal(selected,selected.userData.signal.state);if(selected.userData.textureDataUrl)restoreTexture(selected,selected.userData.textureDataUrl);
 renderInspector();dirty();
}
function removeSelected(){if(!selected)return;root.remove(selected);objects=objects.filter(o=>o!==selected);select(null);dirty()}
function duplicateSelected(){if(!selected)return;const u=selected.userData;addObject(u.type,{label:u.label+' копия',size:u.size,color:u.color,materialType:u.materialType,roughness:u.roughness,metalness:u.metalness,customPoints:u.customPoints,signal:u.signal?JSON.parse(JSON.stringify(u.signal)):null,textureDataUrl:u.textureDataUrl,position:[selected.position.x+2,selected.position.y,selected.position.z+2],rotation:selected.rotation.toArray().slice(0,3)})}
function applyMaterial(){
 if(!selected)return;const color=$('materialColor').value,type=$('materialType').value,rough=Number($('roughness').value),metal=Number($('metalness').value);
 Object.assign(selected.userData,{color,materialType:type,roughness:rough,metalness:metal});
 selected.traverse(o=>{if(o.isMesh&&!o.userData.signalColor){const map=o.material?.map;o.material=material(color,type,rough,metal);if(map)o.material.map=map}});
 dirty();toast('Материал применён');
}
function applySignal(){
 const s=selected?.userData.signal;if(!s)return;s.mode=$('sigMode').value;s.durationsMs=[Math.max(100,+$('sigR').value||3000),Math.max(100,+$('sigY').value||900),Math.max(100,+$('sigG').value||3000),Math.max(100,+$('sigY').value||900)];
 s.phase=['red','yellow','green','yellow'].indexOf($('sigState').value);s.remainingMs=s.durationsMs[Math.max(0,s.phase)];setSignal(selected,$('sigState').value);toast('Настройки светофора сохранены');
}
function setTransformMode(mode){transform.setMode(mode);$('moveMode').classList.toggle('primary',mode==='translate');$('rotateMode').classList.toggle('primary',mode==='rotate');$('scaleMode').classList.toggle('primary',mode==='scale')}
$('moveMode').onclick=()=>setTransformMode('translate');$('rotateMode').onclick=()=>setTransformMode('rotate');$('scaleMode').onclick=()=>setTransformMode('scale');
$('duplicateBtn').onclick=duplicateSelected;$('deleteBtn').onclick=removeSelected;$('applyMaterial').onclick=applyMaterial;
$('focusBtn').onclick=()=>{if(!selected)return;orbit.target.copy(selected.position);camera.position.set(selected.position.x+17,selected.position.y+13,selected.position.z+17)};
document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{const t=b.dataset.add,d=defs[t],p=orbit.target;addObject(t,{position:[p.x,d[1][1]/2,p.z]})});
$('applyDimensions').onclick=()=>{const l=+$('platformLength').value,w=+$('platformWidth').value;if(!(l>0&&l<=1000&&w>0&&w<=500)){toast('Проверь габариты');return}let p=objects.find(o=>o.userData.type==='platform');if(!p)p=addObject('platform');p.userData.size=[l,.35,w];p.position.y=.175;applyGeometryOnly(p);dirty()};
function applyGeometryOnly(o){o.children.slice().forEach(c=>o.remove(c));o.add(buildGeometry(o.userData.type,o.userData.size,{customPoints:o.userData.customPoints}));if(o.userData.signal)setSignal(o,o.userData.signal.state);if(o.userData.textureDataUrl)restoreTexture(o,o.userData.textureDataUrl)}
$('drawShapeBtn').onclick=()=>{drawing=true;drawPoints=[];transform.detach();orbit.enabled=false;$('drawbar').classList.add('active');toast('Ставь точки контура на плоскости')};
function stopDrawing(){drawing=false;drawPoints=[];orbit.enabled=true;$('drawbar').classList.remove('active');if(drawLine){scene.remove(drawLine);drawLine.geometry.dispose();drawLine=null}}
$('cancelDraw').onclick=stopDrawing;
$('finishDraw').onclick=()=>{
 if(drawPoints.length<3){toast('Нужно минимум 3 точки');return}
 const cx=drawPoints.reduce((a,p)=>a+p.x,0)/drawPoints.length,cz=drawPoints.reduce((a,p)=>a+p.z,0)/drawPoints.length;
 const pts=drawPoints.map(p=>[p.x-cx,p.z-cz]),h=Math.max(.05,Math.min(100,+$('extrudeHeight').value||2));
 const w=Math.max(...pts.map(p=>p[0]))-Math.min(...pts.map(p=>p[0])),d=Math.max(...pts.map(p=>p[1]))-Math.min(...pts.map(p=>p[1]));
 stopDrawing();addObject('custom',{label:'Свободная форма',customPoints:pts,size:[Math.max(.1,w),h,Math.max(.1,d)],position:[cx,h/2,cz]});toast('Свободная форма создана');
};
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function setRay(e){const r=canvas.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);raycaster.setFromCamera(pointer,camera)}
renderer.domElement.addEventListener('pointerdown',e=>{
 if(e.button!==0||transform.dragging)return;setRay(e);
 if(drawing){const p=new THREE.Vector3();if(raycaster.ray.intersectPlane(ground,p)){drawPoints.push(p);if(drawLine){scene.remove(drawLine);drawLine.geometry.dispose()}if(drawPoints.length>1){drawLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints(drawPoints.map(v=>new THREE.Vector3(v.x,.08,v.z))),new THREE.LineBasicMaterial({color:0xffc45a}));scene.add(drawLine)}}return}
 const hits=raycaster.intersectObjects(root.children,true);if(!hits.length){select(null);return}
 let o=hits[0].object;while(o.parent&&o.parent!==root)o=o.parent;if(o.parent===root)select(o);
});
window.addEventListener('keydown',e=>{if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName))return;if(e.key==='Escape'&&drawing)stopDrawing();if(e.key==='Delete'||e.key==='Backspace')removeSelected();if(e.key.toLowerCase()==='w')setTransformMode('translate');if(e.key.toLowerCase()==='e')setTransformMode('rotate');if(e.key.toLowerCase()==='r')setTransformMode('scale')});
function projectData(){return {format:'MMS-STATION',version:'1.2.0',unit:'meter',station:{name:$('stationName').value,platformLength:+$('platformLength').value,platformWidth:+$('platformWidth').value},referenceInfo:stationReferenceInfo,view:{cameraPosition:camera.position.toArray(),target:orbit.target.toArray()},objects:objects.map(o=>({id:o.userData.id,type:o.userData.type,label:o.userData.label,size:o.userData.size,color:o.userData.color,materialType:o.userData.materialType,roughness:o.userData.roughness,metalness:o.userData.metalness,customPoints:o.userData.customPoints,textureDataUrl:o.userData.textureDataUrl,signal:o.userData.signal,text:o.userData.text||null,position:o.position.toArray(),rotation:o.rotation.toArray().slice(0,3),scale:o.scale.toArray()}))}}
function loadProject(data){
 if(data.format!=='MMS-STATION'||!Array.isArray(data.objects)||!data.station)throw Error('Это не пакет MMS-STATION');
 root.clear();objects=[];selected=null;transform.detach();bulkLoading=true;stationReferenceInfo=data.referenceInfo||null;$('stationName').value=data.station.name||'Станция';$('platformLength').value=data.station.platformLength||120;$('platformWidth').value=data.station.platformWidth||10;
 data.objects.forEach(d=>{if(defs[d.type])addObject(d.type,d)});bulkLoading=false;if(data.view?.cameraPosition){camera.position.fromArray(data.view.cameraPosition);if(data.view.target)orbit.target.fromArray(data.view.target)}else{camera.position.set(68,58,75);orbit.target.set(0,0,0)}const note=$('modelInfo');if(note){note.hidden=!stationReferenceInfo;note.innerHTML=stationReferenceInfo?'<strong>'+safe(stationReferenceInfo.modelName||'Модель станции')+'</strong>'+safe(stationReferenceInfo.accuracy||'')+'<br>Проверенные параметры и допущения перечислены в метаданных проекта.':''}select(null);refreshList();toast('Проект загружен: '+objects.length+' объектов');$('saveStatus').textContent='● Проект загружен';
}
function saveLocal(){try{localStorage.setItem('mms-station-autosave',JSON.stringify(projectData()));$('saveStatus').textContent='● Сохранено локально';toast('Проект сохранён в браузере')}catch(e){toast('Переполнено локальное хранилище. Экспортируй ZIP.');console.warn(e)}}
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1800)}
async function exportPackage(){
 try{const data=projectData(),exporter=new GLTFExporter();const glb=await exporter.parseAsync(root,{binary:true,onlyVisible:true,trs:true});const zip=new JSZip();
 zip.file('scene.glb',glb);zip.file('station.json',JSON.stringify(data,null,2));
 zip.file('README.txt','MMS STATION PACKAGE\\nscene.glb — 3D-геометрия и материалы.\\nstation.json — параметры, свободная геометрия, текстуры и фазы светофоров.\\nЕдиницы измерения: метры. Сигнальная логика требует контроллера Unreal Engine.');
 for(const o of data.objects){if(o.textureDataUrl){const p=o.textureDataUrl.split(',');zip.file('textures/'+o.id+'.jpg',p[1],{base64:true})}}
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:5}});download(blob,(data.station.name||'mms-asset').replace(/[^a-z0-9а-я_-]+/gi,'_')+'.mmsstation.zip');toast('Пакет экспортирован');
 }catch(e){console.error(e);toast('Ошибка экспорта: '+e.message)}
}
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2600)}
$('saveBtn').onclick=saveLocal;$('exportBtn').onclick=exportPackage;$('newBtn').onclick=()=>{if(!confirm('Создать новый проект? Несохранённые изменения будут потеряны.'))return;root.clear();objects=[];select(null);$('stationName').value='Новая станция';localStorage.removeItem('mms-station-autosave');dirty()};
$('menuBtn').onclick=()=>$('leftPanel').classList.toggle('open');$('stationName').oninput=dirty;
async function loadFeaturedStation(){try{const url='../data/stations/bulvar-dmitriya-donskogo.json';const response=await fetch(url);if(!response.ok)throw Error('HTTP '+response.status);const data=await response.json();loadProject(data)}catch(e){console.error(e);toast('Не удалось загрузить модель станции: '+e.message)}}
$('loadBulvarBtn').onclick=loadFeaturedStation;
$('importBtn').onclick=()=>$('fileInput').click();$('fileInput').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{loadProject(JSON.parse(await f.text()))}catch(err){toast('Ошибка импорта: '+err.message)}e.target.value=''};

/* PHOTO LAB */
const photoCanvas=$('photoCanvas'),ctx=photoCanvas.getContext('2d');let sourceImage=null,rotate=0,strokes=[],brush=false,crop=false,painting=false,cropStart=null,cropRect=null,overlayText='';
function renderPhoto(){
 if(!sourceImage)return;const scale=Math.min(1,2048/Math.max(sourceImage.width,sourceImage.height));let w=Math.max(1,Math.round(sourceImage.width*scale)),h=Math.max(1,Math.round(sourceImage.height*scale));if(rotate%2){const t=w;w=h;h=t}
 photoCanvas.width=w;photoCanvas.height=h;ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(w/2,h/2);ctx.rotate(rotate*Math.PI/2);
 ctx.filter='brightness('+$('brightness').value+'%) contrast('+$('contrast').value+'%) saturate('+$('saturation').value+'%) blur('+$('blur').value+'px)';
 const dw=rotate%2?h:w,dh=rotate%2?w:h;ctx.drawImage(sourceImage,-dw/2,-dh/2,dw,dh);ctx.restore();ctx.filter='none';
 strokes.forEach(s=>{ctx.strokeStyle=s.color;ctx.lineWidth=s.size;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();s.points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke()});
 if(overlayText){ctx.font='bold '+Math.max(22,Math.round(w/22))+'px Arial';ctx.textAlign='center';ctx.lineWidth=Math.max(3,w/300);ctx.strokeStyle='#111';ctx.fillStyle='#fff';ctx.strokeText(overlayText,w/2,h*.88);ctx.fillText(overlayText,w/2,h*.88)}if(cropRect){ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(2,w/500);ctx.setLineDash([7,5]);ctx.strokeRect(cropRect.x,cropRect.y,cropRect.w,cropRect.h);ctx.setLineDash([])}
 if(cropRect){ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(2,w/500);ctx.setLineDash([7,5]);ctx.strokeRect(cropRect.x,cropRect.y,cropRect.w,cropRect.h);ctx.setLineDash([])}
}
function openPhoto(){if(!selected){toast('Сначала выбери объект для текстуры');return}$('photoModal').classList.add('open');if(!sourceImage){ctx.fillStyle='#1b2633';ctx.fillRect(0,0,photoCanvas.width,photoCanvas.height);ctx.fillStyle='#9bb0c5';ctx.textAlign='center';ctx.font='22px Arial';ctx.fillText('Загрузи изображение справа',photoCanvas.width/2,photoCanvas.height/2)}}
$('photoOpen').onclick=openPhoto;$('photoClose').onclick=()=>$('photoModal').classList.remove('open');
$('photoFile').onchange=e=>{const f=e.target.files[0];if(!f||!f.type.startsWith('image/'))return toast('Выбери файл изображения');const url=URL.createObjectURL(f),img=new Image();img.onload=()=>{sourceImage=img;rotate=0;strokes=[];overlayText='';cropRect=null;$('photoInfo').textContent=img.width+' × '+img.height+' px';['brightness','contrast','saturation'].forEach(id=>$(id).value=100);$('blur').value=0;renderPhoto();URL.revokeObjectURL(url)};img.onerror=()=>toast('Не удалось открыть фото');img.src=url};
['brightness','contrast','saturation','blur'].forEach(id=>$(id).oninput=renderPhoto);
$('addText').onclick=()=>{overlayText=$('overlayText').value.trim();renderPhoto()};
$('brushToggle').onclick=()=>{brush=!brush;crop=false;$('brushToggle').textContent=brush?'Кисть включена':'Кисть выключена';photoCanvas.style.cursor=brush?'crosshair':'default'};
$('cropToggle').onclick=()=>{crop=!crop;brush=false;$('cropToggle').textContent=crop?'Выдели область':'Режим обрезки';photoCanvas.style.cursor=crop?'crosshair':'default'};
function photoPoint(e){const r=photoCanvas.getBoundingClientRect();return{x:(e.clientX-r.left)*photoCanvas.width/r.width,y:(e.clientY-r.top)*photoCanvas.height/r.height}}
photoCanvas.addEventListener('pointerdown',e=>{if(!sourceImage)return;const p=photoPoint(e);if(brush){painting=true;strokes.push({color:$('brushColor').value,size:+$('brushSize').value,points:[p]});photoCanvas.setPointerCapture(e.pointerId);renderPhoto()}else if(crop){cropStart=p;cropRect={x:p.x,y:p.y,w:0,h:0};photoCanvas.setPointerCapture(e.pointerId)}});
photoCanvas.addEventListener('pointermove',e=>{if(!sourceImage)return;const p=photoPoint(e);if(painting){strokes[strokes.length-1].points.push(p);renderPhoto()}else if(crop&&cropStart){cropRect={x:Math.min(cropStart.x,p.x),y:Math.min(cropStart.y,p.y),w:Math.abs(cropStart.x-p.x),h:Math.abs(cropStart.y-p.y)};renderPhoto()}});
photoCanvas.addEventListener('pointerup',()=>{painting=false;cropStart=null});
$('cropApply').onclick=()=>{if(!cropRect||cropRect.w<10||cropRect.h<10)return toast('Выдели область для обрезки');const area={...cropRect};cropRect=null;renderPhoto();const t=document.createElement('canvas');t.width=Math.round(area.w);t.height=Math.round(area.h);t.getContext('2d').drawImage(photoCanvas,area.x,area.y,area.w,area.h,0,0,t.width,t.height);const img=new Image();img.onload=()=>{sourceImage=img;strokes=[];cropRect=null;crop=false;$('cropToggle').textContent='Режим обрезки';renderPhoto()};img.src=t.toDataURL('image/png')};
$('photoRotate').onclick=()=>{if(sourceImage){rotate=(rotate+1)%4;renderPhoto()}};
$('photoReset').onclick=()=>{rotate=0;strokes=[];overlayText='';cropRect=null;crop=false;brush=false;$('cropToggle').textContent='Режим обрезки';$('brushToggle').textContent='Кисть выкл.';photoCanvas.style.cursor='default';$('overlayText').value='';['brightness','contrast','saturation'].forEach(id=>$(id).value=100);$('blur').value=0;renderPhoto()};
$('photoDownload').onclick=()=>{if(sourceImage)download(dataURLToBlob(photoCanvas.toDataURL('image/png')),'mms-edited-texture.png')};
function dataURLToBlob(url){const p=url.split(','),raw=atob(p[1]),arr=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);return new Blob([arr],{type:'image/png'})}
$('photoApply').onclick=()=>{if(!selected||!sourceImage)return toast('Выбери объект и загрузи фото');const data=photoCanvas.toDataURL('image/jpeg',.88);selected.userData.textureDataUrl=data;restoreTexture(selected,data);$('photoModal').classList.remove('open');dirty();toast('Готовая текстура назначена объекту')};
setInterval(()=>{try{localStorage.setItem('mms-station-autosave',JSON.stringify(projectData()))}catch(e){}},12000);
let last=performance.now();function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)}
function animate(now){requestAnimationFrame(animate);const dt=Math.min(100,now-last);last=now;signalClock+=dt;if(signalClock>=80){const step=signalClock;signalClock=0;objects.forEach(o=>{const s=o.userData.signal;if(!s||s.mode!=='automatic')return;s.remainingMs-=step;let guard=0;while(s.remainingMs<=0&&guard++<8){s.phase=(s.phase+1)%4;s.remainingMs+=s.durationsMs[s.phase]}const aspect=['red','yellow','green','yellow'][s.phase];if(aspect!==s.state)setSignal(o,aspect)})}orbit.update();renderer.render(scene,camera)}
window.addEventListener('resize',resize);resize();requestAnimationFrame(animate);
const saved=localStorage.getItem('mms-station-autosave');if(saved){try{loadProject(JSON.parse(saved))}catch(e){console.warn(e);addObject('platform',{position:[0,.175,0]});addObject('track',{position:[0,.2,-8]})}}else{addObject('platform',{position:[0,.175,0]});addObject('track',{position:[0,.2,-8]})}select(null);
