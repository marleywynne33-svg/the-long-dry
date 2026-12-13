/**
 * Fixed-step game loop with render interpolation.
 * The simulation always advances in steps of `stepDt` seconds. Fast-forward runs more steps per frame.
 * Catch-up after a slow frame is capped at `maxCatchUpSteps` (5) at 1x; fast-forward adds only the
 * steps a 30 fps frame needs at that speed. Leftover time is dropped so the game never spirals:
 * if frames get too slow at 20x, time simply runs a little slower than 20x.
 */

/**
 * @typedef {Object} LoopOptions
 * @property {number} stepDt                  seconds per simulation step (1/30)
 * @property {number} maxCatchUpSteps         cap on steps per frame at 1x
 * @property {number} maxFrameSeconds         longest real frame we account for
 * @property {() => number} getSpeed          current speed multiplier (0 = paused)
 * @property {(dt: number) => void} step      advance the simulation one step
 * @property {(alpha: number, frameDt: number) => void} render  draw; alpha in [0,1) between last two steps
 * @property {() => number} now               milliseconds clock
 * @property {(cb: (t: number) => void) => any} requestFrame
 * @property {(err: unknown) => void} [onError]
 */

/**
 * @typedef {Object} Loop
 * @property {() => void} start
 * @property {() => void} stop
 * @property {() => boolean} isRunning
 * @property {(frameSeconds: number) => {steps: number, alpha: number}} tick  one frame's work (exposed for tests)
 * @property {{steps: number, dropped: number}} stats
 */

/**
 * Create a loop. Nothing runs until start().
 * @param {LoopOptions} o
 * @returns {Loop}
 */
export function createLoop(o) {
  let acc = 0;
  let last = 0;
  let running = false;
  const stats = { steps: 0, dropped: 0 };

  function tick(frameSeconds) {
    let speed = o.getSpeed();
    const dt = Math.min(Math.max(frameSeconds, 0), o.maxFrameSeconds);
    let steps = 0;
    if (speed > 0) {
      acc += dt * speed;
      const cap = o.maxCatchUpSteps + Math.max(0, Math.ceil(speed) - 1);
      while (acc >= o.stepDt && steps < cap) {
        o.step(o.stepDt);
        acc -= o.stepDt;
        steps++;
        // A step can change the speed (a zombie comes into view at 20x, a hit pause): scale what
        // is left of this frame's time to the new speed straight away.
        const now = o.getSpeed();
        if (now !== speed) { acc = now > 0 ? (acc * now) / speed : 0; speed = now; if (now <= 0) break; }
      }
      if (steps >= cap && acc >= o.stepDt) {
        stats.dropped += Math.floor(acc / o.stepDt);
        acc = acc % o.stepDt;
      }
    }
    stats.steps = steps;
    const alpha = Math.min(1, acc / o.stepDt);
    o.render(alpha, dt);
    return { steps, alpha };
  }

  function frame(t) {
    if (!running) return;
    const now = o.now();
    const seconds = last ? (now - last) / 1000 : 0;
    last = now;
    try {
      tick(seconds);
    } catch (err) {
      running = false;
      if (o.onError) o.onError(err);
      else throw err;
      return;
    }
    o.requestFrame(frame);
  }

  return {
    start() {
      if (running) return;
      running = true;
      last = 0;
      o.requestFrame(frame);
    },
    stop() { running = false; },
    isRunning() { return running; },
    tick,
    stats,
  };
}
