import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const SERVER_URL = 'wss://vulkanfps-multiplayer.enzolas140.workers.dev';
const MAPS = {
  crater: { name: 'CRATERA RUBRA', subtitle: 'Anel de lava e fortalezas de basalto', color: 0x271b1b },
  foundry: { name: 'FORNALHA 09', subtitle: 'Passarelas sobre o núcleo incandescente', color: 0x24191a },
  canyon: { name: 'CÂNION OBSIDIANA', subtitle: 'Torres negras e pontes suspensas', color: 0x151a22 }
};
const SPAWNS = {
  crater: [
    {x:0,z:0},{x:0,z:16},{x:16,z:-12},{x:-15,z:-12},{x:15,z:27},
    {x:-14,z:18},{x:0,z:-38},{x:35,z:0},{x:-36,z:-20}
  ],
  foundry: [
    {x:-14,z:0},{x:14,z:0},{x:-25,z:0},{x:25,z:0},{x:-14,z:28},
    {x:14,z:-28},{x:14,z:28},{x:-14,z:-28},{x:26,z:33}
  ],
  canyon: [
    {x:0,z:0},{x:0,z:15},{x:0,z:-15},{x:36,z:15},{x:36,z:-20},
    {x:-36,z:15},{x:-36,z:-20},{x:15,z:-38},{x:35,z:35}
  ]
};
const WEAPONS = [
  { name: 'MAGMA-9', kind: 'rifle', damage: 24, cooldown: 190, range: 52, pellets: 1, spread: 0.006, ammo: 24, reserve: 144 },
  { name: 'OBSIDIAN AR', kind: 'auto', damage: 13, cooldown: 88, range: 62, pellets: 1, spread: 0.016, ammo: 36, reserve: 216 },
  { name: 'FISSURE SG', kind: 'shotgun', damage: 9, cooldown: 720, range: 22, pellets: 8, spread: 0.11, ammo: 8, reserve: 48 }
];
const $ = id => document.getElementById(id);
const state = {
  mode: 'practice', map: 'crater', room: '', playerId: '', online: false, socket: null,
  running: false, paused: false, keys: new Set(), bots: [], remote: new Map(), obstacles: [],
  effects: [], particles: [], weaponIndex: 0, ammo: [24, 36, 8], reserve: [144, 216, 48],
  hp: 100, armor: 50, kills: 0, deaths: 0, score: 0, wave: 1,
  yaw: 0, pitch: -0.15, x: 0, y: 0, z: 14, vy: 0, onGround: true,
  fireHeld: false, jumpHeld: false, reloadHeld: false, lastShot: 0, lastNet: 0,
  lastBotSpawn: 0, lastSnapshot: 0, clock: 0, duration: 300, shake: 0,
  touchMove: { x: 0, y: 0 }, touchLook: null, joystickPointer: null,
  selfName: 'VULKAN PILOT', renderer: null, scene: null, camera: null, weaponRig: null,
  raycaster: new THREE.Raycaster(), botMeshes: [], remoteMeshes: new Map(), localPlayer: null,
  mapGroup: null, basaltTexture: null, arenaRadius: 46, lavaZones: [], mouseLocked: false, snd: null, lastHud: 0, lookSensitivity: 0.85, weaponModels: []
};

const mat = (color, roughness = 0.86, metalness = 0.12, emissive = 0x000000, intensity = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity: intensity });
const materials = {
  floor: mat(0x39343b, 0.98), rock: mat(0x45404a), obsidian: mat(0x252b37, 0.52, 0.42),
  dark: mat(0x11151d, 0.55, 0.3), metal: mat(0x62666c, 0.35, 0.8),
  lava: mat(0xff4a16, 0.45, 0.08, 0xff2400, 2.7),
  lavaHot: mat(0xffb12d, 0.3, 0, 0xff3b0a, 4),
  trim: mat(0xb73a24, 0.42, 0.7, 0x8b1b10, 1.2),
  blue: mat(0x33b8ff, 0.38, 0.5, 0x0063a8, 1.4),
  red: mat(0xff583f, 0.45, 0.35, 0x8f1709, 1.3),
  white: mat(0xe8e8ed, 0.5, 0.2)
};

