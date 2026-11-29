const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const read = path => fs.readFileSync(path, "utf8");
const html = read("vulkanfps/index.html");
const css = read("vulkanfps/style.css");
const client = read("vulkanfps/client.js");
const input = read("vulkanfps/input.js");
const movement = read("vulkanfps/movement.js");
const world = read("vulkanfps/world.js");
const scythes = read("vulkanfps/scythes.js");
const firearms = read("vulkanfps/firearms.js");
const audio = read("vulkanfps/audio.js");
const bots = read("vulkanfps/bots.js");
const worker = read("vulkanfps/worker.js");
const catalog = JSON.parse(read("catalog.json"));

test("Vulkan: The Caldera Wars replaces the old VulkanFPS catalog entry", () => {
  const entries = catalog.games.filter(game => /vulkanfps|caldera wars/i.test((game.title || "") + " " + (game.url || "")));
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, "VULKAN: THE CALDERA WARS");
  assert.equal(entries[0].system, "html");
  assert.equal(entries[0].type, "html");
  assert.equal(entries[0].url, "./vulkanfps/index.html");
  for (const path of [
    "vulkanfps/index.html", "vulkanfps/style.css", "vulkanfps/client.js",
    "vulkanfps/world.js", "vulkanfps/scythes.js", "vulkanfps/firearms.js",
    "vulkanfps/assets/vulkan-lava-scythes.glb",
    "vulkanfps/assets/models/boulder_01/boulder_01_1k.gltf",
    "vulkanfps/assets/textures/volcanic_rock_tiles/volcanic_rock_tiles_diff_1k.jpg"
  ]) assert.ok(fs.existsSync(path), path);
});

