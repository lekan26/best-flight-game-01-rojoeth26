// Sunset Ring Run — wiring and game loop: builds the world, the plane and
// the flight model, runs the frame loop, and turns flight events into HUD
// banners, crash tumbles and end screens. ?shot=cover|takeoff|ring|landing
// stages a deterministic pose for screenshots instead of the title screen.
import * as THREE from 'three';
import CFG from './config.js';
import mulberry32 from './rng.js';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import { buildWorld } from './world.js';
import { buildPlane, updatePlane } from './plane.js';
import { createFlight } from './flight.js';
import { createView } from './view.js';
import { HUD } from './hud.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');

const view = createView(canvas);
const world = buildWorld(view.scene, mulberry32(CFG.seed));
const plane = buildPlane();
view.scene.add(plane.group);
view.scene.add(plane.contrail);
const flight = createFlight(world, view.scene);
const audio = new AudioSys();
const input = new Input();
const S = flight.S;

let state = 'title'; // title | playing | paused | crashing | over | shot
let crashT = 0;
let endShown = false;
let frames = 0;

const HOP_ORDER = ['North', 'East', 'South'];

const hud = new HUD({
  onSelectMission: (id) => {
    audio.ensure();
    audio.click();
    startMission(id);
  },
  onAction: (action) => {
    audio.ensure();
    if (action === 'resume' && state === 'paused') {
      state = 'playing';
      hud.hidePause();
    } else if (action === 'restart') {
      startMission(S.mission.id);
    } else if (action === 'title') {
      state = 'title';
      hud.showTitle();
      flight.reset('rings');
    }
  },
});

function startMission(id) {
  endShown = false;
  flight.reset(id);
  flight.start();
  state = 'playing';
  hud.showGame();
  hud.banner(S.mission.name, S.mission.message);
}

// The next objective, for the HUD arrow: the next ring, the next strip, or
// the nearest unhit drop zone, with its bearing and distance.
function nextTarget() {
  if (S.mission.id === 'rings') {
    const ring = world.rings.find((r) => !r.passed);
    if (!ring) return null;
    const dx = ring.pos.x - S.pos.x;
    const dz = ring.pos.z - S.pos.z;
    return { bearing: Math.atan2(dx, -dz), distance: Math.hypot(dx, dz), label: ring.golden ? 'GOLD RING' : 'RING' };
  }
  if (S.mission.id === 'hop') {
    const name = HOP_ORDER[S.mission.progress];
    if (!name) return null;
    const strip = world.airstrips.find((s) => s.name === name);
    if (!strip) return null;
    const dx = strip.x - S.pos.x;
    const dz = strip.z - S.pos.z;
    return { bearing: Math.atan2(dx, -dz), distance: Math.hypot(dx, dz), label: name.toUpperCase() + ' STRIP' };
  }
  const dz = world.dropZones.find((d) => !d.hit);
  if (!dz) return null;
  const dx = dz.pos.x - S.pos.x;
  const dzz = dz.pos.z - S.pos.z;
  return { bearing: Math.atan2(dx, -dzz), distance: Math.hypot(dx, dzz), label: 'DROP ZONE' };
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'ring') {
      const ring = world.rings[e.index - 1];
      if (ring) {
        ring.mesh.material.color.set(0x39d353);
        ring.mesh.material.emissive.set(0x39d353);
      }
      hud.banner(e.golden ? 'GOLDEN RING!' : 'RING ' + e.index + '!', '+' + (e.golden ? CFG.goldenPoints : CFG.ringPoints) + ' points · +' + CFG.ringTimeBonus + 's · +fuel');
    } else if (e.type === 'landed') {
      hud.banner('Touchdown', e.strip + ' strip');
    } else if (e.type === 'stripLanded') {
      hud.banner('Gentle landing!', e.strip + ' · +' + CFG.landPoints);
    } else if (e.type === 'hardLanding') {
      hud.banner('Hard landing!', 'Hull -' + e.damage);
    } else if (e.type === 'balloon') {
      hud.banner('Balloon!', 'Hull -' + e.damage);
    } else if (e.type === 'drop') {
      hud.banner('Crate away!', 'Watch where it lands');
    } else if (e.type === 'dropScored') {
      hud.banner('+' + e.points, 'Crate landed ' + e.distance + 'm from the zone');
    } else if (e.type === 'refuel') {
      hud.banner('Refuelled', 'Fuel and hull topped up');
    } else if (e.type === 'takeoff') {
      hud.banner('Airborne!', 'Eyes on the next ring');
    } else if (e.type === 'timeout') {
      hud.banner('Time up!', 'The Ring Run clock ran out');
    } else if (e.type === 'crash') {
      startCrash(e.reason);
    }
  }
}