function setMessage(text, type = '') {
  const node = $('toast');
  node.textContent = text;
  node.className = 'toast show ' + type;
  clearTimeout(setMessage.timer);
  setMessage.timer = setTimeout(() => node.classList.remove('show'), 2600);
}
function randomName() {
  const names = ['BASALT', 'MAGMA', 'EMBER', 'OBSIDIAN', 'CINDER', 'ASH'];
  return names[Math.floor(Math.random() * names.length)] + '-' + (10 + Math.floor(Math.random() * 89));
}
function makeRenderer() {
  if (state.renderer) return;
  const canvas = $('game-canvas');
  const mobile = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
  state.renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
  state.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.45 : 1.8));
  state.renderer.setSize(window.innerWidth, window.innerHeight, false);
  state.renderer.outputColorSpace = THREE.SRGBColorSpace;
  state.renderer.toneMapping = THREE.ACESFilmicToneMapping;
  state.renderer.toneMappingExposure = 1.25;
  state.scene = new THREE.Scene();
  state.scene.background = new THREE.Color(0x83c9f3);
  state.scene.fog = new THREE.Fog(0x80bde4, 58, 138);
  state.camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.08, 200);
  state.camera.rotation.order = 'YXZ';
  state.scene.add(new THREE.HemisphereLight(0xd8f1ff, 0x574044, 1.5));
  state.scene.add(new THREE.AmbientLight(0xffffff, 0.48));
  const sun = new THREE.DirectionalLight(0xffe3c4, 2.7);
  sun.position.set(-24, 45, 28);
  state.scene.add(sun);
  const warm = new THREE.PointLight(0xff6426, 34, 76, 1.8);
  warm.position.set(-18, 5, -8);
  state.scene.add(warm);
  const cool = new THREE.PointLight(0x7ecbff, 13, 70, 2);
  cool.position.set(24, 14, 20);
  state.scene.add(cool);
  buildWeapon();
  window.addEventListener('resize', resize);
}
function resize() {
  if (!state.renderer || !state.camera) return;
  state.camera.aspect = window.innerWidth / window.innerHeight;
  state.camera.updateProjectionMatrix();
  state.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  state.renderer.setSize(window.innerWidth, window.innerHeight, false);
}
function box(group, x, y, z, w, h, d, material, collider = true, rotation = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y + h / 2, z);
  mesh.rotation.y = rotation;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  if (collider) state.obstacles.push({ x, z, w, d, h });
  return mesh;
}
function cone(group, x, y, z, radius, height, material, sides = 8) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, sides), material);
  mesh.position.set(x, y + height / 2, z);
  group.add(mesh);
  return mesh;
}
function createBasaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#363541';
  ctx.fillRect(0, 0, 1024, 1024);
  const palette = ['#47434d','#56505b','#363b48','#65545a','#48515b','#3e3a47'];
  const size = 76;
  for (let row = -1; row < 15; row++) {
    for (let col = -1; col < 15; col++) {
      const cx = col * size + (row % 2) * size * 0.5;
      const cy = row * size * 0.82;
      const points = [];
      for (let k = 0; k < 7; k++) {
        const a = k / 7 * Math.PI * 2;
        const r = size * (0.37 + Math.random() * 0.12);
        points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let k = 1; k < points.length; k++) ctx.lineTo(points[k][0], points[k][1]);
      ctx.closePath();
      ctx.fillStyle = palette[Math.floor(Math.random() * palette.length)];
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#171923';
      ctx.stroke();
      if (Math.random() < 0.37) {
        const a = points[Math.floor(Math.random() * points.length)];
        const b = points[(Math.floor(Math.random() * points.length) + 2) % points.length];
        const mx = (a[0] + b[0]) * 0.5 + (Math.random() - 0.5) * 24;
        const my = (a[1] + b[1]) * 0.5 + (Math.random() - 0.5) * 24;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(mx, my); ctx.lineTo(b[0], b[1]);
        ctx.strokeStyle = '#ec4b25'; ctx.lineWidth = 2.8; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(mx, my); ctx.lineTo(b[0], b[1]);
        ctx.strokeStyle = '#ff9b35'; ctx.lineWidth = 0.8; ctx.stroke();
      }
    }
  }
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 1024, y = Math.random() * 1024;
    ctx.fillStyle = Math.random() > 0.5 ? '#ffffff10' : '#00000018';
    ctx.fillRect(x, y, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.7, 1.7);
  texture.anisotropy = Math.min(8, state.renderer.capabilities.getMaxAnisotropy());
  return texture;
}
function addCrack(group, points, width = 0.055, color = 0xff5424) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], 0.19, p[1])));
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, Math.max(8, points.length * 5), width, 5, false),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.94 })
  );
  group.add(mesh);
  return mesh;
}
function addLavaRiver(group, points, width = 1.25) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], 0.1, p[1])));
  const outer = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 90, width, 9, false),
    new THREE.MeshStandardMaterial({ color: 0xff4d16, emissive: 0xff3907, emissiveIntensity: 2.1, roughness: 0.5, flatShading: true })
  );
  outer.scale.y = 0.14;
  outer.position.y = 0.05;
  group.add(outer);
  const inner = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 90, width * 0.38, 7, false),
    new THREE.MeshBasicMaterial({ color: 0xffc34e })
  );
  inner.scale.y = 0.14;
  inner.position.y = 0.075;
  group.add(inner);
  const minX = Math.min(...points.map(p => p[0])) - width;
  const maxX = Math.max(...points.map(p => p[0])) + width;
  const minZ = Math.min(...points.map(p => p[1])) - width;
  const maxZ = Math.max(...points.map(p => p[1])) + width;
  state.lavaZones.push({ x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, w: maxX - minX, d: maxZ - minZ });
  const glow = new THREE.PointLight(0xff5b22, 12, 23, 2);
  const mid = curve.getPoint(0.5);
  glow.position.set(mid.x, 1.0, mid.z);
  group.add(glow);
}
function addLavaPool(group, x, z, radius) {
  state.lavaZones.push({ x, z, w: radius * 2, d: radius * 2 });
  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 12),
    new THREE.MeshStandardMaterial({ color: 0xff5b19, emissive: 0xff3c08, emissiveIntensity: 2.8, roughness: 0.5, flatShading: true })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(x, 0.04, z);
  group.add(pool);
  const inner = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.58, 12), new THREE.MeshBasicMaterial({ color: 0xffc54e }));
  inner.rotation.x = -Math.PI / 2;
  inner.position.set(x + 0.2, 0.052, z - 0.2);
  group.add(inner);
}
function rockMaterial(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.97, metalness: 0.03, flatShading: true });
}
function rockChunk(group, x, y, z, sx, sy, sz, material, detail = 1) {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, detail), material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.set((Math.random() - 0.5) * 0.35, Math.random() * Math.PI, (Math.random() - 0.5) * 0.35);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
function cylinderBetween(group, a, b, r1, r2, material, segments = 6) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const direction = new THREE.Vector3().subVectors(end, start);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, direction.length(), segments, 1), material);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  group.add(mesh);
  return mesh;
}
function addRockPillar(group, x, z, height = 10, scale = 1) {
  const dark = rockMaterial(0x292b35), mid = rockMaterial(0x45404b), edge = rockMaterial(0x55505b);
  const base = 2.4 * scale;
  let y = 0;
  const layers = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < layers; i++) {
    const h = height / layers * (0.75 + Math.random() * 0.45);
    const radius = base * (1.2 - i * 0.12) * (0.78 + Math.random() * 0.4);
    rockChunk(group, x + (Math.random() - 0.5) * 0.7, y + h * 0.48, z + (Math.random() - 0.5) * 0.7,
      radius, h * 0.58, radius * (0.8 + Math.random() * 0.35), i % 2 ? mid : dark, 1);
    y += h * 0.78;
  }
  const crackCount = 2 + Math.floor(Math.random() * 2);
  for (let c = 0; c < crackCount; c++) {
    const side = (c / crackCount) * Math.PI * 2 + Math.random() * 0.4;
    const r = base * 0.95;
    const pts = [
      [x + Math.cos(side) * r, z + Math.sin(side) * r],
      [x + Math.cos(side + 0.08) * r * 0.8, z + Math.sin(side + 0.08) * r * 0.8 - 0.25],
      [x + Math.cos(side - 0.05) * r * 0.62, z + Math.sin(side - 0.05) * r * 0.62 - 0.48]
    ];
    addCrack(group, pts, 0.06, 0xff5424);
  }
  // Glowing vertical fissures are embedded in the front faces of the stacked rocks.
  for(let c=0;c<3;c++){
    const cx=x+(c-1)*0.62*scale;
    const front=z+base*0.72;
    const curve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx,0.8*scale,front),
      new THREE.Vector3(cx-0.22*scale,2.0*scale,front+0.04),
      new THREE.Vector3(cx+0.14*scale,3.2*scale,front+0.08),
      new THREE.Vector3(cx-0.1*scale,4.6*scale,front+0.1)
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve,16,0.045*scale,5,false),new THREE.MeshBasicMaterial({color:0xff5424})));
  }
  state.obstacles.push({ x, z, w: base * 2.1, d: base * 2.1, h: y });
}
function addDeadTree(group, x, z, scale = 1) {
  const bark = rockMaterial(0x41323a);
  const glow = new THREE.MeshBasicMaterial({ color: 0x9f3325 });
  const rootY = 0;
  const top = [x + 0.5 * scale, 7.5 * scale, z];
  cylinderBetween(group, [x, rootY, z], top, 0.72 * scale, 0.28 * scale, bark, 5);
  const branches = [
    [[x + 0.15 * scale, 3.2 * scale, z], [x - 2.8 * scale, 5.9 * scale, z + 0.4 * scale]],
    [[x - 2.8 * scale, 5.9 * scale, z + 0.4 * scale], [x - 4.1 * scale, 7.1 * scale, z + 0.6 * scale]],
    [[x - 2.0 * scale, 5.0 * scale, z + 0.3 * scale], [x - 2.4 * scale, 7.3 * scale, z + 0.7 * scale]],
    [[x + 0.2 * scale, 4.2 * scale, z], [x + 2.3 * scale, 6.3 * scale, z - 0.2 * scale]],
    [[x + 2.3 * scale, 6.3 * scale, z - 0.2 * scale], [x + 3.6 * scale, 7.7 * scale, z - 0.5 * scale]],
    [[x + 0.2 * scale, 5.5 * scale, z], [x + 0.8 * scale, 7.7 * scale, z + 0.5 * scale]]
  ];
  for (const pair of branches) cylinderBetween(group, pair[0], pair[1], 0.23 * scale, 0.075 * scale, bark, 5);
  const scar = new THREE.Mesh(new THREE.TorusGeometry(0.14 * scale, 0.045 * scale, 4, 7), glow);
  scar.position.set(x + 0.25 * scale, 2.4 * scale, z + 0.45 * scale);
  group.add(scar);
}
function addTerrace(group, inner, outer, y, color) {
  const material = new THREE.MeshStandardMaterial({
    map: state.basaltTexture, color: 0xffffff, roughness: 0.97, metalness: 0.02, flatShading: true
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 112, 1), material);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = y;
  group.add(ring);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(outer, outer, 0.28, 112, 1, true), rockMaterial(0x34313c));
  wall.position.y = y - 0.1;
  group.add(wall);
}
function addStonePavement(group) {
  const palette = [0x343440,0x45404a,0x393844,0x292e3a,0x504650,0x3c414c,0x2e303b];
  for (let x=-45; x<=45; x+=5.7) {
    for (let z=-45; z<=45; z+=5.7) {
      const px=x+(Math.random()-0.5)*1.15, pz=z+(Math.random()-0.5)*1.15;
      if (Math.hypot(px,pz)>47) continue;
      const inLava=state.lavaZones.some(zone=>Math.abs(px-zone.x)<zone.w*0.5+1.0&&Math.abs(pz-zone.z)<zone.d*0.5+1.0);
      if(inLava) continue;
      const shape=new THREE.Shape();
      const count=5+Math.floor(Math.random()*3);
      const rx=2.15+Math.random()*0.72, rz=1.9+Math.random()*0.72;
      for(let k=0;k<count;k++){
        const a=k/count*Math.PI*2+(Math.random()-0.5)*0.18;
        const r=0.78+Math.random()*0.22;
        const vx=Math.cos(a)*rx*r, vy=Math.sin(a)*rz*r;
        if(k===0)shape.moveTo(vx,vy);else shape.lineTo(vx,vy);
      }
      shape.closePath();
      const geometry=new THREE.ExtrudeGeometry(shape,{depth:0.13+Math.random()*0.07,bevelEnabled:false,curveSegments:1});
      geometry.rotateX(-Math.PI/2);
      geometry.computeVertexNormals();
      const tile=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
        color:palette[Math.floor(Math.random()*palette.length)],roughness:0.98,metalness:0.02,flatShading:true,side:THREE.DoubleSide
      }));
      tile.position.set(px,0.015+Math.random()*0.035,pz);
      tile.rotation.y=Math.random()*Math.PI;
      group.add(tile);
    }
  }
}
function addDistantMountains(group) {
  const mountainMat = rockMaterial(0x53677c);
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * Math.PI * 2;
    const r = 65 + Math.random() * 12;
    const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
    const h = 12 + Math.random() * 22;
    const m = new THREE.Mesh(new THREE.ConeGeometry(8 + Math.random() * 9, h, 5 + (i % 3)), mountainMat);
    m.position.set(x, h * 0.5 - 2, z);
    m.rotation.y = Math.random() * Math.PI;
    group.add(m);
  }
}
function buildArena(mapId) {
  state.obstacles = [];
  state.lavaZones = [];
  state.effects = [];
  if (state.mapGroup) state.scene.remove(state.mapGroup);
  const group = new THREE.Group();
  state.mapGroup = group;
  state.scene.add(group);
  state.scene.background = new THREE.Color(0x89d4f6);
  state.scene.fog = new THREE.Fog(0x83c3ea, 64, 150);

  const texture = createBasaltTexture();
  state.basaltTexture = texture;
  const floorMat = new THREE.MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.98, metalness: 0.02, flatShading: true });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.2;
  group.add(floor);

  // Layered volcanic caldera: broad rings create the amphitheatre seen in the reference.
  addTerrace(group, 6, 10, 0.02, 0x393641);
  addTerrace(group, 13, 16, 0.09, 0x34323e);
  addTerrace(group, 19, 22, 0.16, 0x3d3844);
  addTerrace(group, 25, 28, 0.23, 0x302f3a);
  addTerrace(group, 31, 34, 0.30, 0x393641);
  addTerrace(group, 37, 40, 0.36, 0x302f3b);
  addTerrace(group, 43, 46, 0.42, 0x403b46);

  // Winding molten streams and small vents break up the dark basalt floor.
  addLavaRiver(group, [[-54,-12],[-42,-12],[-32,-14],[-22,-18],[-15,-22],[-8,-25]], 1.4);
  addLavaRiver(group, [[54,14],[43,12],[35,8],[27,3],[22,-2]], 0.9);
  addLavaPool(group, -27, 19, 3.0);
  addLavaPool(group, 29, -25, 2.3);
  addLavaPool(group, 4, -43, 2.1);
  addStonePavement(group);

  // Bright fissures spread across the arena floor like glowing seams between slabs.
  const fissures = [
    [[-38,8],[-31,4],[-28,0],[-21,-3],[-17,-8]],
    [[-34,-30],[-27,-27],[-24,-22],[-18,-21]],
    [[-8,35],[-4,29],[1,26],[3,20]],
    [[12,40],[13,32],[18,27],[19,19]],
    [[31,26],[24,23],[20,18],[15,15]],
    [[40,-5],[33,-7],[29,-12],[22,-14]],
    [[-45,30],[-39,26],[-36,20],[-30,18]],
    [[-3,-42],[1,-35],[7,-31],[11,-25]],
    [[17,-4],[11,-7],[8,-13],[2,-17]],
    [[-16,8],[-12,4],[-7,3],[-4,-2]]
  ];
  fissures.forEach((p,i) => addCrack(group, p, i % 3 === 0 ? 0.075 : 0.045, i % 2 ? 0xff632c : 0xff4a20));

  // Jagged basalt stacks, some tall and narrow like the floating rock towers in the reference.
  const pillars = [
    [-35,-25,16,1.15],[-28,-38,22,1.1],[-9,-39,18,0.9],[12,-40,23,1.05],
    [34,-32,19,1.0],[43,-8,15,0.9],[39,20,20,1.1],[20,37,17,0.95],
    [-12,40,22,1.0],[-37,30,19,1.1],[-44,0,14,0.85],[-24,3,11,0.72],
    [26,4,13,0.82],[4,-31,11,0.75]
  ];
  pillars.forEach(p => addRockPillar(group,p[0],p[1],p[2],p[3]));
  addDeadTree(group,-31,-8,1.2);
  addDeadTree(group,34,-13,0.92);
  addDeadTree(group,-39,23,0.88);

  // A broken lava ridge and low-polygons in the far distance.
  addDistantMountains(group);
  if (mapId === 'foundry') {
    addRockPillar(group,0,-23,19,1.25);
    addLavaRiver(group,[[-8,-52],[-4,-42],[0,-34],[4,-24]],1.5);
    for(let i=0;i<7;i++) rockChunk(group,-20+i*6,1.1,20,2.8,1.2,2.0,rockMaterial(0x59606b),1);
  } else if (mapId === 'canyon') {
    addRockPillar(group,0,-20,25,1.4);
    addRockPillar(group,0,27,18,1.2);
    addLavaRiver(group,[[-50,0],[-36,-5],[-22,-7],[-9,-12]],1.5);
  } else {
    addRockPillar(group,0,-28,20,1.2);
    addRockPillar(group,17,-33,14,0.85);
  }
  // Tiny embers suspended above the hot cracks.
  for (let i=0;i<38;i++) {
    const ember = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06+Math.random()*0.07,0),new THREE.MeshBasicMaterial({color:i%2?0xffa53d:0xff5425}));
    ember.position.set((Math.random()-0.5)*82,1+Math.random()*6,(Math.random()-0.5)*82);
    group.add(ember);
  }
  return group;
}
function buildWeapon() {
  state.weaponModels = [];
  const skin = new THREE.MeshStandardMaterial({ color: 0xe9ad83, roughness: 0.78, flatShading: true });
  const sleeve = rockMaterial(0xe0522d);
  const blue = new THREE.MeshStandardMaterial({ color: 0x267bd8, roughness: 0.45, metalness: 0.2, flatShading: true });
  const blueLight = new THREE.MeshStandardMaterial({ color: 0x8bd2f2, roughness: 0.38, metalness: 0.25, flatShading: true });
  const deepBlue = new THREE.MeshStandardMaterial({ color: 0x154a91, roughness: 0.55, flatShading: true });
  const orange = new THREE.MeshStandardMaterial({ color: 0xf05b28, roughness: 0.6, flatShading: true });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd29a35, metalness: 0.5, roughness: 0.38, flatShading: true });
  const charcoal = rockMaterial(0x303541);
  const makeBox = (parent, x,y,z,w,h,d,material,rotation=0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z); mesh.rotation.y=rotation; parent.add(mesh); return mesh;
  };
  const arm = new THREE.Group();
  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.15,0.62,4,6),skin);
  forearm.rotation.x = -0.88; forearm.rotation.z = -0.26; forearm.position.set(-0.01,-0.12,0.15); forearm.scale.set(1.05,1.1,0.9);
  arm.add(forearm);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.19,0.22,7),sleeve);
  cuff.rotation.x=-0.88; cuff.rotation.z=-0.26; cuff.position.set(0.01,-0.33,0.25); arm.add(cuff);
  arm.position.set(0.27,-0.50,-0.52); arm.scale.setScalar(0.76);
  state.camera.add(arm);

  for (let i=0;i<3;i++) {
    const rig = new THREE.Group();
    // Orange stock and a chunky blue receiver.
    makeBox(rig,0,0,0.12,0.34,0.24,0.67,blue);
    makeBox(rig,0,-0.01,0.42,0.39,0.2,0.33,orange);
    makeBox(rig,0,0.105,-0.03,0.21,0.045,0.56,deepBlue);
    // Long pale-blue barrel, dark muzzle, and a faceted front sight.
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.095,0.8,7),blueLight);
    barrel.rotation.x=Math.PI/2; barrel.position.set(0,0.035,-0.6); rig.add(barrel);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.105,0.09,8),charcoal);
    muzzle.rotation.x=Math.PI/2; muzzle.position.set(0,0.035,-1.0); rig.add(muzzle);
    const bore = new THREE.Mesh(new THREE.CircleGeometry(0.062,8),rockMaterial(0x080f1b));
    bore.position.set(0,0.035,-1.048); rig.add(bore);
    // Pump grip, magazine, trigger guard, sights, and brass fasteners.
    makeBox(rig,0,-0.16,-0.49,0.25,0.13,0.29,blue);
    makeBox(rig,0,-0.24,0.18,0.18,0.3,0.22,deepBlue,-0.1);
    makeBox(rig,0,0.18,-0.03,0.12,0.12,0.22,charcoal);
    makeBox(rig,0,0.24,-0.02,0.19,0.055,0.28,orange);
    makeBox(rig,0.18,0.015,0.18,0.035,0.14,0.19,gold);
    for (const x of [-0.13,0.13]) {
      const bolt=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,0.018,7),gold);
      bolt.rotation.z=Math.PI/2; bolt.position.set(x,0.015,0.1); rig.add(bolt);
    }
    // Different receiver silhouette for each weapon slot.
    if (i===1) {
      makeBox(rig,0,-0.06,0.02,0.4,0.29,0.72,orange);
      makeBox(rig,0,0.0,-0.12,0.26,0.18,0.85,blue);
      const drum=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.16,8),gold);
      drum.rotation.x=Math.PI/2; drum.position.set(0,-0.2,0.14); rig.add(drum);
    } else if (i===2) {
      makeBox(rig,0,-0.03,0.25,0.44,0.3,0.48,orange);
      makeBox(rig,0,-0.1,-0.5,0.34,0.17,0.3,blueLight);
      const pump=new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.13,0.42,7),orange);
      pump.rotation.x=Math.PI/2; pump.position.set(0,-0.02,-0.68); rig.add(pump);
    }
    rig.position.set(0.52,-0.45,-0.92);
    rig.rotation.set(-0.04,0.02,-0.025);
    rig.scale.setScalar((i===2?0.93:1)*0.62);
    rig.visible=i===0;
    state.camera.add(rig);
    state.weaponModels.push(rig);
  }
  state.weaponRig=state.weaponModels[0];
  state.scene.add(state.camera);
}
function spawnPoint(n = 0) {
  const candidates = SPAWNS[state.map] || SPAWNS.crater;
  for (let offset = 0; offset < candidates.length; offset++) {
    const point = candidates[(n + offset) % candidates.length];
    const inLava = state.lavaZones.some(zone =>
      Math.abs(point.x - zone.x) < zone.w / 2 + 1.3 &&
      Math.abs(point.z - zone.z) < zone.d / 2 + 1.3
    );
    if (!inLava && !collisionAt(point.x, point.z, 0.8)) return { x: point.x, z: point.z };
  }
  return { x: 0, z: 0 };
}
function createCharacter(color, online = false) {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: online ? 0x398bdc : color, roughness: 0.62, metalness: 0.1, flatShading: true });
  const armorMat = rockMaterial(online ? 0x1e4f86 : 0x833a2d);
  const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.66,1),bodyMat);
  torso.scale.set(0.85,1.2,0.65); torso.position.y=1.0; root.add(torso);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.33,1),bodyMat);
  head.scale.set(0.95,0.9,0.8); head.position.set(0,1.85,-0.18); root.add(head);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.43,0.09,0.12),new THREE.MeshBasicMaterial({color:online?0x80dfff:0xff8a45}));
  visor.position.set(0,1.9,-0.48); root.add(visor);
  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(1.0,0.22,0.38),armorMat);
  shoulder.position.y=1.35; root.add(shoulder);
  return root;
}
function createMonster() {
  const root = new THREE.Group();
  const hide = new THREE.MeshStandardMaterial({ color:0xc65b36, roughness:0.94, flatShading:true });
  const dark = rockMaterial(0x4b3438);
  const plates = [rockMaterial(0xe1844e),rockMaterial(0x9d4536),rockMaterial(0xd36a40)];
  const ivory = new THREE.MeshStandardMaterial({ color:0xffe5bd, roughness:0.8, flatShading:true });
  const black = new THREE.MeshBasicMaterial({ color:0x17141b });
  const eyeGlow = new THREE.MeshBasicMaterial({ color:0xff7b3c });
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9,1),hide);
  body.scale.set(1.42,0.88,1.03); body.position.set(0,0.91,0.12); root.add(body);
  // Two broad snapping heads create a silhouette closer to the reference creature.
  for (const side of [-1,1]) {
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55,1),hide);
    head.scale.set(1.03,0.86,1.12); head.position.set(side*0.5,1.38,-1.08); root.add(head);
    const jaw = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36,0),dark);
    jaw.scale.set(0.98,0.34,0.96); jaw.position.set(side*0.5,1.08,-1.43); root.add(jaw);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09,7,5),eyeGlow);
    eye.position.set(side*0.5+side*0.22,1.55,-1.43); root.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045,6,4),black);
    pupil.position.set(side*0.5+side*0.24,1.55,-1.49); root.add(pupil);
    for (let t=0;t<3;t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.075,0.21,4),ivory);
      tooth.position.set(side*0.5+(t-1)*0.19,1.0,-1.59); tooth.rotation.x=Math.PI; root.add(tooth);
    }
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.15,0.64,5),dark);
    horn.position.set(side*0.76,1.83,-0.77); horn.rotation.z=side*0.48; horn.rotation.x=-0.24; root.add(horn);
  }
  // Four short legs with angular joints.
  for (const x of [-0.85,0.85]) for (const z of [-0.42,0.58]) {
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.22,0.38,3,5),hide);
    upper.position.set(x*0.78,0.44,z); upper.rotation.z=x*0.28; root.add(upper);
    const foot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.23,0),dark);
    foot.scale.set(1.25,0.55,1.4); foot.position.set(x*0.83,0.16,z-0.06); root.add(foot);
  }
  // Jagged dorsal plates and glowing cracks along the spine.
  for (let i=0;i<7;i++) {
    const x=(i-3)*0.32;
    const plate=new THREE.Mesh(new THREE.IcosahedronGeometry(0.27,0),plates[i%plates.length]);
    plate.scale.set(0.9,1.4,0.62); plate.position.set(x,1.5,0.18+(i%2)*0.18); root.add(plate);
  }
  for (let i=0;i<4;i++) {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.035,0.34,0.035),new THREE.MeshBasicMaterial({color:0xff642b}));
    crack.position.set((i-1.5)*0.43,1.04,0.92); crack.rotation.z=(i%2?0.35:-0.25); root.add(crack);
  }
  return root;
}
function addBot(index) {
  const closeSpawns = [
    {x:0,z:-12},{x:10,z:-18},{x:-10,z:-20},{x:-10,z:6},{x:28,z:-6},{x:-28,z:8}
  ];
  const p = closeSpawns[index % closeSpawns.length] || spawnPoint(index + 3);
  const mesh = createMonster();
  mesh.scale.setScalar(1.72);
  mesh.position.set(p.x, 0, p.z);
  state.scene.add(mesh);
  const bot = { mesh, x: p.x, z: p.z, hp: 100, alive: true, targetAt: 0, fireAt: performance.now() + 1300 + Math.random() * 1200, name: 'LAVA BEAST-' + (index + 1), phase: Math.random() * 5 };
  state.bots.push(bot);
  state.botMeshes.push(mesh.children[0]);
}
function removeBots() {
  for (const bot of state.bots) state.scene.remove(bot.mesh);
  state.bots = [];
  state.botMeshes = [];
}
function spawnAllBots(count = 5) { removeBots(); for (let i = 0; i < count; i++) addBot(i); }

