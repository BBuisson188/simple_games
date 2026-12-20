import * as THREE from "three";
import { createCombatView, fireTexture } from "./combat-view.js";
import { createHoth } from "./hoth.js";
import { createJediFighter } from "./jedi-view.js";
import { mergeVertices } from "./vendor/utils/BufferGeometryUtils.js";
import { CHARGE_TIME, FIGHTER_POOL, FLEET_FIGHTER_POOL, TRENCH_FIGHTER_POOL } from "./patrol.js";
import { createCarrierView } from "./carrier-view.js";
import { createFighterFleet } from "./fighter-view.js";
import { createFighterJumps } from "./jump-view.js";
import { createRebelFighter } from "./rebel-view.js";
import { createFalcon, createFalconDrive } from "./falcon-view.js";
import { createFleetBattle, createShipBreakup, createVerdantPlanet } from "./level-view.js";
import { createTrench } from "./trench.js";
import { createFighterWreck } from "./fighter-wreck.js";

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function createSky(scene, hasPlanet) {
  const group = new THREE.Group();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2900, 28, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 direction;
      void main() {
        vec3 ray = normalize(direction);
        float ribbon = abs(dot(ray, normalize(vec3(-.24, .87, .43))));
        float width = exp(-13.0 * ribbon * ribbon);
        float filaments = .56 + .16 * sin(19.0 * ray.x + 11.0 * ray.y)
          + .13 * sin(33.0 * ray.z - 13.0 * ray.x + 3.0 * sin(8.0 * ray.y));
        float glow = pow(max(0.0, dot(ray, normalize(vec3(-.49, .38, -.76)))), 9.0);
        vec3 night = vec3(.003, .006, .016);
        vec3 blue = vec3(.012, .047, .078);
        vec3 violet = vec3(.038, .019, .067);
        vec3 cloud = mix(blue, violet, smoothstep(-.8, .55, ray.x));
        gl_FragColor = vec4(night + cloud * width * filaments + vec3(.004, .018, .023) * glow, 1.0);
        #include <colorspace_fragment>
      }
    `
  }));
  sky.renderOrder = -10;
  group.add(sky);
  const random = seededRandom(713);
  for (const [count, size, opacity] of [[1150, 1.20, 0.73], [220, 1.89, 0.93], [60, 2.8, 1.0]]) {
    const points = [];
    const colors = [];
    for (let i = 0; i < count; i++) {
      const height = random() * 2 - 1;
      const turn = random() * Math.PI * 2;
      const r = Math.sqrt(1 - height * height) * 2650;
      points.push(r * Math.cos(turn), height * 2650, r * Math.sin(turn));
      const blue = random();
      colors.push(0.69 + 0.29 * blue, 0.76 + 0.2 * blue, 1 - 0.18 * (1 - blue));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const stars = new THREE.PointsMaterial({
      size, sizeAttenuation: false, transparent: true, opacity, vertexColors: true, depthWrite: false, toneMapped: false, fog: false
    });
    // The orbit backdrop writes a fixed depth. Off-axis stars on a sphere
    // would otherwise be nearer than the planet and shine through the land.
    if (hasPlanet) stars.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\ngl_Position.z = .99999 * gl_Position.w;");
    };
    group.add(new THREE.Points(geometry, stars));
  }
  scene.add(group);
  return group;
}

// Bake a seamless height field once. RG stores slopes for moving highlights,
// B stores dusty cavities and exposed ridges. All eight rock batches share it.
function regolith() {
  const size = 256, random = seededRandom(4653);
  const field = new Float32Array(size * size);
  const index = (x, y) => (x & 255) + (y & 255) * size;
  for (let step = 32; step >= 1; step /= 2) {
    const width = size / step;
    const grid = Float32Array.from({ length: width * width }, () => random() - .5);
    const sample = (x, y) => grid[(x % width) + (y % width) * width];
    const amplitude = step ** .62;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = Math.floor(x / step), j = Math.floor(y / step);
      const fx = x / step - i, fy = y / step - j;
      const a = sample(i,j)*(1-fx) + sample(i+1,j)*fx;
      const b = sample(i,j+1)*(1-fx) + sample(i+1,j+1)*fx;
      field[index(x,y)] += (a*(1-fy) + b*fy) * amplitude;
    }
  }
  for (let i = 0; i < 105; i++) {
    const cx = Math.floor(random()*size), cy = Math.floor(random()*size);
    const radius = 2 + Math.floor(23 * random() ** 4);
    const edge = Math.ceil(radius*1.3);
    for (let y = -edge; y <= edge; y++) for (let x = -edge; x <= edge; x++) {
      const k = index(cx+x,cy+y);
      const r = Math.sqrt(x*x + y*y) / radius + field[k] * .014;
      const rim = Math.max(0, 1 - Math.abs(r - .93) * 4.2);
      field[k] += radius * (.125 * rim - .32 * Math.max(0, .82 - r*r));
    }
  }
  const data = new Uint8ClampedArray(field.length * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = index(x,y);
    const l = field[index(x-1,y)], r = field[index(x+1,y)];
    const t = field[index(x,y-1)], b = field[index(x,y+1)];
    data[k*4] = 128 + 46 * (l-r);
    data[k*4+1] = 128 + 46 * (t-b);
    data[k*4+2] = 127 + field[k]*12 + (4*field[k]-l-r-t-b)*18;
    data[k*4+3] = 255;
  }
  const tile = new THREE.DataTexture(new Uint8Array(data.buffer), size, size);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.generateMipmaps = true;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.magFilter = THREE.LinearFilter;
  tile.needsUpdate = true;
  return tile;
}

export function createRocks(scene) {
  const random = seededRandom(93087);
  const rocks = [];
  const clusters = [];
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: regolith(), roughness: .88, metalness: .13 });
  material.onBeforeCompile = (shader) => {
    const varyings = "varying vec3 rockUV, blend; varying mat3 axes;\n";
    shader.vertexShader = varyings + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      rockUV = position * .92;
      blend = normal * normal;
      // Uniform instance scale: keep the relief in object space as rocks spin.
      axes = mat3(modelViewMatrix) * mat3(instanceMatrix) / length(instanceMatrix[0].xyz);`);
    shader.fragmentShader = varyings + shader.fragmentShader
      .replace("#include <map_fragment>", `
        vec3 xRock = texture2D(map, rockUV.yz).rgb;
        vec3 yRock = texture2D(map, rockUV.zx).rgb;
        vec3 zRock = texture2D(map, rockUV.xy).rgb;
        vec3 w = blend * blend;
        w /= max(.001, w.x + w.y + w.z);
        float relief = dot(w, vec3(xRock.b, yRock.b, zRock.b));
        diffuseColor.rgb *= .32 + 1.37 * relief;
      `)
      .replace("#include <normal_fragment_maps>", `
        vec3 slope = vec3(0.,xRock.rg-.502)*w.x + vec3(yRock.g-.502,0.,yRock.r-.502)*w.y
          + vec3(zRock.rg-.502,0.)*w.z;
        normal = normalize(normal + axes * slope * 1.7);
      `);
  };
  for (let batch = 0; batch < 8; batch++) {
    const type = batch % 4;
    const base = new THREE.IcosahedronGeometry(1, batch >= 4 ? 2 : type < 2 ? 6 : 4);
    base.deleteAttribute("normal");
    base.deleteAttribute("uv");
    const geometry = mergeVertices(base);
    base.dispose();
    const p = geometry.getAttribute("position");
    const colors = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const crest = Math.sin(x * 8 + y * 12 + type) * Math.cos(z * 9 + type * 2);
      const broken = Math.cos((x + z) * 19 - y * 7 + type) * 0.045;
      const dent = Math.sin(x * 5 - z * 6 + type * 2) * 0.17 + crest * 0.11 + broken;
      p.setXYZ(i, x * (1 + dent), y * (0.83 + dent), z * (0.95 + dent * 1.4));
      const tint = .148 + .047*crest + .037*Math.sin(x*25 + y*17 - z*20) + dent*.11;
      colors.push(tint * (.88 + type*.13), tint * .96, tint * (1.16 - type*.13));
    }
    geometry.computeVertexNormals();
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const instances = new THREE.InstancedMesh(geometry, material, 31);
    // Cull individual rocks below. The membership of each batch changes every frame.
    instances.frustumCulled = false;
    instances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    clusters.push(instances);
    scene.add(instances);
  }
  const hero = [
    [-78, -37, 91, 37], [68, -52, 58, 26], [123, -37, -169, 52], [-132, -50, -209, 54],
    [20, -82, -156, 40], [-88, -120, -399, 61], [93, -103, -472, 58]
  ];
  for (let i = 0; i < 108; i++) {
    const special = hero[i];
    const x = special?.[0] ?? (random() - 0.5) * 1380;
    const y = special?.[1] ?? -52 - random() * 184;
    const z = special?.[2] ?? 355 - random() * 1550;
    const radius = special?.[3] ?? 5 + 39 * random() ** 2.15;
    const rotation = new THREE.Euler(random() * Math.PI, random() * Math.PI, random() * Math.PI);
    rocks.push({ position: new THREE.Vector3(x, y, z), radius, rotation, turn: (random() - 0.5) * 0.24 });
  }
  // Give the original belt bounded, independent motion. Advance the actual
  // collision centers before simulation, never just the rendered transforms.
  for (const rock of rocks) {
    rock.home = rock.position.clone();
    rock.phase = random()*Math.PI*2;
    rock.rate = (.09 + random()*.14) / (1 + rock.radius*.022);
    rock.drift = new THREE.Vector3(random()*34-17, random()*9-4.5, random()*32-16);
  }
  // Eight scripted encounters: small fragments meet and rebound along a
  // shared axis. No all-pairs collision pass or runaway velocities.
  const pairs = [[-23,-43,-64],[41,-68,-286],[-157,-74,-99],[141,-65,-330],
    [-235,-68,-513],[173,-104,-705],[-51,-66,-737],[275,-91,50]];
  for (const [i, center] of pairs.entries()) {
    const axis = new THREE.Vector3(Math.cos(i*1.9), .23*Math.sin(i), Math.sin(i*1.9)).normalize();
    for (const sign of [-1,1]) {
      rocks.push({ position: new THREE.Vector3(), home: new THREE.Vector3(...center),
        axis: axis.clone().multiplyScalar(sign), rate: .19+i*.013, phase: -1-i*.7,
        radius: 7+sign, rotation: new THREE.Euler(i,sign,0), turn: sign*.19 });
    }
  }
  function move(time) {
    for (const rock of rocks) {
      const t = time*rock.rate + rock.phase;
      rock.position.copy(rock.home);
      if (rock.axis) {
        rock.position.addScaledVector(rock.axis, rock.radius+19*Math.abs(Math.sin(t)));
        rock.position.z += Math.sin(t*.69)*10;
      } else {
        rock.position.x += rock.drift.x*(Math.sin(t)-Math.sin(rock.phase));
        rock.position.y += rock.drift.y*Math.sin(time*rock.rate*.78);
        rock.position.z += rock.drift.z*(Math.cos(t)-Math.cos(rock.phase));
      }
    }
  }
  move(0);
  const dummy = new THREE.Object3D();
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const bounds = new THREE.Sphere();
  function draw(time, camera) {
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const cluster of clusters) cluster.count = 0;
    for (const [i, rock] of rocks.entries()) {
      bounds.set(rock.position, rock.radius * 1.55);
      if (!frustum.intersectsSphere(bounds)) continue;
      // Hysteresis keeps a small distant rock from flickering between meshes.
      const cutoff = rock.radius * (rock.distant ? 40 : 46);
      rock.distant = !!rock.axis || camera.position.distanceToSquared(rock.position) > cutoff * cutoff;
      const cluster = clusters[i % 4 + (rock.distant ? 4 : 0)];
      dummy.position.copy(rock.position);
      dummy.rotation.set(rock.rotation.x, rock.rotation.y + rock.turn * time, rock.rotation.z);
      dummy.scale.setScalar(rock.radius);
      dummy.updateMatrix();
      cluster.setMatrixAt(cluster.count++, dummy.matrix);
    }
    for (const cluster of clusters) {
      cluster.visible = cluster.count > 0;
      if (cluster.visible) cluster.instanceMatrix.needsUpdate = true;
    }
  }
  return { rocks, move, draw };
}

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const center = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  center.addColorStop(0, "#fff1d8");
  center.addColorStop(0.19, "#fb563bd7");
  center.addColorStop(0.47, "#f8384338");
  center.addColorStop(1, "#f8384300");
  ctx.fillStyle = center;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function disposeFlightMaterials(scene) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  scene.traverse((object) => {
    if (object.isInstancedMesh) object.dispose();
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) {
      for (const material of [object.material].flat()) {
        materials.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      }
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) {
    texture.dispose();
    texture.source?.data?.close?.();
  }
}

