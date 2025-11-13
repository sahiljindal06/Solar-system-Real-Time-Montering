// Overwrite your current app.js with this upgraded version.
// Includes textured asteroids and optional Real-Time ephemeris integration (mock mode enabled by default).

import * as THREE from './libs/three/three.module.js';
import { OrbitControls } from './libs/three/OrbitControls.js';

// ---------- Scene / Camera / Renderer ----------
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 5000);
camera.position.set(0, 120, 260);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
document.body.appendChild(renderer.domElement);

// ---------- Basic Lights ----------
scene.add(new THREE.AmbientLight(0xffffff, 0.25));
const sunLight = new THREE.PointLight(0xffffff, 2.2, 0, 2);
scene.add(sunLight);

// ---------- Background fallback ----------
const loader = new THREE.TextureLoader();
try {
  scene.background = loader.load('textures/background.webp');
} catch (e) {
  scene.background = new THREE.Color(0x000010);
}

// ---------- Sun ----------
const sun = new THREE.Mesh(
  new THREE.SphereGeometry(6.5, 64, 64),
  new THREE.MeshBasicMaterial({ map: loader.load('textures/sun.webp'), toneMapped: false })
);
scene.add(sun);
const sunGlow = new THREE.Mesh(new THREE.SphereGeometry(7.0, 32, 32), new THREE.MeshBasicMaterial({ color: 0xffffcc, transparent: true, opacity: 0.06 }));
scene.add(sunGlow);

// ---------- Planets (name, orbitR, size, axialSpeed, orbitalSpeed) ----------
const planets = [
  ['Mercury', 9, 0.9, 0.004, 0.008],
  ['Venus', 13, 1.4, 0.002, 0.006],
  ['Earth', 17, 1.4, 0.02, 0.005],
  ['Mars', 21, 1.05, 0.018, 0.004],
  ['Jupiter', 28, 2.6, 0.03, 0.0025],
  ['Saturn', 36, 2.1, 0.025, 0.0018],
  ['Uranus', 44, 1.7, 0.024, 0.0014],
  ['Neptune', 52, 1.7, 0.023, 0.0012]
];

const planetGroups = []; // groups used for simulated orbits (we will move groups for real-time)
const planetMeshes = [];
const orbitLines = [];

function makeOrbit(r, color=0x666666){
  const seg=256;
  const pos = new Float32Array((seg+1)*3);
  for(let i=0;i<=seg;i++){
    const th = (i/seg)*Math.PI*2;
    pos[i*3] = Math.cos(th)*r;
    pos[i*3+1] = 0;
    pos[i*3+2] = Math.sin(th)*r;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent:true, opacity:0.12 }));
}

const textureLoader = loader;
planets.forEach((p, idx) => {
  const [name, orbitR, size, axialSpeed, orbitalSpeed] = p;
  const group = new THREE.Group(); // orbit group; for RT we'll set group.position to precise coordinates and set mesh at (0,0,0)
  scene.add(group);
  const geo = new THREE.SphereGeometry(size, 32, 24);
  let mat;
  try {
    const tex = textureLoader.load(`textures/${name.toLowerCase()}.jpg`);
    mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  } catch (e) {
    mat = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 1 });
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.x = orbitR; // initial simulated position on X-axis
  mesh.userData = { name, idx, orbitR, size, axialSpeed, orbitalSpeed };
  group.add(mesh);

  planetGroups.push(group);
  planetMeshes.push(mesh);
  const orbit = makeOrbit(orbitR);
  scene.add(orbit);
  orbitLines.push(orbit);
});

