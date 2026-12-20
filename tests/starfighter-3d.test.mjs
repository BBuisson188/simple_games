import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createRun, createStageScore, saveRunScore, scoreSnapshot } from "../games/starfighter-3d-scores.js";
import { createFlightAudio } from "../games/starfighter-3d-audio.js";

const three = new URL("../games/starfighter-3d/vendor/three.module.js", import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === "three" ? three : specifier, context);
  }
});
const { Object3D, PerspectiveCamera, Quaternion, Vector3 } = await import(three);
const { createPatrol, getDifficulty, JUMP_AFTERGLOW, JUMP_SECONDS, TRENCH_FIGHTER_POOL } = await import("../games/starfighter-3d/patrol.js");
const { createFighterJumps } = await import("../games/starfighter-3d/jump-view.js");
const { createTrench, EXHAUST_Z, TRENCH_START_Z } = await import("../games/starfighter-3d/trench.js");
const { FLIGHT_PROFILES, MISSIONS, createFlightFeedback } = await import("../games/starfighter-3d/flight.js");
const { createEruptions } = await import("../games/starfighter-3d/aftermath.js");
const { createManeuver, levelAttitude } = await import("../games/starfighter-3d/maneuvers.js");
const { createHoth, hothSnow } = await import("../games/starfighter-3d/hoth.js");
const { Ray, Scene, Matrix4, Box3 } = await import(three);
const { createFalconDrive } = await import("../games/starfighter-3d/falcon-view.js");
const { createFleetBattle, createHyperspace, createShipBreakup, createVerdantPlanet, HYPER_EXIT, WINGMEN } = await import("../games/starfighter-3d/level-view.js");
const { createCarrierView } = await import("../games/starfighter-3d/carrier-view.js");
const { createCarrier } = await import("../games/starfighter-3d/carrier.js");
const { createCombatView, fireTexture } = await import("../games/starfighter-3d/combat-view.js");
const { createRebelFighter } = await import("../games/starfighter-3d/rebel-view.js");
const { loadPlayerFighter, disposeFlightMaterials, createRocks } = await import("../games/starfighter-3d/scene.js");
const { createFighterFleet } = await import("../games/starfighter-3d/fighter-view.js");

test("hangar briefings match the player models, special moves and campaign order", () => {
  assert.deepEqual(MISSIONS.map(m => m.id), ["ironwake", "longbow", "hoth", "trench"]);
  for (const [id, profile] of Object.entries(FLIGHT_PROFILES)) {
    const model = loadPlayerFighter(id);
    assert.equal(model.name, profile.name);
    assert.equal(createManeuver(id).name, profile.move);
    disposeFlightMaterials(model);
  }
});

test("campaign recap keeps only the accepted attempt at each stage", () => {
  const run = createRun("standard", true);
  const first = createStageScore(run, 1, 8);
  first.tick(53);
  first.kill("fighter");
  const kept = first.finish(true);
  const second = createStageScore(run, 2, 15);
  second.tick(27);
  second.hit();
  second.finish(false);
  assert.equal(second.restart(), true);
  assert.deepEqual(run.results, [kept]);
  second.tick(44);
  const retry = second.finish(true);
  assert.deepEqual(run.results, [kept, retry]);
  assert.equal(retry.hits, 0);
  assert.equal(run.results.reduce((time, result) => time + result.elapsed, 0), 97);
});

test("practice stays unranked even from stage one and supports standalone trench results", () => {
  for (const level of [1, 4]) {
    const run = createRun("rookie", false);
    const attempt = createStageScore(run, level, 8);
    attempt.tick(37);
    attempt.finish(true);
    assert.equal(run.results.reduce((time, result) => time + result.elapsed, 0), 37);
    assert.equal(saveRunScore(run, "Pilot"), null);
  }
});

test("enemy variants share painted meshes and keep the mobile rendering budget", () => {
  for (const variant of [0, 1]) {
    const scene = new Scene();
    const fleet = createFighterFleet(scene, fireTexture(), 10, variant);
    const meshes = fleet[0].userData.fighter.children;
    assert.equal(meshes.length, 3);
    let triangles = 0;
    for (const [i, { material, geometry }] of meshes.entries()) {
      const { position, color, uv } = geometry.attributes;
      triangles += position.count / 3;
      assert.ok(position.array.every(Number.isFinite));
      if (material.map) {
        assert.equal(position.count, color.count);
        assert.equal(position.count, uv.count);
        assert.ok(uv.array.every(Number.isFinite));
      }
      for (const model of fleet) {
        const part = model.userData.fighter.children[i];
        assert.equal(part.geometry, geometry);
        assert.equal(part.material, material);
      }
    }
    assert.ok(triangles <= (variant ? 1100 : 900));
    disposeFlightMaterials(scene);
  }
});

test("all 124 asteroid colliders share a mipmapped surface and stay within the belt", () => {
  const scene = new Scene(), belt = createRocks(scene);
  assert.equal(belt.rocks.length, 124);
  const camera = new PerspectiveCamera(61, 1, .2, 3600);
  const first = belt.rocks[0], start = first.position.clone();
  const map = scene.children[0].material.map;
  assert.ok(map.generateMipmaps && map.image.width <= 256);
  assert.ok(scene.children.every(batch => batch.material.map === map));
  for (const distance of [100, 2000, 100]) {
    camera.position.copy(start);
    camera.position.z += distance;
    camera.updateMatrixWorld();
    belt.draw(1, camera);
    assert.equal(first.distant, distance === 2000);
    assert.ok(first.position.equals(start));
    assert.equal(first.radius, 37);
  }
  const [a,b] = belt.rocks.slice(108);
  const separation = t => {
    belt.move(t);
    return a.position.distanceTo(b.position) - a.radius - b.radius;
  };
  const meet = 1/.19;
  assert.ok(separation(meet-1)>0);
  assert.ok(Math.abs(separation(meet))<1e-6);
  assert.ok(separation(meet+1)>0);
  assert.ok(!first.position.equals(start));
  for (let t=0;t<600;t+=3) {
    belt.move(t);
    for (const rock of belt.rocks) assert.ok(rock.position.distanceTo(rock.home)<48);
  }
  belt.move(0);
  assert.ok(first.position.equals(start));
  let disposed = 0;
  map.addEventListener("dispose", () => disposed++);
  disposeFlightMaterials(scene);
  assert.equal(disposed, 1);
});

test("Jedi trades a little turn and fire rate for speed and aim assistance", () => {
  const { jedi, rebel } = FLIGHT_PROFILES;
  for (const ratio of [jedi.cruise/rebel.cruise, jedi.boost/rebel.boost, jedi.assist/rebel.assist,
    rebel.turn/jedi.turn, jedi.interval/rebel.interval]) {
    assert.ok(ratio>1 && ratio<1.15);
  }
});

