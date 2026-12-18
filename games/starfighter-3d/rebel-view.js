import * as THREE from "three";
import { armor, glow, loft, makeCraftBatch, plate } from "./craft-geometry.js";

// Bake once at model creation; the standard material only needs a filtered
// texture lookup in flight. Mipmaps keep tiny seams from sparkling at distance.
function surfaceMap(size, pixels) {
  const map = new THREE.DataTexture(pixels, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function paintArmor() {
  const size = 256;
  const pixels = new Uint8ClampedArray(size * size * 4);
  let seed = 315;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function rect(x, y, width, height, value) {
    for (let j = y; j < y + height; j++) {
      for (let i = x; i < x + width; i++) {
        const offset = (j * size + i) * 4;
        const shade = value + (rand() - .5) * 24;
        pixels[offset] = shade;
        pixels[offset + 1] = shade;
        pixels[offset + 2] = shade;
        pixels[offset + 3] = 255;
      }
    }
  }
  rect(0, 0, size, size, 78);
  for (let y = 0; y < size;) {
    const height = Math.min(size - y, 36 + Math.floor(rand() * 54));
    for (let x = 0; x < size;) {
      const width = Math.min(size - x, 35 + Math.floor(rand() * 73));
      const paint = 204 + rand() * 46;
      rect(x + 1, y + 1, width - 1, height - 1, paint - 44);
      rect(x + 2, y + 2, width - 3, height - 3, paint);
      rect(x + 2, y + 2, width - 4, 1, 255);
      if (width > 30 && height > 28) {
        for (const dx of [4, width - 6]) {
          for (const dy of [4, height - 6]) rect(x + dx, y + dy, 2, 2, 93);
        }
        if (rand() < .4) {
          rect(x + 9, y + 7, 15, 13, 109);
          rect(x + 10, y + 8, 13, 11, paint - 25);
          rect(x + 13, y + 11, 7, 2, 58);
        }
        for (let i = 0; i < 11; i++) {
          rect(x + 2 + Math.floor(rand() * (width - 8)), y + height - 2 - Math.floor(rand() ** 3 * 9),
            1 + Math.floor(rand() * 4), 1, rand() < .5 ? 255 : 113);
        }
      }
      x += width;
    }
    y += height;
  }
  const map = surfaceMap(size, new Uint8Array(pixels.buffer));
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

// Concentric heat shields, injector slots and a white-hot center share one
// small disk across all four nozzles instead of tessellated torus meshes.
function exhaustMap() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  const rings = [
    [255, 249, 230, 255], [255, 174, 139, 255], [255, 66, 56, 255],
    [102, 22, 33, 255], [255, 152, 121, 255], [148, 53, 58, 255],
    [39, 29, 39, 255], [148, 119, 112, 255], [64, 58, 67, 255]
  ];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + .5) / 64 - 1, y = (j + .5) / 64 - 1;
      const r = Math.sqrt(x * x + y * y);
      const slot = r >= .68 && r <= 1 ? Math.cos(Math.atan2(y, x) * 20) : 0;
      const ring = r < .41 ? 0 : r < .54 ? 1 : r < .62 ? 2 : r < .68 ? 3
        : r < .79 && slot > -.57 ? 4 : r < .84 ? 5 : r < .9 ? 6 : slot > .85 ? 7 : 8;
      pixels.set(rings[ring], (j * size + i) * 4);
    }
  }
  return surfaceMap(size, pixels);
}

