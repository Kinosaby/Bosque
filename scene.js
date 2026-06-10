
const canvas = document.getElementById("scene-canvas");
const ctx = canvas.getContext("2d");
const poemEl = document.getElementById("poem-line");
const flashEl = document.getElementById("thunder-flash");

const TAU = Math.PI * 2;

// Pre-computed star positions (avoid per-frame modulo math)
const starData = Array.from({ length: 34 }, (_, i) => ({
  x: ((i * 83.17) % 100) / 100,
  y: 0.035 + ((i * 47.31) % 32) / 100,
  large: i % 7 === 0,
  pSpeed: 0.8 + (i % 4) * 0.12,
  pOff: i
}));

// Gradient caches — nulled on resize so they rebuild with new dimensions
let skyGradCache = null;
let waterGradCache = null;
let fogGradCache = null;
let silhouetteGradCache = null;
let cityFogGradCache = null;
let shoreGradCache = null;
let cloudGradients = [];
let cloudGradCache = null;

const poems = [
  "el mundo calla cuando tu frente toca la mia",
  "dos latidos, una sola orilla",
  "los cerezos guardan lo que nunca dijimos",
  "la lluvia cae lejos cuando me abrazas",
  "tu mano encuentra la mia incluso a oscuras",
  "esta noche el viento pronuncia nuestros nombres",
  "las luciernagas saben que elegimos quedarnos",
  "en el agua tiembla un reflejo de nosotros",
  "Bajo la luz de MoonCherry, nuestro instante eterno."
];

