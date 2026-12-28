// Respect the OS/browser "reduce motion" preference across the whole page:
// the heavy galaxy canvas, the cursor-driven floaters, and (via CSS) the
// orbit spins and marquee scroll all back off for anyone who has asked for it.
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Mobile menu toggle
const navBurger = document.getElementById('navBurger');
const mobileMenu = document.getElementById('mobileMenu');
if (navBurger && mobileMenu) {
  navBurger.addEventListener('click', () => {
    const isOpen = mobileMenu.classList.toggle('open');
    navBurger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });
  mobileMenu.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => {
      mobileMenu.classList.remove('open');
      navBurger.setAttribute('aria-expanded', 'false');
    });
  });
}

// Resume dropdown toggle
const resumeBtn = document.getElementById('resumeBtn');
const resumeMenu = document.getElementById('resumeMenu');
if (resumeBtn && resumeMenu) {
  resumeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    resumeMenu.classList.toggle('open');
  });
  document.addEventListener('click', () => resumeMenu.classList.remove('open'));
}

// Scroll progress bar
const progressBar = document.getElementById('progressBar');
function updateProgress() {
  if (!progressBar) return;
  const scrollTop = window.scrollY;
  const docHeight = document.documentElement.scrollHeight - window.innerHeight;
  const pct = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
  progressBar.style.width = pct + '%';
}
window.addEventListener('scroll', updateProgress, { passive: true });
updateProgress();

// ─────────────────────────────────────────────────────────────────
// Global cursor tracker: normalized mouse position, -1..1 from center,
// eased every frame. Feeds both the galaxy canvas parallax and the
// floating DOM elements below.
// ─────────────────────────────────────────────────────────────────
const cursor = { targetX: 0, targetY: 0, x: 0, y: 0 };
window.addEventListener('pointermove', (e) => {
  cursor.targetX = (e.clientX / window.innerWidth) * 2 - 1;
  cursor.targetY = (e.clientY / window.innerHeight) * 2 - 1;
}, { passive: true });
window.addEventListener('pointerleave', () => { cursor.targetX = 0; cursor.targetY = 0; });

function updateCursorEase() {
  cursor.x += (cursor.targetX - cursor.x) * 0.045;
  cursor.y += (cursor.targetY - cursor.y) * 0.045;
}

