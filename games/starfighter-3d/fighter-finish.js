import * as THREE from "three";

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

export function paintArmor() {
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
// small disk across the nozzles instead of tessellated torus meshes.
export function exhaustMap() {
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
export function mapPanels(geometry, scale = .25) {
  const { position, normal } = geometry.attributes;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 3) {
    const x = Math.abs(normal.getX(i)), y = Math.abs(normal.getY(i)), z = Math.abs(normal.getZ(i));
    for (let k = i; k < i + 3; k++) {
      uv[2 * k] = (x > y && x > z ? position.getZ(k) : position.getX(k)) * scale;
      uv[2 * k + 1] = (y >= x && y >= z ? position.getZ(k) : position.getY(k)) * scale;
    }
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}