export async function loadPlayerFighter(variant) {
  if (variant === "falcon") return createFalcon();
  return variant === "rebel" ? createRebelFighter() : createJediFighter();
}

// Same three lights in every stage. The lower sky color stands in for
// reflected planet, snow or deck light without a reflection/shadow pass.
const lighting = {
  ironwake: {
    sky: ["#b1d5ff", "#4a8eac", 1.48],
    sun: ["#ffe0b3", 3.3, -84, 108, 136], rim: ["#76c7ff", 2.1, 89, 42, -105]
  },
  longbow: {
    sky: ["#a7bfea", "#68516c", 1.45],
    sun: ["#ffdbb2", 3.35, -115, 115, 86], rim: ["#88beff", 2.65, 74, 32, -124]
  },
  hoth: {
    sky: ["#c5dcff", "#a6cbed", 1.72],
    sun: ["#ffebd2", 3.1, -110, 72, -114], rim: ["#c6e1ff", 1.05, 84, 52, 76]
  },
  trench: {
    sky: ["#aec4eb", "#756052", 1.52],
    sun: ["#dbeaff", 2.9, -125, 92, 65], rim: ["#ffbd7a", 2.12, 84, 26, -108]
  }
};

function directional([color, strength, x, y, z]) {
  const light = new THREE.DirectionalLight(color, strength);
  light.position.set(x, y, z);
  return light;
}

