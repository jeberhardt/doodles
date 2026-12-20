// Galton Board — every peg the puck hits paints the picture.
// Simulated pucks and hits from a real board (Web Serial, "HIT,<peg>,<ms>")
// go through the same hit() function, so every visual works with both.

new p5(function(p) {

  const ROWS = 12;            // alternating rows of 9 and 8 pegs = 102 pegs
  const SLOTS = 9;
  const BG = '#120c22';       // board background
  const PAGE_BG = '#0b0816';
  const NEW_DROP_GAP = 1200;  // ms between real hits that starts a new drop
  const PALS = {
    aurora: [330, 190, 265, 45, 160],
    ember:  [0, 18, 32, 350, 45],
    ocean:  [185, 200, 215, 170, 230],
    moonlight: null
  };
  const PAL_NAMES = Object.keys(PALS);
  const FADES = [0, 2, 5, 9];
  const FADE_NAMES = ['none', 'slow', 'medium', 'fast'];

  const set = { paths: true, ripples: true, heat: true, auto: true, palette: 'aurora', fade: 0 };

  let W = 0, H = 0, S = 0, ox = 0, oy = 0, pegR = 0, puckR = 0, slotTop = 0, bottom = 0;
  let artG, actx, fctx;
  let tris = [], TRI_TIP = 0, TRI_Y = 0, TRI_TOP = 0, TRI_BOT = 0;
  let pegs = [], pucks = [], ripples = [], drops = new Map();
  let slotCounts = new Array(SLOTS).fill(0), slotFlash = new Array(SLOTS).fill(0);
  let dropCount = 0, hits = 0, maxHeat = 0, autoT = 0;
  let logLines = [], serialOn = false, serialDrop = 0, serialLast = -1e9;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const col = (ci, a, l = 62) => {
    const pal = PALS[set.palette];
    return pal ? `hsla(${pal[ci % pal.length]},95%,${l}%,${a})` : `hsla(250,30%,${Math.min(96, l + 26)}%,${a})`;
  };
  const el = id => document.getElementById(id);

  p.setup = function() {
    const cnv = p.createCanvas(window.innerWidth, window.innerHeight);
    cnv.parent(document.body);
    fctx = p.drawingContext;
    cnv.elt.addEventListener('pointerdown', e => {
      const x = e.clientX - ox;
      if (x >= 0 && x <= W) dropPuck(x);
    });
    layout();
  };

  p.windowResized = function() {
    p.resizeCanvas(window.innerWidth, window.innerHeight);
    layout();
  };

  function layout() {
    const ratio = 13.1 / 9;
    W = Math.floor(Math.min(p.width * 0.94, p.height * 0.92 / ratio));
    S = W / 9; H = Math.round(W * ratio);
    ox = Math.round((p.width - W) / 2); oy = Math.round((p.height - H) / 2);
    pegR = S * 0.08; puckR = S * 0.28;
    // Wall triangle above each 9-peg-row edge peg: narrow enough that pucks falling
    // from above still reach the peg, wide enough that none can wedge beside it.
    TRI_TIP = S * 0.22; TRI_Y = S * 0.3; TRI_TOP = S * 0.65; TRI_BOT = 0;
    const y0 = S, dy = S * 0.9;
    slotTop = y0 + (ROWS - 1) * dy + S * 0.7; bottom = H - 3;

    const old = pegs; pegs = []; let id = 0;
    for (let r = 0; r < ROWS; r++) {
      const n = r % 2 ? 8 : 9;
      for (let c = 0; c < n; c++) {
        pegs.push({ id, x: r % 2 ? S * (c + 1) : S * (c + 0.5), y: y0 + r * dy, heat: old[id] ? old[id].heat : 0, flash: 0 });
        id++;
      }
    }

    // Wall triangles: on each 9-peg row the edge peg sits closer to the wall than a puck
    // is wide, so a puck could wedge between the wall and the peg. A small triangle on
    // the wall, just above the peg, steers pucks inward: they slide off its tip onto
    // the top of the peg (still a hit) and roll back into the board.
    tris = [];
    for (let r = 0; r < ROWS; r += 2) {
      const y = y0 + r * dy;
      tris.push([[0, y - TRI_TOP], [TRI_TIP, y - TRI_Y], [0, y - TRI_BOT]]);
      tris.push([[W, y - TRI_TOP], [W - TRI_TIP, y - TRI_Y], [W, y - TRI_BOT]]);
    }
    if (artG) artG.remove();
    artG = p.createGraphics(W, H);
    actx = artG.drawingContext;
    clearArt(); pucks = []; drops.forEach(d => d.last = null);
  }

  function clearArt() {
    actx.globalCompositeOperation = 'source-over';
    actx.fillStyle = BG; actx.fillRect(0, 0, W, H);
  }

  function newDrop() {
    dropCount++;
    drops.set(dropCount, { last: null, ci: dropCount });
    if (drops.size > 60) drops.delete(drops.keys().next().value);
    updateStats();
    return dropCount;
  }

  function dropPuck(x) {
    const id = newDrop();
    pucks.push({
      x: clamp(x != null ? x : S * (1.2 + Math.random() * 6.6), puckR, W - puckR),
      y: S * 0.3, vx: (Math.random() - 0.5) * S * 0.6, vy: 0,
      drop: id, touch: -1, done: false, life: 1
    });
  }

  // One peg hit: the heart of the sketch.
  function hit(id, { drop, power }) {
    const q = pegs[id]; if (!q) return;
    hits++; q.heat++; q.flash = 1; if (q.heat > maxHeat) maxHeat = q.heat;
    const d = drops.get(drop) || drops.get(newDrop());

    if (set.paths) {
      actx.globalCompositeOperation = 'lighter';
      if (d.last != null && pegs[d.last]) {
        const a = pegs[d.last], len = Math.hypot(q.x - a.x, q.y - a.y);
        actx.strokeStyle = col(d.ci, 0.3 + 0.35 * power);
        actx.lineWidth = S * (0.025 + 0.07 * power); actx.lineCap = 'round';
        actx.beginPath();
        if (a === q) actx.arc(q.x, q.y, S * 0.22, 0, Math.PI * 2);
        else { actx.moveTo(a.x, a.y); actx.quadraticCurveTo((a.x + q.x) / 2, Math.min(a.y, q.y) - len * 0.35, q.x, q.y); }
        actx.stroke();
      }
      actx.fillStyle = col(d.ci, 0.5, 75);
      actx.beginPath(); actx.arc(q.x, q.y, S * 0.05 * (1 + power), 0, Math.PI * 2); actx.fill();
    }
    d.last = id;
    if (set.ripples) ripples.push({ x: q.x, y: q.y, t: 0, ci: d.ci, p: power });
    logLine(`HIT,${id},${Math.round(p.millis())}`);
    updateStats();
  }

  function landing(slot, drop) {
    slot = clamp(slot | 0, 0, SLOTS - 1);
    slotCounts[slot]++; slotFlash[slot] = 1;
    const d = drops.get(drop), ci = d ? d.ci : 0, x = S * (slot + 0.5);
    actx.globalCompositeOperation = 'lighter';
    const g = actx.createRadialGradient(x, bottom, 0, x, bottom, S * 1.4);
    g.addColorStop(0, col(ci, 0.35)); g.addColorStop(1, col(ci, 0));
    actx.fillStyle = g; actx.fillRect(x - S * 1.4, bottom - S * 1.4, S * 2.8, S * 1.4);
    logLine(`SLOT,${slot}`);
  }

  function logLine(s) {
    logLines.push(s); if (logLines.length > 6) logLines.shift();
    const log = el('log'); if (log) log.textContent = logLines.join('\n');
  }

  function updateStats() {
    const st = el('stats'); if (!st) return;
    let hot = '–';
    if (maxHeat) { const q = pegs.find(q => q.heat === maxHeat); if (q) hot = '#' + q.id; }
    st.textContent = `${dropCount} drops · ${hits} hits · hottest ${hot}`;
  }

  // --- physics ---

  function collide(pk, cx, cy, rr, e) {
    const dx = pk.x - cx, dy = pk.y - cy, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return null;
    const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d;
    pk.x = cx + nx * rr; pk.y = cy + ny * rr;
    const vn = pk.vx * nx + pk.vy * ny;
    if (vn < 0) {
      pk.vx -= (1 + e) * vn * nx; pk.vy -= (1 + e) * vn * ny;
      pk.vx += (Math.random() - 0.5) * S * 0.6;
    }
    return Math.abs(vn);
  }

  function collideSeg(pk, x1, y1, x2, y2, e) {
    const vx = x2 - x1, vy = y2 - y1;
    const t = clamp(((pk.x - x1) * vx + (pk.y - y1) * vy) / (vx * vx + vy * vy), 0, 1);
    collide(pk, x1 + t * vx, y1 + t * vy, puckR, e);
  }

  function step(dt) {
    const g = S * 28, vmax = S * 16, rr = puckR + pegR;
    for (const pk of pucks) {
      if (pk.done) { pk.life -= dt * 1.5; continue; }
      pk.vy += g * dt;
      const sp = Math.hypot(pk.vx, pk.vy);
      if (sp > vmax) { pk.vx *= vmax / sp; pk.vy *= vmax / sp; }
      pk.x += pk.vx * dt; pk.y += pk.vy * dt;
      if (pk.x < puckR) { pk.x = puckR; pk.vx = Math.abs(pk.vx) * 0.5; }
      if (pk.x > W - puckR) { pk.x = W - puckR; pk.vx = -Math.abs(pk.vx) * 0.5; }
      for (const [a, b, c] of tris) {
        if (Math.abs(pk.y - b[1]) > S * 0.4 + puckR) continue;
        collideSeg(pk, a[0], a[1], b[0], b[1], 0.4);
        collideSeg(pk, b[0], b[1], c[0], c[1], 0.4);
      }

      for (const q of pegs) {
        if (Math.abs(pk.y - q.y) > rr + 2) {
          if (pk.touch === q.id && Math.abs(pk.y - q.y) > rr + S * 0.15) pk.touch = -1;
          continue;
        }
        const vn = collide(pk, q.x, q.y, rr, 0.55);
        if (vn != null) {
          if (pk.touch !== q.id) { pk.touch = q.id; hit(q.id, { drop: pk.drop, power: Math.min(1, vn / (S * 8)) }); }
        } else if (pk.touch === q.id && Math.hypot(pk.x - q.x, pk.y - q.y) > rr + S * 0.15) pk.touch = -1;
      }

      if (pk.y + puckR > slotTop) {
        for (let k = 1; k < SLOTS; k++) {
          const xk = k * S;
          if (Math.abs(pk.x - xk) >= puckR) continue;
          if (pk.y < slotTop) collide(pk, xk, slotTop, puckR, 0.4);
          else { pk.x = xk + Math.sign(pk.x - xk || 1) * puckR; pk.vx = -pk.vx * 0.4; }
        }
      }

      if (pk.y > bottom - puckR) {
        pk.y = bottom - puckR; pk.vy *= -0.25; pk.vx *= 0.8;
        if (Math.abs(pk.vy) < S * 0.8) { pk.done = true; landing(Math.floor(pk.x / S), pk.drop); }
      }
    }
    pucks = pucks.filter(pk => pk.life > 0);
  }

  // --- drawing ---

  p.draw = function() {
    const dt = Math.min(0.033, p.deltaTime / 1000);
    if (set.auto && !serialOn) {
      autoT += dt;
      if (autoT > 0.9) { autoT = 0; if (pucks.filter(pk => !pk.done).length < 8) dropPuck(); }
    }
    for (let i = 0; i < 5; i++) step(dt / 5);

    if (set.fade > 0) {
      actx.globalCompositeOperation = 'source-over';
      actx.fillStyle = `rgba(18,12,34,${set.fade * 0.006})`;
      actx.fillRect(0, 0, W, H);
    }

    p.background(PAGE_BG);
    p.push();
    p.translate(ox, oy);
    p.image(artG, 0, 0);
    drawOverlay(dt);
    p.pop();
  };

  function drawOverlay(dt) {
    if (set.heat && maxHeat > 0) {
      const lm = Math.log1p(maxHeat);
      for (const q of pegs) {
        if (!q.heat) continue;
        const n = Math.log1p(q.heat) / lm, r = S * (0.2 + 0.4 * n);
        const g = fctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
        g.addColorStop(0, `rgba(255,${Math.round(180 - 90 * n)},74,${0.15 + 0.45 * n})`);
        g.addColorStop(1, 'rgba(255,107,74,0)');
        fctx.fillStyle = g; fctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
      }
    }

    fctx.fillStyle = 'rgba(239,233,255,.1)';
    fctx.strokeStyle = 'rgba(239,233,255,.3)'; fctx.lineWidth = 1.5;
    for (const [a, b, c] of tris) {
      fctx.beginPath(); fctx.moveTo(a[0], a[1]); fctx.lineTo(b[0], b[1]); fctx.lineTo(c[0], c[1]);
      fctx.closePath(); fctx.fill(); fctx.stroke();
    }

    fctx.strokeStyle = 'rgba(239,233,255,.2)'; fctx.lineWidth = 2;
    fctx.beginPath();
    for (let k = 1; k < SLOTS; k++) { fctx.moveTo(k * S, slotTop); fctx.lineTo(k * S, bottom); }
    fctx.stroke();

    fctx.font = `600 ${Math.max(13, S * 0.26)}px monospace`; fctx.textAlign = 'center';
    for (let k = 0; k < SLOTS; k++) {
      if (slotFlash[k] > 0.01) {
        fctx.fillStyle = `rgba(255,107,74,${slotFlash[k] * 0.35})`;
        fctx.fillRect(k * S + 2, slotTop, S - 4, bottom - slotTop);
        slotFlash[k] *= 0.94;
      }
      fctx.fillStyle = 'rgba(239,233,255,.75)';
      fctx.fillText(slotCounts[k], k * S + S / 2, bottom - S * 0.25);
    }

    for (const q of pegs) {
      fctx.fillStyle = q.flash > 0.02 ? `rgba(255,255,255,${0.55 + 0.45 * q.flash})` : 'rgba(239,233,255,.55)';
      fctx.beginPath(); fctx.arc(q.x, q.y, pegR * (1 + q.flash), 0, Math.PI * 2); fctx.fill();
      q.flash *= 0.9;
    }

    for (const r of ripples) {
      r.t += dt;
      const k = r.t / 0.9;
      fctx.strokeStyle = col(r.ci, (1 - k) * 0.9, 68); fctx.lineWidth = S * 0.04;
      fctx.beginPath(); fctx.arc(r.x, r.y, S * (0.12 + k * (0.6 + 0.9 * r.p)), 0, Math.PI * 2); fctx.stroke();
    }
    ripples = ripples.filter(r => r.t < 0.9);

    for (const pk of pucks) {
      const d = drops.get(pk.drop), ci = d ? d.ci : 0;
      const g = fctx.createRadialGradient(pk.x - puckR * 0.3, pk.y - puckR * 0.3, 0, pk.x, pk.y, puckR);
      g.addColorStop(0, `rgba(255,255,255,${pk.life})`); g.addColorStop(1, col(ci, pk.life, 58));
      fctx.fillStyle = g; fctx.beginPath(); fctx.arc(pk.x, pk.y, puckR, 0, Math.PI * 2); fctx.fill();
    }
  }

  // --- real board over Web Serial ---

  function parseLine(line) {
    const [k, a, b] = line.trim().toUpperCase().split(',');
    if (k === 'HIT' && a !== undefined && !isNaN(+a)) {
      const ms = b !== undefined && !isNaN(+b) ? +b : p.millis();
      const gap = ms - serialLast;
      if (!serialDrop || gap > NEW_DROP_GAP || gap < 0) serialDrop = newDrop();
      serialLast = ms;
      hit(+a, { drop: serialDrop, power: clamp(1 - gap / 400, 0.15, 1) });
    } else if (k === 'SLOT' && !isNaN(+a)) {
      landing(+a, serialDrop);
    }
  }

  async function connect(onStatus) {
    if (!('serial' in navigator)) { onStatus('no Web Serial: use desktop Chrome or Edge'); return; }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      serialOn = true; onStatus('connected');
      const dec = new TextDecoderStream();
      port.readable.pipeTo(dec.writable);
      const reader = dec.readable.getReader();
      let buf = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) { parseLine(buf.slice(0, i)); buf = buf.slice(i + 1); }
      }
      onStatus('disconnected');
    } catch (e) {
      onStatus('could not connect');
    } finally {
      serialOn = false;
    }
  }

  // Controls used by the Control Panel in index.html
  window.galton = {
    drop: () => dropPuck(),
    burst: () => { for (let i = 0; i < 10; i++) setTimeout(() => dropPuck(), i * 120); },
    toggle: key => (set[key] = !set[key]),
    cyclePalette: () => (set.palette = PAL_NAMES[(PAL_NAMES.indexOf(set.palette) + 1) % PAL_NAMES.length]),
    cycleFade: () => {
      const i = (FADES.indexOf(set.fade) + 1) % FADES.length;
      set.fade = FADES[i];
      return FADE_NAMES[i];
    },
    clear: () => {
      clearArt(); pegs.forEach(q => q.heat = 0); maxHeat = 0;
      slotCounts.fill(0); drops.forEach(d => d.last = null); updateStats();
    },
    connect,
    sendLine: parseLine
  };
});
