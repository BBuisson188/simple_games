import * as THREE from "three";

// A camera-facing strip per shot. Project the trajectory first so incoming
// shots still show a round hot core when pointing straight at the camera.
export function createTracers(scene, capacity) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { clock: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      varying vec2 pixel;
      varying vec4 tint;
      varying float missile;
      void main() {
        vUv = uv;
        vec3 center = (modelViewMatrix * instanceMatrix[3]).xyz;
        vec3 axis = mat3(modelViewMatrix) * instanceMatrix[1].xyz;
        float width = length(instanceMatrix[0].xyz);
        vec2 projected = axis.xy + center.xy * axis.z / max(.2, -center.z);
        float len = length(projected);
        vec2 along = len > .0001 ? projected / len : vec2(0.,1.);
        vec2 across = vec2(along.y,-along.x);
        float end = uv.y * 2. - 1.;
        missile = step(2.5, width);
        float back = mix(.5, .91, missile);
        vec3 pos = center + axis * (uv.y - back);
        pos.xy += width * (across * (uv.x * 2. - 1.) + along * end);
        pixel = vec2(uv.x * 2. - 1., (uv.y - back) * len / width + end);
        tint = vec4(instanceColor, length(instanceMatrix[2].xyz));
        gl_Position = projectionMatrix * vec4(pos,1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec2 pixel;
      varying vec4 tint;
      varying float missile;
      uniform float clock;
      void main() {
        float tip = 1. - smoothstep(.0,.95,length(pixel));
        float fade = smoothstep(.0,.28,vUv.y) * (1. - smoothstep(.78,1.,vUv.y));
        float radius = abs(pixel.x) / mix(1.,.32+.68*vUv.y,missile);
        float inner = 1. - smoothstep(.04,.23,radius);
        float glow = pow(max(0.,1.-radius),3.);
        float head = missile * tip * (.92+.08*sin(clock*48.));
        float light = max(inner * fade,head);
        vec3 color = mix(tint.rgb,vec3(1.),min(1.,light*.93));
        gl_FragColor = vec4(color, tint.a * min(1.,light + glow * fade * 1.35 + head));
      }`
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, capacity);
  mesh.name = "Energy bolts";
  mesh.setColorAt(0, new THREE.Color());
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.visible = mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3();
  let count = 0;
  return {
    add(position, orientation, color, width, length, opacity = 1) {
      if (count >= capacity) return;
      // The strip is flat; its unused depth scale carries the per-instance fade.
      mesh.setMatrixAt(count, matrix.compose(position, orientation, scale.set(width, length, opacity)));
      mesh.setColorAt(count++, color);
    },
    flush(time) {
      material.uniforms.clock.value = time;
      mesh.count = count;
      mesh.visible = count > 0;
      if (count) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      count = 0;
    }
  };
}

// One short-lived front shell. A receding wave breaks into electrical arcs
// on the last shield hit. No screen copy, refraction or extra light pass.
function shieldShell(ship, falcon) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { age: { value: 0 }, broken: { value: 0 } },
    vertexShader: `
      varying vec3 local;
      varying float edge;
      void main(){
        local = position;
        vec4 p = modelViewMatrix * vec4(position,1.);
        edge = 1. - max(0.,dot(normalize(normalMatrix*normal),-normalize(p.xyz)));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 local;
      varying float edge;
      uniform float age;
      uniform float broken;
      void main(){
        float crack = sin(local.x*23.+sin(local.y*18.+age*12.)*3.+local.z*35.);
        float wave = length(local.xy) - age * 1.42 + broken*.085*crack;
        float band = 1.-smoothstep(.0,.105,abs(wave));
        float light = band*.7 + edge*edge*.95 + .19*(1.-age);
        vec3 tint = mix(vec3(.09,.65,1.),vec3(1.,.31,.11),broken);
        gl_FragColor=vec4(mix(tint,vec3(1.),band*.69), light*(1.-age));
      }`
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), material);
  shell.name = "Shield ripple";
  shell.visible = false;
  shell.renderOrder = 3;
  ship.add(shell);
  return (remaining, broken) => {
    const age = (1.25 - remaining) / (broken ? .62 : .42);
    shell.visible = age >= 0 && age < 1;
    if (!shell.visible) return;
    material.uniforms.age.value = age;
    material.uniforms.broken.value = Number(broken);
    if (falcon) shell.scale.set(9.6, 4, 12.1);
    else shell.scale.set(6.1, 2.74, 7.1);
    shell.scale.multiplyScalar(1 + age * (broken ? .19 : .06));
  };
}

// Bake a turbulent fire cloud at launch. Every impact, burning hull and
// cinematic shares these filtered pixels, including on a restored context.
export function fireTexture() {
  const size = 128;
  const pixels = new Uint8ClampedArray(size * size * 4);
  const noise = new Float32Array(size * size);
  let seed = 433;
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[i] = seed / 4294967296 - .5;
  }
  const mix = THREE.MathUtils.lerp;
  function sample(x, y) {
    const a = Math.floor(x), b = Math.floor(y), i = a + b * size;
    return mix(mix(noise[i], noise[i + 1], x - a),
      mix(noise[i + size], noise[i + size + 1], x - a), y - b);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot(x - 64, y - 64) / 64;
    const n = sample(x/17,y/17)*.54 + sample(x/7,y/7)*.32 + sample(x/3,y/3)*.17 + noise[y*size+x]*.09;
    const heat = Math.max(0, 1 - r * 1.41 + n);
    const i = (y * size + x) * 4;
    pixels[i] = 42 + heat * 740;
    pixels[i + 1] = 25 + heat ** 2 * 465;
    pixels[i + 2] = 24 + heat ** 4 * 305;
    pixels[i + 3] = 255 * THREE.MathUtils.smoothstep(1 - r + n * .62, .14, .52) *
      (1 - THREE.MathUtils.smoothstep(r, .72, 1));
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Reuse the bolt batch for the rush past the canopy and two short arcs
// from a failing drive. No extra mesh, texture, light or particle simulation.
const LANES = 16, ARCS = 10;
function createFlightEffects(shots, ship, falcon) {
  const point = new THREE.Vector3(), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const along = new THREE.Quaternion();
  const ice = new THREE.Color(.28, .68, 1), hot = new THREE.Color(1, .43, .08);
  const exhaust = ship.getObjectByName("Thruster_R")?.position;
  const x = falcon ? 3.6 : Math.abs(exhaust?.x ?? 1.6);
  const z = falcon ? 6.8 : exhaust?.z ?? 3;
  const lanes = Array.from({length: LANES}, (_, i) => {
    const angle = (i + .32) * Math.PI * 2 / LANES;
    return { x: Math.cos(angle), y: Math.sin(angle), rate: 1.35 + (i * .413 % 1) };
  });
  return (camera, time, wake, damageAge) => {
    if (wake > .025 && camera) {
      const halfHeight = 1 / camera.projectionMatrix.elements[5];
      axis.set(0, 0, 1).applyQuaternion(camera.quaternion);
      along.setFromUnitVectors(up, axis);
      for (let i = 0; i < LANES; i++) {
        const lane = lanes[i], t = (time * lane.rate + i * .618) % 1;
        const depth = 32 - 18 * t;
        // Constant lateral distance gives outward motion without crossing the reticle.
        const span = halfHeight * (18 + (i % 4) * 1.4);
        point.set(lane.x * span * camera.aspect, lane.y * span, -depth)
          .applyQuaternion(camera.quaternion).add(camera.position);
        shots.add(point, along, ice, .095, 2 + wake * 4, wake * t * (1 - t) * 1.65);
      }
    }
    if (damageAge < 0 || damageAge > 1.1) return;
    for (let i = 0; i < ARCS; i++) {
      const side = i % 2 ? -1 : 1;
      const t = (damageAge - (side > 0 ? .17 : .59) - (i % 5) * .032) / .37;
      if (t < 0 || t >= 1) continue;
      axis.set(side * (.15 + (i * .42 % 1)), .82 - (i * .69 % 1) - t * .39, 1.4);
      point.set(side * x, .18, z).addScaledVector(axis, t * 3.3)
        .applyQuaternion(ship.quaternion).add(ship.position);
      along.setFromUnitVectors(up, axis.normalize().applyQuaternion(ship.quaternion));
      shots.add(point, along, i % 3 ? ice : hot, .115, .73 - .5 * t, 1 - t * t);
    }
  };
}

export function createCombatView(scene, ship, fire, falcon = false) {
  const shots = createTracers(scene, 34 + 12 + 1 + LANES + ARCS);
  const effects = createFlightEffects(shots, ship, falcon);
  const laser = new THREE.Color(.02,.7,1), plasma = new THREE.Color(1,.09,.025);
  const cannon = new THREE.Color(1,.38,.025), missile = new THREE.Color(.1,1,.62);
  const shield = shieldShell(ship, falcon);
  const clouds = Array.from({ length: 5 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: fire, transparent: true, depthWrite: false, toneMapped: false
    }));
    sprite.visible = false;
    scene.add(sprite);
    return sprite;
  });
  return (time, bolts, hostile, torpedo, bursts, remaining, broken, camera, wake = 0) => {
    for (const bolt of bolts) shots.add(bolt.position, bolt.orientation, laser, .92, 8);
    for (const bolt of hostile) {
      const heavy = bolt.enemy?.heavy || bolt.enemy?.kind === "gun";
      shots.add(bolt.position, bolt.orientation, heavy ? cannon : plasma, heavy ? 2.32 : 1.43, heavy ? 15 : 10);
    }
    if (torpedo) shots.add(torpedo.position, torpedo.orientation, missile, 3.1, 18);
    effects(camera, time, wake, broken && remaining > 0 ? 1.25 - remaining : -1);
    shots.flush(time);
    shield(remaining, broken);
    for (let i = 0; i < clouds.length; i++) {
      const cloud = clouds[i], burst = bursts[i];
      cloud.visible = Boolean(burst && burst.power >= 24);
      if (!cloud.visible) continue;
      const t = burst.age / .75;
      cloud.position.copy(burst.origin);
      cloud.scale.setScalar(Math.min(65, burst.power * .67) * (.22 + Math.sqrt(t)));
      cloud.material.rotation = burst.origin.x * .73 + t * .44;
      cloud.material.opacity = 1 - t * t;
      cloud.material.color.setRGB(1 - t * .65, 1 - t * .89, 1 - t * .95);
    }
  };
}
