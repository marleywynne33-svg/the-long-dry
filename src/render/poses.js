/**
 * Poses for characters (reference 07): joint positions in the body's own frame (f forward,
 * s to the right, z up, metres), for walking, running, sneaking and idling, the player's swing
 * (wind-up, strike, recover), punch, shove and stomp, and the zombie's hunched walk, chase,
 * attack, bash, climb, stagger, feeding, falling, lying and getting up. Every direction comes from
 * turning this frame, so all eight (and everything between) are covered. Pure maths, no drawing.
 */

export const JOINTS = 16;
export const PELVIS = 0, CHEST = 1, HEAD = 2, HIP_L = 3, KNEE_L = 4, FOOT_L = 5, HIP_R = 6, KNEE_R = 7, FOOT_R = 8;
export const SH_L = 9, EL_L = 10, HAND_L = 11, SH_R = 12, EL_R = 13, HAND_R = 14, TIP = 15;

function set(P, j, f, s, z) { P[j * 3] = f; P[j * 3 + 1] = s; P[j * 3 + 2] = z; }
function lerp(a, b, k) { return a + (b - a) * k; }
function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }

/**
 * @typedef {Object} PoseInput
 * @property {'player'|'zombie'} kind
 * @property {string} mode       walk | run | sneak (player), walk | chase (zombie)
 * @property {boolean} moving
 * @property {number} phase      footsteps taken
 * @property {number} idleTime
 * @property {boolean} [backwards]
 * @property {string} action     none | windup | strike | recover | stagger | fall | down | getup | dead | feed | bash | climb
 * @property {string} actionKind bat | picket | hammer | crowbar | axe | shovel | pipe | knife | machete | punch | shove | stomp | zombie
 * @property {number} k          progress through the action, 0..1
 * @property {string|null} weapon bat | picket | null
 * @property {number} weaponLength metres
 * @property {any} look          hunch, limp, sway for zombies
 * @property {number} [hunch]     the player bent over (exhausted, very ill), 0..1
 * @property {number} [limp]      the player favouring a hurt leg, 0..1
 * @property {number} [limpSide]  which leg: 0 left, 1 right
 * @property {number} time       seconds, for idle sway
 */

/**
 * Fill P (JOINTS x [f, s, z]) with the pose for a character.
 * @param {PoseInput} c
 * @param {Float64Array} P
 * @returns {void}
 */
