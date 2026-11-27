// Sunset Ring Run — every number the game runs on, in one place.
// Units are metres, Y is up, sea level is y 0. Heading yaw 0 faces north (-Z).
// Forward from yaw and pitch: (sin(yaw) cos(pitch), sin(pitch), -cos(yaw) cos(pitch)).
const CFG = {
  // World
  worldSize: 1800,
  seaLevel: 0,
  seed: 20261127,
  // Islands: low-poly humps the terrain is built from. The first is the big
  // home island; the other four hold the outlying airstrips and drop zones.
  islands: [
    { x: 0, z: 0, radius: 450, height: 42 },
    { x: -550, z: -500, radius: 280, height: 35 },
    { x: 550, z: -450, radius: 320, height: 45 },
    { x: -450, z: 550, radius: 250, height: 30 },
    { x: 500, z: 500, radius: 300, height: 40 },
  ],
  // Airstrips: name, position, heading (0 = north), size, pad height.
  // The terrain is levelled to the pad height around each strip.
  strips: [
    { name: 'Base', x: 0, z: 120, heading: 0, length: 120, width: 14, height: 3 },
    { name: 'North', x: -550, z: -500, heading: 0, length: 120, width: 14, height: 2 },
    { name: 'East', x: 550, z: -450, heading: Math.PI / 2, length: 120, width: 14, height: 2 },
    { name: 'South', x: -450, z: 550, heading: Math.PI / 4, length: 120, width: 14, height: 2 },
  ],
  // Rescue Drop target zones: flat markers on the ground, scored by accuracy.
  dropZones: [
    { x: 150, z: 250 },
    { x: -550, z: -450 },
    { x: 500, z: 450 },
  ],
  ringCount: 12,
  ringRadius: 14,
  balloonCount: 6,

  // Sunset palette: one warm style for sky, sea, land and plane.
  colors: {
    skyTop: 0x2b3a67,
    skyHorizon: 0xff9a56,
    sun: 0xffd27d,
    sea: 0x2a6d8c,
    sand: 0xe8c98a,
    grass: 0x5f9e4d,
    rock: 0x8a7f74,
    strip: 0x2a2a2e,
    stripLine: 0xf5f5f0,
    planeCream: 0xf6ead2,
    planeRed: 0xd94f3d,
    ringGold: 0xffc93c,
    ringWhite: 0xffffff,
    balloon: 0xff6b6b,
  },

  // Flight model
  maxSpeed: 90,
  stallSpeed: 18,
  cruiseSpeed: 45,
  takeoffSpeed: 30,
  throttleRate: 0.5,
  pitchRate: 0.9,
  rollRate: 1.6,
  turnFactor: 0.55,

  // Fuel and hull: the decisions in a sortie.
  fuelBurnFull: 0.9,
  fuelBurnIdle: 0.1,
  fuelMax: 100,
  hullMax: 100,
  terrainDamage: 34,
  balloonDamage: 18,

  // Scoring
  ringPoints: 100,
  goldenPoints: 250,
  ringTimeBonus: 6,
  ringRefuel: 12,
  ringTimeLimit: 120,
  landPoints: 300,
  landSpeedMax: 30,
  landVsMax: 5,
  dropPointsNear: 300,
  dropPointsFar: 150,
  dropPointsMiss: 50,
  maxCrates: 6,
  dropZoneRadius: 15,
};

export default CFG;
