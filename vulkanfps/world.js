import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const TAU = Math.PI * 2;
const MAPS = {
  caldera: { title: "CRATERA RUBRA", fog: 0x9abfd4, floor: 0x302b30, lava: 0xff4a16 },
  forge: { title: "FORNALHA 09", fog: 0x181018, floor: 0x26232d, lava: 0xff7c25 },
  obsidian: { title: "CÂNION OBSIDIANA", fog: 0x0b1420, floor: 0x20242c, lava: 0x3cbce5 },
};

function seeded(seed) {
  let value = seed >>> 0;
  return () => { value = (value * 1664525 + 1013904223) >>> 0; return value / 4294967296; };
}

function noiseTexture(seed = 31, size = 256) {
  const random = seeded(seed);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { alpha: false });
  const image = context.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = 80 + Math.floor(random() * 150);
    image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
    image.data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  return texture;
}

function createLavaMaterial(color) {
  const vertexShader = [
    "varying vec2 vUv;",
    "void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
  ].join("\n");
  const fragmentShader = [
    "uniform float uTime;",
    "uniform vec3 uColor;",
    "uniform vec3 uAccent;",
    "varying vec2 vUv;",
    "float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }",
    "float noise(vec2 p){",
    "  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);",
    "  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);",
    "}",
    "void main(){",
    "  vec2 p=vUv*vec2(14.0,3.5);",
    "  float a=noise(p+vec2(uTime*0.35,sin(p.y+uTime)*0.3));",
    "  float b=noise(p*2.2+vec2(-uTime*0.25,uTime*0.1));",
    "  float heat=smoothstep(0.28,0.82,a*0.62+b*0.48);",
    "  vec3 color=mix(uColor*0.20,mix(uColor*1.4,uAccent,heat),heat);",
    "  color*=0.9+0.1*sin(uTime*2.0+vUv.x*9.0);",
    "  gl_FragColor=vec4(color,1.0);",
    "  #include <tonemapping_fragment>",
    "  #include <colorspace_fragment>",
    "}",
  ].join("\n");
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uAccent: { value: new THREE.Color(0xffe2a0) } },
    vertexShader, fragmentShader,
  });
}

function basaltMaterial() {
  const loader = new THREE.TextureLoader();
  const texture = (file, colorSpace = THREE.NoColorSpace) => {
    const map = loader.load(new URL("./assets/textures/volcanic_rock_tiles/" + file, import.meta.url).href,
      undefined, undefined, error => console.warn("[VulkanFPS] PBR texture fallback:", file, error));
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(5, 5);
    map.anisotropy = 8;
    map.colorSpace = colorSpace;
    return map;
  };
  const packed = texture("volcanic_rock_tiles_arm_1k.jpg");
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.12,
    map: texture("volcanic_rock_tiles_diff_1k.jpg", THREE.SRGBColorSpace),
    normalMap: texture("volcanic_rock_tiles_nor_gl_1k.jpg"),
    roughnessMap: packed,
    metalnessMap: packed,
    bumpMap: noiseTexture(139),
    bumpScale: 0.025,
  });
  material.normalScale.set(0.78, 0.78);
  return material;
}

function addTube(scene, points, radius, material, segments = 40) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 7, false), material);
  mesh.castShadow = false;
  scene.add(mesh);
  return mesh;
}

function addPillar(scene, x, z, height, basalt, metal, glow, obstacles, phase) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = phase;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.3, 1.15, 9), basalt);
  base.position.y = 0.58;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.34, height, 9, 3), basalt);
  shaft.position.y = 1.05 + height * 0.5;
  shaft.rotation.y = 0.18;
  const crown = new THREE.Mesh(new THREE.ConeGeometry(1.52, 2.35, 7), metal);
  crown.position.y = height + 2.4;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.085, 8, 40), glow);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = height * 0.68;
  const rune = new THREE.Mesh(new THREE.BoxGeometry(0.1, height * 0.48, 0.08), glow);
  rune.position.set(0, height * 0.42, 1.03);
  for (const mesh of [base, shaft, crown, ring, rune]) {
    mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  }
  scene.add(group);
  obstacles.push({ x, z, radius: 1.65 });
  return group;
}

