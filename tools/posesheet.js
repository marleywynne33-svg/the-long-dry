// Development only: draws every character pose in a grid (compare with reference/07_animation_poses.png).
import { drawCharacter } from '../src/render/character.js';
import { lyingFacing } from '../src/render/actors.js';

const data = await (await fetch('../data/player.json')).json();
const combat = await (await fetch('../data/combat.json')).json();
const zd = await (await fetch('../data/zombies.json')).json();
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const rc = { outline: '#2b2620', lw: 1.1 };
const look = data.appearance;
const zl = { skin: zd.looks.skin[0], hair: zd.looks.hair[0], shirt: zd.looks.shirt[0], pants: zd.looks.pants[0], boots: zd.looks.boots[0], blood: zd.looks.blood, hunch: 0.28, limp: 0.3, sway: 1, bloodSpot: 0.2, hairStyle: 1 };
const facing = Math.PI / 4 * 0.6;
function cell(col, row, label, c, lk) {
  const x = 100 + col * 120, y = 175 + row * 245;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.6, 1.6);
  const v = { x: 0, y: 0, facing, mode: 'walk', moving: false, phase: 0.5, idleTime: 0, time: 0.4, dt: 1, ...c };
  // Same lying direction as in the game (src/render/actors.js).
  if (v.action === 'down' || v.action === 'dead') v.facing = lyingFacing(v.facing, 1);
  if (v.action === 'fall') v.facing = lyingFacing(v.facing, v.k);
  if (v.action === 'getup') v.facing = lyingFacing(v.facing, 1 - v.k);
  // The doll draws in world px around world (x, y); centre it on the cell.
  drawCharacter(ctx, v, lk, rc);
  ctx.restore();
  ctx.fillStyle = '#e8e1cf';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + 40);
}
if (new URLSearchParams(location.search).has('weapons')) {
  // ?weapons=1: every weapon in hand, idle, winding up and striking (Milestone 3).
  ctx.font = '22px system-ui'; ctx.fillStyle = '#e8e1cf'; ctx.fillText('Weapons in hand (development only)', 40, 40);
  ctx.font = '14px system-ui';
  Object.entries(combat.weapons).forEach(([k, w], i) => {
    const held = { weapon: k, weaponLength: w.length, weaponColour: w.colour, weaponGrip: w.grip, weaponHead: w.head || null };
    cell(i, 0, w.name, held, look);
    cell(i, 1, 'wind-up', { ...held, action: 'windup', actionKind: w.attack, k: 1 }, look);
    cell(i, 2, 'strike', { ...held, action: 'strike', actionKind: w.attack, k: 0.5 }, look);
  });
  window.__done = true;
  throw new Error('done');
}
ctx.font = '22px system-ui'; ctx.fillStyle = '#e8e1cf'; ctx.fillText('Pose sheet (development only)', 40, 40);
ctx.font = '14px system-ui';
const bat = { weapon: 'bat', weaponLength: combat.weapons.bat.length, weaponColour: combat.weapons.bat.colour, weaponGrip: combat.weapons.bat.grip };
const P = [
  ['idle', { ...bat }], ['walk', { ...bat, moving: true }], ['sneak', { ...bat, moving: true, mode: 'sneak' }],
  ['1 wind-up', { ...bat, action: 'windup', actionKind: 'bat', k: 1 }], ['2 strike', { ...bat, action: 'strike', actionKind: 'bat', k: 0.5 }],
  ['3 recover', { ...bat, action: 'recover', actionKind: 'bat', k: 0.3 }], ['shove', { ...bat, action: 'strike', actionKind: 'shove', k: 0.5 }],
  ['stomp', { ...bat, action: 'windup', actionKind: 'stomp', k: 1 }], ['punch', { action: 'strike', actionKind: 'punch', k: 0.5 }],
  ['stagger', { ...bat, action: 'stagger', k: 0.2 }], ['down', { action: 'down', k: 1 }], ['get up', { action: 'getup', k: 0.5 }], ['dead', { action: 'dead', k: 1 }],
];
P.forEach(([l, c], i) => cell(i, 0, l, c, look));
const Z = [
  ['idle sway', {}], ['uneven walk', { moving: true }], ['chase', { moving: true, mode: 'chase' }],
  ['attack wind-up', { action: 'windup', actionKind: 'zombie', k: 1 }], ['strike', { action: 'strike', actionKind: 'zombie', k: 0.6 }],
  ['bash', { action: 'bash', k: 0.25 }], ['climb', { action: 'climb', k: 0.5 }], ['stagger', { action: 'stagger', k: 0.2 }],
  ['falling', { action: 'fall', k: 0.5 }], ['down', { action: 'down', k: 1 }], ['get up', { action: 'getup', k: 0.5 }], ['dead', { action: 'dead', k: 1 }], ['feed', { action: 'feed' }],
];
Z.forEach(([l, c], i) => cell(i, 1, l, { ...c, kind: 'zombie' }, zl));
for (let i = 0; i < 8; i++) cell(i, 2, ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'][i] + ' walk', { kind: 'zombie', moving: true, facing: (i * Math.PI) / 4 }, zl);
for (let i = 0; i < 5; i++) cell(8 + i, 2, ['E', 'S', 'W', 'N', 'SE'][i] + ' swing', { ...bat, action: 'strike', actionKind: 'bat', k: 0.5, facing: [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4][i] }, look);
window.__done = true;