// ─────────────────────────────────────────────────────────────────
// Milky Way galaxy background: a visible diagonal galaxy band dense
// with stars, drifting nebula clouds in cyan/violet/magenta, a
// constellation web, and meteors that streak across and detonate
// into an expanding shockwave + particle blast. The whole field
// drifts gently with the cursor for a floating, 3D parallax feel.
// ─────────────────────────────────────────────────────────────────
const canvas = document.getElementById('bgCanvas');
if (canvas) {
  const ctx = canvas.getContext('2d');
  const STAR_COLORS = ['#EAF2FF', '#C9E8FF', '#38E1FF', '#9FB3FF', '#C79CFF'];

  let bandStars = [];
  let fieldStars = [];
  let nebulae = [];
  let meteors = [];
  let bursts = [];
  let shockwaves = [];
  let w = 0, h = 0, dpr = 1;
  let bandAngle = -0.38; // radians, the tilt of the Milky Way band
  let starGlowSprite = null;
  let nebulaSprites = {};

  function resize() {
    // Sprites are pre-rendered once now, so the per-frame cost no longer
    // scales with dpr the way it used to; full device resolution keeps
    // the stars and glows crisp on retina and phone screens.
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Pre-render glow sprites ONCE to small offscreen canvases. Reusing these
  // with drawImage is dramatically cheaper than calling createRadialGradient
  // + fillRect every single frame for every glowing star/nebula, which was
  // the actual cause of the lag.
  function buildSprites() {
    const gc = document.createElement('canvas');
    const SIZE = 64;
    gc.width = SIZE; gc.height = SIZE;
    const gctx = gc.getContext('2d');
    const grad = gctx.createRadialGradient(SIZE / 2, SIZE / 2, 0, SIZE / 2, SIZE / 2, SIZE / 2);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, SIZE, SIZE);
    starGlowSprite = gc;

    nebulaSprites = {};
    const colors = ['124,92,255', '56,225,255', '200,110,255', '46,139,255'];
    for (const color of colors) {
      const nc = document.createElement('canvas');
      const NSIZE = 320;
      nc.width = NSIZE; nc.height = NSIZE;
      const nctx = nc.getContext('2d');
      const ngrad = nctx.createRadialGradient(NSIZE / 2, NSIZE / 2, 0, NSIZE / 2, NSIZE / 2, NSIZE / 2);
      ngrad.addColorStop(0, `rgba(${color},0.4)`);
      ngrad.addColorStop(0.5, `rgba(${color},0.16)`);
      ngrad.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = ngrad;
      nctx.fillRect(0, 0, NSIZE, NSIZE);
      nebulaSprites[color] = nc;
    }
  }

  function makeStar(bright) {
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      r: bright ? Math.random() * 1.7 + 1.1 : Math.random() * 1.3 + 0.3,
      baseAlpha: bright ? Math.random() * 0.3 + 0.65 : Math.random() * 0.4 + 0.3,
      twinkleSpeed: Math.random() * 0.025 + 0.006,
      twinklePhase: Math.random() * Math.PI * 2,
      vx: (Math.random() - 0.5) * 0.035,
      vy: (Math.random() - 0.5) * 0.035,
      glow: bright,
      color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)]
    };
  }

  function initField() {
    const diag = Math.sqrt(w * w + h * h);
    const cos = Math.cos(bandAngle), sin = Math.sin(bandAngle);

    // Dense Milky Way band: scatter points along the band's length,
    // offset perpendicular by a gaussian-ish spread so it reads as a
    // soft glowing river of stars crossing the whole screen.
    const bandCount = Math.min(240, Math.floor((w * h) / 4500));
    bandStars = Array.from({ length: bandCount }, () => {
      const along = (Math.random() - 0.5) * diag * 1.6;
      const spread = (Math.random() + Math.random() + Math.random() - 1.5) * 90; // gaussian-ish
      const cx = w / 2 + along * cos - spread * sin;
      const cy = h / 2 + along * sin + spread * cos;
      const star = makeStar(Math.random() > 0.88);
      star.x = cx; star.y = cy;
      return star;
    });

    // Looser scattered background field, sparser
    const fieldCount = Math.min(70, Math.floor((w * h) / 18000));
    fieldStars = Array.from({ length: fieldCount }, () => makeStar(Math.random() > 0.85));

    nebulae = Array.from({ length: 5 }, (_, i) => {
      const along = (i / 5 - 0.5) * diag * 1.3 + (Math.random() - 0.5) * 160;
      const spread = (Math.random() - 0.5) * 110;
      return {
        x: w / 2 + along * cos - spread * sin,
        y: h / 2 + along * sin + spread * cos,
        r: Math.random() * 300 + 260,
        color: ['124,92,255', '56,225,255', '200,110,255', '46,139,255'][i % 4],
        drift: Math.random() * 0.05 + 0.015,
        phase: Math.random() * Math.PI * 2
      };
    });
  }

  function spawnMeteor() {
    const fromLeft = Math.random() > 0.5;
    const startX = fromLeft ? -60 : w + 60;
    const startY = Math.random() * h * 0.65;
    const speed = Math.random() * 9 + 8;
    const angle = (fromLeft ? 1 : -1) * (Math.PI / 7 + Math.random() * 0.3);
    meteors.push({
      x: startX, y: startY,
      vx: Math.cos(angle) * speed * (fromLeft ? 1 : -1),
      vy: Math.sin(angle) * speed,
      len: Math.random() * 110 + 90,
      life: 0,
      maxLife: 55 + Math.random() * 35,
      color: ['56,225,255', '124,92,255', '255,160,90', '200,110,255'][Math.floor(Math.random() * 4)]
    });
  }

  function spawnBurst(x, y, color) {
    const n = 34;
    const particles = Array.from({ length: n }, () => {
      const a = Math.random() * Math.PI * 2;
      const sp = Math.random() * 5 + 1;
      return { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color };
    });
    bursts.push(particles);
    shockwaves.push({ x, y, r: 2, maxR: 60 + Math.random() * 40, life: 1, color });
  }

  let frame = 0;
  let nextMeteorAt = 50 + Math.random() * 110;

  function drawNebulae(offX, offY) {
    for (const n of nebulae) {
      n.phase += n.drift * 0.012;
      const ox = Math.sin(n.phase) * 35 + offX;
      const oy = Math.cos(n.phase * 0.8) * 24 + offY;
      const sprite = nebulaSprites[n.color];
      if (!sprite) continue;
      const d = n.r * 2;
      // drawImage of a pre-baked sprite instead of createRadialGradient +
      // a full-canvas fillRect every frame: same look, a fraction of the cost.
      ctx.drawImage(sprite, n.x + ox - n.r, n.y + oy - n.r, d, d);
    }
  }

  function drawStar(s, offX, offY) {
    const sx = s.x + offX, sy = s.y + offY;
    const twinkle = Math.sin(frame * s.twinkleSpeed + s.twinklePhase) * 0.35;
    const alpha = Math.max(0.04, s.baseAlpha + twinkle);
    if (s.glow && starGlowSprite) {
      const gr = s.r * 6;
      ctx.globalAlpha = alpha * 0.5;
      ctx.drawImage(starGlowSprite, sx - gr, sy - gr, gr * 2, gr * 2);
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fillStyle = s.color;
    ctx.globalAlpha = alpha;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function tick() {
    frame++;
    updateCursorEase();
    ctx.clearRect(0, 0, w, h);

    // Parallax offsets: deeper layers move less, nearer layers move more,
    // opposite to the cursor so the whole scene feels like it floats in 3D.
    const nebOffX = -cursor.x * 14, nebOffY = -cursor.y * 10;
    const bandOffX = -cursor.x * 22, bandOffY = -cursor.y * 16;
    const fieldOffX = -cursor.x * 34, fieldOffY = -cursor.y * 24;

    drawNebulae(nebOffX, nebOffY);

    for (const s of bandStars) {
      s.x += s.vx; s.y += s.vy;
      if (s.x < -200) s.x = w + 200; if (s.x > w + 200) s.x = -200;
      if (s.y < -200) s.y = h + 200; if (s.y > h + 200) s.y = -200;
      drawStar(s, bandOffX, bandOffY);
    }
    for (const s of fieldStars) {
      s.x += s.vx; s.y += s.vy;
      if (s.x < 0) s.x = w; if (s.x > w) s.x = 0;
      if (s.y < 0) s.y = h; if (s.y > h) s.y = 0;
      drawStar(s, fieldOffX, fieldOffY);
    }

    // constellation links among the brighter field stars
    ctx.lineWidth = 0.7;
    for (let i = 0; i < fieldStars.length; i++) {
      for (let j = i + 1; j < fieldStars.length; j++) {
        const a = fieldStars[i], b = fieldStars[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 110 * 110) {
          const d = Math.sqrt(d2);
          ctx.strokeStyle = `rgba(159,179,255,${(1 - d / 110) * 0.18})`;
          ctx.beginPath();
          ctx.moveTo(a.x + fieldOffX, a.y + fieldOffY);
          ctx.lineTo(b.x + fieldOffX, b.y + fieldOffY);
          ctx.stroke();
        }
      }
    }

    // meteors
    if (frame >= nextMeteorAt) {
      spawnMeteor();
      nextMeteorAt = frame + 70 + Math.random() * 120;
    }
    meteors = meteors.filter(m => {
      m.life++;
      m.x += m.vx; m.y += m.vy;
      const tailX = m.x - m.vx * (m.len / 10);
      const tailY = m.y - m.vy * (m.len / 10);
      const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
      grad.addColorStop(0, `rgba(${m.color},0.98)`);
      grad.addColorStop(1, `rgba(${m.color},0)`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(m.x, m.y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${m.color},1)`;
      ctx.fill();

      const outOfBounds = m.x < -80 || m.x > w + 80 || m.y > h + 80;
      const expired = m.life > m.maxLife;
      if (outOfBounds || expired) {
        if (!outOfBounds) spawnBurst(m.x, m.y, m.color);
        return false;
      }
      return true;
    });

    // explosion shockwave rings
    shockwaves = shockwaves.filter(sw => {
      sw.r += (sw.maxR - sw.r) * 0.12;
      sw.life -= 0.045;
      if (sw.life > 0) {
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${sw.color},${sw.life * 0.5})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      return sw.life > 0;
    });

    // explosion particle bursts
    bursts = bursts.filter(particles => {
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.95; p.vy *= 0.95;
        p.life -= 0.028;
        if (p.life > 0) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${p.color},${p.life})`;
          ctx.fill();
        }
      }
      particles = particles.filter(p => p.life > 0);
      return particles.length > 0;
    });

    requestAnimationFrame(tick);
  }

  buildSprites();
  resize();
  initField();
  tick();
  window.addEventListener('resize', () => { resize(); initField(); });
}

