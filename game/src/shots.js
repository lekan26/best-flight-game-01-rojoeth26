// Sunset Ring Run — screenshot staging: deterministic poses behind
// ?shot=cover|takeoff|ring|landing. Each pose plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple
// autopilot, so the frame is what a short game really looks like and the
// same seed always gives the same frame.
import CFG from './config.js';

const STEP = 1 / 60;

// Steer toward a point: bank into the heading error, pitch gently toward
// the target altitude with a proportional-derivative hold so the plane
// levels off instead of porpoising, hold the target speed with the
// throttle, and climb over any ground rising ahead of the plane.
function flyToward(flight, world, target, speedTarget) {
  const S = flight.S;
  const dx = target.x - S.pos.x;
  const dz = target.z - S.pos.z;
  const dy = target.y - S.pos.y;
  const desiredYaw = Math.atan2(dx, -dz);
  let yawErr = desiredYaw - S.yaw;
  while (yawErr > Math.PI) yawErr -= Math.PI * 2;
  while (yawErr < -Math.PI) yawErr += Math.PI * 2;
  const rollInput = Math.max(-1, Math.min(1, -yawErr * 1.5));
  let pitchInput = Math.max(-0.4, Math.min(0.4, dy * 0.008 - S.pitch * 1.5));
  // Terrain lookahead: climb if the ground 120 m ahead is close below.
  const fx = Math.sin(S.yaw) * Math.cos(S.pitch);
  const fz = -Math.cos(S.yaw) * Math.cos(S.pitch);
  const aheadH = world.heightAt(S.pos.x + fx * 120, S.pos.z + fz * 120);
  if (aheadH + 20 > S.pos.y) pitchInput = Math.max(pitchInput, 0.4);
  // Slow down for a big heading change: a slower plane turns tighter, so
  // it can make the sharp turn onto the next leg instead of overshooting
  // the ring and circling it.
  let speedGoal = speedTarget;
  if (Math.abs(yawErr) > 1.2) speedGoal = Math.min(speedGoal, 22);
  else if (Math.abs(yawErr) > 0.6) speedGoal = Math.min(speedGoal, 30);
  const throttleDelta = S.speed < speedGoal ? 1 : -1;
  return { pitch: pitchInput, roll: rollInput, throttleDelta, action: false };
}

// Aim at a point on the ring's approach line, 60 m ahead of the plane's
// own projection onto that line: the plane converges onto the line and
// flies straight through the ring, instead of chasing a fixed point and
// cutting the corner wide of the hole.
function aimPoint(ring, S) {
  const ax = ring.approach.x;
  const az = ring.approach.z;
  const rx = S.pos.x - ring.pos.x;
  const rz = S.pos.z - ring.pos.z;
  const along = rx * ax + rz * az;
  const targetAlong = along + 60;
  return {
    x: ring.pos.x + ax * targetAlong,
    y: ring.pos.y,
    z: ring.pos.z + az * targetAlong,
  };
}

function stepFlight(flight, input, steps) {
  for (let i = 0; i < steps; i++) {
    flight.update(STEP, input, null);
  }
}

export function stageShot(name, game) {
  const { flight, world } = game;
  const S = flight.S;
  const heightAt = world.heightAt;

  if (name === 'takeoff') {
    // Roll down the home strip and lift off into the sunset.
    flight.reset('rings');
    flight.start();
    for (let i = 0; i < 60 * 8; i++) {
      const input = S.onGround
        ? { pitch: S.speed > 20 ? 1 : 0, roll: 0, throttleDelta: 1, action: false }
        : { pitch: 0.25, roll: 0, throttleDelta: 0, action: false };
      flight.update(STEP, input, null);
      // Stop just after lift-off, while the strip is still in frame below.
      if (!S.onGround && S.pos.y > heightAt(S.pos.x, S.pos.z) + 5) break;
    }
    return { screen: 'play' };
  }

  if (name === 'ring') {
    // Lined up on ring 2, about to fly through it: the plane sits 70 m
    // back along the ring's approach direction, so the ring is face-on.
    flight.reset('rings');
    flight.start();
    const ring = world.rings[1];
    const a = ring.approach;
    S.pos.set(ring.pos.x - a.x * 70, ring.pos.y, ring.pos.z - a.z * 70);
    S.yaw = Math.atan2(a.x, -a.z);
    S.pitch = 0;
    S.roll = 0;
    S.speed = 55;
    S.throttle = 0.6;
    S.onGround = false;
    world.rings[0].passed = true;
    S.ringsPassed = 1;
    S.mission.progress = 1;
    for (let i = 0; i < 90; i++) {
      const input = flyToward(flight, world, aimPoint(ring, S), 55);
      flight.update(STEP, input, null);
      if (world.rings[1].passed) break;
    }
    return { screen: 'play' };
  }

  if (name === 'landing') {
    // Final approach to the North strip: low, slow, gear down, the dark
    // strip ahead on its flat shelf. Close enough that the strip fills the
    // lower frame, high enough to see over the pad's fade slope.
    flight.reset('hop');
    flight.start();
    const strip = world.airstrips.find((s) => s.name === 'North');
    // The strip's heading is the yaw a plane has on it, so its forward is
    // (sin h, -cos h): the approach starts that far behind the strip, and
    // the plane flies toward it.
    const fwdX = Math.sin(strip.heading);
    const fwdZ = -Math.cos(strip.heading);
    S.pos.set(strip.x - fwdX * 60, heightAt(strip.x, strip.z) + 20, strip.z - fwdZ * 60);
    S.yaw = strip.heading;
    S.pitch = -0.05;
    S.roll = 0;
    S.speed = 28;
    S.throttle = 0.35;
    S.onGround = false;
    stepFlight(flight, { pitch: -0.05, roll: 0, throttleDelta: 0, action: false }, 60);
    return { screen: 'play' };
  }

  // Cover: take off and chase the course to the golden ring 3, until it
  // fills the frame ahead. Rings 0-2 turn green on the way, so the frame
  // shows real progress, not a posed first second.
  flight.reset('rings');
  flight.start();
  for (let i = 0; i < 60 * 75; i++) {
    const ring = world.rings.find((r) => !r.passed);
    if (!ring) break;
    const input = flyToward(flight, world, aimPoint(ring, S), 50);
    flight.update(STEP, input, null);
    if (S.crashed) break;
    // Once three rings are banked, stop when the golden ring 3 fills the
    // frame ahead (the next unpassed ring, re-fetched after the update).
    if (S.ringsPassed >= 3) {
      const next = world.rings.find((r) => !r.passed);
      if (!next) break;
      if (S.pos.distanceTo(next.pos) < 60) break;
    }
  }
  return { screen: 'play' };
}