function createForge(scene, basalt, gold, lava) {
  const core = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 6.7, 1.8, 12), basalt);
  plinth.position.y = -0.15;
  core.add(plinth);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * TAU + Math.PI / 4;
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.1, 7.5, 7), gold);
    pylon.position.set(Math.cos(angle) * 3.8, 3.8, Math.sin(angle) * 3.8);
    pylon.rotation.z = Math.cos(angle) * -0.16;
    pylon.rotation.x = Math.sin(angle) * 0.16;
    core.add(pylon);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.24, 14, 100), lava);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 5.7;
  core.add(ring);
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.55, 2),
    new THREE.MeshPhysicalMaterial({ color: 0xff6b25, emissive: 0xff3b08, emissiveIntensity: 2.1, metalness: 0.18, roughness: 0.16, clearcoat: 1 }),
  );
  crystal.position.y = 5.4;
  core.add(crystal);
  scene.add(core);
  return { group: core, crystal };
}

function createSky(scene, theme) {
  const vertexShader = [
    "varying vec3 vWorld;",
    "void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vWorld=normalize(wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }",
  ].join("\n");
  const fragmentShader = [
    "uniform vec3 uTop; uniform vec3 uHorizon; varying vec3 vWorld;",
    "void main(){",
    "  float h=smoothstep(-0.32,0.46,vWorld.y);",
    "  vec3 color=mix(uHorizon,uTop,h);",
    "  float band=pow(max(0.0,1.0-abs(vWorld.y+0.08)*7.0),5.0);",
    "  color+=vec3(0.22,0.045,0.018)*band;",
    "  gl_FragColor=vec4(color,1.0);",
    "}",
  ].join("\n");
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color(theme === "obsidian" ? 0x07131e : theme === "caldera" ? 0x83cff5 : 0x26171d) },
      uHorizon: { value: new THREE.Color(theme === "obsidian" ? 0x134253 : theme === "caldera" ? 0xa6c9d9 : 0x70402f) },
    },
    vertexShader, fragmentShader,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 18), material);
  scene.add(sky);
  return sky;
}

function createCinders(scene) {
  const count = 360;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const random = seeded(1111);
  for (let i = 0; i < count; i++) {
    const angle = random() * TAU;
    const radius = 8 + random() * 54;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = 1.2 + random() * 34;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    speeds[i] = 0.35 + random() * 1.1;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    color: 0xff8d49, size: 0.16, sizeAttenuation: true, transparent: true,
    opacity: 0.84, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  scene.add(points);
  return { points, speeds, count };
}

function createSpire(scene, x, z, scale, basalt, metal, glow, seed) {
  const random = seeded(seed);
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  for (let i = 0; i < 6; i++) {
    const height = (4.8 + random() * 9.5) * scale;
    const radius = (0.9 + random() * 1.1) * scale;
    const rock = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 7 + Math.floor(random() * 3), 2), i % 3 === 0 ? metal : basalt);
    const angle = random() * TAU;
    rock.position.set(Math.cos(angle) * scale * 2.4, height * 0.5, Math.sin(angle) * scale * 2.4);
    rock.rotation.z = (random() - 0.5) * 0.3;
    rock.rotation.x = (random() - 0.5) * 0.2;
    rock.castShadow = true;
    group.add(rock);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(scale * 1.7, 0.055 * scale, 6, 48), glow);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.5;
  group.add(ring);
  scene.add(group);
  return group;
}