test("Jedi Fighter stays within the mobile budget and keeps the original weapon and boost positions", async () => {
  const ship = await loadPlayerFighter("jedi");
  assert.equal(ship.name, "Jedi Fighter");
  const meshes = ship.children.filter(child => child.isMesh);
  let triangles = 0;
  const textures = new Set();
  for (const { geometry, material } of meshes) {
    const { position, uv } = geometry.attributes;
    triangles += (geometry.index ?? position).count / 3;
    assert.ok(position.array.every(Number.isFinite));
    if (!material.map) continue;
    assert.equal(uv.count, position.count);
    assert.ok(uv.array.every(Number.isFinite));
    textures.add(material.map);
  }
  assert.ok(meshes.length <= 10 && triangles > 0 && triangles <= 3000);
  assert.equal(textures.size, 2);
  for (const [suffix, side] of [["L", -1], ["R", 1]]) {
    assert.deepEqual(ship.getObjectByName("Pulse_" + suffix).position.toArray(), [side * .48, .18, -4.23]);
    assert.deepEqual(ship.getObjectByName("Thruster_" + suffix).position.toArray(), [side * 1.65, .065, 2.72]);
  }
  let disposals = 0;
  for (const texture of textures) texture.addEventListener("dispose", () => disposals++);
  disposeFlightMaterials(ship);
  assert.equal(disposals, textures.size);
});

test("Rebel paint and engines fit the v99 mesh budget and preserve flight sockets", () => {
  const ship = createRebelFighter();
  const meshes = ship.children.filter(child => child.isMesh);
  const maps = new Set();
  let triangles = 0;
  for (const { geometry, material } of meshes) {
    const { position, uv } = geometry.attributes;
    triangles += (geometry.index ?? position).count / 3;
    if (!material.map) continue;
    maps.add(material.map);
    assert.equal(uv.count, position.count);
    assert.ok(uv.array.every(Number.isFinite));
  }
  assert.ok(meshes.length <= 8 && triangles <= 2588);
  assert.equal(maps.size, 2);
  assert.ok([...maps].every(map => map.generateMipmaps && map.image.width <= 256));
  for (const side of [-1, 1]) {
    const suffix = side < 0 ? "L" : "R";
    for (const [name, x, y, z] of [
      ["Pulse", 5.25 * Math.cos(.255), .15 + 5.25 * Math.sin(.255), -2.74],
      ["Thruster", 1.49, -.11, 4.13],
      ["Thruster_Trim", 1.51, -1.03, 4.26]
    ]) {
      const socket = ship.getObjectByName(name + "_" + suffix);
      assert.ok(socket.position.distanceTo(new Vector3(x * side, y, z)) < 1e-6);
    }
  }
});

test("The Falcon has a 1.5x span, paired center cannons, double boost and a batched drive", async () => {
  const ship=await loadPlayerFighter("falcon"), rebel=createRebelFighter();
  assert.equal(ship.name,"The Falcon");
  const span=model=>new Box3().setFromObject(model,true).getSize(new Vector3()).x;
  assert.ok(Math.abs(span(ship)/span(rebel)-1.5)<.0001);
  assert.equal(FLIGHT_PROFILES.falcon.boost,2*FLIGHT_PROFILES.rebel.boost);
  assert.ok(FLIGHT_PROFILES.falcon.cruise<FLIGHT_PROFILES.rebel.cruise);
  const top=ship.getObjectByName("Pulse_Top").position;
  const bottom=ship.getObjectByName("Pulse_Bottom").position;
  assert.ok(top.x===0 && bottom.x===0 && top.y>2 && top.y===-bottom.y && top.z===bottom.z && top.z<0);
  const drive=createFalconDrive(ship);
  const meshes=ship.children.filter(child=>child.isMesh);
  let triangles=0;
  for (const {geometry} of meshes) {
    assert.ok(geometry.attributes.position.array.every(Number.isFinite));
    triangles+=(geometry.index??geometry.attributes.position).count/3;
  }
  assert.ok(meshes.length<=6 && triangles<4100);
  const streaks=ship.getObjectByName("Boost streaks"), field=ship.getObjectByName("Ion field");
  drive(1,true);
  assert.ok(streaks.visible && field.material.uniforms.boost.value===1);
  drive(1.5,.5,.32);
  assert.equal(field.material.uniforms.boost.value,.16);
  assert.equal(field.material.uniforms.power.value,.32);
  drive(2,false);
  assert.equal(field.material.uniforms.power.value,1);
  assert.ok(!streaks.visible && field.material.uniforms.boost.value===0);
  disposeFlightMaterials(ship);
  disposeFlightMaterials(rebel);
});

test("boost ramps in and out; camera feedback settles and respects reduced motion", () => {
  for (const hz of [20, 30, 60, 120]) {
    const fx = createFlightFeedback();
    fx.step(1/hz, .1, true, .2, false);
    assert(fx.drive > 0 && fx.drive < 1 && fx.wake > 0);
    assert(fx.fov > 61 && fx.fov < 69);
    for (let i=1; i<2*hz; i++) fx.step(1/hz, i/hz, true, 1, false);
    assert(Math.abs(fx.fov - 69) < .01 && fx.drive > .99);
    assert.equal(Math.abs(fx.pitch) + Math.abs(fx.roll), 0);
    fx.step(1/hz, 2, false, 1, false);
    assert(fx.drive > 0 && fx.drive < 1 && fx.wake > 0);
    for (let i=1; i<2*hz; i++) fx.step(1/hz, 2+i/hz, false, 0, false);
    assert(Math.abs(fx.fov - 61) < .01 && !fx.drive && !fx.wake);
  }
  const reduced = createFlightFeedback(true);
  reduced.impact(1);
  reduced.pass(9, 1);
  reduced.step(.04, 1, true, .5, false);
  assert(!reduced.roll && !reduced.pitch && !reduced.wake && reduced.drive > 0);
});

