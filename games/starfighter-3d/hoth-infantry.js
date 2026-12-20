import * as THREE from "three";
import { makeCraftBatch } from "./craft-geometry.js";

const PER_WALKER = 6;
export const TROOP_SCALE = 1.23;
const UP = new THREE.Vector3(0,1,0);

function troopModels(scene,paint,count) {
  const coat = new THREE.Color("#e1e5ec"), helmet = new THREE.Color("#fffaf2");
  const black = new THREE.Color("#131d27"), belt = new THREE.Color("#908574");
  const body = makeCraftBatch(paint,.21);
  body.box(coat,[1.43,1.52,1],[0,.12,0]);
  body.box(helmet,[1.24,1,.56],[0,.33,.39]);
  body.box(belt,[1.52,.32,1.13],[0,-.5,0]);
  body.box(coat,[1.29,1.49,.65],[0,.27,-.79]);
  body.box(black,[.86,.39,.19],[0,.37,-1.08]);
  body.box(coat,[1.6,1.77,.35],[0,-1.16,-.86],[.32,0,0]);
  body.put(helmet,new THREE.CylinderGeometry(.58,.84,1.2,8),[0,1.39,.05]);
  body.put(helmet,new THREE.SphereGeometry(.69,8,4,0,Math.PI*2,0,Math.PI/2),[0,1.86,.05]);
  for (const s of [-1,1]) {
    body.box(black,[.44,.18,.16],[s*.27,1.68,.63],[0,s*.28,s*.07]);
    body.box(helmet,[.56,.63,.84],[s*.9,.54,.07]);
    body.beam(coat,[s*.97,.35,.07],[s*.38,.12,1.13-s*.47],.48);
    body.box(belt,[.46,.61,.49],[s*.6,-.6,.45]);
  }
  body.box(black,[.38,.43,2.4],[.27,.32,1.43]);
  body.box(black,[.22,.23,1.1],[.27,.32,3.05]);
  const leg=makeCraftBatch(paint,.32);
  leg.box(coat,[.58,1.72,.7],[0,-.85,0]);
  leg.box(black,[.63,.46,.96],[0,-1.84,.13]);
  const distant=makeCraftBatch(paint,.32);
  distant.box(coat,[1.8,3.7,1.35],[0,-.1,0]);
  distant.box(black,[1.25,.48,2.7],[0,.35,1]);
  distant.box(helmet,[1.38,1.42,1.32],[0,1.84,0]);
  function batch(build,n) {
    const {geometry,material}=build.compile().children[0];
    const mesh=new THREE.InstancedMesh(geometry,material,n);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }
  const coats=batch(body,count), boots=batch(leg,count*2), dots=batch(distant,count);
  const shadows=new THREE.InstancedMesh(new THREE.CircleGeometry(1,8).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:"#344861",transparent:true,opacity:.48,depthWrite:false}),count);
  shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadows.frustumCulled=false;
  scene.add(shadows);
  const pose=new THREE.Object3D(), joint=new THREE.Object3D();
  const matrix=new THREE.Matrix4();
  return (troops,camera)=>{
    coats.count=boots.count=dots.count=shadows.count=0;
    for (const unit of troops) {
      if (!unit.alive) continue;
      const near=camera.position.distanceToSquared(unit.position)<300**2;
      pose.position.copy(unit.position);
      pose.scale.setScalar(TROOP_SCALE);
      pose.rotation.y=unit.yaw;
      pose.updateMatrix();
      const bodyMesh=near ? coats : dots;
      bodyMesh.setMatrixAt(bodyMesh.count++,pose.matrix);
      matrix.makeScale(2.75,1,1.52).setPosition(unit.position.x+.85,unit.ground+.16,unit.position.z);
      shadows.setMatrixAt(shadows.count++,matrix);
      if (!near) continue;
      for (const s of [-1,1]) {
        joint.position.set(s*.39,-.51,0);
        joint.rotation.x=s*unit.stride*.58;
        joint.updateMatrix();
        boots.setMatrixAt(boots.count++,matrix.multiplyMatrices(pose.matrix,joint.matrix));
      }
    }
    for (const mesh of [coats,boots,dots,shadows]) {
      mesh.visible=mesh.count>0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate=true;
    }
  };
}

// These squads never enter the enemy roster. Their tracers are cosmetic,
// and the only things that can hit them are a friendly shell or a player bolt.
export function createInfantry(scene,walkers,batteries,paint,snow,effects) {
  const troops=walkers.flatMap(walker=>Array.from({length:PER_WALKER},(_,i)=>({
    walker, i, position:new THREE.Vector3(), phase:walker.i*1.71+i*2.39,
    base:batteries[(walker.i*2+i)%batteries.length]
  })));
  const paintSquads=troopModels(scene,paint,troops.length);
  const hit=new THREE.Vector3(), sphere=new THREE.Sphere(new THREE.Vector3(),3.7);
  let nextRifle, rifleIndex;
  function advance(time) {
    for (const unit of troops) {
      if (!unit.alive) continue;
      const {walker,i,position,phase,base}=unit;
      const side=i%2 ? 1 : -1;
      const x=walker.root.position.x+side*(29+Math.floor(i/2)*9+5*Math.sin(time*.52+phase));
      const z=Math.min(-215,walker.root.position.z)-15+Math.floor(i/2)*19+10*Math.sin(time*.3+phase);
      unit.stride=Math.sin(time*(9+i*.37)+phase);
      unit.ground=snow(x,z);
      position.set(x,unit.ground+TROOP_SCALE*(2.46+.13*Math.abs(unit.stride)),z);
      unit.yaw=Math.atan2(base.position.x-x,base.position.z-z);
    }
  }
  function reset() {
    nextRifle=.52;
    rifleIndex=0;
    for (const troop of troops) troop.alive=true;
    advance(0);
  }
  function fire(time,launch,cue) {
    if (time<nextRifle) return;
    nextRifle=time+.57;
    for (let i=0;i<troops.length;i++) {
      const unit=troops[rifleIndex++%troops.length];
      if (!unit.alive) continue;
      launch(unit,time,cue);
      break;
    }
  }
  function remove(unit,time) {
    if (!unit.alive) return;
    unit.alive=false;
    effects.pop(unit.position,UP,8,time);
  }
  function intercept(ray,limit,time) {
    // Skip the squad sweep entirely for high passes. Use the swept ray so
    // fast lasers cannot step over a small target between two animation frames.
    if (Math.min(ray.origin.y,ray.origin.y+ray.direction.y*limit)>11) return null;
    let victim;
    for (const unit of troops) {
      if (!unit.alive) continue;
      sphere.center.copy(unit.position);
      if (sphere.containsPoint(ray.origin)) { victim=unit; break; }
      if (!ray.intersectSphere(sphere,hit)) continue;
      const distance=ray.origin.distanceTo(hit);
      if (distance<=limit) { limit=distance; victim=unit; }
    }
    if (!victim) return null;
    remove(victim,time);
    return victim.position;
  }
  return { troops, reset, advance, fire, remove, intercept, draw(camera) { paintSquads(troops,camera); } };
}
