import './style.css';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/dancing-script';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { Brain } from './core.js';

// Put your email here to show it in the contact section. Left empty, GitHub is shown instead.
const CONFIG = { email: 'Itskanishka.06@gmail.com' };

gsap.registerPlugin(ScrollTrigger);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduce) document.documentElement.classList.add('rm');

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- contact line ---------- */
if (CONFIG.email) { const m = $('#mail'); m.href = 'mailto:' + CONFIG.email; m.textContent = CONFIG.email; }

/* ---------- load + decode every still before showing the page ---------- */
const meta = await (await fetch('/frames.json')).json();
document.documentElement.style.setProperty('--wall', meta.bg);
const names = reduce ? ['center.webp'] : [...new Set([...meta.frames.map((f) => f.f), ...meta.spokes, 'center.webp'])];
const imgs = {};
let loaded = 0;
await Promise.all(names.map(async (n) => {
  const im = new Image(); im.src = '/frames/' + n;
  try { await im.decode(); } catch { await new Promise((r) => { im.onload = im.onerror = r; }); }
  imgs[n] = im; loaded++;
  $('#loader').style.setProperty('--p', (loaded / names.length).toFixed(3));
}));
const center = imgs['center.webp'];

/* ---------- tracker (one per canvas) ---------- */
class Tracker {
  constructor(canvas, kind) {
    this.c = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
    this.kind = kind; this.last = null; this.visible = kind === 'hero';
    this.brain = reduce ? null : new Brain(meta.frames, meta.spokes.length);
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.W = this.c.clientWidth; this.H = this.c.clientHeight;
    this.c.width = Math.round(this.W * this.dpr); this.c.height = Math.round(this.H * this.dpr);
    this.last = null;
    if (reduce) this.draw(center);
  }
  rect() { // where the 1280x720 still lands on screen (hero: cover, nudged right)
    const s = Math.max(this.W / meta.w, this.H / meta.h), dw = meta.w * s, dh = meta.h * s;
    return { dx: (this.W - dw) / 2 + this.W * 0.06, dy: (this.H - dh) / 2, dw, dh };
  }
  face() {
    const b = this.c.getBoundingClientRect();
    if (this.kind === 'hero') { const r = this.rect(); return { x: b.left + r.dx + r.dw * meta.face[0], y: b.top + r.dy + r.dh * meta.face[1], R: innerWidth * 0.12 }; }
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, R: b.width * 0.55 };
  }
  draw(img) {
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = meta.bg; ctx.fillRect(0, 0, this.W, this.H);
    if (this.kind === 'hero') { const r = this.rect(); ctx.drawImage(img, r.dx, r.dy, r.dw, r.dh); }
    else ctx.drawImage(img, 390, 0, 500, 500, 0, 0, this.W, this.H); // zoom on the face
  }
  tick(dt, mouse, scrolling) {
    if (!this.brain) return;
    const f = this.face();
    const out = this.brain.step(dt, { moved: mouse.moved, dx: mouse.x - f.x, dy: mouse.y - f.y, radius: f.R, scrolling });
    const key = out.kind === 'center' ? 'c' : out.kind === 'spoke' ? 's' + out.index : 'f' + out.index;
    if (key === this.last) return; // exactly ONE still per tick, full opacity, never blended
    this.last = key;
    const name = out.kind === 'center' ? 'center.webp' : out.kind === 'spoke' ? meta.spokes[out.index] : meta.frames[out.index].f;
    this.draw(imgs[name]);
    this.shown = name;
  }
}
const hero = new Tracker($('#heroCanvas'), 'hero');
const face = new Tracker($('#faceCanvas'), 'face');
window.__tracking = { hero, face }; // handy for debugging in the console

const mouse = { x: innerWidth / 2, y: innerHeight / 2, moved: false };
addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.moved = true; }, { passive: true });

