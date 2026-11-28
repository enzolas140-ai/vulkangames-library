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
  yaw: 0, pitch: 0, x: 0, y: 0, z: 14, vy: 0, onGround: true,
  fireHeld: false, jumpHeld: false, reloadHeld: false, lastShot: 0, lastNet: 0,
  lastBotSpawn: 0, lastSnapshot: 0, clock: 0, duration: 300, shake: 0,
  touchMove: { x: 0, y: 0 }, touchLook: null, joystickPointer: null,
  selfName: 'VULKAN PILOT', renderer: null, scene: null, camera: null, weaponRig: null,
  raycaster: new THREE.Raycaster(), botMeshes: [], remoteMeshes: new Map(), localPlayer: null,
  mapGroup: null, arenaRadius: 46, lavaZones: [], mouseLocked: false, snd: null, lastHud: 0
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
  state.renderer = new THREE.WebGLRenderer({ canvas, antialias: !matchMedia('(pointer:coarse)').matches, powerPreference: 'high-performance' });
  state.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  state.renderer.setSize(window.innerWidth, window.innerHeight, false);
  state.renderer.outputColorSpace = THREE.SRGBColorSpace;
  state.renderer.toneMapping = THREE.ACESFilmicToneMapping;
  state.renderer.toneMappingExposure = 1.34;
  state.scene = new THREE.Scene();
  state.scene.background = new THREE.Color(0x241b22);
  state.scene.fog = new THREE.FogExp2(0x241b22, 0.009);
  state.camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.08, 180);
  state.camera.rotation.order = 'YXZ';
  state.scene.add(new THREE.HemisphereLight(0xd7d9ec, 0x55402e, 1.55));
  state.scene.add(new THREE.AmbientLight(0xffffff, 0.42));
  const sun = new THREE.DirectionalLight(0xffd1b1, 2.25);
  sun.position.set(-18, 42, 22);
  state.scene.add(sun);
  const redGlow = new THREE.PointLight(0xff3d15, 42, 82, 1.9);
  redGlow.position.set(5, 6, -14);
  state.scene.add(redGlow);
  const cyanGlow = new THREE.PointLight(0x2799ff, 12, 40, 2);
  cyanGlow.position.set(-28, 8, 20);
  state.scene.add(cyanGlow);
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
function lavaPool(group, x, z, w, d) {
  state.lavaZones.push({ x, z, w, d });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(w, d), materials.lava);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(x, 0.025, z);
  group.add(pool);
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.46, d * 0.56), materials.lavaHot);
  inner.rotation.x = -Math.PI / 2;
  inner.position.set(x + 0.6, 0.035, z - 0.4);
  group.add(inner);
  const light = new THREE.PointLight(0xff5b1b, 9, Math.max(w, d) * 2.3, 2);
  light.position.set(x, 1.4, z);
  group.add(light);
}
function buildVolcano(group, x, z, scale = 1) {
  cone(group, x, 0, z, 14 * scale, 23 * scale, materials.rock, 9);
  cone(group, x, 10 * scale, z, 7.3 * scale, 13 * scale, materials.dark, 9);
  const crater = new THREE.Mesh(new THREE.TorusGeometry(5.5 * scale, 0.65 * scale, 7, 24), materials.trim);
  crater.rotation.x = Math.PI / 2;
  crater.position.set(x, 17.2 * scale, z);
  group.add(crater);
  const lava = new THREE.Mesh(new THREE.CircleGeometry(4.6 * scale, 20), materials.lavaHot);
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(x, 17.3 * scale, z);
  group.add(lava);
}
function buildArena(mapId) {
  state.obstacles = [];
  state.lavaZones = [];
  state.effects = [];
  if (state.mapGroup) state.scene.remove(state.mapGroup);
  const group = new THREE.Group();
  state.mapGroup = group;
  state.scene.add(group);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), materials.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.12;
  group.add(floor);
  const grid = new THREE.GridHelper(100, 50, 0x524349, 0x38343a);
  grid.position.y = 0.008;
  group.add(grid);
  // Outside walls keep players inside the arena.
  box(group, 0, 0, -50, 104, 14, 2, materials.dark);
  box(group, 0, 0, 50, 104, 14, 2, materials.dark);
  box(group, -50, 0, 0, 2, 14, 100, materials.dark);
  box(group, 50, 0, 0, 2, 14, 100, materials.dark);

  if (mapId === 'crater') {
    buildVolcano(group, -28, -28, 1.05);
    lavaPool(group, -2, -20, 13, 19);
    lavaPool(group, 22, 7, 15, 12);
    lavaPool(group, -25, 23, 15, 10);
    box(group, 0, 0, -5, 11, 4.4, 3, materials.obsidian);
    box(group, -17, 0, 3, 9, 3.2, 6, materials.rock);
    box(group, 17, 0, -23, 8, 5.5, 7, materials.obsidian);
    box(group, 28, 0, 25, 9, 4.5, 8, materials.rock);
    box(group, -31, 0, -2, 8, 5, 8, materials.obsidian);
    box(group, -4, 0, 27, 13, 3, 5, materials.rock);
    box(group, 3, 0, 9, 5, 2.6, 8, materials.dark);
    box(group, -34, 0, 34, 6, 7, 6, materials.rock);
    box(group, 38, 0, -35, 6, 7, 6, materials.rock);
    for (let i = 0; i < 12; i++) cone(group, -42 + i * 7.4, 0, -47 + (i % 3) * 3, 2 + (i % 2), 5 + (i % 4), materials.rock, 6);
  } else if (mapId === 'foundry') {
    buildVolcano(group, 0, -54, 1.25);
    lavaPool(group, 0, 0, 10, 76);
    lavaPool(group, -27, 22, 20, 15);
    lavaPool(group, 27, -23, 20, 16);
    box(group, -16, 0, -15, 12, 6, 9, materials.obsidian);
    box(group, 16, 0, 15, 12, 6, 9, materials.obsidian);
    box(group, -16, 0, 15, 9, 3, 8, materials.rock);
    box(group, 16, 0, -15, 9, 3, 8, materials.rock);
    box(group, 0, 4, 0, 10, 1, 12, materials.metal, false);
    box(group, -31, 0, -2, 6, 8, 32, materials.dark);
    box(group, 31, 0, 3, 6, 8, 32, materials.dark);
    for (let i = -2; i <= 2; i++) {
      box(group, i * 7, 0, -35, 4, 2.6 + (Math.abs(i) % 2), 4, materials.rock);
      box(group, i * 7, 0, 35, 4, 2.6 + (Math.abs(i) % 2), 4, materials.rock);
    }
    for (let i = 0; i < 8; i++) cone(group, -42 + i * 12, 0, 42, 3, 5 + i % 3, materials.obsidian, 5);
  } else {
    buildVolcano(group, 34, -37, 0.82);
    lavaPool(group, -17, 0, 12, 58);
    lavaPool(group, 20, 26, 16, 10);
    box(group, -30, 0, 0, 8, 13, 19, materials.obsidian);
    box(group, 30, 0, -5, 8, 16, 21, materials.obsidian);
    box(group, 0, 0, -27, 12, 9, 6, materials.rock);
    box(group, 0, 0, 27, 12, 9, 6, materials.rock);
    box(group, 0, 5.8, 0, 18, 1.2, 8, materials.metal, false);
    box(group, -25, 0, -29, 10, 5, 7, materials.dark);
    box(group, 24, 0, 29, 10, 5, 7, materials.dark);
    for (let i = 0; i < 7; i++) {
      cone(group, -42 + i * 13, 0, -44, 4, 9 + (i % 3) * 4, materials.obsidian, 5);
      cone(group, -42 + i * 13, 0, 44, 4, 8 + (i % 2) * 4, materials.rock, 5);
    }
  }

  // Basalt pillars and glowing vents give each map a strong volcanic silhouette.
  for (let i = 0; i < 22; i++) {
    const angle = i / 22 * Math.PI * 2;
    const radius = 42 + (i % 3) * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    cone(group, x, 0, z, 2.2 + (i % 3) * 0.45, 6 + (i % 5) * 2, i % 2 ? materials.rock : materials.obsidian, 5);
  }
  // Low cover markers and molten warning strips.
  for (let i = 0; i < 8; i++) {
    const x = Math.cos(i * Math.PI / 4) * 34;
    const z = Math.sin(i * Math.PI / 4) * 34;
    box(group, x, 0, z, 5, 1.2, 1.2, materials.trim, false, i * Math.PI / 4);
  }
  return group;
}
function buildWeapon() {
  const rig = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.54), materials.dark);
  body.position.set(0, 0, 0);
  rig.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.42, 10), materials.metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.035, -0.4);
  rig.add(barrel);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.29), materials.trim);
  rail.position.set(0, 0.105, -0.07);
  rig.add(rail);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.12), materials.obsidian);
  grip.position.set(0, -0.13, 0.08);
  grip.rotation.x = -0.16;
  rig.add(grip);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.12), materials.lavaHot);
  glow.position.set(0.096, 0.03, -0.08);
  rig.add(glow);
  rig.position.set(0.34, -0.28, -0.64);
  state.camera.add(rig);
  state.weaponRig = rig;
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
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.35, emissive: color, emissiveIntensity: 0.13 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.72, 4, 8), bodyMat);
  torso.position.y = 0.98;
  root.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), materials.white);
  head.position.y = 1.69;
  root.add(head);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.14), mat(online ? 0x61d9ff : 0xff5a3d, 0.2, 0.8, online ? 0x138aff : 0xff2600, 1.8));
  visor.position.set(0, 1.72, -0.22);
  root.add(visor);
  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.38), materials.dark);
  shoulder.position.y = 1.25;
  root.add(shoulder);
  return root;
}
function addBot(index) {
  const p = spawnPoint(index + 3);
  const mesh = createCharacter(0xff553b, false);
  mesh.position.set(p.x, 0, p.z);
  state.scene.add(mesh);
  const bot = { mesh, x: p.x, z: p.z, hp: 100, alive: true, targetAt: 0, fireAt: performance.now() + 1300 + Math.random() * 1200, name: 'DRONE-' + (index + 1), phase: Math.random() * 5 };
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
  const p = spawnPoint(Math.floor(Math.random() * 9));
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
    $('game-canvas').requestPointerLock?.();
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
  $('weapon-label').textContent = WEAPONS[state.weaponIndex].name;
  const w = WEAPONS[state.weaponIndex];
  $('ammo-label').textContent = state.ammo[state.weaponIndex] + ' / ' + state.reserve[state.weaponIndex];
  state.weaponRig?.scale.set(1, 1, 1);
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
    bot.mesh.rotation.y = Math.atan2(dx, dz);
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
  state.yaw -= event.movementX * 0.0021;
  state.pitch -= event.movementY * 0.0021;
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
  $('fire-btn').addEventListener('pointerdown', event => { event.preventDefault(); state.fireHeld = true; });
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) $('fire-btn').addEventListener(ev, () => { state.fireHeld = false; });
  $('jump-btn').addEventListener('pointerdown', event => { event.preventDefault(); state.jumpHeld = true; });
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) $('jump-btn').addEventListener(ev, () => { state.jumpHeld = false; });
  $('reload-btn').addEventListener('pointerdown', event => event.preventDefault());
  $('weapon-btn').addEventListener('pointerdown', event => event.preventDefault());
  const joy = $('joystick');
  joy.addEventListener('pointerdown', event => {
    event.preventDefault(); state.joystickPointer = event.pointerId;
    joy.setPointerCapture(event.pointerId); updateJoystick(event);
  });
  joy.addEventListener('pointermove', event => { if (state.joystickPointer === event.pointerId) updateJoystick(event); });
  const stopJoy = event => { if (state.joystickPointer === event.pointerId) { state.joystickPointer = null; state.touchMove = { x: 0, y: 0 }; $('joystick-knob').style.transform = 'translate(0,0)'; } };
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) joy.addEventListener(ev, stopJoy);
  const look = $('look-zone');
  let last = null;
  look.addEventListener('pointerdown', event => { if (!state.running) return; event.preventDefault(); last = { id: event.pointerId, x: event.clientX, y: event.clientY }; look.setPointerCapture(event.pointerId); });
  look.addEventListener('pointermove', event => {
    if (!last || last.id !== event.pointerId) return;
    const dx = event.clientX - last.x, dy = event.clientY - last.y;
    last = { id: event.pointerId, x: event.clientX, y: event.clientY };
    state.yaw -= dx * 0.006;
    state.pitch = Math.max(-1.35, Math.min(1.35, state.pitch - dy * 0.006));
  });
  const stopLook = () => { last = null; };
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) look.addEventListener(ev, stopLook);
}
function updateJoystick(event) {
  const rect = $('joystick').getBoundingClientRect();
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  let dx = (event.clientX - cx) / (rect.width * 0.34), dy = (event.clientY - cy) / (rect.height * 0.34);
  const len = Math.hypot(dx, dy); if (len > 1) { dx /= len; dy /= len; }
  state.touchMove.x = dx; state.touchMove.y = -dy;
  $('joystick-knob').style.transform = 'translate(' + (dx * 30) + 'px,' + (dy * 30) + 'px)';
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
  selectMap('crater');
  bindControls();
}
initMenu();