function createFloor(scene, theme, basalt, lava) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(29, 33, 2.2, 128, 2), basalt);
  base.position.y = -1.15;
  base.receiveShadow = base.castShadow = true;
  scene.add(base);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(29, 128),
    (() => {
      const material = basalt.clone();
      material.color.set(theme === "obsidian" ? 0x87939a : 0x858084);
      material.roughness = 0.96;
      material.metalness = 0.06;
      material.bumpMap = noiseTexture(202);
      material.bumpScale = 0.035;
      return material;
    })(),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.045;
  floor.receiveShadow = true;
  scene.add(floor);
  const outer = new THREE.Mesh(new THREE.TorusGeometry(31.5, 2.3, 10, 128), lava);
  outer.rotation.x = Math.PI / 2;
  outer.position.y = -0.34;
  scene.add(outer);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(27.7, 0.11, 8, 128), lava);
  inner.rotation.x = Math.PI / 2;
  inner.position.y = 0.015;
  scene.add(inner);
  const trim = new THREE.Mesh(
    new THREE.TorusGeometry(29.3, 0.32, 10, 128),
    new THREE.MeshStandardMaterial({ color: 0x55414a, metalness: 0.82, roughness: 0.28 }),
  );
  trim.rotation.x = Math.PI / 2;
  trim.position.y = -0.15;
  scene.add(trim);
}

function createArenaDetails(scene, theme, basalt, metal, glow) {
  const random = seeded(theme === "forge" ? 72 : theme === "obsidian" ? 99 : 35);
  const rockGeometry = new THREE.DodecahedronGeometry(1, 1);
  const instanced = new THREE.InstancedMesh(rockGeometry, basalt, 140);
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3(), position = new THREE.Vector3();
  for (let i = 0; i < 140; i++) {
    const angle = random() * TAU;
    const radius = 31 + random() * 17;
    const size = 0.9 + random() * 2.5;
    position.set(Math.cos(angle) * radius, size * 0.38 - 0.2, Math.sin(angle) * radius);
    rotation.setFromEuler(new THREE.Euler(random() * 2, random() * 2, random() * 2));
    scale.set(size * (0.7 + random() * 0.7), size, size * (0.7 + random() * 0.7));
    matrix.compose(position, rotation, scale);
    instanced.setMatrixAt(i, matrix);
  }
  instanced.castShadow = instanced.receiveShadow = true;
  scene.add(instanced);

  const rubble = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 1), metal, 220);
  for (let i = 0; i < 220; i++) {
    const angle = random() * TAU;
    const radius = 6 + random() * 23;
    const size = 0.3 + random() * 0.9;
    position.set(Math.cos(angle) * radius, size * 0.22, Math.sin(angle) * radius);
    rotation.setFromEuler(new THREE.Euler(random() * 2, random() * 2, random() * 2));
    scale.set(size * (0.6 + random()), size * 0.45, size);
    matrix.compose(position, rotation, scale);
    rubble.setMatrixAt(i, matrix);
  }
  rubble.castShadow = rubble.receiveShadow = true;
  scene.add(rubble);

  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * TAU + 0.15;
    const radius = 22.8 + (i % 2) * 1.5;
    createSpire(scene, Math.cos(angle) * radius, Math.sin(angle) * radius, 0.8 + random() * 0.55, basalt, metal, glow, i + 502);
  }

  const crack = new THREE.MeshBasicMaterial({
    color: theme === "obsidian" ? 0x35b9df : 0xff5d24,
    transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < 18; i++) {
    const angle = random() * TAU;
    const start = 3 + random() * 18;
    const end = start + 3 + random() * 7;
    const mid = angle + (random() - 0.5) * 0.34;
    addTube(scene, [
      [Math.cos(angle) * start, 0.035, Math.sin(angle) * start],
      [Math.cos(mid) * (start + end) * 0.5, 0.04, Math.sin(mid) * (start + end) * 0.5],
      [Math.cos(angle + (random() - 0.5) * 0.28) * end, 0.03, Math.sin(angle + (random() - 0.5) * 0.28) * end],
    ], 0.035 + random() * 0.035, crack, 20);
  }
}

