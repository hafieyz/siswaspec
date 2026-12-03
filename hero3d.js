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
 * The laptop is built from primitives in the site palette: no model file, no
 * brand marks. Its screen shows a chat preview, and after the advisor
 * recommends laptops it shows the top pick (the 'siswaspecs:recommendation'
 * event from advisor.js).
 *
 * ?hero-snapshot renders one still frame of the open laptop for regenerating
 * the fallback images, and exposes it as window.__heroSnapshot.
 */
const THREE_URL = './vendor/three-0.170.0.module.min.js';
const DESKTOP = '(min-width: 900px)';
const SNAPSHOT = new URLSearchParams(location.search).has('hero-snapshot');

const PALETTES = {
    light: { body: '#d9d1c4', deck: '#cec5b6', key: '#f3eee6', keyEdge: '#bfb5a5', pad: '#c7bdad',
             shadow: 'rgba(60, 40, 15, 0.28)' },
    dark:  { body: '#4a433a', deck: '#3f3931', key: '#2b2620', keyEdge: '#1f1b16', pad: '#463f36',
             shadow: 'rgba(0, 0, 0, 0.55)' }
};
const SCREEN = { bg: '#1f1a15', panel: '#2c251e', text: '#f1eee9', muted: '#a49d93', accent: '#e5a323' };

const W = 3.4, D = 2.3, BASE_H = 0.12, LID_H = 2.2, LID_T = 0.07;
const OPEN = -0.24, CLOSED = Math.PI / 2;  // lid rotation about the hinge
const YAW = -0.42;                          // resting three-quarter view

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

function theme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function roundedRect(THREE, w, h, r) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
}

function slab(THREE, w, h, depth, r) {
    const g = new THREE.ExtrudeGeometry(roundedRect(THREE, w, h, r), {
        depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025,
        bevelSegments: 3, curveSegments: 10
    });
    g.translate(0, 0, -depth / 2);
    return g;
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

// Keyboard deck: drawn once per theme onto a canvas, laid on top of the base.
function drawDeck(ctx, p) {
    const cw = ctx.canvas.width, ch = ctx.canvas.height;
    ctx.fillStyle = p.deck;
    ctx.fillRect(0, 0, cw, ch);
    const cols = 14, rows = 5, gx = 10, top = 70, left = 96;
    const kw = (cw - left * 2 - gx * (cols - 1)) / cols, kh = 50;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const x = left + c * (kw + gx), y = top + r * (kh + gx);
            ctx.fillStyle = p.keyEdge;
            roundRectPath(ctx, x, y + 3, kw, kh, 8); ctx.fill();
            ctx.fillStyle = p.key;
            roundRectPath(ctx, x, y, kw, kh, 8); ctx.fill();
        }
    }
    // Space bar row
    const y = top + rows * (kh + gx);
    const space = kw * 6 + gx * 5, sx = (cw - space) / 2;
    ctx.fillStyle = p.keyEdge; roundRectPath(ctx, sx, y + 3, space, kh, 8); ctx.fill();
    ctx.fillStyle = p.key; roundRectPath(ctx, sx, y, space, kh, 8); ctx.fill();
    // Trackpad
    const tw = cw * 0.34, th = ch * 0.27;
    ctx.fillStyle = p.pad;
    roundRectPath(ctx, (cw - tw) / 2, ch - th - 34, tw, th, 18); ctx.fill();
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

