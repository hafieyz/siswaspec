/* The mascot on an otherwise empty page (owner, 2026-12-25): the tips on
   Tanya Komuniti, Bandingkan without laptops, the empty podium and 404.
   Utama and Jadi Rakan have their own player (src/lib/siswa-motion.ts); this
   one is small, needs no build step and loads only one mood.

   Markup: <div class="empty-pal" data-pal="talk" data-lines='["…","…"]'> with
   .empty-pal-say (the bubble) and button.empty-pal-tap > span > img + canvas.
   The still picture is there from the start and styles.css drops it in. Here:
   - when the mascot is on screen, its frames play for 12 seconds and stop;
     nothing loops for ever. They download then, not before;
   - opening the page again, or a tap, plays them again; a tap also changes
     the words in the bubble;
   - reduced motion or data saving: the still picture stays, nothing downloads. */
(function () {
    'use strict';
    const PLAY = 12000, FRAMES = 60, CELL = 192, COLS = 10, SPACE = 660;
    const wave = (t, every) => Math.sin(t * Math.PI * 2 / every);
    const side = v => Math.max(-1, Math.min(1, v));
    // start: the frame of the still picture. gaze: where it looks after t
    // seconds, x and y from -1 to 1. eyes: left x, y and right x, y in each
    // frame, the owner's own positions (checked by scripts/mascot-sheets.test.mjs).
    const MOODS = {
        talk: { sheet: 'talk', start: 36, gaze: t => [wave(t, 6) * 0.35, -0.1] },
        look: { sheet: 'think', start: 36, gaze: t => [side(wave(t, 4) * 1.8), -0.1] },
        think: { sheet: 'think', start: 18, gaze: t => [side(wave(t, 3) * 2), -0.55] },
        idle: { sheet: 'idle', start: 0, gaze: t => [wave(t, 6) * 0.6, 0.15] }
    };
    const EYES = {
        idle: [[289,345,412,345],[291,346,414,346],[292,347,415,346],[294,348,417,347],[295,349,418,347],[296,350,419,347],[297,350,420,347],[298,351,421,348],[298,351,420,348],[297,353,419,349],[294,355,417,350],[291,358,414,353],[287,361,410,356],[284,365,407,359],[282,367,406,362],[281,369,405,363],[281,369,404,363],[280,369,403,363],[280,369,403,362],[279,368,402,361],[278,367,402,360],[278,366,401,359],[277,365,400,358],[276,364,400,357],[276,362,399,356],[277,360,400,354],[278,358,402,351],[281,354,404,347],[283,349,407,343],[285,344,408,338],[286,341,409,335],[286,338,409,333],[285,337,408,331],[284,336,407,331],[282,335,406,330],[281,335,404,330],[280,335,403,331],[279,334,402,331],[277,334,401,331],[277,334,400,331],[276,334,399,332],[275,334,398,332],[275,334,398,332],[274,334,398,333],[274,333,398,333],[274,333,397,333],[274,333,398,333],[274,333,398,334],[275,332,398,334],[276,332,399,334],[276,332,400,334],[277,332,401,335],[278,332,402,335],[279,331,403,335],[281,331,404,335],[282,331,405,336],[284,331,407,336],[285,331,408,336],[287,332,410,337],[289,332,412,338]],
        think: [[291,333,413,339],[292,335,415,341],[294,338,416,344],[293,343,416,348],[290,349,413,353],[284,355,407,358],[278,361,401,363],[274,365,398,367],[274,369,397,370],[278,371,401,372],[285,372,408,374],[295,374,417,375],[305,375,427,376],[315,376,436,377],[324,377,444,378],[330,378,449,378],[333,379,452,379],[332,380,451,379],[328,380,447,380],[320,381,441,380],[310,382,432,380],[300,382,422,381],[289,383,412,381],[280,383,403,381],[273,383,396,380],[269,383,392,380],[268,383,392,379],[271,383,395,378],[277,382,400,377],[284,381,407,376],[293,379,416,374],[301,378,423,372],[308,376,430,370],[312,375,433,368],[313,373,434,365],[311,371,432,364],[305,370,427,362],[297,369,419,360],[287,368,409,359],[276,368,399,358],[265,367,388,357],[257,366,379,356],[251,366,373,355],[248,365,370,354],[249,364,371,352],[253,362,375,351],[260,361,383,349],[269,359,392,347],[279,357,402,345],[288,354,410,342],[294,350,416,339],[295,346,418,336],[293,341,415,332],[288,336,411,328],[284,333,407,325],[283,331,406,324],[283,331,406,324],[284,332,407,325],[285,333,408,326],[287,334,410,328]],
        talk: [[289,336,412,330],[291,337,413,332],[292,338,415,334],[294,337,417,335],[295,337,418,338],[297,340,420,343],[298,347,421,353],[299,357,421,365],[300,363,422,373],[300,364,422,375],[302,359,423,371],[303,350,425,363],[304,341,426,354],[305,336,427,350],[306,336,427,350],[305,342,426,357],[304,351,425,367],[303,361,424,377],[302,368,423,384],[301,368,422,384],[301,362,422,379],[301,352,422,369],[301,339,423,357],[301,329,423,347],[301,324,422,343],[299,325,420,344],[297,331,418,350],[295,339,416,358],[292,345,413,365],[290,347,411,367],[289,343,410,363],[289,333,410,354],[289,321,410,342],[289,309,410,330],[288,301,409,323],[287,300,408,321],[285,305,406,326],[283,313,404,335],[280,322,402,344],[278,328,400,350],[278,329,399,350],[278,324,399,345],[278,315,400,336],[279,305,401,326],[280,297,402,318],[280,296,402,316],[280,300,402,321],[279,310,401,330],[278,322,400,342],[277,332,399,351],[277,338,399,356],[278,337,400,355],[280,332,402,349],[281,326,404,341],[282,323,405,335],[283,326,406,335],[284,331,407,338],[285,337,408,341],[286,341,409,344],[288,344,411,345]]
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
        const g = c.createRadialGradient(-8, -19, 1, 0, 0, 32);
        g.addColorStop(0, '#615057'); g.addColorStop(0.54, '#170f14'); g.addColorStop(1, '#080507');
        c.fillStyle = g;
        c.beginPath(); c.ellipse(0, 0, 20.5, 29, 0, 0, Math.PI * 2); c.fill();
        if (open > 0.24) {
            c.fillStyle = '#fffdf4'; c.beginPath(); c.arc(-6 + gx * 7, -12 + gy * 7, 5, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#fff9'; c.beginPath(); c.arc(6 + gx * 6, -4 + gy * 6, 2.6, 0, Math.PI * 2); c.fill();
        }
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
            const ms = Math.max(0, Math.min(PLAY, now - t0)), end = ms >= PLAY || calm.matches;
            if (!end && now - shown < 32) { requestAnimationFrame(draw); return; }
            shown = now;
            // Twice there and back, slow at both ends, back to the still picture's frame.
            const u = calm.matches ? 1 : ms / PLAY, t = ms / 1000;
            const way = u - Math.sin(u * Math.PI * 2) / (Math.PI * 2) * 0.6;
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
            const settle = end ? 0 : Math.min(1, t, (PLAY - ms) / 1000);
            const [gx, gy] = mood.gaze(t).map(v => v * settle);
            eye(c, lx, ly, lid, gx, gy);
            eye(c, rx, ry, lid, gx, gy);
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

    function hop(pal) { again(pal.querySelector('.empty-pal-tap'), 'is-hop'); play(pal); }

    // Once for each time the page is opened: scrolling away and back does not
    // play it again, hiding the whole view does.
    const played = new WeakSet();
    const seen = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => {
        if (isIntersecting) {
            if (played.has(target)) return;
            played.add(target);
            play(target);
        } else if (!target.offsetParent) {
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
            say.textContent = lines[(lines.indexOf(say.textContent) + 1) % lines.length];
            again(say, 'is-new');
        }
        hop(pal);
    });

    // Pages without app.js (404) have theirs in the markup; app.js hands over its own.
    window.Mascot = { watch: pal => seen.observe(pal), hop };
    if (document.body.classList.contains('not-found')) document.querySelectorAll('.empty-pal').forEach(pal => seen.observe(pal));
})();
