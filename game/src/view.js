// Sunset Ring Run — the view: renderer, sunset lighting and the chase
// camera. The camera trails the plane, banks a little with it, and never
// fights the pilot; the sun light follows the plane so shadows stay local.
import * as THREE from 'three';
import CFG from './config.js';

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(CFG.colors.skyHorizon);
  scene.fog = new THREE.FogExp2(CFG.colors.skyHorizon, 0.0006);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1, 5000);

  const hemiLight = new THREE.HemisphereLight(0xfffaed, 0x2a4a55, 1.0);
  scene.add(hemiLight);

  // Low northern sun, warm, casting long shadows.
  const sunLight = new THREE.DirectionalLight(CFG.colors.sun, 1.8);
  sunLight.position.set(200, 120, -300);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 1000;
  sunLight.shadow.camera.left = -400;
  sunLight.shadow.camera.right = 400;
  sunLight.shadow.camera.top = 400;
  sunLight.shadow.camera.bottom = -400;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const smoothedCamPos = new THREE.Vector3(0, 10, 20);
  const sunOffset = new THREE.Vector3(200, 120, -300);

  function resize() {
    if (!canvas) return;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function render(S, planeGroup, world, dt, t) {
    if (!S) return;
    const fx = Math.sin(S.yaw) * Math.cos(S.pitch);
    const fy = Math.sin(S.pitch);
    const fz = -Math.cos(S.yaw) * Math.cos(S.pitch);
    const forward = new THREE.Vector3(fx, fy, fz);
    const up = new THREE.Vector3(0, 1, 0);

    if (planeGroup) {
      planeGroup.position.copy(S.pos);
      planeGroup.rotation.order = 'YXZ';
      planeGroup.rotation.set(S.pitch, S.yaw, S.roll);
    }

    // Chase camera: behind and above the plane, smoothed, looking ahead.
    const desiredCamPos = S.pos.clone().addScaledVector(forward, -14).addScaledVector(up, 4.5);
    const lerpFactor = dt > 0 ? 1 - Math.exp(-4 * dt) : 1;
    smoothedCamPos.lerp(desiredCamPos, lerpFactor);
    camera.position.copy(smoothedCamPos);
    const camUp = new THREE.Vector3(-S.roll * 0.25, 1, 0).normalize();
    camera.up.copy(camUp);
    const lookTarget = S.pos.clone().addScaledVector(forward, 25);
    camera.lookAt(lookTarget);

    // Keep the sun and its shadows centred on the plane.
    sunLight.position.copy(S.pos).add(sunOffset);
    sunLight.target.position.copy(S.pos);
    sunLight.target.updateMatrixWorld();

    renderer.render(scene, camera);
  }

  resize();

  return { renderer, scene, camera, resize, render };
}
