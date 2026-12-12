import * as THREE from 'three';

/* ============================================================
   NEO BAY — Open-world driving game (inspired by GTA-style)
   Three.js · Thai UI · Desktop + Mobile touch controls
   ============================================================ */

const $ = id => document.getElementById(id);
const rand = (a,b)=>a+Math.random()*(b-a);
const pick = arr=>arr[Math.floor(Math.random()*arr.length)];

/* ---------------- SETTINGS ---------------- */
const S = { quality:1, shadows:true, time:19, cycle:true, traffic:0.6, fov:70, minimap:true, sound:true };

/* ---------------- RENDERER / SCENE ---------------- */
const renderer = new THREE.WebGLRenderer({ antialias:true });
renderer.domElement.id='game';
document.body.appendChild(renderer.domElement);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x87a6c4, 80, 700);

const camera = new THREE.PerspectiveCamera(S.fov, innerWidth/innerHeight, 0.1, 4000);

function applyQuality(){
  const pr = S.quality===0?0.75 : S.quality===1?Math.min(devicePixelRatio,1.5) : Math.min(devicePixelRatio,2);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  const far = S.quality===0?450 : S.quality===1?700 : 1000;
  scene.fog.far = far;
  renderer.shadowMap.enabled = S.shadows;
  sun.castShadow = S.shadows;
  const size = S.quality===2?2048:1024;
  sun.shadow.mapSize.set(size,size);
  if(sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map=null; }
  camera.fov = S.fov; camera.updateProjectionMatrix();
}

/* ---------------- LIGHTS ---------------- */
const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x30343c, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe0b0, 2.2);
sun.castShadow = true;
sun.shadow.camera.left=-160; sun.shadow.camera.right=160; sun.shadow.camera.top=160; sun.shadow.camera.bottom=-160;
sun.shadow.camera.far=600; sun.shadow.bias=-0.0004;
scene.add(sun); scene.add(sun.target);

/* ---------------- SKY ---------------- */
const skyGeo = new THREE.SphereGeometry(2000, 24, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { top:{value:new THREE.Color(0x2a6fd6)}, bottom:{value:new THREE.Color(0xffd9a0)} },
  vertexShader:'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader:'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h=normalize(vP).y*0.5+0.5; gl_FragColor=vec4(mix(bottom,top,pow(h,0.6)),1.0); }'
});
const sky = new THREE.Mesh(skyGeo, skyMat); scene.add(sky);
const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(30,16,16), new THREE.MeshBasicMaterial({color:0xffd97a}));
scene.add(sunDisc);

/* ---------------- CITY LAYOUT ---------------- */
const BLOCK=64, ROAD=18, GRID=12, HALF=GRID*(BLOCK+ROAD)/2;
// buildings AABB list for collisions
const colliders = [];

