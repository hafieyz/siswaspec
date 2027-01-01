/* The map of home states on Bantuan Laptop (aid.js). The mascot waits in a boat
   between the two halves of the country and jumps to the state one chooses.
   The names are ordinary buttons; the land under them only makes them easier
   to hit. Outlines: aid-shapes.js. Pictures: aid-icons.js. */
window.AidMap = (() => {
    'use strict';
    const NS = 'http://www.w3.org/2000/svg';
    // Three layouts, in map units (1 degree = 100). p and b: where the two halves
    // go and how big. out: names that stand beside their state, with a line to
    // it. move: names a little aside. waves: where the sea has some.
    const WIDE = {
        w: 1850, h: 764, p: [150, 130, 1], b: [860, 54, 1], boat: [690, 500], small: {},
        out: { Perlis: [410, 92], 'Pulau Pinang': [92, 304], Selangor: [130, 384], 'Kuala Lumpur': [158, 440], Putrajaya: [192, 508], 'Negeri Sembilan': [214, 576], Melaka: [290, 700], Labuan: [1345, 190] },
        move: { Kedah: [0, -8], Perak: [2, 20], Terengganu: [92, 0], Kelantan: [-2, -10], Pahang: [18, 22] },
        waves: [[590, 400], [640, 640], [800, 390], [1000, 290], [1180, 170], [40, 560], [120, 720], [1640, 700], [1760, 160], [30, 170], [900, 700]]
    };
    const SMALL = { 'Pulau Pinang': 'Pinang', Kelantan: 'K’tan', Terengganu: 'T’ganu', 'Kuala Lumpur': 'KL', 'Negeri Sembilan': 'N9' };
    const TABLET = {
        w: 1500, h: 780, p: [150, 150, 1], b: [706, 170, 0.8], boat: [708, 470], small: SMALL,
        out: { Perlis: [400, 108], 'Pulau Pinang': [0, 310], Selangor: [0, 400], 'Kuala Lumpur': [0, 490], Putrajaya: [0, 580], Melaka: [0, 700], Labuan: [1034, 344] },
        move: { Perak: [4, 24], Kelantan: [0, -22], Terengganu: [14, 20], Pahang: [18, 22] },
        waves: [[590, 330], [640, 650], [860, 380], [1010, 260], [40, 200], [120, 740], [1340, 640], [1400, 130]]
    };
    const PHONE = {
        w: 895, h: 896, p: [150, 134, 0.92], b: [285, 474, 0.62], boat: [712, 320], small: SMALL,
        out: { Perlis: [400, 84], 'Pulau Pinang': [0, 300], Selangor: [0, 410], 'Kuala Lumpur': [0, 520], Putrajaya: [0, 630], Melaka: [0, 740], Labuan: [612, 408] },
        move: { Perak: [8, 34], Kelantan: [4, -28], Terengganu: [20, 34], Pahang: [18, 22] },
        waves: [[560, 200], [800, 400], [40, 120], [130, 820], [600, 80], [820, 180], [760, 830]]
    };
    const LEFT = 330; // names west of this stand in one column
    // North to south, then the east: also the order of the Tab key.
    const ORDER = ['Perlis', 'Kedah', 'Pulau Pinang', 'Perak', 'Kelantan', 'Terengganu', 'Pahang', 'Selangor', 'Kuala Lumpur', 'Putrajaya', 'Negeri Sembilan', 'Melaka', 'Johor', 'Sarawak', 'Sabah', 'Labuan'];
    const BOAT = '<svg viewBox="0 0 120 46" aria-hidden="true"><path class="hull" d="M6 14h108l-14 24a8 8 0 0 1-7 4H27a8 8 0 0 1-7-4z"/><path class="band" d="M10 21h100l-4 7H14z"/></svg>';

    const calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 640px)'), middle = matchMedia('(max-width: 900px)');
    const svg = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent?.append(n); return n; };
    const el = (tag, cls, parent) => { const n = document.createElement(tag); n.className = cls; parent?.append(n); return n; };
    const gone = (node, run) => run.finished.then(() => node.remove(), () => node.remove());

    // box: the map's place, with the mascot (pal) in it. choose(name): a state was
    // pressed, '' for none. stateOf(name): open, soon, shut or none. soonest(name):
    // how long is left, in words, in the last week. tell(name): the words for a
    // screen reader and for the tag beside the pointer.
    function start({ box, pal, choose, stateOf, soonest, tell }) {
        const SHAPES = window.AidShapes;
        const tap = pal.querySelector('.empty-pal-tap'), body = tap.querySelector('span'), says = pal.querySelector('.empty-pal-say');
        let plan, sea, lines, over, lift, boat, tip, names = {}, outs = {};
        let home = '', first = true, flight = null, thrown = null, turn = 0;
        const put = (n, [x, y]) => { n.style.left = (x / plan.w) * 100 + 'cqw'; n.style.top = (y / plan.w) * 100 + 'cqw'; };
        const spot = (name) => { const [half, [x, y]] = SHAPES[name], [dx, dy, k] = plan[half]; return [dx + x * k, dy + y * k]; };
        const moved = (half) => `translate(${plan[half][0]} ${plan[half][1]}) scale(${plan[half][2]})`;

        function build() {
            plan = narrow.matches ? PHONE : middle.matches ? TABLET : WIDE;
            for (const n of [...box.children]) if (n !== pal) n.remove();
            names = {};
            sea = svg('svg', { viewBox: `0 0 ${plan.w} ${plan.h}`, 'aria-hidden': 'true', class: 'aid-sea' });
            const waves = svg('g', { class: 'aid-waves' }, sea);
            for (const [x, y] of plan.waves) svg('path', { d: `M${x} ${y}q11 -12 22 0t22 0t22 0` }, waves);
            const sides = svg('g', {}, sea), faces = svg('g', {}, sea);
            lines = svg('g', { class: 'aid-lines' }, sea);
            over = svg('g', { class: 'aid-over' }, sea);
            lift = svg('g', { class: 'aid-lift' }, sea);
            ORDER.forEach((name, i) => {
                const [half, , d] = SHAPES[name], at = { d, transform: moved(half), 'data-s': name };
                svg('path', { ...at, class: 'side' }, svg('g', { class: 'drop' }, sides));
                const holder = svg('g', { class: 'rise' }, faces);
                holder.style.setProperty('--i', i);
                svg('path', { ...at, class: 'top' }, holder);
                const out = plan.out[name], [x, y] = spot(name), [mx, my] = plan.move[name] || [0, 0];
                const b = el('button', out ? 'aid-name is-out' : 'aid-name');
                b.type = 'button'; b.dataset.s = name;
                b.style.setProperty('--i', i);
                el('span', '', b).textContent = plan.small[name] || name;
                b.append(' ');
                el('small', '', b);
                if (!out) put(b, [x + mx, y + my]);
                b.onclick = () => choose(home === name ? '' : name);
                b.onfocus = () => b.matches(':focus-visible') && show(name);
                b.onblur = b.onpointerleave = () => show('');
                b.onpointerenter = (e) => e.pointerType === 'mouse' && show(name);
                names[name] = b;
            });
            boat = el('div', 'aid-boat');
            boat.innerHTML = BOAT;
            put(boat, plan.boat);
            tip = el('div', 'aid-tip');
            tip.setAttribute('aria-hidden', 'true');
            box.prepend(sea, ...Object.values(names), boat);
            box.append(tip);
            sea.onclick = (e) => { const name = hit(e); if (name) choose(home === name ? '' : name); };
            sea.onpointermove = (e) => e.pointerType === 'mouse' && show(e.target.dataset.s || '');
            sea.onpointerleave = () => show('');
        }

        // The names beside the land: never over each other or over the edge, and a
        // finger's width apart. Then a line from each to its state.
        function settle() {
            if (!box.clientWidth) return; // not on screen: the observer calls again
            const k = box.clientWidth / plan.w, high = sea.getBoundingClientRect().height;
            lines.replaceChildren();
            outs = {};
            for (const name in plan.out) outs[name] = [...plan.out[name]];
            const left = Object.keys(outs).filter((name) => outs[name][0] < LEFT).sort((a, b) => outs[a][1] - outs[b][1]);
            const gap = Math.min(plan === PHONE ? 44 : 42, (high - 36) / left.length) / k;
            left.forEach((name, i) => { if (i) outs[name][1] = Math.max(outs[name][1], outs[left[i - 1]][1] + gap); });
            for (let i = left.length - 1, most = (high - 21) / k; i >= 0; i -= 1, most -= gap) outs[left[i]][1] = Math.min(outs[left[i]][1], most);
            for (const name in outs) {
                const o = outs[name], [x, y] = spot(name);
                o[0] = Math.max(o[0], (names[name].offsetWidth / 2 + 6) / k);
                put(names[name], o);
                svg('path', { d: `M${o[0]} ${o[1]}L${x} ${y}` }, lines);
                svg('circle', { cx: x, cy: y, r: 2.6 / k }, lines);
            }
            fit();
        }

        // The days under a name are shown where there is room for them, the soonest
        // first. Where there is none, the land's colour, the tag beside the pointer,
        // the mascot and the list still tell.
        function fit() {
            const tags = ORDER.map((name) => names[name].lastChild).filter((n) => n.textContent);
            for (const n of tags) n.hidden = true;
            if (!tags.length) return;
            const place = (n, l, t) => [l, t, l + n.offsetWidth, t + n.offsetHeight];
            const middle = (n, up) => place(n, n.offsetLeft - n.offsetWidth / 2, n.offsetTop - n.offsetHeight * up);
            const words = (b) => { // a name on the land has no button around it that one sees
                const all = middle(b, 0.5);
                return b.classList.contains('is-out') ? [[all[0], all[1] - 2, all[2], all[3] + 2]] : [...b.children].filter((n) => n.offsetWidth).map((n) => place(n, all[0] + n.offsetLeft, all[1] + n.offsetTop));
            };
            const over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
            const ship = [middle(boat, 0.34), ...(home ? [] : [place(tap, tap.offsetLeft, tap.offsetTop)])], days = (n) => parseInt(n.textContent, 10) || 0;
            for (const n of tags.sort((a, b) => days(a) - days(b))) {
                n.hidden = false;
                const mine = words(n.parentNode), others = [...ship, ...ORDER.filter((name) => names[name] !== n.parentNode).flatMap((name) => words(names[name]))];
                n.hidden = mine.some((a) => a[0] < 0 || a[1] < 0 || a[2] > box.clientWidth || a[3] > box.clientHeight || others.some((b) => over(a, b)));
            }
        }

        // A tap just beside a small state still counts.
        function hit(e) {
            for (const r of [0, 9, 17]) for (let a = 0; a < 8; a += 1) {
                const n = document.elementFromPoint(e.clientX + r * Math.cos(a * Math.PI / 4), e.clientY + r * Math.sin(a * Math.PI / 4));
                if (n?.dataset?.s && box.contains(n)) return n.dataset.s;
            }
            return '';
        }

        // The state under the pointer comes up a little, with a tag above it.
        let under = '';
        function show(name) {
            if (name === home) name = '';
            if (name === under) return;
            under = name;
            raise(over, name);
            tip.classList.toggle('is-on', !!name);
            if (!name) return;
            tip.replaceChildren(window.AidIcon(name), tell(name));
            const [x, y] = outs[name] || spot(name);
            put(tip, [Math.min(plan.w - 150, Math.max(150, x)), y]);
        }
        function raise(group, name) {
            group.replaceChildren();
            if (!name) return;
            const [half, , d] = SHAPES[name], look = { d, transform: moved(half), 'data-state': stateOf(name) };
            svg('path', { ...look, class: 'side' }, group);
            svg('path', { ...look, class: 'top' }, svg('g', { class: 'up' }, group));
        }

        // --- the mascot ---
        function stand(name) {
            put(tap, name ? spot(name) : plan.boat);
            pal.classList.toggle('is-away', !!name);
            pal.classList.toggle('is-named', !!name && !plan.out[name]);
        }
        // From where he is now, also in the middle of a jump. landed(jumped): when he is there.
        function fly(name, landed) {
            const from = tap.getBoundingClientRect(), mine = ++turn;
            flight?.cancel();
            thrown?.cancel();
            stand(name);
            const to = tap.getBoundingClientRect(), dx = from.left - to.left, dy = from.top - to.top, far = Math.hypot(dx, dy);
            pal.classList.remove('is-flying');
            if (calm.matches || first || far < 2) return landed(false);
            pal.classList.add('is-flying');
            const top = Math.min(from.top, to.top) - box.getBoundingClientRect().top;
            const high = Math.min(96, 40 + far * 0.2, Math.max(30, top + 24)), steps = [];
            for (let i = 0; i <= 14; i += 1) {
                const t = i / 14, k = t * t * (3 - 2 * t);
                steps.push({ translate: `${dx * (1 - k)}px ${dy * (1 - k) - high * 4 * t * (1 - t)}px`, rotate: `${Math.sin(t * Math.PI * 2) * (dx > 0 ? -9 : 9)}deg` });
            }
            body.animate([{ scale: '1 1' }, { scale: '1.12 .84', offset: 0.6 }, { scale: '1 1' }], { duration: 150 });
            flight = tap.animate(steps, { duration: Math.min(860, 430 + far * 0.7), delay: 110, fill: 'backwards', easing: 'linear' });
            flight.finished.then(() => {
                if (mine !== turn) return;
                pal.classList.remove('is-flying');
                body.animate([{ scale: '1.2 .76' }, { scale: '.95 1.07', offset: 0.45 }, { scale: '1 1' }], { duration: 380, easing: 'ease-out' });
                lift.querySelector('.up')?.animate([{ transform: 'translateY(-14px)' }, { transform: 'translateY(-3px)', offset: 0.3 }, { transform: 'translateY(-14px)' }], { duration: 420, easing: 'ease-out' });
                if (!name) boat.animate([{ translate: '0 0' }, { translate: '0 6px', offset: 0.3 }, { translate: '0 0' }], { duration: 480, easing: 'ease-out' });
                burst(name);
                landed(true);
            }, () => {});
        }
        // The state's own little picture: it comes up beside him when he lands, then
        // flies into the bubble and stays there, so that it never covers a name.
        function speak(name, line, landed) {
            const words = el('span', 'aid-words');
            for (const part of line.match(/[^.?!]+[.?!]*\s*/g)) el('span', '', words).textContent = part; // a row for each sentence
            says.replaceChildren(...(name ? [window.AidIcon(name, 'aid-slot')] : []), words);
            says.classList.remove('is-new');
            void says.offsetWidth;
            says.classList.add('is-new');
            if (name && landed) toss(name);
        }
        function toss(name) {
            const slot = says.querySelector('.aid-slot'), pic = window.AidIcon(name, 'aid-toss');
            const to = slot.getBoundingClientRect(), edge = box.getBoundingClientRect(), him = tap.getBoundingClientRect();
            box.append(pic);
            const size = pic.offsetWidth, side = him.right + size > edge.right ? -1 : 1;
            const x = him.left + him.width / 2 + side * him.width * 0.62 - edge.left, y = Math.max(size / 2 + 6, him.top + him.height * 0.2 - edge.top);
            const dx = to.left + to.width / 2 - edge.left - x, dy = to.top + to.height / 2 - edge.top - y, small = to.width / size;
            pic.style.left = x + 'px';
            pic.style.top = y + 'px';
            slot.classList.add('is-empty');
            thrown = pic.animate([
                { translate: `${-side * 18}px 16px`, scale: 0, rotate: '-50deg', easing: 'cubic-bezier(.2,.9,.3,1.4)' },
                { translate: '0 0', scale: 1, rotate: '0deg', offset: 0.26 },
                { translate: '0 -4px', scale: 1.04, rotate: '5deg', offset: 0.56, easing: 'cubic-bezier(.5,0,.3,1)' },
                { translate: `${dx * 0.55}px ${dy * 0.55 - 26}px`, scale: (1 + small) / 2, rotate: '120deg', offset: 0.8, easing: 'linear' },
                { translate: `${dx}px ${dy}px`, scale: small, rotate: '360deg' }
            ], { duration: 1500 });
            const done = () => { pic.remove(); slot.classList.remove('is-empty'); };
            thrown.finished.then(() => { done(); slot.classList.add('is-in'); }, done);
        }
        // A ring where he lands, and bits of gold when aid is open there.
        function burst(name) {
            const at = name ? spot(name) : plan.boat, ring = el('i', 'aid-ring', box);
            put(ring, at);
            ring.style.setProperty('--off', name ? (plan.out[name] ? '14px' : '26px') : '0px');
            gone(ring, ring.animate([{ scale: 0.2, opacity: 0.9 }, { scale: 1, opacity: 0 }], { duration: 620, easing: 'ease-out' }));
            if (!name || stateOf(name) !== 'open') return;
            for (let i = 0; i < 12; i += 1) {
                const bit = el('i', i % 3 ? 'aid-bit' : 'aid-bit is-dark', box), a = (i / 12) * Math.PI * 2, r = 42 + (i % 4) * 13, x = Math.cos(a) * r, y = Math.sin(a) * r * 0.62;
                put(bit, at);
                gone(bit, bit.animate([
                    { translate: '0 -20px', scale: 0.4, opacity: 1 }, { translate: `${x}px ${y - 46}px`, scale: 1, opacity: 1, offset: 0.55 },
                    { translate: `${x * 1.2}px ${y - 8}px`, scale: 0.5, opacity: 0, rotate: '200deg' }
                ], { duration: 850 + (i % 3) * 120, easing: 'cubic-bezier(.2,.7,.4,1)' }));
            }
        }
        // The bubble keeps its place in the open sea. Its point turns to the mascot.
        function point(name) {
            if (!box.clientWidth) return;
            const wide = says.offsetWidth / 2, high = says.offsetHeight / 2, k = box.clientWidth / plan.w, [fx, fy] = name ? spot(name) : plan.boat;
            const tx = fx * k - says.offsetLeft - wide, ty = fy * k - tap.offsetHeight * 0.5 - says.offsetTop - high;
            const byWidth = wide / Math.abs(tx || 1), byHeight = high / Math.abs(ty || 1), side = byWidth < byHeight, m = Math.min(byWidth, byHeight);
            const keep = (v, half) => Math.max(-half + 16, Math.min(half - 16, v));
            says.style.setProperty('--tx', (side ? Math.sign(tx) * wide : keep(tx * m, wide)) + wide + 'px');
            says.style.setProperty('--ty', (side ? keep(ty * m, high) : Math.sign(ty) * high) + high + 'px');
            says.style.setProperty('--turn', side ? (tx > 0 ? '-45deg' : '135deg') : ty > 0 ? '45deg' : '225deg');
        }

        function paint() {
            for (const name of ORDER) {
                const s = stateOf(name), b = names[name], days = s === 'open' ? soonest(name) : '', short = plan.small[name];
                for (const p of sea.querySelectorAll(`.drop > [data-s="${name}"], .rise > [data-s="${name}"]`)) p.dataset.state = s;
                b.dataset.state = s;
                b.setAttribute('aria-pressed', name === home);
                b.lastChild.textContent = days;
                // What one sees on the button is in its name too.
                b.setAttribute('aria-label', (short ? short + ', ' : '') + (days ? tell(name).replace(name, `${name} ${days}`) : tell(name)));
            }
        }
        function rebuild() {
            box.classList.add('is-again');
            build();
            paint();
            settle();
            raise(lift, home);
            stand(home);
            point(home);
        }

        build();
        for (const q of [narrow, middle]) q.addEventListener('change', rebuild);
        new ResizeObserver(() => { settle(); point(home); }).observe(box);
        document.fonts?.ready.then(settle);

        return {
            // line: what he says. mood: talk, look, think or search (mascot.js).
            draw({ to, line, mood }) {
                const go = first || to !== home, other = pal.dataset.pal !== mood, spoken = (landed) => {
                    speak(to, line, landed);
                    if (other) { pal.dataset.pal = mood; body.style.rotate = body.style.translate = ''; }
                    if (!first && (go || other)) window.Mascot?.play(pal); // the first time he moves when he is seen
                    point(to);
                };
                home = to;
                show('');
                box.classList.remove('is-moving');
                void box.offsetWidth;
                box.classList.add('is-moving'); // the sea stirs again, for a few seconds
                paint();
                settle();
                if (go) { raise(lift, to); fly(to, spoken); } else spoken(false);
                first = false;
            }
        };
    }
    return { start };
})();