test("close passes are directional, damped during lock and cannot stack; kills take priority", () => {
  function pass(side, aiming, distance = 12) {
    const fx = createFlightFeedback();
    fx.pass(distance, side);
    fx.step(.1, .1, false, 0, aiming);
    fx.pass(distance, -side);
    fx.step(.1, .2, false, 0, aiming);
    return fx;
  }
  const fx = pass(1, false);
  assert(fx.roll > 0 && fx.roll < .04);
  assert.equal(pass(-1, false).roll, -fx.roll);
  assert.equal(pass(1, true).roll, fx.roll / 4);
  assert.equal(pass(1, false, 48).roll, 0);
  fx.hit(false);
  assert.equal(fx.confirm, "hit");
  fx.hit(true);
  fx.hit(false);
  assert.equal(fx.confirm, "kill");
  fx.step(.3, .5, false, 0, false);
  assert(!fx.confirm && !fx.roll);
  fx.impact(5);
  fx.step(.02, .52, false, 0, false);
  assert(Math.abs(fx.pitch) > 0 && Math.abs(fx.pitch) < .01);
  fx.reset();
  assert(!fx.pitch && !fx.roll && fx.fov === 61);
});

test("full volleys share one batch and shield and fire effects clear on reset", () => {
  const scene = new Scene(), ship = new Object3D(), fire = fireTexture();
  scene.add(ship);
  const draw = createCombatView(scene, ship, fire);
  const bolt = { position: new Vector3(), orientation: new Quaternion() };
  const burst = { age: .1, origin: bolt.position, power: 46 };
  draw(1, Array(34).fill(bolt), Array(12).fill(bolt), bolt, [burst], 1.15, false);
  const pool = scene.getObjectByName("Energy bolts"), ripple = ship.getObjectByName("Shield ripple");
  assert.equal(pool.count, 47);
  assert.ok(pool.visible && ripple.visible);
  assert.equal(ripple.material.uniforms.broken.value, 0);
  const clouds = scene.children.filter(child => child.isSprite);
  assert.equal(clouds.filter(child => child.visible).length, 1);
  assert.ok(clouds.every(child => child.material.map === fire));
  const camera = new PerspectiveCamera(61, 4/3);
  draw(1.1, Array(34).fill(bolt), Array(12).fill(bolt), bolt, [], .91, true, camera, 1);
  assert.equal(pool.count, 47 + 16 + 5);
  assert.equal(scene.getObjectsByProperty("name","Energy bolts").length, 1);
  assert(pool.instanceMatrix.array.every(Number.isFinite));
  draw(1.2, [], [], null, [], .47, true, camera, 0);
  assert.equal(pool.count, 5);
  draw(2, [], [], null, [], 1, true);
  assert.equal(ripple.material.uniforms.broken.value, 1);
  draw(3, [], [], null, [], 0, false);
  assert.ok(!pool.visible && !ripple.visible && clouds.every(child => !child.visible));
  disposeFlightMaterials(scene);
});

test("planet grows on approach, stays out of reach and retains a colored fallback", () => {
  const scene = new Scene(), camera = new PerspectiveCamera();
  let attempts = 0;
  const orbit = createVerdantPlanet(scene, {
    getRenderTarget() {}, setRenderTarget() {}, render() {}, resetState() {},
    readRenderTargetPixels(target,x,y,w,h,pixels) { attempts++; pixels.fill(255); }
  });
  assert.equal(attempts, 2);
  const [planet, halo] = scene.children;
  const map = planet.material.uniforms.atlas.value;
  assert.equal(map.image.width, 512);
  assert.ok(map.image.data.some(byte => byte < 255));
  camera.position.set(0, 33, 168);
  orbit.draw(0,camera);
  const distance = planet.position.distanceTo(camera.position);
  camera.position.z = -860;
  orbit.draw(2,camera);
  assert.ok(planet.position.distanceTo(camera.position) < distance - 150);
  for (const v of [[0,0,0],[-675,-1370,-2160],[1200,900,240]]) {
    camera.position.set(...v);
    orbit.draw(3,camera);
    assert.ok(planet.position.distanceTo(camera.position) > planet.geometry.parameters.radius);
    assert.ok(halo.position.equals(planet.position) && Number.isFinite(halo.scale.x));
  }
  orbit.dispose();
  disposeFlightMaterials(scene);
});

test("Control Ship avoids blocked arrival lanes without moving rocks or changing clear approaches", () => {
  const scene = new Scene(), ship = new Object3D(), center = new Vector3(0,0,-145);
  const rocks = [];
  const carrier = createCarrier(createCarrierView(scene,fireTexture()),getDifficulty("standard"),center,rocks);
  ship.position.set(0,-170,168);
  carrier.start(ship.position,ship.quaternion);
  assert.deepEqual(carrier.subject.toArray(), [0,63,-287]);
  const position = ship.position.clone().lerp(carrier.subject,.45);
  rocks.push({ position: position.clone(), radius: 36 });
  carrier.start(ship.position,ship.quaternion);
  const sightline = new Ray(ship.position,carrier.subject.clone().sub(ship.position).normalize());
  assert.ok(sightline.distanceToPoint(position) > 36);
  assert.ok(rocks[0].position.equals(position));
  assert.ok(carrier.subject.distanceTo(center) <= 915);
  disposeFlightMaterials(scene);
});

test("Control Ship arrival, charge, volley, gun damage, breakup and reset stay synchronized", () => {
  const scene = new Scene(), ship = new Object3D(), zero = new Vector3();
  const view = createCarrierView(scene,fireTexture());
  view.breakup = createShipBreakup(view,fireTexture(),3,5.2);
  const carrier = createCarrier(view,getDifficulty("standard"),zero);
  const sounds = [], shots = [];
  const tick = dt => carrier.update(dt,ship,zero,(...args) => shots.push(args),()=>{},cue=>sounds.push(cue));
  ship.position.set(0,63,168);
  carrier.start(ship.position,ship.quaternion);
  tick(.75);
  assert.ok(view.warp.visible && !view.hull.visible);
  tick(.33);
  assert.ok(view.warp.visible && view.hull.visible);
  tick(.30);
  assert.equal(carrier.phase,"active");
  assert.deepEqual(sounds,["bossWarp"]);
  assert.ok(!view.warp.visible);
  assert.equal(carrier.guns.length,2);
  ship.position.z -= 205;
  tick(1.76);
  const [first, second] = carrier.guns;
  assert.ok(first.warning.visible && !second.warning.visible);
  const initial = first.warning.scale.x;
  tick(.8);
  assert.ok(first.warning.scale.x < initial);
  assert.equal(shots.length,0);
  tick(.15);
  assert.equal(shots.length,1);
  assert.equal(shots[0][3],200);
  assert.ok(!first.warning.visible && first.muzzle.visible);
  const aim = new Ray(ship.position,carrier.port.position.clone().sub(ship.position).normalize());
  assert.ok(carrier.frontFacing(ship.position));
  assert.ok(carrier.distanceToHull(aim) > ship.position.distanceTo(carrier.port.position)-carrier.port.radius);
  for(let i=0;i<first.armor;i++) carrier.hitGun(first);
  assert.ok(first.damage.visible && !first.body.visible);
  carrier.defeat();
  tick(2.1);
  assert.ok(!view.fittings.visible);
  let fragments = 0;
  view.hull.traverseVisible(part => {
    if (!part.material?.vertexColors) return;
    const {color,position,uv} = part.geometry.attributes;
    assert.equal(color.count,position.count);
    assert.equal(uv.count,position.count);
    fragments++;
  });
  assert.ok(fragments > 1);
  carrier.reset();
  assert.ok(!first.damage.visible && first.body.visible && !first.muzzle.visible && !first.warning.visible);
  assert.ok(view.portLight.visible && view.fittings.visible);
  disposeFlightMaterials(scene);
});

