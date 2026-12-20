const PREF = "miniGames.starfighter3D.sound";
// Render short mono effects locally, once per cue. A layered explosion then
// costs the same number of live sources as a single targeting beep.
const RATE = 24000;
const tone = (shape, from, to, seconds, level, delay = 0, rise = .005) =>
  ({ shape, from, to, seconds, level, delay, rise });
const hum = (...args) => tone("sine", ...args);
const ring = (...args) => tone("triangle", ...args);
const rasp = (...args) => tone("pulse", ...args);
const air = (...args) => tone("band", ...args);
const rumble = (...args) => tone("low", ...args);

const CUES = {
  // Energy core, muzzle transient and a quieter detuned tail.
  laser: [rasp(940, 218, .115, .135), ring(1540, 415, .083, .075, .005), air(4200, 780, .13, .23),
    hum(510, 152, .18, .085, .016)],
  jediLaser: [hum(1330, 378, .151, .18), ring(1940, 562, .103, .08, .006),
    air(3700, 1230, .09, .12), hum(825, 297, .19, .054, .022)],
  falconLaser: [rasp(560, 132, .155, .17), air(3600, 600, .16, .19), hum(210, 69, .23, .21),
    ring(725, 183, .14, .17, .042), air(2750, 365, .16, .18, .042)],
  hostile: [rasp(515, 126, .17, .135), ring(652, 176, .13, .085, .009), air(2400, 580, .125, .16)],
  allied: [ring(835, 246, .15, .13), hum(1140, 330, .105, .075, .009), air(3100, 790, .12, .15)],
  rifle: [rasp(1210, 480, .072, .115), air(4100, 955, .109, .22), ring(735, 310, .085, .064, .066)],
  armor: [air(4600, 1350, .135, .33), ring(1180, 750, .087, .10),
    hum(740, 223, .13, .13, .009), hum(186, 95, .11, .12)],
  turret: [hum(186, 48, .43, .24), air(3600, 440, .37, .4), ring(904, 190, .22, .12, .027),
    rumble(1700, 160, .56, .5, .048)],
  fighterDown: [hum(158, 42, .52, .27), air(3650, 255, .53, .49), rumble(2400, 110, .79, .62, .024),
    ring(510, 74, .33, .105, .055), air(1930, 380, .45, .28, .133)],
  shield: [ring(326, 80, .28, .225), hum(740, 182, .225, .12), air(3200, 420, .238, .37),
    hum(467, 216, .28, .09, .053), air(2400, 660, .1, .19, .108)],
  shieldDown: [ring(390, 288, .19, .20), ring(280, 145, .39, .21, .145), hum(218, 56, .58, .21),
    air(3800, 380, .31, .41), air(2240, 175, .17, .32, .138), ring(810, 111, .28, .08, .192)],
  scrape: [hum(139, 45, .34, .22), air(1550, 360, .45, .4), rasp(178, 82, .34, .114),
    air(3800, 1250, .119, .31, .052), air(1950, 530, .17, .28, .172)],

  track: [hum(670, 705, .052, .094), hum(1340, 1410, .042, .025)],
  lock: [hum(620, 620, .103, .15), ring(930, 930, .225, .17, .078), hum(1395, 1395, .22, .06, .084)],
  torpedo: [hum(171, 41, .43, .28), air(2900, 530, .145, .4), air(310, 2450, .54, .39, .024, .18),
    ring(298, 862, .49, .14, .045, .12), hum(910, 355, .41, .10, .303)],
  torpedoImpact: [hum(142, 30, .92, .31), air(4200, 310, .52, .49), rumble(3100, 110, 1.15, .68),
    ring(261, 53, .62, .18, .045), air(2100, 230, .68, .42, .159), hum(95, 37, .63, .18, .204)],
  missileMiss: [hum(174, 68, .25, .15), air(1640, 310, .29, .3), ring(510, 233, .21, .075, .04)],
  flyby: [air(570, 2400, .23, .36, 0, .17), rasp(332, 119, .412, .114, .036, .13),
    air(2150, 285, .54, .42, .152, .04), hum(210, 62, .51, .18, .106, .097)],
  warp: [air(720, 3260, .159, .37, 0, .084), hum(395, 108, .23, .16, .042),
    hum(149, 42, .35, .23, .082), air(3200, 380, .31, .33, .09)],
  controlApproach: [ring(52, 146, 1.12, .21, 0, .89), hum(105, 304, 1.04, .115, 0, .88),
    air(185, 2450, 1.09, .4, 0, .93), rumble(320, 1300, 1.08, .36, 0, .81)],
  bossWarp: [air(160, 2600, .42, .44, 0, .153), hum(150, 32, 1.08, .34, .161),
    air(4300, 480, .48, .46, .168), rumble(2700, 115, 1.28, .65, .18), ring(269, 56, .83, .18, .21)],
  hyper: [air(225, 3400, 1.86, .45, 0, 1.68), ring(63, 185, 1.84, .18, 0, 1.58),
    hum(128, 382, 1.85, .115, 0, 1.65), air(840, 4200, 1.24, .19, .58, 1.13)],
  hyperExit: [hum(179, 42, .58, .31), air(4500, 275, .47, .49), rumble(2700, 125, .79, .58),
    ring(419, 101, .42, .13, .025), air(1630, 310, .55, .22, .124)],
  charge: [ring(126, 475, .58, .135, 0, .43), air(420, 2100, .55, .21, 0, .41),
    hum(249, 936, .57, .072, 0, .46)],
  cannon: [hum(143, 34, .58, .32), air(3700, 270, .39, .48), rumble(2140, 180, .71, .61),
    rasp(318, 81, .34, .15, .012), air(1760, 320, .61, .26, .12)],
  artillery: [hum(137, 35, .61, .23), air(2380, 340, .35, .38), rumble(1200, 120, .74, .48),
    ring(234, 67, .38, .12, .016), air(1150, 250, .41, .26, .156)],
  artilleryImpact: [hum(103, 29, .54, .21), rumble(1830, 142, .68, .52), air(2670, 290, .32, .39),
    ring(660, 218, .25, .085, .017)],
  servo: [rasp(76, 139, .34, .075, 0, .105), air(510, 1370, .34, .27, 0, .104),
    ring(228, 372, .27, .059, .037, .105), air(1620, 570, .17, .18, .194)],
  step: [hum(141, 41, .48, .28), air(2400, 310, .32, .36), ring(470, 154, .16, .13),
    rumble(1050, 123, .64, .48, .012), ring(623, 365, .14, .09, .065)],
  snap: [hum(180, 65, .31, .2), air(570, 2750, .33, .32, 0, .19),
    ring(290, 727, .28, .088, 0, .18), air(2150, 315, .38, .27, .241)],
  reverseSpin: [air(390, 1940, .56, .32, 0, .315), hum(93, 224, .51, .13, 0, .27),
    hum(155, 58, .35, .19, .49), air(2100, 310, .78, .36, .55, .19),
    ring(65, 188, .64, .15, .65, .433), rumble(1390, 230, .42, .31, 1.09)],
  halfLoop: [air(460, 1930, .62, .34, 0, .38), ring(100, 265, .58, .13, .1, .29),
    air(1680, 340, .52, .33, .57), hum(298, 79, .44, .14, .59)],
  jediBoost: [hum(245, 935, .365, .087, 0, .108), air(610, 2300, .41, .24, 0, .132)],
  rebelBoost: [rasp(106, 295, .33, .10, 0, .089), air(490, 1970, .43, .32, 0, .105), hum(141, 60, .27, .14)],
  falconBoost: [hum(131, 37, .55, .23), ring(71, 215, .63, .135, 0, .21),
    rumble(560, 1880, .57, .43, 0, .133), air(1490, 270, .47, .26, .21)],
  breakup: [hum(162, 38, .48, .23), air(3150, 250, .395, .42), rumble(2200, 115, .697, .56),
    ring(405, 95, .24, .11, .032), air(2400, 250, .37, .29, .117)],
  wreck: [hum(154, 34, .79, .32), air(3950, 330, .55, .45), rumble(2440, 121, 1.08, .61),
    ring(530, 63, .62, .14, .038), air(1640, 470, .44, .34, .26), hum(172, 49, .58, .17, .28)],
  // The wide view opens on tearing metal; the shock front arrives .7 s later.
  station: [rasp(63, 206, .79, .14, 0, .61), air(210, 1860, .8, .36, 0, .65),
    air(4350, 215, .74, .58, .69), hum(153, 26, 1.6, .36, .7),
    rumble(3600, 120, 1.86, .75, .7), ring(243, 45, 1.32, .18, .72),
    air(1720, 190, 1.24, .4, .93), hum(93, 33, 1.26, .22, 1.05)],
  clear: [ring(494, 494, .32, .124), ring(659, 659, .37, .138, .13), ring(880, 880, .72, .131, .28),
    hum(330, 330, .77, .076, .28), hum(1320, 1320, .55, .052, .29)]
};

