import * as THREE from "three";
import { armor, glow, loft, makeCraftBatch, plate } from "./craft-geometry.js";
import { exhaustMap, mapPanels, paintArmor } from "./fighter-finish.js";

// The long point faces -Z. Share the planform with the distant squadron model.
export function deltaWing(side) {
  return plate([[.08, -6.26], [.25, -6.14], [4.64, .62], [4.73, 1.55],
    [3.18, 2.36], [.08, 2.46]].map(([x, z]) => [side * x, z]), .24).rotateX(Math.PI / 2);
}

export function createJediFighter(plates=paintArmor(), engines=exhaustMap()) {
  const b = makeCraftBatch();
  const gold = armor("#ffbe19", .31, .39, .09);
  const steel = armor("#787e8a", .45, .56, .06);
  const silver = armor("#c9d2dc", .56, .31, .07);
  const graphite = armor("#303440", .44, .48, .065);
  const glass = armor("#251f28", .48, .15, .13);
  const cobalt = armor("#244693", .45, .29, .13);
  const jade = armor("#448f43", .32, .27, .15);
  const lamps = glow("#ffe7a8");
  const exhaust = glow("#ffffff");
  steel.map = gold.map = plates;
  exhaust.map = engines;
  const uv = [];

  // Central keel, narrow sight channel and raised cockpit tub.
  b.put(steel, loft([[-5.13, 0, 0, .34, .13], [-3.74, 0, .01, .61, .32],
    [-1.06, 0, .08, 1.01, .65], [1.45, 0, .19, 1.28, .89],
    [2.89, 0, .23, 1.06, .86], [3.83, 0, .19, .68, .6]], 10, .7));
  b.put(gold, loft([[-6.65, 0, 0, .065, .08], [-5.06, 0, 0, .45, .25],
    [-4.42, 0, .04, .43, .26], [-3.77, 0, .05, .18, .27]], 8, .57));
  b.put(graphite, loft([[-4.05, 0, .25, .22, .11], [-1.62, 0, .55, .36, .11]], 8));
  b.put(jade, loft([[-4.01, 0, .32, .11, .075], [-3.78, 0, .38, .15, .1],
    [-2.56, 0, .52, .19, .105]], 8));
  b.put(gold, loft([[-2.09, 0, .49, .39, .2], [-1.4, 0, .57, .6, .34],
    [-.43, 0, .56, .89, .49], [.66, 0, .49, 1.16, .51]], 10, .65));
  b.box(graphite, [.34, .09, .45], [0, .9, -1.26], [-.18, 0, 0]);
  b.put(graphite, loft([[-.74, 0, .88, .59, .17], [.53, 0, .88, 1.02, .41],
    [1.85, 0, .93, 1, .43], [2.71, 0, .89, .71, .28]], 12));
  b.put(glass, loft([[-.67, 0, .92, .49, .14], [.22, 0, 1, .82, .57],
    [1.24, 0, 1, .93, .79], [1.98, 0, 1.03, .87, .64], [2.62, 0, 1, .65, .24]], 16));
  b.beam(graphite, [0, 1.79, 1.16], [0, 1.68, 1.98], .086);
  b.beam(graphite, [0, 1.68, 1.98], [0, 1.23, 2.68], .1);

  // Gold tail fairing and the swept single rudder with an inset racing stripe.
  b.put(gold, loft([[2.83, 0, .2, 1.09, .87], [3.63, 0, .19, .88, .77],
    [4.04, 0, .16, .56, .52]], 12));
  const rudder = (material, width, profile) =>
    b.put(material, plate(profile, width).rotateY(-Math.PI / 2));
  rudder(gold, .19, [[2.34, 1], [4.25, 2.12], [4.4, 2.09], [4.21, .62], [3.25, .48]]);
  rudder(graphite, .202, [[2.7, 1.06], [4.15, 1.93], [4.13, 1.67], [3, 1]]);
  b.box(lamps, [.13, .1, .1], [0, 1.92, 4.36]);
  b.put(steel, loft([[3.7, 0, .04, .84, .54], [4.13, 0, .06, .51, .4]], 8, .55));
  b.put(graphite, loft([[4.09, 0, .06, .47, .36], [4.19, 0, .06, .42, .32]], 8, .55));
  for (let i = -2; i <= 2; i++) {
    b.box(i % 2 ? lamps : steel, [.06, .38 - Math.abs(i) * .047, .045], [i * .134, .06, 4.2]);
  }

  const sockets = [];
  for (const s of [-1, 1]) {
    const suffix = s < 0 ? "L" : "R";
    b.beam(graphite, [s * .55, .15, 4.01], [s * .82, .29, 3.42], .18, .19);
    b.beam(silver, [s * .6, .21, 4.01], [s * .86, .37, 3.42], .072);
    b.beam(graphite, [s * .15, .83, 3.68], [s * .58, .83, 3.15], .073);
    b.put(steel, deltaWing(s));
    function panel(material, outline, y = .131) {
      b.put(material, plate(outline.map(([x, z]) => [s * x, z]), .033).rotateX(Math.PI / 2), [0, y, 0]);
    }
    panel(gold, [[.11,-6.23],[.90,-5.14],[.82,-4.48],[.15,-3.79]]);
    panel(gold, [[.58,-3.25],[1.36,-1.97],[2.69,1.88],[2.07,2.27],[1.2,.17]]);
    panel(gold, [[3.37,-1.31],[4.61,.66],[4.7,1.54],[4.39,1.68],[4.25,.57]]);
    panel(gold, [[2.33,2.06],[4.35,1.58],[3.16,2.36],[2.2,2.39]]);
    panel(graphite, [[2.72,.28],[3.87,.09],[4.16,.67],[2.86,.91]]);
    panel(gold, [[.6,-3.49],[1.9,-1.5],[3.24,2.25],[2.34,2.3]], -.13);
    b.beam(graphite, [s * 1.11, .13, -3.57], [s * 1.42, .13, -1.4], .116);
    b.beam(silver, [s * 1.07, .18, -3.79], [s * 1.19, .18, -3.12], .075);
    b.beam(steel, [s * .48, .18, -4.23], [s * .55, .26, -3.54], .081);
    b.beam(gold, [s * .84, .37, -1.12], [s * 1.31, .38, 1.59], .17, .2);
    b.beam(silver, [s * .83, 1.16, 1.97], [s * .6, 1.21, 2.52], .046);
    b.beam(graphite, [s * .82, -.37, -.78], [s * 1.54, -.38, 2.31], .27, .49);
    b.beam(gold, [s * 3.14, 0, 2.34], [s * 4.69, 0, 1.54], .24, .09);
    b.box(lamps, [.21, .085, .18], [s * 4.43, .012, 1.66]);
    for (let i = 0; i < 4; i++) {
      b.box(steel, [.88, .044, .061], [s * 3.42, .16, .29 + .115 * i], [0, s * .17, 0]);
      b.box(graphite, [.12, .18, .13], [s * (2.34 + i * .19), 0, 2.382]);
    }

    // Twin recessed thrust bells stay on the original flight sockets.
    const x = s * 1.65;
    b.put(graphite, loft([[-.49, x, 0, .36, .23], [1.11, x, .06, .68, .62],
      [2.53, x, .065, .67, .62]], 14));
    b.put(gold, loft([[.36, x, .27, .48, .26], [1.41, x, .27, .69, .5],
      [2.24, x, .24, .7, .46]], 12));
    b.put(steel, new THREE.CylinderGeometry(.626, .696, .39, 20), [x, .065, 2.51], [Math.PI / 2, 0, 0]);
    const face = new THREE.CircleGeometry(.61, 24).toNonIndexed();
    uv.push(...face.attributes.uv.array);
    b.put(exhaust, face, [x, .065, 2.72]);
    sockets.push(["Pulse_" + suffix, s * .48, .18, -4.23], ["Thruster_" + suffix, x, .065, 2.72]);
  }

  // Squadron roundel on the opposite wing from the navigation dome.
  const badge = (radius, y, material) =>
    b.put(material, new THREE.CircleGeometry(radius, 24), [1.99, y, -.73], [-Math.PI / 2, 0, 0]);
  badge(.365, .158, graphite);
  badge(.325, .164, silver);
  badge(.11, .172, graphite);
  for (let i = 0; i < 4; i++) {
    b.box(graphite, [.076, .012, .51], [1.99, .176, -.73], [0, Math.PI * i / 4, 0]);
  }

  // Offset navigation dome, segmented blue cap and optical sensor.
  const dome = [-1.81, .64, .62];
  b.put(gold, new THREE.CylinderGeometry(.49, .52, .46, 16), [dome[0], .398, .62]);
  b.put(silver, new THREE.SphereGeometry(.454, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), dome);
  for (let i = 0; i < 8; i++) {
    const start = i * Math.PI / 4;
    b.put(cobalt, new THREE.SphereGeometry(.461, 3, 3, start, .705, .31, .75), dome);
    b.put(cobalt, new THREE.SphereGeometry(.461, 3, 2, start, .67, 1.2, .33), dome);
  }
  b.put(graphite, new THREE.CylinderGeometry(.139, .14, .05, 12), [dome[0], 1.084, .62]);
  b.box(graphite, [.17, .16, .092], [dome[0], .79, 1.04]);
  b.box(lamps, [.068, .056, .018], [dome[0], .79, 1.09]);

  const ship = b.compile();
  ship.name = "Jedi Fighter";
  for (const mesh of ship.children) {
    if (mesh.material === exhaust) mesh.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    else if (mesh.material.map) mapPanels(mesh.geometry);
  }
  for (const [name, x, y, z] of sockets) {
    const socket = new THREE.Object3D();
    socket.name = name;
    socket.position.set(x, y, z);
    ship.add(socket);
  }
  return ship;
}