// ---------- Moons ----------
const moons = [];
const moonDefs = {
  2: [{ name: 'Moon', dist: 2.2, size: 0.32, speed: 0.018 }],
  3: [{ name: 'Phobos', dist: 1.1, size: 0.12, speed: 0.04 }, { name: 'Deimos', dist: 1.6, size: 0.09, speed: 0.03 }],
  4: [{ name: 'Io', dist: 3.0, size: 0.33, speed: 0.018 }, { name: 'Europa', dist: 3.8, size: 0.3, speed: 0.014 }],
  5: [{ name: 'Titan', dist: 3.6, size: 0.45, speed: 0.007 }]
};
Object.keys(moonDefs).forEach(pi => {
  const parentIndex = parseInt(pi,10);
  moonDefs[pi].forEach(def => {
    const mat = new THREE.MeshStandardMaterial({ color: 0xbdbdbd, roughness: 1 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(def.size, 12, 8), mat);
    scene.add(mesh);
    moons.push({ mesh, parent: planetMeshes[parentIndex], radial: def.dist, angle: Math.random()*Math.PI*2, speed: def.speed, name: def.name });
  });
});

// ---------- Instanced Earth satellites ----------
const SAT_COUNT = 650;
const satParent = planetMeshes[2];
let satelliteInstanced = null;
function createSatellites(){
  const satGeo = new THREE.BoxGeometry(0.08,0.08,0.08);
  const satMat = new THREE.MeshStandardMaterial({ color: 0xffdd66, roughness: 0.8, metalness: 0.2 });
  const inst = new THREE.InstancedMesh(satGeo, satMat, SAT_COUNT);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  inst.count = SAT_COUNT;
  const sats = [];
  for(let i=0;i<SAT_COUNT;i++){
    const sma = 1.8 + Math.random()*3.2;
    const inc = (Math.random()-0.5) * 0.6;
    const ang = Math.random()*Math.PI*2;
    const speed = 0.01 + Math.random()*0.03;
    sats.push({ sma, inc, ang, speed });
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3(Math.cos(ang)*sma, Math.sin(inc)*0.02, Math.sin(ang)*sma);
    m.setPosition(pos);
    inst.setMatrixAt(i, m);
  }
  inst.userData.sats = sats;
  scene.add(inst);
  satelliteInstanced = inst;
}
createSatellites();

// ---------- Galaxy points & labels ----------
const galaxyPoints = [];
const galaxyData = [
  { name: 'Andromeda (M31)', pos: new THREE.Vector3(-800, 120, -1600), color: 0xe0e0ff, size: 10 },
  { name: 'Triangulum (M33)', pos: new THREE.Vector3(-700, 80, -1200), color: 0xd0eaff, size: 6 },
  { name: 'Large Magellanic Cloud', pos: new THREE.Vector3(1200, -200, -900), color: 0xffe6cc, size: 7 },
  { name: 'Small Magellanic Cloud', pos: new THREE.Vector3(1250, -170, -950), color: 0xffd9cc, size: 5 },
  { name: 'Sagittarius Dwarf', pos: new THREE.Vector3(600, -80, -400), color: 0xffcccc, size: 3 }
];
const galaxyGroup = new THREE.Group();
scene.add(galaxyGroup);
const galaxyLabelContainer = [];
galaxyData.forEach(g => {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute([g.pos.x, g.pos.y, g.pos.z], 3));
  const mat = new THREE.PointsMaterial({ size: g.size, color: g.color, depthWrite: false });
  const pts = new THREE.Points(geom, mat);
  galaxyGroup.add(pts);
  const lbl = document.createElement('div');
  lbl.className = 'galaxy-label';
  lbl.textContent = g.name;
  lbl.style.position = 'absolute';
  lbl.style.color = '#fffc';
  lbl.style.fontSize = '12px';
  lbl.style.fontWeight = '600';
  lbl.style.pointerEvents = 'none';
  document.body.appendChild(lbl);
  galaxyLabelContainer.push({ label: lbl, pos: g.pos });
  galaxyPoints.push(pts);
});

