// The robot on the front page. Its eyes follow you, and its mouth is a small
// board of lamps that can spell words.
// Rebuild ../robot.js with: npm install && npm run build
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const PAINT = "#ff4a12";
const COLS = 23, ROWS = 5, PITCH = 0.105;
const GLYPHS = {
  A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111",
  F: "111100110100100", G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010",
  K: "101101110101101", L: "100100100100111", M: "101111111101101", N: "110101101101101", O: "010101101101010",
  P: "110101110100100", Q: "010101101111011", R: "110101110101101", S: "011100010001110", T: "111010010010010",
  U: "101101101101111", V: "101101101101010", W: "101101111111101", X: "101101010101101", Y: "101101010010010",
  Z: "111001010100111", 0: "111101101101111", 1: "010110010010111", 2: "110001010100111", 3: "111001011001111",
  4: "101101111001001", 5: "111100110001110", 6: "011100111101111", 7: "111001010010010", 8: "111101111101111",
  9: "111101111001110", "!": "010010010000010", "?": "110001010000010", "/": "001001010100100", "'": "010010000000000", " ": "000000000000000",
};

export async function createRobot(canvas, { onSlow = () => {} } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return null;
  }
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  scene.environmentIntensity = 0.8;
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 100);
  const sun = new THREE.DirectionalLight("#ffffff", 2.3);
  sun.position.set(-9, 5.5, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -6, near: 2, far: 34 });
  scene.add(sun);

  const std = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const paint = new THREE.MeshPhysicalMaterial({ color: PAINT, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.1 });
  const lidPaint = paint.clone();
  lidPaint.side = THREE.DoubleSide;
  const steel = std("#d5d8db", 0.22, 1);
  const brass = std("#e8b84e", 0.2, 1);
  const rubber = std("#151515", 0.55);
  const black = new THREE.MeshPhysicalMaterial({ color: "#0c0b0b", roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06 });
  const glow = (color, power = 1) => new THREE.MeshStandardMaterial({ color, roughness: 0.25, emissive: color, emissiveIntensity: power });

  const add = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const disc = (parent, r, h, material, x, y, z, axis) => {
    const m = add(parent, new THREE.CylinderGeometry(r, r, h, 48), material, x, y, z);
    if (axis === "x") m.rotation.z = Math.PI / 2;
    if (axis === "z") m.rotation.x = Math.PI / 2;
    return m;
  };
  const slab = (w, h, r, depth, bevel) => {
    const s = new THREE.Shape();
    const [x, y] = [w / 2 - bevel, h / 2 - bevel];
    s.moveTo(-x + r, -y);
    s.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0);
    s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2);
    s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
    s.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5 - 0.02);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 14 });
  };

  // ---- body
  const root = group(scene);
  const bust = group(root, 0, -2.75, -0.1);
  add(bust, new RoundedBoxGeometry(4.3, 4.1, 2.3, 8, 0.72), paint, 0, -0.8);
  for (let i = 0; i < 4; i++) add(bust, slab(2.5, 0.13, 0.06, 0.03, 0.02), black, 0, -0.62 - i * 0.27, 1.13);
  add(bust, new RoundedBoxGeometry(1.9, 0.82, 0.36, 6, 0.17), black, -0.62, 0.28, 1.05);
  ["#4fd0b0", "#ffc400", "#1f6bff"].forEach((c, i) => add(bust, new THREE.SphereGeometry(0.13, 24, 16), glow(c, 0.7), -1.15 + i * 0.53, 0.28, 1.24));
  disc(bust, 0.42, 0.14, steel, 1.1, 0.28, 1.14, "z");
  disc(bust, 0.35, 0.05, std("#f3ead2", 0.5), 1.1, 0.28, 1.2, "z");
  const dial = group(bust, 1.1, 0.22, 1.24);
  add(dial, new THREE.BoxGeometry(0.035, 0.3, 0.02), std("#d3200c", 0.4), 0, 0.11, 0);
  const socket = add(bust, new THREE.TorusGeometry(0.3, 0.09, 16, 40), brass, 1.72, 1.0, 0.55);
  socket.rotation.set(-0.9, 0.5, 0);
  for (let i = 0; i < 5; i++) {
    const r = add(root, new THREE.TorusGeometry(0.72 - i * 0.02, 0.14, 14, 44), rubber, 0, -1.62 + i * 0.17, -0.1);
    r.rotation.x = Math.PI / 2;
  }

  // ---- head
  const neck = group(root, 0, -0.95, -0.1);
  const head = group(neck, 0, 1.35, 0.1);
  add(head, new RoundedBoxGeometry(3.5, 2.62, 2.6, 10, 0.68), paint);
  add(head, slab(2.92, 2.0, 0.36, 0.12, 0.06), black, 0, 0.02, 1.2);
  for (const s of [-1, 1]) {
    disc(head, 0.58, 0.46, brass, s * 1.86, 0.05, 0, "x");
    disc(head, 0.44, 0.1, steel, s * 2.1, 0.05, 0, "x");
    disc(head, 0.22, 0.06, std("#030303", 1), s * 2.14, 0.05, 0, "x");
  }
  const patch = group(head, -0.95, 1.2, 1.06);
  patch.rotation.set(0.78, 0, 0.12);
  add(patch, new RoundedBoxGeometry(1.0, 0.07, 0.72, 3, 0.03), std("#c3c8cd", 0.34, 1));
  for (const x of [-0.4, 0.4]) for (const z of [-0.26, 0.26]) add(patch, new THREE.SphereGeometry(0.055, 14, 10), steel, x, 0.04, z);
  const aerial = group(head, 0.82, 1.28, 0);
  disc(aerial, 0.2, 0.12, steel, 0, 0.03, 0);
  add(aerial, new THREE.CylinderGeometry(0.035, 0.05, 0.62, 16), steel, 0, 0.34, 0);
  add(aerial, new THREE.SphereGeometry(0.21, 32, 24), glow("#ffc400", 0.55), 0, 0.74, 0);

  const eyes = [-1, 1].map((s) => {
    const g = group(head, s * 0.7, 0.33, 1.3);
    add(g, new THREE.TorusGeometry(0.56, 0.085, 18, 56), steel, 0, 0, 0.1);
    const eyeball = group(g, 0, 0, 0.02);
    add(eyeball, new THREE.SphereGeometry(0.5, 40, 28), black);
    const cap = (r, t, material) => { const m = add(eyeball, new THREE.SphereGeometry(r, 40, 16, 0, Math.PI * 2, 0, t), material); m.rotation.x = Math.PI / 2; m.castShadow = false; return m; };
    cap(0.505, 0.72, glow("#ffd27a", 0.75));
    cap(0.512, 0.34, std("#120c06", 0.3));
    const glint = add(eyeball, new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: "#ffffff" }), -0.13, 0.17, 0.475);
    glint.castShadow = false;
    const lid = add(g, new THREE.SphereGeometry(0.56, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), lidPaint, 0, 0, 0.02);
    return { eyeball, lid };
  });

  // ---- mouth
  const mouth = new THREE.InstancedMesh(new THREE.SphereGeometry(0.042, 12, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), COLS * ROWS);
  const place = new THREE.Matrix4();
  const lit = new THREE.Color("#ffb52e"), off = new THREE.Color("#2a2119"), tint = new THREE.Color();
  for (let n = 0; n < COLS * ROWS; n++) {
    mouth.setMatrixAt(n, place.makeTranslation(((n % COLS) - (COLS - 1) / 2) * PITCH, -0.62 + (2 - Math.floor(n / COLS)) * PITCH, 1.4));
    mouth.setColorAt(n, off);
  }
  head.add(mouth);
  const smile = (r, c) => {
    const t = (c - (COLS - 1) / 2) / 8.5;
    return Math.abs(t) <= 1 && r === Math.round(4 * (1 - t * t)) - (Math.abs(t) > 0.9 ? 0 : 0);
  };
  const speech = { columns: null, at: 0, shown: "" };
  function drawMouth() {
    const shift = speech.columns ? Math.floor(speech.at) : -1;
    const key = speech.columns ? `w${shift}` : "smile";
    if (key === speech.shown) return;
    speech.shown = key;
    for (let n = 0; n < COLS * ROWS; n++) {
      const r = Math.floor(n / COLS), c = n % COLS;
      const on = speech.columns ? speech.columns[c + shift - COLS]?.[r] === "1" : smile(r, c);
      mouth.setColorAt(n, tint.copy(on ? lit : off));
    }
    mouth.instanceColor.needsUpdate = true;
  }

  // ---- the cord from an ear to the shoulder
  const cordMaterial = std("#ffc400", 0.55);
  const cord = add(scene, new THREE.BufferGeometry(), cordMaterial);
  cord.frustumCulled = false;
  const tip = new THREE.Vector3(), shoulder = new THREE.Vector3(1.72, -1.72, 0.45);
  function drawCord() {
    tip.set(2.18, 0.05, 0);
    head.localToWorld(tip);
    const curve = new THREE.CatmullRomCurve3([
      tip.clone(), tip.clone().add(new THREE.Vector3(0.42, -0.12, 0.05)),
      new THREE.Vector3(2.72 + tip.x * 0.05, -0.9, 0.5), new THREE.Vector3(2.2, -1.42, 0.62), shoulder,
    ]);
    cord.geometry.dispose();
    cord.geometry = new THREE.TubeGeometry(curve, 36, 0.105, 10);
  }

  // The letters of the name are on the page behind. This wall is invisible and
  // only catches the robot's shadow, so that the shadow falls on the letters.
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.ShadowMaterial({ opacity: 0.5 }));
  wall.position.z = -2.4;
  wall.receiveShadow = true;
  scene.add(wall);

  // ---- movement
  const aim = { x: 0, y: 0, until: 0 };
  const now = { yaw: 0, pitch: 0, roll: 0, vy: 0, vp: 0, eyeX: 0, eyeY: 0, lid: 0, sway: 0, vs: 0, hop: 0 };
  const blink = { at: 1600, t: 1 };
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let glance = 2600;

  function step(dt, time) {
    if (time > aim.until && time > glance && !still) { // nobody is there: look around
      glance = time + 2200 + Math.random() * 3200;
      aim.x = (Math.random() * 2 - 1) * 0.75;
      aim.y = (Math.random() * 2 - 1) * 0.45;
    }
    const yaw = aim.x * 0.52, pitch = -aim.y * 0.26;
    now.vy += ((yaw - now.yaw) * 46 - now.vy * 11) * dt;
    now.vp += ((pitch - now.pitch) * 46 - now.vp * 11) * dt;
    now.yaw += now.vy * dt;
    now.pitch += now.vp * dt;
    now.eyeX += (aim.x * 0.62 - now.eyeX) * Math.min(1, dt * 13);
    now.eyeY += (-aim.y * 0.42 - now.eyeY) * Math.min(1, dt * 13);
    now.vs += (-(now.sway + now.vy * 0.055) * 190 - now.vs * 6) * dt;
    now.sway += now.vs * dt;
    now.hop *= Math.exp(-dt * 6);
    const breath = still ? 0 : Math.sin(time / 1100) * 0.022;
    neck.rotation.set(now.pitch * 0.9, now.yaw, -now.yaw * 0.1 + Math.sin(time / 1900) * (still ? 0 : 0.014));
    head.position.y = 1.35 + breath + now.hop * Math.abs(Math.sin(time / 60)) * 0.12;
    bust.rotation.y = now.yaw * 0.18;
    aerial.rotation.z = now.sway * 1.6;
    dial.rotation.z = -1.1 + Math.sin(time / 700) * 0.25 + Math.abs(now.vy) * 0.8;
    if (time > blink.at) { blink.at = time + 2400 + Math.random() * 3200; blink.t = 0; }
    blink.t = Math.min(1, blink.t + dt / 0.24);
    const shut = still ? 0 : Math.sin(blink.t * Math.PI) ** 0.6;
    for (const { eyeball, lid } of eyes) {
      eyeball.rotation.set(now.eyeY * 0.8, now.eyeX * 0.8, 0);
      lid.rotation.x = -0.62 + now.eyeY * 0.5 + shut * 1.95;
    }
    if (speech.columns) {
      speech.at += dt * 15;
      if (speech.at > speech.columns.length + COLS) speech.columns = null;
    }
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (box.width * box.height)));
    renderer.setPixelRatio(ratio * detail);
    renderer.setSize(box.width, box.height, false);
    // The robot is 5.7 wide with its cord. It stands behind the bottom edge of
    // the canvas, and a tall canvas shows more of its body.
    const top = 2.72;
    const wide = box.width > 700 && box.width > box.height * 1.15;
    const scale = Math.min(box.width / 5.9, box.height / (top + (wide ? 2.35 : 2.75)));
    const tall = box.height / scale;
    const middle = Math.max(top - tall, -5) + tall / 2;
    const side = wide ? 0 : 0.24;
    const distance = tall / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.aspect = box.width / box.height;
    camera.position.set(side, middle + 0.5, distance);
    camera.lookAt(side, middle, 0);
    camera.updateProjectionMatrix();
  }
  let detail = 1, frame = 0, last = 0, visible = true, slow = 0, crawl = 0, stopped = false;
  function render(time) {
    drawMouth();
    root.updateMatrixWorld(true);
    drawCord();
    renderer.render(scene, camera);
  }
  function tick(time) {
    frame = 0;
    if (!visible || document.hidden || stopped) return;
    const gap = Math.min(time - last, 100);
    last = time;
    for (let n = Math.max(1, Math.round(gap / 8.33)); n > 0; n--) step(1 / 120, time);
    render(time);
    slow = gap > 30 ? slow + 1 : 0;
    crawl = gap > 95 ? crawl + 1 : 0;
    if (crawl > 8) { stopped = true; renderer.dispose(); onSlow(); return; }
    if (slow > 14 && detail > 0.5) { detail *= 0.8; slow = 0; resize(); }
    frame = requestAnimationFrame(tick);
  }
  const wake = () => { if (!frame && !stopped) { last = performance.now() - 8; frame = requestAnimationFrame(tick); } };
  new ResizeObserver(() => { resize(); wake(); }).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(canvas);
  document.addEventListener("visibilitychange", wake);
  resize();
  step(1 / 120, 0);
  render(0);
  wake();

  return {
    // look takes a point from -1 to 1 across and down the screen.
    look(x, y) {
      aim.x = THREE.MathUtils.clamp(x, -1, 1);
      aim.y = THREE.MathUtils.clamp(y, -1, 1);
      aim.until = performance.now() + 3500;
      wake();
    },
    say(text) {
      speech.columns = [...text.toUpperCase()].flatMap((ch) => {
        const g = GLYPHS[ch] || GLYPHS[" "];
        return [0, 1, 2].map((c) => [0, 1, 2, 3, 4].map((r) => g[r * 3 + c]).join("")).concat("00000");
      });
      speech.at = COLS * 0.55;
      now.hop = 1;
      blink.t = 0;
      wake();
    },
  };
}

// studio is what the paint and metal reflect: a dark room with soft lights.
function studio(renderer) {
  const room = new THREE.Scene();
  const panel = (w, h, power, color, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  room.add(new THREE.Mesh(new THREE.BoxGeometry(40, 30, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color("#cfd3dd").multiplyScalar(0.42), side: THREE.BackSide })));
  panel(15, 8, 8, "#ffffff", -8, 13, 8);
  panel(2.6, 17, 4.5, "#fff1dc", 17, 3, 6);
  panel(4, 14, 5, "#dfe8ff", -18, 3, 2);
  panel(20, 1.6, 2.4, "#ffffff", 0, 5, 18);
  return new THREE.PMREMGenerator(renderer).fromScene(room, 0.02).texture;
}
