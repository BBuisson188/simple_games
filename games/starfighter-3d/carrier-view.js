import * as THREE from "three";
import { mapPanels, paintArmor } from "./fighter-finish.js";
import { armor, glow, loft, makeCraftBatch, paintedMetal, plate } from "./craft-geometry.js";

const TAU = 2 * Math.PI;
const SWATH = 0.53;
const IRONWAKE = "Control Ship";
const LONGBOW = "Destroyer";

function ring(parent, material, position, radius, thickness) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness, 7, 32), material);
  mesh.position.copy(position);
  parent.add(mesh);
  return mesh;
}

function deck(batch, material, outline, y, depth) {
  batch.put(material, plate(outline.map(([x, z]) => [x, -z]), depth), [0, y, 0], [-Math.PI / 2, 0, 0]);
}

function polar(radius, angle, y) {
  return [radius * Math.sin(angle), y, -radius * Math.cos(angle)];
}

// Sweep the exposed edges of the decks instead of stacking solid rings.
// Order a profile from the inner lip across the top, then down the outer wall.
function band(batch, color, from, to, steps, profile) {
  const vertices = [];
  for (let i = 0; i < steps; i++) {
    const a = from + (to - from) * i / steps;
    const b = from + (to - from) * (i + 1) / steps;
    for (let j = 1; j < profile.length; j++) {
      const [r, y] = profile[j-1], [s, h] = profile[j];
      const p = polar(r, a, y), q = polar(r, b, y), u = polar(s, b, h), v = polar(s, a, h);
      vertices.push(...p,...q,...u, ...p,...u,...v);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  batch.put(color, geo);
}

function ironwake(b, m) {
  const end = TAU - SWATH;
  const count = 14;
  const section = (end - SWATH) / count;
  const hullPieces = [];
  const sweep = (color, profile) => band(b, color, SWATH, end, 42, profile);
  sweep(m.dark, [[42,-5],[42,5],[48,6],[62,6],[65,4],[65,-4],[61,-6],[47,-6],[42,-5]]);
  sweep(m.slate, [[41.8,2],[41.8,5.2],[46,7.2],[59,7.2],[64,5.6],[66.2,2.7],[66.2,2]]);
  sweep(m.edge, [[66.2,-2],[66.2,-3.6],[61,-6.9],[48,-6.9],[41.8,-5],[41.8,-2]]);
  sweep(m.blue, [[63.95,5.68],[65.7,3.3]]);
  sweep(m.blue, [[59,-7],[55,-7]]);
  sweep(m.light, [[46,7.4],[47.3,7.4]]);
  for (let i = 0; i < count; i++) {
    const from = SWATH + i * section, to = from + section, mid = (from + to) / 2;
    const tile = (color, profile) => band(b,color,from+.012,to-.012,3,profile);
    tile(i%3 ? m.light : m.slate, [[49,7],[50,8.6],[59,8.6],[61,6.5]]);
    if (i%3 !== 1) tile(m.blue, [[52,8.68],[57,8.68]]);
    tile(m.slate, [[54,-7],[52,-8.1],[46,-6.7]]);
    // Deep hangar slots, divided by heavy braces. Lighting runs along
    // both rims so the pilot can still read the opening from underneath.
    const block = (color, size, r, h, angle = mid) =>
      b.box(color,size,polar(r,angle,h),[0,-angle,0]);
    block(m.edge,[2.4,5.4,2.2],65.3,0,from+.018);
    block(m.window,[i%2 ? 8 : 4,.47,.38],65.15,.58);
    block(m.accent,[2.6,.52,.38],65.15,-.78,mid+.085);
    block(m.window,[7,.49,.38],41.86,.33);
    block(m.dark,[5,.9,2.9],45,6.91);
    block(m.edge,[2.4,.94,5],56,8.34,mid+.10);
    block(m.window,[3,.3,1.15],49,-8.03);
    hullPieces.push([polar(54, mid, 0.5), [54.5 * section, 15, 22.7], -mid]);
  }
  for (const side of [-1,1]) {
    const a = side*SWATH;
    const cap = (color,size,r,h,advance) => {
      const [x,y,z] = polar(r,a,h);
      b.box(color,size,[x-side*advance*Math.cos(a),y,z-advance*Math.abs(Math.sin(a))],[0,-a,0]);
    };
    cap(m.slate,[4.2,12.4,22.4],54,0,0);
    cap(m.black,[1.6,8.9,18],54,.2,2.1);
    cap(m.edge,[1.2,1.5,19],54,-3.2,3);
    cap(m.window,[.5,.63,14],54,3.26,3);
    for (let k=0;k<4;k++) cap(m.accent,[.65,2.5,.82],48+k*3.9,-.16,3.02);
  }
  deck(b,m.edge,[[-13,54],[13,54],[9,25],[16,9],[-16,9],[-9,25]],0,10);
  b.box(m.blue,[12,1.7,30],[0,5,30]);
  for (const s of [-1,1]) b.box(m.window,[.65,.37,19],[s*7,-5.02,31]);

  // Orbital command module with an equatorial belt and armored polar caps.
  b.put(m.slate,new THREE.SphereGeometry(16.6,24,15),[0,.35,-9.8]);
  const collar = (color,top,bottom,h,y) =>
    b.put(color,new THREE.CylinderGeometry(top,bottom,h,24,1,true),[0,y,-9.8]);
  collar(m.dark,16.9,16.9,5,.35);
  collar(m.blue,16.98,16.98,2,.5);
  collar(m.light,16.5,17.27,1,3.1);
  collar(m.edge,17.27,16.5,1,-2.4);
  collar(m.blue,10.4,13.5,3.1,11.7);
  collar(m.dark,13.7,10.2,3.4,-11.3);
  for (let i=0;i<16;i++) {
    const angle = i*TAU/16;
    const [x,y,z] = polar(17,angle,-1);
    b.box(m.window,[3.8,.48,.42],[x,y,z-9.8],[0,-angle,0]);
  }
  b.put(m.dark,loft([[-31,0,0,8,8],[-28,0,0,9,9],[-22,0,0,12,12]],16,1));
  b.put(m.light,new THREE.CylinderGeometry(8.55,9.4,1.8,16),[0,0,-29.4],[-Math.PI/2,0,0]);
  // Tiered flag bridge and twin comms masts.
  b.box(m.edge,[14,10,18],[0,10.5,10]);
  b.box(m.light,[17,2,14],[0,15.7,10]);
  b.box(m.dark,[20,3,8],[0,17.9,9]);
  b.box(m.window,[17,.65,8.22],[0,18,9]);
  b.box(m.slate,[21.5,1.6,9],[0,20,9]);
  for (const s of [-1,1]) {
    b.box(m.blue,[3,4.3,9],[s*7,17,10]);
    b.beam(m.edge,[s*7,19,10],[s*7,27,11],1);
    b.box(m.accent,[.96,1.15,.87],[s*7,27,11]);
  }
  for (const x of [-12,0,12]) {
    b.box(m.dark,[9,8,8],[x,0,63.3]);
    b.box(m.edge,[7.7,6,2],[x,0,67]);
    b.box(m.window,[6.5,3.1,.45],[x,0,68.1]);
  }
  hullPieces.push([[0, 0.8, 29], [23, 13.2, 50], 0], [[0, 0.3, -6.8], [29.2, 20.6, 42], 0],
    [[0, 1, -26], [18, 12.8, 5.4], 0], [[0, 13.9, 10], [13.9, 10.4, 15.5], 0]);
  return { name: IRONWAKE, port: [0, 0, -31.2], mounts: [polar(52, -1.03, 13.1), polar(52, 1.03, 13.1)], hullPieces,
    tilt: [-0.34, 0.11, 0.075] };
}

function longbow(b, m) {
  // Broad chamfered wedge, separated by the unlit equatorial service trench.
  const outline = [[-5,-72],[5,-72],[67,36],[65,45],[44,49],[-44,49],[-65,45],[-67,36]];
  const inset = outline.map(([x,z]) => [x*.94, z*.965]);
  deck(b, m.black, inset, 0, 5.6);
  deck(b, m.edge, outline, -3.42, 1.48);
  deck(b, m.light, outline, 3.35, 1.6);
  deck(b, m.slate, inset, -5.33, 2.4);
  deck(b, m.dark, [[0,-56],[24,5],[27,41],[-27,41],[-24,5]], -7.5, 3.7);
  b.box(m.black, [22,1.7,31], [0,-9.66,19]);
  b.box(m.window, [10,.26,20], [0,-10.6,19]);
  b.box(m.dark, [13.2,12.3,7.8], [0,0,-69.6]);

  // Folded armor slopes toward the spine instead of a stack of flat slabs.
  // Each triangle faces up and out; the same geometry is split for the finale.
  for (const s of [-1,1]) {
    const strip = (material, a, b1, c, d) => {
      const points = s > 0 ? [a,d,b1,b1,d,c] : [a,b1,d,b1,c,d];
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
      geometry.computeVertexNormals();
      b.put(material, geometry);
    };
    strip(m.slate, [0,5.3,-71], [s*5,4.1,-71], [s*66,4.1,36], [0,12.1,36]);
    strip(m.slate, [0,12.1,36], [s*66,4.1,36], [s*44,4.1,48], [0,8,48]);
    strip(m.edge, [s*5,4.1,-71], [s*5,3,-71], [s*66,3,36], [s*66,4.1,36]);
    strip(m.light, [s*1,5.68,-66], [s*4,5.32,-66], [s*17,8.29,9], [s*1,10.65,9]);
    const spine = (z) => [s*(1.1+(z+63)*.188), 6+(z+63)*.038, z];
    b.beam(m.edge, spine(-63), spine(4), .69, .85);
    for (let i=0; i<9; i++) {
      const z = -50 + i*10.4, x = 5+(z+71)*.57;
      const y = 5.3 + (z+71)*.064;
      const start = spine(z);
      b.beam(i%3 ? m.edge : m.light, [start[0],y-(y-4.1)*Math.abs(start[0])/x,z],
        [s*(x-1.5),4.29,z], .28, .42);
      if (i%2) b.box(m.light, [4+i*.54,.48,5.7], [s*x*.65,4.18+(y-4.1)*.35,z+2], [0,0,-s*.115]);
    }
    for (let i=0; i<22; i++) {
      const z = -63+i*4.66, x = s*(4.7+(z+69.48)*.53965);
      b.box(i%3 ? m.dark : m.edge, [1.45,3.9,1.23], [x,0,z], [0,s*.495,0]);
      if (i%4 !== 2) b.box(m.window, [.58,.41,1.4+i%3*.54], [x+s*1.5,i%2 ? 1.16 : -.84,z+2.3], [0,s*.495,0]);
    }
    b.beam(m.edge, [s*16,-7,-19], [s*42,-6.9,36], 1.6,.88);
    for (let i=0; i<5; i++) {
      b.box(m.dark, [7+i*3,1.05,3.8], [s*(18+i*4),-6.7,-20+i*13]);
      b.box(m.window, [1.6,.28,1.7], [s*(17+i*4),-7.29,-20+i*13]);
    }
  }

  // Recessed command terraces with narrow strips of lit hangars.
  for (let i=0; i<4; i++) {
    const w = 26-i*3.7, y = 10.6+i*3.48, z = -11+i*8.9;
    const terrace = [[-w*.54,z],[w*.54,z],[w,z+12],[w,39],[-w,39],[-w,z+12]];
    deck(b,m.dark,terrace,y,3.55);
    deck(b,i%2 ? m.light : m.slate,terrace.map(([x,t]) => [x*1.05,t-.72]),y+1.71,1.14);
    for (const s of [-1,1]) {
      b.box(m.window,[w*.34,.39,.43],[s*w*.29,y+.26,z-.18]);
      b.box(m.edge,[w*.24,1.46,6],[s*w*.72,y+2.5,z+13]);
      b.box(m.window,[.32,.41,4],[s*w,y+.05,z+14]);
    }
  }
  b.box(m.edge,[13,6.4,8],[0,25.4,29]);
  b.box(m.dark,[34,4.2,8],[0,30,29]);
  b.box(m.slate,[36,1.28,9],[0,28.06,29]);
  b.box(m.light,[35,1.1,9.3],[0,32.31,29]);
  b.box(m.edge,[12,1.9,5.3],[0,33.46,29]);
  b.box(m.light,[14,.65,6],[0,34.52,29]);
  b.box(m.slate,[5,4.1,2.5],[0,30,24.44]);
  for (const s of [-1,1]) {
    b.box(m.edge,[2,2.4,2],[s*13,33.5,29]);
    b.put(m.light,new THREE.IcosahedronGeometry(2.06,0),[s*13,35.45,29]);
    for (let i=0;i<5;i++) {
      b.box(m.slate,[1.38,3.1,1.16],[s*(3.8+i*2.89),30.1,25]);
      b.box(m.window,[1.08,.42,.28],[s*(5.24+i*2.89),30.4,24.94]);
    }
  }
  for (const x of [-28,0,28]) {
    b.put(m.dark,new THREE.CylinderGeometry(4.1,5.5,4,12),[x,0,48],[Math.PI/2,0,0]);
    b.put(m.accent,new THREE.CircleGeometry(3.36,12),[x,0,50.13]);
  }
  const hullPieces = [
    [[0, 0.25, -62], [16, 13, 21], 0], [[0, 1, -44], [38, 15, 21], 0],
    [[0, 0.5, -23], [63, 16.5, 24], 0], [[0, 0.5, 3], [91, 16.5, 30], 0],
    [[0, 0, 31], [123, 17.0, 29], 0], [[0, 14, 22], [28, 12.3, 28], 0]
  ];
  return { name: LONGBOW, port: [0, 0, -74.4], mounts: [[-25, 13.8, -16], [25, 13.8, -16], [-46, 13.8, 24], [46, 13.8, 24]], hullPieces,
    tilt: [-0.28, -0.19, 0.05] };
}

function damagedBattery(parent, mount, fire) {
  // Reuse the explosion atlas for a small, persistent plume. It stays on
  // the mount when the destroyed gun disappears from targeting.
  const plume = new THREE.Sprite(new THREE.SpriteMaterial({
    map: fire, transparent: true, depthWrite: false, toneMapped: false
  }));
  plume.position.copy(mount);
  plume.visible = false;
  parent.add(plume);
  return plume;
}

function controlArrival(warp) {
  // A single bounded sheet behind the ship, not a full-screen post effect.
  const material = new THREE.ShaderMaterial({
    uniforms: { progress: { value: 0 } }, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 p;
      uniform float progress;
      void main(){
        float t=progress;
        float heat=smoothstep(.0,.73,t);
        float pulse=1.-smoothstep(.0,.13,abs(t-.73));
        float fade=1.-smoothstep(.76,1.,t);
        float r=length(p);
        float lane=atan(p.y,p.x)*17.;
        float seed=fract(sin(floor(lane)*73.44)*571.37);
        float ray=1.-smoothstep(.0,.115,abs(fract(lane)-.5));
        float dash=fract(r*.84+seed+1.34*t);
        float streak=ray*smoothstep(.0,.27,dash)*(1.-smoothstep(.27,.31,dash))
          *smoothstep(.24,.64,t)*smoothstep(.05,.25,r)*(1.-smoothstep(.64,1.,r));
        float core=exp(-r*(23.-heat*14.));
        float lens=exp(-abs(p.y)*92.-abs(p.x)*3.);
        float shock=1.-smoothstep(.0,.031,abs(r-(.05+2.6*max(0.,t-.71))));
        vec3 blue=vec3(.14,.49,1.);
        vec3 radiance=blue*(core*2.+streak*1.7+lens*1.6+shock*smoothstep(.7,.75,t));
        radiance+=vec3(.85,.97,1.)*(core+lens*.48+pulse*exp(-r*3.));
        float edge=1.-smoothstep(.72,.99,r);
        gl_FragColor=vec4(radiance,edge*fade*smoothstep(.0,.17,t)*(.31+heat*.69));
      }`
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(365,365),material);
  sheet.position.z = 21;
  warp.add(sheet);
  return material.uniforms.progress;
}

function reactor(parent, port) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, toneMapped: false,
    vertexShader: `varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform float time;
      varying vec2 p;
      void main(){
        float r=length(p);
        float spokes=cos(atan(p.y,p.x)*12.+time*1.7);
        float charge=.74+.22*sin(time*4.);
        float shell=1.-smoothstep(.036,.128,abs(r-.81));
        float inner=(1.-smoothstep(.03,.085,abs(r-.51)))*smoothstep(-.8,.1,spokes);
        vec3 plasma=vec3(.08,1.,.79)*(shell+inner+charge*exp(-r*3.));
        gl_FragColor=vec4(vec3(.015,.061,.093)+plasma+vec3(.82,1.,1.)*(1.-smoothstep(.04,.26,r)),1.);
      }`
  });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(6.26,32),mat);
  lens.position.copy(port);
  lens.rotation.y = Math.PI;
  parent.add(lens);
  return lens;
}

export function createCarrierView(scene, flashTexture, variant = "ironwake", wreck = false, fire = flashTexture) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const hull = new THREE.Group();
  root.add(hull);
  const isLongbow = variant === "longbow";
  const hullScale = isLongbow ? 1.64 : 1;
  hull.scale.setScalar(hullScale);
  const paint = isLongbow ? null : paintedMetal();
  const materials = isLongbow ? {
    slate: armor("#999da4"), light: armor("#c2c2bf", .34), edge: armor("#626977", .56),
    dark: armor("#535968"), black: armor("#34394a"), window: glow("#ffe5a8"), accent: glow("#9bdfff")
  } : {
    slate: new THREE.Color("#a9b6ca"), light: new THREE.Color("#e3e5e8"), edge: new THREE.Color("#616f86"),
    dark: new THREE.Color("#303b50"), black: new THREE.Color("#141b27"), blue: new THREE.Color("#354eaa"),
    window: glow("#99e6ff"), accent: glow("#ffbb67")
  };
  if (isLongbow) {
    materials.dark.map = materials.black.map = materials.light.map = materials.slate.map = materials.edge.map = paintArmor();
  }
  function finish(batch) {
    const group = batch.compile();
    if (isLongbow) for (const mesh of group.children) if (mesh.material.map) mapPanels(mesh.geometry, .078);
    return group;
  }
  const batch = makeCraftBatch(paint,.067);
  const shape = isLongbow ? longbow(batch, materials) : ironwake(batch, materials);
  const port = new THREE.Vector3(...shape.port);
  const fittings = new THREE.Group();
  const warningRing = isLongbow ? null : new THREE.RingGeometry(.85,1,28);
  const warningLight = isLongbow ? null : glow("#ff6333");
  const guns = wreck ? [] : shape.mounts.map((xyz) => {
    const mount = new THREE.Vector3(...xyz);
    batch.box(materials.edge, [13, 3.45, 13], [mount.x, mount.y - 3.83, mount.z]);
    const body = new THREE.Group();
    body.position.copy(mount);
    fittings.add(body);
    const turret = makeCraftBatch(paint,.13);
    turret.put(materials.dark, loft([[-5.3, 0, 0, 3.9, 2.2], [-1.1, 0, 0, 5.35, 3.5],
      [4.52, 0, -0.02, 4.1, 2.55]], 8, 0.66));
    turret.box(materials.light, [7.5, 1.55, 5.0], [0, 2.31, -0.76]);
    if (isLongbow) {
      for (const x of [-1.94, 1.94]) turret.box(materials.edge, [1.67, 2.1, 9.8], [x, 0.26, -4.4]);
    } else {
      for (const s of [-1,1]) {
        turret.box(materials.blue,[2.8,5.7,7],[s*4.18,.12,-.5]);
        turret.box(materials.slate,[2.55,1.4,7.5],[s*4.18,2.7,-.5]);
        turret.put(materials.edge,new THREE.CylinderGeometry(1.4,1.4,8,8),[s*2,.2,-6],[Math.PI/2,0,0]);
        turret.box(materials.accent,[1.62,.55,1.1],[s*2,.2,-9.7]);
      }
    }
    body.add(finish(turret));
    const muzzle = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flashTexture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    }));
    muzzle.position.z = isLongbow ? -8.8 : -10.45;
    muzzle.visible = false;
    body.add(muzzle);
    const damage = isLongbow ? null : damagedBattery(fittings, mount, fire);
    const warning = isLongbow ? null : new THREE.Mesh(warningRing, warningLight);
    if (warning) {
      warning.rotation.y = Math.PI;
      warning.position.z = -10.6;
      warning.visible = false;
      body.add(warning);
    }
    return { mount: mount.clone().multiplyScalar(hullScale), body, muzzle, damage, warning };
  });
  const armorShell = finish(batch);
  hull.add(armorShell);
  if (wreck) return { root, hull, armorShell, hullScale, guns };
  hull.add(fittings);
  ring(fittings, isLongbow ? materials.edge : armor("#5d6a84"), port, 7.05, 1.21);
  const hullPieces = shape.hullPieces.map(([center, size, angle]) => [center.map((n) => n * hullScale), size.map((n) => n * hullScale), angle]);
  const warp = new THREE.Group();
  root.add(warp);
  warp.visible = false;
  const view = { ...shape, hullPieces, hullScale, root, hull, armorShell, fittings, port: port.clone().multiplyScalar(hullScale), guns, warp };
  if (!isLongbow) return { ...view, arrival: controlArrival(warp), portLight: reactor(fittings, port) };
  const aperture = new THREE.Mesh(new THREE.CircleGeometry(6.28, 30), glow("#101624"));
  aperture.rotation.y = Math.PI;
  aperture.position.copy(port);
  fittings.add(aperture);
  const portLight = ring(fittings, glow("#8affdc"), port.clone().setZ(port.z - 0.52), 5.22, 0.53);
  ring(fittings, materials.accent, port.clone().setZ(port.z - 0.58), 2.86, 0.38);

  const warpLight = new THREE.MeshBasicMaterial({
    color: "#88dcff", transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false
  });
  const rim = ring(warp, warpLight, new THREE.Vector3(), 38, 1.2);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 3, 186, 8, 1, true), warpLight);
  beam.rotation.x = Math.PI / 2;
  beam.position.z = 80;
  warp.add(beam);
  return { ...view, portLight, warpLight, rim };
}
