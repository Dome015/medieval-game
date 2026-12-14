// ------------------------------------------------------------------
// Work in small slices. Building land takes longer than one frame may,
// so it is written as generators that `yield` every fraction of a
// millisecond, and a little of it is done each frame, nearest first.
//
//   const job = Game.jobs.add({ near, ready, work })
//     near()   how urgent: metres left until it is needed
//     ready()  optional: false while it has to wait for other jobs
//     work     generator function
//   job.cancel()
//   Game.jobs.run()           this frame's share: SLICE ms, or HURRY ms
//                             when something is needed soon
//   Game.jobs.finish()        do everything there is, now
// ------------------------------------------------------------------
(function () {
  "use strict";

  const SLICE = 1, HURRY = 2.5, SOON = 8; // ms, ms, metres
  let queue = [], current = null, done = 0;

  function next() {
    let best = null, least = Infinity;
    for (const job of queue) {
      const d = job.near();
      if ((!best || d < least) && (!job.ready || job.ready())) { least = d; best = job; }
    }
    if (best) {
      queue.splice(queue.indexOf(best), 1);
      best.steps = best.work();
    }
    return best;
  }

  // One small step. False when there is nothing (left) to do.
  function step() {
    if (!current) current = next();
    if (!current) return false;
    const job = current;
    if (job.steps.next().done) {
      done++;
      if (current === job) current = null;
    }
    return true;
  }

  Game.jobs = {
    add: function (job) {
      job.cancel = function () {
        if (current === job) { current = null; return; }
        const i = queue.indexOf(job);
        if (i >= 0) queue.splice(i, 1);
      };
      queue.push(job);
      return job;
    },
    run: function () {
      const start = performance.now(), before = done;
      const soon = queue.some(function (job) { return job.near() < SOON; }) || (current && current.near() < SOON);
      const until = start + (soon ? HURRY : SLICE);
      // A finished piece goes to the graphics card this frame, which
      // takes time too: one at a time.
      while (performance.now() < until && (soon || done === before) && step()) { /* go on */ }
    },
    finish: function () { while (step()) { /* go on */ } },
    get done() { return done; },
    get waiting() { return queue.length + (current ? 1 : 0); },
  };
})();