function makeWindowTexture(w=2,h=4){
  const c=document.createElement('canvas'); c.width=256; c.height=512;
  const g=c.getContext('2d');
  const base=pick(['#5a6572','#6b7580','#4e5a68','#7a8494','#5d6a75']);
  g.fillStyle=base; g.fillRect(0,0,256,512);
  for(let y=0;y<16;y++) for(let x=0;x<8;x++){
    const lit = Math.random()<0.35;
    g.fillStyle = lit? pick(['#ffe9a8','#ffd070','#bfe4ff','#fff']) : pick(['#1d2630','#232e3a','#19222c']);
    if(Math.random()<0.92) g.fillRect(x*32+5, y*32+6, 22, 20);
  }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
const winTexes = Array.from({length:6}, ()=>makeWindowTexture());

function addBuilding(x,z){
  const w=rand(16,34), d=rand(16,34), h=rand(14,90);
  const tex=pick(winTexes).clone(); tex.needsUpdate=true;
  tex.repeat.set(Math.round(w/6), Math.round(h/6));
  const mat=new THREE.MeshStandardMaterial({ map:tex, roughness:0.55, metalness:0.25, emissiveMap:tex, emissive:0xffffff, emissiveIntensity:0.0 });
  const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
  b.position.set(x,h/2,z); b.castShadow=true; b.receiveShadow=true;
  scene.add(b);
  // roof cap
  const cap=new THREE.Mesh(new THREE.BoxGeometry(w+1,1.2,d+1), new THREE.MeshStandardMaterial({color:0x39424e, roughness:0.9}));
  cap.position.set(x,h+0.6,z); cap.castShadow=true; scene.add(cap);
  colliders.push({x1:x-w/2, z1:z-d/2, x2:x+w/2, z2:z+d/2});
  b.userData.isBuilding=true; cap.userData.building=b;
  buildingList.push(b);
  return b;
}
const buildingList=[];

// ground
const ground=new THREE.Mesh(new THREE.PlaneGeometry(HALF*2+400, HALF*2+400), new THREE.MeshStandardMaterial({color:0x3a4048, roughness:1}));
ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; scene.add(ground);

// roads + sidewalks
function roadTexture(){
  const c=document.createElement('canvas'); c.width=256; c.height=256;
  const g=c.getContext('2d');
  g.fillStyle='#23272e'; g.fillRect(0,0,256,256);
  for(let i=0;i<400;i++){ g.fillStyle=`rgba(255,255,255,${Math.random()*0.02})`; g.fillRect(Math.random()*256,Math.random()*256,2,2); }
  g.fillStyle='#c9b23c'; g.fillRect(124,20,8,90); g.fillRect(124,146,8,90);
  g.fillStyle='#d8dbe0'; g.fillRect(10,0,4,256); g.fillRect(242,0,4,256);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
const roadTex=roadTexture();
const roadMat=new THREE.MeshStandardMaterial({map:roadTex, roughness:0.95});
const sideMat=new THREE.MeshStandardMaterial({color:0x66707c, roughness:0.95});

const cityGroup=new THREE.Group(); scene.add(cityGroup);
const lampPositions=[], treePositions=[], carSpawnPoints=[];
for(let gx=0; gx<GRID; gx++) for(let gz=0; gz<GRID; gz++){
  const cx = -HALF + BLOCK/2 + gx*(BLOCK+ROAD);
  const cz = -HALF + BLOCK/2 + gz*(BLOCK+ROAD);
  // block base (sidewalk)
  const sw=new THREE.Mesh(new THREE.BoxGeometry(BLOCK-ROAD+6, 0.3, BLOCK-ROAD+6), sideMat);
  sw.position.set(cx,0.15,cz); sw.receiveShadow=true; cityGroup.add(sw);
  // buildings (skip some blocks → park)
  if(Math.random()<0.12){
    // park
    const grass=new THREE.Mesh(new THREE.CircleGeometry((BLOCK-ROAD)/2,20), new THREE.MeshStandardMaterial({color:0x3e7d4f, roughness:1}));
    grass.rotation.x=-Math.PI/2; grass.position.set(cx,0.32,cz); grass.receiveShadow=true; cityGroup.add(grass);
    for(let i=0;i<6;i++) treePositions.push([cx+rand(-18,18), cz+rand(-18,18)]);
  } else {
    const n = Math.random()<0.5?1:2;
    if(n===1) addBuilding(cx+rand(-4,4), cz+rand(-4,4));
    else { addBuilding(cx-BLOCK/4, cz-rand(0,8)); addBuilding(cx+BLOCK/4, cz+rand(0,8)); }
    for(let i=0;i<3;i++) treePositions.push([cx+rand(-(BLOCK-ROAD)/2+2,(BLOCK-ROAD)/2-2)+ (i-1)*18, cz+(BLOCK-ROAD)/2+3]);
  }
  lampPositions.push([cx-(BLOCK-ROAD)/2-5, cz-(BLOCK-ROAD)/2-5]);
}
// build roads as cross strips
for(let gx=0; gx<=GRID; gx++){
  const x = -HALF + gx*(BLOCK+ROAD) - ROAD/2;
  const r=new THREE.Mesh(new THREE.PlaneGeometry(ROAD, HALF*2), roadMat);
  r.rotation.x=-Math.PI/2; r.position.set(x,0.02,0); r.receiveShadow=true; cityGroup.add(r);
  carSpawnPoints.push([x-4.5,-HALF+40],[x+4.5,HALF-40]);
}
for(let gz=0; gz<=GRID; gz++){
  const z = -HALF + gz*(BLOCK+ROAD) - ROAD/2;
  const r=new THREE.Mesh(new THREE.PlaneGeometry(HALF*2, ROAD), roadMat);
  r.rotation.x=-Math.PI/2; r.position.set(0,0.02,z); r.receiveShadow=true; cityGroup.add(r);
  carSpawnPoints.push([-HALF+40,z-4.5],[HALF-40,z+4.5]);
}

/* ---------------- PROPS: LAMPS & TREES ---------------- */
const lampMat=new THREE.MeshStandardMaterial({color:0x2c313a, roughness:0.7, metalness:0.6});
const bulbMat=new THREE.MeshStandardMaterial({color:0x333, emissive:0xffdf9e, emissiveIntensity:0});
const bulbs=[];
for(const [x,z] of lampPositions.slice(0, 140)){
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.25,9,8), lampMat);
  pole.position.set(x,4.5,z); pole.castShadow=true; cityGroup.add(pole);
  const arm=new THREE.Mesh(new THREE.BoxGeometry(2.6,0.2,0.2), lampMat);
  arm.position.set(x+1.2,9,z); cityGroup.add(arm);
  const bulb=new THREE.Mesh(new THREE.BoxGeometry(1.4,0.3,0.6), bulbMat);
  bulb.position.set(x+2.4,8.8,z); cityGroup.add(bulb); bulbs.push(bulb);
  const pl=new THREE.PointLight(0xffc36b, 0, 22); pl.position.set(x+2.4,8.4,z);
  cityGroup.add(pl); bulb.userData.light=pl;
}

function treeMesh(){
  const g=new THREE.Group();
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.5,3,7), new THREE.MeshStandardMaterial({color:0x6b4a2f, roughness:1}));
  trunk.position.y=1.5; trunk.castShadow=true; g.add(trunk);
  const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(2.4,1), new THREE.MeshStandardMaterial({color:0x2f7a3f, roughness:1, flatShading:true}));
  leaf.position.y=4.6; leaf.castShadow=true; g.add(leaf);
  const leaf2=leaf.clone(); leaf2.scale.setScalar(0.7); leaf2.position.y=6.4; g.add(leaf2);
  return g;
}
for(const [x,z] of treePositions.slice(0,160)){ const t=treeMesh(); t.position.set(x,0,z); t.rotation.y=Math.random()*7; cityGroup.add(t); }