// ---------- Deep-space & star fields ----------
function createDeepSpace(count = 1500, radius = 3000){
  const pos = new Float32Array(count*3);
  const cols = new Float32Array(count*3);
  for(let i=0;i<count;i++){
    const phi = Math.acos(2*Math.random()-1);
    const theta = 2*Math.PI*Math.random();
    const r = radius * (0.85 + 0.3*Math.random());
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.sin(phi) * Math.sin(theta);
    const z = r * Math.cos(phi);
    pos[i*3] = x; pos[i*3+1] = y; pos[i*3+2] = z;
    const c = 0.6 + Math.random()*0.4;
    cols[i*3] = cols[i*3+1] = cols[i*3+2] = c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos,3));
  g.setAttribute('color', new THREE.BufferAttribute(cols,3));
  const m = new THREE.PointsMaterial({ size: 1.5, vertexColors: true, opacity: 0.95, depthWrite: false });
  const pts = new THREE.Points(g, m);
  return pts;
}
const deepField = createDeepSpace(2000, 3000);
scene.add(deepField);

function createStarfield(count = 3000, radius = 2200){
  const pos = new Float32Array(count*3);
  for(let i=0;i<count;i++){
    const phi = Math.acos(2*Math.random()-1);
    const theta = 2*Math.PI*Math.random();
    const r = radius * (0.6 + 0.4*Math.random());
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.sin(phi) * Math.sin(theta);
    const z = r * Math.cos(phi);
    pos[i*3] = x; pos[i*3+1] = y; pos[i*3+2] = z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos,3));
  const m = new THREE.PointsMaterial({ size: 0.8, color: 0xffffff, opacity: 0.95, depthWrite: false });
  return new THREE.Points(g, m);
}
const starField = createStarfield(3000, 2200);
scene.add(starField);

// ---------- ASTEROID TEXTURE and textured Points ----------
const ASTEROID_TEX = (() => {
  try {
    return loader.load('textures/aestroid.jpg');
  } catch(e) {
    console.warn('Asteroid texture not found: textures/aestroid.jpg — falling back to colored points.');
    return null;
  }
})();

function createAsteroidBelt(count = 5000, inner = 24, outer = 30) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = inner + Math.random() * (outer - inner);
    const y = (Math.random() - 0.5) * 0.6;
    const x = Math.cos(a) * r + (Math.random()-0.5)*0.05;
    const z = Math.sin(a) * r + (Math.random()-0.5)*0.05;
    positions[i*3] = x;
    positions[i*3+1] = y;
    positions[i*3+2] = z;
    const g = 0.5 + Math.random() * 0.25;
    colors[i*3] = g;
    colors[i*3+1] = g;
    colors[i*3+2] = g;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const matOptions = {
    size: 0.8,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    sizeAttenuation: true,
    alphaTest: 0.25,
  };
  if (ASTEROID_TEX) {
    matOptions.map = ASTEROID_TEX;
    matOptions.alphaTest = 0.5;
  } else {
    matOptions.color = 0x999999;
  }

  const mat = new THREE.PointsMaterial(matOptions);
  mat.blending = THREE.AdditiveBlending;
  const points = new THREE.Points(geom, mat);
  points.userData = { rotationSpeed: 0.0006 };
  return points;
}
const asteroidBelt = createAsteroidBelt(5000, 24, 30);
scene.add(asteroidBelt);

function createScatteredAsteroids(count = 350, minR=80, maxR=300) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const phi = Math.acos(2 * Math.random() - 1);
    const theta = 2 * Math.PI * Math.random();
    const r = minR + Math.random() * (maxR - minR);
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = (Math.random() - 0.5) * 60;
    const z = r * Math.cos(phi);
    positions[i*3] = x;
    positions[i*3+1] = y;
    positions[i*3+2] = z;
    const c = 0.5 + Math.random() * 0.5;
    colors[i*3] = c;
    colors[i*3+1] = c;
    colors[i*3+2] = c;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const matOptions = {
    size: 1.6,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    sizeAttenuation: true,
    alphaTest: 0.25,
  };
  if (ASTEROID_TEX) {
    matOptions.map = ASTEROID_TEX;
    matOptions.alphaTest = 0.5;
  } else {
    matOptions.color = 0xaaaaaa;
  }
  const mat = new THREE.PointsMaterial(matOptions);
  mat.blending = THREE.AdditiveBlending;
  const points = new THREE.Points(geom, mat);
  return points;
}
const scatteredAsteroids = createScatteredAsteroids(350, 80, 300);
scene.add(scatteredAsteroids);

