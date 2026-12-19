import * as THREE from "three";
import { makeCraftBatch, loft, plate } from "./craft-geometry.js";

const ice = new THREE.Color("#eaf4ff"), frost = new THREE.Color("#c3d3e1");
const hull = new THREE.Color("#8597aa"), steel = new THREE.Color("#48586c");
const graphite = new THREE.Color("#263243"), recess = new THREE.Color("#111c2d");
const red = new THREE.Color("#aa4434");
const across = [0,Math.PI/2,0], along = [Math.PI/2,0,0];
const tau = 2*Math.PI;

function drum(batch, paint, x, y, z, top, bottom, height, sides = 12) {
  batch.put(paint,new THREE.CylinderGeometry(top,bottom,height,sides),[x,y,z]);
}

const mounts = [[-210,70],[203,44],[-46,-56],[263,-111],[-302,-120],[34,-140]];
const perimeter = [[-336,-146],[-264,-151],[-224,-116],[-185,-154],[-81,-154],[-43,-120],
    [-7,-179],[82,-179],[112,-139],[197,-139],[232,-169],[309,-151],[285,-56],
    [315,-10],[269,44],[260,118],[133,143],[40,169],[-72,150],[-186,150],[-264,114],
    [-256,39],[-319,19],[-294,-37],[-339,-66],[-336,-146]];

