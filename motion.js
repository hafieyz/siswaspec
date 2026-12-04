// Shared motion helpers (motion round spec: docs/specs/motion-round.md).
//
// Rules every effect follows: honour prefers-reduced-motion (checked live, so
// changing the OS setting takes effect without a reload), animate only
// transform/opacity, and pause anything looping when it's off screen or the
// tab is hidden. Every animated element also carries the class `motion-anim`,
// which the CSS turns off under reduced motion as a second line of defence.
const Motion = {
    REDUCE_QUERY: '(prefers-reduced-motion: reduce)',

    reduced: function() {
        try { return !!(window.matchMedia && window.matchMedia(this.REDUCE_QUERY).matches); } catch (e) { return false; }
    },

    // cb(true) while `el` is on screen and the page is visible, cb(false)
    // otherwise. Returns an unsubscribe function.
    onVisible: function(el, cb) {
        if (!el || typeof cb !== 'function') return function() {};
        let onScreen = true;
        let last = null;
        const emit = () => {
            const v = onScreen && !document.hidden;
            if (v !== last) { last = v; cb(v); }
        };
        let io = null;
        if (typeof IntersectionObserver !== 'undefined') {
            io = new IntersectionObserver((entries) => {
                entries.forEach(e => { onScreen = e.isIntersecting; });
                emit();
            });
            io.observe(el);
        }
        document.addEventListener('visibilitychange', emit);
        emit();
        return function() {
            if (io) io.disconnect();
            document.removeEventListener('visibilitychange', emit);
        };
    },

    _counted: new Set(),

    // Counts a number up from 0 to the value the caller already wrote into
    // `el` (so the real number is in the page from the start). While it runs,
    // the moving digits are aria-hidden and a .sr-only copy holds the real
    // value. Once per element id per page load; starts when the element is
    // first on screen; skipped under reduced motion. A re-render that rewrites
    // the element mid-count simply wins.
    countUp: function(el, opts) {
        if (!el || !el.id || this._counted.has(el.id) || this.reduced()) return;
        const finalText = el.textContent.trim();
        const target = parseFloat(finalText);
        if (!isFinite(target) || target <= 0) return;
        this._counted.add(el.id);
        const decimals = (opts && opts.decimals) || 0;
        const start = () => {
            if (el.textContent.trim() !== finalText) return; // re-rendered meanwhile
            const shown = document.createElement('span');
            shown.setAttribute('aria-hidden', 'true');
            shown.textContent = (0).toFixed(decimals);
            const real = document.createElement('span');
            real.className = 'sr-only';
            real.textContent = finalText;
            el.textContent = '';
            el.append(shown, real);
            const t0 = performance.now();
            const frame = (now) => {
                if (shown.parentNode !== el) return; // replaced by a re-render
                const k = Math.min(1, (now - t0) / 800);
                const eased = 1 - Math.pow(1 - k, 3);
                if (k < 1) {
                    shown.textContent = (target * eased).toFixed(decimals);
                    requestAnimationFrame(frame);
                } else {
                    el.textContent = finalText;
                }
            };
            requestAnimationFrame(frame);
        };
        let off = null;
        off = this.onVisible(el, (visible) => {
            if (!visible) return;
            if (off) off(); else setTimeout(() => off && off(), 0);
            off = function() {};
            start();
        });
    },

    // Cards below the fold fade and rise in as they scroll into view. Cards
    // already on screen when this runs get nothing, so a re-render (filter,
    // sort) never re-animates what the student is looking at.
    reveal: function(elements) {
        if (this.reduced() || typeof IntersectionObserver === 'undefined') return;
        const vh = window.innerHeight || document.documentElement.clientHeight;
        const below = [...elements].filter(el => el.getBoundingClientRect().top >= vh);
        if (!below.length) return;
        const io = new IntersectionObserver((entries, obs) => {
            let i = 0;
            entries.forEach(e => {
                if (!e.isIntersecting) return;
                e.target.style.setProperty('--i', String(Math.min(i++, 4)));
                e.target.classList.add('is-revealed');
                obs.unobserve(e.target);
            });
        });
        below.forEach(el => { el.classList.add('reveal', 'motion-anim'); io.observe(el); });
    },

    // Children of `container` appear one after another (Quick Match results).
    stagger: function(container) {
        if (!container || this.reduced()) return;
        [...container.children].forEach((el, i) => {
            el.classList.add('stagger-in', 'motion-anim');
            el.style.setProperty('--i', String(i));
        });
    },

    // Phones have no hover, so primary buttons shimmer once, the first time
    // each one is on screen.
    shimmerOnce: function(buttons) {
        const touch = () => {
            try { return matchMedia('(hover: none)').matches || matchMedia('(max-width: 640px)').matches; } catch (e) { return false; }
        };
        if (this.reduced() || !touch()) return;
        [...buttons].forEach(btn => {
            let off = null;
            off = this.onVisible(btn, (visible) => {
                if (!visible || btn.classList.contains('shimmer-once')) return;
                btn.classList.add('shimmer-once');
                setTimeout(() => off && off(), 0);
            });
        });
    },

    // Cycles example questions over an empty input as a visual overlay. The
    // overlay is aria-hidden, so screen readers keep hearing the input's own
    // label rather than a new placeholder every few seconds. Stops for good on
    // focus (unless opts.stopOnFocus is false) or once the input holds text,
    // and puts the real placeholder back.
    rotatePlaceholder: function(input, examples, opts) {
        const noop = { stop: function() {} };
        if (!input || !Array.isArray(examples) || examples.length < 2 || this.reduced()) return noop;
        if (input.value) return noop;
        const intervalMs = (opts && opts.intervalMs) || 3000;
        // The chat panel focuses its input as it opens, so there the examples
        // stop on typing rather than on focus (stopOnFocus: false).
        const stopOnFocus = !(opts && opts.stopOnFocus === false);
        const original = input.getAttribute('placeholder');
        const parent = input.parentElement;
        if (!parent) return noop;
        if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';

        const overlay = document.createElement('span');
        overlay.className = 'ph-rotator motion-anim';
        overlay.setAttribute('aria-hidden', 'true');
        const cs = getComputedStyle(input);
        const place = () => {
            overlay.style.left = (input.offsetLeft + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth)) + 'px';
            overlay.style.top = (input.offsetTop + parseFloat(cs.borderTopWidth)) + 'px';
            overlay.style.width = Math.max(0, input.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) + 'px';
            overlay.style.height = input.clientHeight + 'px';
            overlay.style.lineHeight = input.tagName === 'TEXTAREA' ? cs.lineHeight : input.clientHeight + 'px';
            overlay.style.paddingTop = input.tagName === 'TEXTAREA' ? cs.paddingTop : '0px';
            overlay.style.fontSize = cs.fontSize;
        };
        let i = 0;
        overlay.textContent = examples[0];
        input.setAttribute('placeholder', '');
        input.insertAdjacentElement('afterend', overlay);
        place();
        // An input inside a hidden view or a closed panel has no size yet:
        // place the overlay again whenever it gets one.
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
        if (ro) ro.observe(input);

        let timer = null;
        let stopped = false;
        const tick = () => {
            if (document.hidden) return;
            i = (i + 1) % examples.length;
            overlay.classList.add('is-swapping');
            setTimeout(() => {
                if (stopped) return;
                overlay.textContent = examples[i];
                overlay.classList.remove('is-swapping');
            }, 200);
        };
        timer = setInterval(tick, intervalMs);
        const stop = () => {
            if (stopped) return;
            stopped = true;
            clearInterval(timer);
            overlay.remove();
            if (original === null) input.removeAttribute('placeholder');
            else input.setAttribute('placeholder', original);
            input.removeEventListener('focus', stop);
            input.removeEventListener('input', onInput);
            window.removeEventListener('resize', place);
            if (ro) ro.disconnect();
        };
        const onInput = () => { if (input.value) stop(); };
        if (stopOnFocus) input.addEventListener('focus', stop);
        input.addEventListener('input', onInput);
        window.addEventListener('resize', place);
        return { stop: stop };
    }
};