test("Destroyer guns align with targets, disappear with the hull and return on retry", () => {
  const scene = new Scene(), fire = fireTexture(), ship = new Object3D();
  const view = createCarrierView(scene, fire, "longbow");
  const wreck = createCarrierView(scene, fire, "longbow", true);
  assert.equal(wreck.guns.length, 0);
  assert.ok(!wreck.fittings && !wreck.warp);
  view.breakup = createShipBreakup(view, fire, 2, 5.2);
  const carrier = createCarrier(view, getDifficulty("standard"), new Vector3());
  const advance = dt => carrier.update(dt, ship, new Vector3(), () => {}, () => {});
  carrier.start(ship.position, ship.quaternion);
  advance(1.5);
  assert.equal(carrier.guns.length, 4);
  for (const gun of carrier.guns) {
    assert.ok(gun.body.getWorldPosition(new Vector3()).distanceTo(gun.position) < 1e-5);
  }
  carrier.defeat();
  advance(2);
  assert.ok(!view.fittings.visible && !view.armorShell.visible);
  let plates = 0;
  view.hull.traverseVisible(part => {
    if (!part.isMesh || !part.material.map) return;
    const { position, uv } = part.geometry.attributes;
    assert.equal(position.count, uv.count);
    assert.ok(uv.array.every(Number.isFinite));
    plates++;
  });
  assert.ok(plates > 0);
  advance(3.3);
  assert.equal(carrier.phase, "defeated");
  carrier.reset();
  assert.ok(view.fittings.visible && view.armorShell.visible && view.portLight.visible);
  disposeFlightMaterials(scene);
});

test("wingman detail changes do not count as kills or duplicate ships", () => {
  const scene = new Scene(), camera = new PerspectiveCamera();
  const fleet = createFleetBattle(scene, null, createRebelFighter());
  fleet.reset();
  const batches = scene.children.filter(child => child.name === "Distant wingmen");
  assert.ok(batches.length > 0);
  const check = () => {
    fleet.drawWingmen(camera);
    let nearby = 0;
    scene.traverseVisible(child => { if (child.name === "Rebel Fighter") nearby++; });
    assert.equal(fleet.allies, WINGMEN);
    for (const batch of batches) assert.equal(batch.count + nearby, WINGMEN);
    return nearby;
  };
  camera.position.set(0, 33, 168);
  assert.equal(check(), 0);
  camera.position.set(22, 9, -101);
  assert.ok(check() > 0);
  camera.position.z = 500;
  assert.equal(check(), 0);
});

test("only the player flies The Falcon; both escort types persist across distance changes and restarts", async () => {
  const scene=new Scene(), camera=new PerspectiveCamera();
  const player=await loadPlayerFighter("falcon");
  scene.add(player);
  const fleet=createFleetBattle(scene,null,player);
  const escorts=scene.getObjectsByProperty("name","Distant wingmen");
  const composition=[["Rebel Fighter",4],["Jedi Fighter",3]];
  const plates=player.getObjectByName("Falcon armor").material.map;
  assert.equal(scene.getObjectsByProperty("name","The Falcon").length,1);
  for (const [name,expected] of composition) {
    const models=scene.getObjectsByProperty("name",name);
    const batches=escorts.filter(mesh=>mesh.userData.fighterName===name);
    assert.equal(models.length,expected);
    assert.ok(batches.length>0);
    assert.ok(models.every(model=>model.children.some(mesh=>mesh.material?.map===plates)));
    fleet.reset();
    for (const z of [900,-230,900]) {
      camera.position.set(0,37,z);
      fleet.drawWingmen(camera);
      const nearby=models.filter(model=>model.visible).length;
      if (z<0) assert.ok(nearby>0);
      else assert.equal(nearby,0);
      for (const mesh of batches) assert.equal(mesh.count+nearby,expected);
      assert.equal(fleet.allies,7);
    }
  }
  disposeFlightMaterials(scene);
});

test("instanced walker legs match their animated joints through a fall and restart", () => {
  const hoth = createHoth(new Scene());
  const walker = hoth.walkers[0];
  const check = () => {
    for (const [i, leg] of walker.legs.entries()) {
      for (const [j, node] of [leg.hip, leg.knee, leg.ankle].entries()) {
        for (const mesh of walker.legMeshes[j]) {
          const instance = new Matrix4();
          mesh.getMatrixAt(i, instance);
          instance.premultiply(mesh.matrixWorld);
          assert.ok(instance.elements.every((v, k) => Math.abs(v - node.matrixWorld.elements[k]) < .0001));
        }
      }
    }
  };
  const tick = () => hoth.update(.45, new Object3D(), new Vector3(), () => {}, () => {});
  tick();
  check();
  hoth.hitPort(walker.port, () => {});
  tick();
  check();
  hoth.reset();
  check();
});

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value)
};

test("score breakdown includes time, personal kills, turrets, damage and volleys", () => {
  const run = createRun("rookie", true);
  const stage = createStageScore(run, 1, 8);
  stage.tick(78);
  for (let i = 0; i < 5; i++) stage.kill("fighter");
  stage.kill("gun");
  stage.hit();
  stage.hit();
  for (let i = 0; i < 62; i++) stage.fire();
  const result = stage.finish(true);
  assert.equal(result.subtotal, 2523);
  assert.equal(run.score, 2523);
  assert.equal(run.finished, false);
  stage.tick(5);
  assert.equal(stage.finish(true), result);
  assert.equal(result.elapsed, 78);
});