// Screen: a small chat preview. Before any question it shows an example
// exchange; after a recommendation it shows the top pick and its price.
function drawScreen(ctx, pick) {
    const cw = ctx.canvas.width, ch = ctx.canvas.height;
    const display = "700 {s}px 'Bricolage Grotesque', system-ui, sans-serif";
    const body = "500 {s}px Geist, system-ui, sans-serif";
    const f = (tpl, s) => tpl.replace('{s}', s);
    ctx.fillStyle = SCREEN.bg;
    ctx.fillRect(0, 0, cw, ch);

    // Title bar
    ctx.fillStyle = SCREEN.accent;
    ctx.beginPath(); ctx.arc(64, 62, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = SCREEN.text; ctx.font = f(display, 34);
    ctx.textBaseline = 'middle';
    ctx.fillText('Tanya SiswaSpecs', 92, 63);

    // Input bar along the bottom, as in the real chat panel.
    ctx.fillStyle = SCREEN.panel;
    roundRectPath(ctx, 52, ch - 112, cw - 104, 64, 32); ctx.fill();
    ctx.fillStyle = SCREEN.muted; ctx.font = f(body, 26);
    ctx.textBaseline = 'middle';
    ctx.fillText('Tanya tentang laptop…', 84, ch - 80);
    ctx.fillStyle = SCREEN.accent;
    ctx.beginPath(); ctx.arc(cw - 88, ch - 80, 20, 0, Math.PI * 2); ctx.fill();

    ctx.textBaseline = 'alphabetic';
    if (!pick) {
        // Student bubble, right aligned
        ctx.font = f(body, 30);
        const q = 'Saya pelajar Senibina, bajet RM3500';
        const qw = ctx.measureText(q).width + 52;
        ctx.fillStyle = SCREEN.accent;
        roundRectPath(ctx, cw - qw - 52, 130, qw, 70, 22); ctx.fill();
        ctx.fillStyle = '#271f16';
        ctx.fillText(q, cw - qw - 26, 176);
        // Advisor reply as content-shaped bars, so the screen reads as an
        // answer forming without inventing a recommendation.
        ctx.fillStyle = SCREEN.panel;
        roundRectPath(ctx, 52, 236, cw * 0.72, 262, 22); ctx.fill();
        ctx.fillStyle = SCREEN.muted; ctx.font = f(body, 26);
        ctx.fillText('Revit perlukan Windows dan GPU 4GB…', 84, 290);
        const bars = [0.58, 0.46, 0.52];
        bars.forEach((b, i) => {
            ctx.fillStyle = i === 0 ? SCREEN.accent : '#4a4238';
            roundRectPath(ctx, 84, 330 + i * 52, cw * b, 22, 11); ctx.fill();
        });
        return;
    }

    ctx.fillStyle = SCREEN.muted; ctx.font = f(body, 30);
    ctx.fillText('Cadangan teratas untuk anda', 64, 170);
    ctx.fillStyle = SCREEN.text; ctx.font = f(display, 62);
    const lines = wrap(ctx, pick.name, cw - 128).slice(0, 3);
    lines.forEach((l, i) => ctx.fillText(l, 64, 252 + i * 70));
    if (pick.priceRm != null) {
        ctx.fillStyle = SCREEN.accent; ctx.font = f(display, 72);
        ctx.fillText('RM ' + Math.round(pick.priceRm).toLocaleString('en-MY'), 64, 252 + lines.length * 70 + 70);
    }
}

// Soft contact shadow: a radial gradient on a plane under the laptop, which
// is far cheaper than real shadow maps for a single static object.
function drawShadow(ctx, p) {
    const cw = ctx.canvas.width, ch = ctx.canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    const g = ctx.createRadialGradient(cw / 2, ch / 2, 0, cw / 2, ch / 2, cw / 2);
    g.addColorStop(0, p.shadow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
}

async function start() {
    const visual = document.getElementById('hero-visual');
    if (!visual) return;
    const THREE = await import(THREE_URL);
    if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) { /* draw anyway */ } }

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: SNAPSHOT });
    renderer.setPixelRatio(SNAPSHOT ? 2 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const canvas = renderer.domElement;
    canvas.className = 'hero-canvas';
    visual.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 50);
    camera.position.set(0, 3.1, 8.4);
    camera.lookAt(0, 0.75, 0);

    scene.add(new THREE.HemisphereLight(0xfff4e2, 0x6b5a45, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.7);
    key.position.set(-4, 6, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffe2b0, 0.6);
    rim.position.set(5, 2, -4);
    scene.add(rim);

    const tex = (w, h) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        return { ctx: c.getContext('2d'), t };
    };

    const laptop = new THREE.Group();
    laptop.position.set(-0.3, 0, 0.15);  // optical centre once yawed
    scene.add(laptop);

    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2 });
    const base = new THREE.Mesh(slab(THREE, W, D, BASE_H, 0.16), bodyMat);
    base.rotation.x = -Math.PI / 2;
    base.position.y = BASE_H / 2;
    laptop.add(base);

    const deck = tex(1024, 700);
    const deckMesh = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.18, D - 0.18),
        new THREE.MeshStandardMaterial({ map: deck.t, roughness: 0.7, metalness: 0 }));
    deckMesh.rotation.x = -Math.PI / 2;
    deckMesh.position.y = BASE_H + 0.026;
    laptop.add(deckMesh);

    const hinge = new THREE.Group();
    hinge.position.set(0, BASE_H + 0.03, -D / 2 + 0.05);
    laptop.add(hinge);
    const lid = new THREE.Mesh(slab(THREE, W, LID_H, LID_T, 0.16), bodyMat);
    lid.position.set(0, LID_H / 2, 0);
    hinge.add(lid);

    const screen = tex(1024, 660);
    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.26, LID_H - 0.26),
        new THREE.MeshBasicMaterial({ map: screen.t, toneMapped: false }));
    screenMesh.position.set(0, LID_H / 2, LID_T / 2 + 0.027);
    hinge.add(screenMesh);

    const shadow = tex(256, 256);
    const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.7, D * 1.9),
        new THREE.MeshBasicMaterial({ map: shadow.t, transparent: true, depthWrite: false }));
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.001;
    scene.add(shadowMesh);

    let pick = null;
    const paint = () => {
        const p = PALETTES[theme()];
        bodyMat.color.set(p.body);
        drawDeck(deck.ctx, p); deck.t.needsUpdate = true;
        drawShadow(shadow.ctx, p); shadow.t.needsUpdate = true;
        drawScreen(screen.ctx, pick); screen.t.needsUpdate = true;
    };
    paint();

    const resize = () => {
        const w = visual.clientWidth, h = visual.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    };
    resize();

    if (SNAPSHOT) {
        hinge.rotation.x = OPEN;
        laptop.rotation.y = YAW;
        renderer.render(scene, camera);
        window.__heroSnapshot = canvas.toDataURL('image/webp', 0.9);
        return;
    }

    // One orchestrated moment: the lid opens once on load, then the laptop
    // idles with a slow, small turn. Rendering stops off screen or when the
    // tab is hidden.
    const t0 = performance.now(), OPEN_MS = 1600;
    const ease = (x) => 1 - Math.pow(1 - x, 3);
    let inView = true, raf = 0, live = false;
    const frame = (now) => {
        raf = 0;
        const k = Math.min(1, (now - t0) / OPEN_MS), e = ease(k);
        hinge.rotation.x = CLOSED + (OPEN - CLOSED) * e;
        const idle = Math.sin((now - t0) / 14000 * Math.PI * 2) * 0.07;
        laptop.rotation.y = YAW + 0.25 * (1 - e) + idle * e;
        renderer.render(scene, camera);
        if (!live) { live = true; visual.classList.add('is-live'); }
        if (inView && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const resume = () => { if (!raf && inView && !document.hidden) raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);

    new IntersectionObserver((entries) => {
        inView = entries.some(en => en.isIntersecting);
        resume();
    }).observe(visual);
    document.addEventListener('visibilitychange', resume);
    new ResizeObserver(() => { resize(); resume(); }).observe(visual);
    new MutationObserver(() => { paint(); resume(); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    document.addEventListener('siswaspecs:recommendation', (e) => {
        const d = e.detail || {};
        if (typeof d.name !== 'string') return;
        pick = { name: d.name, priceRm: typeof d.priceRm === 'number' ? d.priceRm : null };
        drawScreen(screen.ctx, pick); screen.t.needsUpdate = true;
        resume();
    });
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
