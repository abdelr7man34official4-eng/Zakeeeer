// بركة الكوي: سمك يسبح بنعومة ويلحق مؤشرك (أو إصبعك)، زنابق لوتس تُفتح بعدد عاداتك المنجزة، وفوانيس صغيرة.
// الجزء الأول (createPond) لا يعرف شيئاً عن الصفحة فيمكن اختباره، والثاني (mountPond) يربطه بعنصر canvas.

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function turn(from, to, max) { let d = ((to - from + Math.PI) % TAU + TAU) % TAU - Math.PI; return from + clamp(d, -max, max); }

const KOI = [
  { base: "#ff7a2f", patch: "#fff6ea", dark: "#2a2230", tail: "rgba(255,140,60,.8)", size: 24 },
  { base: "#fff3e4", patch: "#ff6a1f", dark: "#ff9a3a", tail: "rgba(255,244,230,.85)", size: 21 },
  { base: "#ffa62f", patch: "#fff6ea", dark: "#ff5a1f", tail: "rgba(255,170,60,.8)", size: 20 },
  { base: "#ff5f2e", patch: "#ffd98a", dark: "#2a2230", tail: "rgba(255,110,60,.8)", size: 22 },
  { base: "#fbefe3", patch: "#ff7a2f", dark: "#2a2230", tail: "rgba(255,240,225,.85)", size: 18 },
  { base: "#ff8a3d", patch: "#fff6ea", dark: "#ff4d1f", tail: "rgba(255,150,70,.8)", size: 17 },
];
const SEGMENTS = 14;
const WIDTH = [0.55, 0.8, 1, 1, 0.95, 0.85, 0.72, 0.6, 0.48, 0.38, 0.3, 0.22, 0.15, 0.1];