test("retry discards the unsaved attempt, preserves the stage-entry score and stays ranked", () => {
  storage.clear();
  const run = createRun("ace", true);
  createStageScore(run, 1, 8).finish(true);
  const entering = run.score;
  const stage = createStageScore(run, 2, 15);
  stage.kill("fighter");
  stage.hit();
  assert.equal(stage.finish(false).subtotal, 0);
  assert.equal(run.score, entering);
  assert.equal(run.hasResult, true);
  stage.restart();
  assert.deepEqual(run.stages, [entering]);
  assert.equal(run.score, entering);
  assert.equal(run.ranked, true);
  assert.equal(saveRunScore(run, "Pilot"), null);
  assert.equal(scoreSnapshot("ace").pending.length, 0);
  stage.kill("fighter");
  assert.equal(stage.finish(false).subtotal, 100);
  assert.equal(saveRunScore(run, "Pilot").score, entering + 100);
  assert.equal(stage.restart(), false);
  assert.equal(saveRunScore(run, "Pilot"), null);
  assert.equal(scoreSnapshot("ace").pending.length, 1);
});

test("clears can be saved before the final stage, but continuing clears the old save option", () => {
  storage.clear();
  const run = createRun("standard", true);
  createStageScore(run, 1, 8).finish(true);
  const next = createStageScore(run, 2, 15);
  assert.equal(saveRunScore(run, "Pilot"), null);
  next.finish(true);
  assert.equal(saveRunScore(run, "Pilot").score, 5400);
});

test("direct starts remain practice after a retry, and zero-point ranked results save locally only", () => {
  storage.clear();
  const practice = createRun("rookie", false);
  const practiceStage = createStageScore(practice, 2, 15);
  practiceStage.restart();
  practiceStage.finish(true);
  assert.equal(saveRunScore(practice, "Practice"), null);
  const run = createRun("rookie", true);
  createStageScore(run, 1, 8).finish(false);
  assert.equal(saveRunScore(run, "Pilot").score, 0);
  assert.equal(scoreSnapshot("rookie").pending.length, 0);
});

test("final score saves once; campaign uses an eight-kill and 100-volley cap in the trench", () => {
  storage.clear();
  const run = createRun("standard", true);
  createStageScore(run, 1, 8).finish(true);
  createStageScore(run, 2, 15).finish(true);
  const hoth = createStageScore(run, 3, 0);
  for (let i = 0; i < 4; i++) hoth.kill("walker");
  assert.equal(hoth.finish(true).objectivePoints, 1000);
  assert.equal(run.finished, false);
  const trench = createStageScore(run, 4, 8);
  for (let i = 0; i < 10; i++) trench.kill("fighter");
  for (let i = 0; i < 150; i++) trench.fire();
  trench.tick(245);
  const result = trench.finish(true);
  assert.equal(result.fighterPoints, 800);
  assert.equal(result.volleyPenalty, 100);
  assert.equal(result.speedPoints, 0);
  assert.equal(run.finished, true);
  assert.equal(saveRunScore(run, "Pilot").score, run.score);
  assert.equal(saveRunScore(run, "Pilot"), null);
  assert.equal(scoreSnapshot("standard").pending.length, 1);
  assert.equal(scoreSnapshot("rookie").pending.length, 0);
});

test("Hoth has four different clear torpedo approaches, eight independent guns, and a final-only clear", () => {
  const battlefield = createHoth(new Scene());
  assert.equal(battlefield.guns.length, 8);
  assert.equal(new Set(battlefield.walkers.map(({ port }) => port.name)).size, 4);
  for (const [index, walker] of battlefield.walkers.entries()) {
    const { port } = walker;
    const origin = port.position.clone().addScaledVector(port.normal, 150);
    const wrongSide = port.position.clone().addScaledVector(port.normal, -100);
    const aim = port.position.clone().sub(origin).normalize();
    assert.equal(battlefield.choosePort(origin, aim), port);
    assert(battlefield.canApproach(origin, port));
    assert(!battlefield.canApproach(wrongSide, port));
    assert(battlefield.distanceToHull(new Ray(origin, aim), 150) > 150 - port.radius);
    const [left, right] = walker.guns;
    assert.equal(battlefield.hitGun(left), false);
    assert.equal(battlefield.hitGun(left), true);
    assert.equal(right.model.visible, true);
    assert.equal(battlefield.hitPort(port, () => {}), index === 3);
    assert.equal(right.model.visible, false);
    assert.equal(battlefield.remaining, 3 - index);
  }
  battlefield.update(5, new Vector3(), new Vector3(), () => {}, () => {});
  assert.equal(battlefield.phase, "defeated");
  battlefield.reset();
  assert(battlefield.guns.every((gun) => gun.model.visible));
  assert.equal(battlefield.remaining, 4);
  const belowGround = new Vector3(5, -100, 0);
  assert(battlefield.separateShip(belowGround));
  assert(belowGround.y > hothSnow(5, 0));
});

test("Hoth squads follow each walker, take swept laser hits and return on restart", () => {
  const scene=new Scene(), hoth=createHoth(scene), ship=new Object3D();
  const {troops,walkers}=hoth, velocity=new Vector3();
  assert.equal(troops.length,24);
  for (const walker of walkers) {
    assert.equal(troops.filter(t=>t.walker===walker).length,6);
  }
  const first=troops[0], start=first.position.clone();
  ship.position.set(0,90,168);
  hoth.update(.25,ship,velocity,assert.fail,assert.fail);
  assert.ok(!start.equals(first.position));
  const ray=new Ray(first.position.clone().add(new Vector3(0,12,0)),new Vector3(0,-1,0));
  assert.equal(hoth.hitTrooper(ray,7),null);
  assert.ok(first.alive);
  assert.equal(hoth.hitTrooper(ray,17),first.position);
  assert.equal(hoth.hitTrooper(ray,17),null);
  assert.ok(!first.alive);
  assert.equal(hoth.remaining,4);
  assert.ok(hoth.guns.every(g=>g.hits===0 && g.model.visible));
  hoth.reset();
  assert.ok(troops.every(t=>t.alive));
  assert.ok(start.equals(first.position));
  disposeFlightMaterials(scene);
});

test("Hoth infantry fire is cosmetic and base artillery can take out a trooper", () => {
  const scene=new Scene(), hoth=createHoth(scene), ship=new Object3D(), speed=new Vector3();
  ship.position.set(0,64,-518);
  const outpost=scene.getObjectByName("Hoth outpost");
  assert.equal(outpost.children.length,2);
  for (const mesh of outpost.children) assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  for (const gun of hoth.guns) {
    hoth.hitGun(gun);
    hoth.hitGun(gun);
  }
  for (let i=0;i<12;i++) hoth.update(.05,ship,speed,assert.fail,assert.fail);
  const bolts=scene.getObjectByName("Energy bolts");
  assert.ok(bolts.count>=2);
  assert.ok(hoth.troops.every(unit=>unit.alive));
  for (let i=0;i<58;i++) hoth.update(.05,ship,speed,assert.fail,assert.fail);
  assert.equal(hoth.troops.filter(t=>!t.alive).length,1);
  assert.equal(hoth.remaining,4);
  assert.ok(hoth.batteries.every(b=>b.hits===0));
  hoth.reset();
  assert.equal(bolts.count,0);
  assert.ok(hoth.troops.every(unit=>unit.alive));
  disposeFlightMaterials(scene);
});