/* ---------- smooth scroll ---------- */
let lenis = null, lastScroll = 0;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.1 });
  lenis.on('scroll', () => { lastScroll = performance.now(); ScrollTrigger.update(); });
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
$$('.menu a').forEach((a) => a.addEventListener('click', (e) => {
  const t = $(a.getAttribute('href')); if (!t) return;
  e.preventDefault(); lenis ? lenis.scrollTo(t, { duration: 1.4 }) : t.scrollIntoView();
}));
$$('a[href="#contact"].btn').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); lenis ? lenis.scrollTo('#contact', { duration: 1.6 }) : $('#contact').scrollIntoView(); }));

/* ---------- render loop ---------- */
let faceVisible = false;
new IntersectionObserver((es) => { faceVisible = es[0].isIntersecting; }).observe($('.contact'));
let prev = performance.now();
if (!reduce) {
  const loop = (now) => {
    const dt = Math.min((now - prev) / 1000, 0.05); prev = now;
    const heroOn = scrollY < innerHeight * 1.2;
    const scrolling = now - lastScroll < 260 && scrollY > 2 && scrollY < innerHeight;
    if (heroOn) hero.tick(dt, mouse, scrolling);
    if (faceVisible) face.tick(dt, mouse, false);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
// exposed so the tick can be driven at exactly 1/60 s for testing
window.__tick = (dt = 1 / 60) => { hero.tick(dt, mouse, false); return hero.shown; };

/* ---------- custom cursor ---------- */
if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
  const dot = $('.cur-dot'), ring = $('.cur-ring'); let rx = 0, ry = 0;
  addEventListener('pointermove', (e) => {
    document.body.classList.add('cur-on');
    dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    document.body.classList.toggle('cur-cream', el?.closest('[data-bg]')?.dataset.bg === 'cream');
    ring.classList.toggle('big', !!el?.closest('a,[data-hover]'));
  }, { passive: true });
  let n = 0;
  gsap.ticker.add(() => {
    if (++n % 8 === 0) { const el = document.elementFromPoint(mouse.x, mouse.y); document.body.classList.toggle('cur-cream', el?.closest('[data-bg]')?.dataset.bg === 'cream'); }
    rx += (mouse.x - rx) * 0.16; ry += (mouse.y - ry) * 0.16; ring.style.transform = `translate(${rx}px,${ry}px)`;
  });
  document.addEventListener('pointerleave', () => document.body.classList.remove('cur-on'));
}

/* ---------- page animation ---------- */
const words = $('#statement').textContent.trim().split(/\s+/);
$('#statement').innerHTML = words.map((w) => `<span class="w">${w}</span>`).join(' ');
$('#statement').setAttribute('aria-label', words.join(' '));

if (!reduce) {
  gsap.timeline({ scrollTrigger: { trigger: '.about', start: 'top top', end: '+=170%', pin: true, scrub: true } })
    .to('.statement .w', { opacity: 1, stagger: 0.12, duration: 0.3, ease: 'none' });

  $$('.skills .row').forEach((row, i) => {
    const W = innerWidth, a = i % 2 ? -0.32 * W : 0.04 * W, b = i % 2 ? 0.04 * W : -0.32 * W;
    gsap.fromTo(row, { x: a }, { x: b, ease: 'none', scrollTrigger: { trigger: '.skills', start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  const track = $('.track');
  const dist = () => Math.max(0, track.scrollWidth - innerWidth);
  gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: '.work', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: true, invalidateOnRefresh: true } });

  gsap.fromTo('.tl-line u', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.timeline', start: 'top 70%', end: 'bottom 70%', scrub: true } });
  $$('.t-row').forEach((r) => gsap.from(r, { x: 70, opacity: 0, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: r, start: 'top 86%', toggleActions: 'play none none reverse' } }));

  const c = gsap.timeline({ scrollTrigger: { trigger: '.contact', start: 'top 55%', toggleActions: 'play none none reverse' } });
  c.from('.window', { scale: 0, duration: 1.1, ease: 'back.out(1.9)' })
    .from(['.mail', '.links', '.sign'], { y: 24, opacity: 0, duration: 0.6, stagger: 0.12, ease: 'power3.out' }, '-=0.5');
}
addEventListener('load', () => ScrollTrigger.refresh());

/* ---------- reveal ---------- */
requestAnimationFrame(() => { $('#loader').classList.add('out'); setTimeout(() => $('#loader').remove(), 700); });
