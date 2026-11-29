import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const hotMetal = new THREE.MeshPhysicalMaterial({
  color: 0x28242d,
  metalness: 0.96,
  roughness: 0.24,
  clearcoat: 1,
  clearcoatRoughness: 0.15,
});
const edgeMetal = new THREE.MeshStandardMaterial({
  color: 0x8e6854,
  metalness: 0.94,
  roughness: 0.18,
});
const lavaGlass = new THREE.MeshPhysicalMaterial({
  color: 0xff5120,
  emissive: 0xff3108,
  emissiveIntensity: 3.8,
  roughness: 0.16,
  metalness: 0.2,
  clearcoat: 1,
});
const gloveMat = new THREE.MeshPhysicalMaterial({
  color: 0x26242b,
  metalness: 0.58,
  roughness: 0.42,
  clearcoat: 0.78,
});
const glovePlate = new THREE.MeshStandardMaterial({
  color: 0xb6a39a,
  metalness: 0.48,
  roughness: 0.36,
});
const jointMat = new THREE.MeshStandardMaterial({
  color: 0x100f15,
  metalness: 0.76,
  roughness: 0.31,
});

function mesh(geometry, material, parent, position, scale = [1, 1, 1]) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(position[0], position[1], position[2]);
  item.scale.set(scale[0], scale[1], scale[2]);
  item.castShadow = true;
  item.receiveShadow = true;
  parent.add(item);
  return item;
}

function tube(points, radius, material, parent, segments = 32) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  const line = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 7, false), material);
  parent.add(line);
  return line;
}

function capsuleSegment(parent, length, radius, material, position) {
  const part = mesh(new THREE.CapsuleGeometry(radius, length, 3, 8), material, parent, position);
  part.rotation.x = Math.PI / 2;
  return part;
}

function createFinger(parent, x, z, length, bend = 0.28) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  parent.add(root);
  const base = new THREE.Group();
  root.add(base);
  capsuleSegment(base, length * 0.46, 0.032, gloveMat, [0, 0, length * 0.22]);
  const middle = new THREE.Group();
  middle.position.set(0, 0, length * 0.44);
  base.add(middle);
  capsuleSegment(middle, length * 0.34, 0.028, glovePlate, [0, 0, length * 0.16]);
  const tip = new THREE.Group();
  tip.position.set(0, 0, length * 0.34);
  middle.add(tip);
  capsuleSegment(tip, length * 0.2, 0.025, gloveMat, [0, 0, length * 0.1]);
  mesh(new THREE.SphereGeometry(0.034, 10, 8), edgeMetal, tip, [0, 0, length * 0.2]);
  root.userData.joints = [base, middle, tip];
  root.userData.bend = bend;
  return root;
}

function createHand(parent, side) {
  const wrist = new THREE.Group();
  wrist.position.set(side * 0.01, -0.06, 0.03);
  parent.add(wrist);
  const sleeve = mesh(new THREE.CapsuleGeometry(0.105, 0.22, 4, 12), hotMetal, wrist, [0, -0.02, -0.16], [1.05, 0.92, 0.9]);
  sleeve.rotation.x = Math.PI / 2;
  const cuff = mesh(new THREE.TorusGeometry(0.1, 0.025, 8, 24), edgeMetal, wrist, [0, -0.015, -0.015]);
  cuff.rotation.x = Math.PI / 2;
  const palm = mesh(new THREE.SphereGeometry(0.135, 18, 14), gloveMat, wrist, [0, 0.02, 0.12], [1.15, 0.75, 0.68]);
  const plate = mesh(new THREE.SphereGeometry(0.087, 14, 12), glovePlate, wrist, [0, 0.07, 0.14], [1.05, 0.42, 0.42]);
  plate.rotation.z = side * 0.12;
  const fingers = [];
  const offsets = [-0.083, -0.028, 0.028, 0.083];
  for (let i = 0; i < offsets.length; i++) {
    const finger = createFinger(wrist, offsets[i], 0.18, 0.18 - Math.abs(i - 1.5) * 0.015, 0.2 + i * 0.03);
    finger.rotation.y = side * -0.12;
    fingers.push(finger);
  }
  const thumb = createFinger(wrist, side * 0.14, 0.105, 0.14, 0.38);
  thumb.rotation.y = side * 0.78;
  thumb.rotation.x = -0.15;
  fingers.push(thumb);
  wrist.userData.fingers = fingers;
  wrist.userData.side = side;
  return wrist;
}