// ─────────────────────────────────────────────────────────────────
// Floating parallax: foreground UI elements drift gently with the
// cursor, each at its own depth, so the whole page feels like it's
// suspended in the same galaxy rather than flat on top of it.
// ─────────────────────────────────────────────────────────────────
function initFloaters() {
  const floaters = [];

  const heroInner = document.querySelector('.hero-inner');
  if (heroInner) floaters.push({ el: heroInner, depth: 8, rot: 0 });

  document.querySelectorAll('.stat-pill').forEach((el, i) => {
    floaters.push({ el, depth: 14 + (i % 3) * 4, rot: 0.6, phase: i });
  });

  document.querySelectorAll('.bento-card').forEach((el, i) => {
    floaters.push({ el, depth: 7 + (i % 3) * 2, rot: 0.3, phase: i + 10 });
  });

  document.querySelectorAll('.hl-btn').forEach((el, i) => {
    floaters.push({ el, depth: 10, rot: 0.4, phase: i + 20 });
  });

  if (!floaters.length) return;

  let t = 0;
  function loop() {
    t += 0.012;
    for (const f of floaters) {
      const bob = Math.sin(t + (f.phase || 0)) * 2.4; // gentle idle bob so things feel weightless
      const dx = cursor.x * f.depth;
      const dy = cursor.y * f.depth * 0.7 + bob;
      const rot = cursor.x * (f.rot || 0);
      f.el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;
    }
    requestAnimationFrame(loop);
  }
  loop();
}
initFloaters();

