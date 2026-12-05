// Desktop only: small three.js models of the solid Floaters (laptop, RAM,
// GPU, CPU). three.js is the site's self-hosted copy in vendor/, imported
// only after the page has loaded, and only on desktop width without reduced
// motion and with WebGL (HeroFloaters decides).
//
// Each model follows its Floater's element on the page every frame: the CSS
// drift, the lean toward the pointer and the gather into the Ask box all move
// the element, and the model copies its position, size and opacity. The scene
// adds only what flat drawings can't: a slow turn in 3D. Nothing renders
// while the Floaters are hidden (Compact hero), off screen or the tab is in
// the background.
import type { Kind } from './layout';

type Three = any;

const THREE_URL = new URL('../vendor/three-0.170.0.module.min.js', import.meta.url).href;

type Palette = { body: number; metal: number; board: number; screen: number; gold: number; fan: number };
const PALETTES: Record<'light' | 'dark', Palette> = {
  light: { body: 0x3b342c, metal: 0xd9d2c6, board: 0x2f4f45, screen: 0xe5a323, gold: 0xd9a441, fan: 0x5a534a },
  dark: { body: 0xcfc6b8, metal: 0xa9a49b, board: 0x4f7a6c, screen: 0xe5a323, gold: 0xe5b45a, fan: 0x8f887d },
};

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

export interface Scene {
  setTheme(theme: 'light' | 'dark'): void;
  dispose(): void;
}

// Models are built about 1 unit wide, facing the camera, and scaled to the
// element's width in pixels.
function build(THREE: Three, kind: Kind, mats: Record<keyof Palette, Three>): { group: Three; spin?: Three[] } {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, m: Three, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };
  if (kind === 'laptop') {
    box(1, 0.045, 0.66, mats.metal, 0, -0.18, 0.1);
    box(0.84, 0.01, 0.36, mats.body, 0, -0.152, 0.02);
    const hinge = new THREE.Group();
    hinge.position.set(0, -0.16, -0.23);
    hinge.rotation.x = -0.22;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1, 0.62, 0.03), mats.metal);
    lid.position.set(0, 0.31, 0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.52), mats.screen);
    screen.position.set(0, 0.31, 0.017);
    hinge.add(lid, screen);
    g.add(hinge);
    g.rotation.x = 0.32;
    return { group: g };
  }
  if (kind === 'ram') {
    box(1, 0.28, 0.025, mats.board);
    [-0.33, -0.11, 0.11, 0.33].forEach((x) => box(0.16, 0.13, 0.03, mats.body, x, 0.03, 0.02));
    box(0.92, 0.05, 0.03, mats.gold, 0, -0.115, 0.004);
    return { group: g };
  }
  if (kind === 'cpu') {
    box(1, 1, 0.07, mats.board);
    box(0.68, 0.68, 0.07, mats.metal, 0, 0, 0.06);
    box(0.08, 0.08, 0.02, mats.gold, -0.4, 0.4, 0.045);
    g.rotation.x = -0.5;
    return { group: g };
  }
  // gpu
  box(1, 0.44, 0.2, mats.body);
  box(0.05, 0.54, 0.22, mats.metal, 0.52, 0, 0);
  box(0.6, 0.05, 0.12, mats.gold, -0.12, -0.245, 0);
  const spin: Three[] = [];
  [-0.24, 0.2].forEach((x) => {
    const fan = new THREE.Group();
    fan.position.set(x, 0, 0.105);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 32), mats.fan);
    ring.rotation.x = Math.PI / 2;
    fan.add(ring);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.012), mats.metal);
      blade.position.z = 0.014;
      blade.rotation.z = (i * Math.PI * 2) / 3;
      fan.add(blade);
    }
    g.add(fan);
    spin.push(fan);
  });
  g.rotation.x = -0.25;
  return { group: g, spin };
}

export async function startScene(root: HTMLElement, canvas: HTMLCanvasElement, theme: 'light' | 'dark'): Promise<Scene> {
  const THREE: Three = await import(/* @vite-ignore */ THREE_URL);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, 0.1, 2000);
  camera.position.z = 1000;
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x6b6257, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(-0.6, 1, 0.9);
  scene.add(sun);

  type Item = { el: HTMLElement; group: Three; spin?: Three[]; mats: Three[]; phase: number };
  const items: Item[] = [];
  root.querySelectorAll<HTMLElement>('[data-floater][data-solid]').forEach((el, i) => {
    const pal = PALETTES[theme];
    const mats = {
      body: new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.6, transparent: true }),
      metal: new THREE.MeshStandardMaterial({ color: pal.metal, roughness: 0.35, metalness: 0.6, transparent: true }),
      board: new THREE.MeshStandardMaterial({ color: pal.board, roughness: 0.7, transparent: true }),
      screen: new THREE.MeshBasicMaterial({ color: pal.screen, transparent: true }),
      gold: new THREE.MeshStandardMaterial({ color: pal.gold, roughness: 0.3, metalness: 0.8, transparent: true }),
      fan: new THREE.MeshStandardMaterial({ color: pal.fan, roughness: 0.5, transparent: true }),
    };
    const { group, spin } = build(THREE, el.dataset.kind as Kind, mats);
    const outer = new THREE.Group();
    outer.add(group);
    scene.add(outer);
    items.push({ el, group: outer, spin, mats: Object.values(mats), phase: i * 1.7 });
  });

  let w = 0, h = 0;
  const resize = () => {
    const r = root.getBoundingClientRect();
    if (!r.width || !r.height || (r.width === w && r.height === h)) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false);
    camera.right = w; camera.bottom = -h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();

  let inView = true;
  const io = new IntersectionObserver(([e]) => { inView = !!e?.isIntersecting; kick(); });
  io.observe(root);

  let raf = 0;
  const t0 = performance.now();
  function frame(now: number) {
    raf = 0;
    const r = root.getBoundingClientRect();
    if (!inView || document.hidden || !r.height) return; // kick() restarts it
    resize();
    const t = (now - t0) / 1000;
    const px = parseFloat(root.style.getPropertyValue('--px')) || 0;
    const py = parseFloat(root.style.getPropertyValue('--py')) || 0;
    for (const it of items) {
      const b = it.el.getBoundingClientRect();
      const op = Number(getComputedStyle(it.el).opacity);
      it.group.visible = b.width > 0 && op > 0.01;
      if (!it.group.visible) continue;
      it.group.position.set(b.left - r.left + b.width / 2, -(b.top - r.top + b.height / 2), 0);
      const s = b.width * 0.92;
      it.group.scale.set(s, s, s);
      it.group.rotation.y = Math.sin(t * 0.35 + it.phase) * 0.5 + px * 0.3;
      it.group.rotation.x = Math.sin(t * 0.27 + it.phase) * 0.12 + py * 0.2;
      it.mats.forEach((m) => { m.opacity = op; });
      it.spin?.forEach((f) => { f.rotation.z = t * 2.4; });
    }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  const onVis = () => kick();
  document.addEventListener('visibilitychange', onVis);
  const kickTimer = window.setInterval(kick, 500); // after Compact ends, resume
  kick();

  return {
    setTheme(next) {
      const pal = PALETTES[next];
      for (const it of items) {
        const [body, metal, board, screen, gold, fan] = it.mats;
        body.color.setHex(pal.body); metal.color.setHex(pal.metal); board.color.setHex(pal.board);
        screen.color.setHex(pal.screen); gold.color.setHex(pal.gold); fan.color.setHex(pal.fan);
      }
    },
    dispose() {
      cancelAnimationFrame(raf);
      clearInterval(kickTimer);
      ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      renderer.dispose();
    },
  };
}