test("initial screen uses a local guest profile and never asks for a password", () => {
  assert.match(html, /id="auth-username"/);
  assert.match(html, /id="operator-select"/);
  assert.match(html, /id="operator-preview"/);
  assert.doesNotMatch(html, /id="auth-password"/);
  assert.match(client, /function beginGuestSession\(\)/);
  assert.match(client, /function loadGuestProfile\(\)/);
  assert.match(client, /function saveGuestProfile\(\)/);
  assert.match(client, /localStorage\.setItem\(PROFILE_KEY/);
  assert.doesNotMatch(client, /async function authenticate\(/);
  assert.doesNotMatch(client, /const API\s*=/);
});

test("solo training starts without registering, fetching an account, or a network socket", () => {
  assert.match(html, /id="practice-btn"/);
  assert.match(client, /function startPractice\(\)/);
  assert.match(client, /TREINO LOCAL · SEM LOGIN/);
  assert.match(client, /startPractice\(\)/);
  assert.match(client, /function startGame\(\)/);
});

test("online rooms support guests with a nickname and browser-generated UUID", () => {
  assert.match(client, /function makeGuestId\(\)/);
  assert.match(client, /function connectRoom\(code\)/);
  assert.match(client, /guest=1&id=/);
  assert.match(client, /encodeURIComponent\(state\.profile\.username\)/);
  assert.match(client, /new WebSocket\(url\)/);
  assert.match(client, /SERVIDOR INDISPONÍVEL/);
});

test("guest progression saves nickname, XP, credits and unlockable operators locally", () => {
  assert.match(client, /PROFILE_KEY = "vulkanfps-guest-profile-v1"/);
  assert.match(client, /ashen-guard/);
  assert.match(client, /obsidian-choir/);
  assert.match(client, /state\.profile\.level >= 5/);
  assert.match(client, /state\.profile\.level >= 10/);
  assert.match(client, /state\.profile\.unlockedItems/);
});

test("three original volcanic maps and PBR scenery are included", () => {
  for (const name of ["CRATERA RUBRA", "FORNALHA 09", "CÂNION OBSIDIANA"]) assert.ok(world.includes(name));
  assert.match(world, /createLavaMaterial/);
  assert.match(world, /volcanic_rock_tiles_diff_1k\.jpg/);
  assert.match(world, /volcanic_rock_tiles_nor_gl_1k\.jpg/);
  assert.match(world, /boulder_01_1k\.gltf/);
});

test("3D operator previews include an animated head pivot, articulated fingers and triangle counting", () => {
  assert.match(world, /export function createOperatorPreview/);
  assert.match(world, /root\.userData\.head = head/);
  assert.match(bots, /head\.rotation\.y = Math\.sin/);
  assert.match(bots, /head\.rotation\.x = Math\.sin/);
  assert.match(world, /new THREE\.Bone\(\)/);
  assert.match(world, /finger\.bones/);
  assert.match(world, /triangleCount/);
  assert.match(world, /PYREBOUND/);
  assert.match(world, /ASHEN GUARD/);
  assert.match(world, /OBSIDIAN CHOIR/);
});

test("lava scythe uses one procedural right-hand weapon with animated fingers and swings", () => {
  assert.doesNotMatch(scythes, /GLTFLoader|vulkan-lava-scythes\.glb/);
  assert.match(scythes, /left\.visible = false/);
  assert.match(scythes, /right\.position\.set\(0\.39, -0\.25, -0\.68\)/);
  assert.match(scythes, /function attack\(\)/);
  assert.match(scythes, /attackCooldown/);
  assert.match(scythes, /hand\.userData\.fingers/);
  assert.match(scythes, /createLavaScythes/);
});

test("firearms support ammo, reload animation, bolt movement and ejected casings", () => {
  assert.match(firearms, /const capacities = \[0, 30, 8, 5, 12\]/);
  assert.match(firearms, /function spawnCasing\(\)/);
  assert.match(firearms, /function dropMagazine\(\)/);
  assert.match(firearms, /function reload\(\)/);
  assert.match(firearms, /bolt\.position\.z/);
  assert.match(firearms, /getAmmo\(\)/);
  assert.match(firearms, /new THREE\.Bone\(\)/);
  assert.match(client, /hud-ammo/);
});

test("desktop movement preserves WASD, bunny hop, C slide, Q dash and five weapon slots", () => {
  for (const key of ["KeyW", "KeyA", "KeyS", "KeyD", "KeyC", "KeyQ", "Digit5"]) assert.ok(movement.includes(key) || input.includes(key), key);
  assert.match(movement, /autoBhop: true/);
  assert.match(movement, /slide-start/);
  assert.match(movement, /dashCooldown/);
  assert.match(input, /pointerlockchange/);
  assert.match(input, /requestPointerLock/);
});

test("touch controls provide independent movement, look, firing, jump, slide and dash", () => {
  for (const id of ["joystick", "look-zone", "touch-fire", "touch-jump", "touch-slide", "touch-dash", "touch-aim", "touch-reload"]) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.match(input, /setPointerCapture/);
  assert.match(input, /pointercancel/);
});

test("map intro cinematic, three.js r187 and ammo HUD are present", () => {
  assert.match(html, /intro-cinematic/);
  assert.match(html, /cinematic-title/);
  assert.match(html, /three@0\.187\.0/);
  assert.match(html, /id="hud-weapon-name"/);
  assert.match(html, /id="hud-ammo"/);
  assert.match(client, /introDuration = 2700/);
  assert.match(css, /cinematic-loading/);
});

test("music and original combat sounds remain wired into the game", () => {
  assert.match(client, /audio\.playScythe/);
  assert.match(client, /audio\.playDash/);
  assert.match(firearms, /callbacks\.onFire/);
  assert.match(firearms, /callbacks\.onReload/);
  assert.match(audio, /playGun\(/);
  assert.match(audio, /playReload\(/);
});

test("legacy worker and game source remain in place for existing build checks", () => {
  assert.ok(fs.existsSync("vulkanfps/game.js"));
  assert.ok(fs.existsSync("vulkanfps/worker.js"));
});


test("local catalog safely iterates the unlocked operator Set", () => {
  assert.ok(client.includes("[...unlocked].filter(id => id !== \"pyrebound\")"));
});

test("WASD movement and weapon aim match the camera's forward direction", () => {
  assert.ok(movement.includes("const x = -sin * f + cos * s"));
  assert.ok(movement.includes("const z = -cos * f - sin * s"));
  assert.ok(worker.includes("const dx = -Math.sin(player.yaw)"));
  assert.ok(worker.includes("const dirX = -Math.sin(shooter.yaw)"));
});

test("offline practice has articulated bots, hitscan, melee attacks and Cinder drops", () => {
  assert.ok(client.includes("createPracticeBots"));
  assert.ok(client.includes("practiceBots?.update"));
  assert.ok(client.includes("practiceBots?.shoot"));
  assert.ok(client.includes("practiceBots?.melee"));
  assert.ok(bots.includes("createAvatar"));
  assert.ok(bots.includes("userData.fingers"));
  assert.ok(bots.includes("createPickup"));
  assert.ok(bots.includes("callbacks.onDamage"));
});

test("one procedural right-hand scythe, blue firearm and mouse-wheel weapon switching are wired", () => {
  assert.ok(scythes.includes("left.visible = false"));
  assert.ok(scythes.includes("right.position.set(0.39, -0.25, -0.68)"));
  assert.ok(!scythes.includes("GLTFLoader"));
  assert.ok(scythes.includes("onAttack"));
  assert.ok(firearms.includes("0x2258b4"));
  assert.ok(firearms.includes("0x75c9f6"));
  assert.ok(input.includes("listen(documentRef, 'wheel'"));
  assert.ok(input.includes("weaponDelta"));
  assert.ok(client.includes("controls.weaponDelta"));
  assert.ok(html.includes("weapon-quickbar"));
  assert.ok(css.includes("weapon-quickbar"));
});

test("Caldera uses a readable daylight sky and stronger ambient lighting", () => {
  assert.ok(world.includes("fog: 0x9abfd4"));
  assert.ok(world.includes("0x83cff5"));
  assert.ok(world.includes("theme === \"caldera\" ? 1.85 : 1.45"));
});