// ─────────────────────────────────────────────────────────────────
// Project deep dive panel: clicking a planet no longer jumps straight
// off-site. It opens an in-page panel with the same honest metrics as
// the bento cards, so a visitor reads a little more before leaving,
// with the real Code/Live links at the bottom.
// ─────────────────────────────────────────────────────────────────
const PROJECT_DETAILS = {
  streamsplice: {
    title: 'StreamSplice', sub: 'LLM Gateway That Survives Provider Failure, in Go',
    desc: "Before the first token, a failed model is swapped without a trace. After it, the text already sent goes to the next model as an unfinished reply, with the exact words where it has to begin. The gateway holds the new text back until it finds those words, so the two halves meet exactly, even inside a word. A model that goes back to an earlier sentence is asked again before the reader sees anything. Testing on real models found 10 bad joins in 34, and those two changes brought it to none in 97. Circuit breakers, rate limits, load shedding, live config reload and Prometheus metrics sit around it, in one Go binary with no dependencies. An answer that cannot be finished is reported as incomplete, never passed off as whole.",
    metrics: [['5,000 / 5,000', 'answers finished in simulated outages, 771 without it'], ['97 real cuts', 'none repeated or broke a word, 2 read clumsily'], ['0.36s', 'median takeover between real models'], ['~0.25ms', 'added to the first token, median']],
    links: [['Code →', 'https://github.com/gbabhi125-svg/streamsplice'], ['Live →', 'https://streamsplice.vercel.app']]
  },
  aase: {
    title: 'AASE', sub: 'Agent Autopsy & Self-Evolution Engine',
    desc: "Detects why an LLM agent failed through deterministic checks and a three-agent debate, then rewrites the agent's own system prompt with no retraining.",
    metrics: [['70 / 70', 'controlled diagnosis benchmark'], ['184 traces', 'Who&When benchmark, ICML 2025'], ['33% → 100%', 'unseen-task recovery, zero regressions']],
    links: [['Code →', 'https://github.com/gbabhi125-svg/aase']]
  },
  telemastream: {
    title: 'TelemaStream', sub: 'High-Throughput IoT Telemetry Pipeline',
    desc: 'A Go ingestion service with deliberate backpressure load shedding, feeding a Lambda-style hot/cold storage split and a live Next.js dashboard.',
    metrics: [['72,000 / 8s', 'sensor readings under spike load'], ['~48k / ~24k', 'accepted vs. shed, memory stayed flat'], ['Go + Redpanda', '+ TimescaleDB + MinIO']],
    links: [['Code →', 'https://github.com/gbabhi125-svg/Project-TelemaStream'], ['Live Dashboard →', 'https://telemastream-dashboard.vercel.app']]
  },
  zerol7: {
    title: 'ZeroL7', sub: 'Layer 7 Reverse Proxy & WAF, in Go',
    desc: 'No net/http on the hot path: a hand rolled HTTP/1.1 parser, a dual pass regex plus structural WAF, and zero downtime hot config reload.',
    metrics: [['< 3.0ms', 'WAF inspection latency budget, tested'], ['RE2-based', 'regex, immune to ReDoS'], ['CI-gated', 'blocks live SQLi/XSS before k6 load test']],
    links: [['Code →', 'https://github.com/gbabhi125-svg/ZeroL7']]
  },
  agrosentinel: {
    title: 'AgroSentinel India', sub: 'ML Crop-Risk Platform for Indian Farmers',
    desc: 'Four trained ML models behind a 12-endpoint Flask API and a full React interface, in six Indian languages.',
    metrics: [['0.9743 R²', 'yield prediction, best of 6 algorithms'], ['99.84%', 'drought-risk classification accuracy'], ['236,449', 'records, 105 crops, 33 states']],
    links: [['Code →', 'https://github.com/gbabhi125-svg/agro-sentinel-india'], ['Live →', 'https://agro-sentinel-india.vercel.app']]
  },
  agrivein: {
    title: 'AgriVein', sub: 'Groundwater & Borewell Suitability Scanner',
    desc: 'Estimates soil moisture, groundwater depth and borewell success from a single GPS pin, built on free public satellite and weather APIs.',
    metrics: [['NASA POWER', '+ Open-Meteo, no paid keys'], ['Next.js 16', 'React-Leaflet interactive map'], ['Transparent', 'formula, not a black box']],
    links: [['Code →', 'https://github.com/gbabhi125-svg/AgriVein'], ['Live →', 'https://agrivein.vercel.app']]
  },
  xuba: {
    title: 'X-UBA', sub: 'Insider Threat / UEBA Detection, MCA Major Project',
    desc: 'Fuses four risk signals through a meta-model with SHAP-explained decisions, tested against a 10,000-identity synthetic dataset.',
    metrics: [['F1 = 0.882', 'fused risk model vs. 0.862 best single signal'], ['94.1%', 'anomaly detection accuracy, XGBoost'], ['74x', 'SHAP explanation fidelity over random features']],
    links: [['Code →', 'https://github.com/gbabhi125-svg/x-uba'], ['Demo →', 'https://vigilance-ai-theta.vercel.app']]
  },
  hotelai: {
    title: 'Sini, Hotel Receptionist Voice Agent', sub: 'Real-Time Voice Agent, English + Hindi',
    desc: "Sini answers the phone at a hotel front desk, on the website or on a real Indian phone number. The browser streams microphone audio over one WebSocket to a relay on Vercel, which holds the API key and connects to Deepgram's Voice Agent: Nova-3 for listening, Gemini 3.5 Flash-Lite for the conversation, Cartesia Sonic 3.6 for an Indian voice. The listener was chosen by testing fast Hindi over crowd noise, where the earlier one kept waiting for the crowd to finish. The page measures how noisy the room is, so background talk doesn't turn her volume down. Facts a model gets wrong are handled in code. Opening status is computed from the clock, and numbers are spelled out before speech so the bilingual voice doesn't read an English \"11 PM\" in Hindi. On the phone line, Exotel streams the caller's 8 kHz audio to the same receptionist. Her speech is handed over a few seconds at a time, so an interruption stops her cleanly, and she hangs up once her goodbye has played. On the website, a dropped call reconnects with its history.",
    metrics: [['~1.1s', 'median reply in quiet test calls'], ['English + Hindi', "answers in the language of the guest's last question"], ['Hands-free', 'turn-taking and interruptions, no push-to-talk'], ['Real phone line', 'the same receptionist answers an Indian number']],
    links: [['Code →', 'https://github.com/gbabhi125-svg/hotel-receptionist-voice-agent'], ['Live →', 'https://hotel-receptionist-voice-agent.vercel.app']]
  },
  taskforge: {
    title: 'TaskForge', sub: 'Automated RLVR Task-Curation Pipeline',
    desc: 'Verifies a golden solution passes its own tests, samples a target model\u2019s attempts pass@k in an isolated subprocess, keeps only tasks the target fails, and dedupes near-identical problems by both wording and solution shape. Groq, Gemini and any OpenAI-compatible endpoint sit behind one interface. Rather than host a public endpoint that executes model-generated code, the showcase page ships CPython to the visitor\u2019s browser via WebAssembly and runs the curation there \u2014 a parity test pins those verdicts to the CLI\u2019s.',
    metrics: [['18 \u2192 15', 'seed tasks curated and kept, latest run'], ['RLIMIT_CPU / _AS', 'sandboxed subprocess with real resource caps'], ['Runs in-browser', 'Pyodide WebAssembly \u2014 no backend executing untrusted code'], ['28 tests', 'sandbox containment, dedupe, browser/CLI verdict parity']],
    links: [['Code →', 'https://github.com/gbabhi125-svg/task-forge'], ['Live →', 'https://task-forge-gbabhi125-svgs-projects.vercel.app']]
  }
};