/* ---------------- CARS ---------------- */
const CAR_COLORS=[0xd23c3c,0x2f6fd6,0xf0f2f5,0x1c1f24,0xe8b52a,0x35b06a,0x8a56d9,0xff7a3c,0x3ad0d6];
function buildCar(color, isPlayer){
  const g=new THREE.Group();
  const bodyMat=new THREE.MeshStandardMaterial({color, roughness:0.35, metalness:0.6});
  const body=new THREE.Mesh(new THREE.BoxGeometry(2.2,0.7,4.8), bodyMat);
  body.position.y=0.75; body.castShadow=true; g.add(body);
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.65,2.4), new THREE.MeshStandardMaterial({color:0x11161d, roughness:0.2, metalness:0.8}));
  cabin.position.set(0,1.35,-0.2); cabin.castShadow=true; g.add(cabin);
  const bumperF=new THREE.Mesh(new THREE.BoxGeometry(2.24,0.35,0.5), new THREE.MeshStandardMaterial({color:0x222831, roughness:0.8}));
  bumperF.position.set(0,0.6,2.4); g.add(bumperF);
  const bumperB=bumperF.clone(); bumperB.position.z=-2.4; g.add(bumperB);
  const lightMat=new THREE.MeshStandardMaterial({color:0x333, emissive:0xfff2c0, emissiveIntensity:0});
  const lf=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.18,0.1), lightMat); lf.position.set(-0.7,0.85,2.42); g.add(lf);
  const rt=lf.clone(); rt.position.x=0.7; g.add(rt);
  const tailMat=new THREE.MeshStandardMaterial({color:0x400000, emissive:0xff2a2a, emissiveIntensity:0.3});
  const tl=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.18,0.1), tailMat); tl.position.set(-0.7,0.85,-2.42); g.add(tl);
  const tr=tl.clone(); tr.position.x=0.7; g.add(tr);
  const wheelGeo=new THREE.CylinderGeometry(0.45,0.45,0.35,12);
  const wheelMat=new THREE.MeshStandardMaterial({color:0x14161a, roughness:0.9});
  g.userData.wheels=[];
  [[-1.05,1.55],[1.05,1.55],[-1.05,-1.6],[1.05,-1.6]].forEach(([wx,wz])=>{
    const w=new THREE.Mesh(wheelGeo, wheelMat); w.rotation.z=Math.PI/2;
    w.position.set(wx,0.45,wz); w.castShadow=true; g.add(w); g.userData.wheels.push(w);
  });
  g.userData.headlights=[lf,rt]; g.userData.lightsOn=false;
  return g;
}

/* ---------------- PLAYER & VEHICLES ---------------- */
const player={ pos:new THREE.Vector3(-HALF+ROAD/2, 0, -HALF+30), angle:0, speed:0, hp:100, money:0, inCar:null, onFoot:true };
const playerMesh=new THREE.Group();
const pBody=new THREE.Mesh(new THREE.CapsuleGeometry(0.35,1.0,4,10), new THREE.MeshStandardMaterial({color:0xd8892a, roughness:0.8}));
pBody.position.y=1.0; pBody.castShadow=true; playerMesh.add(pBody);
const pHead=new THREE.Mesh(new THREE.SphereGeometry(0.28,10,10), new THREE.MeshStandardMaterial({color:0xe8b58a, roughness:0.9}));
pHead.position.y=1.85; pHead.castShadow=true; playerMesh.add(pHead);
scene.add(playerMesh);

const parkedCars=[];
function spawnParkedCar(x,z,rot,color){
  const c=buildCar(color??pick(CAR_COLORS));
  c.position.set(x,0,z); c.rotation.y=rot; scene.add(c);
  parkedCars.push(c); return c;
}
// parked cars along roads
for(let i=0;i<26;i++){
  const gx=Math.floor(rand(0,GRID+1));
  const x=-HALF+gx*(BLOCK+ROAD)-ROAD/2;
  const z=rand(-HALF+20,HALF-20);
  spawnParkedCar(x+4.9,z,0);
}
const heroCar=spawnParkedCar(-HALF+ROAD/2+5,-HALF+18,0,0xe8b52a); // mission car

/* ---------------- TRAFFIC ---------------- */
const traffic=[];
function spawnTrafficCar(){
  const [x,z]=pick(carSpawnPoints);
  const c=buildCar(pick(CAR_COLORS));
  const line=Math.floor(rand(0,GRID+1));
  const base=-HALF+line*(BLOCK+ROAD)-ROAD/2;
  const vertical_road = Math.random()<0.5;
  const dir = Math.random()<0.5?1:-1;
  if(vertical_road){ c.position.set(base+ (dir>0? 4.5:-4.5), 0, dir>0? -HALF-10: HALF+10); c.rotation.y = dir>0? 0:Math.PI; c.userData.axis='z'; c.userData.dir=dir; }
  else { c.position.set(dir>0? -HALF-10: HALF+10, 0, base+(dir>0? -4.5:4.5)); c.rotation.y = dir>0? Math.PI/2 : -Math.PI/2; c.userData.axis='x'; c.userData.dir=dir; }
  c.userData.speed=rand(9,15);
  scene.add(c); traffic.push(c);
}
function setTrafficDensity(){
  const want=Math.round(S.traffic*46);
  while(traffic.length>want){ const c=traffic.pop(); scene.remove(c); }
  while(traffic.length<want) spawnTrafficCar();
}

/* ---------------- NPC PEDESTRIANS ---------------- */
const peds=[];
const pedMats=[0x3f6fb5,0xb53f52,0x3fb56a,0xb5933f,0x8a3fb5].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:0.9}));
for(let i=0;i<40;i++){
  const g=new THREE.Group();
  const b=new THREE.Mesh(new THREE.CapsuleGeometry(0.28,0.9,4,8), pick(pedMats));
  b.position.y=0.95; b.castShadow=true; g.add(b);
  const line=Math.floor(rand(0,GRID+1)); const base=-HALF+line*(BLOCK+ROAD)-ROAD/2;
  g.position.set(base+pick([-8.5,8.5]), 0, rand(-HALF+10,HALF-10));
  g.userData.dir=Math.random()<0.5?1:-1; g.userData.axis=Math.random()<0.5?'x':'z';
  scene.add(g); peds.push(g);
}

/* ---------------- WAYPOINT BEACON ---------------- */
const beacon=new THREE.Group();
const bcRing=new THREE.Mesh(new THREE.CylinderGeometry(3.4,3.4,14,24,1,true), new THREE.MeshBasicMaterial({color:0xffd24a, transparent:true, opacity:0.28, side:THREE.DoubleSide}));
bcRing.position.y=7; beacon.add(bcRing);
const bcBase=new THREE.Mesh(new THREE.CylinderGeometry(3.6,3.6,0.4,24), new THREE.MeshBasicMaterial({color:0xffd24a, transparent:true, opacity:0.55}));
bcBase.position.y=0.3; beacon.add(bcBase);
const bcLight=new THREE.PointLight(0xffd24a, 2, 30); bcLight.position.y=4; beacon.add(bcLight);
beacon.visible=false; scene.add(beacon);
let objective=null;