function addPbrBoulders(scene, obstacles) {
  const loader = new GLTFLoader();
  const url = new URL("./assets/models/boulder_01/boulder_01_1k.gltf", import.meta.url).href;
  loader.load(url, gltf => {
    const template = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(template);
    const size = bounds.getSize(new THREE.Vector3());
    const random = seeded(3011);
    const count = 8;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * TAU + 0.18;
      const radius = 25.0 + (i % 2) * 1.15;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const scale = 0.82 + random() * 0.42;
      const rock = template.clone(true);
      rock.scale.setScalar(scale);
      rock.position.set(x, -bounds.min.y * scale, z);
      rock.rotation.y = random() * TAU;
      rock.traverse(node => {
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      scene.add(rock);
      obstacles.push({ x, z, radius: Math.max(size.x, size.z) * scale * 0.34 });
    }
    console.info("[VulkanFPS] loaded", count, "PBR arena boulders");
  }, undefined, error => console.warn("[VulkanFPS] boulder GLTF unavailable", error));
}

function avatarMaterials(team) {
  const glowColor = team === "blue" ? 0x70dfff : team === "gold" ? 0xffd18a : 0xff6a2b;
  return {
    alloy: new THREE.MeshPhysicalMaterial({ color: 0x282c35, metalness: 0.88, roughness: 0.3, clearcoat: 0.72, clearcoatRoughness: 0.22 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0e1117, metalness: 0.58, roughness: 0.72 }),
    ceramic: new THREE.MeshPhysicalMaterial({ color: 0xb4a6a0, metalness: 0.38, roughness: 0.36, clearcoat: 0.85 }),
    glow: new THREE.MeshStandardMaterial({ color: glowColor, emissive: glowColor, emissiveIntensity: 2.6, metalness: 0.3, roughness: 0.27 }),
    visor: new THREE.MeshPhysicalMaterial({ color: 0x1e1317, emissive: 0x8b240d, emissiveIntensity: 0.5, metalness: 0.72, roughness: 0.12, clearcoat: 1 }),
  };
}

export function createAvatar(THREERef, name = "PYREBOUND", team = "red") {
  const mats = avatarMaterials(team);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  function part(geometry, material, position, scale = [1, 1, 1], parent = body) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  part(new THREE.CapsuleGeometry(0.39, 0.74, 6, 12), mats.dark, [0, 1.2, 0], [1, 1, 0.78]);
  part(new THREE.SphereGeometry(0.47, 24, 18), mats.alloy, [0, 1.58, 0], [1.1, 0.78, 0.82]);
  part(new THREE.SphereGeometry(0.34, 20, 14), mats.ceramic, [0, 1.91, 0], [1, 0.23, 0.92]);
  part(new THREE.BoxGeometry(0.36, 0.08, 0.1), mats.glow, [0, 1.88, 0.385], [1, 1, 0.7]);
  part(new THREE.SphereGeometry(0.36, 18, 14), mats.visor, [0, 1.45, 0.37], [0.74, 0.76, 0.16]);
  part(new THREE.TorusGeometry(0.105, 0.026, 7, 24), mats.glow, [0, 1.45, 0.51], [1, 1, 0.55]);
  part(new THREE.SphereGeometry(0.072, 16, 12), mats.glow, [0, 1.45, 0.53], [1, 1, 0.55]);
  const head = new THREE.Group();
  head.position.y = 2.18;
  body.add(head);
  part(new THREE.SphereGeometry(0.43, 22, 16), mats.alloy, [0, 0.07, 0], [0.88, 0.95, 0.8], head);
  part(new THREE.SphereGeometry(0.34, 20, 14), mats.dark, [0, 0.10, 0.22], [1, 0.66, 0.72], head);
  part(new THREE.SphereGeometry(0.24, 18, 12), mats.visor, [0, 0.10, 0.42], [1.18, 0.34, 0.18], head);
  part(new THREE.BoxGeometry(0.36, 0.035, 0.08), mats.glow, [0, 0.11, 0.58], [1, 1, 0.7], head);
  root.userData.head = head;

  root.userData.arms = [];
  root.userData.legs = [];
  for (const side of [-1, 1]) {
    const shoulder = part(new THREE.SphereGeometry(0.3, 18, 14), mats.ceramic, [side * 0.56, 1.78, 0], [1, 0.76, 0.95]);
    shoulder.rotation.z = side * -0.24;
    part(new THREE.SphereGeometry(0.21, 16, 12), mats.alloy, [side * 0.63, 1.8, 0.1], [1, 0.72, 1]);
    part(new THREE.BoxGeometry(0.08, 0.34, 0.09), mats.glow, [side * 0.56, 1.8, 0.27], [1, 1, 0.6]);

    const arm = new THREE.Group();
    arm.position.set(side * 0.67, 1.55, 0.02);
    body.add(arm);
    part(new THREE.CapsuleGeometry(0.13, 0.44, 4, 10), mats.dark, [0, -0.23, 0], [1, 1, 0.95], arm);
    part(new THREE.SphereGeometry(0.17, 16, 12), mats.alloy, [0, -0.46, 0.04], [0.88, 1, 0.9], arm);
    part(new THREE.CapsuleGeometry(0.105, 0.36, 4, 10), mats.ceramic, [0, -0.68, 0.02], [1, 1, 0.86], arm);
    part(new THREE.SphereGeometry(0.12, 14, 10), mats.dark, [0, -0.91, 0.04], [1.05, 0.7, 1], arm);
    part(new THREE.SphereGeometry(0.13, 14, 10), mats.alloy, [0, -1.04, 0.11], [1, 0.9, 0.68], arm);
    // Articulated finger rig: each digit is a three-joint Bone chain.
    const palm = part(new THREE.BoxGeometry(0.23, 0.13, 0.095), mats.alloy, [0, -1.055, 0.16], [1, 1, 1], arm);
    palm.rotation.x = -0.12;
    const fingers = [];
    function addDigit(x, length, thumb = false) {
      const rootBone = new THREE.Bone();
      rootBone.position.set(x, -1.075, 0.19);
      if (thumb) {
        rootBone.position.set(side * 0.105, -1.02, 0.15);
        rootBone.rotation.z = side * -0.7;
        rootBone.rotation.x = -0.16;
      }
      arm.add(rootBone);
      const middleBone = new THREE.Bone();
      middleBone.position.y = -length * 0.48;
      rootBone.add(middleBone);
      const tipBone = new THREE.Bone();
      tipBone.position.y = -length * 0.38;
      middleBone.add(tipBone);
      const radius = thumb ? 0.027 : 0.022;
      const segment = new THREE.CapsuleGeometry(radius, length * 0.35, 3, 7);
      const segment2 = new THREE.CapsuleGeometry(radius * 0.9, length * 0.28, 3, 7);
      const segment3 = new THREE.CapsuleGeometry(radius * 0.78, length * 0.18, 3, 7);
      const a = new THREE.Mesh(segment, mats.ceramic);
      a.position.y = -length * 0.22;
      rootBone.add(a);
      const b = new THREE.Mesh(segment2, mats.dark);
      b.position.y = -length * 0.16;
      middleBone.add(b);
      const c = new THREE.Mesh(segment3, mats.ceramic);
      c.position.y = -length * 0.11;
      tipBone.add(c);
      for (const mesh of [a, b, c]) { mesh.castShadow = true; mesh.receiveShadow = true; }
      fingers.push({ bones: [rootBone, middleBone, tipBone], bend: thumb ? 0.5 : 0.28 + Math.abs(x) * 0.6 });
    }
    for (let finger = 0; finger < 4; finger++) addDigit((finger - 1.5) * 0.055, 0.2 - Math.abs(finger - 1.5) * 0.018);
    addDigit(side * 0.14, 0.15, true);
    arm.userData.fingers = fingers;
    arm.userData.side = side;
    root.userData.arms.push(arm);

    const leg = new THREE.Group();
    leg.position.set(side * 0.2, 0.75, 0);
    body.add(leg);
    part(new THREE.CapsuleGeometry(0.17, 0.45, 5, 10), mats.alloy, [0, -0.22, 0], [1, 1, 0.95], leg);
    part(new THREE.CylinderGeometry(0.12, 0.15, 0.13, 9), mats.glow, [0, -0.47, 0.02], [1, 1, 1], leg);
    part(new THREE.CapsuleGeometry(0.13, 0.38, 5, 10), mats.dark, [0, -0.72, 0], [1, 1, 0.92], leg);
    part(new THREE.SphereGeometry(0.18, 16, 12), mats.ceramic, [0, -0.99, 0.13], [1.05, 0.56, 1.55], leg);
    leg.userData.side = side;
    root.userData.legs.push(leg);
  }
  part(new THREE.CylinderGeometry(0.27, 0.37, 0.2, 10), mats.dark, [0, 0.89, 0]);
  part(new THREE.TorusGeometry(0.34, 0.045, 8, 24), mats.glow, [0, 0.96, 0]);
  root.userData.name = name;
  root.userData.animTime = 0;
  let triangleCount = 0;
  root.traverse(node => {
    const geometry = node.geometry;
    if (!geometry) return;
    const position = geometry.attributes.position;
    if (!position) return;
    triangleCount += geometry.index ? geometry.index.count / 3 : position.count / 3;
  });
  root.userData.triangleCount = Math.floor(triangleCount);
  return root;
}

export function createOperatorPreview(canvas) {
  if (!canvas) return { setCharacter() {}, dispose() {} };
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight), false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, canvas.clientWidth / Math.max(1, canvas.clientHeight), 0.1, 40);
  camera.position.set(3.2, 2.45, 5.7);
  camera.lookAt(0, 1.35, 0);
  scene.add(new THREE.HemisphereLight(0xb4c9df, 0x25100c, 2.2));
  const key = new THREE.DirectionalLight(0xffc08b, 3.4);
  key.position.set(-3, 6, 4);
  scene.add(key);
  const rim = new THREE.PointLight(0xff4e21, 36, 9);
  rim.position.set(1.7, 1.2, -1.6);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.48, 0.16, 48), new THREE.MeshStandardMaterial({ color: 0x252129, metalness: 0.75, roughness: 0.35 }));
  floor.position.y = -0.08;
  scene.add(floor);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.035, 8, 64), new THREE.MeshStandardMaterial({ color: 0xf05c32, emissive: 0xff3b17, emissiveIntensity: 2.5, metalness: 0.4, roughness: 0.22 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.015;
  scene.add(ring);
  let avatar = null;
  let current = "pyrebound";
  const characterLabel = {
    pyrebound: ["PYREBOUND", "OS FORJADOS · RELÍQUIA DE MAGMA", "red"],
    "ashen-guard": ["ASHEN GUARD", "GUARDIÕES DA FORJA · SENTINELA", "gold"],
    "obsidian-choir": ["OBSIDIAN CHOIR", "OS EXILADOS · VOZES DO VIDRO", "blue"],
  };
  function setCharacter(id) {
    current = characterLabel[id] ? id : "pyrebound";
    if (avatar) scene.remove(avatar);
    avatar = createAvatar(THREE, characterLabel[current][0], characterLabel[current][2]);
    avatar.position.y = 0;
    scene.add(avatar);
    const name = document.getElementById("operator-preview-name");
    const faction = document.getElementById("operator-preview-faction");
    if (name) name.textContent = characterLabel[current][0];
    if (faction) faction.textContent = characterLabel[current][1];
  }
  setCharacter(current);
  let frameId = 0, last = performance.now(), time = 0, alive = true;
  function resize() {
    if (!alive) return;
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  window.addEventListener("resize", resize);
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    if (avatar) {
      avatar.rotation.y = Math.sin(time * 0.34) * 0.23 + 0.18;
      avatar.position.y = Math.sin(time * 1.5) * 0.025;
      for (const arm of avatar.userData.arms || []) {
        arm.rotation.x = Math.sin(time * 1.3 + arm.userData.side) * 0.045;
        for (const finger of arm.userData.fingers || []) {
          const curl = finger.bend + Math.sin(time * 1.8 + arm.userData.side) * 0.035;
          finger.bones[0].rotation.z = -curl * 0.45;
          finger.bones[1].rotation.z = curl * 0.75;
          finger.bones[2].rotation.z = curl * 0.42;
        }
      }
    }
    ring.rotation.z += dt * 0.3;
    if (canvas.offsetParent) renderer.render(scene, camera);
    frameId = requestAnimationFrame(frame);
  }
  frameId = requestAnimationFrame(frame);
  return {
    setCharacter,
    dispose() {
      alive = false;
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      scene.traverse(node => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          const list = Array.isArray(node.material) ? node.material : [node.material];
          list.forEach(material => material.dispose());
        }
      });
      renderer.dispose();
    },
  };
}

