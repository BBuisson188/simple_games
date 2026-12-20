import * as THREE from "three";

const FORWARD = new THREE.Vector3(0, 0, -1);
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const COOLDOWN = 6;
const ease = (t) => t * t * (3 - 2 * t);

export function levelAttitude(heading, attitude) {
  // Project the heading into the plane of the station deck (world up in open space).
  return attitude.setFromAxisAngle(UP, Math.atan2(-heading.x, -heading.z));
}

export function createManeuver(fighter) {
  const loop = fighter === "rebel";
  const reverse = fighter === "falcon";
  const duration = reverse ? 1.36 : loop ? 1.12 : 0.58;
  const startRotation = new THREE.Quaternion();
  const level = new THREE.Quaternion();
  const axis = new THREE.Quaternion();
  const camera = new THREE.Quaternion();
  const heading = new THREE.Vector3();
  let elapsed = duration;
  let cooldown = 0;
  let side = 1;
  let bank = 0;

  return {
    name: reverse ? "Reverse Spin" : loop ? "Half-loop" : "Snap Turn",
    cue: reverse ? "reverseSpin" : loop ? "halfLoop" : "snap",
    loop,
    camera,
    speed: reverse ? 24 : loop ? 54 : 29,
    // Brake on the original flight line during the roll. The nose rotates
    // through the floor during an inverted backflip, but momentum should not.
    velocity(out,rotation,speed) {
      if (!reverse || elapsed>=duration) return out.copy(FORWARD).applyQuaternion(rotation).multiplyScalar(speed);
      const drift=1-2*ease(THREE.MathUtils.clamp((elapsed-.26)/.98,0,1));
      return out.copy(FORWARD).applyQuaternion(startRotation).multiplyScalar(speed*drift);
    },
    get active() { return elapsed < duration; },
    get cooldown() { return cooldown; },
    get bank() { return bank; },
    get pullback() { return reverse && elapsed<duration ? 4*Math.sin(Math.PI*elapsed/duration) : 0; },
    start(rotation, direction) {
      if (elapsed < duration || cooldown > 0) return false;
      side = direction < 0 ? -1 : 1;
      startRotation.copy(rotation);
      camera.copy(rotation);
      heading.copy(FORWARD).applyQuaternion(rotation);
      heading.y = 0;
      if (heading.lengthSq() < 0.0001) heading.copy(FORWARD);
      levelAttitude(heading, level);
      elapsed = 0;
      return true;
    },
    step(dt, rotation) {
      if (elapsed >= duration) {
        cooldown = Math.max(0, cooldown - dt);
        return false;
      }
      elapsed = Math.min(duration, elapsed + dt);
      const t = elapsed / duration;
      const swing = ease(t);
      if (reverse) {
        const roll = ease(Math.min(1,elapsed/.55));
        const flip = ease(Math.max(0,(elapsed-.55)/.81));
        rotation.copy(startRotation).multiply(axis.setFromAxisAngle(FORWARD,side*Math.PI*roll));
        rotation.multiply(axis.setFromAxisAngle(RIGHT,Math.PI*flip));
        // Orbit the ship without rolling the player's horizon.
        camera.copy(startRotation).multiply(axis.setFromAxisAngle(UP,-side*Math.PI*ease(Math.max(0,(t-.25)/.75))));
        bank=0;
      } else if (loop) {
        const pitch = Math.PI * swing;
        const roll = side * Math.PI * ease(THREE.MathUtils.clamp((t - .58) / .42, 0, 1));
        rotation.copy(startRotation).slerp(level, ease(Math.min(1, t / .24)));
        rotation.multiply(axis.setFromAxisAngle(RIGHT, pitch));
        rotation.multiply(axis.setFromAxisAngle(FORWARD, roll));
        // Follow the turn without making the horizon do the ship's loop and roll.
        camera.copy(startRotation).slerp(level, ease(Math.min(1, t / .24)));
        camera.premultiply(axis.setFromAxisAngle(UP, -side * Math.PI * swing));
        camera.multiply(axis.setFromAxisAngle(RIGHT, .23 * Math.sin(Math.PI * t)));
        bank = 0;
      } else {
        rotation.copy(startRotation).slerp(level, swing)
          .premultiply(axis.setFromAxisAngle(UP, -side * THREE.MathUtils.degToRad(110) * swing));
        camera.copy(rotation);
        bank = side * 1.15 * Math.sin(Math.PI * t);
      }
      if (elapsed === duration) {
        cooldown = COOLDOWN;
        bank = 0;
      }
      return true;
    },
    reset() {
      elapsed = duration;
      cooldown = bank = 0;
    }
  };
}