function collisionAt(x, z, radius = 0.48) {
  if (Math.abs(x) > 47 || Math.abs(z) > 47) return true;
  for (const o of state.obstacles) {
    if (o.w < 0.1 || o.d < 0.1) continue;
    if (x > o.x - o.w / 2 - radius && x < o.x + o.w / 2 + radius &&
        z > o.z - o.d / 2 - radius && z < o.z + o.d / 2 + radius) return true;
  }
  return false;
}
function respawnLocal() {
  const p = { x: 0, z: 0 };
  state.x = p.x; state.z = p.z; state.y = 0; state.vy = 0; state.hp = 100; state.armor = 50;
  $('damage-overlay').classList.remove('active');
}
function createAudio() {
  try { state.snd = new (window.AudioContext || window.webkitAudioContext)(); } catch { state.snd = null; }
}
function sound(freq = 125, duration = 0.055, type = 'sawtooth', gain = 0.035) {
  if (!state.snd) return;
  if (state.snd.state === 'suspended') state.snd.resume().catch(() => {});
  const osc = state.snd.createOscillator(), amp = state.snd.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, state.snd.currentTime);
  amp.gain.setValueAtTime(gain, state.snd.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, state.snd.currentTime + duration);
  osc.connect(amp); amp.connect(state.snd.destination); osc.start(); osc.stop(state.snd.currentTime + duration);
}
function showGame() {
  $('menu').classList.add('hidden');
  $('game-ui').classList.remove('hidden');
  $('game-view').classList.add('active');
  state.running = true;
  document.body.classList.add('playing');
  if (matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0) $('mobile-controls').classList.add('visible');
  makeRenderer();
  buildArena(state.map);
  respawnLocal();
  state.camera.position.set(state.x, 1.65, state.z);
  state.camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
  state.clock = performance.now();
  $('map-label').textContent = MAPS[state.map].name;
  $('mode-label').textContent = state.mode === 'practice' ? 'TREINO · BOTS' : 'ONLINE · SALA ' + state.room;
  $('player-name-label').textContent = state.selfName;
  $('weapon-label').textContent = WEAPONS[state.weaponIndex].name;
  $('crosshair').classList.add('active');
  updateHud(true);
  requestAnimationFrame(frame);
  if (!matchMedia('(pointer:coarse)').matches && navigator.maxTouchPoints === 0) {
    $('lock-hint').classList.remove('hidden');
  }
}
function leaveGame() {
  state.running = false;
  if (state.socket) { try { state.socket.close(1000, 'left match'); } catch {} state.socket = null; }
  state.online = false;
  state.remote.clear();
  for (const entry of state.remoteMeshes.values()) state.scene?.remove(entry.mesh);
  state.remoteMeshes.clear();
  document.exitPointerLock?.();
  $('game-view').classList.remove('active');
  $('game-ui').classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('crosshair').classList.remove('active');
  document.body.classList.remove('playing');
}
function selectMap(map) {
  if (!MAPS[map]) return;
  state.map = map;
  document.querySelectorAll('[data-map]').forEach(el => el.classList.toggle('selected', el.dataset.map === map));
}
function startPractice() {
  state.mode = 'practice';
  state.room = '';
  state.selfName = ($('player-name').value.trim() || randomName()).slice(0, 16);
  state.kills = 0; state.deaths = 0; state.score = 0; state.hp = 100; state.ammo = [24,36,8];
  state.weaponIndex = 0;
  createAudio();
  showGame();
  spawnAllBots(6);
  setMessage('TREINO INICIADO · ELIMINE OS DRONES', 'success');
}
function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}
function startOnline(create) {
  const code = create ? makeRoomCode() : $('room-code').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(code)) { setMessage('CÓDIGO DE SALA INVÁLIDO'); return; }
  state.mode = 'online'; state.room = code;
  state.selfName = ($('player-name').value.trim() || randomName()).slice(0, 16);
  state.kills = 0; state.deaths = 0; state.score = 0; state.hp = 100; state.ammo = [24,36,8];
  state.weaponIndex = 0;
  createAudio();
  showGame();
  $('connection-label').textContent = 'CONECTANDO...';
  const socket = new WebSocket(SERVER_URL + '/room/' + encodeURIComponent(code) + '?name=' + encodeURIComponent(state.selfName));
  state.socket = socket;
  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({ type: 'join', name: state.selfName, map: state.map }));
  });
  socket.addEventListener('message', event => {
    let msg; try { msg = JSON.parse(event.data); } catch { return; }
    if (msg.type === 'welcome') {
      state.playerId = msg.self;
      state.online = true;
      $('connection-label').textContent = 'ONLINE · ' + code;
      setMessage('SALA ' + code + ' · ' + msg.players.length + ' PILOTO(S)', 'success');
      syncRemote(msg.players);
    } else if (msg.type === 'snapshot') {
      syncRemote(msg.players || []);
    } else if (msg.type === 'kill') {
      if (msg.killer === state.playerId) {
        state.kills++; state.score += 100;
        setMessage('ELIMINAÇÃO +100', 'success');
        sound(820, 0.12, 'sine', 0.05);
      } else if (msg.victim === state.playerId) {
        state.deaths++; state.hp = 0;
        $('damage-overlay').classList.add('active');
        setMessage('VOCÊ FOI ELIMINADO');
      }
    } else if (msg.type === 'room-full') {
      setMessage('SALA CHEIA · MÁXIMO 8 PILOTOS');
      leaveGame();
    } else if (msg.type === 'error') {
      setMessage(msg.message || 'ERRO NA SALA');
    }
  });
  socket.addEventListener('close', () => {
    if (state.running && state.mode === 'online') {
      state.online = false;
      $('connection-label').textContent = 'DESCONECTADO';
      setMessage('CONEXÃO PERDIDA · VOLTE AO MENU');
    }
  });
  socket.addEventListener('error', () => {
    $('connection-label').textContent = 'SERVIDOR INDISPONÍVEL';
    setMessage('NÃO FOI POSSÍVEL CONECTAR AO SERVIDOR');
  });
}
function syncRemote(players) {
  if (!Array.isArray(players)) return;
  const keep = new Set();
  for (const p of players) {
    if (!p || p.id === state.playerId) {
      if (p && p.id === state.playerId) {
        state.hp = p.hp;
        state.kills = Math.max(state.kills, p.kills || 0);
        state.deaths = Math.max(state.deaths, p.deaths || 0);
      }
      continue;
    }
    keep.add(p.id);
    let entry = state.remoteMeshes.get(p.id);
    if (!entry) {
      const mesh = createCharacter(p.team === 'blue' ? 0x42bfff : 0xff5a42, true);
      state.scene.add(mesh);
      entry = { mesh, target: { x: p.x, z: p.z, yaw: p.yaw || 0 }, name: p.name };
      state.remoteMeshes.set(p.id, entry);
    }
    entry.target = { x: p.x, z: p.z, yaw: p.yaw || 0 };
    entry.name = p.name;
    entry.mesh.visible = p.hp > 0;
  }
  for (const [id, entry] of state.remoteMeshes) {
    if (!keep.has(id)) { state.scene.remove(entry.mesh); state.remoteMeshes.delete(id); }
  }
  updateScoreboard(players);
}
function updateScoreboard(players = null) {
  const rows = [];
  if (state.mode === 'online') {
    const list = players || Array.from(state.remoteMeshes.entries()).map(([id,e]) => ({ id, name:e.name, kills:0, deaths:0, team:'red' }));
    list.forEach(p => rows.push({ name: p.name || 'PILOTO', kills: p.kills || 0, deaths: p.deaths || 0, team: p.team || 'red', self: p.id === state.playerId }));
  } else {
    rows.push({ name: state.selfName, kills: state.kills, deaths: state.deaths, team: 'blue', self: true });
    state.bots.forEach(b => rows.push({ name: b.name, kills: b.kills || 0, deaths: b.deaths || 0, team: 'red' }));
  }
  rows.sort((a,b) => b.kills - a.kills);
  $('score-rows').innerHTML = rows.map(p => '<div class="score-row ' + (p.self ? 'self' : '') + '"><span class="team-dot ' + p.team + '"></span><b>' + escapeHtml(p.name) + '</b><span>' + p.kills + '</span><small>' + p.deaths + '</small></div>').join('');
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
function switchWeapon(index) {
  state.weaponIndex = (index + WEAPONS.length) % WEAPONS.length;
  state.weaponModels.forEach((model,i) => { model.visible = i === state.weaponIndex; });
  state.weaponRig = state.weaponModels[state.weaponIndex] || state.weaponRig;
  $('weapon-label').textContent = WEAPONS[state.weaponIndex].name;
  const w = WEAPONS[state.weaponIndex];
  $('ammo-label').textContent = state.ammo[state.weaponIndex] + ' / ' + state.reserve[state.weaponIndex];
  state.weaponRig?.scale.setScalar(state.weaponIndex === 2 ? 0.93 : 1);
  sound(280 + index * 85, 0.04, 'square', 0.018);
}
function reloadWeapon() {
  const i = state.weaponIndex;
  if (state.ammo[i] >= WEAPONS[i].ammo || state.reserve[i] <= 0) return;
  state.reloadHeld = true;
  setMessage('RECARREGANDO...');
  setTimeout(() => {
    if (!state.running) return;
    const need = WEAPONS[i].ammo - state.ammo[i];
    const take = Math.min(need, state.reserve[i]);
    state.ammo[i] += take; state.reserve[i] -= take;
    if (state.weaponIndex === i) $('ammo-label').textContent = state.ammo[i] + ' / ' + state.reserve[i];
    state.reloadHeld = false;
    sound(420, 0.08, 'triangle', 0.025);
  }, 760);
}
function fireWeapon() {
  const now = performance.now(), i = state.weaponIndex, w = WEAPONS[i];
  if (state.reloadHeld || now - state.lastShot < w.cooldown) return;
  if (state.ammo[i] <= 0) { sound(90, 0.025, 'square', 0.02); reloadWeapon(); return; }
  state.lastShot = now;
  state.ammo[i]--;
  $('ammo-label').textContent = state.ammo[i] + ' / ' + state.reserve[i];
  state.weaponRig.position.z = -0.64 + 0.08;
  state.weaponRig.rotation.x = -0.08;
  state.shake = Math.min(state.shake + (i === 2 ? 0.025 : 0.009), 0.06);
  sound(i === 2 ? 64 : i === 1 ? 118 : 92, i === 2 ? 0.12 : 0.065, 'sawtooth', i === 2 ? 0.08 : 0.045);
  addMuzzleFlash();
  if (state.mode === 'practice') {
    const origin = state.camera.position.clone();
    const dirs = [];
    for (let p = 0; p < w.pellets; p++) {
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(state.camera.quaternion);
      dir.x += (Math.random() - 0.5) * w.spread;
      dir.y += (Math.random() - 0.5) * w.spread;
      dir.z += (Math.random() - 0.5) * w.spread;
      dir.normalize();
      dirs.push(dir);
    }
    let hitAny = false;
    for (const dir of dirs) {
      state.raycaster.set(origin, dir);
      state.raycaster.far = w.range;
      const hits = state.raycaster.intersectObjects(state.bots.filter(b => b.alive).flatMap(b => b.mesh.children), false);
      if (hits.length) {
        const bot = state.bots.find(b => b.alive && b.mesh.children.includes(hits[0].object));
        if (bot) {
          bot.hp -= w.damage;
          hitAny = true;
          createHitEffect(hits[0].point, 0xff754c);
          if (bot.hp <= 0) eliminateBot(bot);
        }
      }
    }
    $('crosshair').classList.toggle('hit', hitAny);
    if (hitAny) setTimeout(() => $('crosshair').classList.remove('hit'), 90);
  }
  if (state.mode === 'online' && state.socket && state.socket.readyState === WebSocket.OPEN) state.fireHeld = true;
}
function addMuzzleFlash() {
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 6), materials.lavaHot);
  flash.position.copy(state.camera.position).add(new THREE.Vector3(0, -0.08, -0.85).applyQuaternion(state.camera.quaternion));
  state.scene.add(flash);
  state.effects.push({ mesh: flash, life: 0.075, max: 0.075 });
}
function createHitEffect(point, color = 0xff754c) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 6), new THREE.MeshBasicMaterial({ color }));
  mesh.position.copy(point);
  state.scene.add(mesh);
  state.effects.push({ mesh, life: 0.25, max: 0.25 });
}
function eliminateBot(bot) {
  bot.alive = false;
  bot.mesh.visible = false;
  state.kills++; state.score += 100;
  setMessage('DRONE DESTRUÍDO +100', 'success');
  sound(760, 0.1, 'sine', 0.04);
  updateScoreboard();
  setTimeout(() => {
    if (!state.running || state.mode !== 'practice') return;
    const p = spawnPoint(Math.floor(Math.random() * 12));
    bot.x = p.x; bot.z = p.z; bot.hp = 100; bot.alive = true; bot.mesh.position.set(p.x, 0, p.z); bot.mesh.visible = true;
  }, 2400);
}
function damagePlayer(amount) {
  const shield = Math.min(state.armor, amount * 0.55);
  state.armor -= shield;
  state.hp -= amount - shield;
  state.hp = Math.max(0, state.hp);
  $('damage-overlay').classList.add('active');
  setTimeout(() => $('damage-overlay').classList.remove('active'), 140);
  if (state.hp <= 0) {
    state.deaths++;
    setMessage('VOCÊ CAIU · RENASCENDO');
    setTimeout(() => { if (state.running) respawnLocal(); }, 2100);
  }
}
function updateBots(dt, now) {
  if (state.mode !== 'practice') return;
  for (const bot of state.bots) {
    if (!bot.alive) continue;
    const dx = state.x - bot.x, dz = state.z - bot.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 5.8) {
      const step = Math.min(1, dt * (1.8 + (bot.phase % 1) * 0.8));
      const nx = bot.x + dx / Math.max(dist, 0.01) * step;
      const nz = bot.z + dz / Math.max(dist, 0.01) * step;
      if (!collisionAt(nx, bot.z, 0.5)) bot.x = nx;
      if (!collisionAt(bot.x, nz, 0.5)) bot.z = nz;
    }
    bot.mesh.position.set(bot.x, 0, bot.z);
    bot.mesh.rotation.y = Math.atan2(dx, -dz);
    bot.mesh.position.y = 0.04 * Math.sin(now * 0.005 + bot.phase);
    if (dist < 27 && now > bot.fireAt) {
      bot.fireAt = now + 1350 + Math.random() * 850;
      const aim = Math.abs(Math.atan2(dx, -dz) - state.yaw);
      const angle = Math.atan2(Math.sin(aim), Math.cos(aim));
      if (Math.abs(angle) < 0.55 && Math.random() < 0.68) {
        damagePlayer(5 + Math.random() * 5);
        const origin = new THREE.Vector3(bot.x, 1.3, bot.z);
        const target = state.camera.position.clone();
        createTracer(origin, target, 0xff553a);
      }
    }
  }
}
function createTracer(from, to, color) {
  const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 }));
  state.scene.add(line);
  state.effects.push({ mesh: line, life: 0.1, max: 0.1 });
}
function movePlayer(dt, now) {
  const key = state.keys;
  const fw = (key.has('KeyW') || key.has('ArrowUp') ? 1 : 0) - (key.has('KeyS') || key.has('ArrowDown') ? 1 : 0) + state.touchMove.y;
  const side = (key.has('KeyD') || key.has('ArrowRight') ? 1 : 0) - (key.has('KeyA') || key.has('ArrowLeft') ? 1 : 0) + state.touchMove.x;
  const length = Math.hypot(fw, side);
  const f = length > 1 ? fw / length : fw;
  const s = length > 1 ? side / length : side;
  const sprint = key.has('ShiftLeft') || key.has('ShiftRight');
  const speed = sprint ? 12.2 : 8.1;
  const dx = Math.sin(state.yaw) * f + Math.cos(state.yaw) * s;
  const dz = -Math.cos(state.yaw) * f + Math.sin(state.yaw) * s;
  const nx = state.x + dx * speed * dt;
  const nz = state.z + dz * speed * dt;
  if (!collisionAt(nx, state.z)) state.x = nx;
  if (!collisionAt(state.x, nz)) state.z = nz;
  if ((key.has('Space') || state.jumpHeld) && state.onGround) { state.vy = 7.2; state.onGround = false; }
  state.vy -= 19.5 * dt;
  state.y += state.vy * dt;
  if (state.y <= 0) { state.y = 0; state.vy = 0; state.onGround = true; }
  state.camera.position.set(state.x, 1.65 + state.y, state.z);
  state.camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
  if (state.shake > 0) {
    state.camera.position.y += Math.sin(now * 0.055) * state.shake;
    state.shake = Math.max(0, state.shake - dt * 0.08);
  }
  if (state.weaponRig) {
    const moving = Math.min(1, Math.abs(f) + Math.abs(s));
    state.weaponRig.position.x = 0.34 + Math.sin(now * 0.009) * moving * 0.012;
    state.weaponRig.position.y = -0.28 + Math.abs(Math.sin(now * 0.012)) * moving * 0.014;
    state.weaponRig.position.z += (-0.64 - state.weaponRig.position.z) * Math.min(1, dt * 15);
    state.weaponRig.rotation.x += (0 - state.weaponRig.rotation.x) * Math.min(1, dt * 13);
  }
}
function sendNetwork(now) {
  if (!state.socket || state.socket.readyState !== WebSocket.OPEN || now - state.lastNet < 50) return;
  state.lastNet = now;
  const key = state.keys;
  const forward = (key.has('KeyW') ? 1 : 0) - (key.has('KeyS') ? 1 : 0) + state.touchMove.y;
  const strafe = (key.has('KeyD') ? 1 : 0) - (key.has('KeyA') ? 1 : 0) + state.touchMove.x;
  state.socket.send(JSON.stringify({
    type: 'input', name: state.selfName, forward, strafe, yaw: state.yaw, pitch: state.pitch,
    jump: key.has('Space') || state.jumpHeld, fire: state.fireHeld || key.has('Mouse0'), weapon: state.weaponIndex,
    sprint: key.has('ShiftLeft') || key.has('ShiftRight'), map: state.map, x: state.x, z: state.z
  }));
  state.jumpHeld = false;
}
function updateHud(force = false) {
  const now = performance.now();
  if (!force && now - state.lastHud < 85) return;
  state.lastHud = now;
  $('hp-value').textContent = Math.ceil(state.hp);
  $('armor-value').textContent = Math.ceil(state.armor);
  $('hp-fill').style.width = state.hp + '%';
  $('armor-fill').style.width = Math.max(0, state.armor) + '%';
  $('kills-value').textContent = state.kills;
  $('deaths-value').textContent = state.deaths;
  $('score-value').textContent = state.score;
  $('ammo-label').textContent = state.ammo[state.weaponIndex] + ' / ' + state.reserve[state.weaponIndex];
}
function updateRemoteMeshes(dt) {
  for (const entry of state.remoteMeshes.values()) {
    const pos = entry.target;
    entry.mesh.position.x += (pos.x - entry.mesh.position.x) * Math.min(1, dt * 11);
    entry.mesh.position.z += (pos.z - entry.mesh.position.z) * Math.min(1, dt * 11);
    entry.mesh.rotation.y = pos.yaw;
  }
}
function frame(now) {
  if (!state.running) return;
  const dt = Math.min(0.045, Math.max(0.001, (now - state.clock) / 1000));
  state.clock = now;
  if (!state.paused) {
    movePlayer(dt, now);
    updateBots(dt, now);
    updateRemoteMeshes(dt);
    if (state.fireHeld || (state.keys.has('Mouse0'))) fireWeapon();
    sendNetwork(now);
    for (let i = state.effects.length - 1; i >= 0; i--) {
      const e = state.effects[i];
      e.life -= dt;
      const opacity = Math.max(0, e.life / e.max);
      if (e.mesh.material) {
        if (Array.isArray(e.mesh.material)) e.mesh.material.forEach(m => { if (m.transparent) m.opacity = opacity; });
        else if (e.mesh.material.transparent) e.mesh.material.opacity = opacity;
      }
      if (e.mesh.scale && e.max < 0.2) e.mesh.scale.setScalar(1 + (1 - opacity) * 1.8);
      if (e.life <= 0) { state.scene.remove(e.mesh); e.mesh.geometry?.dispose(); state.effects.splice(i, 1); }
    }
    if (now - state.lastSnapshot > 500) {
      state.lastSnapshot = now;
      updateHud();
    }
    if (state.weaponRig) state.weaponRig.visible = true;
  }
  state.renderer.render(state.scene, state.camera);
  requestAnimationFrame(frame);
}