export function createWorld(canvas, mapId = "caldera") {
  const theme = MAPS[mapId] ? mapId : "caldera";
  const cfg = MAPS[theme];
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: window.devicePixelRatio < 2,
    alpha: false,
    powerPreference: "high-performance",
    stencil: false,
    depth: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(cfg.fog);
  scene.fog = new THREE.FogExp2(cfg.fog, 0.0135);
  const camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.08, 210);
  camera.rotation.order = "YXZ";
  scene.add(camera);

  const basalt = basaltMaterial();
  const metal = new THREE.MeshPhysicalMaterial({ color: 0x34303a, metalness: 0.93, roughness: 0.28, clearcoat: 0.82, clearcoatRoughness: 0.19 });
  const gold = new THREE.MeshStandardMaterial({ color: 0x96724c, metalness: 0.9, roughness: 0.27 });
  const glow = new THREE.MeshStandardMaterial({ color: cfg.lava, emissive: cfg.lava, emissiveIntensity: 2.2, metalness: 0.2, roughness: 0.25 });
  const lava = createLavaMaterial(cfg.lava);

  scene.add(new THREE.HemisphereLight(theme === "caldera" ? 0xb7e2f7 : 0x8b9ab0, 0x34251f, theme === "caldera" ? 1.85 : 1.45));
  const key = new THREE.DirectionalLight(theme === "caldera" ? 0xffd8b2 : 0xffc7a0, theme === "caldera" ? 3.8 : 3.2);
  key.position.set(-23, 38, -12);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -42;
  key.shadow.camera.right = 42;
  key.shadow.camera.top = 42;
  key.shadow.camera.bottom = -42;
  key.shadow.bias = -0.00025;
  scene.add(key);
  const rim = new THREE.DirectionalLight(theme === "obsidian" ? 0x6dcfff : 0xff5b2f, 2.0);
  rim.position.set(21, 13, 28);
  scene.add(rim);
  const ambientGlow = new THREE.PointLight(cfg.lava, 44, 88, 1.8);
  ambientGlow.position.set(0, -0.4, 0);
  scene.add(ambientGlow);

  const obstacles = [];
  createFloor(scene, theme, basalt, lava);
  createArenaDetails(scene, theme, basalt, metal, glow);
  addPbrBoulders(scene, obstacles);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * TAU + Math.PI / 8;
    const radius = 19.5;
    addPillar(scene, Math.cos(angle) * radius, Math.sin(angle) * radius, 5.8 + (i % 3) * 1.45, basalt, metal, glow, obstacles, angle);
  }
  const forge = createForge(scene, basalt, gold, lava);
  createSky(scene, theme);
  const cinders = createCinders(scene);
  const avatars = new Map();

  const spawn = new THREE.Vector3(-13.5, 0, 3.5);
  function resolveMotion(position, delta, capsule = {}) {
    const radius = 27.3;
    const desired = { x: position.x + delta.x, y: position.y + delta.y, z: position.z + delta.z };
    let dx = desired.x, dz = desired.z;
    const length = Math.hypot(dx, dz);
    if (length > radius) { const scale = radius / length; dx *= scale; dz *= scale; }
    const playerRadius = capsule.sliding ? 0.42 : capsule.crouched ? 0.46 : 0.52;
    for (const obstacle of obstacles) {
      const testX = dx - obstacle.x, testZ = dz - obstacle.z;
      const minDistance = obstacle.radius + playerRadius;
      const dist = Math.hypot(testX, testZ);
      if (dist < minDistance && dist > 0.0001) {
        const scale = minDistance / dist;
        const pushedX = obstacle.x + testX * scale, pushedZ = obstacle.z + testZ * scale;
        const tryX = Math.hypot(pushedX - position.x, dz - position.z);
        const tryZ = Math.hypot(dx - position.x, pushedZ - position.z);
        if (tryX >= tryZ) dx = pushedX; else dz = pushedZ;
      }
    }
    return { x: dx, y: Math.max(0, desired.y), z: dz, grounded: desired.y <= 0, hitCeiling: false };
  }

  function setCamera(state) {
    camera.position.set(state.x, 1.64 + state.y, state.z);
    camera.rotation.set(state.pitch || 0, state.yaw || 0, 0, "YXZ");
  }

  function addRemote(id, name, team) {
    if (avatars.has(id)) return avatars.get(id);
    const avatar = createAvatar(THREE, name, team);
    scene.add(avatar);
    avatar.userData.target = new THREE.Vector3();
    avatar.userData.targetYaw = 0;
    avatars.set(id, avatar);
    return avatar;
  }

  function updateRemote(players, selfId, dt) {
    const keep = new Set();
    for (const player of players || []) {
      if (!player || player.id === selfId) continue;
      keep.add(player.id);
      const avatar = addRemote(player.id, player.name, player.team);
      avatar.userData.target.set(player.x, player.y, player.z);
      avatar.userData.targetYaw = player.yaw || 0;
      avatar.visible = player.alive !== false;
      avatar.position.lerp(avatar.userData.target, 1 - Math.exp(-dt * 12));
      const turn = Math.atan2(Math.sin(avatar.userData.targetYaw - avatar.rotation.y), Math.cos(avatar.userData.targetYaw - avatar.rotation.y));
      avatar.rotation.y += turn * Math.min(1, dt * 12);
      avatar.userData.animTime += dt * (Math.hypot(avatar.userData.target.x - avatar.position.x, avatar.userData.target.z - avatar.position.z) > 0.06 ? 8 : 1.5);
      for (const leg of avatar.userData.legs || []) leg.rotation.x = Math.sin(avatar.userData.animTime + leg.userData.side * Math.PI) * 0.32;
      for (const arm of avatar.userData.arms || []) {
        arm.rotation.x = Math.sin(avatar.userData.animTime + Math.PI) * 0.12;
        for (const finger of arm.userData.fingers || []) {
          const curl = finger.bend + Math.sin(avatar.userData.animTime * 0.8 + arm.userData.side) * 0.035;
          finger.bones[0].rotation.z = -curl * 0.45;
          finger.bones[1].rotation.z = curl * 0.75;
          finger.bones[2].rotation.z = curl * 0.42;
        }
      }
    }
    for (const [id, avatar] of avatars) {
      if (!keep.has(id)) { scene.remove(avatar); avatars.delete(id); }
    }
  }

  function render(now, dt) {
    lava.uniforms.uTime.value = now;
    forge.crystal.rotation.y += dt * 0.34;
    forge.crystal.rotation.x = Math.sin(now * 0.6) * 0.12;
    const attr = cinders.points.geometry.attributes.position;
    for (let i = 0; i < cinders.count; i++) {
      const y = attr.array[i * 3 + 1] + cinders.speeds[i] * dt;
      attr.array[i * 3 + 1] = y > 34 ? 0.8 : y;
    }
    attr.needsUpdate = true;
    cinders.points.rotation.y = Math.sin(now * 0.06) * 0.07;
    renderer.render(scene, camera);
  }

  function resize() {
    const width = Math.max(1, window.innerWidth), height = Math.max(1, window.innerHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height, false);
  }
  window.addEventListener("resize", resize);
  return {
    scene, camera, renderer, obstacles, spawn, resolveMotion, setCamera, addRemote, updateRemote, render, resize,
    dispose() {
      window.removeEventListener("resize", resize);
      scene.traverse(node => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          for (const material of materials) {
            for (const value of Object.values(material)) {
              if (value && value.isTexture) value.dispose();
            }
            material.dispose();
          }
        }
      });
      renderer.dispose();
      avatars.clear();
    },
  };
}