// Batch geometry is non-indexed. Project whole triangles, not individual
// vertices, so a rounded panel doesn't change projection halfway across a face.
function mapPanels(geometry) {
  const { position, normal } = geometry.attributes;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 3) {
    const x = Math.abs(normal.getX(i)), y = Math.abs(normal.getY(i)), z = Math.abs(normal.getZ(i));
    for (let k = i; k < i + 3; k++) {
      uv[2 * k] = (x > y && x > z ? position.getZ(k) : position.getX(k)) * .25;
      uv[2 * k + 1] = (y >= x && y >= z ? position.getZ(k) : position.getY(k)) * .25;
    }
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

export function createRebelFighter() {
  const b = makeCraftBatch();
  const ceramic = armor("#ded7c9", .32, .54, .04);
  const alloy = armor("#8995a5", .58, .36, .035);
  const dark = armor("#2d3341", .51, .46, .035);
  const red = armor("#cc4037", .28, .53, .04);
  ceramic.map = red.map = alloy.map = paintArmor();
  const glass = armor("#164572", .63, .16, .19);
  const hot = glow("#ffffff");
  hot.map = exhaustMap();
  const core = glow("#ffce84");
  const nav = glow("#8addff");
  const mounts = [];
  const nozzleUV = [];

  b.put(ceramic, loft([[-5.48, 0, 0, 0.37, 0.32], [-4.86, 0, 0.02, 0.57, 0.41], [-2.7, 0, 0, 0.87, 0.56],
    [-0.26, 0, -0.04, 1.24, 0.79], [1.6, 0, -0.12, 1.27, 0.86], [3.64, 0, -0.2, 0.84, 0.79]], 8, 0.65));
  b.put(alloy, loft([[-5.56, 0, 0, 0.32, 0.28], [-4.91, 0, 0.025, 0.56, 0.40]], 8));
  b.put(dark, loft([[-2.96, 0, 0.42, 0.45, 0.15], [-2.13, 0, 0.69, 0.69, 0.49],
    [-0.84, 0, 0.69, 0.81, 0.59], [-0.35, 0, 0.59, 0.65, 0.33]], 8, 0.67));
  b.put(glass, loft([[-2.82, 0, .64, .37, .11], [-2.10, 0, .94, .64, .43],
    [-.93, 0, .96, .74, .49], [-.42, 0, .89, .54, .23]], 8, .58));
  b.box(alloy, [.17, .065, 1.21], [0, 1.407, -1.49], [-.067, 0, 0]);
  b.box(core, [.33, .075, .04], [0, .04, -5.57]);
  b.put(dark, loft([[3.42, 0, -.18, .86, .69], [3.78, 0, -.26, .66, .58]], 8, .54));
  b.box(alloy, [.76, .92, .16], [0, -.26, 3.74]);
  b.box(dark, [.6, .72, .08], [0, -.26, 3.84]);
  b.box(dark, [.86, .11, 1.06], [0, .736, .94]);
  b.box(dark, [.9, .12, 1.41], [0, .65, 2.26], [.07, 0, 0]);
  for (let i = -1; i <= 1; i++) {
    b.box(core, [.072, .53, .05], [i * .17, -.26, 3.89]);
    b.box(alloy, [.69, .09, .17], [0, .819 - i * .015, .94 + i * .28], [.3, 0, 0]);
    b.box(nav, [.098, .037, .05], [i * .16, 1.018, -.416]);
    b.box(alloy, [.73, .12, .14], [0, .74 - i * .022, 2.2 + i * .32]);
  }

  function engine(x, y, radius, z, name) {
    const main = radius > .5;
    const sides = main ? 20 : 12;
    const collar = (material, front, back, r1, r2) => {
      const sleeve = new THREE.CylinderGeometry(r2 * radius, r1 * radius, (back - front) * radius, sides, 1, true);
      b.put(material, sleeve, [x, y, z + (front + back) * radius / 2], [Math.PI / 2, 0, 0]);
    };
    collar(dark, -2.4, -.03, .85, .94);
    collar(alloy, -1.05, -.62, 1.04, 1.01);
    collar(alloy, -.34, 0, 1.01, .96);
    const face = new THREE.CircleGeometry(.965 * radius, sides, -Math.PI / 2).toNonIndexed();
    nozzleUV.push(...face.attributes.uv.array);
    b.put(hot, face, [x, y, z]);
    mounts.push([name, x, y, z + 0.08, radius * 1.6]);
  }

  for (const side of [-1, 1]) {
    const lr = side === -1 ? "L" : "R";
    const out = (x) => x * side;
    b.beam(red, [out(0.43), 0.22, -4.75], [out(0.97), 0.23, -1.36], 0.14, 0.12);
    b.put(ceramic, loft([[-0.94, out(1.39), -0.22, 0.49, 0.39], [0.23, out(1.49), -0.15, 0.72, 0.78],
      [2.40, out(1.50), -0.15, 0.83, 0.94], [3.23, out(1.49), -0.15, 0.70, 0.77]], 8));
    engine(out(1.49), -0.11, 0.77, 4.05, `Thruster_${lr}`);
    engine(out(1.51), -1.03, 0.36, 4.18, `Thruster_Trim_${lr}`);
    b.put(alloy, loft([[1.38, out(1.51), -.8, .21, .21],
      [3.39, out(1.51), -1.03, .36, .36]], 8));
    b.beam(dark, [out(.42), -.68, -.76], [out(.42), -.91, 2.86], .16, .14);
    b.beam(red, [out(.54), -.65, -.74], [out(.56), -.85, 2.83], .12, .11);
    b.box(dark, [.36, .22, .13], [out(.47), .46, 3.63]);
    b.box(core, [.21, .11, .05], [out(.47), .46, 3.71]);
    b.box(alloy, [.12, .85, .18], [out(.57), -.22, 3.76]);
    b.beam(ceramic, [out(.67), .56, 3.5], [out(.73), .74, .16], .24, .23);
    b.beam(red, [out(1.4), .76, 2.5], [out(1.42), .61, .47], .21, .105);
    b.beam(dark, [out(.96), .53, 3.24], [out(.96), .63, .43], .17, .14);
    b.beam(alloy, [out(1.02), .61, 3.21], [out(1.02), .73, .61], .07);
    for (let i = 0; i < 3; i++) {
      b.box(alloy, [.19, .12, .16], [out(.45), .12 - i * .24, 3.79]);
      b.box(dark, [.24, .045, .09], [out(1.7), .67, 1.62 + i * .18]);
    }
    b.beam(alloy, [out(.6), .75, -.34], [out(.51), 1.31, -.89], .072);
    b.beam(alloy, [out(.51), 1.31, -.89], [out(.42), 1.24, -2.13], .072);
    // Swept dorsal stabilizers and recessed wing roots.
    const fin = [[1.17, .35], [1.86, 1.52], [2.26, 1.56], [2.74, .32]];
    const tilt = -side * .24;
    b.put(ceramic, plate(fin, .21).rotateY(-Math.PI / 2), [out(1.95), 0, 0], [0, 0, tilt]);
    b.box(core, [.14, .085, .13], [out(2.29), 1.38, 2.303], [0, 0, tilt]);
    b.box(dark, [.32, .19, 1.29], [out(2.06), .565, 1.79], [0, 0, tilt]);
    b.box(dark, [.27, 1.27, 1.55], [out(2.08), -.27, 1.56]);
    for (const tier of [-1, 1]) {
      const bank = side * tier * 0.255;
      const deckY = tier * 0.49 - 0.34;
      const wing = (shape, depth) => plate(shape.map(([x, z]) => [out(x), z]), depth).rotateX(Math.PI / 2);
      b.put(ceramic, wing([[1.24, 0.13], [3.68, 0.18], [5.34, -0.45], [5.47, 0.77], [4.04, 1.74], [1.22, 2.68]], 0.24), [0, deckY, 0], [0, 0, bank]);
      b.put(red, wing([[2.77, 0.52], [4.38, 0.46], [4.76, 0.91], [3.55, 1.58], [2.86, 1.54]], 0.035), [0, deckY + 0.14, 0], [0, 0, bank]);
      const point = (distance, z, lift = 0) =>
        [out(distance) * Math.cos(bank), deckY + out(distance) * Math.sin(bank) + lift, z];
      b.beam(red, point(3.33, .31, -.13), point(3.6, 1.85, -.13), .38, .06);
      b.beam(dark, point(1.98, 2.41), point(4.04, 1.73), .21, .11);
      b.beam(alloy, point(4.04, 1.73), point(5.29, .87), .19, .11);
      b.beam(red, point(3.18, 2.02), point(3.73, 1.84), .22, .17);
      b.beam(core, point(4.61, 1.43), point(4.97, 1.18), .082, .13);
      b.beam(alloy, point(2.44, 2.29), point(2.66, 2.22), .25, .17);
      const x = out(5.25) * Math.cos(bank);
      const y = deckY + out(5.25) * Math.sin(bank);
      b.put(dark, loft([[-2.09, x, y + 0.02, 0.095, 0.11], [-1.24, x, y, 0.21, 0.21],
        [-0.53, x, y, 0.28, 0.24], [0.76, x, y, 0.25, 0.27]], 6));
      b.beam(alloy, [x, y, -1.72], [x, y, -2.69], 0.11);
      b.put(alloy, loft([[.05, x, y, .31, .29], [.81, x, y, .28, .31]], 8, .61));
      b.box(dark, [.32, .44, .09], [x, y, .825]);
      b.box(core, [.116, .28, .065], [x, y, .88]);
      b.box(nav, [0.16, 0.066, 0.27], [x, y + 0.194, -0.94]);
      if (tier === 1) mounts.push([`Pulse_${lr}`, x, y, -2.74, 1]);
    }
  }

  const model = b.compile();
  for (const mesh of model.children) {
    if (mesh.material === hot) mesh.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(nozzleUV, 2));
    else if (mesh.material.map) mapPanels(mesh.geometry);
  }
  model.name = "Rebel Fighter";
  for (const [name, x, y, z, scale] of mounts) {
    const socket = new THREE.Object3D();
    socket.name = name;
    socket.position.set(x, y, z);
    socket.userData.glowScale = scale;
    model.add(socket);
  }
  return model;
}