export function buildPose(c, P) {
  const zombie = c.kind === 'zombie';
  const L = c.look || {};
  const a = (c.backwards ? -c.phase : c.phase) * Math.PI;
  const s = Math.sin(a), ca = Math.abs(Math.cos(a));
  // Body: hip height, forward lean, stride, foot lift, arm swing, bob, elbow bend.
  let hip = 0.92, lean = 0, swing = 0, lift = 0, arm = 0, bob = 0, elbow = 0.1, sway = 0, headDrop = 0;
  if (zombie) {
    const hunch = L.hunch || 0.25, limp = L.limp || 0;
    lean = hunch; headDrop = 0.04 + hunch * 0.12;
    sway = Math.sin(c.time * (L.sway || 1) * 1.3) * 0.035;
    if (c.moving && c.mode === 'chase') { hip = 0.86; lean = hunch + 0.18; swing = s * 0.36; lift = 0.11; bob = ca * 0.05; }
    else if (c.moving) { hip = 0.88; lean = hunch + 0.04; swing = s * 0.24; lift = 0.05 + limp * 0.02; bob = ca * 0.03 + Math.abs(Math.sin(a * 0.5)) * 0.025 * limp; sway += Math.sin(a * 0.5) * 0.05 * limp; }
  } else if (!c.moving) {
    const breathe = Math.sin(c.idleTime * 2.2) * 0.008;
    if (c.mode === 'sneak') { hip = 0.74; lean = 0.16; arm = 0.05; elbow = 0.5; } else { arm = 0; }
    bob = breathe;
  } else if (c.mode === 'run') { hip = 0.9; lean = 0.12; swing = s * 0.42; lift = 0.16; arm = -s * 0.34; bob = ca * 0.05; elbow = 0.9; }
  else if (c.mode === 'sneak') { hip = 0.74; lean = 0.18; swing = s * 0.2; lift = 0.06; arm = -s * 0.08; bob = ca * 0.015; elbow = 0.6; }
  else { lean = 0.02; swing = s * 0.3; lift = 0.08; arm = -s * 0.22; bob = ca * 0.025; elbow = 0.2; }
  if (!zombie) {
    // Milestone 4: hunched when exhausted or very ill; a dip and a sway on a hurt leg.
    const hu = c.hunch || 0, lp = c.limp || 0;
    lean += hu * 0.26; headDrop += hu * 0.07; hip -= hu * 0.03;
    if (c.moving && lp) { bob += Math.abs(Math.sin(a * 0.5)) * 0.035 * lp; sway += Math.sin(a * 0.5) * 0.045 * lp; }
  }
  if (c.action === 'feed') { hip = 0.42; lean = 0.75; swing = 0; lift = 0; }
  if (c.action === 'stagger') lean -= 0.32 * (1 - ease(c.k));
  if (c.action === 'climb') { lean = 0.55; hip = 0.82; }
  if (c.actionKind === 'shove' && c.action === 'strike') lean += 0.15;
  if (c.actionKind === 'zombie' && c.action === 'windup') lean -= 0.12 * ease(c.k);
  if (c.actionKind === 'zombie' && c.action === 'strike') lean += 0.3;

  const hipZ = hip + bob;
  const chestZ = hipZ + (hip > 0.8 ? 0.5 : 0.46);
  const leanF = lean * 0.5;
  set(P, PELVIS, 0, sway, hipZ);
  set(P, CHEST, leanF, sway * 1.5, chestZ);
  set(P, HEAD, leanF * 1.25 + (zombie ? 0.05 : 0), sway * 1.7, chestZ + 0.2 - headDrop);
  const limp = zombie ? (L.limp || 0) : (c.moving ? c.limp || 0 : 0), bad = zombie ? 0 : (c.limpSide || 0);
  for (let side = 0; side < 2; side++) {
    const sg = side ? 1 : -1, ph = side ? Math.PI : 0;
    const sw = (side ? -swing : swing) * (side === bad ? 1 - limp * 0.45 : 1);
    const lf = Math.max(0, Math.cos(a + ph)) * lift * (side === bad ? 1 - limp * 0.7 : 1);
    const kneeBend = hip < 0.8 ? 0.18 + (c.action === 'feed' ? 0.25 : 0) : 0.06 + lf * 0.8;
    set(P, side ? HIP_R : HIP_L, 0, sg * 0.1 + sway, hipZ);
    set(P, side ? KNEE_R : KNEE_L, sw * 0.5 + kneeBend, sg * 0.1 + sway * 0.5, hipZ * 0.52 + lf * 0.6);
    set(P, side ? FOOT_R : FOOT_L, sw, sg * (zombie ? 0.13 : 0.1), 0.05 + lf);
    // Default arms: a zombie reaches forward; the player swings them as they walk.
    const am = side ? arm : -arm;
    if (zombie) {
      const reach = 0.42 + Math.sin(a + ph) * 0.05;
      set(P, side ? SH_R : SH_L, leanF, sg * 0.21 + sway, chestZ - 0.04);
      set(P, side ? EL_R : EL_L, leanF + reach * 0.55, sg * 0.21 + sway, chestZ - 0.1 + Math.sin(c.time * 2 + side) * 0.02);
      set(P, side ? HAND_R : HAND_L, leanF + reach, sg * 0.17 + sway, chestZ - 0.14 + Math.sin(c.time * 2.3 + side) * 0.03);
    } else {
      set(P, side ? SH_R : SH_L, leanF, sg * 0.21, chestZ - 0.04);
      set(P, side ? EL_R : EL_L, leanF + am * 0.5 + 0.02, sg * 0.24, chestZ - 0.29 + elbow * 0.05);
      set(P, side ? HAND_R : HAND_L, leanF + am + elbow * 0.22, sg * 0.23, chestZ - 0.54 + elbow * 0.2);
    }
  }
  if (!zombie && c.weapon) holdWeapon(P, leanF, chestZ, c);
  else set(P, TIP, P[HAND_R * 3], P[HAND_R * 3 + 1], P[HAND_R * 3 + 2]);
  actionArms(c, P, leanF, chestZ, hipZ);
  if (c.action === 'stomp' || (c.actionKind === 'stomp' && c.action !== 'none')) stompLeg(c, P, hipZ);
  if (c.action === 'climb') { set(P, KNEE_R, 0.35, 0.1, hipZ * 0.9); set(P, FOOT_R, 0.3, 0.12, 0.45 + Math.sin(c.k * Math.PI) * 0.2); }
  const tilt = tiltFor(c);
  if (tilt) applyTilt(P, tilt);
  // Curled up (no room to lie flat): knees drawn in, body shortened toward the feet.
  if (c.curl && tilt) { const sq = 1 - 0.45 * (tilt / (Math.PI / 2)); for (let j = 0; j < JOINTS; j++) P[j * 3] *= sq; }
}