function synthesize(context, parts) {
  const length = Math.ceil(RATE * Math.max(...parts.map(p => p.delay + p.seconds)));
  const buffer = context.createBuffer(1, length, RATE);
  const samples = buffer.getChannelData(0);
  let seed = 48271;
  for (const { shape, from, to, seconds, level, delay, rise } of parts) {
    const start = Math.round(delay * RATE), count = Math.round(seconds * RATE);
    const attack = Math.round(rise * RATE);
    const noisy = shape === "band" || shape === "low";
    // Multiplicative sweeps: no per-sample pow/exp or live filter per layer.
    const ratio = (to / from) ** (1 / count);
    const decay = .018 ** (1 / (count - attack));
    let pitch = from / RATE, phase = 0, amp = 0, low = 0, body = 0;
    for (let i = 0; i < count; i++) {
      amp = i < attack ? level * i / attack : amp * decay;
      let wave;
      if (noisy) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        const k = pitch * 5;
        low += k * (seed / 2147483648 - low);
        body += k * .32 * (low - body);
        wave = shape === "band" ? low - body : low;
      } else {
        phase += pitch;
        if (phase >= 1) phase--;
        const tri = 1 - 4 * Math.abs(phase - .5);
        // Rounded pulse and sine shapes keep the bright layers off harsh square edges.
        wave = shape === "triangle" ? tri : shape === "pulse"
          ? tri * (2.4 - 1.5 * Math.abs(tri)) : tri * (1.5 - .5 * tri * tri);
      }
      samples[start + i] += wave * amp * Math.min(1, (count - i) / 96);
      pitch *= ratio;
    }
  }
  // Roll off only coincident peaks; leave quiet details and warning tones alone.
  for (let i = 0; i < length; i++) {
    const excess = Math.abs(samples[i]) - .7;
    if (excess > 0) samples[i] = Math.sign(samples[i]) * (.7 + excess / (1 + 4 * excess));
  }
  return buffer;
}