/* ---------------- MISSIONS / STORY ---------------- */
const missions=[
  { title:'บทที่ 1 — ยินดีต้อนรับสู่ NEO BAY', desc:'เดินไปที่จุดสัญญาณสีทองเพื่อพบกับ "ป้านก"',
    pos:[-HALF+ROAD/2, -HALF+70],
    dialog:[ ['ป้านก','โอ้ย! หนูคือคนใหม่ที่มาจากต่างจังหวัดใช่ไหม? เมืองนี้มันไม่ง่ายนะหนู เอาเงินไป 50 ดอลลาร์ ไปหาซื้อรถเก่าสักคัน!'],
             ['คุณ','ขอบคุณครับป้า! ผมจะพยายามสร้างชีวิตใหม่ในเมืองนี้ให้ได้แน่นอน'] ], reward:50 },
  { title:'บทที่ 2 — รถคันแรก', desc:'ขึ้นรถสีเหลืองที่จอดอยู่ใกล้ๆ (กด E) แล้วขับไปที่อู่ซ่อมรถ',
    pos:[HALF-70, -HALF+30],
    dialog:[ ['ช่างแจ็ค','ว้าว! รถรุ่นคลาสสิกเลยนะพี่ เอาไปตีแผ่นแล้วสีใหม่ให้ ตอนนี้มันสมบูรณ์แบบแล้ว พี่พร้อมรับงานแล้วใช่ไหม?'],
             ['คุณ','พร้อมครับ! งานอะไรก็ว่ามา'] ], reward:150, needCar:true },
  { title:'บทที่ 3 — ส่งด่วนกลางคืน', desc:'ขับไปส่งพัสดุที่ท่าเรือ ภายใน 60 วินาที (จับเวลาแล้ว!)',
    pos:[-HALF+40, HALF-60], time:60,
    dialog:[ ['ลูกค้าลึกลับ','พัสดุมาถึงเร็วกว่าที่คิดนะ... เก่งมาก เอาเงินนี่ไป แล้วเราคงได้เจอกันอีกแน่'],
             ['คุณ','ลูกค้าคนนี้แปลกๆ แต่เงินก้อนนี้ช่วยชีวิตผมไว้ได้เลย'] ], reward:300, needCar:true },
  { title:'บทที่ 4 — ไนท์ไลฟ์ของเมือง', desc:'ไปส่งเพื่อนที่คลับกลางเมือง (สังเกตไฟเมืองยามค่ำคืน)',
    pos:[HALF-30, HALF-30],
    dialog:[ ['ดีเจมูน','บรรยากาศคืนนี้มันสุดยอดมาก! ขอบใจนะที่พาเพื่อนมาส่ง เมืองนี้เจริญขึ้นเพราะคนแบบแกแหละ'],
             ['คุณ','คืนนี้เมืองนี้ดูมีชีวิตชีวาจริงๆ... ผมรักเมืองนี้แล้วสิ'] ], reward:250, needCar:true },
  { title:'บทสุดท้าย — ราชินีแห่ง NEO BAY', desc:'พบกับ "เจ้าหญิงมาเฟีย" ที่ตึกระฟ้ากลางเมือง',
    pos:[0,0],
    dialog:[ ['เจ้าหญิงมาเฟีย','นายทำภารกิจทั้งหมดสำเร็จได้ดีมาก... ตอนนี้เมืองนี้รู้จักชื่อของนายแล้ว NEO BAY คือบ้านของนายแล้วล่ะ'],
             ['คุณ','ผมมาถึงตรงนี้ได้เพราะทุกคนที่ช่วยเหลือผม เมืองนี้คือบ้านของผมจริงๆ'],
             ['ระบบ','🎉 จบเนื้อเรื่อง! ขอบคุณที่เล่น NEO BAY — ขับรถเที่ยวเมืองต่อได้เลย (Free Roam)'] ], reward:500, needCar:true },
];
let missionIdx=0, missionState='idle', missionTimer=0, freeRoam=false;

function startMission(i){
  const m=missions[i];
  missionState='active';
  objective=new THREE.Vector3(m.pos[0],0,m.pos[1]);
  beacon.position.copy(objective); beacon.visible=true;
  missionTimer=m.time||0;
  $('mtitle').textContent=m.title;
  $('mdesc').textContent=m.desc+(m.time?` ⏱ เหลือ: ${m.time} วิ`:'');
  showBigTitle('ภารกิจใหม่', m.title);
}
function completeMission(){
  const m=missions[missionIdx];
  player.money+=m.reward;
  updateHUD();
  missionState='dialog'; dialogIdx=0;
  beacon.visible=false; objective=null;
  showDialog(m.dialog);
}
let dialogIdx=0;
function showDialog(lines){
  $('dialog').classList.remove('hidden');
  $('dwho').textContent=lines[dialogIdx][0];
  $('dtext').textContent=lines[dialogIdx][1];
}
function nextDialog(){
  const m=missions[missionIdx];
  dialogIdx++;
  if(dialogIdx<m.dialog.length){ showDialog(m.dialog); }
  else{
    $('dialog').classList.add('hidden');
    showToast(`สำเร็จ! +$${m.reward}`);
    missionIdx++;
    if(missionIdx<missions.length) setTimeout(()=>startMission(missionIdx), 1500);
    else{ freeRoam=true; $('mtitle').textContent='Free Roam'; $('mdesc').textContent='เที่ยวได้ทั่วเมือง — นั่งรถชมวิว, ขับรถได้ทุกถนน!'; }
  }
}
$('dialog').addEventListener('click', ()=>{ if(missionState==='dialog') nextDialog(); });

