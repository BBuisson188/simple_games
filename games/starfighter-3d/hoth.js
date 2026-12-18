import * as THREE from "three";
import { armor, glow, loft, makeCraftBatch, paintedMetal, plateFinish } from "./craft-geometry.js";
import { createTracers, fireTexture } from "./combat-view.js";
import { createEruptions } from "./aftermath.js";

export const HOTH_CENTER_Z = -330;
export const HOTH_REACH = 540;
export const HOTH_TARGETS = [
  { name: "Chin coupling", approach: "head-on", offset: [0, 54, 47], normal: [0, 0, 1] },
  { name: "Left armor vent", approach: "along its left flank", offset: [19, 64, 0], normal: [1, 0, 0] },
  { name: "Rear power cell", approach: "from behind", offset: [0, 66, -28], normal: [0, .12, -1] },
  { name: "Dorsal reactor hatch", approach: "from above", offset: [-1, 82, -5], normal: [0, 1, 0] }
];

const placements = [[-106, -305], [125, -420], [-235, -615], [205, -735]];
const up = new THREE.Vector3(0, 1, 0);
const forward = new THREE.Vector3(0, 0, 1);

export function hothSnow(x, z) {
  const ripples = 1.9 * Math.sin(x * .025 + z * .017) + 1.7 * Math.cos(z * .021 - x * .013);
  const sides = Math.max(0, Math.abs(x) - 370);
  const far = Math.max(0, -z - 830, z - 280);
  const mountains = Math.min(600, (sides + far * .8) * .61) *
    (.32 + .7 * Math.abs(Math.sin(x * .005 + z * .0037) * Math.cos(z * .007 - x * .0048)));
  return ripples + mountains + Math.min(30, mountains * .17) * Math.sin(x * .052 + z * .038);
}

function snowFinish(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = "varying vec2 snowField;\n" + shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nsnowField = position.xz;");
    shader.fragmentShader = `
      varying vec2 snowField;
      float iceHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float iceNoise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(iceHash(i),iceHash(i+vec2(1.,0.)),f.x),mix(iceHash(i+vec2(0.,1.)),iceHash(i+1.),f.x),f.y);
      }
    ` + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      vec2 flow=vec2(snowField.x+snowField.y*.64,snowField.y-snowField.x*.64);
      float drift=iceNoise(flow*vec2(.025,.083));
      float grains=iceNoise(flow*vec2(.28,.63));
      float cut=smoothstep(.46,.68,iceNoise(snowField*.039)) * smoothstep(.43,.80,iceNoise(snowField*.16));
      float ripple=sin(flow.y*.9+drift*7.) * (1.-smoothstep(.4,1.6,fwidth(flow.y)));
      diffuseColor.rgb *= (.79+drift*.24+grains*.12+ripple*.039);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.25,.33,.44),cut*.32);
    `);
  };
  return material;
}

function buildLandscape(scene) {
  const snow = new THREE.PlaneGeometry(4600, 4200, 154, 142);
  snow.rotateX(-Math.PI / 2);
  snow.translate(0, 0, -320);
  const p = snow.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const white = new THREE.Color("#e0edf9"), blue = new THREE.Color("#7893ac"), tint = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = hothSnow(x, z);
    p.setY(i, y);
    const wind = .5 + .5 * Math.sin(x * .064 + z * .018) * Math.cos(z * .058 - x * .021);
    const pitch = Math.abs(hothSnow(x + 6, z) - y) / 6;
    tint.copy(white).lerp(blue, THREE.MathUtils.clamp(.09 * wind + pitch * .62, 0, .76));
    tint.toArray(colors, i * 3);
  }
  snow.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  snow.computeVertexNormals();
  scene.add(new THREE.Mesh(snow, snowFinish(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94 }))));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3100, 28, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: "varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 dir; void main(){
      vec3 d=normalize(dir); float h=max(0.,d.y);
      vec3 sky=mix(vec3(.83,.90,.98),vec3(.23,.43,.67),pow(h,.52));
      float sun=max(0.,dot(d,normalize(vec3(-.65,.28,-.68))));
      sky+=vec3(1.,.63,.33)*(.30*pow(sun,17.)+1.4*smoothstep(.9989,.9994,sun));
      float streak=sin(d.x*13.+sin(d.z*16.)*1.2+h*31.)+sin(d.z*37.+h*62.)*.35;
      sky=mix(sky,vec3(.85,.88,.94),.26*smoothstep(.41,1.10,streak)*smoothstep(.03,.19,h));
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`
  }));
  scene.add(sky);
  return sky;
}