// Bake compacted snow, contact shade and vehicle tracks once into the
// terrain's diffuse map. Its white border clamps outside the base.
export function outpostSnow() {
  const width=384, height=224;
  const pixels=new Uint8Array(width*height*4).fill(255);
  function stamp(x,z,radius,depth) {
    const cx=x/2+width/2, cy=z/2+height/2, r=radius/2;
    for (let y=Math.max(1,Math.floor(cy-r));y<Math.min(height-1,cy+r);y++) {
      for (let u=Math.max(1,Math.floor(cx-r));u<Math.min(width-1,cx+r);u++) {
        const weight=1-((y-cy)**2+(u-cx)**2)/(r*r);
        if (weight<=0) continue;
        const at=4*(y*width+u), shade=depth*weight;
        pixels[at]=Math.min(pixels[at],255-shade);
        pixels[at+1]=Math.min(pixels[at+1],255-.86*shade);
        pixels[at+2]=Math.min(pixels[at+2],255-.68*shade);
      }
    }
  }
  function path(points,tracks=false) {
    for (let i=1;i<points.length;i++) {
      const [x,z]=points[i-1], dx=points[i][0]-x, dz=points[i][1]-z;
      const length=Math.hypot(dx,dz);
      for (let j=0;j<=length;j+=2) {
        const t=j/length, px=x+t*dx, pz=z+t*dz;
        stamp(px,pz,tracks?12:18,tracks?64:156);
        if (tracks) for (const s of [-1,1]) stamp(px+s*dz*4/length,pz-s*dx*4/length,2.7,114);
      }
    }
  }
  path(perimeter);
  for (const [x,z] of mounts) stamp(x,z,51,226);
  for (const [x,z,r] of [[101,95,80],[-132,-109,59],[151,-98,55],[-110,-30,80],
    [135,-26,67],[17,6,81],[-102,40,68],[18,73,57],[150,22,55]]) stamp(x,z,r,221);
  path([[-211,65],[-155,102],[-80,110],[-40,91],[-38,45],[-63,7],[-73,-62],[-132,-102]],true);
  path([[-132,-102],[-82,-96],[-40,-90],[24,-93],[75,-82],[149,-100],[217,-54],[201,40]],true);
  path([[72,-83],[73,-32],[92,1],[125,9],[166,65],[200,46]],true);
  path([[-182,-62],[-233,-36],[-243,17],[-210,71]],true);
  const map=new THREE.DataTexture(pixels,width,height);
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// One painted batch and one set of lights for the entire outpost. Ground
// coordinates are shared with the walker footing and flight collision surface.
export function buildOutpost(scene, snow, paint, lamps) {
  const b = makeCraftBatch(paint,.036);
  const batteries = mounts.map(([x,z])=>{
    const y = snow(x,z);
    drum(b,frost,x,y,z,22,40,13);
    drum(b,graphite,x,y+7,z,19,22,4);
    drum(b,hull,x,y+9,z,17,18,2);
    drum(b,graphite,x,y+11,z,11,13,4);
    drum(b,steel,x,y+13,z,10,10,1.5);
    for (let i=0;i<8;i++) {
      const a = i*tau/8;
      b.box(i%2 ? ice : steel,[6,3,8],[x+Math.sin(a)*15,y+10,z+Math.cos(a)*15],[0,a,0]);
    }
    return { position:new THREE.Vector3(x,y+21,z), aim:new THREE.Quaternion(), hits:0 };
  });

  // Zig-zag revetments with a snow berm, raised coping and inset slit lights.
  for (let i=1;i<perimeter.length;i++) {
    const [x,z]=perimeter[i-1], [endX,endZ]=perimeter[i];
    const dx=endX-x, dz=endZ-z, span=Math.hypot(dx,dz);
    const parts=Math.ceil(span/48), rotation=[0,Math.atan2(-dz,dx),0];
    for (let j=0;j<parts;j++) {
      const cx=x+dx*(j+.5)/parts, cz=z+dz*(j+.5)/parts, y=snow(cx,cz);
      const width=span/parts;
      b.box(steel,[width+2,12,9],[cx,y+1,cz],rotation);
      b.box(ice,[width+2,2.3,11],[cx,y+7,cz],rotation);
      b.box(frost,[width+1,8,15],[cx-dz*8/span,y,cz+dx*8/span],[.54,rotation[1],0,"YXZ"]);
      b.box(graphite,[2.8,10,10],[cx,y+2,cz],rotation);
      b.box(lamps,[5.5,.83,9.45],[cx+dx*.26/parts,y+4,cz+dz*.26/parts],rotation);
    }
  }

  // Snow-capped command blocks linked by enclosed galleries.
  function bunker(x,z,w,d,h) {
    const y=snow(x,z);
    b.box(steel,[w,h+6,d],[x,y+h*.5-3,z]);
    b.box(hull,[w+2,3,d+2],[x,y+h,z]);
    b.box(ice,[w+1,2,d+1],[x,y+h+1.9,z]);
    for (const side of [-1,1]) {
      b.box(recess,[w*.7,3,1],[x,y+h-3,z+side*d*.5]);
      b.box(lamps,[w*.44,.88,1.3],[x,y+h-2.9,z+side*d*.5]);
      b.box(frost,[w*.24,2.6,d*.48],[x+side*w*.24,y+h+3,z]);
    }
    for (let i=0;i<3;i++) b.box(steel,[w*.15,1,2],[x,y+h+3,z+i*4-4]);
    for (const side of [-1,1]) {
      b.box(frost,[w*.48,h+2,7],[x,y+h*.3,z+side*(d*.5+3)],[side*-.56,0,0]);
      b.box(graphite,[4,1,d*.66],[x+side*w*.4,y+h+3,z]);
    }
  }
  bunker(20,14,77,62,16);
  bunker(15,74,46,62,10);
  bunker(80,33,68,32,11);
  bunker(-45,12,60,31,10);
  bunker(-98,33,61,48,14);
  bunker(154,22,50,57,14);
  bunker(16,-46,49,60,10);

  // Ribbed barrel vaults. Both ends have recessed, floodlit blast doors.
  for (const [x,z,w,d] of [[-120,-32,57,72],[-177,-28,35,54],[141,-34,55,53]]) {
    const y=snow(x,z), height=w*.43;
    const arch = (r,depth)=>new THREE.CylinderGeometry(r,r,depth,10,1,false,-Math.PI/2,Math.PI)
      .rotateX(-Math.PI/2).scale(1,.87,1);
    b.box(graphite,[w,10,d],[x,y-2,z]);
    b.put(frost,arch(w*.5,d),[x,y+2,z]);
    for (let k=-2;k<=2;k++) {
      b.put(k===0 ? ice : steel,arch(w*.52,2),[x,y+2,z+d*k*.25]);
    }
    for (const side of [-1,1]) {
      const edge=z+side*(d/2+1);
      b.box(steel,[w*.76,height*.71,4],[x,y+height*.31,edge]);
      b.box(recess,[w*.62,height*.56,4.5],[x,y+height*.25,edge]);
      b.box(lamps,[w*.35,1.45,4.8],[x,y+height*.54,edge]);
      b.box(hull,[w*.15,8,d],[x+side*w*.49,y+2,z]);
    }
  }

  for (const [x,z,r] of [[-132,-109,34],[151,-98,31]]) {
    const y=snow(x,z);
    drum(b,frost,x,y,z,r+3,r+12,7,16);
    drum(b,steel,x,y+3.4,z,r,r+1,1,24);
    for (const radius of [.4,.84]) {
      b.put(frost,new THREE.RingGeometry(r*radius-1,r*radius,32).rotateX(-Math.PI/2),[x,y+4,z]);
    }
    for (let i=0;i<12;i++) {
      const a=i*tau/12;
      b.box(lamps,[3,.6,1.5],[x+r*.94*Math.sin(a),y+4,z+r*.94*Math.cos(a)],[0,a,0]);
    }
  }

  // Radar sphere on a terraced plinth, with segmented meridians and braces.
  const x=101,z=95,y=snow(x,z);
  drum(b,frost,x,y,z,48,61,12,20);
  drum(b,graphite,x,y+7,z,42,45,6,20);
  drum(b,ice,x,y+11,z,39,42,3,20);
  drum(b,steel,x,y+15,z,26,31,7,16);
  for (let i=0;i<12;i++) {
    const a=i*tau/12, dx=Math.sin(a), dz=Math.cos(a);
    b.beam(steel,[x+dx*28,y+13,z+dz*28],[x+dx*16,y+31,z+dz*16],4,5);
    b.box(lamps,[6,1,2],[x+dx*43,y+8,z+dz*43],[0,a,0]);
  }
  b.put(hull,new THREE.SphereGeometry(29,18,12),[x,y+52,z]);
  for (let i=0;i<12;i++) {
    b.put(frost,new THREE.SphereGeometry(29.55,3,10,i*tau/12,.5,.15,Math.PI-.3),[x,y+52,z]);
  }
  for (const dy of [-15,0,15]) drum(b,steel,x,y+52+dy,z,Math.sqrt(900-dy*dy),Math.sqrt(900-dy*dy),1.25,32);
  drum(b,graphite,x,y+81,z,5,8,2);
  for (const [mx,mz,height] of [[-187,16,39],[-60,94,26],[67,-63,42],[207,-43,31],[-237,-66,30]]) {
    const my=snow(mx,mz);
    drum(b,steel,mx,my+3,mz,5,11,13,8);
    b.box(graphite,[1.3,height,1.3],[mx,my+height/2+7,mz]);
    b.box(lamps,[2,2,2],[mx,my+height+7,mz]);
    for (const s of [-1,1]) b.beam(hull,[mx+s*6,my+6,mz],[mx,my+height*.72,mz],1.4);
  }
  const buildings=b.compile();
  buildings.name="Hoth outpost";
  scene.add(buildings);
  return batteries;
}

// Local +Z points at the target. The twin barrels and their launch points
// share the same offsets so the tracer begins at the muzzle even at full slew.
export const MUZZLE_X=4, MUZZLE_Y=4, MUZZLE_Z=38;
export function batteryModel(paint, lamps) {
  const b=makeCraftBatch(paint,.075);
  drum(b,graphite,0,-7,0,10,11,3);
  b.put(steel,loft([[-12,0,-1,8,6],[-6,0,0,11,9],[6,0,0,10,8],[12,0,-3,8,4]],8,.5));
  b.box(recess,[14,11,9],[0,1,9]);
  for (const s of [-1,1]) {
    const sx=s*10;
    // Sloping side armor, recessed vent and a snow cap above the mantle.
    b.put(hull,plate([[-12,-4],[-6,-8],[8,-8],[14,-4],[11,4],[6,10],[-6,10],[-12,5]],5),[sx,0,0],across);
    b.box(ice,[5.3,1.3,13],[sx,10,-.15]);
    b.put(frost,plate([[-5,0],[-3,-5],[5,-5],[7,0],[5,6],[-3,6]],.43),[s*12.55,1,-1],across);
    b.put(red,plate([[-3.6,2.4],[-2.6,1],[-2,-.7],[-.6,-1.7],[-.6,1],[-1.55,1.3],
      [0,3.8],[1.55,1.3],[.6,1],[.6,-1.7],[2,-.7],[2.6,1],[3.6,2.4],[4,.2],
      [3.6,-1.8],[2,-3.4],[0,-4],[-2,-3.4],[-3.6,-1.8],[-4,.2]],.18),[s*12.85,1,-2],across);
    b.box(graphite,[1,4,4.5],[s*12.3,.4,7.1]);
    for (let j=-1;j<=1;j++) b.box(hull,[1,.5,4],[s*12.5,j+.4,7.1]);
    b.box(steel,[4,4,2],[sx,-3,11]);
    b.box(lamps,[2.7,.76,1],[sx,-2,12]);
    b.box(graphite,[5,8,4],[sx,0,-11]);
    b.box(lamps,[3,.85,.55],[sx,.4,-13]);
    b.beam(steel,[s*5,-6,10],[s*5,3,17],1.75);
    b.box(hull,[6,6,9],[s*MUZZLE_X,MUZZLE_Y,11]);
    for (const [z,r,len,color] of [[26,1.18,23,steel],[17,2.35,5,graphite],[21,1.75,1,hull],
      [31,1.6,1,graphite],[36.4,1.8,3,steel],[37.95,1.28,.16,recess]]) {
      b.put(color,new THREE.CylinderGeometry(r,r,len,8),[s*MUZZLE_X,MUZZLE_Y,z],along);
    }
  }
  b.box(ice,[13,1.2,10],[0,8.7,-3]);
  b.box(recess,[11,5,1],[0,-.5,-12]);
  for (let i=-1;i<=1;i++) b.box(hull,[10,.52,.76],[0,i*1.36-.5,-12.7]);
  return b.compile();
}
