import * as THREE from "three";
import { armor, glow, makeCraftBatch, plateFinish } from "./craft-geometry.js";
import { createEruptions } from "./aftermath.js";

export const TRENCH_HALF = 43;
export const TRENCH_FLOOR = -47;
export const TRENCH_QUOTA = 8;
export const EXHAUST_RANGE = 750;
export const EXHAUST_OPEN_DISTANCE = 850;
export const TRENCH_START_Z = 168;
// The original run from the spawn point to the port was 693 m.
export const EXHAUST_Z = TRENCH_START_Z - 693 * 3;
export const TRENCH_HEIGHT = 302;
const OVERFLIGHT_Z = EXHAUST_Z - 680;
const ENTRY_LIMIT_Z = 1350;
export const TRENCH_CENTER_Z = (OVERFLIGHT_Z + ENTRY_LIMIT_Z) / 2;
export const TRENCH_AXIAL_RADIUS = (ENTRY_LIMIT_Z - OVERFLIGHT_Z) / 2;
const BULKHEAD_FACE = EXHAUST_Z - 8;
const HOOD_FRONT = EXHAUST_Z + 20;
const DECK = 0;
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, -1);

export function exhaustLockAngle(range, nearAngle) {
  const longShot = THREE.MathUtils.smoothstep(range, 145, EXHAUST_RANGE);
  return THREE.MathUtils.lerp(nearAngle + 1.5, nearAngle * .34, longShot);
}

function boxMesh(parent, material, size, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function stationDeck(scene) {
  const deck = new THREE.Group();
  scene.add(deck);
  const armorPlate = plateFinish(armor("#586777", .38, .67), 60, .8);
  const shadow = armor("#272e3b");
  const panels = armor("#5f6b77");
  const steel = armor("#40505f");
  const vents = armor("#242b36");
  const stripe = armor("#9e453d", .22);
  const lamps = glow("#ffd495");
  const beacons = glow("#8ee7ff");
  for (const side of [-1, 1]) {
    boxMesh(deck, armorPlate, [4500, 48, 8700], [side * (2250 + TRENCH_HALF), -24, -700]);
  }
  // Continue the deck over the sealed section, leaving only the approach cut open.
  boxMesh(deck, armorPlate, [TRENCH_HALF * 2 + .06, 48, BULKHEAD_FACE + 5050],
    [0, -24, (BULKHEAD_FACE - 5050) / 2]);
  boxMesh(deck, steel, [TRENCH_HALF * 2 + .25, 47, 2.6], [0, -23.5, BULKHEAD_FACE + 1.22]);
  boxMesh(deck, steel, [32, 13, HOOD_FRONT - BULKHEAD_FACE], [0, -6.5, (HOOD_FRONT + BULKHEAD_FACE) / 2]);
  for (const side of [-1, 1]) {
    boxMesh(deck, panels, [4, 28, 22], [side * 16.8, -13.8, EXHAUST_Z + 2]);
    boxMesh(deck, stripe, [9, .20, 8], [side * 34, .13, BULKHEAD_FACE - 9]);
  }
  boxMesh(deck, shadow, [TRENCH_HALF * 2, 8, 8700], [0, TRENCH_FLOOR - 4, -700]);
  const build = makeCraftBatch();
  for (let z = BULKHEAD_FACE + 40; z < 1660; z += 75) {
    for (const s of [-1, 1]) {
      build.box(steel, [3.3, 4.2, 72], [s * 44, 1.7, z]);
      build.box(panels, [3, 24, 9], [s * 41.5, -19, z - 18]);
      build.box(shadow, [2.7, 22, 43], [s * 42.3, -22, z + 13]);
      for (let i = 0; i < 4; i++) {
        build.box(steel, [2.5, 1.28, 45], [s * 40.6, -34 + i * 2.8, z + 9]);
        build.box(lamps, [.25, 5, 1.75], [s * 39.8, -15.5, z + i * 4.5]);
      }
      build.box(beacons, [1.8, .46, 7], [s * 49.5, .42, z - 32]);
      build.box(panels, [30, 4, 27], [s * 65, 1, z + 1]);
      for (let i = 0; i < 5; i++) build.box(vents, [22, .31, 1.2], [s * 65, 3.14, z - 7 + i * 3.5]);
      if (Math.floor(z / 75) % 3 === 0) build.box(stripe, [24, .26, 5.5], [s * 61, .25, z - 25]);
    }
    build.box(steel, [80, 3, 6], [0, -43, z + 13]);
    build.box(shadow, [19, 2, 50], [0, -46, z - 4]);
  }
  deck.add(build.compile());
  const features = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), panels, 640);
  const color = new THREE.Color();
  const marker = new THREE.Object3D();
  for (let i = 0; i < features.count; i++) {
    const lane = i % 16;
    const z = -3450 + Math.floor(i / 16) * 127 + (Math.sin(i * 1.92) * 38);
    const x = (lane < 8 ? 1 : -1) * (129 + (lane % 8) * 101 + Math.sin(i * .71) * 29);
    const height = i % 21 === 0 ? 29 + i % 30 : 1.5 + i % 7;
    marker.position.set(x, height * .5 - .15, z);
    marker.scale.set(24 + i % 47, height, 31 + (i * 11) % 52);
    marker.updateMatrix();
    features.setMatrixAt(i, marker.matrix);
    features.setColorAt(i, color.setRGB(.65 + (i % 7) * .056, .70 + (i % 5) * .05, .73 + (i % 3) * .075));
  }
  deck.add(features);
  return { deck, panels, shadow, lamps };
}

