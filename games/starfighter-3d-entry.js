import { createImmersiveGameplay } from "./immersive-gameplay.js";
import { createFlightAudio } from "./starfighter-3d-audio.js";
import { askOfflineWorker } from "../offline.js";
import { createRun, refreshScores, savedCallsign, saveRunScore, scoreSnapshot } from "./starfighter-3d-scores.js";

const FLIGHT_CACHE_PREFIX = "mini-games-starfighter-3d-";

export function renderStarfighter3D() {
  return `<section class="panel sf3-panel">
    <div class="sf3-brief" data-sf3-brief>
      <header class="sf3-nav">
        <button class="sf3-back" type="button" data-menu="click"><span aria-hidden="true">←</span> All games</button>
        <h2>Starfighter <em>3D</em></h2>
        <button class="sf3-sound" type="button" data-sf3-sound aria-label="Sound effects" aria-pressed="true">Sound On</button>
      </header>
      <div class="sf3-console">
        <section class="sf3-bay" aria-label="Fighter selection">
          <div class="sf3-bay-head">
            <span class="sf3-kicker">Hangar <b data-sf3-index>01 / 03</b></span>
            <button type="button" class="sf3-spin" data-sf3-spin hidden aria-pressed="false" aria-label="Auto rotate preview">Auto-rotate</button>
          </div>
          <div class="sf3-platform">
            <div class="sf3-turntable" data-sf3-preview role="img" aria-label="Fighter preview"></div>
          </div>
          <div class="sf3-options sf3-fighters" aria-label="Choose your fighter" role="group">
            <button type="button" data-sf3-fighter="jedi" aria-pressed="true">
              <svg viewBox="0 0 48 36" aria-hidden="true"><path d="M24 1 44 28 30 26 27 33H21L18 26 4 28Z"/><path d="m24 9-3 12 3 4 3-4zM9 25l8-3m22 3-8-3"/></svg>
              Jedi Fighter</button>
            <button type="button" data-sf3-fighter="rebel" aria-pressed="false">
              <svg viewBox="0 0 48 36" aria-hidden="true"><path d="M24 1 28 16 42 21V11H45V29L30 25V31H18V25L3 29V11H6V21L20 16Z"/><path d="M24 11v9m-4 1v6m8-6v6"/></svg>
              Rebel Fighter</button>
            <button type="button" data-sf3-fighter="falcon" aria-pressed="false">
              <svg viewBox="0 0 48 36" aria-hidden="true"><path d="M21 2v9h6V2l7 10 6-4 2 8-4 2a14.5 14.5 0 1 1-28 0L12 13Z"/><circle cx="24" cy="20" r="4"/><path d="M16 28q8 5 16 0"/></svg>
              The Falcon</button>
          </div>
          <dl class="sf3-stats">
            <div><dt>Cruise</dt><dd data-sf3-cruise>—</dd></div>
            <div><dt>Boost</dt><dd data-sf3-top>—</dd></div>
            <div><dt>Turn rate</dt><dd data-sf3-turn>—</dd></div>
            <div><dt>Fire rate</dt><dd data-sf3-rate>—</dd></div>
          </dl>
          <p class="sf3-move" aria-live="polite"><strong data-sf3-move></strong> <span data-sf3-maneuver-help></span></p>
        </section>
        <section class="sf3-launch" aria-label="Flight setup">
          <div class="sf3-options sf3-modes" role="group" aria-label="Flight mode">
            <button type="button" data-sf3-mode="campaign" aria-pressed="true">Campaign</button>
            <button type="button" data-sf3-mode="practice" aria-pressed="false">Practice</button>
          </div>
          <div class="sf3-scape" data-sf3-scape="ironwake">
            <div class="sf3-horizon" aria-hidden="true"></div>
            <div class="sf3-kicker" data-sf3-stage-number>Stage 01 / 04</div>
            <h3 data-sf3-mission>Asteroid Belt</h3>
          </div>
          <select class="sf3-stage-select" data-sf3-carrier aria-label="Practice stage" hidden></select>
          <p class="sf3-objective" data-sf3-objective></p>
          <div class="sf3-kicker">Difficulty</div>
          <div class="sf3-options sf3-difficulty" role="group" aria-label="Difficulty" aria-describedby="sf3-difficulty-help">
            <button type="button" data-sf3-difficulty="rookie" aria-pressed="true">Rookie</button>
            <button type="button" data-sf3-difficulty="standard" aria-pressed="false">Standard</button>
            <button type="button" data-sf3-difficulty="ace" aria-pressed="false">Ace</button>
          </div>
          <p id="sf3-difficulty-help" data-sf3-difficulty-help></p>
          <button class="sf3-button sf3-start" type="button" data-sf3-start disabled>Start campaign</button>
          <p class="sf3-ranking" data-sf3-ranking></p>
          <button class="sf3-button" type="button" data-sf3-retry hidden>Retry download</button>
        </section>
      </div>
      <footer class="sf3-tools">
        <details class="sf3-leaderboard" data-sf3-leaderboard>
          <summary><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v4q0 8-6 8T6 7ZM6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 3v6m-5 0h10"/></svg>Global leaderboard</summary>
          <h4 data-sf3-board-title></h4>
          <p data-sf3-board-status role="status"></p>
          <ol data-sf3-board-list aria-label="Top 10 scores"></ol>
          <p data-sf3-personal-best hidden></p>
        </details>
        <details class="sf3-guide">
          <summary><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h8q4 0 5 5l1 6q0 4-4 1l-3-3H9l-3 3q-4 3-4-1l1-6q1-5 5-5ZM5 11h6m-3-3v6m7-3h2m0-2h2"/></svg>Flight controls</summary>
          <p><strong>Touch</strong> Drag the stick to steer. Hold Fire or Boost. Tap your maneuver, Self-Level or a locked Torpedo.</p>
          <p><strong>Keyboard</strong> Steer with WASD or arrows, roll with Q/E. Space fires, Shift boosts, T launches a torpedo, R maneuvers and L levels your ship.</p>
          <p>Pause to enlarge the controls or hide flight stats. Retry keeps your stage-entry score. Saving ends the run.</p>
        </details>
        <span class="sf3-status" role="status" data-sf3-status>Preparing flight files…</span>
      </footer>
    </div>
    <div class="sf3-flight" data-sf3-flight hidden>
      <canvas class="sf3-space" tabindex="-1" aria-label="Fighter chase camera"></canvas>
      <div class="sf3-hud">
        <div class="sf3-readouts">
          <span>Shield <strong data-sf3-shield>3 / 3</strong></span>
          <span>Stage <strong data-sf3-stage>Fighters</strong></span>
          <span><small class="sf3-kills-label" data-sf3-kills-label>Fighters down</small><strong data-sf3-kills>0 / 8</strong></span>
          <span>Hostiles <strong data-sf3-contacts>0</strong></span>
          <span data-sf3-wingmen hidden>Wingmen <strong data-sf3-allies>7</strong><small data-sf3-wing-skill></small></span>
          <span>Target <strong data-sf3-range>—</strong></span>
          <span>Speed <strong data-sf3-speed>—</strong></span>
          <span>Score <strong data-sf3-score>0</strong></span>
        </div>
        <div class="sf3-hud-actions">
          <button class="sf3-button" type="button" data-sf3-sound aria-label="Sound effects" aria-pressed="true">Sound On</button>
          <button class="sf3-button" type="button" data-sf3-pause>Pause</button>
          <button class="sf3-button" type="button" data-sf3-exit>Exit Flight</button>
        </div>
      </div>
      <p class="sf3-callout" data-sf3-callout>Hyperspace signatures</p>
      <div class="sf3-lock-banner" data-sf3-lock hidden>
        <span data-sf3-lock-status></span><progress aria-label="Torpedo lock" data-sf3-lock-meter max="1" value="0"></progress>
      </div>
      <div class="sf3-reticle" data-sf3-reticle aria-hidden="true"></div>
      <div class="sf3-target" data-sf3-target aria-hidden="true"></div>
      <div class="sf3-edge" data-sf3-edge aria-hidden="true" hidden></div>
      <div class="sf3-touch">
        <div class="sf3-stick" data-sf3-stick aria-hidden="true"><span></span></div>
        <button class="sf3-button sf3-level" type="button" data-sf3-level aria-keyshortcuts="L">Self-Level</button>
        <button class="sf3-button sf3-maneuver" type="button" data-sf3-maneuver aria-keyshortcuts="R" disabled>
          <span data-sf3-maneuver-label>Snap Turn</span><small data-sf3-maneuver-status></small>
        </button>
        <div class="sf3-thumbs">
          <button class="sf3-button sf3-torpedo" type="button" data-sf3-torpedo hidden disabled>Torpedo</button>
          <button class="sf3-button" type="button" data-sf3-boost>Boost</button>
          <button class="sf3-button sf3-primary" type="button" data-sf3-fire>Fire</button>
        </div>
      </div>
      <div class="sf3-overlay" data-sf3-overlay>
        <div class="sf3-dialog" data-sf3-dialog>
          <svg class="sf3-medal" aria-hidden="true" viewBox="0 0 180 52">
            <path fill="currentColor" d="m90 1 7 15 17 2-12 12 3 17-15-8-15 8 3-17-12-12 17-2Z"/>
            <path fill="currentColor" d="M1 12h54l7 7H10zm16 13h51l5 6H26zm19 12h34l-1 6H47zM179 12h-54l-7 7h52zm-16 13h-51l-5 6h47zm-19 12h-34l1 6h22z"/>
          </svg>
          <div class="sf3-kicker" data-sf3-progress></div>
          <h3 data-sf3-heading>Launching fighter</h3>
          <p data-sf3-detail>Preparing the asteroid belt…</p>
          <div class="sf3-recap" data-sf3-recap hidden></div>
          <div class="sf3-preferences" data-sf3-preferences hidden>
            <button class="sf3-button" type="button" data-sf3-option="large-controls" aria-pressed="false">Larger controls</button>
            <button class="sf3-button" type="button" data-sf3-option="hide-stats" aria-pressed="false">Hide flight stats</button>
          </div>
          <dl class="sf3-score-breakdown" data-sf3-score-breakdown aria-label="Score breakdown" hidden></dl>
          <p data-sf3-result-score hidden></p>
          <form class="sf3-score-form" data-sf3-score-form hidden>
            <label>Callsign <input name="callsign" maxlength="16" required autocomplete="nickname" placeholder="Your name"></label>
            <button class="sf3-button" type="submit">Save score</button>
          </form>
          <p data-sf3-save-status role="status" hidden></p>
          <button class="sf3-button sf3-primary" type="button" data-sf3-resume hidden>Resume Flight</button>
          <button class="sf3-button sf3-primary" type="button" data-sf3-next hidden>Jump to next stage</button>
          <button class="sf3-button" type="button" data-sf3-reset hidden>Retry Stage</button>
        </div>
      </div>
    </div>
  </section>`;
}

