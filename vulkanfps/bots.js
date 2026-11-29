import * as THREE from "three";
import { createAvatar } from "./world.js";

const TAU = Math.PI * 2;
const distance2D = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

/** Offline arena opponents built from the same articulated 3D operator rig. */
export function createPracticeBots(world, player, callbacks = {}) {
  const scene = world.scene;
  const bots = [];
  const pickups = [];
  const raycaster = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const disposed = { value: false };

  function blocked(x, z, radius = 0.72) {
    if (Math.hypot(x, z) > 25.6) return true;
    return (world.obstacles || []).some(obstacle =>
      distance2D(x, z, obstacle.x, obstacle.z) < (obstacle.radius || 1.4) + radius
    );
  }

  function findSpawn(index) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = index * TAU / 6 + attempt * 0.37;
      const radius = 9.5 + (attempt % 4) * 1.8;
      let x = player.x + Math.cos(angle) * radius;
      let z = player.z + Math.sin(angle) * radius;
      const radial = Math.hypot(x, z);
      if (radial > 24.5) {
        x *= 24.5 / radial;
        z *= 24.5 / radial;
      }
      if (!blocked(x, z)) return { x, z };
    }
    const angle = index * TAU / 6;
    return { x: Math.cos(angle) * 16, z: Math.sin(angle) * 16 };
  }

  function animateBot(bot, dt, now) {
    const moving = bot.speed > 0.12;
    bot.mesh.userData.animTime += dt * (moving ? 9.5 : 2.0);
    const t = bot.mesh.userData.animTime;
    bot.mesh.position.y = moving ? Math.abs(Math.sin(t * 2)) * 0.035 : Math.sin(now * 1.8 + bot.phase) * 0.018;
    const head = bot.mesh.userData.head;
    if (head) {
      const attack = bot.attackUntil > now ? 1 : 0;
      head.rotation.y = Math.sin(t * 0.72 + bot.phase) * 0.15;
      head.rotation.x = Math.sin(t * 0.9 + bot.phase) * 0.035 - attack * 0.1;
      head.rotation.z = Math.sin(t * 0.52 + bot.phase) * 0.025;
    }
    bot.mesh.userData.legs?.forEach(leg => {
      leg.rotation.x = moving ? Math.sin(t + leg.userData.side * Math.PI) * 0.52 : Math.sin(t * 0.6) * 0.025;
    });
    bot.mesh.userData.arms?.forEach(arm => {
      const side = arm.userData.side;
      arm.rotation.x = moving
        ? Math.sin(t + side * Math.PI) * 0.28
        : (bot.attackUntil > now && side === 1 ? -0.62 : Math.sin(t * 0.7) * 0.025);
      arm.rotation.z = bot.attackUntil > now && side === 1 ? -0.24 : side * 0.035;
      for (const finger of arm.userData.fingers || []) {
        const curl = finger.bend + (bot.attackUntil > now ? 0.18 : 0) + Math.sin(t + side) * 0.025;
        finger.bones[0].rotation.z = -curl * 0.45;
        finger.bones[1].rotation.z = curl * 0.7;
        finger.bones[2].rotation.z = curl * 0.4;
      }
    });
  }

  function addBot(index) {
    const spawn = findSpawn(index);
    const mesh = createAvatar(THREE, "FORGE DRONE " + String(index + 1).padStart(2, "0"), "red");
    mesh.scale.setScalar(0.92);
    mesh.position.set(spawn.x, 0, spawn.z);
    mesh.rotation.y = Math.atan2(-(player.x - spawn.x), -(player.z - spawn.z));
    scene.add(mesh);
    bots.push({
      id: "bot-" + index, name: mesh.userData.name, mesh,
      x: spawn.x, z: spawn.z, hp: 100, alive: true,
      speed: 0, phase: Math.random() * TAU,
      nextAttack: 1.0 + Math.random() * 1.4,
      attackUntil: 0, respawnAt: 0,
    });
  }

  function createPickup(x, z, value = 15) {
    const root = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({
      color: 0xffb64f, emissive: 0xb95112, emissiveIntensity: 1.7,
      metalness: 0.82, roughness: 0.22,
    });
    const hot = new THREE.MeshStandardMaterial({
      color: 0xff6334, emissive: 0xff320e, emissiveIntensity: 2.8,
      metalness: 0.42, roughness: 0.2,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 24), gold);
    root.add(ring);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.105, 1), hot);
    root.add(core);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.31, 0.012, 5, 32),
      new THREE.MeshBasicMaterial({ color: 0xff864b, transparent: true, opacity: 0.55 })
    );
    halo.rotation.x = Math.PI / 2;
    root.add(halo);
    root.position.set(x, 0.82, z);
    scene.add(root);
    pickups.push({ root, x, z, value, phase: Math.random() * TAU, alive: true });
  }

  function damageBot(bot, amount) {
    if (!bot || !bot.alive) return false;
    bot.hp = Math.max(0, bot.hp - amount);
    if (bot.hp > 0) return true;
    bot.alive = false;
    bot.mesh.visible = false;
    bot.respawnAt = performance.now() / 1000 + 4.0;
    createPickup(bot.x, bot.z, 20);
    callbacks.onEliminate?.(bot);
    return true;
  }

  function getHit(from, aimDirection, maxDistance) {
    const active = bots.filter(bot => bot.alive);
    if (!active.length) return null;
    raycaster.set(from, aimDirection);
    raycaster.far = maxDistance;
    const intersections = raycaster.intersectObjects(active.map(bot => bot.mesh), true);
    if (!intersections.length) return null;
    let node = intersections[0].object;
    while (node) {
      const bot = active.find(candidate => candidate.mesh === node);
      if (bot) return { bot, point: intersections[0].point };
      node = node.parent;
    }
    return null;
  }

  function shoot(weaponIndex) {
    if (disposed.value || !world.camera) return false;
    const profiles = {
      1: { damage: 26, range: 48, pellets: 1, spread: 0.003 },
      2: { damage: 12, range: 19, pellets: 6, spread: 0.045 },
      3: { damage: 115, range: 90, pellets: 1, spread: 0 },
      4: { damage: 34, range: 38, pellets: 1, spread: 0.012 },
    };
    const profile = profiles[weaponIndex];
    if (!profile) return false;
    world.camera.getWorldPosition(origin);
    world.camera.getWorldDirection(direction);
    let hit = false;
    for (let pellet = 0; pellet < profile.pellets; pellet++) {
      const aim = direction.clone();
      if (profile.spread) {
        aim.x += (Math.random() - 0.5) * profile.spread;
        aim.y += (Math.random() - 0.5) * profile.spread;
        aim.z += (Math.random() - 0.5) * profile.spread;
        aim.normalize();
      }
      const result = getHit(origin, aim, profile.range);
      if (result) {
        hit = true;
        damageBot(result.bot, profile.damage);
      }
    }
    return hit;
  }

  function melee() {
    if (disposed.value) return false;
    const forwardX = -Math.sin(player.yaw || 0);
    const forwardZ = -Math.cos(player.yaw || 0);
    let target = null;
    let best = Infinity;
    for (const bot of bots) {
      if (!bot.alive) continue;
      const dx = bot.x - player.x;
      const dz = bot.z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 3.45 || distance < 0.01) continue;
      const facing = (dx * forwardX + dz * forwardZ) / distance;
      if (facing < 0.3 || distance > best) continue;
      target = bot;
      best = distance;
    }
    if (!target) return false;
    return damageBot(target, 66);
  }

  function collectPickups() {
    for (const pickup of pickups) {
      if (!pickup.alive) continue;
      if (distance2D(player.x, player.z, pickup.x, pickup.z) < 1.45) {
        pickup.alive = false;
        scene.remove(pickup.root);
        callbacks.onPickup?.(pickup.value);
      }
    }
  }

  for (let i = 0; i < 6; i++) addBot(i);
  for (let i = 0; i < 8; i++) {
    const angle = i * TAU / 8 + 0.35;
    const radius = 5.5 + (i % 3) * 2.1;
    const x = player.x + Math.cos(angle) * radius;
    const z = player.z + Math.sin(angle) * radius;
    if (!blocked(x, z, 0.35)) createPickup(x, z, 10);
  }

  function update(dt, now = performance.now() / 1000) {
    if (disposed.value) return;
    for (const bot of bots) {
      if (!bot.alive) {
        if (now >= bot.respawnAt) {
          const spawn = findSpawn(Number(bot.id.slice(4)));
          bot.x = spawn.x;
          bot.z = spawn.z;
          bot.hp = 100;
          bot.alive = true;
          bot.mesh.position.set(bot.x, 0, bot.z);
          bot.mesh.visible = true;
          bot.nextAttack = now + 1.2;
        }
        continue;
      }
      const dx = player.x - bot.x;
      const dz = player.z - bot.z;
      const distance = Math.hypot(dx, dz);
      bot.speed = 0;
      bot.mesh.rotation.y = Math.atan2(-dx, -dz);
      if (distance > 2.35) {
        const step = Math.min(distance - 2.2, 2.55 * dt);
        const nx = bot.x + (dx / Math.max(distance, 0.001)) * step;
        const nz = bot.z + (dz / Math.max(distance, 0.001)) * step;
        if (!blocked(nx, bot.z, 0.7)) bot.x = nx;
        if (!blocked(bot.x, nz, 0.7)) bot.z = nz;
        bot.speed = step > 0 ? 2.55 : 0;
      } else if (now >= bot.nextAttack) {
        bot.nextAttack = now + 1.35 + Math.random() * 0.55;
        bot.attackUntil = now + 0.34;
        callbacks.onDamage?.(7 + Math.random() * 4, bot);
      }
      bot.mesh.position.x = bot.x;
      bot.mesh.position.z = bot.z;
      animateBot(bot, dt, now);
    }
    for (const pickup of pickups) {
      if (!pickup.alive) continue;
      pickup.root.rotation.y += dt * 2.2;
      pickup.root.position.y = 0.82 + Math.sin(now * 2.6 + pickup.phase) * 0.12;
      pickup.root.children[2].rotation.z += dt * 0.85;
    }
    collectPickups();
  }

  function dispose() {
    disposed.value = true;
    for (const bot of bots) scene.remove(bot.mesh);
    for (const pickup of pickups) scene.remove(pickup.root);
    bots.length = 0;
    pickups.length = 0;
  }

  return { bots, pickups, update, shoot, melee, dispose };
}
