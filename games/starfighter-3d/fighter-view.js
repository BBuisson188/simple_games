import * as THREE from "three";
import { armor, glow, loft, makeCraftBatch, paintedMetal, plate } from "./craft-geometry.js";

export const FIGHTER_NAMES = ["TIE", "Vulture"];

function palisade() {
  const b = makeCraftBatch(paintedMetal(), .22);
  const steel = new THREE.Color("#adbdd2"), edge = new THREE.Color("#dce7ed");
  const joint = new THREE.Color("#49566d"), cell = new THREE.Color("#30384a");
  const glass = armor("#11192c", .23, .13, .16);
  const red = glow("#ff6036");

  // A spherical pressure pod, recessed octagonal viewport and radial frame.
  b.put(steel, new THREE.SphereGeometry(2.58, 12, 8));
  const front = [Math.PI/2, 0, 0];
  b.put(joint, new THREE.CylinderGeometry(1.87, 2, .61, 12), [0,0,-2.03], front);
  b.put(glass, new THREE.CircleGeometry(1.66, 8), [0,0,-2.61], [0,Math.PI,0]);
  b.put(edge, new THREE.CylinderGeometry(1.92, 1.6, .3, 8, 1, true), [0,0,-2.48], front);
  b.put(steel, new THREE.RingGeometry(.62,.73,8), [0,0,-2.65], [0,Math.PI,0]);
  for (let i = 0; i < 8; i++) {
    const at = (index, r) => [r*Math.cos(index*Math.PI/4), r*Math.sin(index*Math.PI/4), -2.64];
    b.beam(joint, at(i,.69), at(i,1.69), .092);
  }
  b.box(joint,[1.72,.27,1.7],[0,2.45,0]);
  b.box(cell,[2.55,1.5,.7],[0,0,2.28]);
  const outline = [[-3.72,-3.35],[-3.72,3.35],[0,5.92],[3.72,3.35],[3.72,-3.35],[0,-5.92]];
  for (const side of [-1,1]) {
    b.box(joint,[.64,.62,1.3],[side*.92,-1.72,-1.73]);
    b.box(red,[.4,.31,.14],[side*.92,-1.72,-2.39]);
    b.box(red,[.28,.91,.13],[side*.76,0,2.67]);
    const fin = side*5;
    b.put(joint,new THREE.CylinderGeometry(.84,1.29,3,8),[side*3.48,0,0],[0,0,-side*Math.PI/2]);
    b.beam(edge,[side*1.96,.86,0],[fin,.72,0],.32,.86);
    b.put(steel,plate(outline,.46),[fin,0,0],[0,-Math.PI/2,0]);
    const inset = outline.map(([z,y]) => [z*.9,y*.92]);
    // One through-panel and six through-ribs expose details on both faces.
    b.put(cell,plate(inset,.53),[fin,0,0],[0,-Math.PI/2,0]);
    for (const [z,y] of outline) b.beam(steel,[fin,0,0],[fin,y,z],.63,.22);
    b.put(joint,new THREE.CylinderGeometry(1.19,1.19,.94,6),[fin,0,0],[0,0,Math.PI/2]);
    b.put(edge,new THREE.CylinderGeometry(.8,.8,1.06,6),[fin,0,0],[0,0,Math.PI/2]);
    b.box(joint,[1.19,.62,.62],[fin,0,0]);
  }
  return b.compile();
}

