import * as THREE from "three";
import { createCarrierView } from "./carrier-view.js";
import { createEruptions, splitArmor } from "./aftermath.js";
import { armor, glow, loft, makeCraftBatch, plate } from "./craft-geometry.js";
import { createJediFighter, deltaWing } from "./jedi-view.js";
import { createRebelFighter } from "./rebel-view.js";
import { exhaustMap } from "./fighter-finish.js";
import { createTracers } from "./combat-view.js";

const SCREEN = `varying vec2 pixel; void main(){pixel=position.xy;gl_Position=vec4(position.xy,0.0,1.0);}`;

function bakePlanet(renderer) {
  // Bake once. In flight the planet only needs a few filtered texture samples per pixel.
  const width = 2048, height = 1024;
  const map = new THREE.WebGLRenderTarget(width, height, {
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
    wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({ toneMapped: false, depthTest: false, depthWrite: false, vertexShader: SCREEN,
    fragmentShader: `
      varying vec2 pixel;
      float hash(vec3 p) {
        p = fract(p * .3183099 + vec3(.147,.295,.183));
        p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise(vec3 p) {
        vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      float fbm(vec3 p) {
        float result=0.0, amp=.51;
        for(int i=0;i<6;i++) { result += amp*noise(p); p=p*2.07+vec3(2.7,4.2,1.8); amp*=.49; }
        return result;
      }
      void main() {
        float lon=(pixel.x*.5+.5)*6.2831853, lat=pixel.y*1.5707963;
        vec3 n=vec3(cos(lon)*cos(lat),sin(lat),sin(lon)*cos(lat));
        vec3 p=n*3.6+vec3(8.4,2.15,-3.5);
        vec3 bend=vec3(fbm(p*1.18+7.9),fbm(p*1.12-4.7),fbm(p*1.23+vec3(0,5,2)))-.5;
        float terrain=fbm(p+bend*1.84), shore=.526;
        float coast=clamp(fwidth(terrain)*.72,.001,.017);
        float land=smoothstep(shore-coast,shore+coast,terrain);
        float shelf=smoothstep(shore-.11,shore,terrain);
        vec3 water=mix(vec3(.003,.019,.09),vec3(.008,.081,.212),shelf);
        water=mix(water,vec3(.019,.36,.395),pow(shelf,12.0)*.83);
        float soil=fbm(n*25.0+vec3(8,3,10));
        float hills=smoothstep(.53,.71,terrain+(.5-abs(noise(p*16.0)-.5))*soil*.15);
        vec3 forest=mix(vec3(.008,.076,.036),vec3(.132,.335,.059),smoothstep(.33,.67,soil));
        forest=mix(forest,vec3(.31,.25,.142),hills*.52);
        forest *= .86 + .38*smoothstep(.27,.67,noise(p*46.0));
        float snow=smoothstep(.79,.96,abs(n.y)+soil*.13)*smoothstep(.46,.58,terrain);
        forest=mix(forest,vec3(.58,.67,.65),snow*.75);
        vec3 atmosphere=n*vec3(7.4,16.,7.4)+vec3(.8,-1.0,9.1);
        vec3 wisps=vec3(noise(atmosphere*.8),noise(atmosphere*.84+4.2),noise(atmosphere*.72-6.1));
        // Curl the bands around storm centers in the one-time bake.
        vec2 swirl=n.xz-vec2(.46,.58);
        float angle=3.8*exp(-36.*dot(swirl,swirl));
        atmosphere.xz+=7.4*(mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*swirl-swirl);
        float cloud=fbm(atmosphere+wisps*1.62);
        float vapor=smoothstep(.546,.748,cloud)*.86+smoothstep(.48,.67,cloud)*.12;
        gl_FragColor=vec4(mix(water,forest,land),vapor);
      }
    `
  });
  const bake = new THREE.Scene();
  const quad = new THREE.Mesh(geometry, material);
  quad.frustumCulled = false;
  bake.add(quad);
  const previous = renderer.getRenderTarget();
  let pixels = new Uint8Array(width * height * 4);
  let valid = false;
  try {
    for (let attempt = 0; attempt < 2 && !valid; attempt++) {
      if (attempt) renderer.resetState();
      renderer.setRenderTarget(map);
      renderer.render(bake, new THREE.Camera());
      renderer.readRenderTargetPixels(map, 0, 0, width, height, pixels);
      const samples = [[.17, .31], [.34, .72], [.51, .48], [.76, .27], [.88, .62]];
      valid = samples.some(([u, v]) => {
        const offset = (Math.floor(v * height) * width + Math.floor(u * width)) * 4;
        const r = pixels[offset], g = pixels[offset + 1], b = pixels[offset + 2];
        return r + g + b > 20 && Math.max(r, g, b) - Math.min(r, g, b) > 9 && pixels[offset + 3] < 250;
      });
    }
  } finally {
    renderer.setRenderTarget(previous);
    map.dispose();
    geometry.dispose();
    material.dispose();
  }
  let w = width, h = height;
  if (!valid) {
    // Never substitute an empty target (opaque alpha is interpreted as solid cloud).
    w = 512; h = 256; pixels = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1) * Math.PI - Math.PI / 2;
      for (let x = 0; x < w; x++) {
        const u = x / w * Math.PI * 2;
        const terrain = Math.cos(u * 3 + 2 * Math.sin(v * 4)) + .52 * Math.sin(v * 8 + u * 4) + .29 * Math.cos(u * 11 - v * 9);
        const land = THREE.MathUtils.smoothstep(terrain, -.09, .13);
        const haze = Math.sin(u * 9 + v * 18 + 2.3 * Math.sin(v * 7)) * .65 + Math.sin(u * 17 - v * 32) * .35;
        const p = (y * w + x) * 4;
        pixels.set([9 + land * 18, 26 + land * 36, 52 - land * 32, Math.max(0, haze - .18) * 156], p);
      }
    }
  }
  // A normal texture can be uploaded again after WebGL restoration. Render-target contents cannot.
  const texture = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createVerdantPlanet(scene, renderer) {
  const map = bakePlanet(renderer);
  const position = new THREE.Vector3(-675, -1370, -2160);
  const offset = new THREE.Vector3();
  const radius = 1570;
  const planet = new THREE.Mesh(new THREE.SphereGeometry(radius, 88, 56), new THREE.ShaderMaterial({
    uniforms: { atlas: { value: map }, drift: { value: 0 } }, toneMapped: false,
    vertexShader: `
      varying vec2 geography;
      varying vec3 surfacePoint;
      varying vec3 eye;
      void main() {
        geography=uv-vec2(.074,0.);
        surfacePoint=normal;
        eye=(modelMatrix*vec4(position,1.0)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        vec4 depthPlane=projectionMatrix*vec4(0.0,0.0,-2480.0,1.0);
        gl_Position.z=depthPlane.z/depthPlane.w*gl_Position.w;
      }
    `,
    fragmentShader: `
      varying vec2 geography;
      varying vec3 surfacePoint;
      varying vec3 eye;
      uniform sampler2D atlas;
      uniform float drift;
      void main() {
        vec3 n=normalize(surfacePoint), view=-normalize(eye), light=normalize(vec3(-.86,.48,.28));
        vec3 surface=texture2D(atlas,geography).rgb;
        vec2 cloudUV=geography+vec2(drift,0.0);
        float clouds=texture2D(atlas,cloudUV).a;
        float shadow=texture2D(atlas,cloudUV+vec2(-.003,.003)).a;
        float incidence=dot(n,light);
        float sun=max(0.0,incidence);
        float ocean=smoothstep(.016,.074,surface.b-surface.g);
        float glint=pow(max(0.0,dot(n,normalize(light+view))),48.0)*ocean*(1.0-clouds);
        vec3 base=surface*(1.0-shadow*.53)+vec3(.63,.59,.52)*glint;
        base=mix(base,vec3(.85,.91,.97),clouds*.92);
        float limb=1.0-clamp(dot(n,view),0.0,1.0);
        float day=smoothstep(-.15,.19,incidence);
        vec3 scatter=(pow(limb,2.9)*vec3(.033,.18,.49)+pow(limb,11.0)*vec3(.32,.57,.83))*(.07+.53*day+.5*sun);
        vec3 lit=base*(vec3(.014,.029,.067)+1.1*pow(sun,.76));
        gl_FragColor=vec4(lit+scatter,1.0);
        #include <colorspace_fragment>
      }
    `
  }));
  planet.renderOrder = -9;
  planet.frustumCulled = false;
  // Only shade a thin annulus outside the horizon; no second globe or bloom pass.
  const halo = new THREE.Mesh(new THREE.RingGeometry(.998,1.042,96), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 disc;
      varying float daylight;
      void main(){
        disc=position.xy;
        vec3 point=(modelMatrix*vec4(position,1.)).xyz;
        vec3 ray=normalize(point-cameraPosition);
        vec3 center=modelMatrix[3].xyz-cameraPosition;
        vec3 n=normalize(dot(center,ray)*ray-center);
        daylight=.06+.94*smoothstep(-.14,.55,dot(n,normalize(vec3(-.86,.48,.28))));
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
        vec4 plane=projectionMatrix*vec4(0.,0.,-2500.,1.);
        gl_Position.z=plane.z/plane.w*gl_Position.w;
      }`,
    fragmentShader: `
      varying vec2 disc;
      varying float daylight;
      void main(){
        float glow=clamp(1.-(length(disc)-1.)*24.,0.,1.);
        gl_FragColor=vec4(.2,.58,1.,glow*glow*daylight*.77);
      }`
  }));
  halo.frustumCulled = false;
  scene.add(planet,halo);
  return {
    draw(time, camera) {
      // Distant parallax, capped even during flyaways. The belt stays foreground.
      offset.copy(camera.position).multiplyScalar(-.36);
      // A shallow descent into orbit brings the curved horizon up as the
      // pilot flies along the belt, without changing the actual flight path.
      offset.y -= camera.position.z * .09;
      offset.clampLength(0,470).add(position);
      planet.position.copy(camera.position).add(offset);
      const distance = offset.length();
      halo.position.copy(planet.position);
      halo.lookAt(camera.position);
      halo.scale.setScalar(radius * distance / Math.sqrt(distance*distance-radius*radius));
      planet.material.uniforms.drift.value = time * .00012;
    },
    dispose() { map.dispose(); }
  };
}

export const HYPER_EXIT = 1.86;
const REVEAL = HYPER_EXIT - .09;

// Only the tunnel wash covers the screen. Each star is a thin ribbon with a
// fixed direction and depth seed; all animation happens in the vertex shader.
export function createHyperspace(scene) {
  const uniforms = { time:{value:0}, aspect:{value:1}, reveal:{value:0}, pulse:{value:0} };
  const overlay = { transparent:true, depthTest:false, depthWrite:false, toneMapped:false, uniforms };
  const tunnel = new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    ...overlay, vertexShader:SCREEN,
    fragmentShader:`
      varying vec2 pixel;
      uniform float aspect, reveal, pulse;
      void main() {
        vec2 p=pixel*vec2(aspect,1.);
        float r=length(p);
        float throat=1./(1.+r*r*19.);
        float lens=1./(1.+p.y*p.y*5600.+p.x*p.x*4.);
        float center=1./(1.+r*r*370.);
        vec3 blue=vec3(.005,.014,.052)+vec3(.055,.24,.67)*throat;
        blue+=vec3(.56,.84,1.)*(center+.21*lens+throat*throat*.24);
        vec3 flash=vec3(.45,.82,1.)*pulse*(throat+lens);
        // Open from the vanishing point. The fleet is already rendering behind it.
        float iris=smoothstep(0.,1.,1.+r*.29-reveal*1.98);
        gl_FragColor=vec4(blue+flash,max(iris,pulse*(throat*.27+lens*.46)));
      }`
  }));
  const lanes = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2,1));
  const data = new Float32Array(560*4);
  let seed=127;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for (let i=0;i<data.length;i+=4) {
    const a=i*2.39996323;
    data[i]=Math.cos(a);
    data[i+1]=Math.sin(a);
    data[i+2]=random();
    data[i+3]=random();
  }
  lanes.setAttribute("lane",new THREE.InstancedBufferAttribute(data,4));
  lanes.instanceCount=data.length/4;
  const stars = new THREE.Mesh(lanes,new THREE.ShaderMaterial({
    ...overlay, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec4 lane;
      uniform float time,aspect,reveal,pulse;
      varying vec2 star;
      varying float intensity;
      void main() {
        float depth=fract(lane.z+time*(.66+lane.w*.56));
        float r=.048+depth*depth*2.85;
        float bright=lane.w*lane.w;
        float stretch=(.035+r*(.12+.52*bright))*(1.-.84*reveal);
        float width=(.0016+.008*bright*bright)*(.51+r*.92);
        vec2 p=lane.xy*(r-stretch*(1.-uv.y));
        p+=vec2(lane.y,-lane.x)*width*position.x;
        gl_Position=vec4(p.x/aspect,p.y,0.,1.);
        star=vec2(position.x,uv.y);
        intensity=smoothstep(.02,.21,depth)*(1.-smoothstep(.83,1.,depth))*(.35+bright+.58*pulse);
      }`,
    fragmentShader:`
      uniform float time;
      varying vec2 star;
      varying float intensity;
      void main(){
        float across=1.-abs(star.x);
        float fade=star.y*(1.-smoothstep(.83,1.,star.y));
        vec3 tint=mix(vec3(.08,.29,1.),vec3(.87,1.,1.),across*across*star.y);
        gl_FragColor=vec4(tint,across*intensity*fade*(1.-smoothstep(1.85,2.,time)));
      }`
  }));
  for (const [i,mesh] of [tunnel,stars].entries()) {
    mesh.renderOrder=100+i;
    mesh.layers.enable(1);
    mesh.frustumCulled=false;
    scene.add(mesh);
  }
  return (time,camera)=>{
    tunnel.visible=stars.visible=time<2;
    if (time>=2) return false;
    uniforms.time.value=time;
    uniforms.aspect.value=camera.aspect;
    uniforms.reveal.value=THREE.MathUtils.smoothstep(time,REVEAL,HYPER_EXIT+.035);
    uniforms.pulse.value=1-THREE.MathUtils.smoothstep(Math.abs(time-HYPER_EXIT),0,.13);
    return time>0 && time<REVEAL;
  };
}