function startCrash(reason) {
  if (state === 'crashing' || state === 'over') return;
  state = 'crashing';
  crashT = 0;
  S.crashReason = reason;
}

function crashTitle(reason) {
  if (reason === 'water') return 'Ditched in the sea';
  if (reason === 'balloon') return 'Balloon strike';
  return 'Crashed';
}

function endLinesFor() {
  if (S.mission.status === 'completed') {
    return ['Mission complete — ' + S.mission.name + ' flown and done.'];
  }
  if (S.mission.status === 'failed') {
    return ['Mission failed — ' + S.mission.message];
  }
  if (S.crashReason === 'water') return ['The sea is not a runway.'];
  if (S.crashReason === 'balloon') return ['A balloon took the plane down.'];
  return ['The plane met the ground the hard way.'];
}

function maybeEndMission() {
  if (endShown) return;
  if (S.mission.status === 'completed' || S.mission.status === 'failed') {
    endShown = true;
    state = 'over';
    const title = S.mission.status === 'completed' ? 'Mission complete!' : 'Mission failed';
    hud.showEnd(title, endLinesFor(), S.score);
  }
}

const timer = new THREE.Timer();

function loop(timestamp) {
  // THREE.Timer only advances when update() is called: getDelta() and
  // getElapsed() just read the stored values, so a loop that never calls
  // update() runs with dt 0 and the game stands still.
  timer.update(timestamp);
  const dt = Math.min(0.05, timer.getDelta());
  const t = timer.getElapsed();

  if (state === 'playing') {
    if (input.takePause()) {
      state = 'paused';
      hud.showPause();
    } else if (input.takeRestart()) {
      startMission(S.mission.id);
    } else {
      if (input.takeMute()) audio.setMuted(!audio.muted);
      const events = flight.update(dt, input.read(), audio);
      handleEvents(events);
      maybeEndMission();
    }
  } else if (state === 'paused') {
    if (input.takePause()) {
      state = 'playing';
      hud.hidePause();
    } else if (input.takeRestart()) {
      startMission(S.mission.id);
    }
  } else if (state === 'title') {
    const digit = input.takeDigit();
    if (digit === 'Digit1') startMission('rings');
    else if (digit === 'Digit2') startMission('hop');
    else if (digit === 'Digit3') startMission('rescue');
  } else if (state === 'over') {
    if (input.takeRestart()) startMission(S.mission.id);
  } else if (state === 'crashing') {
    crashT += dt;
    S.pos.y = Math.max(world.heightAt(S.pos.x, S.pos.z) + 1, S.pos.y - 14 * dt);
    if (crashT > 1.4) {
      state = 'over';
      hud.showEnd(crashTitle(S.crashReason), endLinesFor(), S.score);
    }
  }

  world.update(dt, t);
  updatePlane(plane, S, dt);
  view.render(S, plane.group, world, dt, t);
  if (state === 'crashing') {
    // Tumble after the camera pass, so the render does not overwrite it.
    plane.group.rotateZ(6 * dt);
    plane.group.rotateX(2 * dt);
  }
  if (state === 'playing' || state === 'shot' || state === 'crashing') {
    hud.update(S, nextTarget());
  }

  frames += 1;
  if (frames === 3) {
    document.title = shotMode ? 'SHOT_READY' : 'GAME_READY';
  }
  requestAnimationFrame(loop);
}

// Screenshot mode: stage the pose, freeze the plane, keep the world alive.
if (shotMode) {
  stageShot(shotMode, { flight, world });
  state = 'shot';
  hud.showGame();
  hud.update(S, nextTarget());
}

window.addEventListener('resize', () => view.resize());
window.addEventListener('error', (event) => {
  document.title = 'GAME_ERROR: ' + event.message;
});
window.__game = { flight, world, S, view, plane, hud, input, get frames() { return frames; }, get state() { return state; } };
window.__captureShot = () => {
  view.render(S, plane.group, world, 0.016, timer.getElapsed());
  return canvas.toDataURL('image/jpeg', 0.85);
};
window.__stageShot = (name) => {
  stageShot(name, { flight, world });
  state = 'shot';
  hud.showGame();
};

requestAnimationFrame(loop);