test("Hoth batteries only take return fire outside player range; attrition never kills a walker", () => {
  const scene = new Scene(), hoth = createHoth(scene), ship = new Object3D(), speed = new Vector3();
  let shots = 0;
  const tick = seconds => {
    for (let i=0;i<seconds*20;i++) hoth.update(.05, ship, speed, () => shots++, assert.fail);
  };
  assert.equal(hoth.batteries.length,6);
  ship.position.set(0,64,-518);
  tick(12);
  assert.ok(shots>0);
  assert.ok(hoth.batteries.every(b=>b.hits===0));
  hoth.reset();
  shots=0;
  ship.position.set(1500,800,200);
  tick(12);
  assert.equal(hoth.batteries.filter(b=>b.destroyed).length,1);
  assert.ok(hoth.batteries.every(b=>new Vector3(0,1,0).applyQuaternion(b.aim).y>.94));
  tick(63);
  assert.ok(hoth.batteries.every(b=>b.destroyed && b.hits===3));
  assert.equal(shots,0);
  assert.equal(hoth.remaining,4);
  assert.ok(hoth.guns.every(gun=>gun.hits===0 && gun.model.visible));
  hoth.reset();
  assert.ok(hoth.batteries.every(b=>!b.destroyed && b.hits===0 && b.burning===null));
  for (const gun of hoth.guns) {
    hoth.hitGun(gun);
    hoth.hitGun(gun);
  }
  tick(12);
  assert.ok(hoth.batteries.every(b=>b.hits===0));
  disposeFlightMaterials(scene);
});

test("surface bursts follow moving armor within two capped batches and expire", () => {
  const scene=new Scene(), anchor=new Object3D(), up=new Vector3(0,1,0);
  const jets=createEruptions(scene,fireTexture(),2);
  for(let i=0;i<12;i++) jets.pop(new Vector3(),up,10,0,false,anchor);
  anchor.position.x=90;
  jets.draw(.3);
  assert.equal(scene.children.length,2);
  const [clouds,debris]=scene.children;
  assert.equal(clouds.count,10);
  assert.equal(debris.count,20);
  assert.ok(clouds.instanceMatrix.array[12]>89);
  assert.ok(debris.instanceMatrix.array[12]<10);
  jets.draw(2);
  assert.ok(scene.children.every(mesh=>!mesh.visible));
  disposeFlightMaterials(scene);
});

test("trench guidance keeps the forward torpedo lane clear and the back and overhead approaches sealed", () => {
  const scene = new Scene(), trench = createTrench(scene,fireTexture()), ship = new Object3D();
  const target = trench.port.position, camera = new PerspectiveCamera();
  const distance = pos => trench.distanceToHull(new Ray(pos,target.clone().sub(pos).normalize()));
  const rear = new Vector3(0,-28,EXHAUST_Z-50);
  assert.equal(trench.frontFacing(rear),false);
  assert.ok(distance(rear)<rear.distanceTo(target));
  const top = new Vector3(0,40,EXHAUST_Z+11);
  assert.ok(distance(top)<top.distanceTo(target));
  trench.start();
  ship.position.set(0,-28,EXHAUST_Z+700);
  trench.update(.81,ship,new Vector3(),assert.fail,assert.fail);
  assert.ok(trench.open);
  for (const range of [700,450,250,100,30]) {
    const pos = new Vector3(0,-28,EXHAUST_Z+range);
    assert.ok(trench.frontFacing(pos));
    assert.ok(distance(pos)>range);
    assert.equal(trench.separateShip(pos),false);
  }
  // Near detail follows forward flight and backtracking with fixed capacity.
  const meshes=scene.getObjectsByProperty("isInstancedMesh",true);
  const local=meshes.filter(mesh=>mesh.count===13);
  assert.ok(local.length>0);
  const start=local[0].instanceMatrix.array[14];
  for (const z of [EXHAUST_Z,EXHAUST_Z+800,0]) {
    camera.position.z=z;
    trench.draw(camera);
    for (const mesh of local) {
      assert.equal(mesh.count,13);
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
      assert.equal(mesh.instanceMatrix.array[14],local[0].instanceMatrix.array[14]);
    }
    if (z===EXHAUST_Z) assert.ok(local[0].instanceMatrix.array[14]<start-1000);
  }
  assert.equal(local[0].instanceMatrix.array[14],start);
  trench.reset();
  assert.equal(trench.open,false);
  disposeFlightMaterials(scene);
});

test("station ruptures start at the port, switch to the wide shot and reset cleanly", () => {
  const scene = new Scene(), trench = createTrench(scene,fireTexture()), camera = new PerspectiveCamera();
  const bursts = [], cues = [];
  const step = dt => {
    trench.update(dt,null,null,assert.fail,point=>bursts.push(point.clone()),name=>cues.push(name));
    trench.draw(camera);
  };
  trench.start();
  trench.defeat();
  step(.1);
  assert.ok(bursts[0].equals(trench.subject));
  step(.5);
  assert.ok(bursts[1].y>0 && bursts[1].z>EXHAUST_Z);
  assert.deepEqual(cues, []);
  step(4.5);
  assert.deepEqual(cues, ["station"]);
  const fire=scene.getObjectsByProperty("name","Surface fire");
  assert.equal(fire.filter(mesh=>mesh.visible).length,1);
  assert.ok(fire.find(mesh=>mesh.visible).parent!==scene);
  step(2);
  assert.deepEqual(cues, ["station"]);
  assert.equal(trench.phase,"defeated");
  trench.reset();
  assert.ok(fire.every(mesh=>!mesh.visible));
  assert.equal(trench.phase,"idle");
  disposeFlightMaterials(scene);
});

test("Hoth emits servo and footfall events from its moving legs and distant artillery", () => {
  const battlefield = createHoth(new Scene());
  const cues = new Set(), player = new Object3D(), speed = new Vector3();
  player.position.set(0, 60, 10);
  const cue = (kind, source) => {
    assert(Number.isFinite(source.x) && Number.isFinite(source.y) && Number.isFinite(source.z));
    cues.add(kind);
  };
  for (let i = 0; i < 180; i++) battlefield.update(.05, player, speed, () => {}, () => {}, cue);
  assert.deepEqual(cues, new Set(["servo", "step", "artillery", "artilleryImpact", "rifle"]));
});