function wideStation(scene, fire) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  // Shared, slightly irregular edges fit tightly before the rupture. Each
  // plate gets dark side walls and a hot cut edge, all in one draw call.
  // Project a subdivided cube into a sphere so the debris reads as slabs
  // of plating, not the triangles used to render it.
  const base = new THREE.BoxGeometry(2,2,2,6,6,6);
  const src = base.attributes.position;
  const positions = [], centers = [], depth = [], seeds = [];
  const inside = new THREE.Vector3(), mid = new THREE.Vector3();
  const ignition = new THREE.Vector3(-85,67,276);
  const breaches = [{delay:.1,at:ignition.clone().setLength(315),axis:ignition.clone().normalize()}];
  for (let i=0;i<base.index.count;i+=6) {
    const corners = [0,1,4,2].map(j=>{
      const p = new THREE.Vector3().fromBufferAttribute(src,base.index.getX(i+j)).normalize();
      const {x,y,z} = p;
      p.x+=.055*Math.sin(y*48+z*33);
      p.y+=.056*Math.sin(z*74+x*37);
      p.z+=.049*Math.cos(x*61-y*18);
      return p.normalize().multiplyScalar(300);
    });
    mid.copy(corners[0]).add(corners[1]).add(corners[2]).add(corners[3]).setLength(300);
    const seed = (i*.75487766)%1;
    const delay = .12 + .002*mid.distanceTo(ignition) + seed*.24;
    if (mid.z>0 && (i/6+Math.floor(i/36))%3===0) {
      const axis=mid.clone().normalize();
      breaches.push({delay,at:axis.clone().multiplyScalar(322),axis});
      if (seed>.57) {
        // Secondary flashes along the path of outward-moving plates.
        breaches.push({delay:delay+.62,at:axis.clone().multiplyScalar(335+seed*110),axis});
      }
    }
    function vertex(point,cut=0) {
      positions.push(point.x,point.y,point.z);
      centers.push(mid.x,mid.y,mid.z);
      depth.push(cut);
      seeds.push(seed,delay);
    }
    for (let j=0;j<4;j++) {
      const a=corners[j], b=corners[(j+1)%4];
      vertex(a); vertex(b); vertex(mid);
      inside.copy(b).multiplyScalar(.9);
      vertex(a,.02); vertex(b,.02); vertex(inside,1);
      vertex(a,.02); vertex(inside,1); vertex(inside.copy(a).multiplyScalar(.9),1);
      vertex(inside,1); vertex(inside.copy(b).multiplyScalar(.9),1); vertex(inside.copy(mid).multiplyScalar(.9),1);
    }
  }
  base.dispose();
  breaches.sort((a,b)=>a.delay-b.delay);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("pivot",new THREE.Float32BufferAttribute(centers,3));
  geometry.setAttribute("cut",new THREE.Float32BufferAttribute(depth,1));
  geometry.setAttribute("timing",new THREE.Float32BufferAttribute(seeds,2));
  const skin = new THREE.ShaderMaterial({
    side:THREE.DoubleSide, uniforms:{ age:{value:0} },
    vertexShader:`
      attribute vec3 pivot;
      attribute vec2 timing;
      attribute float cut;
      uniform float age;
      varying vec3 hull;
      varying vec3 state;
      void main(){
        float t=max(0.,age-timing.y);
        vec3 axis=normalize(pivot);
        vec3 spin=normalize(vec3(axis.y-.41,-axis.x,.1+timing.x));
        float angle=t*(timing.x-.45)*3.3;
        vec3 p=position-pivot;
        p=p*cos(angle)+cross(spin,p)*sin(angle)+spin*dot(spin,p)*(1.-cos(angle));
        p*=1.-smoothstep(.16+timing.x*.29,1.25+timing.x*.49,t);
        vec3 drift=axis*(44.+timing.x*215.) + spin*(timing.x-.5)*135.;
        hull=position;
        state=vec3(cut,age-timing.y,timing.x);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pivot+p+drift*t,1.);
      }`,
    fragmentShader:`
      varying vec3 hull;
      varying vec3 state;
      void main(){
        vec3 n=normalize(hull);
        float sun=.25+.75*max(0.,dot(n,vec3(-.64,.55,.53)));
        float belt=smoothstep(3.,5.,abs(hull.y));
        vec2 panel=hull.xy*vec2(.046,.138);
        panel.x+=fract(floor(panel.y)*.37);
        float blocks=fract(dot(floor(panel),vec2(.357,.719)));
        float seams=smoothstep(.01,.12,fract(panel.y));
        vec3 metal=vec3(.51,.59,.69)*sun*(.82+.16*blocks)*(.24+.76*belt)*(.78+.22*seams);
        float heat=smoothstep(-.16,.08,state.y)*(1.-smoothstep(.12,1.36,state.y));
        vec3 molten=vec3(1.,.36,.056)*heat;
        float rim=1.-state.x;
        vec3 color=state.x>.001 ? vec3(.058,.047,.055)+molten*(1.5*rim*rim+.19) : metal+molten*.27;
        gl_FragColor=vec4(color,1.);
      }`
  });
  const shell = new THREE.Mesh(geometry,skin);
  shell.frustumCulled=false;
  root.add(shell);
  const jets = createEruptions(root,fire,14);
  const shock = new THREE.Mesh(new THREE.RingGeometry(.978,1,80),new THREE.MeshBasicMaterial({
    color:"#ffd99f", transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
  }));
  root.add(shock);
  const ahead = new THREE.Vector3(), right = new THREE.Vector3();
  let cursor;
  return {
    reset() { root.visible=false; cursor=0; jets.reset(); },
    draw(camera, age) {
      root.visible=true;
      ahead.copy(FORWARD).applyQuaternion(camera.quaternion);
      right.set(1,0,0).applyQuaternion(camera.quaternion);
      root.position.copy(camera.position).addScaledVector(ahead,1070).addScaledVector(right,150);
      root.quaternion.copy(camera.quaternion);
      skin.uniforms.age.value=age;
      while (cursor<breaches.length && age>=breaches[cursor].delay-.1) {
        const {at,axis,delay}=breaches[cursor++];
        jets.pop(at,axis,113+cursor%4*26,delay-.1);
      }
      jets.draw(age);
      shock.scale.setScalar(270+Math.max(0,age-.7)*330);
      shock.material.opacity=.83*THREE.MathUtils.smoothstep(age,.65,.88)*(1-THREE.MathUtils.smoothstep(age,.94,2));
      shock.rotation.x=1.26;
    }
  };
}