function bladeShape() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.06, -0.08);
  shape.bezierCurveTo(-0.14, 0.28, 0.02, 0.66, 0.42, 0.88);
  shape.bezierCurveTo(0.68, 1.02, 1.05, 0.98, 1.27, 0.82);
  shape.bezierCurveTo(0.94, 0.82, 0.69, 0.64, 0.62, 0.39);
  shape.bezierCurveTo(0.54, 0.13, 0.63, -0.26, 0.92, -0.66);
  shape.bezierCurveTo(0.57, -0.55, 0.22, -0.30, 0.05, -0.07);
  shape.bezierCurveTo(-0.005, 0.005, -0.035, 0.01, -0.06, -0.08);
  shape.closePath();
  return shape;
}

function createScytheModel(parent, side) {
  const weapon = new THREE.Group();
  weapon.scale.setScalar(0.82);
  weapon.position.set(side * 0.34, -0.27, -0.68);
  weapon.rotation.set(0.05, side * -0.1, side * -0.28);
  parent.add(weapon);

  const handle = new THREE.Group();
  handle.position.set(0, -0.25, 0);
  weapon.add(handle);

  const shaft = mesh(new THREE.CylinderGeometry(0.042, 0.056, 1.15, 16, 1), hotMetal, handle, [0, 0, 0]);
  shaft.rotation.z = side * 0.035;
  const grip = mesh(new THREE.CylinderGeometry(0.064, 0.068, 0.44, 14, 8), gloveMat, handle, [0, -0.24, 0.015]);
  grip.rotation.z = side * 0.035;
  for (let i = 0; i < 6; i++) {
    const band = mesh(new THREE.TorusGeometry(0.066, 0.012, 6, 20), edgeMetal, handle, [0, -0.42 + i * 0.068, 0.015]);
    band.rotation.x = Math.PI / 2;
  }

  const guard = new THREE.Group();
  guard.position.y = 0.43;
  handle.add(guard);
  const guardArc = mesh(new THREE.TorusGeometry(0.17, 0.034, 8, 28, Math.PI * 1.32), edgeMetal, guard, [0, 0, 0]);
  guardArc.rotation.z = side * 0.15;
  const pommel = mesh(new THREE.OctahedronGeometry(0.105, 1), lavaGlass, handle, [0, -0.64, 0]);

  const blade = new THREE.Group();
  blade.position.set(side * -0.08, 0.43, 0);
  blade.rotation.z = side * -0.16;
  handle.add(blade);
  const geometry = new THREE.ExtrudeGeometry(bladeShape(), {
    depth: 0.1,
    steps: 1,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.026,
    bevelThickness: 0.027,
    curveSegments: 18,
  });
  geometry.computeVertexNormals();
  const bladeBody = new THREE.Mesh(geometry, hotMetal);
  bladeBody.castShadow = true;
  bladeBody.receiveShadow = true;
  blade.add(bladeBody);

  const edgePath = [
    [0.08, -0.02, 0.13],
    [0.35, 0.16, 0.13],
    [0.62, 0.42, 0.13],
    [0.94, 0.79, 0.13],
    [1.25, 0.82, 0.13],
  ];
  tube(edgePath, 0.023, edgeMetal, blade);
  tube([
    [0.06, -0.03, 0.15],
    [0.35, 0.25, 0.15],
    [0.48, 0.48, 0.15],
    [0.8, 0.68, 0.15],
  ], 0.017, lavaGlass, blade);
  for (let i = 0; i < 4; i++) {
    const vein = mesh(new THREE.SphereGeometry(0.022, 8, 6), lavaGlass, blade, [0.22 + i * 0.17, 0.1 + i * 0.13, 0.15]);
    vein.scale.set(1.5, 0.8, 0.7);
  }

  const ferrule = mesh(new THREE.CylinderGeometry(0.08, 0.055, 0.18, 12), edgeMetal, handle, [0, 0.52, 0]);
  ferrule.rotation.z = side * 0.04;
  const fingerGrip = createHand(weapon, side);
  fingerGrip.position.set(-side * 0.055, -0.42, -0.12);
  fingerGrip.rotation.set(-0.1, side * 0.1, side * -0.18);

  weapon.userData.blade = blade;
  weapon.userData.handle = handle;
  weapon.userData.hand = fingerGrip;
  weapon.userData.side = side;
  return weapon;
}