/* ---------------- HUD helpers ---------------- */
function showToast(t){ const el=$('toast'); el.textContent=t; el.style.opacity=1; el.style.top='20%'; setTimeout(()=>{el.style.opacity=0; el.style.top='24%';},2600); }
function showBigTitle(t1,t2){ $('bt1').textContent=t1; $('bt2').textContent=t2; const el=$('bigtitle'); el.style.opacity=1; setTimeout(()=>el.style.opacity=0,3400); }
function updateHUD(){
  $('money').textContent='$'+player.money;
  $('hp').textContent=Math.max(0,Math.round(player.hp));
}

/* ---------------- SPEEDOMETER ---------------- */
const scv=$('speedocv'), sg=scv.getContext('2d');
function drawSpeedo(kmh){
  sg.clearRect(0,0,340,340);
  const cx=170,cy=170,R=140;
  sg.beginPath(); sg.arc(cx,cy,R,0,Math.PI*2); sg.fillStyle='rgba(8,12,20,0.55)'; sg.fill();
  sg.beginPath(); sg.arc(cx,cy,R,0,Math.PI*2); sg.strokeStyle='rgba(255,255,255,0.18)'; sg.lineWidth=6; sg.stroke();
  const a0=Math.PI*0.75, a1=Math.PI*2.25;
  for(let v=0;v<=240;v+=20){
    const a=a0+(a1-a0)*(v/240);
    const inner=v%40===0?R-22:R-12;
    sg.beginPath();
    sg.moveTo(cx+Math.cos(a)*inner, cy+Math.sin(a)*inner);
    sg.lineTo(cx+Math.cos(a)*(R-4), cy+Math.sin(a)*(R-4));
    sg.strokeStyle=v>=180?'#ff5e3a':'rgba(255,255,255,0.5)'; sg.lineWidth=v%40===0?4:2; sg.stroke();
  }
  const a=a0+(a1-a0)*Math.min(kmh,240)/240;
  sg.beginPath(); sg.moveTo(cx,cy); sg.lineTo(cx+Math.cos(a)*(R-32), cy+Math.sin(a)*(R-32));
  sg.strokeStyle='#ffd24a'; sg.lineWidth=5; sg.lineCap='round'; sg.stroke();
  sg.beginPath(); sg.arc(cx,cy,10,0,Math.PI*2); sg.fillStyle='#ffd24a'; sg.fill();
  sg.fillStyle='#fff'; sg.font='600 34px Kanit, sans-serif'; sg.textAlign='center';
  sg.fillText(Math.round(kmh), cx, cy+62);
  sg.fillStyle='#8fa3bf'; sg.font='400 15px Kanit, sans-serif'; sg.fillText('km/h', cx, cy+86);
}

/* ---------------- MINIMAP ---------------- */
const mm=$('minimap'), mg=mm.getContext('2d');
function drawMinimap(){
  const W=380, scale=0.42;
  mg.fillStyle='#0d1420'; mg.fillRect(0,0,W,W);
  mg.save(); mg.translate(W/2,W/2);
  const px=player.pos.x, pz=player.pos.z;
  mg.fillStyle='#2c3542';
  for(let i=0;i<=GRID;i++){
    const b=-HALF+i*(BLOCK+ROAD)-ROAD/2;
    const sx=(b-px)*scale, sw=ROAD*scale;
    mg.fillRect(sx-sw/2, (-HALF-pz)*scale, sw, HALF*2*scale);
    mg.fillRect((-HALF-px)*scale, (b-pz)*scale-sw/2, HALF*2*scale, sw);
  }
  if(objective){
    mg.save();
    let ox=(objective.x-px)*scale, oz=(objective.z-pz)*scale;
    ox=Math.max(-W/2+14,Math.min(W/2-14,ox)); oz=Math.max(-W/2+14,Math.min(W/2-14,oz));
    mg.fillStyle='#ffd24a'; mg.beginPath(); mg.arc(ox,oz,9,0,Math.PI*2); mg.fill();
    mg.restore();
  }
  mg.fillStyle='rgba(120,170,255,0.7)';
  for(const c of traffic){ const ox=(c.position.x-px)*scale, oz=(c.position.z-pz)*scale; if(Math.abs(ox)<W/2-4&&Math.abs(oz)<W/2-4){ mg.fillRect(ox-2,oz-2,4,4);} }
  mg.rotate(-camYaw);
  mg.fillStyle='#ff5e3a'; mg.beginPath(); mg.moveTo(0,-12); mg.lineTo(8,9); mg.lineTo(-8,9); mg.closePath(); mg.fill();
  mg.restore();
}

/* ---------------- SOUND (WebAudio engine) ---------------- */
let audioCtx=null, engOsc=null, engGain=null;
function initAudio(){
  if(audioCtx) return;
  audioCtx=new (window.AudioContext||window.webkitAudioContext)();
  engOsc=audioCtx.createOscillator(); engOsc.type='sawtooth';
  engGain=audioCtx.createGain(); engGain.gain.value=0;
  const filt=audioCtx.createBiquadFilter(); filt.type='lowpass'; filt.frequency.value=600;
  engOsc.connect(filt); filt.connect(engGain); engGain.connect(audioCtx.destination);
  engOsc.start();
}
function updateEngineSound(speed){
  if(!audioCtx||!S.sound){ if(engGain) engGain.gain.value=0; return; }
  const s=Math.abs(player.speed);
  engGain.gain.value = player.inCar? Math.min(0.06, 0.015+s*0.004) : 0;
  engOsc.frequency.value = 55 + s*9;
}

