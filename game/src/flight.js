// Sunset Ring Run — flight model and missions: arcade physics, fuel and
// hull as the decisions in a sortie, and three missions with different goals.
// The world object supplies the ground, the strips, the rings, the balloons
// and the drop zones; this module owns the plane state S and the rules.
import * as THREE from 'three';
import CFG from './config.js';

// Is (x, z) on the strip, in the strip's own frame? The strip is a rectangle
// length along its heading, width across it, with a little margin.
function onStrip(strip, x, z) {
  const dx = x - strip.x;
  const dz = z - strip.z;
  const along = dx * Math.sin(strip.heading) + dz * Math.cos(strip.heading);
  const across = dx * Math.cos(strip.heading) - dz * Math.sin(strip.heading);
  return Math.abs(along) < strip.length / 2 && Math.abs(across) < strip.width / 2 + 4;
}

function stripAt(strips, x, z) {
  for (const s of strips) {
    if (onStrip(s, x, z)) return s;
  }
  return null;
}

export function createFlight(world, scene) {
  const heightAt = world.heightAt;
  const strips = world.airstrips;
  const rings = world.rings;
  const balloons = world.balloons;
  const dropZones = world.dropZones;
  const baseStrip = strips.find((s) => s.name === 'Base') || strips[0];

  const S = {
    pos: new THREE.Vector3(0, 1.2, 0),
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: CFG.fuelMax,
    hull: CFG.hullMax,
    onGround: true,
    crashed: false,
    crashReason: null,
    score: 0,
    ringsPassed: 0,
    cratesLeft: CFG.maxCrates,
    crates: [],
    mission: {
      id: 'rings',
      name: 'Ring Run',
      status: 'idle',
      timer: CFG.ringTimeLimit,
      target: CFG.ringCount,
      progress: 0,
      message: 'Fly through 12 rings in order!',
    },
  };

  let hopIndex = 0;
  const hopSequence = ['North', 'East', 'South'];
  let wasAirborne = false;

  function reset(missionId = 'rings') {
    // Start parked on the home strip, nose to the north, into the sunset.
    S.pos.set(baseStrip.x, heightAt(baseStrip.x, baseStrip.z) + 1.2, baseStrip.z);
    S.yaw = baseStrip.heading;
    S.pitch = 0;
    S.roll = 0;
    S.speed = 0;
    S.throttle = 0;
    S.fuel = CFG.fuelMax;
    S.hull = CFG.hullMax;
    S.onGround = true;
    S.crashed = false;
    S.crashReason = null;
    S.score = 0;
    S.ringsPassed = 0;
    S.cratesLeft = CFG.maxCrates;
    for (const c of S.crates) {
      if (c.mesh) scene.remove(c.mesh);
    }
    S.crates = [];
    for (const r of rings) r.passed = false;
    for (const b of balloons) b.active = true;
    for (const dz of dropZones) dz.hit = false;
    hopIndex = 0;
    wasAirborne = false;

    let missionName = 'Ring Run';
    let target = CFG.ringCount;
    let msg = 'Fly through 12 rings in order!';
    let timer = CFG.ringTimeLimit;
    if (missionId === 'hop') {
      missionName = 'Island Hop';
      target = 3;
      msg = 'Land gently on North, East, then South.';
      timer = 0;
    } else if (missionId === 'rescue') {
      missionName = 'Rescue Drop';
      target = 3;
      msg = 'Drop crates onto the three orange zones.';
      timer = 0;
    }
    S.mission = { id: missionId, name: missionName, status: 'idle', timer, target, progress: 0, message: msg };
  }

  function start() {
    if (S.mission.status === 'idle' || S.mission.status === 'failed') {
      S.mission.status = 'running';
    }
  }

  function crash(reason, events, aud) {
    S.crashed = true;
    S.crashReason = reason;
    S.hull = 0;
    events.push({ type: 'crash', reason });
    aud.thud();
  }

  function update(dt, input, audio) {
    const events = [];
    if (dt <= 0) return events;
    const act = input || { pitch: 0, roll: 0, throttleDelta: 0, action: false };
    const aud = audio || { chime() {}, thud() {}, click() {}, setEngine() {} };

    if (S.crashed) {
      aud.setEngine(0, 0);
      return events;
    }

    // Mission clock: Ring Run counts down, the others count up.
    if (S.mission.status === 'running') {
      if (S.mission.id === 'rings') {
        S.mission.timer -= dt;
        if (S.mission.timer <= 0) {
          S.mission.timer = 0;
          S.mission.status = 'failed';
          events.push({ type: 'timeout' });
          aud.thud();
        }
      } else {
        S.mission.timer += dt;
      }
    }

    // Throttle and fuel.
    if (act.throttleDelta) {
      S.throttle = THREE.MathUtils.clamp(S.throttle + act.throttleDelta * CFG.throttleRate * dt, 0, 1);
    }
    if (S.fuel > 0) {
      S.fuel = Math.max(0, S.fuel - (CFG.fuelBurnIdle + S.throttle * CFG.fuelBurnFull) * dt);
      if (S.fuel === 0) S.throttle = 0;
    } else {
      S.throttle = 0;
    }
    aud.setEngine(S.throttle, S.speed);

    // Speed chases throttle, with more drag on the ground.
    const targetSpeed = S.throttle * CFG.maxSpeed;
    const drag = S.onGround ? 20 : 2;
    S.speed = THREE.MathUtils.lerp(S.speed, targetSpeed, dt * (S.throttle > 0 ? 1.5 : drag * 0.1));
    S.speed = THREE.MathUtils.clamp(S.speed, 0, CFG.maxSpeed);

    // Forward vector from yaw and pitch.
    const fx = Math.sin(S.yaw) * Math.cos(S.pitch);
    const fy = Math.sin(S.pitch);
    const fz = -Math.cos(S.yaw) * Math.cos(S.pitch);
    const forward = new THREE.Vector3(fx, fy, fz);

    if (S.onGround) {
      // Taxi and takeoff roll: steer a little with roll, rotate the nose up
      // once fast, lift off at takeoff speed with the nose up.
      S.yaw += (act.roll || 0) * 0.3 * dt * Math.min(1, S.speed / 30);
      S.roll = THREE.MathUtils.lerp(S.roll, 0, dt * 5);
      if (S.speed > 20) {
        S.pitch = THREE.MathUtils.clamp(S.pitch + (act.pitch || 0) * CFG.pitchRate * dt, 0, 0.3);
      } else {
        S.pitch = THREE.MathUtils.lerp(S.pitch, 0, dt * 5);
      }
      const groundY = heightAt(S.pos.x, S.pos.z) + 1.2;
      S.pos.y = groundY;
      S.pos.addScaledVector(new THREE.Vector3(Math.sin(S.yaw), 0, -Math.cos(S.yaw)), S.speed * dt);
      if (S.speed >= CFG.takeoffSpeed && S.pitch > 0.05) {
        S.onGround = false;
        S.pitch = 0.12;
        wasAirborne = true;
        events.push({ type: 'takeoff' });
      }
      updateCrates(dt, events);
      return events;
    }

    // Airborne: pitch and roll, banked turns, stall sink. The bank chases
    // the commanded roll and eases back to level when the stick is
    // released, so the plane never stays banked on its own and a turn ends
    // with the wings level.
    const isStalling = S.speed < CFG.stallSpeed;
    const pitchRateEff = isStalling ? CFG.pitchRate * 0.2 : CFG.pitchRate;
    S.pitch = THREE.MathUtils.clamp(S.pitch + (act.pitch || 0) * pitchRateEff * dt, -1.1, 1.1);
    const targetRoll = THREE.MathUtils.clamp((act.roll || 0) * 1.2, -1.2, 1.2);
    S.roll = THREE.MathUtils.lerp(S.roll, targetRoll, Math.min(1, dt * 3));
    S.yaw += -S.roll * CFG.turnFactor * (S.speed / CFG.cruiseSpeed) * dt;
    S.pos.addScaledVector(forward, S.speed * dt);
    if (isStalling) {
      S.pos.y -= 9.8 * dt * (1 - S.speed / CFG.stallSpeed);
      S.pitch = Math.max(-1.1, S.pitch - 0.5 * dt);
    }

    const terrainH = heightAt(S.pos.x, S.pos.z);
    const groundLevel = terrainH + 1.2;
    const strip = stripAt(strips, S.pos.x, S.pos.z);

    // Water: the sea is a crash, not a landing.
    if (terrainH <= 0.01 && S.pos.y <= 1.2 && !strip) {
      crash('water', events, aud);
      return events;
    }

    // Ground contact, only on the transition from the air.
    if (S.pos.y <= groundLevel && wasAirborne) {
      const verticalSpeed = Math.abs(fy * S.speed);
      if (strip && verticalSpeed < CFG.landVsMax && S.speed < CFG.landSpeedMax) {
        S.pos.y = groundLevel;
        S.onGround = true;
        S.speed = 0;
        S.pitch = 0;
        S.roll = 0;
        wasAirborne = false;
        events.push({ type: 'landed', strip: strip.name });
        aud.chime();
        if (strip.name === 'Base') {
          S.fuel = CFG.fuelMax;
          S.hull = CFG.hullMax;
          events.push({ type: 'refuel' });
        }
        if (S.mission.id === 'hop' && S.mission.status === 'running') {
          if (strip.name === hopSequence[hopIndex]) {
            S.score += CFG.landPoints;
            hopIndex += 1;
            S.mission.progress = hopIndex;
            events.push({ type: 'stripLanded', strip: strip.name });
            if (hopIndex >= hopSequence.length) S.mission.status = 'completed';
          }
        }
      } else if (verticalSpeed < 8) {
        // A hard bounce: damage, and back into the air.
        const damage = Math.round(verticalSpeed * 4);
        S.hull = Math.max(0, S.hull - damage);
        S.pos.y = groundLevel + 3;
        S.pitch = 0.3;
        S.speed *= 0.7;
        events.push({ type: 'hardLanding', damage });
        aud.thud();
        if (S.hull <= 0) crash('terrain', events, aud);
      } else {
        S.pos.y = groundLevel;
        crash('terrain', events, aud);
        return events;
      }
    } else if (S.pos.y > groundLevel) {
      wasAirborne = true;
    }

    // Balloons are hazards: a hit costs hull and shoves the plane away.
    for (const b of balloons) {
      if (b.active && S.pos.distanceTo(b.pos) < b.radius + 2) {
        b.active = false;
        b.mesh.visible = false;
        S.hull = Math.max(0, S.hull - CFG.balloonDamage);
        events.push({ type: 'balloon', damage: CFG.balloonDamage });
        aud.thud();
        const pushDir = S.pos.clone().sub(b.pos).normalize();
        S.pos.addScaledVector(pushDir, 10);
        if (S.hull <= 0) crash('balloon', events, aud);
      }
    }

    // Ring Run: the next ring in order, passed by flying through it.
    if (S.mission.id === 'rings' && S.mission.status === 'running') {
      const nextRing = rings.find((r) => !r.passed);
      if (nextRing && S.pos.distanceTo(nextRing.pos) < nextRing.radius + 5) {
        nextRing.passed = true;
        S.ringsPassed += 1;
        S.mission.progress = S.ringsPassed;
        const pts = nextRing.golden ? CFG.goldenPoints : CFG.ringPoints;
        S.score += pts;
        S.mission.timer += CFG.ringTimeBonus;
        S.fuel = Math.min(CFG.fuelMax, S.fuel + CFG.ringRefuel);
        events.push({ type: 'ring', index: S.ringsPassed, golden: nextRing.golden });
        aud.chime();
        if (S.ringsPassed >= rings.length) S.mission.status = 'completed';
      }
    }

    // Rescue Drop: Space drops a crate with a parachute.
    if (act.action && S.mission.id === 'rescue' && S.mission.status === 'running' && S.cratesLeft > 0) {
      S.cratesLeft -= 1;
      const crateGroup = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.6, 1.6),
        new THREE.MeshStandardMaterial({ color: 0xc98a3d, roughness: 0.8 }),
      );
      crateGroup.add(box);
      const chute = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 1.6, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide }),
      );
      chute.position.y = 2.6;
      crateGroup.add(chute);
      crateGroup.position.copy(S.pos);
      scene.add(crateGroup);
      S.crates.push({
        pos: S.pos.clone(),
        vel: forward.clone().multiplyScalar(S.speed * 0.5).add(new THREE.Vector3(0, -2, 0)),
        landed: false,
        scored: false,
        mesh: crateGroup,
      });
      events.push({ type: 'drop' });
      aud.click();
    }

    updateCrates(dt, events);

    if (!S.crashed) {
      S.pos.y = Math.max(S.pos.y, heightAt(S.pos.x, S.pos.z) + 1.2);
    }
    return events;
  }

  // Falling crates: drag slows the fall, then score by distance to the
  // nearest unhit zone.
  function updateCrates(dt, events) {
    for (const crate of S.crates) {
      if (crate.landed) continue;
      crate.vel.y -= 9.8 * dt;
      crate.vel.multiplyScalar(Math.pow(0.95, dt * 60));
      crate.pos.addScaledVector(crate.vel, dt);
      crate.mesh.position.copy(crate.pos);
      const cTerrainH = heightAt(crate.pos.x, crate.pos.z);
      if (crate.pos.y <= cTerrainH + 0.8) {
        crate.pos.y = cTerrainH + 0.8;
        crate.mesh.position.copy(crate.pos);
        crate.landed = true;
        let bestDz = null;
        let minD = Infinity;
        for (const dz of dropZones) {
          if (dz.hit) continue;
          const d = Math.hypot(crate.pos.x - dz.pos.x, crate.pos.z - dz.pos.z);
          if (d < minD) {
            minD = d;
            bestDz = dz;
          }
        }
        let pts = CFG.dropPointsMiss;
        if (bestDz && minD <= bestDz.radius) {
          bestDz.hit = true;
          pts = CFG.dropPointsNear;
        } else if (bestDz && minD <= bestDz.radius * 2) {
          bestDz.hit = true;
          pts = CFG.dropPointsFar;
        }
        S.score += pts;
        crate.scored = true;
        events.push({ type: 'dropScored', points: pts, distance: Math.round(minD) });
        if (S.mission.id === 'rescue' && S.mission.status === 'running') {
          const hitCount = dropZones.filter((dz) => dz.hit).length;
          S.mission.progress = hitCount;
          if (hitCount >= 3) {
            S.mission.status = 'completed';
          } else if (S.cratesLeft === 0 && S.crates.every((c) => c.landed) && hitCount < 2) {
            S.mission.status = 'failed';
          }
        }
      }
    }
  }

  reset('rings');

  return { S, reset, start, update };
}
