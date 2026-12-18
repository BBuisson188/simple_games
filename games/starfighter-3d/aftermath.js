import * as THREE from "three";

// A bounded pool of surface jets. Each rupture throws a fan of hot fragments
// and several smaller rolling flames along the local surface normal. Two
// batches irrespective of how many impacts are on screen.
export function createEruptions(parent, texture, capacity = 10) {
  const flame = new THREE.MeshBasicMaterial({ map: texture, transparent: true,
    depthWrite: false, toneMapped: false, fog: false });
  flame.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `
      vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
      mvPosition.xy += mat2(instanceMatrix) * position.xy;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  const clouds = new THREE.InstancedMesh(new THREE.PlaneGeometry(), flame, capacity*5);
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({
    toneMapped: false, fog: false
  }), capacity*10);
  clouds.name = "Surface fire";
  debris.name = "Ejected armor";
  for (const mesh of [clouds,debris]) {
    mesh.frustumCulled = mesh.visible = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(mesh);
  }
  const piece = new THREE.Object3D(), color = new THREE.Color();
  const slots = Array.from({length:capacity},()=>({
    position:new THREE.Vector3(), local:new THREE.Vector3(), axis:new THREE.Vector3(), radius:0, born:0, duration:0
  }));
  const source = new THREE.Vector3();
  let cursor = 0;
  function reset() {
    cursor = 0;
    for (const slot of slots) slot.duration = 0;
    clouds.visible = debris.visible = false;
  }
  function pop(position, axis, radius, now, sparks = false, anchor = null) {
    const slot = slots[cursor++ % capacity];
    slot.position.copy(position);
    slot.axis.copy(axis).normalize();
    slot.anchor = anchor;
    if (anchor) anchor.worldToLocal(slot.local.copy(position));
    slot.radius = radius;
    slot.born = now;
    slot.duration = sparks ? .41 : 1.18;
    slot.sparks = sparks;
  }
  function emit(mesh, r, g, b) {
    piece.updateMatrix();
    mesh.setMatrixAt(mesh.count,piece.matrix);
    mesh.setColorAt(mesh.count++,color.setRGB(r,g,b));
  }
  function draw(now) {
    clouds.count = debris.count = 0;
    for (const slot of slots) {
      const { position,axis,radius,born,duration,sparks,anchor } = slot;
      if (!duration || now < born || now >= born+duration) continue;
      const t = (now-born)/duration;
      // Flame roots follow the tumbling plate. Ejecta keep their launch point.
      if (anchor) anchor.localToWorld(source.copy(slot.local));
      else source.copy(position);
      for (let k=0;k<(sparks ? 1 : 5);k++) {
        const f = sparks ? t*3 : k ? (t-k*.05)*1.25 : t;
        if (f<0 || f>=1) continue;
        const a = k*2.4+born;
        const travel = radius*f*(k ? .65+.18*k : .09);
        piece.position.copy(source).addScaledVector(axis,travel+.06*radius);
        piece.position.x += Math.cos(a)*travel*.26;
        piece.position.z += Math.sin(a)*travel*.26;
        piece.position.y += travel*.27;
        const size = radius*(k ? .91-.095*k : 1.08)*(.42+Math.sin(f*Math.PI)*.83)*(1-f*f);
        piece.scale.set(size,size*(k ? 1.46 : 1.04),1);
        piece.rotation.set(0,0,a+f*(k%2 ? 1 : -1));
        const heat = Math.max(0,1-f*(k ? 1.55 : 1.09));
        emit(clouds,.043+heat*2.1,.045+heat*heat*1.85,.065+heat*heat*1.48);
      }
      for (let k=0;k<10;k++) {
        const a = k*2.4+born, spread = radius*t*(.6+(k%4)*.19);
        const dx = Math.cos(a)+axis.x, dy = Math.sin(a*2.2)+axis.y, dz = Math.sin(a)+axis.z;
        piece.position.copy(position);
        piece.position.x += dx*spread;
        piece.position.y += dy*spread-radius*t*t*.54;
        piece.position.z += dz*spread;
        const size = radius*(1-t)*(sparks ? .063 : .052);
        if (sparks) {
          piece.scale.set(size,size*4,size);
          piece.rotation.set(0,0,Math.atan2(-dx,dy));
        } else {
          piece.scale.set(size*2.7,size*.64,size*1.6);
          piece.rotation.set(a+t*6,a*.56-t*4,t*(k+1));
        }
        const heat = sparks ? 1 : Math.max(0,1-t*1.7);
        emit(debris,.064+heat,.075+heat*.63,.094+heat*.19);
      }
    }
    for (const mesh of [clouds,debris]) {
      mesh.visible = mesh.count>0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }
  return { pop, draw, reset };
}

export function createBlastPool(scene, texture) {
  const slots = Array.from({ length: 13 }, () => {
    const bloom = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: "#ffffff",
      depthWrite: false, transparent: true, toneMapped: false }));
    const core = bloom.clone();
    core.material = bloom.material.clone();
    core.material.blending = THREE.AdditiveBlending;
    core.material.color.set("#fff2c5");
    scene.add(bloom, core);
    bloom.visible = core.visible = false;
    return { bloom, core, born: -10, size: 0 };
  });
  let cursor = 0;
  return {
    reset() { cursor = 0; slots.forEach(({ bloom, core }) => { bloom.visible = core.visible = false; }); },
    pop(point, size, time) {
      const slot = slots[cursor++ % slots.length];
      slot.born = time;
      slot.size = size;
      slot.bloom.position.copy(point);
      slot.core.position.copy(point);
      slot.bloom.visible = slot.core.visible = true;
      slot.bloom.material.rotation = point.x * .12 + time;
      slot.bloom.material.color.setRGB(1, 1, 1);
      slot.bloom.material.opacity = slot.core.material.opacity = 1;
      slot.bloom.scale.setScalar(size * .32);
      slot.core.scale.setScalar(size * .28);
    },
    draw(time) {
      for (const slot of slots) {
        if (!slot.bloom.visible) continue;
        const t = (time - slot.born) / 1.45;
        if (t >= 1) { slot.bloom.visible = slot.core.visible = false; continue; }
        slot.bloom.scale.setScalar(slot.size * (.32 + t * 1.36));
        slot.bloom.material.opacity = 1 - t * t;
        slot.bloom.material.color.setRGB(1 - t * .8, 1 - t * .92, 1 - t * .97);
        slot.core.visible = t < .18;
        slot.core.scale.setScalar(slot.size * (.28 + t * .27));
        slot.core.material.opacity = Math.max(0, 1 - t * 5.7);
      }
    }
  };
}

// Cut the actual triangles along the same planes on every material. Sorting
// by centroid left large slivers of deck floating away from their walls.
export function splitArmor(armor, ring = false) {
  const sections = Array.from({length:5},()=>({group:new THREE.Group(),anchor:new THREE.Vector3()}));
  const planes = ring ? [[0,-21,1],[0,21,2],[2,24,4],[2,1,0]]
    : [[2,-27,0],[2,31,4],[0,-23,1],[0,23,2]];
  for (const source of armor.children) {
    const {position,normal,uv,color} = source.geometry.attributes;
    const data = sections.map(()=>({position:[],normal:[],uv:[],color:[]}));
    function vertex(i) {
      const v = [position.getX(i),position.getY(i),position.getZ(i),normal.getX(i),normal.getY(i),normal.getZ(i)];
      if (uv) v.push(uv.getX(i),uv.getY(i));
      if (color) v.push(color.getX(i),color.getY(i),color.getZ(i));
      return v;
    }
    function emit(poly,index) {
      const part = data[index];
      for(let i=2;i<poly.length;i++) {
        for (const v of [poly[0],poly[i-1],poly[i]]) {
          part.position.push(v[0],v[1],v[2]);
          part.normal.push(v[3],v[4],v[5]);
          if (uv) part.uv.push(v[6],v[7]);
          if (color) part.color.push(v[v.length-3],v[v.length-2],v[v.length-1]);
        }
      }
    }
    for(let i=0;i<position.count;i+=3) {
      let poly = [vertex(i),vertex(i+1),vertex(i+2)];
      for (const [axis,value,index] of planes) {
        const sign = index===0 || index===1 ? -1 : 1;
        const distance = v => (v[axis]-value)*sign;
        if (poly.every(v=>distance(v)<=0)) continue;
        if (poly.every(v=>distance(v)>=0)) { emit(poly,index); poly=[]; break; }
        const outside=[], inside=[];
        let a=poly[poly.length-1];
        for (const b of poly) {
          const da=distance(a), db=distance(b);
          if (da*db<0) {
            const seam=a.map((n,j)=>n+(b[j]-n)*da/(da-db));
            outside.push(seam); inside.push(seam);
          }
          if (db>=0) outside.push(b);
          if (db<=0) inside.push(b);
          a=b;
        }
        emit(outside,index);
        poly=inside;
      }
      emit(poly,3);
    }
    data.forEach((part,i)=>{
      if (!part.position.length) return;
      const geo = new THREE.BufferGeometry();
      for (const [key,values] of Object.entries(part)) {
        if (values.length) geo.setAttribute(key,new THREE.Float32BufferAttribute(values,key==="uv"?2:3));
      }
      sections[i].group.add(new THREE.Mesh(geo,source.material));
    });
  }
  for (const {group,anchor} of sections) {
    new THREE.Box3().setFromObject(group).getCenter(anchor);
    for (const mesh of group.children) mesh.position.copy(anchor).negate();
    group.position.copy(anchor);
    group.visible=false;
  }
  return sections;
}


export function createFlyaway(ship, camera) {
  const destination = new THREE.Vector3();
  const starting = new THREE.Vector3();
  const point = new THREE.Vector3();
  const fromCamera = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const side = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const shot = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const nose = new THREE.Vector3(0, 0, -1);
  const startingAim = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const fromRotation = new THREE.Quaternion();
  let duration, age, surfaceRun;
  function start(subject, seconds, trench) {
    point.copy(subject);
    surfaceRun = trench;
    age = 0; duration = seconds;
    starting.copy(ship.position);
    fromCamera.copy(camera.position);
    startingAim.set(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(80).add(fromCamera);
    fromRotation.copy(ship.quaternion);
    forward.subVectors(subject, starting);
    forward.y = 0;
    if (forward.lengthSq() < 1) forward.set(0, 0, -1);
    forward.normalize();
    side.crossVectors(forward, up).normalize();
    destination.copy(starting).addScaledVector(forward, trench ? 330 : 125).addScaledVector(side, trench ? 139 : 178);
    destination.y += trench ? 112 : 67;
  }
  function update(dt) {
    age = Math.min(duration, age + dt);
    const t = age / duration;
    const bank = Math.min(1, t * 3.2);
    ship.position.copy(starting).lerp(destination, t * .77 + t * t * .23);
    ship.position.addScaledVector(side, -16 * Math.sin(t * Math.PI));
    tangent.subVectors(destination, starting).addScaledVector(side, -50 * Math.cos(t * Math.PI)).normalize();
    ship.quaternion.copy(fromRotation).slerp(turn.setFromUnitVectors(nose, tangent), bank);
    ship.quaternion.multiply(turn.setFromAxisAngle(nose, -.34 * Math.sin(bank * Math.PI * .8)));
    const blend = THREE.MathUtils.smoothstep(age, 0, 1.05);
    if (surfaceRun && age >= 4.35) {
      // Reverse to the escape angle at the orbital cut; keep the fighter in the wide shot.
      shot.copy(ship.position).addScaledVector(tangent, -64).addScaledVector(side, -28);
      shot.y += 14;
      mid.copy(ship.position).addScaledVector(tangent, 84).addScaledVector(side, 31);
    } else if (surfaceRun) {
      shot.copy(ship.position).addScaledVector(side, -45 - t * 30).addScaledVector(forward, -86 - t * 25);
      shot.y = Math.max(27, shot.y + 35 + t * 18);
      mid.copy(point).lerp(ship.position, .60);
    } else {
      // Track the fighter in the foreground, with the burning capital ship behind its breakaway.
      shot.copy(ship.position).addScaledVector(forward, -112 - t * 37).addScaledVector(side, -72 - t * 31);
      shot.y += 25 + t * 41;
      mid.copy(point).sub(shot).normalize();
      focus.copy(ship.position).sub(shot).normalize();
      mid.lerp(focus, .51).normalize().multiplyScalar(160).add(shot);
    }
    camera.position.copy(fromCamera).lerp(shot, blend);
    camera.up.copy(up);
    camera.lookAt(focus.copy(startingAim).lerp(mid, blend));
    camera.fov = THREE.MathUtils.lerp(61, 72, blend);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return t;
  }
  return { start, update, get age() { return age; } };
}
