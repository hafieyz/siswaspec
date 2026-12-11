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
    }
};
