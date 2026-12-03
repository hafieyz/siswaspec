/*
 * Hero 3D laptop (spec: docs/specs/ui-ux-redesign.md, Phase 2).
 *
 * The hero ships with a still image (assets/hero-laptop-*.webp). This module
 * swaps in a live three.js scene, and only when all of these hold:
 *   - the viewport is desktop width (phones on mobile data keep the image)
 *   - prefers-reduced-motion is not set
 *   - WebGL is available
 * three.js is self-hosted in vendor/ and imported only after the page has
 * loaded, so the hero is fully usable before any 3D code arrives.
 *
 * Look: a studio product shot. Brushed aluminium lit by a generated studio
 * environment (soft boxes rendered into a PMREM, no image download), black
 * glass bezel, raised keys, tight warm contact shadow, long lens.
 *
 * Motion: the live scene starts in exactly the still image's pose, so the
 * swap is invisible. After that it only moves in answer to the visitor:
 *   - a question is sent  -> the screen shows it with a typing indicator
 *   - the answer arrives  -> the laptop turns ~12 degrees toward the viewer
 *                            and the screen crossfades to the top pick
 *   - pointer over hero   -> a small tilt (max ~3 degrees) follows it
 * Nothing loops, and nothing renders while nothing is changing.
 *
 * ?hero-snapshot renders one still frame (the resting pose) for regenerating
 * the fallback images, and exposes it as window.__heroSnapshot.
 */
const THREE_URL = './vendor/three-0.170.0.module.min.js';
const DESKTOP = '(min-width: 900px)';
const SNAPSHOT = new URLSearchParams(location.search).has('hero-snapshot');

const PALETTES = {
    light: { metal: '#e4dccf', metalRough: 0.3, pad: '#ddd4c6', key: '#1c1915', well: '#14120f',
             env: 1.0, exposure: 1.0, shadow: [70, 45, 15] },
    dark:  { metal: '#9a978f', metalRough: 0.28, pad: '#928f88', key: '#121110', well: '#0c0b0a',
             env: 0.8, exposure: 0.95, shadow: [0, 0, 0] }
};
const SCREEN = { bg: '#17130f', panel: '#26201a', text: '#f4f0ea', muted: '#a39b90', accent: '#e5a323', onAccent: '#271f16' };

// Proportions of a thin 14-16" ultrabook, in scene units.
const W = 3.3, D = 2.25, BASE_T = 0.075, LID_H = 2.12, LID_T = 0.032, R = 0.11;
const OPEN = -0.27;            // lid lean back from vertical
const YAW_REST = -0.52;        // three-quarter view
const YAW_ANSWER = -0.31;      // turned ~12 degrees toward the viewer
const TILT_MAX = 0.05;         // ~3 degrees

function webglAvailable() {
    try {
        const c = document.createElement('canvas');
        return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
}

function shouldRun() {
    if (SNAPSHOT) return true;
    return matchMedia(DESKTOP).matches
        && !matchMedia('(prefers-reduced-motion: reduce)').matches
        && webglAvailable();
}

const theme = () => (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

function roundedRect(THREE, w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    return s;
}

// Thin slab with a small, crisp chamfer: it catches a bright line of light
// along every edge, which is most of what reads as "machined aluminium".
function slab(THREE, w, h, depth, r) {
    const bevel = Math.min(0.012, depth * 0.3);
    const g = new THREE.ExtrudeGeometry(roundedRect(THREE, w - bevel * 2, h - bevel * 2, r), {
        depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel,
        bevelSegments: 2, curveSegments: 16
    });
    g.translate(0, 0, -(depth - bevel * 2) / 2);
    return g;
}

function flat(THREE, w, h, r) {
    return new THREE.ShapeGeometry(roundedRect(THREE, w, h, r), 16);
}

// A small studio: a dim warm room with three soft boxes. Rendered once into a
// prefiltered environment map, it gives the metal and glass something to
// reflect, so surfaces shade from bright to dark instead of one flat tone.
function studioEnvironment(THREE, renderer) {
    const room = new THREE.Scene();
    const box = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20),
        new THREE.MeshBasicMaterial({ color: 0x8a8278, side: THREE.BackSide }));
    room.add(box);
    const panel = (w, h, pos, rot, intensity, tint) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(intensity), side: THREE.DoubleSide }));
        m.position.set(...pos); m.rotation.set(...rot);
        room.add(m);
    };
    panel(10, 6, [0, 5.9, 0], [Math.PI / 2, 0, 0], 3.2, 0xfff3e2);       // overhead
    panel(2.2, 8, [-9.8, 1.5, 2], [0, Math.PI / 2, 0], 5.0, 0xfff6ea);   // key strip, left
    panel(1.4, 7, [9.8, 1.0, -3], [0, -Math.PI / 2, 0], 2.2, 0xffd9a8);  // warm rim, right
    panel(12, 2, [0, -1.5, -9.8], [0, 0, 0], 0.8, 0xffffff);             // low back fill
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(room, 0.035).texture;
    pmrem.dispose();
    return env;
}

