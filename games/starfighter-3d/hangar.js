import * as THREE from "three";
import { loadPlayerFighter, disposeFlightMaterials } from "./scene.js";

// One small turntable, only while the briefing is visible. Keep menu lighting
// independent of the shadowless stage rigs and hand the clean model to flight.
export function createHangar(view, toggle) {
  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  const scene = new THREE.Scene(), stand = new THREE.Group();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 120);
  camera.position.set(0, 25, 38);
  camera.lookAt(0, 0, 0);
  const key = new THREE.DirectionalLight(0xffe7c6, 3.25);
  key.position.set(-6, 12, 5);
  const rim = new THREE.DirectionalLight(0x77caff, 4);
  rim.position.set(3, 3, -7);
  scene.add(stand, new THREE.HemisphereLight(0xc5dcff, 0x4d7dbc, 1.65), key, rim);
  const events = new AbortController(), options = { signal: events.signal };
  let ship, variant, span, timer, last = 0, drag, visible = true;
  let rotating = toggle.getAttribute("aria-pressed") === "true";
  view.append(canvas);
  function draw() {
    if (ship && visible && !document.hidden) renderer.render(scene, camera);
  }
  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h || !ship) return;
    const ratio = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(240000 / (w*h)));
    renderer.setSize(Math.round(w*ratio), Math.round(h*ratio), false);
    const half = span * Math.max(.42, .66 * h / w);
    camera.top = half;
    camera.bottom = -half;
    camera.right = half * w / h;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    draw();
  }
  function animate() {
    cancelAnimationFrame(timer);
    if (!rotating || !visible || document.hidden || drag || !ship) { last = 0; return; }
    timer = requestAnimationFrame(now => {
      if (!last || now - last >= 54) {
        stand.rotation.y += Math.min(100, now - (last || now)) * .00026;
        last = now;
        draw();
      }
      animate();
    });
  }
  function refresh() { draw(); animate(); }
  const size = new ResizeObserver(resize);
  size.observe(view);
  const inView = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); });
  inView.observe(view);
  document.addEventListener("visibilitychange", refresh, options);
  canvas.addEventListener("webglcontextrestored", refresh, options);
  canvas.addEventListener("pointerdown", e => {
    if (drag || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, angle: stand.rotation.y };
    animate();
  }, options);
  canvas.addEventListener("pointermove", e => {
    if (drag?.id !== e.pointerId) return;
    stand.rotation.y = drag.angle + (e.clientX - drag.x) * .014;
    draw();
  }, options);
  canvas.addEventListener("lostpointercapture", () => { drag = null; animate(); }, options);
  toggle.addEventListener("click", () => {
    rotating = !rotating;
    toggle.setAttribute("aria-pressed", String(rotating));
    animate();
  }, options);
  toggle.hidden = false;
  return {
    select(id) {
      if (variant === id) return;
      if (ship) { stand.remove(ship); disposeFlightMaterials(ship); }
      ship = loadPlayerFighter(id);
      variant = id;
      stand.add(ship);
      const box = new THREE.Box3().setFromObject(ship);
      const size = box.getSize(new THREE.Vector3());
      span = Math.max(size.x, size.z);
      stand.rotation.y = 2.06;
      resize();
      animate();
    },
    dispose(take) {
      events.abort();
      size.disconnect();
      inView.disconnect();
      cancelAnimationFrame(timer);
      toggle.hidden = true;
      canvas.remove();
      const preview = take === variant ? ship : undefined;
      if (preview) stand.remove(preview);
      ship = undefined; // Ignore any pending observer callbacks after teardown.
      disposeFlightMaterials(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      return preview;
    }
  };
}