/** Weapon held up over the shoulder while walking (reference 07, idle/walk). */
function holdWeapon(P, leanF, chestZ, c) {
  set(P, EL_R, leanF + 0.1, 0.26, chestZ - 0.3);
  set(P, HAND_R, leanF + 0.18, 0.2, chestZ - 0.42);
  tip(P, -0.25, 0.08, 1, c.weaponLength);
}

/** Put the weapon tip `len` metres from the right hand along (df, ds, dz). */
function tip(P, df, ds, dz, len) {
  const l = Math.hypot(df, ds, dz) || 1;
  set(P, TIP, P[HAND_R * 3] + (df / l) * len, P[HAND_R * 3 + 1] + (ds / l) * len, P[HAND_R * 3 + 2] + (dz / l) * len);
}

const NOT_SWINGS = new Set(['punch', 'shove', 'stomp', 'zombie', 'none']);

function actionArms(c, P, leanF, chestZ, hipZ) {
  const k = ease(c.k), K = c.actionKind, len = c.weaponLength || 0.85;
  if (c.action === 'none' || c.action === 'feed' && c.kind === 'player') return;
  if (c.action === 'dead' || c.action === 'down' || c.action === 'fall' || c.action === 'sleep') {
    // Arms fall to the sides; one stays a little raised while it is only down.
    for (let sg = -1; sg <= 1; sg += 2) {
      const up = c.action === 'down' && sg > 0 ? 0.25 : 0;
      set(P, sg > 0 ? HAND_R : HAND_L, leanF + 0.08 + up, sg * 0.3, hipZ - 0.02 + up);
      set(P, sg > 0 ? EL_R : EL_L, leanF + 0.03 + up * 0.5, sg * 0.3, chestZ - 0.28 + up * 0.5);
    }
    if (c.weapon) tip(P, 0.3, 0.6, 0.2, len);
    return;
  }
  const swinging = c.action === 'windup' || c.action === 'strike' || c.action === 'recover';
  if (K === 'throw') {
    // Overarm: the right hand goes back past the head, then forward and down as it lets go.
    const back = c.action === 'windup' ? k : 1 - k;
    set(P, HAND_R, leanF - 0.25 * back + 0.45 * (1 - back), 0.22, chestZ + 0.25 * back - 0.05 * (1 - back));
    set(P, EL_R, leanF - 0.08 * back + 0.2 * (1 - back), 0.27, chestZ + 0.05);
    set(P, HAND_L, leanF + 0.3, -0.18, chestZ - 0.1); set(P, EL_L, leanF + 0.12, -0.26, chestZ - 0.22);
    if (c.weapon) tip(P, -0.2, 0.3, 1, len);
    return;
  }
  if (K === 'knife' && swinging) {
    // A short stab from the hip, the blade forward.
    const out = c.action === 'windup' ? -0.08 * k : c.action === 'strike' ? 0.5 : 0.5 * (1 - k);
    set(P, HAND_R, leanF + out + 0.08, 0.12, chestZ - 0.14); set(P, EL_R, leanF + out * 0.5, 0.24, chestZ - 0.2);
    set(P, HAND_L, leanF + 0.12, -0.18, chestZ - 0.2); set(P, EL_L, leanF + 0.02, -0.25, chestZ - 0.3);
    tip(P, 1, -0.05, 0.1, len);
    return;
  }
  // Every other weapon (bat, picket, hammer, crowbar, axe, shovel, pipe, machete) swings.
  if (c.weapon && !NOT_SWINGS.has(K) && swinging) {
    // Two-handed swing: up and back, across the front from right to left, then down.
    let hf, hs, hz, df, ds, dz;
    if (c.action === 'windup') { hf = lerp(leanF + 0.1, leanF - 0.12, k); hs = lerp(0.2, 0.16, k); hz = lerp(chestZ - 0.42, chestZ + 0.22, k); df = lerp(-0.25, -0.7, k); ds = 0.25; dz = lerp(1, 0.45, k); }
    else if (c.action === 'strike') { const th = lerp(1.25, -0.95, k); hf = leanF + 0.38; hs = 0.12 - 0.22 * k; hz = chestZ - 0.12; df = Math.cos(th); ds = Math.sin(th); dz = 0.08; }
    else { hf = lerp(leanF + 0.35, leanF + 0.18, k); hs = lerp(-0.1, 0.15, k); hz = lerp(chestZ - 0.15, chestZ - 0.4, k); df = lerp(0.7, -0.2, k); ds = lerp(-0.6, 0.05, k); dz = lerp(-0.3, 1, k); }
    set(P, HAND_R, hf, hs, hz); set(P, EL_R, (hf + leanF) / 2 + 0.05, (hs + 0.21) / 2 + 0.06, (hz + chestZ - 0.04) / 2 - 0.05);
    set(P, HAND_L, hf - 0.05, hs - 0.08, hz - 0.06); set(P, EL_L, (hf + leanF) / 2, (hs - 0.21) / 2 - 0.06, (hz + chestZ - 0.04) / 2 - 0.08);
    tip(P, df, ds, dz, len);
    return;
  }
  if (K === 'punch') {
    const out = c.action === 'windup' ? -0.05 * k : c.action === 'strike' ? 0.55 : 0.55 * (1 - k);
    set(P, HAND_R, leanF + out + 0.05, 0.14, chestZ - 0.08); set(P, EL_R, leanF + out * 0.5, 0.24, chestZ - 0.15);
    set(P, HAND_L, leanF + 0.18, -0.16, chestZ - 0.12); set(P, EL_L, leanF + 0.05, -0.25, chestZ - 0.25);
    if (c.weapon) tip(P, 0.2, 0.1, 1, len);
    return;
  }
  if (K === 'shove') {
    const out = c.action === 'windup' ? 0.15 : c.action === 'strike' ? 0.52 : lerp(0.52, 0.2, k);
    for (let sg = -1; sg <= 1; sg += 2) {
      set(P, sg > 0 ? HAND_R : HAND_L, leanF + out, sg * 0.18, chestZ - 0.06);
      set(P, sg > 0 ? EL_R : EL_L, leanF + out * 0.5, sg * 0.25, chestZ - 0.14);
    }
    if (c.weapon) tip(P, 0.1, 0.3, 1, len);
    return;
  }
  if (K === 'zombie' && (c.action === 'windup' || c.action === 'strike')) {
    const up = c.action === 'windup';
    for (let sg = -1; sg <= 1; sg += 2) {
      const hf = up ? leanF + 0.05 : leanF + lerp(0.15, 0.58, k);
      const hz = up ? chestZ + 0.42 * k : chestZ + lerp(0.3, -0.28, k);
      set(P, sg > 0 ? HAND_R : HAND_L, hf, sg * 0.16, hz);
      set(P, sg > 0 ? EL_R : EL_L, (hf + leanF) / 2 + 0.05, sg * 0.24, (hz + chestZ) / 2 + 0.05);
    }
    return;
  }
  if (c.action === 'bash') {
    for (let sg = -1; sg <= 1; sg += 2) {
      const beat = Math.sin(c.k * Math.PI * 2 + (sg > 0 ? 0 : Math.PI));
      const hz = chestZ + 0.05 + beat * 0.25, hf = leanF + 0.42 - Math.max(0, beat) * 0.12;
      set(P, sg > 0 ? HAND_R : HAND_L, hf, sg * 0.14, hz);
      set(P, sg > 0 ? EL_R : EL_L, leanF + 0.22, sg * 0.24, (hz + chestZ) / 2);
    }
    return;
  }
  if (c.action === 'stagger') {
    const k2 = 1 - k;
    for (let sg = -1; sg <= 1; sg += 2) {
      set(P, sg > 0 ? HAND_R : HAND_L, leanF - 0.1 * k2, sg * (0.25 + 0.2 * k2), chestZ - 0.25 + 0.35 * k2);
      set(P, sg > 0 ? EL_R : EL_L, leanF - 0.05, sg * 0.32, chestZ - 0.1 + 0.1 * k2);
    }
    if (c.weapon) tip(P, -0.2, 0.3, 1, len);
    return;
  }
  if (c.action === 'feed' || c.action === 'climb') {
    for (let sg = -1; sg <= 1; sg += 2) {
      const hf = c.action === 'feed' ? 0.62 : leanF + 0.42, hz = c.action === 'feed' ? 0.12 + Math.abs(Math.sin(c.time * 4 + sg)) * 0.06 : 0.95;
      set(P, sg > 0 ? HAND_R : HAND_L, hf, sg * 0.16, hz);
      set(P, sg > 0 ? EL_R : EL_L, (hf + leanF) / 2, sg * 0.24, (hz + chestZ) / 2);
    }
  }
}