function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function wrap(ctx, text, maxWidth) {
    const words = text.split(/\s+/), lines = [];
    let line = '';
    for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
        else line = test;
    }
    if (line) lines.push(line);
    return lines;
}

// Screen content, drawn at 2048px so text stays sharp at an angle. Few, large
// elements: it should read at a glance, not like a screenshot of an app.
function drawScreen(ctx, state, dots) {
    const cw = ctx.canvas.width, ch = ctx.canvas.height, pad = 150;
    const display = (s) => `700 ${s}px 'Bricolage Grotesque', system-ui, sans-serif`;
    const body = (s) => `500 ${s}px Geist, system-ui, sans-serif`;
    ctx.fillStyle = SCREEN.bg;
    ctx.fillRect(0, 0, cw, ch);

    ctx.fillStyle = SCREEN.accent;
    ctx.beginPath(); ctx.arc(pad + 18, 140, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = SCREEN.muted; ctx.font = body(54); ctx.textBaseline = 'middle';
    ctx.fillText('Tanya SiswaSpecs', pad + 62, 142);
    ctx.textBaseline = 'alphabetic';

    if (state.kind === 'idle') {
        ctx.fillStyle = SCREEN.text; ctx.font = display(150);
        ctx.fillText('Kursus apa?', pad, 560);
        ctx.fillStyle = SCREEN.accent;
        ctx.fillText('Bajet berapa?', pad, 740);
        ctx.fillStyle = SCREEN.muted; ctx.font = body(58);
        ctx.fillText('Tiga laptop yang sesuai, dengan sebabnya.', pad, 900);
        return;
    }

    if (state.kind === 'asking') {
        ctx.font = body(70);
        const lines = wrap(ctx, state.text, cw * 0.62).slice(0, 3);
        const lh = 92, bw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 120;
        const bh = lines.length * lh + 80, bx = cw - pad - bw, by = 290;
        ctx.fillStyle = SCREEN.accent;
        roundRectPath(ctx, bx, by, bw, bh, 56); ctx.fill();
        ctx.fillStyle = SCREEN.onAccent;
        lines.forEach((l, i) => ctx.fillText(l, bx + 60, by + 104 + i * lh));
        // Typing indicator: three dots, one brighter, stepped by `dots`.
        for (let i = 0; i < 3; i++) {
            ctx.fillStyle = i === dots % 3 ? SCREEN.text : '#5c544a';
            ctx.beginPath(); ctx.arc(pad + 40 + i * 70, by + bh + 190, 22, 0, Math.PI * 2); ctx.fill();
        }
        return;
    }

    // state.kind === 'pick'
    ctx.fillStyle = SCREEN.muted; ctx.font = body(62);
    ctx.fillText('Cadangan teratas untuk anda', pad, 400);
    ctx.fillStyle = SCREEN.text; ctx.font = display(124);
    const lines = wrap(ctx, state.name, cw - pad * 2).slice(0, 2);
    lines.forEach((l, i) => ctx.fillText(l, pad, 560 + i * 140));
    let y = 560 + lines.length * 140 + 60;
    if (state.priceRm != null) {
        ctx.fillStyle = SCREEN.accent; ctx.font = display(150);
        ctx.fillText('RM ' + Math.round(state.priceRm).toLocaleString('en-MY'), pad, y + 70);
        y += 70;
    }
    ctx.fillStyle = SCREEN.muted; ctx.font = body(54);
    ctx.fillText('Dua lagi pilihan dalam panel chat', pad, Math.min(ch - 120, y + 170));
}

// Contact shadow: a tight dark core plus a faint wide falloff, tinted warm in
// light mode so it sits on the cream page instead of greying it.
function drawShadow(ctx, rgb, core) {
    const cw = ctx.canvas.width, ch = ctx.canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    const g = ctx.createRadialGradient(cw / 2, ch / 2, 0, cw / 2, ch / 2, cw / 2);
    const c = (a) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;
    if (core) { g.addColorStop(0, c(0.55)); g.addColorStop(0.55, c(0.32)); g.addColorStop(1, c(0)); }
    else { g.addColorStop(0, c(0.18)); g.addColorStop(1, c(0)); }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
}

const easeOut = (x) => 1 - Math.pow(1 - x, 3);
// Gentle overshoot then settle, for the one turn toward the viewer.
const easeOutBack = (x) => { const c = 0.9, c3 = c + 1; return 1 + c3 * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

async function start() {
    const visual = document.getElementById('hero-visual');
    const heroEl = document.getElementById('hero');
    if (!visual) return;
    const THREE = await import(THREE_URL);
    try {
        await Promise.all([
            document.fonts.load("700 64px 'Bricolage Grotesque'"),
            document.fonts.load('500 32px Geist')
        ]);
    } catch (e) { /* draw with fallbacks */ }

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: SNAPSHOT });
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(SNAPSHOT ? 2 : Math.min(Math.max(dpr, 1.5), 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const canvas = renderer.domElement;
    canvas.className = 'hero-canvas';
    visual.appendChild(canvas);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.environment = studioEnvironment(THREE, renderer);

    // Long lens, slightly low: a product photograph, not a phone snapshot.
    const camera = new THREE.PerspectiveCamera(21, 4 / 3, 0.1, 80);
    camera.position.set(0, 2.3, 10.4);
    camera.lookAt(0, 0.86, 0);

    const key = new THREE.DirectionalLight(0xfff4e6, 1.1);
    key.position.set(-5, 7, 6);
    scene.add(key);

    const tex = (w, h) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = maxAniso;
        return { ctx: c.getContext('2d'), t };
    };

    // Pivot for pointer tilt, then the laptop itself for yaw.
    const tilt = new THREE.Group();
    scene.add(tilt);
    const laptop = new THREE.Group();
    laptop.position.set(-0.1, 0, 0.1);
    tilt.add(laptop);

    const metal = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.34 });
    const padMat = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.5 });
    const keyMat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.55 });
    const wellMat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.8 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a0908, metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04 });

    // Base
    const base = new THREE.Mesh(slab(THREE, W, D, BASE_T, R), metal);
    base.rotation.x = -Math.PI / 2;
    base.position.y = BASE_T / 2;
    laptop.add(base);
    const top = BASE_T + 0.0005;

    // Keyboard well and raised keys (one instanced mesh, one draw call)
    const kbW = W * 0.8, kbD = D * 0.42, kbZ = -D * 0.12;
    const well = new THREE.Mesh(flat(THREE, kbW, kbD, 0.04), wellMat);
    well.rotation.x = -Math.PI / 2;
    well.position.set(0, top, kbZ);
    laptop.add(well);
    const cols = 14, rows = 6, gap = 0.024;
    const kw = (kbW - 0.08 - gap * (cols - 1)) / cols, kd = (kbD - 0.08 - gap * (rows - 1)) / rows;
    const keyGeo = new THREE.BoxGeometry(1, 0.018, 1);
    const keys = new THREE.InstancedMesh(keyGeo, keyMat, cols * (rows - 1) + 3);
    const m4 = new THREE.Matrix4();
    let n = 0;
    const x0 = -kbW / 2 + 0.04, z0 = kbZ - kbD / 2 + 0.04;
    for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols; c++) {
            m4.compose(new THREE.Vector3(x0 + c * (kw + gap) + kw / 2, top + 0.009, z0 + r * (kd + gap) + kd / 2),
                new THREE.Quaternion(), new THREE.Vector3(kw, 1, kd));
            keys.setMatrixAt(n++, m4);
        }
    }
    const lastZ = z0 + (rows - 1) * (kd + gap) + kd / 2;
    [[-kbW / 2 + 0.04 + kw * 1.5 + gap, kw * 3 + gap * 2], [0, kw * 6 + gap * 5], [kbW / 2 - 0.04 - kw * 1.5 - gap, kw * 3 + gap * 2]]
        .forEach(([x, w]) => {
            m4.compose(new THREE.Vector3(x, top + 0.009, lastZ), new THREE.Quaternion(), new THREE.Vector3(w, 1, kd));
            keys.setMatrixAt(n++, m4);
        });
    laptop.add(keys);

    // Trackpad: same metal, rougher, so it reads by how it catches light.
    const pad = new THREE.Mesh(flat(THREE, W * 0.38, D * 0.28, 0.05), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, top + 0.0005, D * 0.3);
    laptop.add(pad);

    // Hinge and lid
    const hinge = new THREE.Group();
    hinge.position.set(0, BASE_T, -D / 2 + 0.03);
    laptop.add(hinge);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, W * 0.74, 24), keyMat);
    barrel.rotation.z = Math.PI / 2;
    hinge.add(barrel);
    hinge.rotation.x = OPEN;

    const lid = new THREE.Mesh(slab(THREE, W, LID_H, LID_T, R), metal);
    lid.position.set(0, LID_H / 2 + 0.02, 0);
    hinge.add(lid);
    const bezel = new THREE.Mesh(flat(THREE, W - 0.03, LID_H - 0.03, R - 0.01), glass);
    bezel.position.set(0, LID_H / 2 + 0.02, LID_T / 2 + 0.001);
    hinge.add(bezel);

    const screenW = W - 0.2, screenH = screenW * 0.625; // 16:10
    const screen = tex(2048, 1280);
    const screenMat = new THREE.MeshBasicMaterial({ map: screen.t, toneMapped: false });
    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), screenMat);
    screenMesh.position.set(0, LID_H / 2 + 0.02 + 0.03, LID_T / 2 + 0.002);
    hinge.add(screenMesh);
    const cam = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), new THREE.MeshBasicMaterial({ color: 0x2a2724 }));
    cam.position.set(0, LID_H - 0.035, LID_T / 2 + 0.002);
    hinge.add(cam);

    // Screen spill onto the keyboard, very faint.
    const spill = new THREE.PointLight(0xffe6c0, 0.35, 3.2, 2);
    spill.position.set(0, 0.9, -0.2);
    laptop.add(spill);

    // Shadows: wide falloff + tight core
    const wide = tex(256, 256), core = tex(256, 256);
    const shadowPlane = (t, sx, sz, y) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz),
            new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
        m.rotation.x = -Math.PI / 2; m.position.y = y;
        laptop.add(m);
    };
    shadowPlane(wide.t, W * 1.45, D * 1.6, 0.0004);
    shadowPlane(core.t, W * 1.15, D * 1.2, 0.0008);

    let state = { kind: 'idle' };
    let dots = 0;
    const paintScreen = () => { drawScreen(screen.ctx, state, dots); screen.t.needsUpdate = true; };
    const paintTheme = () => {
        const p = PALETTES[theme()];
        metal.color.set(p.metal); metal.roughness = p.metalRough;
        padMat.color.set(p.pad);
        keyMat.color.set(p.key); wellMat.color.set(p.well);
        metal.envMapIntensity = padMat.envMapIntensity = p.env;
        renderer.toneMappingExposure = p.exposure;
        drawShadow(wide.ctx, p.shadow, false); wide.t.needsUpdate = true;
        drawShadow(core.ctx, p.shadow, true); core.t.needsUpdate = true;
    };
    paintTheme();
    paintScreen();

    const resize = () => {
        const w = visual.clientWidth, h = visual.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    };
    resize();

    laptop.rotation.y = YAW_REST;

    if (SNAPSHOT) {
        renderer.render(scene, camera);
        window.__heroSnapshot = canvas.toDataURL('image/webp', 0.92);
        return;
    }

    // ---- Render on demand -------------------------------------------------
    // Each running animation is a tween; the loop runs only while one exists
    // or the pointer tilt has not settled.
    const tweens = new Set();
    const tween = (ms, step, ease = easeOut) => {
        const t = { t0: performance.now(), ms, step, ease };
        tweens.add(t); kick();
    };
    const tiltTarget = { x: 0, y: 0 };
    let raf = 0, inView = true, live = false;

    const frame = (now) => {
        raf = 0;
        for (const t of tweens) {
            const k = Math.min(1, (now - t.t0) / t.ms);
            t.step(t.ease(k), k);
            if (k >= 1) tweens.delete(t);
        }
        tilt.rotation.x += (tiltTarget.x - tilt.rotation.x) * 0.08;
        tilt.rotation.y += (tiltTarget.y - tilt.rotation.y) * 0.08;
        const settling = Math.abs(tiltTarget.x - tilt.rotation.x) + Math.abs(tiltTarget.y - tilt.rotation.y) > 0.0005;
        renderer.render(scene, camera);
        if (!live) { live = true; visual.classList.add('is-live'); }
        if ((tweens.size || settling) && inView && !document.hidden) raf = requestAnimationFrame(frame);
    };
    function kick() { if (!raf && inView && !document.hidden) raf = requestAnimationFrame(frame); }
    kick(); // first frame: identical to the still, so the swap is invisible

    // Screen change: dim, swap content, brighten. Only a uniform changes per
    // frame; the texture is redrawn once at the dark point.
    let fading = null;
    const showState = (next) => {
        const from = screenMat.color.r;
        if (fading) tweens.delete(fading);
        fading = { t0: performance.now(), ms: 160, ease: easeOut, step: (e) => screenMat.color.setScalar(from + (0.12 - from) * e) };
        tweens.add(fading);
        setTimeout(() => {
            state = next; paintScreen();
            fading = null;
            tween(320, (e) => screenMat.color.setScalar(0.12 + 0.88 * e));
        }, 170);
        kick();
    };

    // Typing dots step at ~3 fps while waiting: a cheap redraw, then stop.
    let dotTimer = 0, askTimeout = 0;
    const stopDots = () => { clearInterval(dotTimer); dotTimer = 0; };
    document.addEventListener('siswaspecs:asking', (e) => {
        const text = e.detail && typeof e.detail.text === 'string' ? e.detail.text : '';
        if (!text) return;
        stopDots(); clearTimeout(askTimeout);
        showState({ kind: 'asking', text });
        dotTimer = setInterval(() => { dots++; paintScreen(); kick(); }, 340);
        // No answer (error, offline): settle back to the resting screen.
        askTimeout = setTimeout(() => { stopDots(); showState({ kind: 'idle' }); }, 30000);
    });

    let turned = false;
    document.addEventListener('siswaspecs:recommendation', (e) => {
        const d = e.detail || {};
        if (typeof d.name !== 'string') return;
        stopDots(); clearTimeout(askTimeout);
        showState({ kind: 'pick', name: d.name, priceRm: typeof d.priceRm === 'number' ? d.priceRm : null });
        // The one orchestrated moment: turn toward the viewer and settle.
        if (!turned) {
            turned = true;
            const from = laptop.rotation.y;
            tween(950, (e2) => { laptop.rotation.y = from + (YAW_ANSWER - from) * e2; }, easeOutBack);
        }
    });

    // Pointer tilt: motion the visitor causes, small and smoothed.
    if (heroEl) {
        heroEl.addEventListener('pointermove', (e) => {
            const r = visual.getBoundingClientRect();
            const nx = ((e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2));
            const ny = ((e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2));
            tiltTarget.y = Math.max(-1, Math.min(1, nx)) * TILT_MAX;
            tiltTarget.x = Math.max(-1, Math.min(1, ny)) * TILT_MAX * 0.5;
            kick();
        });
        heroEl.addEventListener('pointerleave', () => { tiltTarget.x = tiltTarget.y = 0; kick(); });
    }

    new IntersectionObserver((entries) => { inView = entries.some(en => en.isIntersecting); kick(); }).observe(visual);
    document.addEventListener('visibilitychange', kick);
    new ResizeObserver(() => { resize(); kick(); }).observe(visual);
    new MutationObserver(() => { paintTheme(); kick(); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

function boot() {
    if (!shouldRun()) return;
    const go = () => start().catch(() => { /* keep the still image */ });
    if (SNAPSHOT) { go(); return; }
    // After load, and when the browser is idle, so 3D never competes with
    // the content for bandwidth or main-thread time.
    const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 2000 }) : setTimeout(go, 300));
    if (document.readyState === 'complete') idle();
    else window.addEventListener('load', idle, { once: true });
}

boot();