export function createLavaScythes(camera, callbacks = {}) {
  const rig = new THREE.Group();
  rig.position.set(0, 0, 0);
  camera.add(rig);
  const left = createScytheModel(rig, -1);
  const right = createScytheModel(rig, 1);
  // One primary scythe in the operator's right hand; remove the crossed dual-weapon pose.
  left.visible = false;
  right.position.set(0.39, -0.25, -0.68);
  right.rotation.set(0.05, -0.08, -0.24);

  const swingGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.8, 0.012, 5, 64, Math.PI * 1.1),
    new THREE.MeshBasicMaterial({ color: 0xff7b32, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  swingGlow.position.set(0, -0.19, -1.05);
  swingGlow.rotation.set(0.2, 0, 0.2);
  rig.add(swingGlow);

  // Authored GLB takes over when loaded; procedural meshes remain a safe fallback.
  let gltfMixer = null;
  const gltfActions = new Map();
  let activeGltfAction = null;
  let attackSequence = 0;
  const gltfLoader = new GLTFLoader();
  gltfLoader.load(
    new URL("./assets/vulkan-lava-scythes.glb", import.meta.url).href,
    gltf => {
      const model = gltf.scene;
      model.scale.setScalar(0.36);
      const bounds = new THREE.Box3().setFromObject(model);
      const center = bounds.getCenter(new THREE.Vector3());
      model.position.sub(center);
      model.position.set(0, -0.38, -0.72);
      // The authored model contains two scythes. Keep only its right-hand pivot.
      const leftPivot = model.getObjectByName("L Scythe Pivot");
      if (leftPivot) leftPivot.visible = false;
      const rightPivot = model.getObjectByName("R Scythe Pivot");
      if (rightPivot) {
        const mount = new THREE.Group();
        mount.position.set(0.42, -0.08, 0.02);
        mount.rotation.set(0.02, -0.08, -0.22);
        model.add(mount);
        rightPivot.parent.remove(rightPivot);
        mount.add(rightPivot);
      }
      model.rotation.set(0, 0, 0);
      model.traverse(node => {
        if (node.isMesh) {
          node.frustumCulled = false;
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      rig.add(model);
      left.visible = false;
      right.visible = false;
      gltfMixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) gltfActions.set(clip.name, gltfMixer.clipAction(clip));
      const idle = gltfActions.get("Idle");
      const grip = gltfActions.get("GripFlex");
      if (idle) { idle.setLoop(THREE.LoopRepeat, Infinity); idle.play(); }
      if (grip) { grip.setLoop(THREE.LoopRepeat, Infinity); grip.play(); }
      gltfMixer.addEventListener("finished", event => {
        if (activeGltfAction !== event.action) return;
        activeGltfAction = null;
        if (idle) idle.reset().fadeIn(0.12).play();
        if (grip) grip.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.12).play();
      });
      console.info("[VulkanFPS] authored scythe GLB loaded", gltf.animations.map(clip => clip.name));
    },
    undefined,
    error => console.warn("[VulkanFPS] scythe GLB unavailable; using procedural fallback", error)
  );

  function playGltfClip(name) {
    const action = gltfActions.get(name);
    if (!action) return;
    for (const playing of gltfActions.values()) {
      if (playing !== action && playing.isRunning()) playing.fadeOut(0.07);
    }
    action.reset();
    action.enabled = true;
    action.setEffectiveWeight(1);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = false;
    action.fadeIn(0.045).play();
    activeGltfAction = action;
  }

  const hands = [right.userData.hand];
  let attackTime = 1;
  let attackCooldown = 0;
  let attackSide = 1;
  let dashPulse = 0;
  let combo = 0;
  let clock = 0;

  function attack() {
    attackTime = 0;
    attackSide *= -1;
    combo = (combo % 3) + 1;
    playGltfClip(combo === 3 ? "HeavyCombo" : "LightCombo");
    swingGlow.material.opacity = 0.9;
    swingGlow.scale.setScalar(0.7 + combo * 0.16);
    callbacks.onAttack?.(combo);
  }

  function update(dt, flags = {}) {
    clock += dt;
    attackCooldown = Math.max(0, attackCooldown - dt);
    const fireHeld = Boolean(flags.fireHeld);
    if (fireHeld && attackCooldown <= 0) {
      attack();
      attackCooldown = 0.42;
    }
    if (flags.dash) {
      dashPulse = 1;
      playGltfClip("DashStrike");
    }
    if (gltfMixer) gltfMixer.update(dt);
    dashPulse = Math.max(0, dashPulse - dt * 4.5);
    const movement = Math.min(1, Math.hypot(flags.forward || 0, flags.strafe || 0));
    const bob = Math.sin(clock * (flags.sliding ? 17 : 10)) * 0.014 * movement;
    rig.position.set(
      Math.sin(clock * 6.2) * 0.008 * movement,
      -0.02 + bob - (flags.sliding ? 0.12 : 0) + dashPulse * 0.1,
      dashPulse * 0.13,
    );
    rig.rotation.set(
      flags.sliding ? -0.18 : 0.025 + Math.sin(clock * 7) * 0.012 * movement,
      Math.sin(clock * 3) * 0.012 * movement,
      Math.sin(clock * 5) * 0.018 * movement,
    );

    if (attackTime < 0.42) attackTime += dt;
    const t = Math.min(1, attackTime / 0.42);
    const envelope = Math.sin(Math.PI * t);
    const swing = Math.sin(t * Math.PI) * envelope;
    const strike = attackTime < 0.42 ? swing * attackSide : 0;
    right.rotation.y = 0.08 - strike * 1.22;
    right.rotation.z = 0.24 - strike * 0.88;
    right.rotation.x = -Math.sin(clock * 2.4) * 0.014 + (attackTime < 0.42 ? envelope * 0.18 : 0);
    swingGlow.material.opacity = Math.max(0, swingGlow.material.opacity - dt * 3.6);
    swingGlow.rotation.z += dt * (attackSide * 5.0);
    for (const hand of hands) {
      const side = hand.userData.side;
      for (const finger of hand.userData.fingers) {
        const curl = finger.userData.bend + (flags.fireHeld ? 0.16 : 0) + (t < 1 ? envelope * 0.18 : 0);
        finger.userData.joints[0].rotation.x = -curl;
        finger.userData.joints[1].rotation.x = curl * 0.72;
        finger.userData.joints[2].rotation.x = curl * 0.45;
        finger.rotation.y = side * -0.1;
      }
    }
  }

  function dispose() {
    camera.remove(rig);
    rig.traverse(node => {
      if (node.geometry) node.geometry.dispose();
      if (node.material) {
        if (Array.isArray(node.material)) node.material.forEach(material => material.dispose());
        else node.material.dispose();
      }
    });
  }

  return { rig, left, right, update, attack, dispose };
}