// Each wreck has its own pose, fire locations, drift and breakup timing.
export function createShipBreakup(view, texture, pattern = 0, duration = 5) {
  const { root, hull } = view;
  const finale = pattern >= 2, ring = pattern === 3;
  const sections = finale ? splitArmor(view.armorShell, ring) : [];
  for (const { group } of sections) hull.add(group);
  // [section, surface point, outward direction] in the unscaled hull frame.
  const sites = ring ? [
    [0,[0,0,-31],[0,0,-1]], [1,[-45,9,-26],[-1,.7,-.4]], [2,[51,9,-14],[1,1,0]],
    [3,[0,20,9],[0,1,0]], [4,[3,4,63],[0,.4,1]], [1,[-53,-7,11],[-1,-1,0]],
    [2,[35,8,42],[.7,1,.4]], [0,[0,-15,-11],[0,-1,-.4]]
  ] : [
    [0,[0,0,-74],[0,0,-1]], [1,[-26,9,-14],[-1,.8,-.4]], [2,[43,8,18],[1,1,0]],
    [3,[0,25,27],[0,1,0]], [4,[22,1,48],[0,.3,1]], [0,[8,5,-44],[.2,1,0]],
    [1,[-46,-5,17],[-1,-.6,0]], [3,[0,13,-10],[0,1,-.2]]
  ];
  const vents = sites.map(([index,p,n])=>({
    section:sections[index], point:new THREE.Vector3(...p), normal:new THREE.Vector3(...n)
  }));
  const jets = createEruptions(root.parent,texture,finale ? 9 : 5);
  const origin = new THREE.Vector3(), facing = new THREE.Quaternion();
  const twist = new THREE.Quaternion(), angles = new THREE.Euler();
  const point = new THREE.Vector3(), axis = new THREE.Vector3();
  const motion = [[0,-13,-49],[-49,11,-10],[44,-21,14],[3,22,3],[-8,-10,51]];
  const spin = [[-.52,.15,.18],[.09,-.39,.84],[-.28,.29,-.64],[.26,.18,.12],[.62,-.28,-.1]];
  let nextBurst, beat;
  function reset() {
    view.armorShell.visible = true;
    if (view.fittings) view.fittings.visible = true;
    jets.reset();
    for (const {group,anchor} of sections) {
      group.visible=false;
      group.position.copy(anchor);
      group.quaternion.identity();
    }
    nextBurst = 0;
    beat = finale ? 0 : 1+pattern*3;
  }
  function start() {
    reset();
    origin.copy(root.position);
    facing.copy(root.quaternion);
    root.visible = hull.visible = true;
    if (view.warp) view.warp.visible = false;
    if (view.portLight) view.portLight.visible = false;
    for (const gun of view.guns) gun.muzzle.visible = false;
  }
  function draw(age, burst) {
    const t = Math.min(1,age/duration), fall = t*(.4+.6*t);
    const d = pattern===1 ? -1 : 1;
    root.position.copy(origin).add(point.set(d*fall*(finale?49:110),-fall*(finale?69:134),-(t*30+fall*28)));
    twist.setFromEuler(angles.set(-t*(pattern === 1 ? .75 : .27),d*t*.41,d*t*.79));
    root.quaternion.copy(facing).multiply(twist);
    if (finale && t>=.33) {
      view.armorShell.visible = view.fittings.visible = false;
      sections.forEach(({group,anchor},i)=>{
        const peel = Math.max(0,(t-.33-i*.032)*1.64);
        group.visible=true;
        group.position.copy(anchor).addScaledVector(point.fromArray(motion[i]),peel*(.65+.35*peel));
        group.rotation.set(spin[i][0]*peel,spin[i][1]*peel,spin[i][2]*peel);
      });
    }
    if (age>=nextBurst && root.visible) {
      const vent = vents[beat++%vents.length];
      const section = vent.section;
      const part = section ? section.group : hull;
      point.copy(vent.point);
      if (section) point.sub(section.anchor);
      part.localToWorld(point);
      axis.copy(vent.normal).transformDirection(part.matrixWorld);
      jets.pop(point,axis,(finale ? 22+15*t : 30)*view.hullScale,age,false,part);
      // Retain sparks and audio without stacking a generic fire sprite.
      burst(point,19);
      nextBurst=age+(finale ? .35-.17*t : .74-.36*t);
    }
    jets.draw(age);
    if (t>=1) root.visible=false;
    return t>=1;
  }
  return {start,draw,reset};
}