export function createPond({ width = 900, height = 240, seed = 7, fishCount = 6 } = {}) {
  const rand = rng(seed);
  let W = width, H = height, time = 0, rippleClock = 0;
  const pointer = { x: 0, y: 0, active: false, idle: 99 };
  const ripples = [];
  let lotusTotal = 6, lotusOpen = 6;

  const pads = Array.from({ length: 9 }, () => ({ fx: rand(), fy: 0.12 + rand() * 0.78, r: 15 + rand() * 13, rot: rand() * TAU, ph: rand() * TAU }));
  const lotus = Array.from({ length: 12 }, () => ({ fx: 0.06 + rand() * 0.88, fy: 0.16 + rand() * 0.68, ph: rand() * TAU, rot: rand() * TAU }));
  const sparks = Array.from({ length: 16 }, () => ({ x: rand(), y: rand(), vx: (rand() - .5) * 0.02, vy: (rand() - .5) * 0.02, ph: rand() * TAU }));
  const fish = Array.from({ length: fishCount }, (_, i) => {
    const k = KOI[i % KOI.length];
    const x = rand() * W, y = rand() * H, heading = rand() * TAU;
    const L = k.size * 0.42;
    return {
      ...k, L, heading, speed: 34 + rand() * 20, ph: rand() * TAU, off: rand() * TAU, orbit: 26 + rand() * 60, wander: { x: rand() * W, y: rand() * H, t: 0 },
      spine: Array.from({ length: SEGMENTS }, (_, j) => ({ x: x - Math.cos(heading) * L * j, y: y - Math.sin(heading) * L * j })),
      patches: Array.from({ length: 5 }, () => ({ at: 1 + Math.floor(rand() * 7), dx: (rand() - .5) * k.size * .5, r: k.size * (.3 + rand() * .32), c: rand() > .35 ? k.patch : k.dark })),
    };
  });
  const lotusSlots = () => lotus.slice(0, Math.max(1, Math.min(lotus.length, lotusTotal)));

  function ripple(x, y, power = 1) { ripples.push({ x, y, r: 2, life: 1, power }); if (ripples.length > 14) ripples.shift(); }

  function step(dt) {
    dt = clamp(dt, 0, 0.05); time += dt; pointer.idle += dt; rippleClock += dt;
    const follow = pointer.active || pointer.idle < 2.5;
    for (const f of fish) {
      const head = f.spine[0];
      let tx, ty, slow = 1;
      if (follow) {
        const a = f.off + time * 0.5 * (f.ph > 3 ? -1 : 1);
        tx = pointer.x + Math.cos(a) * f.orbit; ty = pointer.y + Math.sin(a) * f.orbit * 0.7;
        const d = Math.hypot(tx - head.x, ty - head.y);
        slow = clamp(d / 90, 0.35, 1.5);
      } else {
        f.wander.t -= dt;
        if (f.wander.t <= 0 || Math.hypot(f.wander.x - head.x, f.wander.y - head.y) < 24) { f.wander = { x: 30 + rand() * (W - 60), y: 24 + rand() * (H - 48), t: 3 + rand() * 4 }; }
        tx = f.wander.x; ty = f.wander.y;
      }
      f.heading = turn(f.heading, Math.atan2(ty - head.y, tx - head.x), 2.4 * dt);
      const v = f.speed * slow;
      head.x += Math.cos(f.heading) * v * dt; head.y += Math.sin(f.heading) * v * dt;
      head.x = clamp(head.x, 6, W - 6); head.y = clamp(head.y, 6, H - 6);
      for (let i = 1; i < SEGMENTS; i++) {
        const p = f.spine[i - 1], q = f.spine[i];
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
        q.x = p.x + (dx / d) * f.L; q.y = p.y + (dy / d) * f.L;
      }
      if (v > 55 && rippleClock > 0.35 && rand() < 0.04) ripple(head.x, head.y, 0.5);
    }
    for (const r of ripples) { r.r += (38 + 30 * r.power) * dt; r.life -= dt * (0.55 / Math.max(.5, r.power)); }
    while (ripples.length && ripples[0].life <= 0) ripples.shift();
    for (const s of sparks) { s.x = (s.x + s.vx * dt + 1) % 1; s.y = (s.y + s.vy * dt + 1) % 1; }
    if (rippleClock > 0.35) rippleClock = 0;
  }

  function draw(ctx) {
    ctx.clearRect(0, 0, W, H);
    // الماء
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#0b1738"); g.addColorStop(0.5, "#16306a"); g.addColorStop(1, "#0d2350");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // أضواء دافئة تتحرك على السطح
    for (const [fx, fy, rad, col, sp] of [[0.28, 0.45, 0.34, "255,168,70", 0.35], [0.74, 0.5, 0.3, "255,140,60", 0.27]]) {
      const x = W * fx + Math.sin(time * sp) * 26, y = H * fy + Math.cos(time * sp * 1.3) * 16, r = Math.max(W, H) * rad;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(${col},.55)`); rg.addColorStop(0.45, `rgba(${col},.16)`); rg.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    }
    // خطوط ضوء متكسرة
    ctx.strokeStyle = "rgba(160,200,255,.07)"; ctx.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) { ctx.beginPath(); const y = ((i + 0.5) / 9) * H; for (let x = 0; x <= W; x += 14) { const yy = y + Math.sin(x * 0.03 + time * 0.8 + i) * 5; x ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); } ctx.stroke(); }
    for (const f of fish) drawKoi(ctx, f);
    for (const p of pads) drawPad(ctx, p);
    lotusSlots().forEach((l, i) => drawLotus(ctx, l, i < lotusOpen));
    for (const r of ripples) { ctx.strokeStyle = `rgba(200,225,255,${clamp(r.life, 0, 1) * 0.55})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke(); }
    for (const s of sparks) { const a = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.4 + s.ph)); ctx.fillStyle = `rgba(255,226,140,${a * 0.9})`; ctx.beginPath(); ctx.arc(s.x * W, s.y * H, 1.8, 0, TAU); ctx.fill(); }
  }

  function drawPad(ctx, p) {
    const x = p.fx * W, y = p.fy * H, r = p.r * (1 + Math.sin(time * 0.9 + p.ph) * 0.025);
    ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot + Math.sin(time * 0.3 + p.ph) * 0.05);
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(2, 3, r, r * 0.95, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "#2f7050"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, 0.35, TAU - 0.35); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(120,200,150,.35)"; ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.2, r * 0.55, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawLotus(ctx, l, open) {
    const x = l.fx * W, y = l.fy * H, bob = 1 + Math.sin(time * 1.1 + l.ph) * 0.03;
    ctx.save(); ctx.translate(x, y); ctx.scale(bob, bob); ctx.rotate(l.rot);
    if (open) {
      const gl = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
      gl.addColorStop(0, "rgba(255,240,200,.55)"); gl.addColorStop(1, "rgba(255,240,200,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fill();
      for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 8; i++) {
        ctx.save(); ctx.rotate((i / 8) * TAU + ring * 0.4); ctx.fillStyle = ring ? "#fff8f2" : "#ffe9f1";
        ctx.beginPath(); ctx.ellipse(0, -(ring ? 7 : 11), 4.6, ring ? 8 : 11, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(244,167,190,.55)"; ctx.beginPath(); ctx.ellipse(0, -(ring ? 12 : 18), 2.4, 3.4, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = "#ffd75e"; ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = "rgba(60,90,70,.9)"; ctx.beginPath(); ctx.ellipse(0, 0, 7, 9, 0, 0, TAU); ctx.fill();
      for (let i = -1; i <= 1; i++) { ctx.save(); ctx.rotate(i * 0.5); ctx.fillStyle = "#d9a3bb"; ctx.beginPath(); ctx.ellipse(0, -5, 3.2, 8, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    }
    ctx.restore();
  }

  function drawKoi(ctx, f) {
    const sway = Math.min(1, 0.4 + (f.spine[0].x === undefined ? 0 : 0.6));
    const pts = f.spine.map((p, i) => {
      const prev = f.spine[Math.max(0, i - 1)], next = f.spine[Math.min(SEGMENTS - 1, i + 1)];
      let nx = -(next.y - prev.y), ny = next.x - prev.x; const d = Math.hypot(nx, ny) || 1; nx /= d; ny /= d;
      const wave = Math.sin(time * 5.2 - i * 0.55 + f.ph) * f.size * 0.16 * (i / SEGMENTS) * sway;
      return { x: p.x + nx * wave, y: p.y + ny * wave, nx, ny, w: f.size * 0.6 * WIDTH[i] };
    });
    const tail = pts[SEGMENTS - 1], before = pts[SEGMENTS - 3];
    const tAng = Math.atan2(tail.y - before.y, tail.x - before.x), tSway = Math.sin(time * 5.2 - SEGMENTS * 0.55 + f.ph) * 0.45;
    ctx.save();
    ctx.globalAlpha = 0.97;
    // الذيل
    ctx.save(); ctx.translate(tail.x, tail.y); ctx.rotate(tAng + tSway);
    ctx.fillStyle = f.tail;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(f.size * 0.5, -f.size * 0.7, f.size * 1.1, -f.size * 0.75, f.size * 1.25, -f.size * 0.3);
    ctx.quadraticCurveTo(f.size * 0.85, 0, f.size * 1.25, f.size * 0.3); ctx.bezierCurveTo(f.size * 1.1, f.size * 0.75, f.size * 0.5, f.size * 0.7, 0, 0); ctx.fill(); ctx.restore();
    // الزعانف الصدرية
    const fin = pts[3], finAng = Math.atan2(pts[3].y - pts[1].y, pts[3].x - pts[1].x), flap = 0.85 + Math.sin(time * 4 + f.ph) * 0.22;
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(fin.x + fin.nx * fin.w * 0.8 * side, fin.y + fin.ny * fin.w * 0.8 * side); ctx.rotate(finAng + side * flap);
      ctx.fillStyle = "rgba(255,240,225,.7)"; ctx.beginPath(); ctx.ellipse(f.size * 0.32, 0, f.size * 0.42, f.size * 0.13, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
    // الجسم
    ctx.beginPath();
    const left = pts.map((p) => [p.x + p.nx * p.w, p.y + p.ny * p.w]), right = pts.map((p) => [p.x - p.nx * p.w, p.y - p.ny * p.w]).reverse();
    const outline = [...left, ...right];
    ctx.moveTo(outline[0][0], outline[0][1]);
    for (let i = 1; i < outline.length - 1; i++) ctx.quadraticCurveTo(outline[i][0], outline[i][1], (outline[i][0] + outline[i + 1][0]) / 2, (outline[i][1] + outline[i + 1][1]) / 2);
    const headTip = [pts[0].x + (pts[0].x - pts[1].x) * 0.7, pts[0].y + (pts[0].y - pts[1].y) * 0.7];
    ctx.quadraticCurveTo(headTip[0], headTip[1], outline[0][0], outline[0][1]);
    ctx.closePath(); ctx.fillStyle = f.base; ctx.fill();
    ctx.save(); ctx.clip();
    for (const pt of f.patches) { const p = pts[pt.at]; ctx.fillStyle = pt.c; ctx.beginPath(); ctx.arc(p.x + p.nx * pt.dx, p.y + p.ny * pt.dx, pt.r, 0, TAU); ctx.fill(); }
    ctx.restore();
    // العينان
    ctx.fillStyle = "#1c1722";
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(pts[0].x + pts[0].nx * pts[0].w * 0.55 * side, pts[0].y + pts[0].ny * pts[0].w * 0.55 * side, Math.max(1, f.size * 0.07), 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  return {
    step, draw, ripple,
    get fish() { return fish; },
    resize(w, h) { const sx = w / W, sy = h / H; W = w; H = h; for (const f of fish) for (const p of f.spine) { p.x *= sx; p.y *= sy; } },
    setPointer(x, y, active = true) { pointer.x = x; pointer.y = y; pointer.active = active; if (active) pointer.idle = 0; },
    setLotus(total, open) { lotusTotal = total > 0 ? total : 6; lotusOpen = total > 0 ? open : lotusTotal; },
    size: () => [W, H],
  };
}

/** يربط البركة بعنصر canvas: حجم واضح على الشاشات الحادة، توقف عند الاختفاء، ويحترم تقليل الحركة */
export function mountPond(canvas, host = canvas, { reduced = false, create = createPond } = {}) {
  const ctx = canvas.getContext?.("2d");
  const pond = create({ width: canvas.clientWidth || 900, height: canvas.clientHeight || 240 });
  if (!ctx) return { pond, redraw() {}, destroy() {} }; // متصفح بدون canvas: نترك الخلفية الزرقاء فقط
  let raf = 0, last = 0, visible = true, dead = false;

  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth || 900, h = canvas.clientHeight || 240;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pond.resize(w, h);
    pond.draw(ctx);
  }
  function frame(now) {
    raf = 0;
    if (dead || !visible || document.hidden) return;
    pond.step(last ? (now - last) / 1000 : 0.016); last = now;
    pond.draw(ctx);
    raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!reduced && !raf && !dead) { last = 0; raf = requestAnimationFrame(frame); } };

  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const move = (e) => { if (reduced) return; const [x, y] = local(e); pond.setPointer(x, y, e.pointerType !== "touch"); };
  const down = (e) => { const [x, y] = local(e); pond.ripple(x, y, 1.6); pond.setPointer(x, y, e.pointerType !== "touch"); };
  const leave = () => pond.setPointer(0, 0, false);
  host.addEventListener("pointermove", move); host.addEventListener("pointerdown", down); host.addEventListener("pointerleave", leave);
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null; ro?.observe(canvas);
  const io = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; if (visible) start(); }) : null; io?.observe(canvas);
  const vis = () => { if (!document.hidden) start(); };
  document.addEventListener("visibilitychange", vis);
  fit(); start();

  return {
    pond,
    redraw: () => pond.draw(ctx),
    destroy() { dead = true; cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect(); document.removeEventListener("visibilitychange", vis); host.removeEventListener("pointermove", move); host.removeEventListener("pointerdown", down); host.removeEventListener("pointerleave", leave); },
  };
}
