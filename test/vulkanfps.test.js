const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const gameHtml = fs.readFileSync('vulkanfps/index.html', 'utf8');
const gameJs = fs.readFileSync('vulkanfps/game.js', 'utf8');
const worker = fs.readFileSync('vulkanfps/worker.js', 'utf8');
const catalog = JSON.parse(fs.readFileSync('catalog.json', 'utf8'));

test('VulkanFPS is listed as an original HTML game in the VulkanGames catalog', () => {
  const entry = catalog.games.find(game => game.title === 'VulkanFPS: Arena de Lava');
  assert.ok(entry);
  assert.equal(entry.system, 'html');
  assert.equal(entry.type, 'html');
  assert.equal(entry.url, './vulkanfps/index.html');
  assert.ok(fs.existsSync('vulkanfps/index.html'));
  assert.ok(fs.existsSync('vulkanfps/cover.svg'));
});

test('VulkanFPS spawns the player at the caldera center and turns training beasts toward the player', () => {
  assert.match(gameJs, /const p = \{ x: 0, z: 0 \}/);
  assert.match(gameJs, /bot\.mesh\.rotation\.y = Math\.atan2\(dx, -dz\)/);
  assert.match(gameJs, /\{x:0,z:-12\},\{x:10,z:-18\}/);
});

test('VulkanFPS overlays basalt texture onto the caldera terraces and pitches the camera toward the battlefield', () => {
  assert.match(gameJs, /state\.basaltTexture = texture/);
  assert.match(gameJs, /map: state\.basaltTexture/);
  assert.match(gameJs, /pitch: -0\.15/);
  assert.match(gameJs, /mesh\.scale\.setScalar\(1\.72\)/);
});

test('VulkanFPS has visible irregular basalt floor slabs and closer low-poly beasts', () => {
  assert.match(gameJs, /function addStonePavement/);
  assert.match(gameJs, /new THREE\.ExtrudeGeometry\(shape/);
  assert.match(gameJs, /const closeSpawns = \[/);
  assert.match(gameJs, /mesh\.scale\.setScalar\(1\.72\)/);
  assert.match(gameJs, /rig\.scale\.setScalar\(\(i===2\?0\.93:1\)\*0\.62\)/);
});

test('VulkanFPS uses the bright low-poly basalt arena and a stylized lava-beast enemy', () => {
  assert.match(gameJs, /function createBasaltTexture/);
  assert.match(gameJs, /addTerrace\(group, 43, 46/);
  assert.match(gameJs, /function addRockPillar/);
  assert.match(gameJs, /function addDeadTree/);
  assert.match(gameJs, /function createMonster/);
  assert.match(gameJs, /new THREE\.IcosahedronGeometry/);
  assert.match(gameJs, /0x89d4f6/);
});

test('VulkanFPS has a detailed blue first-person weapon and adjustable, damped look sensitivity', () => {
  assert.match(gameJs, /function buildWeapon/);
  assert.match(gameJs, /state\.weaponModels/);
  assert.match(gameJs, /lookSensitivity/);
  assert.match(gameJs, /deadZone = 0\.12/);
  assert.match(gameHtml, /id="look-sensitivity"/);
  assert.match(gameHtml, /width:154px;height:154px/);
});

test('VulkanFPS records lava hazard zones and selects map-specific safe spawn points', () => {
  assert.match(gameJs, /const SPAWNS = \{/);
  assert.match(gameJs, /lavaZones\.push\(\{ x, z, w: radius \* 2, d: radius \* 2 \}\)/);
  assert.match(gameJs, /const inLava = state\.lavaZones\.some/);
  assert.match(gameJs, /if \(!inLava && !collisionAt\(point\.x, point\.z, 0\.8\)\)/);
});

test('VulkanFPS tolerates pointer-capture fallback while preserving touch movement and look', () => {
  assert.match(gameJs, /try \{ joy\.setPointerCapture\(event\.pointerId\); \} catch \{\} updateJoystick\(event\)/);
  assert.match(gameJs, /try \{ look\.setPointerCapture\(event\.pointerId\); \} catch \{\}/);
  assert.match(gameJs, /state\.fireHeld = true/);
  assert.match(gameJs, /state\.jumpHeld = true/);
});

test('VulkanFPS mobile HUD keeps labels apart and hides mouse-lock hint on touch devices', () => {
  assert.match(gameHtml, /#player-name-label\{display:none!important\}/);
  assert.match(gameHtml, /#score-toggle\{top:calc\(100px \+ env\(safe-area-inset-top\)\)!important/);
  assert.match(gameHtml, /#lock-hint\{display:none!important\}/);
});

test('VulkanFPS includes three original volcanic arenas and three weapons', () => {
  for (const name of ['CRATERA RUBRA', 'FORNALHA 09', 'CÂNION OBSIDIANA']) assert.ok(gameJs.includes(name));
  for (const name of ['MAGMA-9', 'OBSIDIAN AR', 'FISSURE SG']) assert.ok(gameJs.includes(name));
  assert.match(gameHtml, /id="game-canvas"/);
  assert.match(gameHtml, /id="joystick"/);
  assert.match(gameHtml, /id="fire-btn"/);
});

test('VulkanFPS HUD labels are separated and map lighting is boosted for visibility', () => {
  assert.match(gameHtml, /id="map-label"/);
  assert.match(gameHtml, /id="score-toggle"/);
  assert.match(gameHtml, /#score-toggle[^}]*left:16px/);
  assert.match(gameJs, /AmbientLight\(0xffffff, 0\.48\)/);
  assert.match(gameJs, /toneMappingExposure = 1\.25/);
});

test('VulkanFPS multiplayer has room-based WebSockets and eight-player capacity', () => {
  assert.match(worker, /class GameRoom extends DurableObject/);
  assert.match(worker, /acceptWebSocket/);
  assert.match(worker, /webSocketMessage/);
  assert.match(worker, /getByName\(roomCode\)/);
  assert.match(worker, /MAX_PLAYERS = 8/);
  assert.match(gameJs, /SERVER_URL/);
  assert.match(gameJs, /new WebSocket/);
});

test('VulkanFPS client contains keyboard, touch, and authoritative network input paths', () => {
  assert.match(gameJs, /function movePlayer/);
  assert.match(gameJs, /function updateJoystick/);
  assert.match(gameJs, /function sendNetwork/);
  assert.match(gameJs, /fire: state\.fireHeld \|\| key\.has\('Mouse0'\)/);
});