const ENGINES = {
  jedi: { pitch: 139, lift: 113, volume: .037, thrust: .103, harmonics: [0, 1, .15, .23, .04, .12] },
  rebel: { pitch: 86, lift: 81, volume: .054, thrust: .15, harmonics: [0, .85, .46, .33, .12, .21, .08, .11] },
  falcon: { pitch: 48, lift: 47, volume: .069, thrust: .19, harmonics: [0, 1, .6, .58, .34, .13, .28, .12, .09] }
};
const SPACING = { hostile: .095, allied: .14, armor: .05, breakup: .115, artillery: .20, artilleryImpact: .22,
  servo: .16, step: .10, charge: .32, warp: .19, cannon: .15, rifle: .24, flyby: .68, track: .084,
  jediBoost: .48, rebelBoost: .48, falconBoost: .7 };
const RANGE = { warp: [220, 1100], controlApproach: [320, 1500], bossWarp: [320, 1500], step: [100, 440], servo: [70, 330],
  artillery: [180, 880], artilleryImpact: [165, 800], breakup: [230, 1100], torpedoImpact: [250, 1050],
  rifle: [55, 240], flyby: [47, 118] };
const BACKGROUND = new Set(["rifle", "servo", "artillery", "artilleryImpact", "breakup", "allied", "step"]);
const VARY = new Set([...BACKGROUND, "laser", "jediLaser", "falconLaser", "hostile", "armor", "fighterDown", "warp", "cannon"]);