/* ---------------- INPUT ---------------- */
const keys={};
addEventListener('keydown',e=>{ keys[e.code]=true;
  if(e.code==='Escape') togglePause();
  if(e.code==='Space'&&missionState==='dialog') nextDialog();
});
addEventListener('keyup',e=>keys[e.code]=false);
let camYaw=Math.PI, camPitch=0.28, dragging=false, lastX=0,lastY=0, camDist=8;
renderer.domElement.addEventListener('mousedown',e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;});
addEventListener('mouseup',()=>dragging=false);
addEventListener('mousemove',e=>{ if(!dragging)return; camYaw-=(e.clientX-lastX)*0.005; camPitch=Math.max(-0.1,Math.min(1.2,camPitch+(e.clientY-lastY)*0.004)); lastX=e.clientX;lastY=e.clientY;});
addEventListener('wheel',e=>{ camDist=Math.max(4,Math.min(20,camDist+e.deltaY*0.01)); },{passive:true});
addEventListener('resize',()=>{ camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight); });

/* ---- TOUCH / MOBILE CONTROLS ---- */
const touchUI=document.getElementById('touch-ui');
const isMobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
if(isMobile) touchUI.classList.add('active');
const joy={x:0,y:0};
let tGas=false, tBrake=false, tSteer=0;
(function initTouch(){
  const base=document.getElementById('joy-base'), knob=document.getElementById('joy-knob');
  if(!base) return;
  let id=null, cx=0, cy=0, R=52;
  base.addEventListener('touchstart',e=>{e.preventDefault(); const t=e.changedTouches[0]; id=t.identifier; const r=base.getBoundingClientRect(); cx=r.left+r.width/2; cy=r.top+r.height/2;},{passive:false});
  addEventListener('touchmove',e=>{ for(const t of e.changedTouches){ if(t.identifier===id){ let dx=t.clientX-cx, dy=t.clientY-cy; const d=Math.hypot(dx,dy); if(d>R){dx*=R/d;dy*=R/d;} knob.style.transform=`translate(${dx}px,${dy}px)`; joy.x=dx/R; joy.y=-dy/R; } } },{passive:false});
  addEventListener('touchend',e=>{ for(const t of e.changedTouches){ if(t.identifier===id){ id=null; joy.x=joy.y=0; knob.style.transform='translate(0,0)'; } } });
  const bind=(el,setter)=>{ if(!el)return; el.addEventListener('touchstart',e=>{e.preventDefault(); setter(true); el.classList.add('on');},{passive:false}); el.addEventListener('touchend',e=>{e.preventDefault(); setter(false); el.classList.remove('on');},{passive:false}); };
  bind(document.getElementById('t-gas'), v=>tGas=v);
  bind(document.getElementById('t-brake'), v=>tBrake=v);
  const act=document.getElementById('t-action');
  if(act) act.addEventListener('touchstart',e=>{ e.preventDefault(); if(!paused && started) tryToggleCar(); },{passive:false});
})();

/* enter/exit car */
function tryToggleCar(){
  if(player.inCar){
    const c=player.inCar;
    playerMesh.visible=true;
    player.inCar=null; player.onFoot=true;
    player.pos.set(c.position.x+Math.cos(c.rotation.y)*2.5, 0, c.position.z-Math.sin(c.rotation.y)*2.5);
    c.userData.lightsOn=false; setCarLights(c,false);
    showToast('ลงจากรถ');
  } else {
    let best=null,bd=6;
    for(const c of parkedCars){
      const d=Math.hypot(c.position.x-player.pos.x, c.position.z-player.pos.z);
      if(d<bd){bd=d;best=c;}
    }
    if(best){
      player.inCar=best; player.onFoot=false; playerMesh.visible=false;
      player.angle=best.rotation.y; player.speed=0;
      best.userData.lightsOn=true; setCarLights(best,true);
      showToast('ขับรถ: WASD เร่ง/เลี้ยว · Space เบรกมือ');
      initAudio();
    } else showHint('ไม่มีรถใกล้ๆ ให้ขึ้น (หารถจอดข้างถนน)');
  }
}
addEventListener('keydown',e=>{ if(e.code==='KeyE' && !paused && started) tryToggleCar(); });
function setCarLights(c,on){ c.userData.headlights.forEach(h=>h.material.emissiveIntensity=on?2.5:0); }
let hintTimer=null;
function showHint(t){ const el=$('hint'); el.textContent=t; el.classList.remove('hidden'); clearTimeout(hintTimer); hintTimer=setTimeout(()=>el.classList.add('hidden'),2200); }

/* ---------------- COLLISION ---------------- */
function collide(pos, radius){
  let hit=false;
  for(const b of colliders){
    const cx=Math.max(b.x1,Math.min(pos.x,b.x2));
    const cz=Math.max(b.z1,Math.min(pos.z,b.z2));
    const dx=pos.x-cx, dz=pos.z-cz;
    const d2=dx*dx+dz*dz;
    if(d2<radius*radius){
      const d=Math.sqrt(d2)||0.001;
      pos.x=cx+dx/d*radius; pos.z=cz+dz/d*radius; hit=true;
    }
  }
  const L=HALF+60;
  pos.x=Math.max(-L,Math.min(L,pos.x)); pos.z=Math.max(-L,Math.min(L,pos.z));
  return hit;
}