export const WINGMEN = 7;
const WINGMEN_TUNING = {
  Rookie: { cooldown: 2.65, accuracy: .22, pursuit: 1.25 },
  Standard: { cooldown: 2.02, accuracy: .39, pursuit: 1.5 },
  Ace: { cooldown: 1.52, accuracy: .54, pursuit: 1.8 }
};

export function wingmanSkill(friendly, hostile) {
  return friendly > hostile ? "Rookie" : friendly === hostile ? "Standard" : "Ace";
}

// At squadron distances the individual panels are smaller than a pixel.
// Preserve the two silhouettes, wing markings and engine locations instead.
function distantFighter(rebel) {
  const b = makeCraftBatch();
  const hull = armor(rebel ? "#c7c5bb" : "#797d88", .28), dark = armor("#323a4b");
  const stripe = armor(rebel ? "#b84d44" : "#ffbb12"), core = glow("#ffd4b8");
  b.put(hull, loft([[rebel ? -5.5 : -6.58, 0, 0, .32, .2], [-1, 0, 0, 1.1, .6],
    [rebel ? 3.7 : 4, 0, 0, .91, .52]], 6));
  if (rebel) b.box(dark, [1.12, .64, 1.95], [0, .72, -1.54]);
  else {
    b.box(dark, [1.58, 1.11, 2.72], [0, .93, 1.15]);
    b.put(stripe, plate([[2.15, .51], [4.3, 2.12], [4.2, .38]], .21).rotateY(-Math.PI / 2));
  }
  for (const s of [-1, 1]) {
    const x = s * (rebel ? 1.49 : 1.65), z = rebel ? 4.05 : 2.72;
    b.put(dark, loft([[-.55, x, 0, .69, .68], [z, x, 0, .79, .79]], 8));
    b.put(core, new THREE.CircleGeometry(.58, 8), [x, 0, z + .02]);
    if (rebel) {
      b.put(core, new THREE.CircleGeometry(.25, 6), [x, -1.03, z + .14]);
      for (const t of [-1, 1]) {
        const bank = s * t * .255;
        b.box(hull, [4.4, .24, 1.61], [s * 3.18, t * 1.29 - .34, .96], [0, s * .24, bank]);
        b.box(stripe, [1.04, .27, 1.65], [s * 3.88, t * 1.47 - .34, .79], [0, s * .24, bank]);
        b.box(dark, [.34, .39, 3.1], [s * 5.08, t * 1.82 - .34, -.8]);
      }
    } else {
      b.put(hull, deltaWing(s));
      b.beam(stripe, [s * .55, .15, -3.45], [s * 1.93, .51, 2.25], .53, .42);
      b.beam(stripe, [s * 3.15, 0, 2.28], [s * 4.59, 0, 1.54], .29, .32);
    }
  }
  return b;
}

