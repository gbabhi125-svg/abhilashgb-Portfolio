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

// Galaxy background: twinkling starfield, constellation links, drifting nebula glow,
// and meteors that streak across and explode into a particle burst.
const canvas = document.getElementById('bgCanvas');
if (canvas) {
  const ctx = canvas.getContext('2d');
  const STAR_COLORS = ['#EAF2FF', '#38E1FF', '#2E8BFF', '#7C5CFF'];

  let stars = [];
  let nebulae = [];
  let meteors = [];
  let bursts = [];
  let w = 0, h = 0, dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initField() {
    const count = Math.min(170, Math.floor((w * h) / 9000));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.4 + 0.35,
      baseAlpha: Math.random() * 0.5 + 0.25,
      twinkleSpeed: Math.random() * 0.02 + 0.006,
      twinklePhase: Math.random() * Math.PI * 2,
      vx: (Math.random() - 0.5) * 0.04,
      vy: (Math.random() - 0.5) * 0.04,
      color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)]
    }));

    nebulae = Array.from({ length: 3 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 260 + 200,
      color: Math.random() > 0.5 ? '124,92,255' : '46,139,255',
      drift: Math.random() * 0.06 + 0.02,
      phase: Math.random() * Math.PI * 2
    }));
  }

  function spawnMeteor() {
    const fromLeft = Math.random() > 0.5;
    const startX = fromLeft ? -40 : w + 40;
    const startY = Math.random() * h * 0.6;
    const speed = Math.random() * 7 + 6;
    const angle = (fromLeft ? 1 : -1) * (Math.PI / 7 + Math.random() * 0.25);
    meteors.push({
      x: startX, y: startY,
      vx: Math.cos(angle) * speed * (fromLeft ? 1 : -1),
      vy: Math.sin(angle) * speed,
      len: Math.random() * 90 + 70,
      life: 0,
      maxLife: 70 + Math.random() * 30,
      color: Math.random() > 0.5 ? '56,225,255' : '124,92,255'
    });
  }

  function spawnBurst(x, y, color) {
    const n = 22;
    const particles = Array.from({ length: n }, () => {
      const a = Math.random() * Math.PI * 2;
      const sp = Math.random() * 3.2 + 0.6;
      return { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color };
    });
    bursts.push(particles);
  }

  let frame = 0;
  let nextMeteorAt = 90 + Math.random() * 150;

  function tick() {
    frame++;
    ctx.clearRect(0, 0, w, h);

    // nebula glow
    for (const n of nebulae) {
      n.phase += n.drift * 0.01;
      const ox = Math.sin(n.phase) * 30;
      const oy = Math.cos(n.phase * 0.8) * 20;
      const grad = ctx.createRadialGradient(n.x + ox, n.y + oy, 0, n.x + ox, n.y + oy, n.r);
      grad.addColorStop(0, `rgba(${n.color},0.06)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // stars
    for (const s of stars) {
      s.x += s.vx; s.y += s.vy;
      if (s.x < 0) s.x = w; if (s.x > w) s.x = 0;
      if (s.y < 0) s.y = h; if (s.y > h) s.y = 0;
      const twinkle = Math.sin(frame * s.twinkleSpeed + s.twinklePhase) * 0.35;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.globalAlpha = Math.max(0.05, s.baseAlpha + twinkle);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // constellation links between nearby stars
    ctx.lineWidth = 0.6;
    for (let i = 0; i < stars.length; i++) {
      for (let j = i + 1; j < stars.length; j++) {
        const a = stars[i], b = stars[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 85 * 85) {
          const d = Math.sqrt(d2);
          ctx.strokeStyle = `rgba(56,225,255,${(1 - d / 85) * 0.12})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    // meteors
    if (frame >= nextMeteorAt) {
      spawnMeteor();
      nextMeteorAt = frame + 110 + Math.random() * 180;
    }
    meteors = meteors.filter(m => {
      m.life++;
      m.x += m.vx; m.y += m.vy;
      const tailX = m.x - m.vx * (m.len / 10);
      const tailY = m.y - m.vy * (m.len / 10);
      const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
      grad.addColorStop(0, `rgba(${m.color},0.95)`);
      grad.addColorStop(1, `rgba(${m.color},0)`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(m.x, m.y, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${m.color},1)`;
      ctx.fill();

      const outOfBounds = m.x < -60 || m.x > w + 60 || m.y > h + 60;
      const expired = m.life > m.maxLife;
      if (outOfBounds || expired) {
        if (!outOfBounds) spawnBurst(m.x, m.y, m.color);
        return false;
      }
      return true;
    });

    // explosion bursts
    bursts = bursts.filter(particles => {
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.96; p.vy *= 0.96;
        p.life -= 0.035;
        if (p.life > 0) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.4, 0, Math.PI * 2);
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
