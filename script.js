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
    // Cap at 1.5x: canvas pixel work scales with dpr squared, and 2x on a
    // phone or retina screen was the main source of the reported lag.
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
      ngrad.addColorStop(0, `rgba(${color},0.22)`);
      ngrad.addColorStop(0.5, `rgba(${color},0.09)`);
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
      baseAlpha: bright ? Math.random() * 0.35 + 0.55 : Math.random() * 0.45 + 0.2,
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
    const fieldCount = Math.min(110, Math.floor((w * h) / 13000));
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
      const grad = ctx.createRadialGradient(n.x + ox, n.y + oy, 0, n.x + ox, n.y + oy, n.r);
      grad.addColorStop(0, `rgba(${n.color},0.10)`);
      grad.addColorStop(0.5, `rgba(${n.color},0.04)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawStar(s, offX, offY) {
    const sx = s.x + offX, sy = s.y + offY;
    const twinkle = Math.sin(frame * s.twinkleSpeed + s.twinklePhase) * 0.35;
    const alpha = Math.max(0.04, s.baseAlpha + twinkle);
    if (s.glow) {
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, s.r * 6);
      g.addColorStop(0, `rgba(255,255,255,${alpha * 0.5})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r * 6, 0, Math.PI * 2);
      ctx.fill();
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

// Project orbit: clicking a planet opens that project
document.querySelectorAll('#projectOrbit .planet[data-url]').forEach(btn => {
  btn.addEventListener('click', () => {
    window.open(btn.getAttribute('data-url'), '_blank', 'noopener');
  });
});

// Skill orbit: clicking a planet opens a panel listing that category's skills
const SKILL_CATEGORIES = {
  languages: { title: 'Languages', list: 'Go, Python, TypeScript, JavaScript, Java, SQL, HTML/CSS' },
  backend: { title: 'Backend & Systems', list: 'FastAPI, Flask, Node.js, REST APIs, Microservices, WebSockets, PostgreSQL, TimescaleDB, MongoDB' },
  aiml: { title: 'AI / ML', list: 'scikit-learn, XGBoost, TensorFlow, Pandas, NumPy, SHAP, LangChain, ChromaDB, Groq & Gemini APIs' },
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