function mako() {
  const b = makeCraftBatch(paintedMetal(), .21);
  const metal = new THREE.Color("#4566ba"), steel = new THREE.Color("#9bb4dc");
  const dark = new THREE.Color("#262e4a"), enamel = new THREE.Color("#eff6ff");
  const glass = armor("#1d2648", .34, .15, .17);
  const pink = glow("#ff417c");
  b.put(dark, loft([[-4.1, 0, 0, 0.46, 0.26], [-2.9, 0, 0.06, 1.87, 0.74], [-0.4, 0, 0.06, 2.36, 1.05],
    [2.8, 0, 0, 2.29, 0.82], [4.55, 0, -0.03, 1.21, 0.65]]));
  b.put(glass, loft([[-3.57, 0, 0.42, 0.51, 0.26], [-2.19, 0, 0.87, 1.01, 0.65], [0.1, 0, 1.16, 1.26, 0.92],
    [2.42, 0, 0.68, 0.89, 0.56]], 12));
  b.beam(pink, [-0.39, 0.42, -3.72], [0.39, 0.42, -3.72], 0.108);
  for (const side of [-1, 1]) {
    const mirror = (x) => x * side;
    const pods = [
      [-6.7, mirror(4.66), 0.06, 0.07, 0.10], [-4.52, mirror(4.2), 0.03, 0.68, 0.43],
      [-1.56, mirror(3.73), 0.18, 1.42, 0.92], [1.5, mirror(3.65), 0.19, 1.41, 1.06],
      [4.67, mirror(3.71), 0.35, 0.94, 0.8], [5.64, mirror(3.77), 0.49, 0.38, 0.46]
    ];
    // Bands use the same cross section as the pod, so they wrap all the
    // way round without gaps or an extra layer of transparent decals.
    const section = (t) => pods[2].map((v,i) => THREE.MathUtils.lerp(v,pods[3][i],t));
    const band = [section(.13), section(.31), section(.55), section(.68)];
    const blade = loft([...pods.slice(0,3), ...band, ...pods.slice(3)], 9, .65);
    const p = blade.attributes.position;
    for (let i=0;i<p.count;i++) {
      const weight = Math.max(0,1-Math.abs(p.getZ(i))/4.52);
      p.setZ(i, p.getZ(i) + (side*p.getX(i)-3.7)*.48*weight);
    }
    blade.computeVertexNormals();
    // Each loft interval contains nine quads. Color the two bands without
    // splitting the normals at their seams or adding internal end caps.
    const skin = blade.toNonIndexed();
    blade.dispose();
    const colors = new Float32Array(skin.attributes.position.count*3);
    for (let i=0;i<skin.attributes.position.count;i++) {
      const row = Math.floor(i/(9*6));
      (row === 3 || row === 5 ? enamel : metal).toArray(colors,i*3);
    }
    skin.setAttribute("color",new THREE.BufferAttribute(colors,3));
    b.put(metal,skin);
    b.put(dark, loft([[-6.15, mirror(4.63), -1.04, 0.07, 0.075], [-4.1, mirror(4.45), -1.01, 0.48, 0.30],
      [-0.64, mirror(4.06), -0.91, 0.62, 0.41], [1.14, mirror(3.92), -0.56, 0.79, 0.48]], 8, 0.75));
    b.put(steel, plate([[mirror(1.44), 2.13], [mirror(3.49), -0.79], [mirror(5.1), 0.72], [mirror(3.72), 3.68],
      [mirror(1.46), 3.29]], 0.49), [0, -0.06, 0], [Math.PI / 2, 0, 0]);
    b.beam(steel, [mirror(5.24), 0.21, 0.02], [mirror(4.76), 0.18, -4.29], 0.18);
    b.beam(pink, [mirror(4.68), 0.14, -4.46], [mirror(4.71), 0.10, -5.73], 0.12);
    b.beam(pink, [mirror(4.63), -0.95, -4.42], [mirror(4.66), -1.02, -5.5], 0.10);
    b.beam(dark, [mirror(3.79), 0.48, -3.18], [mirror(2.92), 0.93, -0.36], 0.23, 0.29);
    b.beam(steel, [mirror(4.62), 0.42, -4.28], [mirror(4.27), 1.06, -1.87], 0.14);
    b.beam(pink,[mirror(.23),.85,-3.14],[mirror(.46),1.69,-1.53],.13);
    b.beam(steel,[mirror(.46),1.69,-1.53],[mirror(.67),1.99,.21],.12);
    b.put(dark, loft([[3.5,mirror(2.19),0,.85,.69],[4.79,mirror(2.35),.04,.85,.73]],8));
    b.put(steel,new THREE.CylinderGeometry(.72,.81,.35,10),[mirror(2.35),.04,4.89],[Math.PI/2,0,0]);
    b.put(pink,new THREE.CircleGeometry(.54,10),[mirror(2.35),.04,5.08]);
  }
  return b.compile();
}

export function createFighterFleet(scene, texture, count, silhouette) {
  const template = silhouette === 0 ? palisade() : mako();
  const fleet = Array.from({ length: count }, () => {
    const model = new THREE.Group();
    const charge = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    }));
    charge.position.z = -5.3;
    charge.visible = false;
    model.add(charge);
    const fighter = template.clone();
    model.add(fighter);
    model.userData.fighter = fighter;
    model.userData.charge = charge;
    scene.add(model);
    return model;
  });
  return fleet;
}