export function createTrench(scene, texture, tuningRate = 1, fire = texture) {
  const { deck, panels, shadow, lamps } = stationDeck(scene);
  const fireworks = createEruptions(scene, fire);
  const wide = wideStation(scene, fire);
  const velocity = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const subject = new THREE.Vector3();
  const bank = new THREE.Quaternion();
  const shield = new THREE.Group();
  deck.add(shield);
  const port = { kind: "port", position: shield.position, velocity, radius: 7.4, model: shield };
  const approach = new THREE.Group();
  approach.position.set(0, 13, EXHAUST_Z + 490);
  deck.add(approach);
  const guide = { kind: "guide", position: approach.position, model: approach };
  const aperture = new THREE.Mesh(new THREE.TorusGeometry(7.45, 1.22, 9, 32), glow("#7fffe2"));
  const trap = new THREE.Group();
  shield.add(trap, aperture);
  boxMesh(trap, shadow, [22, 6.7, 7], [0, -10.5, -4]);
  boxMesh(trap, panels, [16, 4.2, 6], [0, 10.3, -4]);
  boxMesh(trap, glow("#141e2b"), [12.8, 12.8, .2], [0, 0, -.8]);
  boxMesh(trap, lamps, [12, .44, .3], [0, 9.6, .04]);
  const guidance = glow("#5ee4df");
  const lights = makeCraftBatch();
  const hatch = boxMesh(shield, panels, [18, 19, 2.2], [0, 0, 1.2]);
  boxMesh(hatch, lamps, [12, .9, .31], [0, 1.4, 1.24]);
  for (const side of [-1, 1]) {
    for (const z of [25, 46, 68, 93, 128, 171, 228, 295, 355, 444, 520, 625, 745, 875, 1015, 1165, 1325, 1505, 1705, 1915, 2070]) {
      lights.box(z < 355 ? guidance : lamps, [2.3, .16, 12], [side * 19, TRENCH_FLOOR + .14, EXHAUST_Z + z]);
    }
    for (const z of [305, 490, 875, 1325, 1705, 2070]) {
      boxMesh(deck, panels, [5, 9, 7.7], [side * 48, 4.1, EXHAUST_Z + z]);
      boxMesh(deck, lamps, [2.9, .36, 1.83], [side * 47.2, 8.65, EXHAUST_Z + z]);
      lights.box(guidance, [2.65, .85, 1.6], [side * 47.2, 9, EXHAUST_Z + z]);
    }
  }
  const runway = lights.compile();
  deck.add(runway);
  const guns = [[-61, 7, 65], [61, 7, -350], [-61, 7, -779]].map((position, i) => {
    const mount = new THREE.Vector3(...position);
    const body = new THREE.Group();
    body.position.copy(mount);
    deck.add(body);
    boxMesh(deck, shadow, [12, 6, 14], [mount.x, 2.5, mount.z]);
    boxMesh(body, panels, [9.7, 5.7, 8.3], [0, -.8, 1]);
    boxMesh(body, shadow, [2.7, 2.8, 9.7], [0, .9, -4]);
    const muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: "#ffd290", blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false, toneMapped: false }));
    muzzle.position.set(0, .9, -8.6);
    muzzle.scale.setScalar(8);
    body.add(muzzle);
    return { position: mount, model: body, kind: "gun", hits: 0, armor: 4, radius: 5.7, charging: 0, cooldown: 1.5 + i * 2, muzzle };
  });
  const walls = [new THREE.Box3(new THREE.Vector3(-4600, -49, -5050), new THREE.Vector3(-TRENCH_HALF, 0, 3650)),
    new THREE.Box3(new THREE.Vector3(TRENCH_HALF, -49, -5050), new THREE.Vector3(4600, 0, 3650)),
    new THREE.Box3(new THREE.Vector3(-TRENCH_HALF, -52, -5050), new THREE.Vector3(TRENCH_HALF, TRENCH_FLOOR, 3650)),
    new THREE.Box3(new THREE.Vector3(-TRENCH_HALF, -49, -5050), new THREE.Vector3(TRENCH_HALF, 0, BULKHEAD_FACE + 2.52)),
    new THREE.Box3(new THREE.Vector3(-16, -13, BULKHEAD_FACE), new THREE.Vector3(16, 0, HOOD_FRONT))];
  const hit = new THREE.Vector3();
  const flarePoint = new THREE.Vector3();
  let phase, clock, openAge, nextGunner, crashAge, nextBoom, blastIndex;
  function reset() {
    phase = "idle";
    clock = openAge = nextGunner = crashAge = nextBoom = blastIndex = 0;
    deck.visible = true;
    shield.position.set(0, -28, EXHAUST_Z);
    subject.copy(shield.position);
    shield.visible = hatch.visible = true;
    hatch.position.y = 0;
    aperture.visible = runway.visible = approach.visible = false;
    wide.reset(); fireworks.reset();
    for (const [i, gun] of guns.entries()) {
      gun.model.visible = true; gun.hits = gun.charging = 0; gun.cooldown = 1.5 + i * 2; gun.muzzle.visible = false;
    }
  }
  function start() {
    openAge = 0;
    aperture.visible = runway.visible = approach.visible = true;
    phase = "active";
  }
  function frontFacing(point) {
    return point.z > EXHAUST_Z;
  }
  function needsApproach(point) {
    return point.z - EXHAUST_Z < 30 || (point.z - EXHAUST_Z < 315 && Math.abs(point.x) > 103);
  }
  function distanceToHull(ray) {
    let distance = Infinity;
    for (const wall of walls) {
      if (wall.containsPoint(ray.origin)) return 0;
      if (ray.intersectBox(wall, hit)) distance = Math.min(distance, ray.origin.distanceTo(hit));
    }
    return distance;
  }
  function separateShip(position) {
    if (position.y < 2.7 && Math.abs(position.x) < TRENCH_HALF && position.z < BULKHEAD_FACE + 5.9) {
      if (position.y < -5 && position.z > BULKHEAD_FACE - 7) position.z = BULKHEAD_FACE + 6;
      else position.y = 2.8;
      return true;
    }
    if (Math.abs(position.x) < 18.8 && position.z < HOOD_FRONT + 1.8 && position.z > BULKHEAD_FACE && position.y > -15.6 && position.y < 2.6) {
      if (position.y < -6) position.y = -15.7;
      else position.y = 2.75;
      return true;
    }
    if (position.y < TRENCH_FLOOR + 3.2) { position.y = TRENCH_FLOOR + 3.35; return true; }
    if (position.y > 2.6 || Math.abs(position.x) < TRENCH_HALF - 3) return false;
    if (Math.abs(position.x) < TRENCH_HALF + 4 && position.y < -2.5) position.x = Math.sign(position.x) * (TRENCH_HALF - 3.15);
    else position.y = 2.75;
    return true;
  }
  function keepOverDeck(position, quaternion, dt) {
    if (position.y <= TRENCH_HEIGHT) return false;
    aim.copy(FORWARD).applyQuaternion(quaternion);
    if (aim.y > -.1) {
      flarePoint.set(aim.x, -.40, aim.z);
      if (flarePoint.lengthSq() <= .18) flarePoint.z = -1;
      bank.setFromUnitVectors(aim, flarePoint.normalize());
      quaternion.slerp(bank.multiply(quaternion), 1 - Math.exp(-dt * 2.3));
    }
    return true;
  }
  function update(dt, ship, playerVelocity, fire, burst) {
    if (phase === "crashing") {
      crashAge += dt;
      if (crashAge >= nextBoom && crashAge < 4.1) {
        const step = blastIndex++;
        const side = step%2 ? 1 : -1;
        if (step===0) flarePoint.copy(subject);
        else flarePoint.set(side*(TRENCH_HALF+7+step%3*12),2,EXHAUST_Z+step*32);
        fireworks.pop(flarePoint,step ? UP : hit.set(0,.6,1),step ? 51+step*3 : 47,crashAge);
        burst(flarePoint, 66);
        nextBoom = crashAge + Math.max(.16, .46 - step * .033);
      }
      if (crashAge<4.35) fireworks.draw(crashAge);
      else fireworks.reset();
      if (crashAge >= 7) phase = "defeated";
      return;
    }
    if (phase === "defeated") return;
    clock += dt;
    if (phase === "active" && hatch.visible) {
      openAge += dt;
      hatch.position.y = -18 * THREE.MathUtils.smoothstep(openAge, 0, .8);
      if (openAge >= .8) hatch.visible = false;
    }
    for (const gun of guns) {
      if (!gun.model.visible) continue;
      aim.copy(ship.position).sub(gun.position);
      const distance = aim.length();
      gun.model.quaternion.setFromUnitVectors(FORWARD, aim.normalize());
      if (gun.charging > 0) {
        gun.charging = Math.max(0, gun.charging - dt);
        if (!gun.charging) {
          fire(gun, flarePoint.copy(ship.position).addScaledVector(playerVelocity, .15), 7, 128);
          gun.cooldown = 6.4 / Math.min(1.22, 1 / tuningRate);
        }
      } else {
        gun.cooldown -= dt;
        if (clock >= nextGunner && gun.cooldown <= 0 && distance > 65 && distance < 268 && ship.position.y > -7) {
          gun.charging = .84;
          nextGunner = clock + 2.2;
        }
      }
      gun.muzzle.visible = gun.charging > 0;
    }
  }
  function hitGun(gun) {
    if (!gun.model.visible || ++gun.hits < gun.armor) return false;
    gun.model.visible = false;
    gun.charging = 0;
    return true;
  }
  function defeat() {
    phase = "crashing";
    nextBoom = crashAge = blastIndex = 0;
    shield.visible = approach.visible = false;
    for (const gun of guns) { gun.charging = 0; gun.muzzle.visible = false; }
  }
  function draw(camera) {
    if ((phase === "crashing" && crashAge >= 4.35) || phase === "defeated") {
      deck.visible = false;
      wide.draw(camera, crashAge - 4.35);
    }
  }
  reset();
  return { name: "Death Star", subject, guns, port, guide, reset, start, update, draw, hitGun, defeat, frontFacing, needsApproach,
    distanceToHull, separateShip, keepOverDeck, get open() { return openAge >= .8; }, get phase() { return phase; } };
}
