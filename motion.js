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

    // Cycles example questions over an empty input as a visual overlay. The
    // overlay is aria-hidden, so screen readers keep hearing the input's own
    // label rather than a new placeholder every few seconds. Stops for good on
    // focus or once the input holds text, and puts the real placeholder back.
    rotatePlaceholder: function(input, examples, opts) {
        const noop = { stop: function() {} };
        if (!input || !Array.isArray(examples) || examples.length < 2 || this.reduced()) return noop;
        if (input.value) return noop;
        const intervalMs = (opts && opts.intervalMs) || 3000;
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
        };
        const onInput = () => { if (input.value) stop(); };
        input.addEventListener('focus', stop);
        input.addEventListener('input', onInput);
        window.addEventListener('resize', place);
        return { stop: stop };
    }
};