/* ---------------- DAY/NIGHT ---------------- */
function updateSky(t){
  const day = Math.max(0, Math.sin((t-6)/12*Math.PI));
  const night = 1-Math.min(1,day*1.6);
  const ang=(t-6)/12*Math.PI;
  const sunH=Math.max(-0.3,Math.sin(ang)), sunAz=Math.cos(ang);
  sunDisc.position.set(player.pos.x+sunAz*1400, sunH*900, player.pos.z+500);
  sun.position.set(player.pos.x+sunAz*300, Math.max(20,sunH*300), player.pos.z+120);
  sun.target.position.set(player.pos.x, 0, player.pos.z);
  sunDisc.visible = sunH>-0.05;
  sunDisc.material.color.setHSL(0.09, 0.9, Math.min(0.8, 0.35+sunH*0.5));
  sun.intensity=0.2+day*2.4;
  sun.color.setHSL(0.08, 0.5, 0.5+day*0.35);
  hemi.intensity=0.15+day*0.85;
  hemi.color.setHSL(0.58, 0.5, 0.35+day*0.4);
  const topC=new THREE.Color().setHSL(0.6, 0.7, 0.06+day*0.5);
  const botC=new THREE.Color().setHSL(day>0.2?0.07:0.62, 0.6, day>0.2?0.35+day*0.35:0.09);
  skyMat.uniforms.top.value.copy(topC);
  skyMat.uniforms.bottom.value.copy(botC);
  scene.fog.color.copy(botC);
  const glow=Math.min(1,Math.max(0,(0.25-day)*3));
  for(const b of buildingList) b.material.emissiveIntensity=glow*0.85;
  bulbMat.emissiveIntensity=glow*3;
  for(const b of bulbs) if(b.userData.light) b.userData.light.intensity=glow*14;
}

/* ---------------- PAUSE / MENUS ---------------- */
let paused=false, started=false;
function togglePause(){
  if(!started) return;
  paused=!paused;
  $('settings').classList.toggle('hidden', !paused);
}
$('btn-settings').onclick=()=>{ $('settings').classList.remove('hidden'); };
$('btn-play').onclick=()=>{
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  started=true; paused=false;
  startMission(0);
  initAudio();
  showHint(isMobile? 'ปุ่ม E = ขึ้น/ลงรถ · joystick = เดิน' : 'เดิน: WASD · กล้อง: ลากเมาส์ · ขึ้น/ลงรถ: E');
};
$('btn-close-set').onclick=()=>{ if(started){paused=false;} $('settings').classList.add('hidden'); };