function cylinder(batch, material, radius, length, position, rotation, open = false) {
  batch.put(material, new THREE.CylinderGeometry(radius, radius, length, 8, 1, open), position, rotation);
}

// Decorative artillery is deliberately separate from the player's projectile,
// targeting, scoring and damage systems. Only these six mounts count hits.
function createDefense(scene, batteries, walkers, paint, lamps, effects) {
  const b = makeCraftBatch(paint,.055);
  const metal = new THREE.Color("#b8c9d6"), dark = new THREE.Color("#334055");
  b.put(dark,new THREE.CylinderGeometry(11,14,5,10),[0,-4,0]);
  b.put(metal,loft([[-9,0,0,7,4],[-4,0,1,12,6],[6,0,1,11,5],[10,0,0,9,3]],8,.36));
  b.box(dark,[14,8,10],[0,1,7]);
  for (const s of [-1,1]) {
    b.box(lamps,[1,1.5,6],[s*11.4,1,-1]);
    cylinder(b,dark,2.1,23,[s*4,1,19],[Math.PI/2,0,0]);
    cylinder(b,metal,2.65,5,[s*4,1,28],[Math.PI/2,0,0]);
    b.box(lamps,[4,1.5,1],[s*4,0,-9]);
  }
  const mounts = b.compile().children.map(({geometry,material})=>{
    const mesh = new THREE.InstancedMesh(geometry,material,batteries.length);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  const tracers = createTracers(scene,10);
  const shots = Array.from({length:10},()=>({from:new THREE.Vector3(), to:new THREE.Vector3(), active:false}));
  const blue = new THREE.Color(.02,.69,1), red = new THREE.Color(1,.14,.01);
  const p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion();
  const unit = new THREE.Vector3(1,1,1), matrix = new THREE.Matrix4();
  let cursor, salvo, nextShot, retaliation, nextReturn, target;
  function armorPoint(out,part,leg) {
    // Front knees or the front plate below the neck, never a weapon or port.
    return (leg ? out.set(0,0,4) : out.set(9,58,23)).applyMatrix4(part.matrixWorld);
  }
  function track(base) {
    base.part = base.leg < 0 ? base.walker.chassis : base.walker.legs[base.leg].knee;
    armorPoint(p,base.part,base.leg>=0);
    return q.setFromRotationMatrix(matrix.lookAt(p,base.position,up));
  }
  function drawMounts() {
    let n = 0;
    for (const base of batteries) {
      if (base.destroyed) continue;
      matrix.compose(base.position,base.aim,unit);
      for (const mesh of mounts) mesh.setMatrixAt(n,matrix);
      n++;
    }
    for (const mesh of mounts) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  function reset() {
    cursor = salvo = retaliation = 0;
    nextShot = .35; nextReturn = 2.5;
    target = batteries[0];
    for (const [i,base] of batteries.entries()) {
      base.hits = 0; base.destroyed = false; base.burning = null;
      base.walker = walkers[i%walkers.length];
      base.leg = i%3===0 ? -1 : i%2 ? 1 : 3;
      base.aim.copy(track(base));
    }
    for (const shot of shots) shot.active = false;
    tracers.flush(0);
    drawMounts();
  }
  function aimAtBase(gun) {
    if (!target) return;
    gun.model.lookAt(target.position);
    gun.muzzle.getWorldPosition(gun.barrel);
  }
  function launch(from,object,hostile,time,cue,leg=false) {
    const shot = shots[cursor++%shots.length];
    shot.active = true;
    shot.from.copy(from);
    shot.hostile = hostile;
    shot.object = object;
    shot.born = time;
    shot.leg = leg;
    const end = hostile ? object.position : armorPoint(shot.to,object,leg);
    shot.duration = Math.max(.22,from.distanceTo(end)/550);
    cue?.("artillery",from,.72);
  }
  function update(dt,time,ship,cue) {
    const active = walkers.filter(w=>w.fall<0);
    for (const base of batteries) {
      if (base.destroyed) continue;
      if (base.burning !== null) {
        if (time-base.burning > .85) {
          base.destroyed = true;
          effects.pop(base.position,up,42,time);
          cue?.("breakup",base.position,.84);
        }
        continue;
      }
      if (!active.length) continue;
      if (base.walker.fall>=0) base.walker = active[salvo%active.length];
      base.aim.slerp(track(base),1-Math.exp(-6*dt));
    }
    drawMounts();
    if (active.length && time>=nextShot) {
      for (let i=0;i<batteries.length;i++) {
        const base = batteries[salvo++%batteries.length];
        if (base.burning!==null) continue;
        const round = Math.floor((salvo-1)/batteries.length);
        p.set((salvo+round)%2 ? 4 : -4,1,31).applyQuaternion(base.aim).add(base.position);
        launch(p,base.part,false,time,cue,base.leg>=0);
        base.leg = base.leg===3 ? -1 : base.leg+2;
        base.walker = active[(salvo+round)%active.length];
        break;
      }
      nextShot = time+.46;
    }
    if (active.length && target && time>=nextReturn) {
      for (let i=0;i<active.length;i++) {
        const w = active[(retaliation+i)%active.length];
        const gun = w.guns.find(g=>g.model.visible && !g.charging && g.position.distanceToSquared(ship.position)>=445**2);
        if (!gun) continue;
        launch(gun.barrel,target,true,time,cue);
        retaliation++;
        nextReturn = time+3.5;
        break;
      }
    }
    for (const shot of shots) {
      if (!shot.active) continue;
      const {from,to,object,hostile} = shot;
      if (hostile) to.copy(object.position);
      else armorPoint(to,object,shot.leg);
      const t = (time-shot.born)/shot.duration;
      d.subVectors(to,from).normalize();
      if (t<1) {
        tracers.add(p.lerpVectors(from,to,t),q.setFromUnitVectors(up,d),hostile ? red : blue,2.4,33);
        continue;
      }
      shot.active = false;
      cue?.("artilleryImpact",to,.61);
      effects.pop(to,d.negate(),hostile ? 15 : 12,time,true);
      if (hostile && ++object.hits===3) {
        object.burning = time;
        effects.pop(to,up,23,time);
        target = batteries.find(base=>base.burning===null);
      }
    }
    tracers.flush(time);
  }
  return { reset,aimAtBase,update };
}

export function createHoth(scene, tuningRate = 1, fireMap = fireTexture()) {
  const sky = buildLandscape(scene);
  const armorSkin = plateFinish(armor("#a5b1bf", .35, .58, .04), 12, .65);
  const steel = armor("#586577", .37, .57, .04);
  const joints = armor("#273646", .48, .57, .03);
  const bunkerSnow = armor("#c6d9ed", .02, .95, .04);
  const lamps = glow("#ffe3ae"), weakLight = glow("#89ffdb"), amber = glow("#ff8851");
  const battlefield = makeCraftBatch();
  const batteries = [[-210,70],[125,55],[-46,-56],[245,-110],[-317,-140],[34,-164]].map(([x, z], i) => {
    const y = hothSnow(x, z);
    battlefield.put(bunkerSnow, new THREE.CylinderGeometry(24, 66, 17, 8), [x, y + 1, z]);
    battlefield.put(steel, new THREE.CylinderGeometry(16, 25, 9, 6), [x, y + 8, z]);
    // Recessed drive and scorched bearings exposed when the mount blows off.
    battlefield.put(joints,new THREE.CylinderGeometry(12,13,2,10),[x,y+13,z]);
    for (const side of [-1,1]) {
      battlefield.box(joints,[4,5,8],[x+side*6,y+14,z]);
      battlefield.box(amber,[1,1,6],[x+side*6,y+16.6,z]);
    }
    battlefield.box(joints, [23, 12, 5], [x, y + 5, z + 26]);
    battlefield.box(lamps, [14, 1.6, .4], [x, y + 9, z + 28.6]);
    for (const side of [-1, 1]) {
      battlefield.beam(armorSkin, [x + side * 18, y + 5, z + 19], [x + side * 15, y + 14, z + 21], 5);
    }
    if (i % 2 === 0) {
      battlefield.beam(joints, [x + 18, y + 9, z + 2], [x + 18, y + 42, z + 2], 1.0);
      battlefield.box(amber, [1.7, 1.7, 1.7], [x + 18, y + 42, z + 2]);
    }
    return { position:new THREE.Vector3(x,y+18,z), aim:new THREE.Quaternion(), hits:0 };
  });
  for (let i = 0; i < 25; i++) {
    const x = (i - 12) * 20, z = -63 + 26 * Math.sin(i * .33), y = hothSnow(x, z);
    battlefield.box(steel, [19, 7, 10], [x, y + 1, z]);
    battlefield.box(bunkerSnow, [20, 2.6, 12], [x, y + 4.5, z]);
    if (i % 3 === 0) battlefield.box(lamps, [7, 1, .3], [x, y + 2.3, z - 5.1]);
  }
  const shelterX = -127, shelterZ = -142, shelterY = hothSnow(shelterX, shelterZ);
  battlefield.put(bunkerSnow, new THREE.CylinderGeometry(30, 72, 25, 8, 1), [shelterX, shelterY + 4, shelterZ]);
  battlefield.box(armorSkin, [60, 18, 20], [shelterX, shelterY + 8, shelterZ + 31]);
  battlefield.box(joints, [43, 14, 2], [shelterX, shelterY + 6, shelterZ + 41]);
  battlefield.box(lamps, [20, 1.7, 2.2], [shelterX, shelterY + 13, shelterZ + 41]);
  for (const side of [-1, 1]) {
    battlefield.beam(steel, [shelterX + side * 36, shelterY, shelterZ + 47],
      [shelterX + side * 24, shelterY + 18, shelterZ + 41], 5, 9);
    battlefield.beam(joints, [shelterX + side * 17, shelterY + 15, shelterZ],
      [shelterX + side * 17, shelterY + 53 + side * 8, shelterZ], 1.3);
  }
  for (let i = 0; i < 33; i++) {
    const x = 332 * Math.sin(i * 2.399), z = -74 - i * 21;
    const y = hothSnow(x, z);
    battlefield.put(i % 4 === 0 ? steel : bunkerSnow, new THREE.DodecahedronGeometry(1), [x, y + .95, z], [.18, i, .2]);
    if (i % 4 === 0) battlefield.put(bunkerSnow, new THREE.CylinderGeometry(3.8, 9.5, 2.5, 7), [x + 3, y + .85, z]);
  }
  scene.add(battlefield.compile());
  const hit = new THREE.Vector3(), delta = new THREE.Vector3(), point = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const subject = new THREE.Vector3();
  const shadowGeometry = new THREE.PlaneGeometry(54, 86);
  shadowGeometry.rotateX(-Math.PI / 2);
  const shadowMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: "varying vec2 xy; void main(){xy=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "varying vec2 xy; void main(){gl_FragColor=vec4(.18,.27,.38,.46*(1.-smoothstep(.19,1.,length(xy))));}"
  });
  let clock, phase, remaining, finale;
  const plates = paintedMetal();
  const ivory = new THREE.Color("#dedbd4"), gray = new THREE.Color("#8491a0");
  const graphite = new THREE.Color("#3c4757"), red = new THREE.Color("#c34332");
  const axle = [0, 0, Math.PI / 2], barrel = [Math.PI / 2, 0, 0];
  // All sixteen legs use the same three rigid pieces. Keep the original
  // transform hierarchy for footstep audio, but draw four legs per walker at once.
  const legParts = ["hip", "knee", "ankle"].map((joint, index) => {
    const batch = makeCraftBatch(plates, .042);
    if (index < 2) {
      batch.box(graphite, [6, 22, 5.8], [0, -11, 0]);
      batch.put(ivory, new THREE.CylinderGeometry(index ? 4 : 5.8, index ? 6.2 : 4.1, 15, 6),
        [0, index ? -11.8 : -8.4, 0]);
      batch.box(gray, [3.8, 15, 1.7], [0, -11, 3.91]);
      cylinder(batch, graphite, index ? 5.1 : 6.4, 10.5, [0, -1.1, 0], axle);
      cylinder(batch, ivory, index ? 3.7 : 4.6, 11.4, [0, -1.1, 0], axle);
      for (const side of [-1,1]) batch.put(gray, new THREE.CircleGeometry(2.6,8),
        [side*5.73,-1.1,0], [0,side*Math.PI/2,0]);
    } else {
      batch.put(graphite, new THREE.CylinderGeometry(4,5,4,8), [0,0,0]);
      batch.put(ivory, new THREE.CylinderGeometry(5.7,8,3.7,8), [0,-2.7,1.3]);
      batch.box(gray, [10,1.25,13], [0,-4.4,3.1]);
    }
    return { joint, pieces: batch.compile().children };
  });
  // Same armored cabin and cannon geometry on all four chassis. The moving
  // joints, independent gun damage and port markers stay on each instance.
  const hull = makeCraftBatch(plates, .038);
  hull.put(graphite, loft([[-25,0,0,10,9],[-16,0,0,16,13],[18,0,0,16,13],[24,0,0,12,10]],8,.35), [0,64,0]);
  hull.box(graphite,[28,6,42],[0,51,-1]);
  for (const z of [-16,0,16]) {
    const taper = z < 0 ? 10 : 16.9;
    hull.put(ivory,loft([[z-7.55,0,0,taper,taper*.82],[z,0,0,17,14],
      [z+7.55,0,0,z>0?13:16.9,z>0?11:14]],8,.33),[0,64,0]);
  }
  hull.box(gray,[13,1,26],[0,78,-1]);
  hull.box(red,[3,.66,9],[0,78.61,6]);
  cylinder(hull,graphite,6.3,11,[0,63,27],barrel,true);
  cylinder(hull,gray,6.75,2,[0,63,26],barrel);
  hull.put(ivory,loft([[29,0,0,7.3,5.6],[33,0,0,9,7],[42,0,-.6,8.3,5.7],
    [48,0,-2,5.9,3.2]],8,.36),[0,62,0]);
  hull.box(red,[3,1.1,7],[0,68.18,37],[.14,0,0]);
  hull.box(graphite,[10.8,3.25,2.5],[0,61.4,47.35],[.22,0,0]);
  hull.box(lamps,[8.4,1.07,.65],[0,61.64,48.79],[.22,0,0]);
  hull.box(graphite,[10,3,8],[0,56,42]);
  for (const s of [-1,1]) {
    hull.box(gray,[2.3,6.6,9],[s*8,61.6,37],[.13,0,0]);
    hull.box(lamps,[.5,1,3],[s*9.18,61.4,35]);
    hull.box(red,[1.2,9,2.8],[s*16.69,65,12]);
    hull.box(gray,[.86,9,5],[s*16.8,65,-11]);
    hull.box(graphite,[1.1,6.7,12],[s*16.8,60.9,0]);
    for (let k=0;k<3;k++) {
      hull.box(gray,[.77,.62,11],[s*17.39,59+k*1.77,0]);
      hull.box(lamps,[.94,1.2,3],[s*16.52,56,8+k*4]);
    }
  }
  const shell = hull.compile();
  const hardware = makeCraftBatch(plates, .053);
  hardware.box(gray,[4,5,6],[0,0,-1.4]);
  cylinder(hardware,graphite,1.47,10,[0,0,5],barrel,true);
  cylinder(hardware,ivory,2,2.8,[0,0,10],barrel);
  hardware.put(graphite,new THREE.CircleGeometry(1.34,8),[0,0,11.44]);
  const cannon = hardware.compile();
  const charge = new THREE.SphereGeometry(2.2,8,5);
  const target = new THREE.TorusGeometry(4.1,.64,6,16);
  const walkers = placements.map(([x, z], i) => {
    const root = new THREE.Group();
    const chassis = new THREE.Group();
    root.add(chassis);
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.position.set(3, .18, 6);
    root.add(shadow);
    scene.add(root);
    chassis.add(shell.clone());
    const legs = [];
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const hip = new THREE.Group(), knee = new THREE.Group(), ankle = new THREE.Group();
      hip.position.set(side * 12.7, 51, end * 15);
      knee.position.y = -24;
      ankle.position.y = -22;
      hip.add(knee); knee.add(ankle); chassis.add(hip);
      legs.push({ hip, knee, ankle, phase: (side === end ? 0 : Math.PI) + end * .27 });
    }
    const legMeshes = legParts.map(({ pieces }) => pieces.map(({ geometry, material }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, legs.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 27, 0), 48);
      chassis.add(mesh);
      return mesh;
    }));
    const guns = [-1, 1].map((side, j) => {
      const model = new THREE.Group();
      model.position.set(side * 9.7, 59, 41);
      chassis.add(model);
      model.add(cannon.clone());
      const muzzle = new THREE.Mesh(charge, amber);
      muzzle.position.z = 12;
      model.add(muzzle);
      return { kind: "gun", model, muzzle, position: new THREE.Vector3(), barrel: new THREE.Vector3(), velocity: new THREE.Vector3(),
        radius: 5.8, j, heavy: true };
    });
    const weak = HOTH_TARGETS[i];
    const marker = new THREE.Mesh(target, weakLight);
    marker.position.fromArray(weak.offset);
    const normal = new THREE.Vector3(...weak.normal).normalize();
    marker.quaternion.setFromUnitVectors(forward, normal);
    chassis.add(marker);
    const port = { ...weak, kind: "port", model: marker, position: new THREE.Vector3(), velocity: new THREE.Vector3(),
      normal, radius: 4.9, index: i };
    return { root, chassis, legs, legMeshes, guns, port, x, z, i, fall: -1, nextBurst: 0, hull: new THREE.Box3(), head: new THREE.Box3() };
  });
  const guns = walkers.flatMap((walker) => walker.guns);
  const eruptions = createEruptions(scene,fireMap);
  const defense = createDefense(scene, batteries, walkers, plates, lamps, eruptions);

  const jointMatrix = new THREE.Matrix4();
  function positionWalker(walker, age, cue) {
    const { root, chassis, port, i, x, z, legs } = walker;
    const walking = walker.fall < 0;
    const advance = Math.min(130, age * (2 + i * .27));
    const marching = walking && advance < 130;
    root.position.set(x, hothSnow(x, z + advance), z + advance);
    const cycle = age * 1.28 + i * 1.5;
    const falling = THREE.MathUtils.smoothstep(walker.fall, .18, 2.7);
    chassis.position.y = Math.cos(cycle * 2) * .56 - 30 * falling;
    chassis.rotation.z = (i % 2 ? -1 : 1) * falling * 1.06;
    chassis.rotation.x = falling * (i % 2 ? -.33 : .43);
    for (const { hip, knee, ankle, phase: step } of legs) {
      const stride = Math.sin(cycle + step);
      hip.rotation.x = walking ? (marching ? .23 * stride : 0) : .21 + falling * (stride > 0 ? 1 : -.65);
      knee.rotation.x = walking ? (marching ? -.24 * Math.max(0, stride) : 0) : -.65 * falling;
      ankle.rotation.x = -(hip.rotation.x + knee.rotation.x) * .76;
    }
    root.updateMatrixWorld(true);
    for (const [index, leg] of legs.entries()) {
      jointMatrix.identity();
      for (let j = 0; j < legParts.length; j++) {
        jointMatrix.multiply(leg[legParts[j].joint].matrix);
        for (const mesh of walker.legMeshes[j]) mesh.setMatrixAt(index, jointMatrix);
      }
    }
    for (const meshes of walker.legMeshes) {
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    }
    if (marching) {
      for (const leg of legs) {
        const lifted = Math.sin(cycle + leg.phase) > 0;
        if (leg.lifted !== undefined && lifted !== leg.lifted && cue) {
          leg.ankle.getWorldPosition(foot);
          cue(lifted ? "servo" : "step", foot, .87 + walker.i * .04);
        }
        leg.lifted = lifted;
      }
    }
    port.model.getWorldPosition(port.position);
    port.velocity.set(0, 0, walking && advance < 130 ? 2 + i * .27 : 0);
    for (const gun of walker.guns) {
      gun.model.getWorldPosition(gun.position);
      gun.muzzle.getWorldPosition(gun.barrel);
      gun.velocity.copy(port.velocity);
    }
    walker.hull.min.set(x - 16, root.position.y + 50, root.position.z - 25);
    walker.hull.max.set(x + 16, root.position.y + 77, root.position.z + 23);
    walker.head.min.set(x - 8.2, root.position.y + 55.5, root.position.z + 38);
    walker.head.max.set(x + 8.2, root.position.y + 68.5, root.position.z + 48);
  }

  function reset() {
    phase = "active"; remaining = walkers.length; clock = finale = 0;
    for (const walker of walkers) {
      walker.fall = -1;
      for (const leg of walker.legs) leg.lifted = undefined;
      walker.port.model.visible = true;
      for (const gun of walker.guns) {
        gun.model.visible = true; gun.hits = gun.charging = 0;
        gun.cooldown = 1.4 + walker.i * .61 + gun.j * .97;
        gun.armor = tuningRate < .9 ? 3 : 2;
      }
      positionWalker(walker, 0);
    }
    eruptions.reset();
    defense.reset();
  }

  function canApproach(position, port) {
    return Boolean(port?.model.visible && delta.copy(position).sub(port.position).normalize().dot(port.normal) > .28);
  }

  function choosePort(position, aim) {
    let best, priority = -Infinity;
    for (const { port } of walkers) {
      if (!port.model.visible) continue;
      const distance = port.position.distanceTo(position);
      const facing = canApproach(position, port);
      const dot = delta.copy(port.position).sub(position).normalize().dot(aim);
      const quality = dot * 1.7 - distance / 1450 + (facing && dot > .74 ? .50 : 0);
      if (quality > priority) { priority = quality; best = port; }
    }
    return best;
  }

  function hitPort(port, burst) {
    const walker = walkers[port.index];
    if (walker.fall >= 0) return false;
    walker.fall = 0;
    walker.nextBurst = .18;
    walker.port.model.visible = false;
    for (const gun of walker.guns) { gun.model.visible = false; gun.charging = 0; }
    eruptions.pop(port.position,port.normal,32,clock,false,walker.chassis);
    burst(port.position, 19);
    if (--remaining) return false;
    subject.copy(port.position);
    phase = "crashing";
    return true;
  }

  function hitGun(gun) {
    if (!gun.model.visible || ++gun.hits < gun.armor) return false;
    gun.model.visible = false;
    gun.charging = 0;
    return true;
  }

  function update(dt, ship, velocity, fire, burst, cue) {
    if (phase === "defeated") return;
    clock += dt;
    if (phase === "crashing" && (finale += dt) >= 4.8) phase = "defeated";
    // One head cannon telegraphs its shot at a time, independent of the crossfire in the distance.
    let charging = guns.some((gun) => gun.charging > 0);
    for (const walker of walkers) {
      if (walker.fall >= 0) {
        walker.fall += dt;
        positionWalker(walker, walker.impactAge ??= clock);
        if (walker.fall >= walker.nextBurst && walker.fall < 3.7) {
          const side = Math.floor(walker.nextBurst * 2.5) % 2 ? -1 : 1;
          point.set(side*16,63,Math.cos(walker.fall*6)*16).applyMatrix4(walker.chassis.matrixWorld);
          delta.set(side,.5,0).transformDirection(walker.chassis.matrixWorld);
          eruptions.pop(point,delta,29,clock,false,walker.chassis);
          burst(point, 19);
          walker.nextBurst += .4;
        }
        continue;
      }
      positionWalker(walker, clock, cue);
      for (const gun of walker.guns) {
        if (!gun.model.visible) continue;
        const inRange = gun.position.distanceToSquared(ship.position) < 445 ** 2;
        if (inRange) {
          point.copy(ship.position).addScaledVector(velocity, .17);
          gun.model.lookAt(point);
          gun.muzzle.getWorldPosition(gun.barrel);
        } else if (!gun.charging) defense.aimAtBase(gun);
        gun.cooldown -= dt;
        if (gun.charging > 0) {
          gun.charging = Math.max(0, gun.charging - dt);
          if (!gun.charging) {
            gun.cooldown = (3.4 + gun.j * .36) * tuningRate;
            if (inRange) fire({ ...gun, position: gun.barrel }, point, 2, 222);
          }
        } else if (inRange && !charging && gun.cooldown <= 0) {
          gun.charging = .62;
          charging = true;
        }
        gun.muzzle.visible = gun.charging > 0;
      }
    }
    defense.update(dt,clock,ship,cue);
    eruptions.draw(clock);
  }


  function distanceToHull(ray, limit = HOTH_REACH) {
    let closest = Infinity;
    for (const walker of walkers) {
      if (walker.fall >= 0) continue;
      for (const box of [walker.hull, walker.head]) {
        if (box.containsPoint(ray.origin)) return 0;
        if (ray.intersectBox(box, hit)) closest = Math.min(closest, hit.distanceTo(ray.origin));
      }
    }
    const reach = Math.min(closest, limit);
    const stride = Math.min(14, reach / 4);
    if (stride <= 0) return reach;
    for (let t = Math.min(2, reach); t <= reach; t = Math.min(t + stride, reach)) {
      ray.at(t, point);
      if (point.y < hothSnow(point.x, point.z)) return t;
      if (t === reach) break;
    }
    return closest;
  }

  function separateShip(position) {
    const ground = hothSnow(position.x, position.z) + 4.2;
    if (position.y < ground) { position.y = ground; return true; }
    for (const walker of walkers) {
      if (walker.fall < 0 && (walker.hull.containsPoint(position) || walker.head.containsPoint(position))) {
        position.y = walker.hull.max.y + 5;
        return true;
      }
    }
    return false;
  }

  reset();
  return { name: "Hoth walkers", subject, guns, walkers, batteries, reset() { for (const walker of walkers) delete walker.impactAge; reset(); },
    choosePort, canApproach, hitPort, hitGun, update, distanceToHull, separateShip,
    draw(camera) { sky.position.copy(camera.position); },
    get phase() { return phase; }, get remaining() { return remaining; }
  };
}
