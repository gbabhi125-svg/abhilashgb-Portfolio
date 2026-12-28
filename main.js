const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
// The wide layout. A phone showing the desktop site is wide but tall, and keeps the phone layout.
const roomy = matchMedia("(min-width: 60rem) and (min-aspect-ratio: 2/3)");

// ---- the name: letters near your finger stretch, and the others make room
const nameBox = $("name");
const letters = [...nameBox.children];
const STOPS = [50, 75, 100, 125, 150];
let widths = []; // for each letter, how wide it is at each stop, in em
let size = 0;    // font size in px
let touchX = null;
const pull = letters.map(() => 0);

function measure() {
  const probe = document.createElement("span");
  probe.style.cssText = "position:absolute;visibility:hidden;font-size:200px;line-height:1";
  nameBox.append(probe);
  widths = letters.map((el) => STOPS.map((s) => {
    probe.style.fontStretch = `${s}%`;
    probe.textContent = el.textContent;
    return probe.getBoundingClientRect().width / 200;
  }));
  probe.remove();
}
const widthAt = (w, s) => {
  const i = Math.min(3, Math.max(0, Math.floor((s - 50) / 25)));
  return w[i] + ((w[i + 1] - w[i]) * (s - STOPS[i])) / 25;
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function layName() {
  if (!widths.length) return;
  const room = nameBox.clientWidth;
  // Find the common stretch that makes all the letters fill the line exactly.
  let lo = -60, hi = 160;
  for (let n = 0; n < 18; n++) {
    const mid = (lo + hi) / 2;
    const total = letters.reduce((sum, _, i) => sum + widthAt(widths[i], clamp(mid + pull[i] * 74, 50, 150)) * size, 0);
    if (total > room) hi = mid; else lo = mid;
  }
  letters.forEach((el, i) => { el.style.fontStretch = `${clamp(lo + pull[i] * 74, 50, 150).toFixed(1)}%`; });
}
function sizeName() {
  const room = nameBox.clientWidth;
  const even = widths.reduce((sum, w) => sum + widthAt(w, 64), 0);
  const tallest = roomy.matches ? innerHeight * 0.52 : innerHeight * 0.26;
  size = Math.min(room / even, tallest);
  nameBox.style.fontSize = `${size}px`;
  layName();
}
let moving = 0;
function moveName() {
  moving = 0;
  const box = nameBox.getBoundingClientRect();
  let rest = 0;
  let x = 0;
  letters.forEach((el, i) => {
    const w = el.offsetWidth;
    const middle = (x + w / 2) / box.width;
    x += w;
    const goal = touchX === null ? 0 : Math.exp(-(((touchX - middle) / 0.15) ** 2));
    pull[i] += (goal - pull[i]) * 0.14;
    rest = Math.max(rest, Math.abs(goal - pull[i]));
  });
  layName();
  if (rest > 0.004) moving = requestAnimationFrame(moveName);
}
const stir = () => { if (!moving && widths.length && !calm) moving = requestAnimationFrame(moveName); };

document.fonts.load("850 100px Anybody", "ABHILS").then(() => {
  measure();
  sizeName();
  if (calm) return;
  // One wave through the name, to show that it moves.
  const start = performance.now();
  const wave = (now) => {
    const t = (now - start) / 1500;
    touchX = t < 1 ? -0.15 + t * 1.3 : null;
    stir();
    if (t < 1) requestAnimationFrame(wave);
  };
  setTimeout(() => requestAnimationFrame(wave), 350);
});
let lastWidth = innerWidth;
addEventListener("resize", () => {
  // Phones change the height while scrolling. Only a new width needs a new name.
  if (innerWidth === lastWidth && matchMedia("(hover: none)").matches) return;
  lastWidth = innerWidth;
  if (widths.length) sizeName();
});

// ---- the robot
const stage = $("stage");
const hero = $("hero");
let robot = null;
const LINES = ["Hello!", "I look for bugs", "Then I fix them", "Hire Abhilash", "70/70", "Pull my plug", "Ouch"];
let line = 0;
(async () => {
  try {
    const { createRobot } = await import("./robot.js");
    robot = await createRobot($("robot"), { onSlow: () => { stage.classList.remove("live"); robot = null; } });
  } catch { /* the picture stays */ }
  if (!robot) return;
  stage.classList.add("live");
  setTimeout(() => robot?.say(LINES[line++]), 900);
})();
stage.addEventListener("click", () => robot?.say(LINES[line++ % LINES.length]));

function follow(x, y) {
  const box = stage.getBoundingClientRect();
  if (box.bottom < 0) return;
  robot?.look((x - box.left - box.width / 2) / (Math.min(innerWidth, 1100) * 0.5), (y - box.top - box.height * 0.4) / (innerHeight * 0.5));
}
addEventListener("pointermove", (e) => {
  follow(e.clientX, e.clientY);
  if (e.pointerType === "mouse") {
    const box = nameBox.getBoundingClientRect();
    const near = e.clientY < box.bottom + 40;
    const x = near ? (e.clientX - box.left) / box.width : null;
    if (x !== null || touchX !== null) { touchX = x; stir(); }
  }
}, { passive: true });
hero.addEventListener("touchmove", (e) => {
  const t = e.touches[0];
  const box = nameBox.getBoundingClientRect();
  follow(t.clientX, t.clientY);
  touchX = (t.clientX - box.left) / box.width;
  stir();
}, { passive: true });
hero.addEventListener("touchstart", (e) => follow(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
for (const end of ["touchend", "touchcancel"]) hero.addEventListener(end, () => { touchX = null; stir(); });

// ---- the belt. It is a real scroller, so a swipe works by itself; this only
// keeps it moving, joins its two ends, and lets go while someone holds it.
const ride = $("ride");
{
  let at = 0, last = 0, rest = 0, seen = false, held = false;
  const half = () => ride.firstElementChild.offsetWidth;
  const step = (now) => {
    if (!seen) return;
    requestAnimationFrame(step);
    const dt = Math.min(60, now - last);
    last = now;
    if (held || now < rest) { at = ride.scrollLeft; return; }
    at += (dt * half()) / 60000;
    if (at >= half()) at -= half();
    ride.scrollLeft = at;
  };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting === seen || calm) return;
    seen = e.isIntersecting;
    last = performance.now();
    at = ride.scrollLeft;
    if (seen) requestAnimationFrame(step);
  }).observe(ride);
  const hold = () => { held = true; };
  const free = () => { held = false; rest = performance.now() + 1600; };
  ride.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") hold(); });
  ride.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") free(); });
  ride.addEventListener("touchstart", hold, { passive: true });
  for (const end of ["touchend", "touchcancel"]) ride.addEventListener(end, free);
  ride.addEventListener("focusin", hold);
  ride.addEventListener("focusout", free);
  // Swiping past either end carries on from the other one.
  ride.addEventListener("scroll", () => {
    if (ride.scrollLeft >= half()) ride.scrollLeft -= half();
    else if (ride.scrollLeft <= 0 && (held || performance.now() < rest)) ride.scrollLeft = half() - 1;
  }, { passive: true });
}