function stompLeg(c, P, hipZ) {
  const k = ease(c.k);
  if (c.action === 'windup') { set(P, KNEE_R, 0.32, 0.1, hipZ * 0.55 + 0.25 * k); set(P, FOOT_R, 0.3, 0.1, 0.05 + 0.35 * k); }
  else if (c.action === 'strike') { set(P, KNEE_R, 0.36, 0.1, hipZ * 0.55); set(P, FOOT_R, 0.42, 0.1, 0.05); }
  else if (c.action === 'recover') { set(P, KNEE_R, 0.25 * (1 - k) + 0.06, 0.1, hipZ * 0.52); set(P, FOOT_R, 0.4 * (1 - k), 0.1, 0.05); }
}

/**
 * How far the body is tipped over backwards (radians): falling, lying, getting up, dead.
 * @param {PoseInput} c
 * @returns {number}
 */
export function tiltFor(c) {
  const lie = Math.PI / 2;
  switch (c.action) {
    case 'fall': return lie * ease(c.k);
    case 'down': case 'dead': return lie * ease(Math.min(1, c.k));
    case 'sleep': return lie;
    case 'getup': return lie * (1 - ease(c.k));
    default: return 0;
  }
}

/** Rotate every joint backwards about the feet by t radians (t = pi/2 lies flat on its back). */
function applyTilt(P, t) {
  const ct = Math.cos(t), st = Math.sin(t);
  for (let j = 0; j < JOINTS; j++) {
    const f = P[j * 3], z = P[j * 3 + 2];
    P[j * 3] = f * ct - z * st;
    P[j * 3 + 2] = Math.max(0.06, f * st + z * ct) + 0.06 * (t / (Math.PI / 2));
  }
}
