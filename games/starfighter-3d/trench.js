import * as THREE from "three";
import { armor, glow, makeCraftBatch, paintedMetal } from "./craft-geometry.js";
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
const WIDE_SHOT = 4.35;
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

const BAY = 80;
const FIRST_BAY = BULKHEAD_FACE+43;
const BAY_COUNT = 43;

// Reuse the same bays in both directions. Only the nearby bays get pipes,
// heat sinks and service hardware. No per-frame sorting or geometry creation.
function lineBays(deck, build, count) {
  const meshes = build.compile().children.map(({material,geometry})=>{
    const mesh=new THREE.InstancedMesh(geometry,material,count);
    mesh.frustumCulled=false;
    deck.add(mesh);
    return mesh;
  });
  const matrix=new THREE.Matrix4();
  let last;
  return cameraZ=>{
    const first=THREE.MathUtils.clamp(Math.round((cameraZ-FIRST_BAY)/BAY)-Math.floor(count/2),0,BAY_COUNT-count);
    if (last===first) return;
    last=first;
    for (let i=0;i<count;i++) {
      matrix.makeTranslation(0,0,FIRST_BAY+(first+i)*BAY);
      for (const mesh of meshes) mesh.setMatrixAt(i,matrix);
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate=true;
  };
}

function stationDeck(scene) {
  const deck = new THREE.Group();
  scene.add(deck);
  // One mipmapped panel sheet instead of evaluating three procedural finishes
  // per fragment on every wall. Color variation is baked into the vertices.
  const paint=paintedMetal();
  paint.roughness=.79;
  paint.metalness=.19;
  const metal = new THREE.Color("#8e9cab"), steel = new THREE.Color("#596981");
  const shade = new THREE.Color("#2b374b"), recess = new THREE.Color("#111b2c");
  const stripe = new THREE.Color("#ad4637"), silver = new THREE.Color("#bfccdc");
  const lamps=glow("#ffe1ae"), ice=glow("#86d9ff"), amber=glow("#ff883c");
  // A soft chase towards the port, sampled once per vertex. Static arrows
  // still give the direction while the chase is between markers.
  const sweep={value:0};
  ice.onBeforeCompile=shader=>{
    shader.uniforms.runTime=sweep;
    shader.vertexShader="uniform float runTime; varying float guide;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>", `#include <begin_vertex>
      float phase=fract((position.z+instanceMatrix[3].z+runTime*182.)/320.);
      guide=1.-smoothstep(.02,.25,abs(phase-.5));`
    );
    shader.fragmentShader="varying float guide;\n"+shader.fragmentShader.replace(
      "#include <color_fragment>", `#include <color_fragment>
      diffuseColor.rgb=mix(diffuseColor.rgb*.65,vec3(.82,.97,1.),guide);`
    );
  };
  const base=makeCraftBatch(paint,1/108);
  const bay=makeCraftBatch(paint,1/43), close=makeCraftBatch(paint,1/27);
  const depth=BULKHEAD_FACE+5050;
  base.box(metal,[TRENCH_HALF*2+.06,48,depth],[0,-24,(BULKHEAD_FACE-5050)/2]);
  base.box(shade,[TRENCH_HALF*2,8,8700],[0,TRENCH_FLOOR-4,-700]);
  base.box(shade,[TRENCH_HALF*2+.25,47,2.6],[0,-23.5,BULKHEAD_FACE+1.22]);
  base.box(steel,[32,13,HOOD_FRONT-BULKHEAD_FACE],[0,-6.5,(HOOD_FRONT+BULKHEAD_FACE)/2]);
  // The two long runs frame the safe lane even before the port opens.
  for (const s of [-1,1]) {
    base.box(metal,[4500,48,8700],[s*(2250+TRENCH_HALF),-24,-700]);
    base.box(recess,[12,.4,3440],[s*30,-46.7,FIRST_BAY+1680]);
    base.box(steel,[5,1.3,3440],[s*29,-46.15,FIRST_BAY+1680]);
    base.box(recess,[.45,39,3440],[s*42.86,-23,FIRST_BAY+1680]);
    // Paired edge markers, inset service bays and a dark sill at deck level.
    bay.box(shade,[7,3,79],[s*45.7,1,0]);
    bay.box(silver,[7.5,1,66],[s*45.7,2.9,2]);
    bay.box(ice,[1,.65,12],[s*42.45,3.5,23]);
    bay.box(steel,[2,31,14],[s*41.8,-17,31]);
    bay.box(steel,[2,8,64],[s*41.8,-6,-9]);
    bay.box(metal,[2.5,9,47],[s*41.7,-18,-9]);
    bay.box(ice,[.65,1.25,11],[s*40.55,-7,7]);
    bay.box(lamps,[.7,1.4,6],[s*40.46,-15.5,31]);
    bay.box(ice,[1.25,.28,14],[s*22,-46.72,-21]);
    // Dark recesses behind the light strips make them legible
    // without extra bloom, shadow or reflection passes.
    close.box(shade,[2.8,10,8],[s*41.5,-22,31]);
    close.box(recess,[1,6,17],[s*40.5,-18,-13]);
    for (let k=0;k<4;k++) close.box(lamps,[.42,3.15,.93],[s*39.9,-18,-18+k*3.4]);
    for (let k=0;k<2;k++) {
      close.put(k ? metal : steel,new THREE.CylinderGeometry(1.07,1.07,BAY,7,1,true),
        [s*41.25,-29-k*4,0],[Math.PI/2,0,0]);
      close.box(silver,[3.2,10,1.8],[s*41.5,-31,-24+k*35]);
      close.box(steel,[13,1,3],[s*31,-45.7,-9+k*34]);
    }
    close.box(steel,[2.9,6,78],[s*41.5,-41,0]);
    for (let k=0;k<4;k++) {
      close.box(ice,[.45,.67,3.9],[s*39.98,-40,-33+k*20]);
      close.box(steel,[3.7,1.35,2.4],[s*44.5,3.49,-29+k*20]);
    }
    close.box(shade,[25,2.7,48],[s*63,1,-2]);
    close.box(metal,[23,1.7,46],[s*63,2.7,-2]);
    close.box(recess,[15,.5,25],[s*63,3.58,-6]);
    for (let k=0;k<5;k++) close.box(steel,[14,.85,1.8],[s*63,4,-15+k*4.4]);
    close.box(stripe,[19,.13,5],[s*61,.12,31]);
    close.box(stripe,[19,.13,1.35],[s*61,.12,26]);
    // Angled arrows always point toward decreasing Z, even on a return pass.
    for (const sign of [-1,1]) {
      close.box(ice,[.48,.86,6.2],[s*40.12,-18+sign*1.75,6],[-sign*.62,0,0]);
    }
  }
  const farBays=lineBays(deck,bay,BAY_COUNT), nearBays=lineBays(deck,close,13);
  farBays(0);
  nearBays(0);
  // Amber marks the solid hood and end wall. Leave the original firing lane open.
  for (const s of [-1,1]) {
    base.box(steel,[4,28,22],[s*16.8,-13.8,EXHAUST_Z+2]);
    base.box(metal,[10,43,3.8],[s*34,-21,BULKHEAD_FACE+2]);
    base.box(shade,[7,36,1],[s*34,-21,BULKHEAD_FACE+4]);
    base.box(stripe,[9,.20,8],[s*34,.13,BULKHEAD_FACE-9]);
    base.box(recess,[30,.34,5.5],[s*16,.13,BULKHEAD_FACE-3]);
    for (let k=0;k<6;k++) {
      base.box(amber,[2,.24,5],[s*(3+k*5),.4,BULKHEAD_FACE-3],[0,s*.45,0]);
    }
    for (let k=0;k<6;k++) {
      base.box(amber,[6.5,1.75,.55],[s*34,-7-5.4*k,BULKHEAD_FACE+4.6],[0,0,s*.43]);
    }
    base.box(amber,[.9,21,.45],[s*16.8,-15,EXHAUST_Z+13.22]);
    for (let k=0;k<6;k++) {
      base.box(shade,[2.8,4,.58],[s*(1.6+k*2.53),-9,HOOD_FRONT+.17]);
      base.box(amber,[1.33,3.2,.38],[s*(1.6+k*2.53),-9,HOOD_FRONT+.54],[0,0,s*.33]);
    }
    for (const z of [305,490,875,1325,1705,2070]) {
      base.box(steel,[5,9,7.7],[s*48,4.1,EXHAUST_Z+z]);
      base.box(lamps,[2.9,.46,1.83],[s*47.2,8.65,EXHAUST_Z+z]);
    }
  }
  // Raised machinery, communications towers and red identification bands
  // break up the skyline outside the flyable channel.
  const features = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({
    roughness:.84,metalness:.18
  }),640);
  const marker=new THREE.Object3D();
  let count=0;
  function block(x,y,z,w,h,d,tint) {
    marker.position.set(x,y,z);
    marker.scale.set(w,h,d);
    marker.updateMatrix();
    features.setMatrixAt(count,marker.matrix);
    features.setColorAt(count++,tint);
  }
  for (let i=0;i<420;i++) {
    const lane=i%12;
    const z=-3260+Math.floor(i/12)*142+Math.sin(i*1.92)*38;
    const x=(lane<6?1:-1)*(142+(lane%6)*127+Math.sin(i*.71)*26);
    const h=2+i%7, w=42+i%39, d=48+(i*11)%58;
    block(x,h*.5-.15,z,w,h,d,i%4 ? steel : metal);
    if (i%3===0) block(x,h+1.9,z,w*.75,4,d*.7,metal);
    if (i%19===0) {
      const height=21+i%31;
      block(x,h+height*.5,z,20,height,23,steel);
      block(x,h+height,z,26,5,29,metal);
      block(x,h+height+11,z,1.9,20,1.9,steel);
      base.box(lamps,[15,1.5,24],[x,h+height-4,z]);
      base.box(amber,[2.25,2.25,2.25],[x,h+height+21,z]);
    }
  }
  features.count=count;
  deck.add(features,base.compile());
  return { deck, nearBays, sweep, paint, lamps, panels:armor("#748598"), shadow:armor("#222e40") };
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
  const { deck, nearBays, sweep, paint, lamps, panels, shadow } = stationDeck(scene);
  const fireworks = createEruptions(scene, fire);
  const wide = wideStation(scene, fire);
  const velocity = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const subject = new THREE.Vector3();
  const bank = new THREE.Quaternion();
  const gunAim = new THREE.Matrix4();
  const shield = new THREE.Group();
  deck.add(shield);
  const port = { kind: "port", position: shield.position, velocity, radius: 7.4, model: shield };
  const approach = new THREE.Group();
  approach.position.set(0, 13, EXHAUST_Z + 490);
  deck.add(approach);
  const guide = { kind: "guide", position: approach.position, model: approach };
  const aperture = new THREE.Mesh(new THREE.TorusGeometry(7.45, .88, 7, 32), glow("#74ffca"));
  const trap = new THREE.Group();
  shield.add(trap, aperture);
  boxMesh(trap, shadow, [22, 6.7, 7], [0, -10.5, -4]);
  boxMesh(trap, panels, [16, 4.2, 6], [0, 10.3, -4]);
  boxMesh(trap, glow("#020815"), [15, 15, .2], [0, 0, -.8]);
  boxMesh(trap, lamps, [12, .44, .3], [0, 9.6, .04]);
  const guidance = glow("#74ffca");
  const lights = makeCraftBatch();
  lights.put(shadow,new THREE.TorusGeometry(9,1.6,6,24),[0,-28,EXHAUST_Z-1]);
  lights.put(guidance,new THREE.TorusGeometry(4.6,.24,5,24),[0,-28,EXHAUST_Z-.5]);
  for (let i=0;i<12;i++) {
    const a=i*Math.PI/6;
    lights.box(panels,[1.85,2.35,2.1],[Math.sin(a)*9.5,-28+Math.cos(a)*9.5,EXHAUST_Z],[0,0,-a]);
  }
  const hatch = boxMesh(shield, panels, [18, 19, 2.2], [0, 0, 1.2]);
  boxMesh(hatch, lamps, [12, .9, .31], [0, 1.4, 1.24]);
  for (const side of [-1, 1]) {
    for (const z of [25,46,68,93,128,171,228,295,355,444,520,625,745,875,1015,1165,1325,1505,1705,1915,2070]) {
      lights.box(guidance,[2,.25,11],[side*16,TRENCH_FLOOR+.24,EXHAUST_Z+z],[0,side*.53,0]);
      lights.box(guidance,[.55,1.2,10],[side*39.7,-24.7,EXHAUST_Z+z]);
    }
    for (const z of [305, 490, 875, 1325, 1705, 2070]) {
      lights.box(guidance, [2.65, .85, 1.6], [side * 47.2, 9, EXHAUST_Z + z]);
    }
  }
  const runway = lights.compile();
  deck.add(runway);
  const turret = makeCraftBatch(paint,1/14);
  const gunMetal = new THREE.Color("#7d90a7"), bore = new THREE.Color("#202636");
  turret.box(gunMetal,[10,5.7,8.3],[0,-.8,1]);
  turret.box(bore,[8,1.5,6],[0,2,1]);
  for (const s of [-1,1]) {
    turret.box(new THREE.Color("#b53f2b"),[1.3,4.9,7.6],[s*4.9,-.6,1]);
    turret.put(bore,new THREE.CylinderGeometry(.94,1.25,10,7),[s*2,.9,-4],[Math.PI/2,0,0]);
    turret.box(gunMetal,[2.3,2.35,2],[s*2,.9,-8]);
  }
  const turretHead = turret.compile();
  const guns = [[-61, 7, 65], [61, 7, -350], [-61, 7, -779]].map((position, i) => {
    const mount = new THREE.Vector3(...position);
    const body = new THREE.Group();
    body.position.copy(mount);
    deck.add(body);
    boxMesh(deck, shadow, [12, 6, 14], [mount.x, 2.5, mount.z]);
    body.add(turretHead.clone());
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
  function update(dt, ship, playerVelocity, fire, burst, cue) {
    if (phase === "crashing") {
      if (crashAge < WIDE_SHOT && crashAge + dt >= WIDE_SHOT) cue?.("station");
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
      if (crashAge<WIDE_SHOT) fireworks.draw(crashAge);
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
      gun.model.quaternion.setFromRotationMatrix(gunAim.lookAt(gun.position,ship.position,UP));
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
    sweep.value=clock+crashAge;
    if (deck.visible) nearBays(camera.position.z);
    if ((phase === "crashing" && crashAge >= WIDE_SHOT) || phase === "defeated") {
      deck.visible = false;
      wide.draw(camera, crashAge - WIDE_SHOT);
    }
  }
  reset();
  return { name: "Death Star", subject, guns, port, guide, reset, start, update, draw, hitGun, defeat, frontFacing, needsApproach,
    distanceToHull, separateShip, keepOverDeck, get open() { return openAge >= .8; }, get phase() { return phase; } };
}