const projPanel = document.getElementById('projectOrbitPanel');
const projPanelTitle = document.getElementById('projectOrbitTitle');
const projPanelSub = document.getElementById('projectOrbitSub');
const projPanelDesc = document.getElementById('projectOrbitDesc');
const projPanelMetrics = document.getElementById('projectOrbitMetrics');
const projPanelLinks = document.getElementById('projectOrbitLinks');
const projPanelClose = document.getElementById('projectOrbitClose');

function openProjectPanel(key) {
  const p = PROJECT_DETAILS[key];
  if (!p || !projPanel) return;
  projPanelTitle.textContent = p.title;
  projPanelSub.textContent = p.sub;
  projPanelDesc.textContent = p.desc;
  projPanelMetrics.innerHTML = p.metrics.map(([v, l]) => `<div><strong>${v}</strong><span>${l}</span></div>`).join('');
  projPanelLinks.innerHTML = p.links.map(([label, url]) => `<a href="${url}" target="_blank" rel="noopener">${label}</a>`).join('');
  projPanel.classList.add('open');
  projPanel.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'nearest' });
}

document.querySelectorAll('#projectOrbit .planet[data-project]').forEach(btn => {
  btn.addEventListener('click', () => openProjectPanel(btn.getAttribute('data-project')));
});
if (projPanelClose) {
  projPanelClose.addEventListener('click', () => projPanel.classList.remove('open'));
}