async function waitForFlightUpdate() {
  const workers = navigator.serviceWorker;
  const previous = workers?.controller;
  if (!previous || !globalThis.caches) return;
  const oldPackExists = async () => (await caches.keys().catch(() => []))
    .some((name) => name.startsWith(FLIGHT_CACHE_PREFIX));
  if (!(await oldPackExists())) return;
  // A previous worker serves its heavy modules cache-first until the replacement claims this page.
  if (workers.controller === previous) {
    void workers.getRegistration().then((registration) => registration?.update()).catch(() => {});
  }
  const deadline = performance.now() + 8500;
  // controllerchange can arrive before the new worker finishes cleaning up old caches.
  while (performance.now() < deadline) {
    if (!(await oldPackExists()) && workers.controller?.state === "activated") return;
    await new Promise((resolve) => setTimeout(resolve, 160));
  }
  if (await oldPackExists()) throw new Error("Waiting for the updated arcade to take control.");
}

export function mountStarfighter3D(panel) {
  const find = (name) => panel.querySelector(`[data-sf3-${name}]`);
  const brief = find("brief");
  const surface = find("flight");
  const start = find("start");
  const status = find("status");
  const retry = find("retry");
  let difficulty = "rookie";
  const carrier = find("carrier");
  let fighter = "jedi";
  const leaderboard = find("leaderboard");
  const scoreForm = find("score-form");
  const callsign = scoreForm.elements.namedItem("callsign");
  const saveStatus = find("save-status");
  const audio = createFlightAudio();
  const soundButtons = panel.querySelectorAll("[data-sf3-sound]");
  function updateSoundButtons() {
    for (const button of soundButtons) {
      button.textContent = audio.enabled ? "Sound On" : "Sound Off";
      button.setAttribute("aria-pressed", String(audio.enabled));
    }
  }
  const descriptions = {
    rookie: "Slower enemies, more aim assist and faster locks.",
    standard: "Faster fighters with tighter aim and heavier fire.",
    ace: "Relentless pursuit. Aim precisely and hold your lock."
  };
  const difficultyKey = "mini-games-starfighter-3d-difficulty";
  const fighterKey = "mini-games-starfighter-3d-fighter";
  const spin = find("spin"), preview = find("preview");
  let hangar, practice = false;
  spin.setAttribute("aria-pressed", String(!window.matchMedia("(prefers-reduced-motion: reduce)").matches));
  document.body.classList.add("sf3-active");
  function choose(group, value) {
    for (const button of brief.querySelectorAll(`[data-sf3-${group}]`)) {
      button.setAttribute("aria-pressed", String(button.getAttribute("data-sf3-" + group) === value));
    }
  }
  try {
    const saved = localStorage.getItem(difficultyKey);
    if (Object.hasOwn(descriptions, saved)) difficulty = saved;
    const savedShip = localStorage.getItem(fighterKey);
    if ([...brief.querySelectorAll("[data-sf3-fighter]")].some(b => b.dataset.sf3Fighter === savedShip)) fighter = savedShip;
  } catch { /* Optional preferences. */ }
  function updateDifficulty() {
    choose("difficulty", difficulty);
    find("difficulty-help").textContent = descriptions[difficulty];
    try { localStorage.setItem(difficultyKey, difficulty); } catch { /* Optional preference. */ }
    if (leaderboard.open) void loadBoard();
  }
  function updateMission() {
    choose("mode", practice ? "practice" : "campaign");
    carrier.hidden = !practice || !flightModule;
    brief.classList.toggle("is-practice", practice);
    start.textContent = practice ? "Start practice" : "Start campaign";
    find("ranking").textContent = practice ? "Practice scores stay off the leaderboard." : "Four stages · Global leaderboard";
    if (!flightModule) return;
    const stages = flightModule.MISSIONS;
    const index = practice ? carrier.selectedIndex : 0;
    const stage = stages[index];
    find("stage-number").textContent = `Stage 0${index + 1} / 0${stages.length}`;
    find("mission").textContent = stage.name;
    find("objective").textContent = stage.objective;
    find("scape").dataset.sf3Scape = stage.id;
  }
  function updateFighter() {
    choose("fighter", fighter);
    if (!flightModule || !surface.hidden) return;
    const profile = flightModule.FLIGHT_PROFILES[fighter];
    find("index").textContent = `0${Object.keys(flightModule.FLIGHT_PROFILES).indexOf(fighter) + 1} / 03`;
    find("cruise").textContent = profile.cruise + " m/s";
    find("top").textContent = profile.boost + " m/s";
    find("turn").textContent = Math.round(1.35 * profile.turn * 180 / Math.PI) + "°/s";
    find("rate").textContent = (1 / profile.interval).toFixed(1) + "/s";
    find("move").textContent = profile.move;
    find("maneuver-help").textContent = profile.description;
    preview.setAttribute("aria-label", profile.name + " · Drag to rotate");
    try {
      hangar ??= flightModule.createHangar(preview, spin);
      hangar.select(fighter);
    } catch (error) {
      hangar?.dispose();
      hangar = undefined;
      preview.textContent = profile.name;
      console.warn("Ship preview unavailable.", error);
    }
  }
  const immersive = createImmersiveGameplay(surface, { orientation: "landscape" });
  const events = new AbortController();
  const options = { signal: events.signal };
  for (const button of surface.querySelectorAll("[data-sf3-option]")) {
    const name = button.dataset.sf3Option;
    const key = "miniGames.starfighter3D." + name;
    function apply(value) {
      button.setAttribute("aria-pressed", String(value));
      surface.classList.toggle("sf3-" + name, value);
    }
    try { apply(localStorage.getItem(key) === "on"); } catch { /* Start with the default layout. */ }
    button.addEventListener("click", () => {
      const value = button.getAttribute("aria-pressed") !== "true";
      apply(value);
      try { localStorage.setItem(key, value ? "on" : "off"); } catch { /* Session only. */ }
    }, options);
  }
  let disposed = false;
  let flightModule;
  let activeFlight;
  let launchId = 0;
  let boardRequest = 0;
  let run;

  function renderBoard(boardDifficulty, { scores, pending, best, source }, loading = false) {
    const label = boardDifficulty[0].toUpperCase() + boardDifficulty.slice(1);
    find("board-title").textContent = `${label} · Top 10`;
    find("board-status").textContent = !navigator.onLine ? "Offline · showing saved scores"
      : loading ? "Checking global scores…"
        : source !== "global" ? "Global leaderboard unavailable · showing saved scores"
          : scores.some((entry) => !entry.pending) ? "Worldwide scores" : "No global scores yet";
    if (pending.length) find("board-status").textContent += ` · ${pending.length} awaiting sync`;
    const list = find("board-list");
    list.replaceChildren(...scores.map((entry) => {
      const row = document.createElement("li");
      const points = document.createElement("b");
      points.textContent = entry.score.toLocaleString();
      row.append(entry.name + (entry.pending ? " (pending)" : ""), points);
      return row;
    }));
    const personalBest = find("personal-best");
    personalBest.hidden = !best;
    personalBest.textContent = best ? `Best on this device: ${best.toLocaleString()}` : "";
  }

  async function loadBoard() {
    const boardDifficulty = difficulty;
    const request = ++boardRequest;
    const current = () => request === boardRequest && !disposed && leaderboard.open;
    if (!current()) return;
    renderBoard(boardDifficulty, scoreSnapshot(boardDifficulty), navigator.onLine);
    if (!navigator.onLine) return;
    const result = await refreshScores(boardDifficulty);
    if (current()) renderBoard(boardDifficulty, result);
  }

  async function syncOfflineLabel() {
    if (!flightModule || disposed) return;
    const ready = await askOfflineWorker("arcade-offline-state").catch(() => false);
    if (!disposed) status.textContent = ready ? "Ready for offline use" : "Save for offline from All games";
  }

  async function prepare() {
    start.disabled = true;
    retry.hidden = true;
    status.textContent = "Preparing flight files…";
    try {
      await waitForFlightUpdate();
      flightModule = await import("./starfighter-3d/flight.js");
      if (disposed) return;
      carrier.replaceChildren(...flightModule.MISSIONS.map(({ name, id }, i) => new Option(`${i + 1} · ${name}`, id)));
      updateMission();
      updateFighter();
      status.textContent = "Flight ready";
      start.disabled = false;
      void syncOfflineLabel();
    } catch (error) {
      if (disposed) return;
      status.textContent = navigator.onLine
        ? "Flight files could not load. Try the download again."
        : "Go online and choose Prepare offline from All games.";
      console.warn("Starfighter 3D preparation failed.", error);
      retry.hidden = false;
    }
  }

  function exitFlight() {
    launchId++;
    activeFlight?.();
    activeFlight = undefined;
    void immersive.exit();
    surface.hidden = true;
    brief.hidden = false;
    if (leaderboard.open) void loadBoard();
    else if (run?.saved) leaderboard.open = true;
    if (run?.ranked) carrier.value = "ironwake";
    updateMission();
    updateFighter();
    start.focus({ preventScroll: true });
  }

  async function launch(destination) {
    const advancing = typeof destination === "string";
    if (!flightModule || (!surface.hidden && !advancing) || (advancing && run?.saved)) return;
    // iPad needs the resume request in the actual tap, before loading assets or entering fullscreen.
    audio.unlock();
    const current = ++launchId;
    if (advancing) {
      activeFlight?.();
      activeFlight = undefined;
      carrier.value = destination;
    } else {
      if (!practice) carrier.value = "ironwake";
      run = createRun(difficulty, !practice);
    }
    const mission = flightModule.MISSIONS[carrier.selectedIndex];
    const fighterName = flightModule.FLIGHT_PROFILES[fighter].name;
    brief.hidden = true;
    surface.hidden = false;
    find("overlay").hidden = false;
    find("dialog").classList.remove("is-victory");
    find("dialog").scrollTop = 0;
    find("recap").hidden = true;
    find("progress").textContent = (run.ranked ? "Campaign" : "Practice") + " · Stage 0" + (carrier.selectedIndex + 1) + " / 04";
    find("heading").textContent = `Launching ${fighterName}`;
    surface.querySelector("canvas").setAttribute("aria-label", `${fighterName} chase camera`);
    find("detail").textContent = mission.name + " · " + mission.objective;
    find("resume").hidden = true;
    find("preferences").hidden = true;
    find("reset").hidden = true;
    find("next").hidden = true;
    find("result-score").hidden = true;
    find("score-breakdown").hidden = true;
    scoreForm.hidden = true;
    saveStatus.hidden = true;
    callsign.value = savedCallsign();
    const fullscreen = immersive.isActive() ? Promise.resolve() : immersive.enter();
    try {
      const previewShip = hangar?.dispose(fighter);
      hangar = undefined;
      const cleanup = await flightModule.startFlightTest(surface, () => launchId === current && !disposed,
        immersive, run.difficulty, carrier.value, fighter, run, audio, previewShip);
      if (launchId !== current || disposed) cleanup?.();
      else activeFlight = cleanup;
    } catch (error) {
      if (launchId !== current || disposed) return;
      find("heading").textContent = "Could not start the flight";
      find("detail").textContent = "Starfighter 3D needs WebGL 2 and a complete flight download. Exit Flight to return to the menu.";
      console.warn("Starfighter 3D launch failed.", error);
    }
    await fullscreen;
    if ((disposed || surface.hidden) && launchId !== current) void immersive.exit();
  }

  start.addEventListener("click", launch, options);
  find("exit").addEventListener("click", exitFlight, options);
  find("next").addEventListener("click", (event) => {
    if (event.currentTarget.hidden) return;
    const destination = event.currentTarget.dataset.level;
    if (destination === "brief") exitFlight();
    else if (flightModule.MISSIONS.some(stage => stage.id === destination)) void launch(destination);
  }, options);
  retry.addEventListener("click", prepare, options);
  for (const drawer of brief.querySelectorAll("details")) {
    drawer.addEventListener("toggle", () => {
      if (!drawer.open) return;
      if (drawer === leaderboard) void loadBoard();
      drawer.scrollIntoView({ block: "nearest" });
    }, options);
  }
  window.addEventListener("online", () => void loadBoard(), options);
  window.addEventListener("offline", () => void loadBoard(), options);
  scoreForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (scoreForm.hidden) return;
    if (!callsign.value.trim()) {
      callsign.value = "";
      callsign.reportValidity();
      return;
    }
    const finishedRun = run;
    let entry;
    try {
      entry = saveRunScore(finishedRun, callsign.value);
    } catch {
      saveStatus.hidden = false;
      saveStatus.textContent = "Could not save on this device. Check your browser’s storage settings and try again.";
      return;
    }
    if (!entry) return;
    scoreForm.hidden = find("reset").hidden = find("next").hidden = true;
    if (entry.score > 0 && navigator.onLine) void refreshScores(finishedRun.difficulty);
    brief.querySelector("[data-menu]").click();
  }, options);
  brief.addEventListener("click", event => {
    const choice = event.target.closest("button")?.dataset;
    if (choice?.sf3Difficulty) {
      difficulty = choice.sf3Difficulty;
      updateDifficulty();
    } else if (choice?.sf3Fighter) {
      fighter = choice.sf3Fighter;
      try { localStorage.setItem(fighterKey, fighter); } catch { /* Optional preference. */ }
      updateFighter();
    } else if (choice?.sf3Mode) {
      practice = choice.sf3Mode === "practice";
      updateMission();
    }
  }, options);
  carrier.addEventListener("change", updateMission, options);
  for (const button of soundButtons) {
    button.addEventListener("click", () => { audio.toggle(); updateSoundButtons(); }, options);
  }
  navigator.serviceWorker?.addEventListener("controllerchange", syncOfflineLabel, options);
  updateDifficulty();
  updateFighter();
  updateMission();
  updateSoundButtons();
  void prepare();

  return () => {
    disposed = true;
    document.body.classList.remove("sf3-active");
    hangar?.dispose();
    launchId++;
    events.abort();
    activeFlight?.();
    audio.dispose();
    immersive.destroy();
  };
}