// How far down the bar at the top reaches.
const below = () => (roomy.matches ? 88 : 4.5 * parseFloat(getComputedStyle(document.documentElement).fontSize));

// ---- the stack of cards. Each one stops where all of it can be read, and
// sinks back a little when the next one covers it.
const cards = [...document.querySelectorAll(".card")];
let tops = [];
function placeCards() {
  const bar = below();
  const screen = document.documentElement.clientHeight;
  tops = cards.map((card, i) => Math.min(bar + (roomy.matches ? i * 5 : 0), screen - card.offsetHeight - 14));
  cards.forEach((card, i) => card.style.setProperty("--top", `${tops[i]}px`));
  onScroll();
}
let queued = false;
function onScroll() {
  queued = false;
  const page = document.documentElement;
  $("progress").style.transform = `scaleX(${page.scrollTop / Math.max(1, page.scrollHeight - page.clientHeight)})`;
  cards.forEach((card, i) => {
    const next = cards[i + 1];
    if (!next) return;
    const covered = clamp((tops[i] + card.offsetHeight - next.getBoundingClientRect().top) / card.offsetHeight, 0, 1);
    const value = covered.toFixed(3);
    if (card.dataset.under !== value) { card.dataset.under = value; card.style.setProperty("--under", value); }
  });
}
addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
const watch = new ResizeObserver(placeCards);
cards.forEach((card) => watch.observe(card));
let lastSize = "";
addEventListener("resize", () => { const now = `${innerWidth}`; if (now !== lastSize || roomy.matches) { lastSize = now; placeCards(); } });
placeCards();