// ---------- Controls & UI ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.maxPolarAngle = Math.PI * 0.49;
controls.screenSpacePanning = false;

window.addEventListener('resize', onWindowResize);
function onWindowResize(){
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// UI panel
const ui = document.createElement('div');
ui.id = 'uiPanel';
ui.style.position = 'absolute';
ui.style.left = '12px';
ui.style.top = '12px';
ui.style.padding = '10px';
ui.style.background = 'rgba(0,0,0,0.45)';
ui.style.color = '#fff';
ui.style.borderRadius = '8px';
ui.style.zIndex = 30;
ui.style.fontFamily = 'Arial, sans-serif';
document.body.appendChild(ui);

ui.innerHTML = `<div style="font-weight:700;margin-bottom:6px">Solar System — Universe Layer</div>`;
const btnGalaxies = document.createElement('button'); btnGalaxies.textContent='Toggle Galaxies'; btnGalaxies.style.marginRight='6px';
const btnSatellites = document.createElement('button'); btnSatellites.textContent='Toggle Satellites'; btnSatellites.style.marginRight='6px';
const btnDeep = document.createElement('button'); btnDeep.textContent='Toggle Deep Field'; btnDeep.style.marginRight='6px';
const btnBelt = document.createElement('button'); btnBelt.textContent='Toggle Asteroid Belt'; btnBelt.style.marginRight='6px';
const btnScat = document.createElement('button'); btnScat.textContent='Toggle Scattered Asteroids';
const realtimeBtn = document.createElement('button'); realtimeBtn.textContent = 'Enable Real-Time (server)'; realtimeBtn.style.marginLeft='8px';
ui.appendChild(btnGalaxies); ui.appendChild(btnSatellites); ui.appendChild(btnDeep); ui.appendChild(document.createElement('br')); ui.appendChild(document.createElement('br'));
ui.appendChild(btnBelt); ui.appendChild(btnScat); ui.appendChild(document.createElement('br')); ui.appendChild(document.createElement('br')); ui.appendChild(realtimeBtn);

let galaxiesVisible = true, satellitesVisible = true, deepVisible = true, beltVisible = true, scatVisible = true;
btnGalaxies.addEventListener('click', ()=>{
  galaxiesVisible = !galaxiesVisible;
  galaxyGroup.visible = galaxiesVisible;
  galaxyLabelContainer.forEach(lc => lc.label.style.display = galaxiesVisible ? 'block' : 'none');
});
btnSatellites.addEventListener('click', ()=>{
  satellitesVisible = !satellitesVisible;
  if (satelliteInstanced) satelliteInstanced.visible = satellitesVisible;
  moons.forEach(m=> m.mesh.visible = satellitesVisible);
});
btnDeep.addEventListener('click', ()=>{ deepVisible = !deepVisible; deepField.visible = deepVisible; starField.visible = deepVisible; });
btnBelt.addEventListener('click', ()=>{ beltVisible = !beltVisible; asteroidBelt.visible = beltVisible; });
btnScat.addEventListener('click', ()=>{ scatVisible = !scatVisible; scatteredAsteroids.visible = scatVisible; });

// ---------- Raycaster & Info Panel ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let selected = null;
const infoPanel = document.createElement('div');
infoPanel.id = 'infoPanel';
infoPanel.style.position = 'absolute';
infoPanel.style.right = '12px';
infoPanel.style.top = '12px';
infoPanel.style.background = 'rgba(0,0,0,0.75)';
infoPanel.style.color = '#fff';
infoPanel.style.padding = '12px';
infoPanel.style.borderRadius = '8px';
infoPanel.style.maxWidth = '320px';
infoPanel.style.zIndex = '40';
infoPanel.style.display = 'none';
document.body.appendChild(infoPanel);
const infoTitle = document.createElement('div'); infoTitle.style.fontSize='18px'; infoTitle.style.fontWeight='700';
const infoBody = document.createElement('div'); infoBody.style.marginTop='8px';
const followBtn = document.createElement('button'); followBtn.textContent = 'Follow'; followBtn.style.marginTop='8px';
const closeBtn = document.createElement('button'); closeBtn.textContent = 'Close'; closeBtn.style.marginLeft='8px';
infoPanel.appendChild(infoTitle); infoPanel.appendChild(infoBody); infoPanel.appendChild(followBtn); infoPanel.appendChild(closeBtn);

closeBtn.addEventListener('click', ()=>{ infoPanel.style.display='none'; followTarget=null; });

function onPointerDown(e){
  pointer.x = ( e.clientX / window.innerWidth ) * 2 - 1;
  pointer.y = - ( e.clientY / window.innerHeight ) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const intersects = raycaster.intersectObjects(planetMeshes, true);
  if (intersects.length>0){
    const obj = intersects[0].object;
    selected = obj;
    showInfo(obj);
  }
}
window.addEventListener('pointerdown', onPointerDown);

function showInfo(obj){
  const d = obj.userData;
  infoTitle.textContent = d.name || 'Object';
  infoBody.innerHTML = `<div>Orbit radius: ${Math.round(d.orbitR || d.orbitR)} units</div>
                        <div>Size: ${d.size || 'N/A'}</div>`;
  infoPanel.style.display = 'block';
}
let followTarget = null;
followBtn.addEventListener('click', ()=>{ if(selected) followTarget = selected; });

// ---------- Animation ----------
const clock = new THREE.Clock();

function updateSatelliteInstanced(inst){
  if(!inst) return;
  const sats = inst.userData.sats;
  const tempM = new THREE.Matrix4();
  const tempV = new THREE.Vector3();
  const parentPos = new THREE.Vector3();
  satParent.getWorldPosition(parentPos);
  for(let i=0;i<sats.length;i++){
    const s = sats[i];
    s.ang = (s.ang || Math.random()*Math.PI*2) + s.speed * 0.6;
    const x = Math.cos(s.ang) * s.sma;
    const z = Math.sin(s.ang) * s.sma;
    const y = Math.sin(s.ang*2) * s.sma * Math.sin(s.inc);
    tempV.set(x, y, z).add(parentPos);
    tempM.makeTranslation(tempV.x, tempV.y, tempV.z);
    inst.setMatrixAt(i, tempM);
  }
  inst.instanceMatrix.needsUpdate = true;
}

// ---------- REAL-TIME INTEGRATION (client) ----------

// Map scene planet names to API query names (Horizons acceptable names)
const realTimeNames = {
  Mercury: 'Mercury',
  Venus: 'Venus',
  Earth: 'Earth',
  Mars: 'Mars',
  Jupiter: 'Jupiter',
  Saturn: 'Saturn',
  Uranus: 'Uranus',
  Neptune: 'Neptune'
};

// How many scene units equal 1 AU (tweak as needed)
const SCENE_UNITS_PER_AU = 16;

// storage for targets
const realtimeTargets = {}; // name -> THREE.Vector3

let realtimeEnabled = false;
let realtimeIntervalId = null;

// fetch ephemeris from proxy server
async function fetchEphemeris(name) {
  try {
    const url = `/api/ephemeris?name=${encodeURIComponent(name)}`;
    const r = await fetch(url, {cache: 'no-store'});
    if (!r.ok) throw new Error('ephemeris fetch failed');
    const j = await r.json();
    return j; // expected {x,y,z,units}
  } catch (err) {
    // server isn't available or error — return null
    // console.warn('Ephemeris fetch error for', name, err.message);
    return null;
  }
}

// batch update
async function updateAllRealTime() {
  const promises = Object.entries(realTimeNames).map(async ([sceneName, apiName]) => {
    const ep = await fetchEphemeris(apiName);
    if (!ep) return null;
    // expected units in ep.units (AU or KM); try to be flexible
    let x = ep.x, y = ep.y, z = ep.z;
    const units = (ep.units || 'AU').toString().toUpperCase();
    if (units.includes('KM')) {
      // convert km -> AU
      const KM_PER_AU = 149597870.7;
      x /= KM_PER_AU; y /= KM_PER_AU; z /= KM_PER_AU;
    }
    // convert AU -> scene units
    const sx = x * SCENE_UNITS_PER_AU;
    const sy = y * SCENE_UNITS_PER_AU;
    const sz = z * SCENE_UNITS_PER_AU;
    realtimeTargets[sceneName] = new THREE.Vector3(sx, sy, sz);
    return true;
  });

  await Promise.all(promises);
}

// Apply realtime targets (smooth)
function applyRealtimeTargets(dt) {
  // For each planet, instead of rotating the orbit group we lerp group.position to target and set mesh at origin
  for (let i = 0; i < planetGroups.length; i++) {
    const group = planetGroups[i];
    const mesh = planetMeshes[i];
    const name = mesh.userData.name;
    const target = realtimeTargets[name];
    if (!target) continue;
    // group currently at (0,0,0) with mesh at x=orbitR for simulated mode.
    // For RT mode we will move the group to target, and set mesh position to zero.
    // Do smooth lerp for group.position:
    group.position.lerp(target, Math.min(1, 0.12 * dt * 60));
    // ensure the planet mesh is at group origin (planet visual)
    mesh.position.lerp(new THREE.Vector3(0,0,0), 0.5);
  }
}

// toggle realtime
realtimeBtn.addEventListener('click', async () => {
  realtimeEnabled = !realtimeEnabled;
  realtimeBtn.textContent = realtimeEnabled ? 'Real-Time: ON (server)' : 'Enable Real-Time (server)';
  if (realtimeEnabled) {
    // try one immediate update; if fails, notify and disable
    const ok = await updateAllRealTime();
    // start interval
    realtimeIntervalId = setInterval(updateAllRealTime, 10_000); // update every 10s
  } else {
    if (realtimeIntervalId) clearInterval(realtimeIntervalId);
    // reset groups back to origin so simulated rotations behave predictably
    planetGroups.forEach((g,i)=>{
      // gently reset group.position to 0
      g.position.lerp(new THREE.Vector3(0,0,0), 0.3);
      // restore planet mesh position to its simulated orbit radius:
      const p = planets[i];
      const mesh = planetMeshes[i];
      mesh.position.lerp(new THREE.Vector3(p[1],0,0), 0.3);
    });
  }
});

// ---------- Animation loop ----------
function animate(){
  const dt = clock.getDelta();

  sun.rotation.y += 0.12 * dt;

  if (!realtimeEnabled) {
    // Simulated orbital motion (original behavior)
    planetGroups.forEach((g,i)=>{
      const p = planets[i];
      const orbitalSpeed = p[4];
      g.rotation.y += orbitalSpeed * 1.0;
      if (g.children[0]) g.children[0].rotation.y += (p[3] || 0.01);
    });
  } else {
    // Real-time: move groups toward fetched ephemeris targets and keep planets upright & rotating about own axis
    applyRealtimeTargets(dt);
    planetMeshes.forEach((m,i)=>{
      // axial spin remains
      m.rotation.y += (planets[i][3] || 0.01);
    });
  }

  moons.forEach(m=>{
    m.angle += m.speed * 0.8;
    const wp = new THREE.Vector3();
    m.parent.getWorldPosition(wp);
    const x = wp.x + Math.cos(m.angle) * m.radial;
    const z = wp.z + Math.sin(m.angle) * m.radial;
    const y = wp.y + Math.sin(m.angle*1.5) * 0.06;
    m.mesh.position.set(x,y,z);
  });

  if (satelliteInstanced) updateSatelliteInstanced(satelliteInstanced);

  if (asteroidBelt && asteroidBelt.userData) asteroidBelt.rotation.y += asteroidBelt.userData.rotationSpeed;
  if (scatteredAsteroids) scatteredAsteroids.rotation.y += 0.00025;

  galaxyGroup.rotation.y += 0.0002;
  deepField.rotation.y += 0.00005;
  starField.rotation.y += 0.00008;

  // update galaxy labels position on screen
  galaxyLabelContainer.forEach(entry => {
    const pos = entry.pos.clone();
    const projected = pos.project(camera);
    const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const y = ( -projected.y * 0.5 + 0.5) * window.innerHeight;
    entry.label.style.left = `${x}px`;
    entry.label.style.top = `${y}px`;
  });

  if (followTarget){
    const tp = new THREE.Vector3();
    followTarget.getWorldPosition(tp);
    const desired = new THREE.Vector3(tp.x + 8, tp.y + 4, tp.z + 16);
    camera.position.lerp(desired, 0.04);
    controls.target.lerp(tp, 0.06);
    controls.update();
  }

  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

animate();
onWindowResize();

console.log('Upgraded: textured asteroids (using textures/aestroid.jpg) enabled.');
console.log('Real-Time feature: toggle with the "Enable Real-Time (server)" button. Requires /api/ephemeris proxy server.');

/* PERFORMANCE NOTES
- If the asteroid texture has an alpha channel, it will show nicely with alphaTest/transparent.
- If performance is slow, reduce counts: asteroidBelt (5000), starField (3000), deepField (2000), SAT_COUNT (650).
- For higher-fidelity asteroids you can switch to InstancedMesh of small planes or low-poly rocks, but that is heavier. 
- Real-Time operations require the proxy server described in documentation. Without it, the toggle will still flip but won't update positions.
*/

// ---------- MOCK REAL-TIME DATA HELPER (integrated) ----------
// Inline mock enables testing Real-Time without a server.
// Change USE_MOCK_REALTIME = false to use the real /api/ephemeris endpoint.

const USE_MOCK_REALTIME = true;

// Sample ephemeris (AU) — demo-only synthetic data.
const sample_ephemeris = {
  "Mercury": { "x": 0.3075, "y": -0.1423, "z": 0.0112, "units": "AU" },
  "Venus":   { "x": -0.7184, "y": 0.6631,  "z": 0.0378, "units": "AU" },
  "Earth":   { "x": -0.1772, "y": 0.9677,  "z": 0.0001, "units": "AU" },
  "Mars":    { "x": 1.3831, "y": -0.4352,  "z": -0.0395, "units": "AU" },
  "Jupiter": { "x": -4.2213, "y": -2.8974, "z": 0.1013, "units": "AU" },
  "Saturn":  { "x": -8.9241, "y": 2.3421,  "z": 0.3032, "units": "AU" },
  "Uranus":  { "x": 18.3812, "y": 12.0491, "z": -0.1654, "units": "AU" },
  "Neptune": { "x": 29.8742, "y": -5.1234, "z": 0.0897, "units": "AU" },
  "Ceres":   { "x": 2.7651, "y": 1.0723,  "z": -0.0451, "units": "AU" }
};

// preserve original fetchEphemeris if present
const __originalFetchEphemeris = (typeof fetchEphemeris === 'function') ? fetchEphemeris : null;

// mock implementation simulates async network latency
async function mockFetchEphemeris(name) {
  await new Promise(r => setTimeout(r, 120 + Math.random()*180));
  const key = name.trim();
  if (sample_ephemeris[key]) {
    return { x: sample_ephemeris[key].x, y: sample_ephemeris[key].y, z: sample_ephemeris[key].z, units: sample_ephemeris[key].units || 'AU' };
  }
  return null;
}

function useMockRealtime(enable = true) {
  if (enable) {
    // override the in-scope fetchEphemeris by assigning the name (function declaration is mutable)
    fetchEphemeris = mockFetchEphemeris;
    console.log('Mock realtime enabled: using sample ephemeris data.');
  } else {
    if (__originalFetchEphemeris) {
      fetchEphemeris = __originalFetchEphemeris;
      console.log('Mock realtime disabled: restored real fetchEphemeris.');
    } else {
      console.log('Mock realtime disabled: no original fetchEphemeris found; fetchEphemeris will attempt server calls.');
    }
  }
}

// Auto-enable mock if user chose so
if (USE_MOCK_REALTIME) {
  useMockRealtime(true);
} else {
  useMockRealtime(false);
}