for (const [difficulty, total] of [["rookie", 8], ["standard", 9], ["ace", 10]]) {
  test(`trench ${difficulty}: distance waves reach ${total} without kills; no respawns on backtrack`, () => {
    const ship = new Object3D();
    const velocity = new Vector3();
    const patrol = createPatrol(Array.from({ length: TRENCH_FIGHTER_POOL }, () => new Object3D()),
      [], getDifficulty(difficulty), 0, false, true);
    const step = (z, seconds) => {
      ship.position.set(0, 155, z);
      for (let i = 0; i < seconds * 20; i++) patrol.update(.05, ship, ship.quaternion, velocity, () => {});
    };
    patrol.reset();
    step(TRENCH_START_Z, 4);
    assert.equal(patrol.remaining, 2);
    step(EXHAUST_Z + 1701, 4);
    assert.equal(patrol.remaining, 2);
    step(EXHAUST_Z + 1700, 4);
    assert.equal(patrol.remaining, 4);
    step(EXHAUST_Z + 1400, 4);
    assert.equal(patrol.remaining, 6);
    step(EXHAUST_Z + 1100, 4);
    assert.equal(patrol.remaining, total);
    assert.equal(patrol.defeated, 0);
    const victim = patrol.enemies.find((enemy) => enemy.model.visible);
    while (!patrol.hit(victim)) { /* apply all required hits */ }
    step(EXHAUST_Z + 1400, 4);
    step(EXHAUST_Z + 950, 4);
    assert.equal(patrol.remaining, total - 1);
  });
}

test("Jedi snap turns 110° in either direction and recharges before reuse", () => {
  for (const side of [-1, 1]) {
    const move = createManeuver("jedi");
    const attitude = new Quaternion();
    assert(move.start(attitude, side));
    move.step(.29, attitude);
    assert(Math.sign(move.bank) === side);
    assert(!move.start(attitude, side));
    move.step(.29, attitude);
    const nose = new Vector3(0, 0, -1).applyQuaternion(attitude);
    assert(Math.abs(nose.angleTo(new Vector3(0, 0, -1)) * 180 / Math.PI - 110) < .0001);
    assert.equal(Math.sign(nose.x), side);
    assert(!move.start(attitude, side));
    move.step(6, attitude);
    assert(move.start(attitude, side));
  }
});

test("Rebel half-loop climbs, reverses heading, and finishes upright", () => {
  const move = createManeuver("rebel");
  const attitude = new Quaternion();
  move.start(attitude, 1);
  move.step(.56, attitude);
  assert(new Vector3(0, 0, -1).applyQuaternion(attitude).y > .99);
  assert(new Vector3(0, 1, 0).applyQuaternion(move.camera).y > .95);
  move.step(.56, attitude);
  assert(new Vector3(0, 0, -1).applyQuaternion(attitude).z > .999);
  assert(new Vector3(0, 1, 0).applyQuaternion(attitude).y > .999);
});

test("Reverse Spin rolls before pitching, keeps momentum out of the dive and reverses from any attitude", () => {
  const nose=q=>new Vector3(0,0,-1).applyQuaternion(q);
  const up=q=>new Vector3(0,1,0).applyQuaternion(q);
  for (const side of [-1,1]) {
    const move=createManeuver("falcon");
    const start=new Quaternion().setFromAxisAngle(new Vector3(1,2,3).normalize(),side*.9);
    const q=start.clone();
    assert.equal(move.name,"Reverse Spin");
    assert.ok(move.start(q,side));
    move.step(.55,q);
    assert.ok(up(q).dot(up(start))<-.9999);
    assert.ok(nose(q).dot(nose(start))>.9999);
    assert.ok(up(move.camera).dot(up(start))>.9999);
    move.step(.405,q);
    assert.ok(nose(q).dot(up(start))<-.9999);
    assert.ok(Math.abs(move.velocity(new Vector3(),q,24).dot(up(start)))<1e-6);
    move.step(.41,q);
    assert.ok(!move.active);
    assert.ok(nose(q).dot(nose(start))<-.9999);
    assert.ok(up(q).dot(up(start))>.9999);
    assert.ok(move.camera.angleTo(q)<1e-6);
    assert.ok(!move.start(q,side));
    move.step(6,q);
    assert.ok(move.start(q,side));
    move.reset();
    assert.ok(!move.active && move.cooldown===0);
  }
});

test("level assist preserves the horizontal heading while removing pitch and roll", () => {
  const heading = new Vector3(6, -4, 7);
  const attitude = levelAttitude(heading, new Quaternion());
  const nose = new Vector3(0, 0, -1).applyQuaternion(attitude);
  assert(nose.angleTo(new Vector3(heading.x, 0, heading.z)) < .0001);
  assert(new Vector3(0, 1, 0).applyQuaternion(attitude).y > .999);
});

test("fleet jump renders two tunnel layers, reveals before the exit cue and clears on time", () => {
  const scene=new Scene(), camera=new PerspectiveCamera(61,4/3);
  const draw=createHyperspace(scene);
  assert.equal(scene.children.length,2);
  const [wash,stars]=scene.children;
  const lanes=stars.geometry.attributes.lane;
  assert.equal(lanes.count,stars.geometry.instanceCount);
  assert.ok(lanes.count<=600 && lanes.array.every(Number.isFinite));
  const {reveal,pulse,aspect}=wash.material.uniforms;
  assert.equal(draw(0,camera),false); // warm up the fleet on the first frame
  assert.equal(draw(1.6,camera),true);
  assert.equal(reveal.value,0);
  assert.equal(draw(HYPER_EXIT-.04,camera),false);
  assert.ok(reveal.value>0 && reveal.value<1);
  draw(HYPER_EXIT,camera);
  assert.equal(pulse.value,1);
  assert.equal(draw(2,camera),false);
  assert.ok(!wash.visible && !stars.visible);
  camera.aspect=16/9;
  draw(0,camera);
  assert.equal(aspect.value,camera.aspect);
  assert.ok(wash.visible && stars.visible && reveal.value===0);
  assert.equal(stars.geometry.attributes.lane,lanes);
  disposeFlightMaterials(scene);
});