function distantWingmen(scene, fighter) {
  const b = distantFighter(fighter === "Rebel Fighter");
  return b.compile().children.map(({ geometry, material }) => {
    const mesh = new THREE.InstancedMesh(geometry, material, WINGMEN);
    mesh.name = "Distant wingmen";
    mesh.userData.fighterName = fighter;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
}

export function createFleetBattle(scene, texture, playerFighter, fire = texture) {
  const hyperspace = createHyperspace(scene);
  const first = createCarrierView(scene, texture, "longbow", true);
  const wrecks = [0, 1].map((i) => {
    const view = i ? { ...first, root: new THREE.Group(), hull: new THREE.Group(), armorShell: first.armorShell.clone() } : first;
    if (i) {
      view.hull.scale.copy(first.hull.scale);
      view.hull.add(view.armorShell);
      view.root.add(view.hull);
      scene.add(view.root);
    }
    return { view, breakup: createShipBreakup(view, fire, i, 15) };
  });
  const capacity = 24;
  const tracers = createTracers(scene, capacity);
  const shotPosition = new THREE.Vector3(), shotRotation = new THREE.Quaternion();
  const friendlyLight = new THREE.Color(.01,.58,1), hostileLight = new THREE.Color(1,.13,.04);
  // There is only one Falcon. Bind each escort to the same model family
  // at both distances, and share textures across the mixed formation.
  const models = [];
  if (playerFighter.name === "The Falcon") {
    const plates = playerFighter.getObjectByName("Falcon armor").material.map;
    const engines = exhaustMap();
    models.push(createRebelFighter(plates,engines),createJediFighter(plates,engines));
  } else models.push(playerFighter);
  const wings = models.map(model => ({ model, distant:distantWingmen(scene,model.name), count:0 }));
  const mates = Array.from({ length: WINGMEN }, (_, i) => {
    // Simulation uses ship.visible for alive/dead, independent of model detail.
    const ship = new THREE.Group();
    const wing = wings[i % wings.length];
    const detail = wing.model.clone();
    ship.add(detail);
    scene.add(ship);
    return { ship, detail, wing, i, timer: 0, down: -1, warn: -1 };
  });
  function drawWingmen(camera) {
    for (const wing of wings) wing.count=0;
    for (const { ship, detail, wing } of mates) {
      if (!ship.visible) continue;
      const threshold = detail.visible ? 185 : 165;
      detail.visible = ship.position.distanceToSquared(camera.position) < threshold * threshold;
      if (detail.visible) continue;
      ship.updateMatrix();
      for (const mesh of wing.distant) mesh.setMatrixAt(wing.count, ship.matrix);
      wing.count++;
    }
    for (const { distant, count } of wings) for (const mesh of distant) {
      mesh.visible = count > 0;
      mesh.count = count;
      if (count) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  const shots = [];
  const end = new THREE.Vector3();
  const delta = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const nose = new THREE.Vector3(0, 0, -1);
  const face = new THREE.Quaternion();
  let clock = 0;
  let nextCasualty = 0;
  let bossAge = 0;
  let bossSequence = false;
  let skill = "Ace";
  let seed = 14;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const alive = (mate) => mate.ship.visible && mate.down < 0;
  function reset() {
    clock = nextCasualty = bossAge = 0;
    bossSequence = false;
    skill = "Ace";
    seed = 14;
    shots.length = 0;
    tracers.flush(0);
    wrecks.forEach(({ view, breakup }, i) => {
      view.root.position.set(i ? 381 : -395, i ? 16 : 170, i ? -696 : -594);
      view.root.rotation.set(i ? .17 : -.24, i ? -.83 : .68, i ? -.16 : .32);
      breakup.start();
      breakup.draw(0, () => {});
    });
    for (const { ship, i, detail } of mates) {
      detail.visible = true;
      const openings = [[-214, 39, -123], [197, 71, -201], [-116, 113, -261], [22, 9, -101],
        [98, -38, -273], [-257, -36, -302], [231, 138, -371]];
      ship.position.set(...openings[i]);
      ship.quaternion.identity();
      ship.visible = true;
    }
    mates.forEach((mate, i) => { mate.timer = .22 + i * .29; mate.down = mate.warn = -1; });
  }
  let battleCue;
  function shoot(from, to, hostile, hit, target) {
    if (shots.length >= capacity) {
      if (!hit) return;
      shots.shift();
    }
    const start = from.clone();
    battleCue?.(hostile ? "hostile" : "allied", start, .45);
    const velocity = to.clone().sub(from).normalize();
    shots.push({ start, velocity, hostile, age: 0, length: from.distanceTo(to), hit, target,
      batch: target?.batch, member: target?.member });
  }
  function update(dt, patrol, carrier, playerPosition, burst, cue) {
    battleCue = cue;
    clock += dt;
    wrecks.forEach(({ breakup }) => breakup.draw(clock, burst));
    const live = patrol.enemies.filter((enemy) => enemy.model.visible);
    const standing = mates.filter(alive);
    const bossActive = carrier.phase === "active";
    const bossRush = bossActive || carrier.phase === "arriving";
    if (bossRush && !bossSequence) {
      bossSequence = true;
      for (const mate of standing) mate.warn = -1;
      for (let i = shots.length - 1; i >= 0; i--) if (shots[i].hit) shots.splice(i, 1);
    }
    if (bossActive) bossAge += dt;
    skill = wingmanSkill(standing.length + 1, live.length);
    const tuning = WINGMEN_TUNING[skill];
    if (!bossRush && live.length && standing.length + 1 - live.length > 2 && clock >= nextCasualty) {
      const mate = standing.find(({ warn }) => warn < 0);
      if (mate) {
        mate.warn = clock;
        nextCasualty = clock + 1.38;
        // Pick a survivor close enough that its cannon bolt reads as the cause of the loss.
        const attacker = live.reduce((best, foe) => foe.position.distanceToSquared(mate.ship.position)
          < best.position.distanceToSquared(mate.ship.position) ? foe : best);
        shoot(attacker.position, mate.ship.position, true, mate);
      }
    }
    for (const mate of mates) {
      const { ship, i } = mate;
      if (!ship.visible) continue;
      if (mate.down >= 0) {
        const tumble = clock - mate.down;
        ship.rotation.z += dt * 4;
        ship.position.y -= dt * (31 + tumble * 40);
        ship.position.z -= dt * 32;
        if (tumble > .77) { ship.visible = false; burst(ship.position, 42); }
        continue;
      }
      const foe = live[i % live.length];
      const phase = clock * (.65 + i * .045) + i * 1.5;
      if (bossRush) {
        end.copy(carrier.port.position).add(delta.set((i - 3) * 12, 11 + i % 3 * 17, 0));
        // The port does not resolve until the warp ends; keep the squad together during arrival.
        if (!bossActive) end.copy(playerPosition).add(delta.set((i - 3) * 27, 26, -124));
      } else {
        const side = i % 2 ? 1 : -1;
        end.copy(playerPosition).add(delta.set(side * (92 + i * 16) + Math.cos(phase) * 43,
          -23 + (i % 4) * 32 + Math.sin(phase * 1.55) * 34, -162 - i * 17 + Math.sin(phase) * 61));
        if (foe) end.lerp(foe.position, .28);
      }
      delta.copy(end).sub(ship.position);
      if (delta.lengthSq() > 2) ship.quaternion.slerp(face.setFromUnitVectors(nose, delta.normalize()), 1 - Math.exp(-dt * 6));
      if (!bossRush) {
        for (const other of standing) {
          if (other === mate) continue;
          delta.copy(ship.position).sub(other.ship.position);
          const gap = delta.length();
          if (gap > 0 && gap < 75) end.addScaledVector(delta, (75 - gap) * 1.15 / gap);
        }
      }
      ship.position.lerp(end, 1 - Math.exp(-dt * (bossRush ? 1.42 : tuning.pursuit)));
      mate.timer -= dt;
      if (mate.timer <= 0) {
        mate.timer = (bossRush ? .43 : tuning.cooldown) + random() * .26;
        if (bossActive) shoot(ship.position, carrier.port.position, false);
        else if (foe) {
          const accurate = random() < tuning.accuracy;
          end.copy(foe.position).addScaledVector(foe.velocity, .24);
          if (!accurate) end.add(delta.set((i % 2 ? 1 : -1) * 9, 5, -7));
          shoot(ship.position, end, false, null, accurate ? foe : null);
          if (random() < .67) shoot(foe.position, ship.position, true);
        }
      }
      if (bossActive && bossAge >= .12 + standing.indexOf(mate) * .13 && mate.warn < 0) {
        const gun = carrier.guns[i % carrier.guns.length];
        mate.warn = clock;
        gun.barrage = .135;
        shoot(gun.position, ship.position, true, mate);
      }
      if (mate.warn >= 0 && clock - mate.warn > 1.25) {
        mate.down = clock;
        burst(ship.position, 28);
      }
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i];
      shot.age += dt;
      const travel = shot.age * 440;
      if (shot.hit) {
        shot.velocity.copy(shot.hit.ship.position).sub(shot.start);
        shot.length = shot.velocity.length();
        shot.velocity.normalize();
        if (travel >= shot.length && shot.hit.down < 0) {
          shot.hit.down = clock;
          burst(shot.hit.ship.position, 33);
        }
      }
      const foe = shot.target;
      if (foe?.model.visible && foe.batch === shot.batch && foe.member === shot.member && !bossRush) {
        shot.velocity.copy(foe.position).sub(shot.start);
        shot.length = shot.velocity.length();
        shot.velocity.normalize();
        if (travel >= shot.length) {
          const destroyed = patrol.hit(foe);
          burst(foe.position, destroyed ? 42 : 12);
        }
      }
      if (travel >= shot.length || shot.age > 1.25) { shots.splice(i, 1); continue; }
      shotPosition.copy(shot.start).addScaledVector(shot.velocity, travel);
      shotRotation.setFromUnitVectors(up, shot.velocity);
      tracers.add(shotPosition, shotRotation, shot.hostile ? hostileLight : friendlyLight, 1.52, 14);
    }
    tracers.flush(clock);
  }
  return { reset, update, hyperspace, drawWingmen, get skill() { return skill; }, get allies() { return mates.filter(alive).length; } };
}