export function createFlightAudio(host = globalThis) {
  let enabled = true, active = false, disposed = false;
  try { enabled = host.localStorage?.getItem(PREF) !== "off"; } catch { /* Browser storage is optional. */ }
  let context, master, noise, engine, wind, position, right;
  let currentEngine, wasBoosting = false, variation = 0;
  const voices = new Set(), recent = new Map(), buffers = new Map();

  function loopBus(source, filter) {
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    return { source, filter, gain, level: 0, pitch: source.frequency?.value };
  }

  function unlock() {
    if (!enabled || disposed) return;
    const Audio = host.AudioContext || host.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = .57;
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -15;
        limiter.ratio.value = 5;
        master.connect(limiter);
        limiter.connect(context.destination);
        noise = context.createBuffer(1, Math.floor(context.sampleRate * 2), context.sampleRate);
        const data = noise.getChannelData(0);
        let seed = 48271;
        for (let i = 0; i < data.length; i++) {
          seed = (seed * 16807) % 2147483647;
          data[i] = seed / 1073741824 - 1;
        }
        const hum = context.createOscillator(), engineFilter = context.createBiquadFilter();
        hum.type = "sawtooth";
        hum.frequency.value = 46;
        engineFilter.type = "lowpass";
        engineFilter.frequency.value = 245;
        engine = loopBus(hum, engineFilter);
        const air = context.createBufferSource(), airFilter = context.createBiquadFilter();
        air.buffer = noise;
        air.loop = true;
        airFilter.type = "bandpass";
        airFilter.frequency.value = 520;
        wind = loopBus(air, airFilter);
      }
      if (context.state !== "running") void context.resume().catch(() => {});
    } catch {
      // Audio must never prevent the flight from launching.
    }
  }

  function setLoop(bus, level, pitch) {
    if (!bus) return;
    const now = context.currentTime;
    if (level !== bus.level) {
      bus.level = level;
      bus.gain.gain.setTargetAtTime(level, now, level === 0 ? .035 : .09);
    }
    if (pitch !== undefined && pitch !== bus.pitch) {
      bus.pitch = pitch;
      bus.source.frequency?.setTargetAtTime(pitch, now, .08);
      bus.filter.frequency.setTargetAtTime(bus === wind ? pitch : pitch * 5, now, .10);
    }
  }

  function stop() {
    active = false;
    setLoop(engine, 0);
    setLoop(wind, 0);
    wasBoosting = false;
    for (const {source, release} of voices) {
      source.stop();
      release();
    }
    recent.clear();
  }

  function play(name, from, intensity = 1, rate = 1) {
    const parts = CUES[name];
    if (!active || !enabled || context?.state !== "running" || !parts) return false;
    // Keep busier scenes from crowding out the player's weapons and warnings.
    const limit = BACKGROUND.has(name) ? 9 : from && name !== "torpedoImpact" ? 12 : name === "track" ? 14 : 18;
    if (voices.size >= limit) return false;
    let pan = 0, level = intensity;
    if (from && position) {
      const dx = from.x - position[0], dy = from.y - position[1], dz = from.z - position[2];
      const distance = Math.hypot(dx, dy, dz);
      const [near, far] = RANGE[name] || [140, 720];
      if (distance >= far) return false;
      level *= .73 * (1 - Math.max(0, distance - near) / (far - near)) ** 2;
      pan = Math.max(-.82, Math.min(.82, (dx * right[0] + dy * right[1] + dz * right[2]) / Math.max(1, distance)));
    }
    if (level < .015) return false;
    const now = context.currentTime;
    if (now - (recent.get(name) ?? -Infinity) < (SPACING[name] || 0)) return false;
    recent.set(name, now);
    if (!buffers.has(name)) buffers.set(name, synthesize(context, parts));
    const source = context.createBufferSource();
    source.buffer = buffers.get(name);
    if (VARY.has(name)) {
      // Don't touch the game's random stream when sound is on.
      variation = (variation + .618034) % 1;
      rate *= .956 + variation * .088;
    }
    source.playbackRate.value = rate;
    const mix = context.createGain();
    mix.gain.value = level;
    source.connect(mix);
    const panner = from && context.createStereoPanner?.();
    if (panner) {
      panner.pan.value = pan;
      mix.connect(panner);
      panner.connect(master);
    } else mix.connect(master);
    const voice = { source, release };
    function release() {
      voices.delete(voice);
      source.onended = null;
      source.disconnect();
      mix.disconnect();
      panner?.disconnect();
    }
    source.onended = release;
    voices.add(voice);
    source.start();
    return true;
  }

  function flight({ fighter = "jedi", boosting = false, speed = 0, thrust = 0, snowy = false, trench = 0, flying = true } = {}) {
    if (!engine || !wind) return;
    const live = enabled && active && flying;
    const profile = ENGINES[fighter] ?? ENGINES.jedi;
    if (live && profile !== currentEngine) {
      const partials = new Float32Array(profile.harmonics);
      engine.source.setPeriodicWave(context.createPeriodicWave(new Float32Array(partials.length), partials));
      currentEngine = profile;
    }
    if (live && boosting && !wasBoosting) play(fighter + "Boost");
    wasBoosting = live && boosting;
    // Quantize automation so a steady heading schedules no new audio work.
    const power = Math.round(Math.max(0, Math.min(1, thrust)) * 20) / 20;
    const rpm = profile.pitch + power * profile.lift;
    setLoop(engine, live ? profile.volume + profile.thrust * power : 0, rpm);
    const rush = Math.round(Math.min(1, trench * speed / 135) * 16) / 16;
    const airLevel = (snowy ? .072 : 0) + power * .09 + rush * .17;
    setLoop(wind, live ? airLevel : 0, 440 + 480 * power + 740 * rush);
  }

  return {
    get enabled() { return enabled; },
    toggle() {
      enabled = !enabled;
      try { host.localStorage?.setItem(PREF, enabled ? "on" : "off"); } catch { /* Keep the choice for this visit. */ }
      if (enabled) unlock();
      else {
        const wasActive = active;
        stop();
        active = wasActive;
      }
    },
    unlock,
    start() { active = true; unlock(); },
    stop,
    play,
    listen(camera) {
      position ??= [0, 0, 0];
      right ??= [1, 0, 0];
      position[0] = camera.position.x; position[1] = camera.position.y; position[2] = camera.position.z;
      const basis = camera.matrixWorld.elements;
      right[0] = basis[0]; right[1] = basis[1]; right[2] = basis[2];
    },
    flight,
    dispose() {
      buffers.clear();
      stop();
      disposed = true;
      if (context && context.state !== "closed") void context.close().catch(() => {});
    }
  };
}