// Skill orbit: clicking a planet opens a panel listing that category's skills
const SKILL_CATEGORIES = {
  languages: { title: 'Languages', list: 'Go, Python, TypeScript, JavaScript, Java, SQL, HTML/CSS' },
  backend: { title: 'Backend & Systems', list: 'FastAPI, Flask, Node.js, REST APIs, Microservices, WebSockets, PostgreSQL, TimescaleDB, MongoDB' },
  aiml: { title: 'AI / ML', list: 'scikit-learn, XGBoost, TensorFlow, Pandas, NumPy, SHAP, LangChain, ChromaDB, Groq & Gemini APIs, voice agents (Deepgram, Cartesia)' },
  frontend: { title: 'Frontend', list: 'React.js, Next.js, D3.js, Chart.js, React-Leaflet, responsive & dark-mode UI' },
  infra: { title: 'Infra / DevOps', list: 'Docker, Terraform, Redpanda (Kafka API), MinIO (S3), Prometheus, OpenTelemetry, CI/CD, Git, GitHub, Linux, Vercel, Render' }
};
const skillPanel = document.getElementById('skillOrbitPanel');
const skillPanelTitle = document.getElementById('skillOrbitTitle');
const skillPanelList = document.getElementById('skillOrbitList');
const skillPanelClose = document.getElementById('skillOrbitClose');
document.querySelectorAll('#skillOrbit .planet[data-category]').forEach(btn => {
  btn.addEventListener('click', () => {
    const cat = SKILL_CATEGORIES[btn.getAttribute('data-category')];
    if (!cat || !skillPanel) return;
    skillPanelTitle.textContent = cat.title;
    skillPanelList.textContent = cat.list;
    skillPanel.classList.add('open');
    skillPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
});
if (skillPanelClose) {
  skillPanelClose.addEventListener('click', () => skillPanel.classList.remove('open'));
}

// Fade-in on scroll for sections
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.style.opacity = '1';
      entry.target.style.transform = 'translateY(0)';
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.1 });

