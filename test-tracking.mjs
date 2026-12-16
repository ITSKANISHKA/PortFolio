import fs from 'fs';
import { Brain } from './src/core.js';
const j = JSON.parse(fs.readFileSync('public/frames.json'));
let b;
const dt = 1 / 60, R = 0.12 * 1440;
const log = (label, ticks, inp, start = 90) => {
  b = new Brain(j.frames, j.spokes.length); b.cur = start; b.idle = start; b.shown = b.frameAt(start);
  const seq = [];
  for (let i = 0; i < ticks; i++) {
    const r = b.step(dt, inp);
    seq.push(r.kind === 'frame' ? r.index : r.kind === 'center' ? 'C' : 's' + r.index);
  }
  const jumps = []; let prev = null;
  for (const s of seq) { if (typeof s === 'number' && typeof prev === 'number') jumps.push(Math.min(Math.abs(s - prev), j.frames.length - Math.abs(s - prev))); prev = s; }
  console.log(`\n${label}\n  ${seq.join(' ')}\n  max frames moved per tick (tracking only): ${jumps.length ? Math.max(...jumps) : '-'}`);
};
log('idle look-around (no mouse yet), 30 ticks', 30, { moved: false, radius: R });
log('big turn: cursor jumps far left', 40, { moved: true, dx: -700, dy: 0, radius: R });
log('big turn: cursor jumps far right', 40, { moved: true, dx: 700, dy: 0, radius: R });
log('cursor moves onto face from above (should turn up, then play spoke back to center)', 70, { moved: true, dx: 0, dy: 0, radius: R }, 300);
log('cursor leaves upward (spoke forward, then tracking)', 50, { moved: true, dx: 0, dy: -500, radius: R });
log('page scrolling in hero -> look down', 60, { moved: true, dx: 0, dy: -500, radius: R, scrolling: true });
