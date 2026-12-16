// Pure tracking logic (no DOM) so it can be tested tick by tick.
const norm = (a) => ((a % 360) + 360) % 360;
const shortest = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const isUpper = (a) => Math.sin((a * Math.PI) / 180) < 0; // 180..360 = upper half on screen

export class Brain {
  constructor(frames, spokeCount) {
    this.frames = frames; // [{f, a}] sorted by angle
    this.SP = spokeCount - 1; // last spoke index (looking up)
    this.lut = new Int16Array(720);
    for (let k = 0; k < 720; k++) {
      const a = k * 0.5;
      let best = 0, bd = 1e9;
      for (let i = 0; i < frames.length; i++) {
        const d = Math.abs(shortest(frames[i].a - a));
        if (d < bd) { bd = d; best = i; }
      }
      this.lut[k] = best;
    }
    this.shown = this.frameAt(90); this.cur = 90; this.idle = 90; this.mode = 'track'; this.spoke = 0; this.dir = 1;
  }
  frameAt(a) { return this.lut[Math.round(norm(a) * 2) % 720]; }
  ease(tgt, dt) {
    const d = shortest(tgt - this.cur);
    let step = d * (1 - Math.pow(1 - 0.16, dt * 60));
    const cap = 420 * dt;
    step = Math.max(-cap, Math.min(cap, step));
    this.cur = norm(this.cur + step);
  }
  // inp: {moved, dx, dy, radius, scrolling}
  step(dt, inp) {
    let tgt;
    if (!inp.moved) { this.idle = norm(this.idle + 30 * dt); tgt = this.idle; }
    else if (inp.scrolling) tgt = 90;
    else tgt = norm((Math.atan2(inp.dy, inp.dx) * 180) / Math.PI);
    const dist = Math.hypot(inp.dx || 0, inp.dy || 0);
    const R = inp.radius * (this.mode === 'track' ? 1 : 1.15);
    const inside = !!inp.moved && !inp.scrolling && dist < R;

    switch (this.mode) {
      case 'track':
        this.ease(tgt, dt);
        if (inside) this.mode = isUpper(this.cur) ? 'toSpoke' : 'toDown';
        break;
      case 'toSpoke': // turn to where the spoke starts (looking up), then play it backwards
        this.ease(270, dt);
        if (!inside) this.mode = 'track';
        else if (Math.abs(shortest(270 - this.cur)) < 3) { this.mode = 'spoke'; this.spoke = this.SP; this.dir = -1; }
        break;
      case 'toDown':
        this.ease(90, dt);
        if (!inside) this.mode = 'track';
        else if (Math.abs(shortest(90 - this.cur)) < 3) this.mode = 'center';
        break;
      case 'center':
        if (!inside) {
          if (isUpper(tgt)) { this.mode = 'spoke'; this.spoke = 0; this.dir = 1; }
          else { this.mode = 'track'; this.cur = 90; this.shown = this.frameAt(90); }
        }
        break;
      case 'spoke':
        this.dir = inside ? -1 : 1; // change of mind reverses the clip
        this.spoke += this.dir * 40 * dt;
        if (this.spoke <= 0) { this.spoke = 0; this.mode = 'center'; }
        else if (this.spoke >= this.SP) { this.spoke = this.SP; this.mode = 'track'; this.cur = 270; this.shown = this.frameAt(270); }
        break;
    }
    if (this.mode === 'center') return { kind: 'center' };
    if (this.mode === 'spoke') return { kind: 'spoke', index: Math.min(this.SP, Math.max(0, Math.floor(this.spoke))) };
    // walk through neighbouring stills: never more than 3 frames per 60fps tick
    const n = this.frames.length, want = this.frameAt(this.cur);
    let d = want - this.shown; if (d > n / 2) d -= n; if (d < -n / 2) d += n;
    const cap = Math.max(1, Math.round(3 * dt * 60));
    this.shown = (this.shown + Math.max(-cap, Math.min(cap, d)) + n) % n;
    return { kind: 'frame', index: this.shown };
  }
}