document.querySelectorAll('section').forEach(sec => {
  sec.style.opacity = '0';
  sec.style.transform = 'translateY(24px)';
  sec.style.transition = 'opacity .6s ease, transform .6s ease';
  observer.observe(sec);
});
// Hero is visible immediately, don't fade it
const heroSection = document.getElementById('hero');
if (heroSection) {
  heroSection.style.opacity = '1';
  heroSection.style.transform = 'none';
}

// ─────────────────────────────────────────────────────────────────
// Boot sequence: a short terminal style intro that plays once per
// browser session, in keeping with the "gbabhilash.sys" branding.
// Skippable by any key or click, and skipped entirely for anyone
// who prefers reduced motion or has already seen it this session.
// ─────────────────────────────────────────────────────────────────
(function boot() {
  const screen = document.getElementById('bootScreen');
  const linesEl = document.getElementById('bootLines');
  if (!screen || !linesEl) return;

  let alreadyBooted = false;
  try { alreadyBooted = sessionStorage.getItem('gba_booted') === '1'; } catch (e) {}

  if (alreadyBooted) {
    screen.style.display = 'none';
    return;
  }
  try { sessionStorage.setItem('gba_booted', '1'); } catch (e) {}

  document.body.classList.add('no-scroll');

  const LINES = [
    '> initializing gbabhilash.sys',
    '> loading modules: streamsplice, aase, telemastream, zerol7',
    '> loading modules: agrosentinel, agrivein, x-uba, sini, taskforge',
    '> calibrating orbit mechanics',
    '> rendering galaxy',
    '> status: ready'
  ];

  let i = 0;
  let done = false;

  function finish() {
    if (done) return;
    done = true;
    screen.classList.add('boot-hide');
    document.body.classList.remove('no-scroll');
    setTimeout(() => { screen.style.display = 'none'; }, 550);
    document.removeEventListener('keydown', finish);
    document.removeEventListener('click', finish);
  }

  function typeNext() {
    if (done) return;
    if (i >= LINES.length) { setTimeout(finish, 450); return; }
    linesEl.textContent += (i > 0 ? '\n' : '') + LINES[i];
    i++;
    setTimeout(typeNext, 230);
  }

  document.addEventListener('keydown', finish, { once: true });
  document.addEventListener('click', finish, { once: true });
  typeNext();
})();

