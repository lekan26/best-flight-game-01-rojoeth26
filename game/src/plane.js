// Sunset Ring Run — the aircraft: a low-poly stunt plane built from
// primitives, cream with red accents, spinning propeller, navigation lights
// and a contrail ribbon. Forward is -Z: the nose, the propeller and the
// canopy all face that way.
import * as THREE from 'three';
import CFG from './config.js';

export function buildPlane() {
  const colors = CFG.colors;
  const group = new THREE.Group();

  // Fuselage: a capsule laid along Z, cream.
  const fuselageGeo = new THREE.CapsuleGeometry(1.2, 5, 8, 16);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselageMat = new THREE.MeshStandardMaterial({ color: colors.planeCream, roughness: 0.5 });
  const fuselage = new THREE.Mesh(fuselageGeo, fuselageMat);
  group.add(fuselage);

  // Nose cone, red, tip pointing forward (-Z).
  const noseGeo = new THREE.ConeGeometry(1.2, 2.5, 16);
  noseGeo.rotateX(-Math.PI / 2);
  const redMat = new THREE.MeshStandardMaterial({ color: colors.planeRed, roughness: 0.4 });
  const nose = new THREE.Mesh(noseGeo, redMat);
  nose.position.z = -3.25;
  group.add(nose);

  // Cockpit canopy: a tinted half-sphere, slightly forward of centre.
  const canopyGeo = new THREE.SphereGeometry(0.9, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x112244, roughness: 0.1, transparent: true, opacity: 0.7 });
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.8, -0.5);
  canopy.scale.set(0.8, 1, 1.5);
  group.add(canopy);

  // Main wings: one long flat box, red stripes near the tips.
  const wingGeo = new THREE.BoxGeometry(14, 0.25, 2.5);
  const wing = new THREE.Mesh(wingGeo, fuselageMat);
  wing.position.set(0, 0, 0.2);
  group.add(wing);
  const stripeGeo = new THREE.BoxGeometry(4, 0.28, 2.5);
  const leftStripe = new THREE.Mesh(stripeGeo, redMat);
  leftStripe.position.set(-4, 0, 0.2);
  group.add(leftStripe);
  const rightStripe = new THREE.Mesh(stripeGeo, redMat);
  rightStripe.position.set(4, 0, 0.2);
  group.add(rightStripe);

  // Tail: a red vertical fin and a cream horizontal stabiliser.
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.5, 2), redMat);
  tailFin.position.set(0, 1.2, 3);
  tailFin.rotation.x = -0.3;
  group.add(tailFin);
  const stabiliser = new THREE.Mesh(new THREE.BoxGeometry(5, 0.2, 1.8), fuselageMat);
  stabiliser.position.set(0, 0.3, 3.2);
  group.add(stabiliser);

  // Fixed landing gear: two mains under the wings, one nose wheel.
  const gearMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.6 });
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  function addGear(x, z) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 6), gearMat);
    leg.position.set(x, -1.6, z);
    group.add(leg);
    const wheel = new THREE.Mesh(wheelGeo, gearMat);
    wheel.position.set(x, -2.3, z);
    group.add(wheel);
  }
  addGear(-2.2, 0.2);
  addGear(2.2, 0.2);
  addGear(0, -2.2);

  // Propeller: two blades and a spinner cone at the nose, spinning on Z.
  const propGroup = new THREE.Group();
  propGroup.position.z = -4.6;
  const bladeGeo = new THREE.BoxGeometry(4.2, 0.35, 0.08);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.3 });
  const blade1 = new THREE.Mesh(bladeGeo, bladeMat);
  const blade2 = new THREE.Mesh(bladeGeo, bladeMat);
  blade2.rotation.z = Math.PI / 2;
  propGroup.add(blade1);
  propGroup.add(blade2);
  const spinnerGeo = new THREE.ConeGeometry(0.6, 1.2, 12);
  spinnerGeo.rotateX(-Math.PI / 2);
  const spinner = new THREE.Mesh(spinnerGeo, redMat);
  spinner.position.z = -0.5;
  propGroup.add(spinner);
  group.add(propGroup);

  // Navigation lights: red left, green right, white tail.
  const lightGeo = new THREE.SphereGeometry(0.2, 8, 8);
  const leftNav = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xff0000 }));
  leftNav.position.set(-7, 0, 0.2);
  group.add(leftNav);
  const rightNav = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0x00ff00 }));
  rightNav.position.set(7, 0, 0.2);
  group.add(rightNav);
  const tailNav = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  tailNav.position.set(0, 2.3, 4);
  group.add(tailNav);

  // Contrail: a line ribbon through the plane's recent positions, fading
  // with age. The caller adds it to the scene; it lives in world space.
  const maxTrailPoints = 100;
  const trailPositions = new Float32Array(maxTrailPoints * 3);
  const trailColors = new Float32Array(maxTrailPoints * 3);
  for (let i = 0; i < maxTrailPoints * 3; i++) {
    trailPositions[i] = 0;
    trailColors[i] = 1;
  }
  const contrailGeo = new THREE.BufferGeometry();
  contrailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  contrailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const contrail = new THREE.Line(
    contrailGeo,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6 }),
  );
  contrail.frustumCulled = false;

  return { group, propeller: propGroup, leftNav, rightNav, tailNav, contrail, _trailHistory: [] };
}

// Spin the propeller with the throttle, blink the nav lights, and grow the
// contrail from the plane's recent path. The caller sets group position and
// rotation from the flight state.
export function updatePlane(plane, S, dt) {
  const throttle = S?.throttle ?? 0.5;
  plane.propeller.rotation.z += (15 + throttle * 50) * dt;

  const t = performance.now() * 0.001;
  plane.leftNav.visible = Math.sin(t * 10) > 0;
  plane.rightNav.visible = Math.sin(t * 10 + 1.5) > 0;
  plane.tailNav.visible = Math.sin(t * 5) > 0;

  if (S?.pos) {
    const history = plane._trailHistory;
    history.unshift(S.pos.clone());
    if (history.length > 80) history.pop();
    const posAttr = plane.contrail.geometry.attributes.position;
    const colAttr = plane.contrail.geometry.attributes.color;
    for (let i = 0; i < posAttr.count; i++) {
      if (i < history.length) {
        const p = history[i];
        posAttr.setXYZ(i, p.x, p.y, p.z);
        const alpha = 1 - i / history.length;
        colAttr.setXYZ(i, alpha, alpha, alpha);
      } else {
        const last = history[history.length - 1] || S.pos;
        posAttr.setXYZ(i, last.x, last.y, last.z);
        colAttr.setXYZ(i, 0, 0, 0);
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }
}