/* settings bindings */
function bindSeg(id, key, cb){
  $(id).querySelectorAll('button').forEach(b=>{
    b.onclick=()=>{ $(id).querySelectorAll('button').forEach(x=>x.classList.remove('on')); b.classList.add('on'); S[key]=+b.dataset.v; cb&&cb(); };
  });
}
bindSeg('seg-quality','quality',applyQuality);
bindSeg('seg-shadow','shadows',applyQuality);
bindSeg('seg-cycle','cycle');
bindSeg('seg-map','minimap',()=>$('minimap-wrap').classList.toggle('hidden',!S.minimap));
bindSeg('seg-sound','sound');
$('rng-time').oninput=e=>{ S.time=+e.target.value; $('lbl-time').textContent=fmtTime(S.time); S.cycle=false; syncSeg('seg-cycle',0); };
$('rng-traffic').oninput=e=>{ S.traffic=+e.target.value; $('lbl-traffic').textContent=Math.round(S.traffic*100)+'%'; setTrafficDensity(); };
$('rng-fov').oninput=e=>{ S.fov=+e.target.value; $('lbl-fov').textContent=S.fov+'°'; applyQuality(); };
function syncSeg(id,v){ $(id).querySelectorAll('button').forEach(x=>x.classList.toggle('on',+x.dataset.v===v)); }
function fmtTime(t){ const h=Math.floor(t)%24, m=Math.floor((t%1)*60); return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'); }

/* ---------------- MAIN LOOP ---------------- */
let last=performance.now();
function animate(now){
  requestAnimationFrame(animate);
  const dt=Math.min(0.05,(now-last)/1000); last=now;
  if(!paused){
    if(S.cycle){ S.time=(S.time+dt*0.08)%24; $('rng-time').value=S.time; $('lbl-time').textContent=fmtTime(S.time); }
    updateSky(S.time);
    if(started) update(dt);
  }
  if(started){ drawMinimap(); }
  renderer.render(scene,camera);
}
function update(dt){
  /* ---- player control ---- */
  if(player.onFoot){
    const sp = keys.ShiftLeft||keys.ShiftRight? 9:4.5;
    let mx=0,mz=0;
    if(keys.KeyW||tGas) mz+=1; if(keys.KeyS||tBrake) mz-=1;
    if(keys.KeyA||tSteer>0.3) mx+=1; if(keys.KeyD||tSteer<-0.3) mx-=1;
    if(Math.abs(joy.x)>0.15||Math.abs(joy.y)>0.15){ mx+=joy.x; mz+=joy.y; }
    if(mx||mz){
      const len=Math.hypot(mx,mz);
      const fx=Math.sin(camYaw+Math.PI), fz=Math.cos(camYaw+Math.PI);
      const rx=Math.cos(camYaw+Math.PI), rz=-Math.sin(camYaw+Math.PI);
      const dx=(fx*mz+rx*mx)/len, dz=(fz*mz+rz*mx)/len;
      player.pos.x+=dx*sp*dt; player.pos.z+=dz*sp*dt;
      collide(player.pos, 0.5);
      playerMesh.rotation.y=Math.atan2(dx,dz);
      playerMesh.position.y = Math.abs(Math.sin(now2()*8))*0.06;
    }
    playerMesh.position.set(player.pos.x, playerMesh.position.y, player.pos.z);
  } else {
    const c=player.inCar;
    const acc = (keys.KeyW||tGas)?1:0, brk=(keys.KeyS||tBrake)?1:0, hand=keys.Space||false;
    let steer=(keys.KeyA?1:0)-(keys.KeyD?1:0);
    if(!steer && Math.abs(joy.x)>0.12) steer=-joy.x;
    const maxSpd=32;
    player.speed += acc*22*dt - brk*30*dt;
    if(hand) player.speed*=Math.pow(0.2,dt);
    player.speed*=Math.pow(0.55,dt);
    player.speed=Math.max(-12,Math.min(maxSpd,player.speed));
    player.angle += steer * dt * 2.1 * Math.min(1,Math.abs(player.speed)/8) * Math.sign(player.speed||1);
    const nx=c.position.x+Math.sin(player.angle)*player.speed*dt;
    const nz=c.position.z+Math.cos(player.angle)*player.speed*dt;
    const probe=new THREE.Vector3(nx,0,nz);
    if(collide(probe,1.6)){
      player.speed*=0.3;
      player.hp-=Math.abs(player.speed)*0.35;
      if(Math.abs(player.speed)>12){ $('damage').style.opacity=0.9; setTimeout(()=>$('damage').style.opacity=0,250); }
      updateHUD();
    }
    for(const pc of parkedCars){
      if(pc===c) continue;
      const dx=probe.x-pc.position.x, dz=probe.z-pc.position.z, dd=Math.hypot(dx,dz);
      if(dd<3.1 && dd>0.001){ probe.x=pc.position.x+dx/dd*3.1; probe.z=pc.position.z+dz/dd*3.1; player.speed*=0.35; }
    }
    c.position.x=probe.x; c.position.z=probe.z;
    c.rotation.y=player.angle;
    c.userData.wheels.forEach(w=>w.rotation.x+=player.speed*dt*2.2);
    c.rotation.z=-steer*Math.min(0.04,Math.abs(player.speed)*0.0015);
    player.pos.set(c.position.x,0,c.position.z);
    drawSpeedo(Math.abs(player.speed)*3.6);
    updateEngineSound(player.speed);
  }
  if(player.onFoot){ drawSpeedo(0); updateEngineSound(0); }

  /* ---- traffic AI ---- */
  for(const c of traffic){
    c.position[c.userData.axis==='x'?'x':'z'] += c.userData.dir*c.userData.speed*dt;
    c.userData.wheels.forEach(w=>w.rotation.x+=c.userData.speed*dt*2.2);
    const p=c.position;
    if(c.userData.axis==='x'){ if(c.userData.dir>0&&p.x>HALF+40)p.x=-HALF-40; if(c.userData.dir<0&&p.x<-HALF-40)p.x=HALF+40; }
    else { if(c.userData.dir>0&&p.z>HALF+40)p.z=-HALF-40; if(c.userData.dir<0&&p.z<-HALF-40)p.z=HALF+40; }
    if(player.inCar){
      const d=Math.hypot(p.x-player.pos.x,p.z-player.pos.z);
      if(d<6) c.userData.speed=Math.max(0,c.userData.speed-20*dt); else c.userData.speed=Math.min(14,c.userData.speed+8*dt);
    }
  }
  /* ---- pedestrians ---- */
  for(const p of peds){
    p.position[p.userData.axis]+=p.userData.dir*1.6*dt;
    p.rotation.y = p.userData.axis==='x' ? (p.userData.dir>0?Math.PI/2:-Math.PI/2) : (p.userData.dir>0?0:Math.PI);
    p.position.y=Math.abs(Math.sin(now2()*7+p.id))*0.05;
    const pos=p.userData.axis==='x'?p.position.x:p.position.z;
    if(pos>HALF-5)p.userData.dir=-1; if(pos<-HALF+5)p.userData.dir=1;
  }
  /* ---- mission logic ---- */
  if(missionState==='active' && objective){
    const m=missions[missionIdx];
    if(m.time){
      missionTimer-=dt;
      $('mdesc').textContent=m.desc+` ⏱ เหลือ: ${Math.max(0,Math.ceil(missionTimer))} วิ`;
      if(missionTimer<=0){ showToast('⏰ หมดเวลา! ลองใหม่อีกครั้ง'); missionTimer=m.time; player.hp-=10; updateHUD(); }
    }
    const d=Math.hypot(player.pos.x-objective.x, player.pos.z-objective.z);
    $('objdist').textContent=`📍 ระยะ: ${Math.round(d)} ม.`;
    bcRing.material.opacity=0.2+Math.abs(Math.sin(now2()*2))*0.15;
    const ok = (!m.needCar || player.inCar);
    if(d<4.5 && ok) completeMission();
    else if(d<4.5 && !ok) showHint('ภารกิจนี้ต้องขับรถไปให้ถึง! (กด E เพื่อขึ้นรถ)');
  }

  /* ---- camera ---- */
  const targetY = player.inCar? 2.2:1.8;
  const cd = player.inCar? Math.max(7,camDist): Math.max(5,camDist);
  const tx=player.pos.x - Math.sin(camYaw)*cd*Math.cos(camPitch);
  const tz=player.pos.z + Math.cos(camYaw)*cd*Math.cos(camPitch);
  const ty=targetY + Math.sin(camPitch)*cd;
  camera.position.lerp(new THREE.Vector3(tx,ty,tz), 1-Math.pow(0.001,dt));
  camera.lookAt(player.pos.x, targetY, player.pos.z);
  $('clock').textContent=fmtTime(S.time)+' · NEO BAY'+(freeRoam?' · FREE ROAM':'');
}
function now2(){ return performance.now()/1000; }

/* ---------------- BOOT ---------------- */
let progress=0;
const bootSteps=[
  ()=>{ applyQuality(); },
  ()=>{ updateSky(S.time); },
  ()=>{ setTrafficDensity(); },
  ()=>{ playerMesh.position.copy(player.pos); camera.position.set(player.pos.x+10,6,player.pos.z+10); },
];
let bootIdx=0;
const bootTimer=setInterval(()=>{
  progress+=100/bootSteps.length*1.2;
  $('loadbar').firstElementChild.style.width=Math.min(100,progress)+'%';
  if(bootIdx<bootSteps.length) bootSteps[bootIdx++]();
  if(progress>=100){
    clearInterval(bootTimer);
    setTimeout(()=>{
      $('loading').style.opacity=0;
      setTimeout(()=>$('loading').remove(),900);
      $('menu').classList.remove('hidden');
    },400);
  }
},150);
requestAnimationFrame(animate);