// A stuck card has no fixed place of its own, so add up the ones before it.
function goTo(id) {
  const index = cards.findIndex((c) => c.id === id);
  const behavior = calm ? "auto" : "smooth";
  if (index < 0) { document.getElementById(id)?.scrollIntoView({ behavior }); return; }
  const stack = $("stack");
  const gap = parseFloat(getComputedStyle(stack).rowGap) || 0;
  const before = cards.slice(0, index).reduce((sum, c) => sum + c.offsetHeight + gap, 0);
  const top = stack.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(stack).paddingTop) + before;
  scrollTo({ top: top - below(), behavior });
}
document.addEventListener("click", (e) => {
  const link = e.target.closest('a[href^="#"]');
  if (!link) return;
  closeSheet();
  const id = link.hash.slice(1);
  if (!id || id === "top") return;
  e.preventDefault();
  history.replaceState(null, "", `#${id}`);
  goTo(id);
});
if (cards.some((c) => `#${c.id}` === location.hash)) setTimeout(() => goTo(location.hash.slice(1)), 300);

// ---- menus
const burger = $("burger");
const sheet = $("sheet");
function closeSheet() {
  sheet.hidden = true;
  burger.setAttribute("aria-expanded", "false");
  document.documentElement.style.overflow = "";
}
burger.addEventListener("click", () => {
  if (!sheet.hidden) { closeSheet(); return; }
  sheet.hidden = false;
  burger.setAttribute("aria-expanded", "true");
  document.documentElement.style.overflow = "hidden";
});
const resumes = $("resumeMenu");
document.addEventListener("click", (e) => { if (!resumes.contains(e.target) || e.target.closest("a")) resumes.open = false; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { resumes.open = false; closeSheet(); } });

$("copyMail").addEventListener("click", async (e) => {
  try {
    await navigator.clipboard.writeText("gbabhi125@gmail.com");
    e.target.textContent = "Copied";
    setTimeout(() => { e.target.textContent = "Copy"; }, 1800);
  } catch { location.href = "mailto:gbabhi125@gmail.com"; }
});

// ---- search
const palette = $("palette");
const input = $("paletteInput");
const list = $("paletteList");
const open = (url) => () => window.open(url, "_blank", "noopener");
const ITEMS = [
  ...["Work", "Skills", "Research", "Contact"].map((s) => [s, "section", () => goTo(s.toLowerCase())]),
  ...cards.map((c) => [c.querySelector("h3").textContent, "project", () => goTo(c.id)]),
  ["GitHub", "link", open("https://github.com/gbabhi125-svg")],
  ["LinkedIn", "link", open("https://linkedin.com/in/gb-abhilash-0a8477299")],
  ["Email me", "link", () => { location.href = "mailto:gbabhi125@gmail.com"; }],
  ["Resumes", "section", () => goTo("contact")],
];
let shown = ITEMS;
let active = 0;
function drawList() {
  list.replaceChildren(...shown.map(([label, kind, run], i) => {
    const li = document.createElement("li");
    li.setAttribute("aria-selected", String(i === active));
    const tag = document.createElement("span");
    tag.textContent = kind;
    li.append(label, tag);
    li.addEventListener("click", () => { palette.close(); run(); });
    return li;
  }));
  if (!shown.length) list.append(Object.assign(document.createElement("li"), { textContent: "Nothing by that name" }));
  list.children[active]?.scrollIntoView({ block: "nearest" });
}
function openPalette() {
  input.value = "";
  shown = ITEMS;
  active = 0;
  drawList();
  palette.showModal();
  input.focus();
}
input.addEventListener("input", () => {
  const q = input.value.trim().toLowerCase();
  shown = ITEMS.filter(([label]) => label.toLowerCase().includes(q));
  active = 0;
  drawList();
});
input.addEventListener("keydown", (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step && shown.length) { e.preventDefault(); active = (active + step + shown.length) % shown.length; drawList(); }
  if (e.key === "Enter" && shown[active]) { e.preventDefault(); palette.close(); shown[active][2](); }
});
palette.addEventListener("click", (e) => { if (e.target === palette) palette.close(); });
$("openPalette").addEventListener("click", openPalette);
addEventListener("keydown", (e) => {
  const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName);
  if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
    e.preventDefault();
    if (palette.open) palette.close(); else openPalette();
  }
});

// ---- a live line from GitHub. It stays empty if GitHub does not answer.
fetch("https://api.github.com/users/gbabhi125-svg/repos?per_page=100&sort=pushed")
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((repos) => {
    const own = repos.filter((r) => !r.fork);
    if (!own.length) return;
    const days = Math.max(0, Math.floor((Date.now() - Math.max(...own.map((r) => new Date(r.pushed_at)))) / 864e5));
    const when = days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
    $("ghStats").textContent = `${own.length} public repositories on GitHub, last pushed ${when}`;
  })
  .catch(() => {});