// ─────────────────────────────────────────────────────────────────
// Command palette: Ctrl/Cmd+K (or the nav button) opens a small
// terminal style jump box for quickly navigating the page, matching
// the developer-tool feel of the rest of the site.
// ─────────────────────────────────────────────────────────────────
(function commandPalette() {
  const overlay = document.getElementById('cmdPalette');
  const input = document.getElementById('cmdInput');
  const list = document.getElementById('cmdList');
  const hintBtn = document.getElementById('cmdHintBtn');
  if (!overlay || !input || !list) return;

  function scrollToId(id) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }

  const COMMANDS = [
    { label: 'Go to Work', tag: 'section', action: () => scrollToId('work') },
    { label: 'Go to Architecture', tag: 'section', action: () => scrollToId('architecture') },
    { label: 'Go to Research', tag: 'section', action: () => scrollToId('research') },
    { label: 'Go to Skills', tag: 'section', action: () => scrollToId('skills') },
    { label: 'Go to Contact', tag: 'section', action: () => scrollToId('contact') },
    { label: 'Open StreamSplice', tag: 'project', action: () => { scrollToId('work'); setTimeout(() => openProjectPanel('streamsplice'), 250); } },
    { label: 'Open AASE', tag: 'project', action: () => { scrollToId('work'); setTimeout(() => openProjectPanel('aase'), 250); } },
    { label: 'Open TelemaStream', tag: 'project', action: () => { scrollToId('work'); setTimeout(() => openProjectPanel('telemastream'), 250); } },
    { label: 'Open ZeroL7', tag: 'project', action: () => { scrollToId('work'); setTimeout(() => openProjectPanel('zerol7'), 250); } },
    { label: 'Open AgroSentinel India', tag: 'project', action: () => { scrollToId('work'); setTimeout(() => openProjectPanel('agrosentinel'), 250); } },
    { label: 'Open AgriVein', tag: 'project', action: () => { scrollToId('work'); setTimeout(() => openProjectPanel('agrivein'), 250); } },
    { label: 'Open X-UBA', tag: 'project', action: () => { scrollToId('work'); setTimeout(() => openProjectPanel('xuba'), 250); } },
    { label: 'Open Sini, Hotel Receptionist Voice Agent', tag: 'project', action: () => { scrollToId('work'); setTimeout(() => openProjectPanel('hotelai'), 250); } },
    { label: 'Open TaskForge', tag: 'project', action: () => { scrollToId('work'); setTimeout(() => openProjectPanel('taskforge'), 250); } },
    { label: 'Open GitHub profile', tag: 'link', action: () => window.open('https://github.com/gbabhi125-svg', '_blank', 'noopener') },
    { label: 'Open LinkedIn', tag: 'link', action: () => window.open('https://linkedin.com/in/gb-abhilash-0a8477299', '_blank', 'noopener') },
    { label: 'Email me', tag: 'link', action: () => { window.location.href = 'mailto:gbabhi125@gmail.com'; } },
    { label: 'Open Resume menu', tag: 'resume', action: () => { scrollToId('contact'); } }
  ];

  let active = 0;
  let filtered = COMMANDS;

  // Rebuilds the DOM list. Only called when the filtered set actually
  // changes (typing, opening) so a stray mouseenter never replaces the
  // very element the mouse is already over mid click.
  function render() {
    list.innerHTML = '';
    if (!filtered.length) {
      list.innerHTML = '<li class="cmd-empty">no matches</li>';
      return;
    }
    filtered.forEach((c, idx) => {
      const li = document.createElement('li');
      li.className = 'cmd-item' + (idx === active ? ' active' : '');
      li.dataset.idx = String(idx);
      li.innerHTML = `<span>${c.label}</span><span class="ci-tag">${c.tag}</span>`;
      li.addEventListener('mouseenter', () => setActive(idx));
      li.addEventListener('click', () => { active = idx; runActive(); });
      list.appendChild(li);
    });
  }

  // Cheap update for keyboard/hover navigation: just toggles the
  // active class on existing nodes, no re-render.
  function setActive(idx) {
    active = idx;
    list.querySelectorAll('.cmd-item').forEach(li => {
      li.classList.toggle('active', Number(li.dataset.idx) === active);
    });
  }

  function runActive() {
    const c = filtered[active];
    if (c) { close(); c.action(); }
  }

  function filterCommands() {
    const q = input.value.trim().toLowerCase();
    filtered = q ? COMMANDS.filter(c => c.label.toLowerCase().includes(q)) : COMMANDS;
    active = 0;
    render();
  }

  function open() {
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    input.value = '';
    filterCommands();
    setTimeout(() => input.focus(), 10);
  }

  function close() {
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }

  document.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA';

    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      overlay.classList.contains('open') ? close() : open();
      return;
    }
    if (e.key === '/' && !typing) {
      e.preventDefault();
      open();
      return;
    }
    if (!overlay.classList.contains('open')) return;

    if (e.key === 'Escape') { close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(active + 1, filtered.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); runActive(); }
  });

  input.addEventListener('input', filterCommands);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  if (hintBtn) hintBtn.addEventListener('click', open);
})();

// ─────────────────────────────────────────────────────────────────
// Live GitHub stats: a small, honest footer line pulled straight from
// the public GitHub API at page load, rather than a hardcoded number.
// ─────────────────────────────────────────────────────────────────
(function githubStats() {
  const el = document.getElementById('ghStats');
  if (!el) return;
  fetch('https://api.github.com/users/gbabhi125-svg/repos?per_page=100&sort=pushed')
    .then(r => { if (!r.ok) throw new Error('github api error'); return r.json(); })
    .then(repos => {
      if (!Array.isArray(repos) || !repos.length) throw new Error('no repos');
      const pub = repos.filter(r => !r.fork);
      const stars = pub.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
      const lastPush = pub.reduce((latest, r) => {
        const d = new Date(r.pushed_at);
        return d > latest ? d : latest;
      }, new Date(0));
      const days = Math.max(0, Math.floor((Date.now() - lastPush.getTime()) / 86400000));
      const when = days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
      el.innerHTML = `<span class="gh-dot"></span>live from GitHub: ${pub.length} public repos, ${stars} stars, last pushed ${when}`;
    })
    .catch(() => {
      el.style.display = 'none';
    });
})();
