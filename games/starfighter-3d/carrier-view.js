import * as THREE from "three";
import { mapPanels, paintArmor } from "./fighter-finish.js";
import { armor, glow, loft, makeCraftBatch, plate, plateFinish } from "./craft-geometry.js";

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

function arc(batch, material, from, to, inner, outer, y, depth) {
  const contour = [];
  const segments = Math.ceil((to - from) * 12);
  for (let i = 0; i <= segments; i++) {
    const t = THREE.MathUtils.lerp(from, to, i / segments);
    contour.push([Math.sin(t) * outer, -Math.cos(t) * outer]);
  }
  for (let i = segments; i >= 0; i--) {
    const t = THREE.MathUtils.lerp(from, to, i / segments);
    contour.push([Math.sin(t) * inner, -Math.cos(t) * inner]);
  }
  deck(batch, material, contour, y, depth);
}

function polar(radius, angle, y) {
  return [radius * Math.sin(angle), y, -radius * Math.cos(angle)];
}

function ironwake(b, m) {
  const end = TAU - SWATH;
  const count = 14;
  const section = (end - SWATH) / count;
  const hullPieces = [];
  arc(b, m.black, SWATH, end, 42, 65.4, -2.1, 9.5);
  arc(b, m.slate, SWATH, end, 42.2, 65.1, 2.6, 9.5);
  arc(b, m.edge, SWATH, end, 62.2, 66.3, 0.0, 2.7);
  arc(b, m.dark, SWATH, end, 43.5, 49.4, 7.19, 1.15);
  arc(b, m.blue, SWATH, end, 60.1, 63.7, 7.32, 0.86);
  for (let i = 0; i < count; i++) {
    const from = SWATH + i * section;
    const to = from + section;
    const mid = (from + to) / 2;
    arc(b, i % 3 === 1 ? m.slate : m.light, from + 0.017, to - 0.017, 49.4, 60.2, 7.9, 1.7);
    if (i % 4 !== 2) arc(b, m.blue, from + 0.027, to - section * 0.42, 54.0, 59.5, 8.85, 0.29);
    for (let j = 0; j < 4; j++) {
      const angle = from + section * (0.16 + j * 0.21);
      b.box(m.window, [1.4, 0.48, 0.68], polar(66.1, angle, -1.55), [0, -angle, 0]);
      b.box(m.edge, [1.24, 0.36, 2.7], polar(47.1, angle, 7.95), [0, -angle, 0]);
    }
    b.box(m.dark, [1.7, 1.6, 3.6], polar(64.9, mid, 6.1), [0, -mid, 0]);
    hullPieces.push([polar(54, mid, 0.5), [54.5 * section, 15, 22.7], -mid]);
  }
  for (const side of [-1, 1]) {
    const angle = side * SWATH;
    const [x, , z] = polar(54.0, angle, 7);
    b.box(m.light, [6.2, 4.4, 21], [x + side * 2.5, -1, z - 1], [0, -angle, 0]);
    for (let i = 0; i < 3; i++) b.box(m.accent, [1.28, 0.54, 0.31], [x + side * (3.7 + i * 3.0), 3.47, z - 4.1 + i * 1.67]);
  }
  const neck = [[-13, 53], [13, 53], [11, 25], [17, 12], [14, -4], [-14, -4], [-17, 12], [-11, 25]];
  deck(b, m.dark, neck, 0.2, 11.2);
  deck(b, m.light, neck, 6.45, 2.5);
  b.put(m.slate, loft([[-28.5, 0, 0.3, 8.1, 7.1], [-23, 0, 0.48, 13.2, 10.7],
    [-9.5, 0, 0.1, 16.3, 13.1], [5, 0, 0.6, 16.6, 12.5], [17, 0, 1.45, 11.7, 8.8]], 20, 0.91));
  b.put(m.blue, loft([[-18, 0, 0.9, 15.1, 9.95], [-15.4, 0, 0.9, 15.82, 10.8]], 20, 0.91));
  b.box(m.dark, [14.3, 8.7, 16], [0, 12, 10]);
  b.box(m.window, [10.9, 0.55, 0.4], [0, 13.7, 1.93]);
  b.box(m.light, [13.5, 2.7, 12.2], [0, 17.1, 11.2]);
  b.beam(m.edge, [-4.5, 17.1, 13], [-6.4, 26.2, 14], 0.68);
  b.beam(m.edge, [3.1, 17.3, 11], [4.1, 23.4, 12], 0.77);
  b.put(m.window, new THREE.SphereGeometry(0.71, 7, 5), [-6.4, 26.2, 14]);
  for (const x of [-9, 0, 9]) {
    b.box(m.dark, [6.3, 5.4, 5.35], [x, -0.2, 59.5]);
    b.box(m.window, [4.4, 2.65, 0.39], [x, -0.2, 62.25]);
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

export function createCarrierView(scene, flashTexture, variant = "ironwake", wreck = false) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const hull = new THREE.Group();
  root.add(hull);
  const isLongbow = variant === "longbow";
  const hullScale = isLongbow ? 1.64 : 1;
  hull.scale.setScalar(hullScale);
  const materials = {
    slate: armor(isLongbow ? "#999da4" : "#7f8c9f"), light: armor(isLongbow ? "#c2c2bf" : "#aab7ba", 0.34),
    edge: armor(isLongbow ? "#626977" : "#535863", 0.56), dark: armor("#303847"), black: armor("#1b2130"), blue: armor("#405e95", 0.26),
    rust: armor("#a15942", 0.31), window: glow(isLongbow ? "#ffe5a8" : "#8bd1f2"), accent: glow(isLongbow ? "#9bdfff" : "#ffbf70")
  };
  if (isLongbow) {
    materials.dark.color.set("#535968");
    materials.black.color.set("#34394a");
    materials.dark.map = materials.black.map = materials.light.map = materials.slate.map = materials.edge.map = paintArmor();
  } else {
    for (const key of ["slate", "light", "edge", "dark", "blue", "rust"]) plateFinish(materials[key], 6.85, 0.88);
  }
  function finish(batch) {
    const group = batch.compile();
    for (const mesh of group.children) if (mesh.material.map) mapPanels(mesh.geometry, .078);
    return group;
  }
  const batch = makeCraftBatch();
  const shape = isLongbow ? longbow(batch, materials) : ironwake(batch, materials);
  const port = new THREE.Vector3(...shape.port);
  const fittings = new THREE.Group();
  const guns = wreck ? [] : shape.mounts.map((xyz) => {
    const mount = new THREE.Vector3(...xyz);
    batch.box(materials.edge, [13, 3.45, 13], [mount.x, mount.y - 3.83, mount.z]);
    const body = new THREE.Group();
    body.position.copy(mount);
    fittings.add(body);
    const turret = makeCraftBatch();
    turret.put(materials.dark, loft([[-5.3, 0, 0, 3.9, 2.2], [-1.1, 0, 0, 5.35, 3.5],
      [4.52, 0, -0.02, 4.1, 2.55]], 8, 0.66));
    turret.box(materials.light, [7.5, 1.55, 5.0], [0, 2.31, -0.76]);
    for (const x of [-1.94, 1.94]) turret.box(materials.edge, [1.67, 2.1, 9.8], [x, 0.26, -4.4]);
    body.add(finish(turret));
    const muzzle = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flashTexture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    }));
    muzzle.position.z = -8.8;
    muzzle.visible = false;
    body.add(muzzle);
    return { mount: mount.clone().multiplyScalar(hullScale), body, muzzle };
  });
  const armorShell = finish(batch);
  hull.add(armorShell);
  if (wreck) return { root, hull, armorShell, hullScale, guns };
  hull.add(fittings);
  const portDark = glow("#101624");
  ring(fittings, materials.edge, port, 7.05, 1.21);
  const aperture = new THREE.Mesh(new THREE.CircleGeometry(6.28, 30), portDark);
  aperture.rotation.y = Math.PI;
  aperture.position.copy(port);
  fittings.add(aperture);
  const portLight = ring(fittings, glow("#8affdc"), port.clone().setZ(port.z - 0.52), 5.22, 0.53);
  ring(fittings, materials.accent, port.clone().setZ(port.z - 0.58), 2.86, 0.38);

  const warp = new THREE.Group();
  root.add(warp);
  warp.visible = false;
  const warpLight = new THREE.MeshBasicMaterial({
    color: "#88dcff", transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false
  });
  const rim = ring(warp, warpLight, new THREE.Vector3(), 38, 1.2);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 3, 186, 8, 1, true), warpLight);
  beam.rotation.x = Math.PI / 2;
  beam.position.z = 80;
  warp.add(beam);
  const hullPieces = shape.hullPieces.map(([center, size, angle]) => [center.map((n) => n * hullScale), size.map((n) => n * hullScale), angle]);
  return { ...shape, hullPieces, hullScale, root, hull, armorShell, fittings, port: port.clone().multiplyScalar(hullScale), portLight, guns, warp, warpLight, rim };
}