export function createFlightScene(canvas, playerFighter, carrierVariant, tuningRate = 1) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#02050e");
  scene.fog = new THREE.FogExp2("#0a1122", 0.00065);
  const camera = new THREE.PerspectiveCamera(61, 1, 0.2, 3600);
  const fleetBattle = carrierVariant === "longbow";
  const surfaceRun = carrierVariant === "trench";
  const snowBattle = carrierVariant === "hoth";
  const sky = snowBattle ? null : createSky(scene, !fleetBattle && !surfaceRun);
  if (snowBattle) scene.fog = new THREE.FogExp2("#bed5eb", .00075);
  const belt = fleetBattle || surfaceRun || snowBattle ? { rocks: [], draw() {} } : createRocks(scene);
  const orbit = fleetBattle || surfaceRun || snowBattle ? null : createVerdantPlanet(scene, renderer);
  const ship = new THREE.Group();
  ship.add(playerFighter);
  scene.add(ship);
  const { sky: fill, sun, rim } = lighting[carrierVariant] ?? lighting.ironwake;
  scene.add(new THREE.HemisphereLight(...fill), directional(sun), directional(rim));

  const texture = glowTexture();
  const fire = fireTexture();
  const wreck = createFighterWreck(scene, ship, playerFighter, camera, fire);
  const battle = fleetBattle ? createFleetBattle(scene, texture, playerFighter, fire) : null;
  const falconDrive = playerFighter.name === "The Falcon" ? createFalconDrive(playerFighter) : null;
  const drones = snowBattle ? [] : createFighterFleet(scene, texture,
    surfaceRun ? TRENCH_FIGHTER_POOL : fleetBattle ? FLEET_FIGHTER_POOL : FIGHTER_POOL, surfaceRun || fleetBattle ? 0 : 1);
  const drawFighterJumps = createFighterJumps(scene, drones.length);
  const trench = surfaceRun ? createTrench(scene, texture, tuningRate, fire) : null;
  const hoth = snowBattle ? createHoth(scene, tuningRate, fire) : null;
  const carrierView = trench || hoth ? null : createCarrierView(scene, texture, carrierVariant, false, fire);
  if (carrierView) carrierView.breakup = createShipBreakup(carrierView, fire, fleetBattle ? 2 : 3, 5.2);
  const rings = [];
  for (const name of ["Thruster_L", "Thruster_R", "Thruster_Trim_L", "Thruster_Trim_R"]) {
    const socket = playerFighter.getObjectByName(name);
    if (!socket) continue;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.82, fog: false
    }));
    halo.position.z = 0.27;
    halo.scale.setScalar(2.1);
    socket.add(halo);
    rings.push({ halo, scale: socket.userData.glowScale ?? 1 });
  }
  const drawCombat = createCombatView(scene, ship, fire, Boolean(falconDrive));
  const sparkData = new Float32Array(5 * 24 * 3);
  const sparkColors = new Float32Array(sparkData.length);
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute("position", new THREE.BufferAttribute(sparkData, 3).setUsage(THREE.DynamicDrawUsage));
  sparkGeometry.setAttribute("color", new THREE.BufferAttribute(sparkColors, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({
    vertexColors: true, size: 2.3, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  sparks.material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <logdepthbuf_vertex>",
      "gl_PointSize = min(gl_PointSize, 8.0);\n#include <logdepthbuf_vertex>");
    shader.fragmentShader = shader.fragmentShader.replace("#include <alphamap_fragment>",
      "#include <alphamap_fragment>\nvec2 sparkCoord = gl_PointCoord - 0.5;\ndiffuseColor.a *= 1.0 - smoothstep(0.018, 0.245, dot(sparkCoord, sparkCoord));");
  };
  sparks.frustumCulled = false;
  sparks.visible = false;
  scene.add(sparks);

  function resize(scale = 1) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35, Math.sqrt(1340000 / (width * height))) * scale);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function paint(time, drive, bolts, hostileBolts, torpedo, enemies, bursts, introAge = 2, shieldTime = 0, exposed = false, wake = 0) {
    sky?.position.copy(camera.position);
    orbit?.draw(time, camera);
    trench?.draw(camera);
    hoth?.draw(camera);
    // Warm the battlefield shaders on the initial frame, then draw only the
    // opaque tunnel until the reveal. Simulation and audio still run normally.
    if (battle?.hyperspace(introAge, camera)) {
      const mask = camera.layers.mask;
      camera.layers.set(1);
      try { renderer.render(scene, camera); }
      finally { camera.layers.mask = mask; }
      return;
    }
    battle?.drawWingmen(camera);
    belt.draw(time, camera);
    const damageAge = 1.25 - shieldTime;
    const sputter = exposed && ((damageAge > .17 && damageAge < .29) || (damageAge > .59 && damageAge < .74));
    const output = sputter ? .32 : 1;
    falconDrive?.(time, drive, output);
    const haloSize = drive ? 2.06 + drive * (.98 + Math.sin(time * 35) * .24) : 2.06;
    for (const { halo, scale } of rings) {
      halo.scale.setScalar(scale * haloSize);
      halo.material.opacity = (.74 + drive * .26) * output;
    }
    drawCombat(time, bolts, hostileBolts, torpedo, bursts, shieldTime, exposed, camera, wake);
    drawFighterJumps(camera, enemies);
    for (const enemy of enemies) {
      const { charge } = enemy.model.userData;
      charge.visible = enemy.charging > 0;
      if (charge.visible) charge.scale.setScalar(4 + 15 * (1 - enemy.charging / CHARGE_TIME));
    }
    sparks.visible = bursts.length > 0;
    if (sparks.visible) {
      let index = 0;
      for (const burst of bursts) {
        const brightness = 1 - burst.age / .75;
        for (const velocity of burst.velocity) {
          sparkData[index] = burst.origin.x + velocity.x * burst.age;
          sparkData[index + 1] = burst.origin.y + velocity.y * burst.age;
          sparkData[index + 2] = burst.origin.z + velocity.z * burst.age;
          sparkColors[index] = brightness;
          sparkColors[index + 1] = .64 * brightness;
          sparkColors[index + 2] = .26 * brightness;
          index += 3;
        }
      }
      sparkGeometry.setDrawRange(0, index / 3);
      sparkGeometry.attributes.position.needsUpdate = true;
      sparkGeometry.attributes.color.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }

  function dispose() {
    orbit?.dispose();
    disposeFlightMaterials(scene);
    renderer.dispose();
    const gl = renderer.getContext();
    if (!gl.isContextLost()) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    }
  }

  return { camera, drones, ship, carrierView, battle, trench, hoth, wreck, rocks: belt.rocks, moveRocks: belt.move, paint, resize, dispose };
}
