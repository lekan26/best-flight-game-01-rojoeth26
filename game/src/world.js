// Sunset Ring Run — the world: one low-poly island archipelago at sunset.
// The terrain, the sea, the sky, the airstrips, the rings, the balloons and
// the drop zones are all built here from a single height function, so the
// ground the plane can hit is exactly the ground it sees. The world is
// deterministic: every random choice comes from the seeded rng.
import * as THREE from 'three';
import CFG from './config.js';
import mulberry32 from './rng.js';

export function buildWorld(scene, rng = mulberry32(CFG.seed)) {
  const colors = CFG.colors;
  const islands = CFG.islands;
  const strips = CFG.strips;

  // The one height function: island humps, gentle noise that fades out to
  // open sea, then a levelled pad around each airstrip so a strip never sits
  // on a slope and the terrain never pokes through it.
  function heightAt(x, z) {
    let humpMax = 0;
    let h = 0;
    for (const isl of islands) {
      const d = Math.hypot(x - isl.x, z - isl.z);
      if (d < isl.radius) {
        const u = d / isl.radius;
        const hump = isl.height * Math.pow(1 - u * u, 2);
        if (hump > humpMax) humpMax = hump;
        h = Math.max(h, hump);
      }
    }
    const noiseScale = Math.min(1, humpMax / 15);
    const noise = (Math.sin(x * 0.008) * Math.cos(z * 0.008) * 4 +
      Math.sin(x * 0.03) * Math.sin(z * 0.03) * 1.5) * noiseScale;
    h += noise;

    for (const strip of strips) {
      const dist = Math.hypot(x - strip.x, z - strip.z);
      if (dist < 140) {
        // Flat inside 70 m, smooth fade to the natural ground by 140 m.
        const f = Math.min(1, Math.max(0, (140 - dist) / 70));
        const smooth = f * f * (3 - 2 * f);
        h = h * (1 - smooth) + strip.height * smooth;
      }
    }
    return Math.max(-2, h);
  }

  // Terrain: one displaced plane, heights from heightAt, vertex colours by
  // height — sand at the shore, grass on the slopes, rock on the peaks.
  const worldSize = CFG.worldSize;
  const geometry = new THREE.PlaneGeometry(worldSize, worldSize, 96, 96);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  const colorsAttr = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color(colors.sand);
  const cGrass = new THREE.Color(colors.grass);
  const cRock = new THREE.Color(colors.rock);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = heightAt(x, z);
    pos.setY(i, y);
    let col = cGrass;
    if (y < 2) col = cSand;
    else if (y > 25) col = cRock;
    colorsAttr[i * 3] = col.r;
    colorsAttr[i * 3 + 1] = col.g;
    colorsAttr[i * 3 + 2] = col.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colorsAttr, 3));
  geometry.computeVertexNormals();
  const terrain = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05 }),
  );
  scene.add(terrain);

  // Sea: a wide, slightly transparent plane just above the terrain floor.
  const seaGeo = new THREE.PlaneGeometry(worldSize * 2, worldSize * 2);
  seaGeo.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(
    seaGeo,
    new THREE.MeshStandardMaterial({ color: colors.sea, transparent: true, opacity: 0.85, roughness: 0.35 }),
  );
  sea.position.y = CFG.seaLevel + 0.3;
  scene.add(sea);

  // Sky: a big sphere shaded from horizon orange at the bottom to deep blue
  // at the top, never fogged, so the sunset gradient survives the haze.
  const skyGeo = new THREE.SphereGeometry(1400, 32, 15);
  const skyPos = skyGeo.attributes.position;
  const skyColors = new Float32Array(skyPos.count * 3);
  const cTop = new THREE.Color(colors.skyTop);
  const cHorizon = new THREE.Color(colors.skyHorizon);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < skyPos.count; i++) {
    const v = Math.min(1, Math.max(0, skyPos.getY(i) / 1400 * 0.5 + 0.5));
    tmpColor.copy(cHorizon).lerp(cTop, Math.pow(v, 1.4));
    skyColors[i * 3] = tmpColor.r;
    skyColors[i * 3 + 1] = tmpColor.g;
    skyColors[i * 3 + 2] = tmpColor.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
  const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Sun: a bright disc low on the northern horizon, straight ahead of the
  // home runway, so takeoffs fly into the sunset.
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(60, 32),
    new THREE.MeshBasicMaterial({ color: colors.sun, fog: false }),
  );
  sun.position.set(0, 350, -1300);
  scene.add(sun);

  // Clouds: flattened white puffs drifting slowly across the sky.
  const clouds = [];
  for (let i = 0; i < 14; i++) {
    const cGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.85 });
    const puffCount = 3 + Math.floor(rng() * 4);
    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(15 + rng() * 12, 1), cloudMat);
      puff.position.set((p - puffCount / 2) * 16, (rng() - 0.5) * 6, (rng() - 0.5) * 16);
      cGroup.add(puff);
    }
    cGroup.position.set((rng() - 0.5) * 1500, 250 + rng() * 120, (rng() - 0.5) * 1500);
    scene.add(cGroup);
    clouds.push({ mesh: cGroup, speed: 4 + rng() * 6 });
  }

  // Palm trees and a small building cluster by the home strip.
  function addPalmTree(x, z) {
    const py = heightAt(x, z);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 1.2, 12, 6),
      new THREE.MeshStandardMaterial({ color: 0x8b5a2b }),
    );
    trunk.position.set(x, py + 6, z);
    scene.add(trunk);
    const leaves = new THREE.Mesh(
      new THREE.ConeGeometry(5, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0x2e8b57 }),
    );
    leaves.position.set(x, py + 13, z);
    scene.add(leaves);
  }
  addPalmTree(15, 140);
  addPalmTree(-20, 130);
  addPalmTree(30, 105);
  for (let i = 0; i < 3; i++) {
    const bx = 25 + i * 12;
    const bz = 100 + (i % 2) * 15;
    const bMesh = new THREE.Mesh(
      new THREE.BoxGeometry(8, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0xdcdcdc, roughness: 0.7 }),
    );
    bMesh.position.set(bx, heightAt(bx, bz) + 3, bz);
    scene.add(bMesh);
  }

  // Windsocks: a striped cone on a pole by the home strip.
  const sockPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xdddddd }),
  );
  sockPole.position.set(12, heightAt(12, 150) + 4, 150);
  scene.add(sockPole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0xff7733 }),
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.set(14, heightAt(12, 150) + 7.5, 150);
  scene.add(sock);

  // Airstrips: dark pads with white edge lines and a centre line, levelled
  // ground beneath them.
  for (const strip of strips) {
    const stripMesh = new THREE.Mesh(
      new THREE.BoxGeometry(strip.width, 0.2, strip.length),
      new THREE.MeshStandardMaterial({ color: colors.strip, roughness: 0.9 }),
    );
    stripMesh.position.set(strip.x, heightAt(strip.x, strip.z) + 0.1, strip.z);
    stripMesh.rotation.y = strip.heading;
    scene.add(stripMesh);
    const lineGeo = new THREE.BoxGeometry(0.5, 0.25, strip.length);
    const lineMat = new THREE.MeshBasicMaterial({ color: colors.stripLine });
    const leftLine = new THREE.Mesh(lineGeo, lineMat);
    leftLine.position.set(-strip.width / 2 + 0.5, 0.05, 0);
    stripMesh.add(leftLine);
    const rightLine = new THREE.Mesh(lineGeo, lineMat);
    rightLine.position.set(strip.width / 2 - 0.5, 0.05, 0);
    stripMesh.add(rightLine);
    const centreGeo = new THREE.BoxGeometry(0.6, 0.26, 8);
    for (let s = -4; s <= 4; s++) {
      const dash = new THREE.Mesh(centreGeo, lineMat);
      dash.position.set(0, 0.05, s * 12);
      stripMesh.add(dash);
    }
  }

  // Rings: 12 glowing toruses on a course around the archipelago. Ring 0 is
  // due north of the home strip, straight ahead on takeoff; every fourth
  // ring is golden and worth more. Each ring's hole faces the direction a
  // plane actually flies through it: from the home strip for ring 0, from
  // the previous ring for the rest, so the ring is face-on on approach.
  const ringPositions = [];
  for (let i = 0; i < CFG.ringCount; i++) {
    const angle = Math.PI + (i / CFG.ringCount) * Math.PI * 2;
    ringPositions.push(new THREE.Vector3(
      Math.sin(angle) * 450,
      50 + Math.sin(i * 1.5) * 20,
      Math.cos(angle) * 450,
    ));
  }
  const rings = [];
  for (let i = 0; i < CFG.ringCount; i++) {
    const rp = ringPositions[i];
    const from = i === 0 ? new THREE.Vector3(CFG.strips[0].x, rp.y, CFG.strips[0].z) : ringPositions[i - 1];
    const approach = new THREE.Vector3(rp.x - from.x, 0, rp.z - from.z).normalize();
    const isGolden = (i % 4 === 3);
    const col = isGolden ? colors.ringGold : colors.ringWhite;
    const mat = new THREE.MeshStandardMaterial({
      color: col, emissive: col, emissiveIntensity: 0.8, roughness: 0.2,
    });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(CFG.ringRadius, 1.2, 16, 32), mat);
    mesh.position.copy(rp);
    mesh.rotation.y = Math.atan2(approach.x, approach.z);
    scene.add(mesh);
    rings.push({
      pos: rp,
      normal: approach.clone(),
      approach,
      radius: CFG.ringRadius,
      golden: isGolden,
      mesh,
      passed: false,
    });
  }

  // Balloons: striped spheres with baskets, drifting obstacles.
  const balloons = [];
  for (let i = 0; i < CFG.balloonCount; i++) {
    const bx = (rng() - 0.5) * 1000;
    const bz = (rng() - 0.5) * 1000;
    const by = 60 + rng() * 60;
    const bGroup = new THREE.Group();
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(6, 16, 16),
      new THREE.MeshStandardMaterial({ color: colors.balloon, roughness: 0.4 }),
    );
    bGroup.add(sphere);
    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshStandardMaterial({ color: 0x8b4513 }),
    );
    basket.position.y = -8;
    bGroup.add(basket);
    bGroup.position.set(bx, by, bz);
    scene.add(bGroup);
    balloons.push({ pos: bGroup.position, mesh: bGroup, radius: 6, baseY: by, phase: rng() * Math.PI * 2, active: true });
  }

  // Rescue Drop zones: an orange ring flat on the ground and a beacon pole
  // with a glowing tip, so a pilot can find them from the air.
  const dropZones = [];
  for (const dz of CFG.dropZones) {
    const gy = heightAt(dz.x, dz.z);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff8833, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(CFG.dropZoneRadius - 1.5, CFG.dropZoneRadius, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(dz.x, gy + 0.4, dz.z);
    scene.add(ring);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 18, 6),
      new THREE.MeshStandardMaterial({ color: 0xdddddd }),
    );
    pole.position.set(dz.x, gy + 9, dz.z);
    scene.add(pole);
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xff8833 });
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 12), tipMat);
    tip.position.set(dz.x, gy + 18.5, dz.z);
    scene.add(tip);
    dropZones.push({ pos: new THREE.Vector3(dz.x, gy, dz.z), radius: CFG.dropZoneRadius, hit: false, ring, tip });
  }

  // Ambient motion: balloons bob, clouds drift, rings pulse, beacons blink.
  function update(dt, t) {
    for (const b of balloons) {
      b.pos.y = b.baseY + Math.sin(t * 1.5 + b.phase) * 4;
    }
    for (const c of clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 900) c.mesh.position.x = -900;
    }
    for (const r of rings) {
      r.mesh.material.emissiveIntensity = r.passed ? 0.15 : 0.6 + 0.4 * Math.sin(t * 3 + r.pos.x);
    }
    for (const dz of dropZones) {
      const s = dz.hit ? 0.4 : 0.8 + 0.4 * Math.sin(t * 4);
      dz.tip.scale.setScalar(s);
    }
  }

  return { heightAt, airstrips: strips, rings, balloons, dropZones, update };
}