test("hyperspace exit widens at arrival and stays at the reveal position", () => {
  const scene = new Scene(), camera = new PerspectiveCamera();
  const draw = createFighterJumps(scene, 1);
  const [trail, flare] = scene.children;
  const origin = new Vector3(-20, 10, -300);
  const model = new Object3D();
  const jump = { origin, tail: new Vector3(-220, 110, -640), age: JUMP_SECONDS * .55, active: true };
  const enemies = [{ model, jump, member: 0, batch: 0 }];
  draw(camera, enemies);
  assert.equal(trail.material.uniforms.exitBloom.value, 0);
  assert.equal(flare.visible, false);
  jump.age = JUMP_SECONDS;
  draw(camera, enemies);
  assert.equal(trail.material.uniforms.exitBloom.value, 1);
  assert(flare.position.equals(origin));
  const trailAtExit = trail.position.clone();
  model.position.set(-40, 70, -275);
  jump.age += JUMP_AFTERGLOW * .5;
  draw(camera, enemies);
  assert.ok(Math.abs(flare.material.uniforms.afterglow.value-.5)<1e-10);
  assert(trail.position.equals(trailAtExit));
  assert(flare.position.equals(origin));
  assert(Math.abs(trail.material.uniforms.exitBloom.value - .5) < 1e-10);
});

function audioRig() {
  const settings = new Map(), panners = [], active = new Set();
  let device;
  function parameter() {
    return { value: 0 };
  }
  function node() {
    return {
      gain: parameter(), playbackRate: parameter(), threshold: parameter(), ratio: parameter(), pan: parameter(),
      connect(target) { this.target = target; }, disconnect() {},
      start() { active.add(this); },
      stop() { active.delete(this); }
    };
  }
  class Audio {
    constructor() { device = this; this.currentTime = 0; this.sampleRate = 64; this.state = "suspended"; }
    createGain() { return node(); }
    createDynamicsCompressor() { return node(); }
    createBufferSource() { return node(); }
    createStereoPanner() { const pan = node(); panners.push(pan); return pan; }
    createBuffer(channels, frames, sampleRate) {
      const data = new Float32Array(frames);
      return { getChannelData: () => data, sampleRate };
    }
    async resume() { this.state = "running"; }
    async close() { this.state = "closed"; }
  }
  const host = { AudioContext: Audio, localStorage: { getItem: (key) => settings.get(key), setItem: (key, value) => settings.set(key, value) } };
  const audio = createFlightAudio(host);
  return { audio, host, active, panners, get device() { return device; } };
}

test("flight audio limits distant voices, stops cues on pause and remembers mute", () => {
  const rig = audioRig();
  const { audio, host, active, panners } = rig;
  assert.equal(audio.play("laser"), false);
  audio.start();
  audio.listen(new PerspectiveCamera());
  assert.equal(active.size, 0);
  assert(audio.play("laser"));
  assert(!audio.play("step", new Vector3(0, 0, -1000)));
  assert(audio.play("step", new Vector3(150, 0, -50)));
  assert(panners.at(-1).pan.value > 0);
  assert(!audio.play("step", new Vector3(150, 0, -50)));
  audio.stop();
  assert.equal(active.size, 0);
  assert(!audio.play("laser"));
  audio.start();
  audio.toggle();
  assert(!audio.play("laser"));
  assert(!createFlightAudio(host).enabled);
  audio.dispose();
  assert.equal(rig.device.state, "closed");
});

test("cruise is silent; boost plays once on press and once on release, even through a speed limit", () => {
  const rig = audioRig();
  const { audio, active } = rig;
  const shots = new Set(), boosts = new Set(), releases = new Set();
  for (const fighter of ["jedi", "rebel", "falcon"]) {
    audio.start();
    audio.flight({ fighter });
    assert.equal(active.size, 0);
    for (let i = 0; i < 300; i++) {
      rig.device.currentTime += .05;
      audio.flight({ fighter, boosting: i < 60 || i > 120, boostHeld: true });
    }
    assert.equal(active.size, 1);
    boosts.add([...active][0].buffer);
    for (let i = 0; i < 100; i++) {
      rig.device.currentTime += .05;
      audio.flight({ fighter });
    }
    assert.equal(active.size, 2);
    releases.add([...active][1].buffer);
    for (const source of active) {
      assert(!source.loop);
      assert(source.buffer.getChannelData(0).length < source.buffer.sampleRate);
    }
    const gun = fighter === "rebel" ? "laser" : fighter + "Laser";
    assert(audio.play(gun));
    const shot = [...active].at(-1).buffer;
    shots.add(shot);
    assert(audio.play(gun));
    assert.equal([...active].at(-1).buffer, shot);
    audio.stop();
    assert.equal(active.size, 0);
  }
  assert.equal(new Set([...shots, ...boosts, ...releases]).size, 9);
  audio.dispose();
});

test("turns and trench passes fade out without retriggering on holds or threshold jitter", () => {
  const rig = audioRig();
  const { audio, active } = rig;
  audio.start();
  audio.flight({ turn: .65, trench: .6 });
  assert.equal(active.size, 0);
  for (let i = 0; i < 300; i++) {
    rig.device.currentTime += .05;
    audio.flight({ turn: i % 2 ? .74 : 1, trench: i % 2 ? .7 : 1 });
  }
  assert.equal(active.size, 2);
  for (const source of active) {
    assert(!source.loop);
    assert(source.buffer.getChannelData(0).length < source.buffer.sampleRate * source.playbackRate.value);
  }
  audio.flight({ turn: .1 });
  audio.flight({ turn: .92 });
  assert.equal(active.size, 3);
  audio.flight({ turn: .92, trench: 1 });
  assert.equal(active.size, 4);
  audio.flight({ boosting: true });
  audio.stop();
  audio.start();
  audio.flight();
  assert.equal(active.size, 0);
  audio.dispose();
});

test("ambient fire cannot exhaust feedback slots and each layered cue uses one mono source", () => {
  const { audio, active } = audioRig();
  audio.start();
  audio.listen(new PerspectiveCamera());
  assert(!audio.play("rifle", new Vector3(0,0,300)));
  for (let i = 0; i < 12; i++) assert(audio.play("fighterDown", new Vector3(30,0,0)));
  assert(!audio.play("hostile", new Vector3()));
  assert(!audio.play("artillery", new Vector3()));
  for (const cue of ["track","lock","shieldDown","torpedo","station","wreck"]) assert(audio.play(cue));
  assert.equal(active.size, 18);
  assert(!audio.play("laser"));
  for (const source of active) {
    const samples = source.buffer.getChannelData(0);
    assert.equal(source.buffer.sampleRate, 24000);
    assert(samples.every(x => Number.isFinite(x) && Math.abs(x) <= 1));
    assert(samples.some(x => Math.abs(x) > .05));
    assert(Math.abs(samples.at(-1)) < .001);
  }
  audio.dispose();
});
