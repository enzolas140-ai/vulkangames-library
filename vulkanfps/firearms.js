import * as THREE from "three";

export function createFirearmRig(camera, callbacks = {}) {
  const rig = new THREE.Group();
  rig.position.set(0.235, -0.245, -0.52);
  rig.rotation.set(-0.035, -0.045, -0.025);
  camera.add(rig);
  const scene = camera.parent;

  const dark = new THREE.MeshStandardMaterial({ color: 0x143b78, metalness: 0.82, roughness: 0.27 });
  const alloy = new THREE.MeshPhysicalMaterial({ color: 0x75c9f6, metalness: 0.9, roughness: 0.19, clearcoat: 1 });
  const ceramic = new THREE.MeshStandardMaterial({ color: 0x2258b4, metalness: 0.62, roughness: 0.34 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd7a34c, metalness: 0.86, roughness: 0.2 });
  const ember = new THREE.MeshStandardMaterial({ color: 0xff612b, emissive: 0xff2a10, emissiveIntensity: 2.4, metalness: 0.32, roughness: 0.22 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x8adfff, metalness: 0.22, roughness: 0.07, transmission: 0.12, clearcoat: 1, emissive: 0x0b4774, emissiveIntensity: 0.35 });
  function part(parent, geometry, material, position, scale = [1, 1, 1]) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function cylinderZ(parent, radiusTop, radiusBottom, length, material, position) {
    const mesh = part(parent, new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 16, 1), material, position);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }

  // Receiver, upper rail and heat-shielded barrel.
  part(rig, new THREE.BoxGeometry(0.19, 0.2, 0.56), dark, [0, 0.02, -0.12]);
  part(rig, new THREE.BoxGeometry(0.205, 0.075, 0.48), alloy, [0, 0.132, -0.17]);
  part(rig, new THREE.BoxGeometry(0.14, 0.07, 0.19), ceramic, [0, -0.115, -0.08]);
  cylinderZ(rig, 0.037, 0.052, 0.49, alloy, [0, 0.025, -0.61]);
  cylinderZ(rig, 0.073, 0.073, 0.115, dark, [0, 0.025, -0.91]);
  for (let i = 0; i < 5; i++) {
    const rib = part(rig, new THREE.BoxGeometry(0.21, 0.018, 0.025), alloy, [0, 0.16, -0.34 + i * 0.055]);
    rib.material = alloy;
  }
  // Muzzle shroud, sight and a small luminous heat indicator.
  part(rig, new THREE.BoxGeometry(0.08, 0.12, 0.16), dark, [0, 0.115, -0.52]);
  part(rig, new THREE.BoxGeometry(0.048, 0.11, 0.055), ceramic, [0, 0.23, -0.18]);
  part(rig, new THREE.BoxGeometry(0.012, 0.018, 0.018), ember, [0, 0.292, -0.18]);
  part(rig, new THREE.BoxGeometry(0.12, 0.08, 0.18), dark, [0, 0.24, -0.55]);
  part(rig, new THREE.BoxGeometry(0.092, 0.05, 0.13), glass, [0, 0.285, -0.55]);
  part(rig, new THREE.TorusGeometry(0.046, 0.012, 8, 24), alloy, [0, 0.29, -0.55]).rotation.x = Math.PI / 2;

  // Ejection port and moving bolt/charging handle.
  const bolt = new THREE.Group();
  bolt.position.set(0.108, 0.075, -0.19);
  rig.add(bolt);
  part(bolt, new THREE.BoxGeometry(0.025, 0.073, 0.2), alloy, [0, 0, 0]);
  part(bolt, new THREE.BoxGeometry(0.048, 0.033, 0.08), dark, [0.018, 0, -0.015]);
  const handle = part(bolt, new THREE.CylinderGeometry(0.012, 0.012, 0.095, 10), brass, [0.045, 0.005, 0.045]);
  handle.rotation.z = Math.PI / 2;
  part(rig, new THREE.BoxGeometry(0.022, 0.06, 0.19), dark, [0.105, 0.075, -0.19]);

  // Detachable magazine with individual brass cartridges visible at the top.
  const magazine = new THREE.Group();
  magazine.position.set(0, -0.205, -0.16);
  rig.add(magazine);
  part(magazine, new THREE.BoxGeometry(0.115, 0.29, 0.17), dark, [0, -0.015, 0]);
  part(magazine, new THREE.BoxGeometry(0.09, 0.025, 0.145), alloy, [0, 0.145, 0]);
  for (let i = 0; i < 4; i++) {
    const bullet = cylinderZ(magazine, 0.012, 0.012, 0.055, brass, [-0.03 + i * 0.02, 0.17, -0.025]);
    bullet.rotation.x = 0;
    bullet.rotation.z = Math.PI / 2;
  }

  // Foregrip, pistol grip and textured handguard ribs.
  part(rig, new THREE.BoxGeometry(0.105, 0.19, 0.14), ceramic, [0, -0.13, -0.43]);
  part(rig, new THREE.BoxGeometry(0.12, 0.18, 0.16), dark, [0, -0.21, 0.12]).rotation.x = -0.28;
  for (let i = 0; i < 4; i++) part(rig, new THREE.BoxGeometry(0.21, 0.018, 0.025), ceramic, [0, -0.03 - i * 0.035, -0.43]);
  part(rig, new THREE.TorusGeometry(0.035, 0.008, 6, 18), brass, [0, -0.055, 0.1]);

  // Two armored hands hold the weapon; finger bones flex under firing/reload animation.
  function makeHand(x, y, z, side, grip = false) {
    const hand = new THREE.Group();
    hand.position.set(x, y, z);
    hand.rotation.set(side * 0.06, side * 0.1, side * -0.18);
    rig.add(hand);
    const glove = new THREE.MeshPhysicalMaterial({ color: 0x24252b, metalness: 0.52, roughness: 0.44, clearcoat: 0.8 });
    const plate = new THREE.MeshStandardMaterial({ color: 0xa99078, metalness: 0.48, roughness: 0.36 });
    part(hand, new THREE.CapsuleGeometry(0.067, 0.11, 4, 10), glove, [0, 0, 0]);
    part(hand, new THREE.BoxGeometry(0.11, 0.06, 0.12), plate, [0, 0.025, -0.025]);
    const bones = [];
    for (let i = 0; i < 4; i++) {
      const xOffset = (i - 1.5) * 0.033;
      const root = new THREE.Bone();
      root.position.set(xOffset, -0.035, 0.055);
      hand.add(root);
      const middle = new THREE.Bone();
      middle.position.z = 0.065;
      root.add(middle);
      const tip = new THREE.Bone();
      tip.position.z = 0.052;
      middle.add(tip);
      part(root, new THREE.CapsuleGeometry(0.016, 0.052, 3, 7), glove, [0, 0, 0.035]);
      part(middle, new THREE.CapsuleGeometry(0.014, 0.042, 3, 7), plate, [0, 0, 0.028]);
      part(tip, new THREE.CapsuleGeometry(0.012, 0.03, 3, 7), glove, [0, 0, 0.02]);
      bones.push([root, middle, tip]);
    }
    const thumb = new THREE.Bone();
    thumb.position.set(side * 0.075, 0.005, 0.015);
    thumb.rotation.y = side * 0.7;
    hand.add(thumb);
    const thumbTip = new THREE.Bone();
    thumbTip.position.z = 0.055;
    thumb.add(thumbTip);
    part(thumb, new THREE.CapsuleGeometry(0.018, 0.055, 3, 7), plate, [0, 0, 0.03]);
    part(thumbTip, new THREE.CapsuleGeometry(0.014, 0.034, 3, 7), glove, [0, 0, 0.02]);
    bones.push([thumb, thumbTip, thumbTip]);
    hand.userData.bones = bones;
    hand.userData.side = side;
    hand.userData.grip = grip;
    return hand;
  }
  const leftHand = makeHand(-0.09, -0.12, -0.42, -1, true);
  const rightHand = makeHand(0.115, -0.19, 0.06, 1, false);

  const muzzleFlash = new THREE.Group();
  muzzleFlash.position.set(0, 0.025, -0.99);
  rig.add(muzzleFlash);
  const flashMaterial = new THREE.MeshBasicMaterial({ color: 0xffc46e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  part(muzzleFlash, new THREE.ConeGeometry(0.105, 0.34, 12), flashMaterial, [0, 0, -0.12]).rotation.x = -Math.PI / 2;
  const flashCore = part(muzzleFlash, new THREE.SphereGeometry(0.052, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff4a1a, transparent: true, opacity: 0 }), [0, 0, -0.04]);
  const casingMaterial = brass;
  const casings = [];
  const dropped = [];
  const capacities = [0, 30, 8, 5, 12];
  const reserveStart = [0, 150, 48, 25, 72];
  const reserves = [...reserveStart];
  const ammo = [...capacities];
  const reloadDurations = [0, 1.75, 2.2, 2.6, 1.35];
  let weapon = 1, firing = false, fireCooldown = 0, reloadTime = 0, reloadDuration = 0, reloadWeapon = 0, recoil = 0, time = 0;

  function spawnCasing() {
    if (!scene) return;
    const casing = part(scene, new THREE.CylinderGeometry(0.012, 0.012, 0.064, 10), casingMaterial, [0, 0, 0]);
    casing.rotation.z = Math.PI / 2;
    const origin = new THREE.Vector3();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    camera.getWorldPosition(origin);
    casing.position.copy(origin).add(right.clone().multiplyScalar(0.23)).add(up.clone().multiplyScalar(-0.04)).add(forward.multiplyScalar(0.22));
    const velocity = right.multiplyScalar(2.2 + Math.random() * 0.7).add(up.multiplyScalar(1.4 + Math.random() * 0.6)).add(forward.multiplyScalar(0.5));
    casings.push({ mesh: casing, velocity, life: 2.6, spin: (Math.random() - 0.5) * 18 });
  }
  function dropMagazine() {
    if (!scene || !magazine.visible) return;
    const mesh = magazine.clone(true);
    mesh.traverse(node => { if (node.isMesh && node.geometry) node.geometry = node.geometry.clone(); });
    const origin = new THREE.Vector3();
    camera.getWorldPosition(origin);
    const worldPosition = magazine.getWorldPosition(new THREE.Vector3());
    mesh.position.copy(worldPosition);
    mesh.quaternion.copy(magazine.getWorldQuaternion(new THREE.Quaternion()));
    scene.add(mesh);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    dropped.push({ mesh, velocity: down.multiplyScalar(1.8).add(new THREE.Vector3(0, -0.9, 0)), life: 2.4, spin: 4 });
  }
  function fireOnce() {
    if (reloadTime > 0 || weapon === 0) return;
    if (ammo[weapon] <= 0) { reload(); return; }
    ammo[weapon]--;
    recoil = Math.min(1, recoil + 0.72);
    muzzleFlash.scale.setScalar(0.7 + Math.random() * 0.6);
    flashMaterial.opacity = 0.95;
    flashCore.material.opacity = 1;
    spawnCasing();
    callbacks.onFire?.(weapon);
  }
  function setWeapon(index) {
    weapon = Math.max(0, Math.min(4, Number(index) || 0));
    rig.visible = weapon !== 0;
    const accent = weapon === 3 ? 0x6bd5f0 : weapon === 2 ? 0xf2c66d : weapon === 4 ? 0xd7a34c : 0xff612b;
    ember.color.setHex(accent);
    ember.emissive.setHex(accent);
    const scale = weapon === 2 ? 1.12 : weapon === 3 ? 0.93 : weapon === 4 ? 0.84 : 1;
    rig.scale.setScalar(scale);
  }
  function reload() {
    if (weapon === 0 || reloadTime > 0 || ammo[weapon] >= capacities[weapon] || reserves[weapon] <= 0) return;
    reloadWeapon = weapon;
    reloadDuration = reloadDurations[weapon];
    reloadTime = reloadDuration;
    dropMagazine();
    callbacks.onReload?.(weapon);
  }
  function update(dt) {
    const step = Math.min(0.05, Math.max(0, dt));
    time += step;
    fireCooldown = Math.max(0, fireCooldown - step);
    recoil = Math.max(0, recoil - step * 5.6);
    bolt.position.z = -0.19 + recoil * 0.045;
    rig.position.y = -0.245 - recoil * 0.035 + Math.sin(time * 8) * 0.004;
    rig.rotation.x = -0.035 + recoil * 0.055;
    flashMaterial.opacity = Math.max(0, flashMaterial.opacity - step * 18);
    flashCore.material.opacity = Math.max(0, flashCore.material.opacity - step * 18);
    if (firing && fireCooldown <= 0 && reloadTime <= 0 && weapon !== 0) {
      fireOnce();
      fireCooldown = weapon === 2 ? 0.76 : weapon === 3 ? 1.15 : weapon === 4 ? 0.26 : 0.115;
    }
    if (reloadTime > 0) {
      reloadTime = Math.max(0, reloadTime - step);
      const elapsed = reloadDuration - reloadTime;
      magazine.visible = elapsed > 0.55;
      bolt.position.z = elapsed > 1.15 && reloadWeapon === 1 ? -0.19 - Math.sin(Math.min(1, (elapsed - 1.15) / 0.22) * Math.PI) * 0.14 : bolt.position.z;
      if (reloadTime <= 0) {
        const count = Math.min(capacities[reloadWeapon] - ammo[reloadWeapon], reserves[reloadWeapon]);
        ammo[reloadWeapon] += count;
        reserves[reloadWeapon] -= count;
        magazine.visible = true;
        bolt.position.z = -0.19;
      }
    }
    for (const hand of [leftHand, rightHand]) {
      for (const [i, chain] of hand.userData.bones.entries()) {
        const curl = 0.28 + recoil * 0.11 + (reloadTime > 0 ? 0.12 : 0);
        chain[0].rotation.x = hand.userData.side * -0.04;
        if (chain.length > 1) chain[1].rotation.x = curl + Math.sin(time * 2 + i) * 0.025;
        if (chain.length > 2) chain[2].rotation.x = curl * 0.55;
      }
    }
    for (let i = casings.length - 1; i >= 0; i--) {
      const item = casings[i];
      item.life -= step;
      item.velocity.y -= 8.5 * step;
      item.mesh.position.addScaledVector(item.velocity, step);
      item.mesh.rotation.x += item.spin * step;
      item.mesh.rotation.z += item.spin * 0.63 * step;
      if (item.life <= 0 || item.mesh.position.y < -1.4) {
        scene.remove(item.mesh); item.mesh.geometry.dispose(); casings.splice(i, 1);
      }
    }
    for (let i = dropped.length - 1; i >= 0; i--) {
      const item = dropped[i];
      item.life -= step; item.velocity.y -= 8.5 * step;
      item.mesh.position.addScaledVector(item.velocity, step);
      item.mesh.rotation.x += item.spin * step;
      if (item.life <= 0 || item.mesh.position.y < -1.5) {
        scene.remove(item.mesh);
        item.mesh.traverse(node => node.geometry?.dispose());
        dropped.splice(i, 1);
      }
    }
  }
  function dispose() {
    camera.remove(rig);
    for (const item of [...casings, ...dropped]) {
      scene?.remove(item.mesh);
      item.mesh.traverse(node => node.geometry?.dispose());
    }
    rig.traverse(node => {
      if (node.geometry) node.geometry.dispose();
      if (node.material && !Array.isArray(node.material)) node.material.dispose();
    });
  }
  setWeapon(0);
  return {
    rig, setWeapon, setFiring(value) { firing = Boolean(value); }, fire: fireOnce, reload, update, dispose,
    getAmmo() { return { mag: ammo[weapon], reserve: reserves[weapon], loading: reloadTime > 0, weapon }; },
  };
}