function onPointerMove(event) {
  if (document.pointerLockElement !== $('game-canvas') || !state.running) return;
  state.yaw -= event.movementX * 0.00165 * state.lookSensitivity;
  state.pitch -= event.movementY * 0.00165 * state.lookSensitivity;
  state.pitch = Math.max(-1.42, Math.min(1.42, state.pitch));
}
function bindControls() {
  document.addEventListener('pointerlockchange', () => {
    state.mouseLocked = document.pointerLockElement === $('game-canvas');
    $('lock-hint').classList.toggle('hidden', state.mouseLocked || matchMedia('(pointer:coarse)').matches);
  });
  document.addEventListener('mousemove', onPointerMove);
  $('game-canvas').addEventListener('click', () => {
    if (state.running && !matchMedia('(pointer:coarse)').matches) $('game-canvas').requestPointerLock?.();
  });
  document.addEventListener('keydown', event => {
    if (!state.running) return;
    state.keys.add(event.code);
    if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(event.code)) event.preventDefault();
    if (event.code === 'Digit1') switchWeapon(0);
    if (event.code === 'Digit2') switchWeapon(1);
    if (event.code === 'Digit3') switchWeapon(2);
    if (event.code === 'KeyR') reloadWeapon();
    if (event.code === 'Escape') { state.paused = !state.paused; $('pause-panel').classList.toggle('visible', state.paused); }
    if (event.code === 'Tab') $('scoreboard').classList.add('visible');
  });
  document.addEventListener('keyup', event => {
    state.keys.delete(event.code);
    if (event.code === 'Tab') $('scoreboard').classList.remove('visible');
  });
  document.addEventListener('mousedown', event => { if (event.button === 0 && state.running) { state.fireHeld = true; state.keys.add('Mouse0'); } });
  document.addEventListener('mouseup', event => { if (event.button === 0) { state.fireHeld = false; state.keys.delete('Mouse0'); } });
  document.addEventListener('contextmenu', event => { if (state.running) event.preventDefault(); });
  $('score-toggle').addEventListener('click', () => $('scoreboard').classList.toggle('visible'));
  $('pause-resume').addEventListener('click', () => { state.paused = false; $('pause-panel').classList.remove('visible'); });
  $('pause-exit').addEventListener('click', leaveGame);
  $('reload-btn').addEventListener('click', reloadWeapon);
  $('weapon-btn').addEventListener('click', () => switchWeapon(state.weaponIndex + 1));
  $('fire-btn').addEventListener('pointerdown', event => { event.preventDefault(); try{$('fire-btn').setPointerCapture(event.pointerId)}catch{} state.fireHeld = true; });
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) $('fire-btn').addEventListener(ev, () => { state.fireHeld = false; });
  $('jump-btn').addEventListener('pointerdown', event => { event.preventDefault(); try{$('jump-btn').setPointerCapture(event.pointerId)}catch{} state.jumpHeld = true; });
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) $('jump-btn').addEventListener(ev, () => { state.jumpHeld = false; });
  $('reload-btn').addEventListener('pointerdown', event => event.preventDefault());
  $('weapon-btn').addEventListener('pointerdown', event => event.preventDefault());
  const joy = $('joystick');
  joy.addEventListener('pointerdown', event => {
    event.preventDefault(); state.joystickPointer = event.pointerId;
    try { joy.setPointerCapture(event.pointerId); } catch {} updateJoystick(event);
  });
  joy.addEventListener('pointermove', event => { if (state.joystickPointer === event.pointerId) updateJoystick(event); });
  const stopJoy = event => { if (state.joystickPointer === event.pointerId) { state.joystickPointer = null; state.touchMove = { x: 0, y: 0 }; $('joystick-knob').style.transform = 'translate(0,0)'; } };
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) joy.addEventListener(ev, stopJoy);
  const look = $('look-zone');
  let last = null;
  look.addEventListener('pointerdown', event => { if (!state.running) return; event.preventDefault(); last = { id: event.pointerId, x: event.clientX, y: event.clientY }; try { look.setPointerCapture(event.pointerId); } catch {} });
  look.addEventListener('pointermove', event => {
    if (!last || last.id !== event.pointerId) return;
    const dx = event.clientX - last.x, dy = event.clientY - last.y;
    last = { id: event.pointerId, x: event.clientX, y: event.clientY };
    state.yaw -= dx * 0.0034 * state.lookSensitivity;
    state.pitch = Math.max(-1.30, Math.min(1.30, state.pitch - dy * 0.0034 * state.lookSensitivity));
  });
  const stopLook = () => { last = null; };
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) look.addEventListener(ev, stopLook);
}
function updateJoystick(event) {
  const rect = $('joystick').getBoundingClientRect();
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  let dx = (event.clientX - cx) / (rect.width * 0.34), dy = (event.clientY - cy) / (rect.height * 0.34);
  const raw = Math.hypot(dx, dy);
  const deadZone = 0.12;
  if (raw < deadZone) { dx = 0; dy = 0; }
  else {
    const magnitude = Math.min(1, (raw - deadZone) / (1 - deadZone));
    dx = dx / raw * magnitude; dy = dy / raw * magnitude;
  }
  state.touchMove.x = dx; state.touchMove.y = -dy;
  $('joystick-knob').style.transform = 'translate(' + (dx * 33) + 'px,' + (dy * 33) + 'px)';
}

function initMenu() {
  state.selfName = randomName();
  $('player-name').value = state.selfName;
  document.querySelectorAll('[data-map]').forEach(el => el.addEventListener('click', () => selectMap(el.dataset.map)));
  $('practice-btn').addEventListener('click', startPractice);
  $('create-room-btn').addEventListener('click', () => startOnline(true));
  $('join-room-btn').addEventListener('click', () => startOnline(false));
  $('random-room-btn').addEventListener('click', () => { $('room-code').value = makeRoomCode(); $('room-code').focus(); });
  $('menu-help').addEventListener('click', () => $('help-panel').classList.toggle('visible'));
  const sensitivity = $('look-sensitivity');
  if (sensitivity) {
    state.lookSensitivity = Number(sensitivity.value) / 100;
    sensitivity.addEventListener('input', () => {
      state.lookSensitivity = Number(sensitivity.value) / 100;
      $('sensitivity-value').textContent = sensitivity.value + '%';
    });
  }
  selectMap('crater');
  bindControls();
}
initMenu();