const state = {
  width: 0,
  height: 0,
  dpr: 1,
  time: 0,
  lastTime: 0,
  mouse: { x: 0.5, y: 0.5 },
  rain: { active: true, drops: [] },
  wind: { active: true, value: 0, target: 0, gust: 0 },
  fireflies: { active: true, bugs: [] },
  lightning: { active: true, next: 5, flashActive: false },
  petals: [],
  ripples: [],
  poemIndex: 0,
  poemElapsed: 0
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerp(a, b, amount) {
  return a + (b - a) * amount;
}

function random(min, max) {
  return min + Math.random() * (max - min);
}

function resize() {
  state.width = window.innerWidth;
  state.height = window.innerHeight;
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(state.width * state.dpr);
  canvas.height = Math.round(state.height * state.dpr);
  canvas.style.width = `${state.width}px`;
  canvas.style.height = `${state.height}px`;
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  skyGradCache = null;
  waterGradCache = null;
  fogGradCache = null;
  silhouetteGradCache = null;
  cityFogGradCache = null;
  shoreGradCache = null;
  cloudGradients = [];
  cloudGradCache = null;
  initParticles();
}

function initParticles() {
  state.rain.drops = Array.from({ length: 160 }, () => makeDrop(true));
  state.fireflies.bugs = Array.from({ length: 22 }, makeFirefly);
  state.petals = Array.from({ length: 38 }, () => makePetal(true));
}

function makeDrop(randomY = false) {
  return {
    x: random(-120, state.width + 120),
    y: randomY ? random(-20, state.height) : random(-80, -15),
    length: random(10, 27),
    speed: random(650, 1050),
    alpha: random(0.18, 0.55),
    width: random(0.45, 1.15)
  };
}

function makeFirefly() {
  return {
    x: random(state.width * 0.08, state.width * 0.92),
    y: random(state.height * 0.35, state.height * 0.78),
    anchorX: random(state.width * 0.08, state.width * 0.92),
    anchorY: random(state.height * 0.35, state.height * 0.78),
    vx: random(-7, 7),
    vy: random(-5, 5),
    phase: random(0, TAU),
    pulse: random(0.75, 1.65),
    size: random(1, 2.2),
    trail: []
  };
}

function makePetal(randomY = false) {
  const side = Math.random() > 0.5 ? 1 : -1;
  return {
    x: side > 0 ? random(state.width * 0.55, state.width) : random(0, state.width * 0.45),
    y: randomY ? random(-40, state.height * 0.84) : random(-60, -10),
    size: random(2.5, 6),
    speed: random(14, 38),
    drift: random(-8, 10),
    rotation: random(0, TAU),
    spin: random(-2.1, 2.1),
    phase: random(0, TAU),
    alpha: random(0.35, 0.82),
    color: Math.random() > 0.35 ? "#efb3bf" : "#f5d4d7"
  };
}

function drawSky() {
  const { width: w, height: h } = state;
  // Cache the linear gradient — recreated only after resize
  if (!skyGradCache) {
    skyGradCache = ctx.createLinearGradient(0, 0, 0, h);
    skyGradCache.addColorStop(0, "#08000f"); // Gothic dark purple
    skyGradCache.addColorStop(0.48, "#140520");
    skyGradCache.addColorStop(0.76, "#220836");
    skyGradCache.addColorStop(1, "#0a0012");
  }
  ctx.fillStyle = skyGradCache;
  ctx.fillRect(0, 0, w, h);

  const haze = ctx.createRadialGradient(w * 0.68, h * 0.22, 10, w * 0.68, h * 0.22, w * 0.48);
  haze.addColorStop(0, "rgba(164, 183, 207, 0.11)");
  haze.addColorStop(0.5, "rgba(102, 128, 151, 0.04)");
  haze.addColorStop(1, "rgba(20, 28, 44, 0)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, w, h * 0.75);
}

function drawMoonAndStars() {
  const { width: w, height: h, time: t } = state;
  const mx = w * 0.82; // Shifted right so clouds don't block it
  const my = h * 0.16;
  const radius = clamp(Math.min(w, h) * 0.032, 19, 32);

  const glow = ctx.createRadialGradient(mx, my, radius * 0.4, mx, my, radius * 4.8);
  glow.addColorStop(0, "rgba(220, 30, 45, 0.28)");
  glow.addColorStop(0.35, "rgba(160, 20, 30, 0.12)");
  glow.addColorStop(1, "rgba(80, 10, 15, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(mx, my, radius * 4.8, 0, TAU);
  ctx.fill();

  ctx.fillStyle = "rgba(230, 45, 60, 0.95)";
  ctx.beginPath();
  ctx.arc(mx, my, radius, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(90, 15, 20, 0.45)";
  ctx.beginPath();
  ctx.arc(mx + radius * 0.28, my - radius * 0.18, radius * 0.19, 0, TAU);
  ctx.fill();

  // Use pre-computed positions + globalAlpha (avoids template-literal churn)
  ctx.fillStyle = "rgb(235, 240, 248)";
  for (const star of starData) {
    const pulse = 0.35 + Math.sin(t * star.pSpeed + star.pOff) * 0.18;
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.arc(star.x * w, star.y * h, star.large ? 1.15 : 0.65, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawDistantShore() {
  const { width: w, height: h, time: t } = state;
  const horizon = h * 0.64;

  ctx.fillStyle = "#120a17"; // Darker gothic shore
  ctx.beginPath();
  ctx.moveTo(0, horizon + 12);
  for (let x = 0; x <= w; x += 28) {
    const y = horizon - 14 - Math.sin(x * 0.015) * 7 - Math.sin(x * 0.041) * 5;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, horizon + 45);
  ctx.lineTo(0, horizon + 45);
  ctx.closePath();
  ctx.fill();

  // Islands for the distant trees
  ctx.beginPath();
  ctx.ellipse(w * 0.15, horizon + 5, w * 0.12, h * 0.03, 0, 0, TAU);
  ctx.ellipse(w * 0.85, horizon + 5, w * 0.12, h * 0.03, 0, 0, TAU);
  ctx.fill();

  if (!fogGradCache) {
    fogGradCache = ctx.createLinearGradient(0, horizon - 50, 0, horizon + 55);
    fogGradCache.addColorStop(0, "rgba(170, 190, 201, 0)");
    fogGradCache.addColorStop(0.5, "rgba(158, 180, 191, 0.1)");
    fogGradCache.addColorStop(1, "rgba(80, 105, 111, 0)");
  }
  ctx.fillStyle = fogGradCache;
  ctx.fillRect(0, horizon - 55, w, 120);

  ctx.strokeStyle = "rgba(190, 207, 210, 0.05)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    const y = horizon + i * 5 + Math.sin(t + i) * 1.4;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.25, y + 3, w * 0.68, y - 3, w, y);
    ctx.stroke();
  }
}

function drawWater() {
  const { width: w, height: h, time: t } = state;
  const top = h * 0.65;
  // Cache water gradient — recreated only after resize
  if (!waterGradCache) {
    waterGradCache = ctx.createLinearGradient(0, top, 0, h);
    waterGradCache.addColorStop(0, "#233d45");
    waterGradCache.addColorStop(0.38, "#172f3a");
    waterGradCache.addColorStop(1, "#0c1d29");
  }
  ctx.fillStyle = waterGradCache;
  ctx.fillRect(0, top, w, h - top);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, w, h - top);
  ctx.clip();

  // Moon reflection ripples — reduced from 38 to 18 strokes
  const moonX = w * 0.74;
  for (let i = 0; i < 18; i++) {
    const y = top + 8 + i * (h - top) / 17;
    const progress = (y - top) / (h - top);
    const spread = 12 + progress * w * 0.11;
    const offset = Math.sin(t * 1.25 + i * 1.7) * (3 + progress * 7);
    const alpha = (1 - progress) * 0.1 + 0.025;
    ctx.strokeStyle = `rgba(238, 230, 207, ${alpha})`;
    ctx.lineWidth = 1 + progress * 0.7;
    ctx.beginPath();
    ctx.moveTo(moonX - spread + offset, y);
    ctx.bezierCurveTo(moonX - spread * 0.3, y - 2, moonX + spread * 0.25, y + 2, moonX + spread + offset, y);
    ctx.stroke();
  }

  // Wave layers — reduced from 3×13 paths to 2×7 with wider step (39→14 stroke calls)
  for (let layer = 0; layer < 2; layer++) {
    ctx.strokeStyle = `rgba(${86 + layer * 22}, ${130 + layer * 18}, ${146 + layer * 20}, ${0.085 - layer * 0.018})`;
    ctx.lineWidth = 0.9 + layer * 0.5;
    for (let row = 0; row < 7; row++) {
      const y = top + 10 + row * (h - top) / 6;
      ctx.beginPath();
      for (let x = -20; x <= w + 20; x += 18) {
        const wave = Math.sin(x * (0.018 + layer * 0.004) + t * (0.7 + layer * 0.18) + row) * (1.8 + layer);
        if (x === -20) ctx.moveTo(x, y + wave);
        else ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }
  }

  drawReflections(top);
  drawRipples();
  ctx.restore();
}

function drawReflections(top) {
  const { width: w, height: h, time: t } = state;
  const cx = w * 0.5;
  const base = h * 0.76;
  const colors = ["rgba(91,49,62,0.13)", "rgba(30,41,58,0.18)"];

  for (let figure = 0; figure < 2; figure++) {
    const x = cx + (figure === 0 ? -16 : 14);
    ctx.strokeStyle = colors[figure];
    for (let i = 0; i < 15; i++) {
      const y = base + i * 4.5;
      const sway = Math.sin(t * 1.4 + i * 0.8 + figure) * (2 + i * 0.25);
      const half = Math.max(2, 11 - i * 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - half + sway, y);
      ctx.lineTo(x + half + sway, y);
      ctx.stroke();
    }
  }

  const blush = ctx.createRadialGradient(cx, top + 30, 0, cx, top + 30, w * 0.2);
  blush.addColorStop(0, "rgba(226, 145, 164, 0.06)");
  blush.addColorStop(1, "rgba(226, 145, 164, 0)");
  ctx.fillStyle = blush;
  ctx.fillRect(cx - w * 0.2, top, w * 0.4, h - top);
}

function addRipple(x, y, strength = 1) {
  if (y < state.height * 0.64) return;
  state.ripples.push({ x, y, age: 0, strength });
  if (state.ripples.length > 45) state.ripples.shift();
}

function drawRipples() {
  for (const ripple of state.ripples) {
    const progress = ripple.age / 2.2;
    const alpha = Math.max(0, 1 - progress) * 0.32 * ripple.strength;
    const radius = 3 + progress * 48 * ripple.strength;
    ctx.strokeStyle = `rgba(174, 211, 221, ${alpha})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(ripple.x, ripple.y, radius, radius * 0.22, 0, 0, TAU);
    ctx.stroke();
  }
}

function drawBranch(x1, y1, x2, y2, thickness, sway, depth = 0) {
  const midX = (x1 + x2) * 0.5 + sway * (1 + depth * 0.18);
  const midY = (y1 + y2) * 0.5 - Math.abs(x2 - x1) * 0.08;
  const dist = Math.hypot(x2 - x1, y2 - y1);
  
  const bark = ctx.createLinearGradient(x1, y1, x2, y2);
  bark.addColorStop(0, depth > 1 ? "#3a2830" : "#1a1216");
  bark.addColorStop(0.55, depth > 1 ? "#5a3540" : "#2e1c23");
  bark.addColorStop(1, depth > 1 ? "#34232b" : "#1a1216");

  ctx.fillStyle = bark;
  ctx.beginPath();
  
  const steps = Math.ceil(dist / 12) + 2;
  const leftPts = [];
  const rightPts = [];
  
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const px = mt * mt * x1 + 2 * mt * t * midX + t * t * (x2 + sway);
    const py = mt * mt * y1 + 2 * mt * t * midY + t * t * y2;
    
    const vx = 2 * mt * (midX - x1) + 2 * t * (x2 + sway - midX);
    const vy = 2 * mt * (midY - y1) + 2 * t * (y2 - midY);
    const len = Math.hypot(vx, vy) || 1;
    const nx = -vy / len;
    const ny = vx / len;
    
    // Smoothly taper to 25% of original thickness at the tip
    const w = (thickness / 2) * (1 - t * 0.75);
    
    leftPts.push({x: px + nx * w, y: py + ny * w});
    rightPts.unshift({x: px - nx * w, y: py - ny * w});
  }
  
  ctx.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
  for (let i = 0; i < rightPts.length; i++) ctx.lineTo(rightPts[i].x, rightPts[i].y);
  ctx.closePath();
  ctx.fill();

  if (thickness > 5) {
    ctx.strokeStyle = "rgba(180, 110, 130, 0.15)";
    ctx.lineWidth = Math.max(1, thickness * 0.1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(midX + thickness * 0.1, midY, x2 + sway, y2);
    ctx.stroke();
  }
}

let blossomCacheNormal = null;
let blossomCachePale = null;

function initBlossomCaches() {
  const S = 30; // base size for crisp rendering
  const createCache = (pale) => {
    const canvas = document.createElement("canvas");
    canvas.width = S * 2;
    canvas.height = S * 2;
    const x = canvas.getContext("2d");
    x.translate(S, S);
    for (let petal = 0; petal < 5; petal++) {
      x.save();
      x.rotate(petal * TAU / 5);
      const petalGradient = x.createRadialGradient(0, -S * 0.2, 0, 0, -S * 0.55, S);
      petalGradient.addColorStop(0, pale ? "#e1d2df" : "#c7a8c4");
      petalGradient.addColorStop(0.62, pale ? "#bc8db8" : "#8e4a87");
      petalGradient.addColorStop(1, pale ? "#844782" : "#4a1147"); // Gothic purples
      x.fillStyle = petalGradient;
      x.beginPath();
      x.moveTo(0, 0);
      x.bezierCurveTo(-S * 0.55, -S * 0.25, -S * 0.48, -S * 0.92, 0, -S);
      x.bezierCurveTo(S * 0.48, -S * 0.92, S * 0.55, -S * 0.25, 0, 0);
      x.fill();
      x.restore();
    }
    x.fillStyle = "#2a0833"; // Dark purple core
    x.beginPath();
    x.arc(0, 0, Math.max(0.7, S * 0.15), 0, TAU);
    x.fill();
    return canvas;
  };
  blossomCacheNormal = createCache(false);
  blossomCachePale = createCache(true);
}

function drawBlossom(x, y, size, rotation, alpha, pale = false) {
  if (!blossomCacheNormal) initBlossomCaches();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  const cache = pale ? blossomCachePale : blossomCacheNormal;
  ctx.drawImage(cache, -size, -size, size * 2, size * 2);
  ctx.restore();
}

function blossomCluster(x, y, radius, alpha, seed) {
  const canopy = ctx.createRadialGradient(x, y, radius * 0.08, x, y, radius);
  canopy.addColorStop(0, `rgba(222, 132, 153, ${alpha * 0.2})`);
  canopy.addColorStop(0.55, `rgba(192, 91, 124, ${alpha * 0.09})`);
  canopy.addColorStop(1, "rgba(155, 69, 103, 0)");
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.62, seed * 0.13, 0, TAU);
  ctx.fill();

  for (let i = 0; i < 18; i++) {
    const angle = seed * 1.7 + i * 2.4;
    const distance = radius * (0.1 + ((i * 37 + seed * 11) % 72) / 100);
    const px = x + Math.cos(angle) * distance;
    const py = y + Math.sin(angle) * distance * 0.58;
    const size = radius * (0.135 + (i % 3) * 0.02);
    drawBlossom(px, py, size, angle + seed, alpha * (0.68 + (i % 4) * 0.08), (i + seed) % 3 === 0);
  }

  ctx.fillStyle = `rgba(151, 67, 91, ${alpha * 0.75})`;
  for (let i = 0; i < 8; i++) {
    const angle = seed + i * 1.4;
    ctx.beginPath();
    ctx.arc(x + Math.cos(angle) * radius * 0.55, y + Math.sin(angle) * radius * 0.3, radius * 0.045, 0, TAU);
    ctx.fill();
  }
}

function drawCherryTree(side, scale, depth, xOffset = 0) {
  const { width: w, height: h, wind, time: t } = state;
  const mirror = side === "left" ? 1 : -1;
  const baseX = (side === "left" ? w * 0.12 : w * 0.88) + xOffset * w;
  const baseY = depth === 0 ? h * 0.724 : h * 0.65;
  const treeH = h * scale;
  const sway = wind.value * (5 + depth * 2) + Math.sin(t * 0.75 + depth + xOffset * 10) * 1.2;
  const alpha = depth === 0 ? 1 : 0.62;

  ctx.save();
  ctx.globalAlpha = alpha;
  drawBranch(baseX, baseY, baseX + mirror * w * 0.01, baseY - treeH, 22 * scale + 5, sway, depth);

  ctx.fillStyle = "rgba(229, 155, 167, 0.12)";
  for (let knot = 0; knot < 5; knot++) {
    const ky = baseY - treeH * (0.13 + knot * 0.16);
    const kx = baseX + mirror * w * 0.01 * (0.13 + knot * 0.16);
    ctx.beginPath();
    ctx.ellipse(kx + mirror * 3, ky, 2.4 * scale, 5 * scale, 0.25 * mirror, 0, TAU);
    ctx.fill();
  }

  const branches = [
    [0.22, 0.24, 0.37, 0.48],
    [0.34, -0.12, 0.52, 0.54],
    [0.48, 0.28, 0.64, 0.68],
    [0.6, -0.08, 0.72, 0.58],
    [0.72, 0.2, 0.82, 0.5],
    [0.82, -0.03, 0.9, 0.38]
  ];

  branches.forEach(([start, direction, length, lift], index) => {
    const sx = baseX + mirror * w * 0.01 * start;
    const sy = baseY - treeH * start;
    const branchDirection = mirror * (direction + (index % 2 ? -0.16 : 0.12));
    const ex = sx + branchDirection * w * length;
    const ey = sy - treeH * lift * 0.42;
    drawBranch(sx, sy, ex, ey, Math.max(2.3, 9 * scale * (1 - start * 0.55)), sway * (1 + start), depth + 1);

    for (let twig = 0; twig < 3; twig++) {
      const amount = 0.25 + twig * 0.25;
      const tx = lerp(sx, ex, amount);
      const ty = lerp(sy, ey, amount);
      const twigDir = twig % 2 ? 1 : -1;
      const twigX = tx + mirror * twigDir * w * (0.025 + start * 0.015);
      const twigY = ty - h * (0.035 + twig * 0.006);
      drawBranch(tx, ty, twigX, twigY, Math.max(1.5, 4.5 * scale), sway * 1.4, depth + 2);
      blossomCluster(twigX + sway, twigY, 35 * scale + 10, 0.88, index * 3 + twig + (side === "left" ? 1 : 8));
    }
    blossomCluster(ex + sway, ey, 50 * scale + 15, 0.94, index + (side === "left" ? 3 : 12));
  });

  blossomCluster(baseX + mirror * w * 0.01 + sway, baseY - treeH, 70 * scale + 25, 0.96, side === "left" ? 20 : 31);
  ctx.restore();
}

function drawCherryGrove() {
  // Segundo plano (en la orilla lejana)
  drawCherryTree("left", 0.40, 1, -0.05);
  drawCherryTree("right", 0.38, 1, 0.05);
  drawCherryTree("left", 0.48, 1, 0.06);
  drawCherryTree("right", 0.45, 1, -0.06);
  drawCherryTree("left", 0.53, 1, -0.01);
  drawCherryTree("right", 0.50, 1, 0.01);

  // Primer plano (en la orilla cercana)
  drawCherryTree("left", 0.68, 0, -0.03);
  drawCherryTree("right", 0.64, 0, 0.03);
  drawCherryTree("left", 0.74, 0, 0.04);
  drawCherryTree("right", 0.70, 0, -0.04);
}

function drawCityscape() {
  const { width: w, height: h, time: t } = state;
  const horizon = h * 0.64;
  const cityBase = horizon;

  // Fila trasera de edificios (más pequeños, más lejanos)
  ctx.save();
  ctx.globalAlpha = 0.38;
  const buildings = [
    { x: 0.02, w: 0.04, h: 0.10 },
    { x: 0.05, w: 0.025, h: 0.13 },
    { x: 0.075, w: 0.03, h: 0.09 },
    { x: 0.10, w: 0.02, h: 0.15 },
    { x: 0.12, w: 0.035, h: 0.11 },
    { x: 0.155, w: 0.04, h: 0.08 },
    { x: 0.19, w: 0.022, h: 0.18 },
    { x: 0.21, w: 0.038, h: 0.12 },
    { x: 0.25, w: 0.03, h: 0.07 },
    { x: 0.28, w: 0.018, h: 0.10 },
    { x: 0.30, w: 0.04, h: 0.14 },
    { x: 0.34, w: 0.025, h: 0.09 },
    { x: 0.37, w: 0.05, h: 0.06 },
    { x: 0.42, w: 0.018, h: 0.11 },
    { x: 0.44, w: 0.03, h: 0.08 },
    // centro libre para la pareja, saltar 0.46-0.56
    { x: 0.57, w: 0.03, h: 0.08 },
    { x: 0.60, w: 0.018, h: 0.11 },
    { x: 0.62, w: 0.05, h: 0.06 },
    { x: 0.67, w: 0.025, h: 0.09 },
    { x: 0.70, w: 0.04, h: 0.14 },
    { x: 0.74, w: 0.018, h: 0.10 },
    { x: 0.76, w: 0.03, h: 0.07 },
    { x: 0.79, w: 0.038, h: 0.12 },
    { x: 0.83, w: 0.022, h: 0.18 },
    { x: 0.85, w: 0.04, h: 0.08 },
    { x: 0.89, w: 0.035, h: 0.11 },
    { x: 0.925, w: 0.02, h: 0.15 },
    { x: 0.95, w: 0.03, h: 0.09 },
    { x: 0.975, w: 0.025, h: 0.13 },
  ];

  // Sombra/masa de los edificios
  if (!silhouetteGradCache) {
    silhouetteGradCache = ctx.createLinearGradient(0, cityBase - h * 0.18, 0, cityBase);
    silhouetteGradCache.addColorStop(0, "#0d1626");
    silhouetteGradCache.addColorStop(1, "#111d2e");
  }

  for (const b of buildings) {
    const bx = b.x * w;
    const bw = b.w * w;
    const bh = b.h * h;
    ctx.fillStyle = silhouetteGradCache;
    ctx.fillRect(bx, cityBase - bh, bw, bh);

    // Ventanas iluminadas
    const winCols = Math.max(1, Math.floor(bw / 6));
    const winRows = Math.max(1, Math.floor(bh / 8));
    for (let row = 0; row < winRows; row++) {
      for (let col = 0; col < winCols; col++) {
        const wx = bx + col * (bw / winCols) + 1.5;
        const wy = cityBase - bh + row * (bh / winRows) + 2;
        const ww = Math.max(1.5, bw / winCols - 3);
        const wh = Math.max(1.5, bh / winRows - 3.5);
        // Algunas ventanas encendidas, otras apagadas
        const seed = Math.floor(b.x * 1000) + row * 7 + col * 3;
        const lit = (seed % 3 !== 0); // 2/3 encendidas
        if (lit) {
          const flicker = 0.65 + Math.sin(t * 2.1 + seed) * 0.08;
          ctx.fillStyle = `rgba(255, 230, 160, ${flicker * 0.55})`;
          ctx.fillRect(wx, wy, ww, wh);
        }
      }
    }
  }
  ctx.restore();

  // Niebla/atmósfera entre ciudad y agua
  if (!cityFogGradCache) {
    cityFogGradCache = ctx.createLinearGradient(0, cityBase - h * 0.06, 0, cityBase + h * 0.04);
    cityFogGradCache.addColorStop(0, "rgba(10, 22, 40, 0)");
    cityFogGradCache.addColorStop(0.5, "rgba(14, 24, 44, 0.55)");
    cityFogGradCache.addColorStop(1, "rgba(10, 18, 36, 0)");
  }
  ctx.fillStyle = cityFogGradCache;
  ctx.fillRect(0, cityBase - h * 0.06, w, h * 0.10);

  // Reflejo de luces de la ciudad en el agua (pequeñas líneas horizontales)
  const waterTop = h * 0.65;
  ctx.save();
  ctx.globalAlpha = 0.18;
  for (const b of buildings) {
    if (Math.floor(b.x * 1000) % 3 === 0) continue; // solo algunos edificios reflejan
    const bxc = (b.x + b.w * 0.5) * w;
    for (let i = 0; i < 6; i++) {
      const ry = waterTop + 4 + i * (h - waterTop) / 14;
      const spread = 3 + i * 2;
      const alpha = (0.4 - i * 0.06) * 0.5;
      const flicker = 0.8 + Math.sin(t * 1.8 + b.x * 10 + i) * 0.2;
      ctx.strokeStyle = `rgba(255, 220, 130, ${alpha * flicker})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(bxc - spread, ry);
      ctx.lineTo(bxc + spread, ry);
      ctx.stroke();
    }
  }
  ctx.restore();
}

const cloudDefs = [
  { bx: 0.06, y: 0.09, rx: 0.22, ry: 0.048, speed: 0.0032, a: 0.58 },
  { bx: 0.44, y: 0.05, rx: 0.17, ry: 0.040, speed: 0.0045, a: 0.46 },
  { bx: 0.70, y: 0.13, rx: 0.20, ry: 0.046, speed: 0.0026, a: 0.52 },
  { bx: 0.88, y: 0.07, rx: 0.15, ry: 0.033, speed: 0.0038, a: 0.40 },
  { bx: 0.28, y: 0.17, rx: 0.16, ry: 0.035, speed: 0.0054, a: 0.36 },
];

function drawClouds() {
  const { width: w, height: h, time: t } = state;
  ctx.save();

  if (!cloudGradCache) {
    cloudGradCache = cloudDefs.map(c => {
      const ry = c.ry * h;
      const rx = c.rx * w;
      const body = ctx.createLinearGradient(0, -ry, 0, ry);
      body.addColorStop(0, 'rgba(24, 44, 70, 0.94)');
      body.addColorStop(0.45, 'rgba(14, 28, 50, 0.97)');
      body.addColorStop(1, 'rgba(6, 14, 30, 0.12)');
      
      const puff = ctx.createLinearGradient(-rx * 0.3, -ry, -rx * 0.3, ry * 0.4);
      puff.addColorStop(0, 'rgba(20, 40, 65, 0.90)');
      puff.addColorStop(1, 'rgba(6, 14, 30, 0.08)');
      
      return { body, puff };
    });
  }

  for (let i = 0; i < cloudDefs.length; i++) {
    const c = cloudDefs[i];
    const grads = cloudGradCache[i];
    const cx = ((c.bx + t * c.speed) % 1.28 - 0.14) * w;
    const cy = c.y * h;
    const rx = c.rx * w;
    const ry = c.ry * h;

    ctx.save();
    ctx.translate(cx, cy);

    ctx.globalAlpha = c.a * 0.72;
    ctx.fillStyle = grads.body;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.fill();

    ctx.globalAlpha = c.a * 0.13;
    ctx.fillStyle = 'rgba(165, 198, 228, 0.9)';
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.28, rx * 0.82, ry * 0.28, 0, 0, TAU);
    ctx.fill();

    ctx.globalAlpha = c.a * 0.52;
    ctx.fillStyle = grads.puff;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.30, -ry * 0.08, rx * 0.52, ry * 0.82, 0, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(rx * 0.28, -ry * 0.04, rx * 0.48, ry * 0.76, 0, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  ctx.restore();
}

function drawCoupleShore() {
  const { width: w, height: h } = state;
  const cx = w * 0.5;
  const cy = h * 0.724;
  if (!shoreGradCache) {
    shoreGradCache = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.095);
    shoreGradCache.addColorStop(0, "rgba(20, 26, 30, 0.96)");
    shoreGradCache.addColorStop(0.58, "rgba(16, 24, 28, 0.78)");
    shoreGradCache.addColorStop(1, "rgba(10, 19, 23, 0)");
  }
  ctx.fillStyle = shoreGradCache;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 5, w * 0.1, h * 0.026, 0, 0, TAU);
  // Shores for the foreground trees
  ctx.ellipse(w * 0.12, cy + 5, w * 0.14, h * 0.028, 0, 0, TAU);
  ctx.ellipse(w * 0.88, cy + 5, w * 0.14, h * 0.028, 0, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = "rgba(138, 145, 153, 0.14)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 6, w * 0.075, h * 0.014, 0, 0.08, Math.PI - 0.08);
  ctx.stroke();
}

function updateWind(dt) {
  const t = state.time;
  if (state.wind.active) {
    const natural = 0.45 + Math.sin(t * 0.37) * 0.22 + Math.sin(t * 0.91) * 0.12;
    const mouseInfluence = (state.mouse.x - 0.5) * 0.55;
    state.wind.target = natural + mouseInfluence;
  } else {
    state.wind.target = 0;
  }
  state.wind.value = lerp(state.wind.value, state.wind.target, 1 - Math.pow(0.03, dt));
  state.wind.gust = Math.max(0, Math.sin(t * 0.42 - 1.3)) * state.wind.value;
}

function drawWind() {
  if (!state.wind.active || Math.abs(state.wind.value) < 0.08) return;
  const { width: w, height: h, time: t } = state;
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const progress = (t * (0.035 + i * 0.004) + i * 0.23) % 1;
    const direction = state.wind.value >= 0 ? 1 : -1;
    const x = direction > 0 ? progress * (w + 300) - 150 : w + 150 - progress * (w + 300);
    const y = h * (0.2 + i * 0.105) + Math.sin(t * 0.8 + i) * 20;
    const length = 65 + i * 12;
    const fade = Math.sin(progress * Math.PI) * 0.09 * Math.abs(state.wind.value);
    const gradient = ctx.createLinearGradient(x, y, x + direction * length, y);
    gradient.addColorStop(0, "rgba(220,230,236,0)");
    gradient.addColorStop(0.5, `rgba(220,230,236,${fade})`);
    gradient.addColorStop(1, "rgba(220,230,236,0)");
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + direction * length * 0.33, y - 7, x + direction * length * 0.66, y + 7, x + direction * length, y);
    ctx.stroke();
  }
  ctx.restore();
}

function updatePetals(dt) {
  const wind = state.wind.value;
  for (const petal of state.petals) {
    petal.phase += dt * 1.4;
    petal.y += petal.speed * dt;
    petal.x += (petal.drift + wind * 30 + Math.sin(petal.phase) * 9) * dt;
    petal.rotation += petal.spin * dt;
    if (petal.y > state.height + 25 || petal.x > state.width + 60 || petal.x < -60) {
      const p = makePetal(false);
      petal.y = p.y;
      petal.size = p.size;
      petal.speed = p.speed;
      petal.drift = p.drift;
      petal.rotation = p.rotation;
      petal.spin = p.spin;
      petal.phase = p.phase;
      petal.alpha = p.alpha;
      petal.color = p.color;
      petal.x = wind >= 0 ? random(-50, state.width * 0.55) : random(state.width * 0.45, state.width + 50);
    }
  }
}

function drawPetals() {
  for (const petal of state.petals) {
    ctx.save();
    ctx.translate(petal.x, petal.y);
    ctx.rotate(petal.rotation);
    ctx.globalAlpha = petal.alpha;
    ctx.fillStyle = petal.color;
    ctx.beginPath();
    ctx.moveTo(0, -petal.size);
    ctx.bezierCurveTo(petal.size, -petal.size * 0.4, petal.size * 0.75, petal.size * 0.7, 0, petal.size);
    ctx.bezierCurveTo(-petal.size * 0.75, petal.size * 0.7, -petal.size, -petal.size * 0.4, 0, -petal.size);
    ctx.fill();
    ctx.restore();
  }
}

function updateFireflies(dt) {
  if (!state.fireflies.active) return;
  for (const bug of state.fireflies.bugs) {
    const dx = bug.anchorX - bug.x;
    const dy = bug.anchorY - bug.y;
    bug.vx += dx * dt * 0.04 + Math.sin(state.time * 0.9 + bug.phase) * dt * 4;
    bug.vy += dy * dt * 0.04 + Math.cos(state.time * 0.72 + bug.phase) * dt * 3;
    bug.vx *= Math.pow(0.97, dt * 60);
    bug.vy *= Math.pow(0.97, dt * 60);
    bug.x += (bug.vx + state.wind.value * 4) * dt;
    bug.y += bug.vy * dt;

    if (Math.random() < dt * 0.45) {
      bug.anchorX = clamp(bug.anchorX + random(-55, 55), 35, state.width - 35);
      bug.anchorY = clamp(bug.anchorY + random(-35, 35), state.height * 0.3, state.height * 0.79);
    }
    bug.trail.unshift({ x: bug.x, y: bug.y });
    if (bug.trail.length > 8) bug.trail.pop();
  }
}

function drawFireflies() {
  if (!state.fireflies.active) return;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const bug of state.fireflies.bugs) {
    const pulse = Math.pow(0.5 + Math.sin(state.time * bug.pulse + bug.phase) * 0.5, 2);
    if (pulse < 0.025) continue;

    bug.trail.forEach((point, index) => {
      const alpha = pulse * (1 - index / bug.trail.length) * 0.08;
      ctx.fillStyle = `rgba(197, 235, 116, ${alpha})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, bug.size * (1 - index / bug.trail.length), 0, TAU);
      ctx.fill();
    });

    const radius = bug.size * (4 + pulse * 7);
    const glow = ctx.createRadialGradient(bug.x, bug.y, 0, bug.x, bug.y, radius);
    glow.addColorStop(0, `rgba(244, 255, 187, ${0.92 * pulse})`);
    glow.addColorStop(0.18, `rgba(197, 235, 96, ${0.55 * pulse})`);
    glow.addColorStop(1, "rgba(166, 220, 70, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, radius, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function updateRain(dt) {
  if (!state.rain.active) return;
  const wind = state.wind.value;
  for (const drop of state.rain.drops) {
    drop.y += drop.speed * dt;
    drop.x += wind * 115 * dt;
    if (drop.y > state.height + 30 || drop.x > state.width + 130 || drop.x < -130) {
      const d = makeDrop(false);
      drop.x = d.x;
      drop.y = d.y;
      drop.length = d.length;
      drop.speed = d.speed;
      drop.alpha = d.alpha;
      drop.width = d.width;
    }
  }
  if (Math.random() < dt * 12) {
    addRipple(random(0, state.width), random(state.height * 0.66, state.height), random(0.45, 0.85));
  }
}

function drawRain() {
  if (!state.rain.active) return;
  const slant = state.wind.value * 11;
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "#a6c6d8";

  // Batch drops by width bucket — reduces 160 stroke() calls to 3
  ctx.lineWidth = 0.62;
  ctx.globalAlpha = 0.27;
  ctx.beginPath();
  for (const drop of state.rain.drops) {
    if (drop.width < 0.72) { ctx.moveTo(drop.x, drop.y); ctx.lineTo(drop.x + slant, drop.y + drop.length); }
  }
  ctx.stroke();

  ctx.lineWidth = 0.88;
  ctx.globalAlpha = 0.38;
  ctx.beginPath();
  for (const drop of state.rain.drops) {
    if (drop.width >= 0.72 && drop.width < 0.98) { ctx.moveTo(drop.x, drop.y); ctx.lineTo(drop.x + slant, drop.y + drop.length); }
  }
  ctx.stroke();

  ctx.lineWidth = 1.1;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  for (const drop of state.rain.drops) {
    if (drop.width >= 0.98) { ctx.moveTo(drop.x, drop.y); ctx.lineTo(drop.x + slant, drop.y + drop.length); }
  }
  ctx.stroke();

  ctx.restore();
}

function drawCouple() {
  const { width: w, height: h, time: t } = state;
  const cx = w * 0.5;
  const ground = h * 0.725;
  const scale = clamp(Math.min(w, h) / 590, 0.80, 1.30);
  const breathe = Math.sin(t * 1.18) * 0.7;
  const leftX = cx - 14 * scale;
  const rightX = cx + 14 * scale;

  // Halo romántico más intenso para la noche
  const halo = ctx.createRadialGradient(cx, ground - 55 * scale, 0, cx, ground - 55 * scale, 130 * scale);
  halo.addColorStop(0, "rgba(220, 170, 200, 0.22)");
  halo.addColorStop(0.35, "rgba(180, 140, 190, 0.09)");
  halo.addColorStop(0.7, "rgba(140, 110, 170, 0.04)");
  halo.addColorStop(1, "rgba(100, 80, 140, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, ground - 50 * scale, 125 * scale, 0, TAU);
  ctx.fill();

  // Sombra más pronunciada para mayor contraste nocturno
  ctx.fillStyle = "rgba(2, 5, 10, 0.5)";
  ctx.beginPath();
  ctx.ellipse(cx, ground + 4, 46 * scale, 9 * scale, 0, 0, TAU);
  ctx.fill();

  // Woman: layered coat, profile and long hair moving gently with the wind.
  ctx.save();
  ctx.translate(leftX, ground + breathe * 0.35);
  ctx.rotate(-0.035);

  // Vestido fluido en corte A con dobladillo visible
  const dress = ctx.createLinearGradient(0, -66 * scale, 0, 4 * scale);
  dress.addColorStop(0, "#7a4560");
  dress.addColorStop(0.42, "#5a2e4a");
  dress.addColorStop(0.8, "#3e1e36");
  dress.addColorStop(1, "#2e1528");
  ctx.fillStyle = dress;
  ctx.beginPath();
  ctx.moveTo(-7 * scale, -60 * scale);
  ctx.bezierCurveTo(-10 * scale, -44 * scale, -18 * scale, -26 * scale, -26 * scale, -6 * scale);
  ctx.bezierCurveTo(-28 * scale, 0, -18 * scale, 4 * scale, 0, 4 * scale);
  ctx.bezierCurveTo(16 * scale, 4 * scale, 20 * scale, 0, 18 * scale, -6 * scale);
  ctx.bezierCurveTo(14 * scale, -26 * scale, 10 * scale, -44 * scale, 8 * scale, -60 * scale);
  ctx.closePath();
  ctx.fill();

  // Brillo de luna en el tejido
  ctx.strokeStyle = "rgba(220, 170, 195, 0.28)";
  ctx.lineWidth = 1.2 * scale;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-6 * scale, -56 * scale);
  ctx.bezierCurveTo(-10 * scale, -38 * scale, -14 * scale, -18 * scale, -16 * scale, -4 * scale);
  ctx.stroke();
  // Dobladillo del vestido
  ctx.strokeStyle = "rgba(160, 90, 130, 0.35)";
  ctx.lineWidth = 0.8 * scale;
  ctx.beginPath();
  ctx.moveTo(-26 * scale, -4 * scale);
  ctx.bezierCurveTo(-14 * scale, 6 * scale, 14 * scale, 6 * scale, 18 * scale, -4 * scale);
  ctx.stroke();

  // === Mujer: pelo largo oscuro con capas y mechones al viento ===

  // Capa trasera — masa de pelo detrás de la cabeza cayendo por la espalda
  const hairBack = ctx.createLinearGradient(-20 * scale, -88 * scale, -4 * scale, -36 * scale);
  hairBack.addColorStop(0, "#15101a");
  hairBack.addColorStop(0.55, "#1e1422");
  hairBack.addColorStop(1, "#110d14");
  ctx.fillStyle = hairBack;
  ctx.beginPath();
  ctx.moveTo(-8 * scale, -90 * scale);
  ctx.bezierCurveTo(-21 * scale, -91 * scale, -28 * scale, -78 * scale, -26 * scale, -63 * scale);
  ctx.bezierCurveTo(-25 * scale, -50 * scale, -27 * scale - state.wind.value * 1.5, -40 * scale, -23 * scale - state.wind.value * 2.5, -33 * scale);
  ctx.bezierCurveTo(-16 * scale, -31 * scale, -9 * scale, -38 * scale, -8 * scale, -52 * scale);
  ctx.bezierCurveTo(-8 * scale, -68 * scale, -10 * scale, -81 * scale, -8 * scale, -90 * scale);
  ctx.closePath();
  ctx.fill();

  // Capa superior — copa del pelo sobre la cabeza
  const hairCap = ctx.createLinearGradient(-8 * scale, -104 * scale, 14 * scale, -61 * scale);
  hairCap.addColorStop(0, "#20152a");
  hairCap.addColorStop(0.4, "#30203c");
  hairCap.addColorStop(1, "#1c1224");
  ctx.fillStyle = hairCap;
  ctx.beginPath();
  ctx.moveTo(-8 * scale, -91 * scale);
  ctx.bezierCurveTo(-7 * scale, -104 * scale, 14 * scale, -106 * scale, 15 * scale, -93 * scale);
  ctx.bezierCurveTo(15 * scale, -82 * scale, 11 * scale, -70 * scale, 9 * scale, -61 * scale);
  ctx.bezierCurveTo(3 * scale, -54 * scale, -3 * scale, -54 * scale, -6 * scale, -61 * scale);
  ctx.bezierCurveTo(-8 * scale, -70 * scale, -8 * scale, -83 * scale, -8 * scale, -91 * scale);
  ctx.closePath();
  ctx.fill();

  // Destello sutil en la coronilla
  ctx.fillStyle = "rgba(58, 34, 54, 0.30)";
  ctx.beginPath();
  ctx.moveTo(-1 * scale, -103 * scale);
  ctx.bezierCurveTo(8 * scale, -106 * scale, 14 * scale, -100 * scale, 13 * scale, -90 * scale);
  ctx.bezierCurveTo(9 * scale, -83 * scale, 3 * scale, -80 * scale, 0, -80 * scale);
  ctx.bezierCurveTo(-2 * scale, -85 * scale, -3 * scale, -95 * scale, -1 * scale, -103 * scale);
  ctx.closePath();
  ctx.fill();

  // Mechones sueltos moviéndose con el viento
  ctx.lineCap = "round";
  ctx.strokeStyle = "#221428";
  ctx.lineWidth = 4.8 * scale;
  ctx.beginPath();
  ctx.moveTo(-19 * scale, -83 * scale);
  ctx.bezierCurveTo(-27 * scale - state.wind.value * 3, -68 * scale, -24 * scale - state.wind.value * 4, -55 * scale, -30 * scale - state.wind.value * 6, -42 * scale);
  ctx.stroke();
  ctx.lineWidth = 3.2 * scale;
  ctx.beginPath();
  ctx.moveTo(-15 * scale, -90 * scale);
  ctx.bezierCurveTo(-22 * scale - state.wind.value * 2, -76 * scale, -19 * scale - state.wind.value * 3, -62 * scale, -24 * scale - state.wind.value * 4, -49 * scale);
  ctx.stroke();
  ctx.lineWidth = 1.5 * scale;
  ctx.strokeStyle = "rgba(44, 22, 38, 0.52)";
  ctx.beginPath();
  ctx.moveTo(-11 * scale, -95 * scale);
  ctx.bezierCurveTo(-16 * scale - state.wind.value, -84 * scale, -14 * scale - state.wind.value * 2, -72 * scale, -18 * scale - state.wind.value * 2, -60 * scale);
  ctx.stroke();

  // A simple face reads better than a sharp profile at this scale.
  const face = ctx.createLinearGradient(-5 * scale, -91 * scale, 8 * scale, -67 * scale);
  face.addColorStop(0, "#d5a18e");
  face.addColorStop(1, "#b97f73");
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.ellipse(2 * scale, -78 * scale, 10.5 * scale, 13 * scale, 0.12, 0, TAU);
  ctx.fill();

  // Side fringe frames the face and makes the hairstyle unmistakable.
  ctx.fillStyle = "#211720";
  ctx.beginPath();
  ctx.moveTo(-7 * scale, -89 * scale);
  ctx.bezierCurveTo(-1 * scale, -98 * scale, 12 * scale, -94 * scale, 13 * scale, -83 * scale);
  ctx.bezierCurveTo(7 * scale, -87 * scale, 3 * scale, -87 * scale, -1 * scale, -84 * scale);
  ctx.bezierCurveTo(-4 * scale, -80 * scale, -5 * scale, -73 * scale, -6 * scale, -68 * scale);
  ctx.bezierCurveTo(-11 * scale, -74 * scale, -12 * scale, -83 * scale, -7 * scale, -89 * scale);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(70, 39, 47, 0.72)";
  ctx.lineWidth = 0.85 * scale;
  ctx.beginPath();
  ctx.moveTo(5 * scale, -80 * scale);
  ctx.quadraticCurveTo(8 * scale, -78.5 * scale, 10 * scale, -79.5 * scale);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10 * scale, -76 * scale);
  ctx.quadraticCurveTo(12 * scale, -74.5 * scale, 9.5 * scale, -73 * scale);
  ctx.stroke();
  ctx.strokeStyle = "rgba(115, 58, 66, 0.55)";
  ctx.beginPath();
  ctx.moveTo(6.5 * scale, -69.5 * scale);
  ctx.quadraticCurveTo(8.5 * scale, -68.5 * scale, 10 * scale, -69.5 * scale);
  ctx.stroke();

  ctx.fillStyle = "rgba(218, 125, 130, 0.16)";
  ctx.beginPath();
  ctx.ellipse(5 * scale, -74 * scale, 3.5 * scale, 2.2 * scale, 0.12, 0, TAU);
  ctx.fill();

  // Her arm wraps around him instead of ending in a floating curve.
  ctx.strokeStyle = "#683a50";
  ctx.lineWidth = 7.5 * scale;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(7 * scale, -55 * scale);
  ctx.quadraticCurveTo(22 * scale, -50 * scale, 26 * scale, -36 * scale);
  ctx.stroke();
  ctx.restore();

  // Man: tailored coat, profile and an arm around her waist.
  ctx.save();
  ctx.translate(rightX, ground - breathe * 0.35);
  ctx.rotate(0.035);
  // Abrigo masculino con hombros más definidos
  const coat = ctx.createLinearGradient(0, -68 * scale, 0, 2 * scale);
  coat.addColorStop(0, "#2e3f5a");
  coat.addColorStop(0.38, "#1e2e48");
  coat.addColorStop(0.7, "#162238");
  coat.addColorStop(1, "#0e1828");
  ctx.fillStyle = coat;
  ctx.beginPath();
  // Hombro izquierdo más ancho
  ctx.moveTo(-14 * scale, -62 * scale);
  ctx.bezierCurveTo(-16 * scale, -50 * scale, -16 * scale, -32 * scale, -15 * scale, 0);
  ctx.lineTo(20 * scale, 0);
  // Hombro derecho
  ctx.bezierCurveTo(19 * scale, -32 * scale, 16 * scale, -52 * scale, 13 * scale, -62 * scale);
  ctx.bezierCurveTo(8 * scale, -66 * scale, -8 * scale, -66 * scale, -14 * scale, -62 * scale);
  ctx.closePath();
  ctx.fill();

  // Brillo de luna en el hombro
  ctx.strokeStyle = "rgba(100, 140, 190, 0.22)";
  ctx.lineWidth = 1.0 * scale;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-13 * scale, -62 * scale);
  ctx.bezierCurveTo(-15 * scale, -48 * scale, -15 * scale, -30 * scale, -14 * scale, -8 * scale);
  ctx.stroke();

  // Solapa / corbata
  ctx.fillStyle = "#10192e";
  ctx.beginPath();
  ctx.moveTo(-6 * scale, -60 * scale);
  ctx.lineTo(1 * scale, -46 * scale);
  ctx.lineTo(7 * scale, -60 * scale);
  ctx.bezierCurveTo(3 * scale, -63 * scale, -2 * scale, -64 * scale, -6 * scale, -60 * scale);
  ctx.closePath();
  ctx.fill();

  const manFace = ctx.createLinearGradient(-8 * scale, -90 * scale, 8 * scale, -66 * scale);
  manFace.addColorStop(0, "#c7927e");
  manFace.addColorStop(1, "#a96f66");
  ctx.fillStyle = manFace;
  ctx.beginPath();
  ctx.ellipse(-2 * scale, -78 * scale, 10.8 * scale, 13.2 * scale, -0.1, 0, TAU);
  ctx.fill();

  // === Hombre: pelo corto y texturado con silueta clara ===

  // Masa principal de pelo — silueta bien definida
  const shortHair = ctx.createLinearGradient(-12 * scale, -104 * scale, 10 * scale, -73 * scale);
  shortHair.addColorStop(0, "#13141f");
  shortHair.addColorStop(0.45, "#21222e");
  shortHair.addColorStop(1, "#17172a");
  ctx.fillStyle = shortHair;
  ctx.beginPath();
  ctx.moveTo(-14 * scale, -78 * scale);
  ctx.bezierCurveTo(-15 * scale, -97 * scale, -5 * scale, -105 * scale, 6 * scale, -103 * scale);
  ctx.bezierCurveTo(17 * scale, -101 * scale, 20 * scale, -91 * scale, 15 * scale, -81 * scale);
  ctx.bezierCurveTo(12 * scale, -74 * scale, 4 * scale, -72 * scale, -2 * scale, -73 * scale);
  ctx.bezierCurveTo(-7 * scale, -74 * scale, -11 * scale, -76 * scale, -14 * scale, -78 * scale);
  ctx.closePath();
  ctx.fill();

  // Capa frontal oscura — da volumen y profundidad
  ctx.fillStyle = "rgba(16, 16, 28, 0.68)";
  ctx.beginPath();
  ctx.moveTo(-8 * scale, -103 * scale);
  ctx.bezierCurveTo(2 * scale, -106 * scale, 13 * scale, -102 * scale, 15 * scale, -92 * scale);
  ctx.bezierCurveTo(11 * scale, -86 * scale, 4 * scale, -84 * scale, -1 * scale, -85 * scale);
  ctx.bezierCurveTo(-6 * scale, -90 * scale, -9 * scale, -98 * scale, -8 * scale, -103 * scale);
  ctx.closePath();
  ctx.fill();

  // Líneas de textura — mechones individuales
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(7, 8, 14, 0.62)";
  ctx.lineWidth = 1.1 * scale;
  ctx.beginPath();
  ctx.moveTo(2 * scale, -104 * scale);
  ctx.bezierCurveTo(0, -97 * scale, -3 * scale, -90 * scale, -5 * scale, -83 * scale);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(8 * scale, -102 * scale);
  ctx.bezierCurveTo(6 * scale, -94 * scale, 2 * scale, -88 * scale, 0, -81 * scale);
  ctx.stroke();
  ctx.strokeStyle = "rgba(7, 8, 14, 0.4)";
  ctx.beginPath();
  ctx.moveTo(-10 * scale, -101 * scale);
  ctx.bezierCurveTo(-12 * scale, -93 * scale, -13 * scale, -87 * scale, -12 * scale, -80 * scale);
  ctx.stroke();
  // Línea de patilla / nacimiento del pelo
  ctx.strokeStyle = "rgba(18, 16, 28, 0.46)";
  ctx.lineWidth = 0.85 * scale;
  ctx.beginPath();
  ctx.moveTo(-2 * scale, -73 * scale);
  ctx.bezierCurveTo(-6 * scale, -74 * scale, -10 * scale, -76 * scale, -13 * scale, -79 * scale);
  ctx.stroke();

  ctx.strokeStyle = "rgba(54, 34, 37, 0.72)";
  ctx.lineWidth = 0.8 * scale;
  ctx.beginPath();
  ctx.moveTo(-6 * scale, -80 * scale);
  ctx.quadraticCurveTo(-9 * scale, -78.5 * scale, -11 * scale, -79.5 * scale);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-10 * scale, -76 * scale);
  ctx.quadraticCurveTo(-12 * scale, -74.5 * scale, -9.5 * scale, -73 * scale);
  ctx.stroke();
  ctx.strokeStyle = "rgba(94, 48, 52, 0.55)";
  ctx.beginPath();
  ctx.moveTo(-6.5 * scale, -69.5 * scale);
  ctx.quadraticCurveTo(-8.5 * scale, -68.5 * scale, -10 * scale, -69.5 * scale);
  ctx.stroke();

  ctx.fillStyle = "rgba(199, 104, 105, 0.13)";
  ctx.beginPath();
  ctx.ellipse(-5 * scale, -74 * scale, 3.4 * scale, 2.1 * scale, -0.1, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = "#2e3d57";
  ctx.lineWidth = 7.5 * scale;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-7 * scale, -55 * scale);
  ctx.quadraticCurveTo(-23 * scale, -49 * scale, -27 * scale, -35 * scale);
  ctx.stroke();
  ctx.restore();

  // Hands meet at her waist; their foreheads nearly touch.
  ctx.fillStyle = "#bd8978";
  ctx.beginPath();
  ctx.ellipse(cx, ground - 34 * scale, 4.8 * scale, 3.6 * scale, -0.35, 0, TAU);
  ctx.fill();

  const faceGlow = ctx.createRadialGradient(cx, ground - 78 * scale, 0, cx, ground - 78 * scale, 26 * scale);
  faceGlow.addColorStop(0, "rgba(250, 211, 178, 0.12)");
  faceGlow.addColorStop(1, "rgba(250, 211, 178, 0)");
  ctx.fillStyle = faceGlow;
  ctx.beginPath();
  ctx.arc(cx, ground - 78 * scale, 26 * scale, 0, TAU);
  ctx.fill();
}

function updateRipples(dt) {
  for (const ripple of state.ripples) ripple.age += dt;
  state.ripples = state.ripples.filter((ripple) => ripple.age < 2.2);
}

function triggerLightning() {
  state.lightning.flashActive = true;
  flashEl.style.opacity = "0.22";
  setTimeout(() => { flashEl.style.opacity = "0"; }, 70);
  setTimeout(() => { flashEl.style.opacity = "0.1"; }, 135);
  setTimeout(() => { 
    flashEl.style.opacity = "0"; 
    state.lightning.flashActive = false;
  }, 210);
}

function drawLightning() {
  if (!state.lightning.flashActive) return;
  const { width: w, height: h } = state;
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  let lx = w * random(0.2, 0.8);
  let ly = 0;
  ctx.moveTo(lx, ly);
  for (let i = 0; i < 10; i++) {
    lx += random(-30, 30);
    ly += h * random(0.05, 0.08);
    ctx.lineTo(lx, ly);
  }
  ctx.stroke();
  ctx.restore();
}

function updateLightning(dt) {
  if (!state.lightning.active) return;
  state.lightning.next -= dt;
  if (state.lightning.next <= 0) {
    triggerLightning();
    state.lightning.next = random(6, 13);
  }
}

function showPoem() {
  poemEl.style.opacity = "0";
  poemEl.style.transform = "translateY(6px)";
  setTimeout(() => {
    poemEl.textContent = poems[state.poemIndex % poems.length];
    poemEl.style.opacity = "1";
    poemEl.style.transform = "translateY(0)";
    state.poemIndex += 1;
  }, 800);
}

function updatePoem(dt) {
  state.poemElapsed += dt;
  if (state.poemElapsed > 4) { // Cambia más rápido (4 segundos)
    state.poemElapsed = 0;
    showPoem();
  }
}

function update(dt) {
  updateWind(dt);
  updatePetals(dt);
  updateFireflies(dt);
  updateRain(dt);
  updateRipples(dt);
  updateLightning(dt);
  updatePoem(dt);
}

function draw() {
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  ctx.clearRect(0, 0, state.width, state.height);
  drawSky();
  drawMoonAndStars();
  drawClouds();
  drawDistantShore();
  drawCityscape();
  drawWater();
  drawCherryGrove();
  drawWind();
  drawCoupleShore();
  drawCouple();
  drawFireflies();
  drawPetals();
  drawRain();
  drawLightning();
}

function loop(timestamp) {
  if (!state.lastTime) state.lastTime = timestamp;
  const dt = Math.min((timestamp - state.lastTime) / 1000, 0.034);
  state.lastTime = timestamp;
  state.time += dt;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function setupControls() {
  const controls = [
    ["btn-rain", "rain"],
    ["btn-wind", "wind"],
    ["btn-fireflies", "fireflies"],
    ["btn-lightning", "lightning"]
  ];

  controls.forEach(([id, key]) => {
    const button = document.getElementById(id);
    const sync = () => {
      button.classList.toggle("active", state[key].active);
      button.setAttribute("aria-pressed", String(state[key].active));
    };
    button.addEventListener("click", () => {
      state[key].active = !state[key].active;
      if (key === "lightning" && state[key].active) state.lightning.next = 0.5;
      sync();
    });
    sync();
  });

  canvas.addEventListener("pointermove", (event) => {
    state.mouse.x = event.clientX / state.width;
    state.mouse.y = event.clientY / state.height;
  });

  canvas.addEventListener("pointerdown", (event) => {
    addRipple(event.clientX, event.clientY, 1.35);
  });
}

function startLoading() {
  const fill = document.getElementById("loading-fill");
  const loading = document.getElementById("loading-screen");
  let progress = 0;
  const timer = setInterval(() => {
    progress += random(7, 15);
    fill.style.width = `${Math.min(progress, 100)}%`;
    if (progress >= 100) {
      clearInterval(timer);
      setTimeout(() => {
        loading.classList.add("hidden");
        showPoem();
      }, 450);
    }
  }, 75);
}

window.addEventListener("resize", resize);
window.addEventListener("load", () => {
  resize();
  setupControls();
  startLoading();
  requestAnimationFrame(loop);
});
