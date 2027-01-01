/* The mascot on an otherwise empty page (owner, 2026-12-25): the tips on
   Tanya Komuniti, Bandingkan without laptops, the empty podium and 404,
   beside the next step on a partner shop's page (rakan-shop.js), and on the
   map of Bantuan Laptop (aid-map.js).
   Utama and Jadi Rakan have their own player (src/lib/siswa-motion.ts); this
   one is small, needs no build step and loads only one mood.

   Markup: <div class="empty-pal" data-pal="talk" data-lines='["…","…"]'> with
   .empty-pal-say (the bubble) and button.empty-pal-tap > span > img + canvas.
   The still picture is there from the start and styles.css drops it in. Here:
   - when the mascot is on screen, its frames play for 12 seconds and stop;
     nothing loops for ever, except the search below. They download then,
     not before;
   - opening the page again, or a tap, plays them again; a tap also changes
     the words in the bubble;
   - data-pal="search" (Teroka, no review matches) looks about with a
     magnifying glass for as long as it is on screen (owner, 2026-12-28);
   - reduced motion or data saving: the still picture stays, nothing downloads. */
(function () {
    'use strict';
    const PLAY = 12000, FRAMES = 60, CELL = 192, COLS = 10, SPACE = 660;
    const SWEEP = 3.6, LENS = 74; // seconds for the glass there and back; its size
    const wave = (t, every) => Math.sin(t * Math.PI * 2 / every);
    const side = v => Math.max(-1, Math.min(1, v));
    // start: the frame of the still picture. gaze: where it looks after t
    // seconds, x and y from -1 to 1. eyes: left x, y and right x, y in each
    // frame, written by scripts/make-mascot.mjs with the pictures.
    const MOODS = {
        talk: { sheet: 'talk', start: 36, gaze: t => [wave(t, 6) * 0.35, -0.1] },
        look: { sheet: 'think', start: 36, gaze: t => [side(wave(t, 4) * 1.8), -0.1] },
        think: { sheet: 'think', start: 18, gaze: t => [side(wave(t, 3) * 2), -0.55] },
        idle: { sheet: 'idle', start: 0, gaze: t => [wave(t, 6) * 0.6, 0.15] },
        search: { sheet: 'idle', start: 0, gaze: t => [wave(t, SWEEP) * 1.15, 0.1], glass: true, ever: true }
    };
    const EYES = {
        idle: [[293,345,416,339],[297,346,419,339],[300,348,423,339],[304,349,426,338],[308,350,429,338],[311,351,432,338],[314,352,435,337],[318,353,438,337],[321,354,440,336],[323,355,443,336],[326,356,445,336],[328,356,447,335],[330,357,448,335],[332,357,450,334],[333,357,451,334],[334,357,451,334],[335,357,452,333],[335,357,452,333],[335,357,452,333],[334,357,452,333],[333,356,451,332],[332,356,450,332],[331,355,449,332],[329,354,447,332],[327,353,445,331],[324,352,443,331],[322,351,441,331],[319,350,439,331],[316,349,436,331],[312,348,433,331],[309,347,430,331],[305,345,427,331],[302,344,424,331],[298,343,420,331],[294,342,417,331],[290,341,413,331],[287,340,410,332],[283,339,406,332],[280,338,403,333],[276,338,399,333],[273,337,396,334],[270,337,393,335],[267,337,390,336],[264,337,388,337],[262,337,385,338],[260,337,383,340],[258,337,381,341],[257,337,379,342],[255,338,378,344],[254,338,377,345],[254,339,376,347],[254,340,376,348],[253,341,376,349],[254,341,376,351],[254,342,377,352],[255,343,378,353],[257,344,379,354],[258,345,381,355],[260,345,383,355],[262,346,385,356]],
        think: [[302,359,423,356],[297,359,420,357],[293,360,416,358],[289,361,412,359],[285,361,408,359],[281,362,405,360],[277,362,401,361],[273,363,398,362],[270,364,395,363],[267,364,392,364],[264,365,389,364],[262,365,387,365],[260,365,385,365],[258,365,384,365],[257,365,382,365],[256,365,382,364],[255,364,381,363],[255,363,381,362],[256,362,381,361],[256,361,382,359],[258,360,383,358],[259,360,385,356],[261,359,387,355],[263,358,389,354],[266,358,391,353],[269,357,394,352],[272,358,397,351],[275,358,401,351],[279,358,404,351],[283,359,407,351],[287,360,411,351],[291,361,415,351],[296,361,418,351],[300,362,422,351],[304,363,426,351],[309,363,429,351],[313,363,433,351],[317,364,436,350],[321,364,439,350],[325,364,442,349],[328,363,445,349],[332,363,448,348],[335,363,450,348],[337,363,452,348],[340,362,454,348],[342,362,455,348],[343,362,456,348],[344,362,457,348],[345,362,458,348],[346,362,458,349],[346,361,458,349],[345,361,458,349],[345,360,457,350],[344,360,457,350],[342,359,455,350],[340,358,454,351],[338,357,453,351],[336,356,451,351],[333,354,449,351],[330,353,446,351]],
        talk: [[309,326,430,318],[312,330,432,320],[314,333,435,321],[317,337,437,322],[319,340,439,324],[321,343,440,325],[323,346,442,325],[325,347,443,326],[326,348,444,325],[327,348,445,325],[328,348,446,324],[329,346,447,322],[329,344,447,320],[329,342,447,319],[329,339,447,316],[328,336,447,314],[327,333,446,312],[326,329,445,311],[325,327,444,309],[323,324,443,309],[321,322,442,308],[319,321,440,309],[317,320,438,310],[315,320,436,311],[312,320,434,314],[309,321,432,316],[306,323,429,320],[303,324,426,323],[300,326,423,327],[297,328,420,330],[294,330,417,334],[291,332,414,337],[288,333,411,339],[285,334,408,341],[282,334,405,343],[279,334,402,343],[277,333,400,343],[274,332,397,342],[272,330,395,340],[269,328,392,338],[267,326,390,335],[266,323,389,332],[264,321,387,329],[263,319,386,325],[262,317,385,322],[261,315,384,319],[261,314,384,317],[261,314,383,315],[261,314,384,314],[261,315,384,313],[262,317,385,313],[263,319,386,314],[265,322,388,315],[267,325,389,316],[269,329,391,318],[271,332,394,320],[274,336,396,322],[276,339,399,324],[280,341,402,326],[283,344,405,328]]
    };
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const sheets = {}, runs = new WeakMap();

    function sheet(name) {
        sheets[name] = sheets[name] || new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => img.decode().catch(() => {}).then(() => resolve(img));
            img.onerror = () => { sheets[name] = null; reject(new Error('mascot sheet')); };
            img.src = '/assets/brand/mascot-move-' + name + '.webp';
        });
        return sheets[name];
    }

    function eye(c, x, y, open, gx, gy) {
        c.save();
        c.translate(x + gx * 12, y + gy * 12);
        c.scale(1, Math.max(open, 0.06));
        const g = c.createRadialGradient(-10, -18, 1, -2, -3, 31); // as drawEye in siswa-motion.ts
        g.addColorStop(0, '#4a4143'); g.addColorStop(0.34, '#1a1214'); g.addColorStop(1, '#080506');
        c.fillStyle = g;
        c.beginPath(); c.ellipse(0, 0, 21, 29.5, 0, 0, Math.PI * 2); c.fill();
        if (open > 0.24) {
            c.fillStyle = '#fff'; c.beginPath(); c.arc(-6 + gx * 7, -11 + gy * 7, 6.2, 0, Math.PI * 2); c.fill();
            c.beginPath(); c.arc(7 + gx * 6, -2.5 + gy * 6, 2.9, 0, Math.PI * 2); c.fill();
        }
        c.restore();
    }

    // The magnifying glass after t seconds: it comes up from below, then
    // sweeps over both eyes.
    function glassAt(t) {
        const come = 1 - Math.pow(1 - Math.min(1, t / 0.7), 3), s = wave(t, SWEEP);
        return { come, s, x: 366 + s * 128, y: 352 - Math.cos(t * Math.PI * 4 / SWEEP) * 16 + (1 - come) * 330 };
    }

    function drawGlass(c, { x, y, s }) {
        const line = (color, width, path) => { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); path(); c.stroke(); };
        c.save();
        c.translate(x, y); c.rotate(s * 0.22); c.lineCap = 'round';
        line('#7a4a12', 26, () => { c.moveTo(61, 61); c.lineTo(130, 130); });
        line('#b87420', 9, () => { c.moveTo(67, 62); c.lineTo(126, 121); });
        c.fillStyle = 'rgba(214, 238, 255, 0.2)';
        c.beginPath(); c.arc(0, 0, LENS, 0, Math.PI * 2); c.fill();
        line('#3a3234', 15, () => c.arc(0, 0, LENS, 0, Math.PI * 2));
        line('#e9e3da', 6, () => c.arc(0, 0, LENS, 0, Math.PI * 2));
        line('rgba(255, 255, 255, 0.75)', 8, () => c.arc(0, 0, 50, 3.5, 4.4));
        c.restore();
    }

    function stop(pal) { runs.set(pal, (runs.get(pal) || 0) + 1); }

    async function play(pal) {
        const mood = MOODS[pal.dataset.pal];
        if (!mood || calm.matches || (navigator.connection && navigator.connection.saveData)) return;
        stop(pal);
        const run = runs.get(pal);
        let img;
        try { img = await sheet(mood.sheet); } catch (e) { return; } // the still picture stays
        if (runs.get(pal) !== run) return;
        const canvas = pal.querySelector('canvas'), c = canvas.getContext('2d');
        const px = Math.round(canvas.parentElement.offsetWidth * Math.min(devicePixelRatio || 1, 2));
        if (!px) return;
        canvas.width = canvas.height = px;
        const eyes = EYES[mood.sheet], last = FRAMES - 1;
        const from = Math.acos(1 - 2 * mood.start / last), t0 = performance.now();
        let shown = 0;
        const draw = now => {
            if (runs.get(pal) !== run || !canvas.isConnected) return;
            const ms = Math.max(0, mood.ever ? now - t0 : Math.min(PLAY, now - t0)), end = (!mood.ever && ms >= PLAY) || calm.matches;
            if (!end && now - shown < 32) { requestAnimationFrame(draw); return; }
            shown = now;
            // Twice there and back, slow at both ends, back to the still picture's frame.
            const u = calm.matches ? 1 : ms / PLAY, t = ms / 1000;
            const way = mood.ever ? u : u - Math.sin(u * Math.PI * 2) / (Math.PI * 2) * 0.6;
            const at = (0.5 - 0.5 * Math.cos(from + way * Math.PI * 4)) * last;
            const i = Math.min(Math.floor(at), last - 1), w = at - i, s = px / SPACE;
            c.setTransform(s, 0, 0, s, 0, 0);
            c.clearRect(0, 0, SPACE, SPACE);
            c.imageSmoothingQuality = 'high';
            c.globalCompositeOperation = 'lighter';
            for (const [f, a] of [[i, 1 - w], [i + 1, w]]) {
                c.globalAlpha = a;
                c.drawImage(img, f % COLS * CELL, Math.floor(f / COLS) * CELL, CELL, CELL, 0, 0, SPACE, SPACE);
            }
            c.globalAlpha = 1;
            c.globalCompositeOperation = 'source-over';
            const [lx, ly, rx, ry] = eyes[i].map((v, k) => v * (1 - w) + eyes[i + 1][k] * w);
            const b = t % 3.1, lid = !end && b > 2.8 && b < 3.02 ? Math.abs(b - 2.91) / 0.11 : 1;
            const settle = end ? 0 : Math.min(1, t, mood.ever ? 1 : (PLAY - ms) / 1000);
            const [gx, gy] = mood.gaze(t).map(v => v * settle);
            const glass = mood.glass && !end ? glassAt(t) : null;
            for (const [x, y] of [[lx, ly], [rx, ry]]) {
                c.save();
                c.translate(x, y);
                if (glass) { // bigger while the lens is over it
                    const big = 1 + 0.55 * glass.come * Math.max(0, 1 - Math.abs(x - glass.x) / 90);
                    c.scale(big, big);
                }
                eye(c, 0, 0, lid, gx, gy);
                c.restore();
            }
            if (mood.glass) {
                if (glass) drawGlass(c, glass);
                const lean = canvas.parentElement.style; // the span lands and hops with transform
                lean.rotate = glass ? (glass.s * 5 * glass.come).toFixed(2) + 'deg' : '';
                lean.translate = glass ? '0 ' + (-Math.abs(glass.s) * 5 * glass.come).toFixed(1) + 'px' : '';
            }
            pal.classList.add('is-live');
            if (!end) requestAnimationFrame(draw);
        };
        requestAnimationFrame(draw);
    }

    function again(node, cls) {
        node.classList.remove(cls);
        void node.offsetWidth; // so the same animation starts over
        node.classList.add(cls);
    }

    function hop(pal) {
        again(pal.querySelector('.empty-pal-tap'), 'is-hop');
        if (!MOODS[pal.dataset.pal].ever) play(pal); // a search is already going
    }

    // Once for each time the page is opened: scrolling away and back does not
    // play it again, hiding the whole view does.
    const played = new WeakSet();
    const seen = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => {
        if (isIntersecting) {
            if (played.has(target)) return;
            played.add(target);
            play(target);
        } else if (!target.offsetParent || MOODS[target.dataset.pal].ever) {
            played.delete(target);
            stop(target);
        }
    }), { threshold: 0.3 });

    document.addEventListener('click', e => {
        const tap = e.target.closest && e.target.closest('.empty-pal-tap');
        if (!tap) return;
        const pal = tap.closest('.empty-pal'), say = pal.querySelector('.empty-pal-say');
        if (say) { // the one on Tanya Komuniti speaks through tips-strip.js
            const lines = JSON.parse(pal.dataset.lines);
            if (lines.length) { // on Bantuan Laptop he has one line, about the state one chose
                say.textContent = lines[(lines.indexOf(say.textContent) + 1) % lines.length];
                again(say, 'is-new');
            }
        }
        hop(pal);
    });

    // Pages without app.js (404) have theirs in the markup; app.js hands over its own.
    window.Mascot = { watch: pal => seen.observe(pal), hop, play }; // play: aid-map.js
    if (document.body.classList.contains('not-found')) document.querySelectorAll('.empty-pal').forEach(pal => seen.observe(pal));
})();
