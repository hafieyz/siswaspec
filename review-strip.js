// Review strip (spec: docs/specs/hero-redesign.md, "Review strip"; terms in
// GLOSSARY.md). A slowly moving row of short Review cards under the Example
// chips, shown once there are enough real Reviews. app.renderDashboard calls
// render() whenever the Reviews change.
//
// - At least MIN Reviews with text (all courses), else nothing.
// - The MAX newest Reviews with text, any rating.
// - A card opens that laptop's Reviews in Teroka (hero_review_card_click).
// - The motion is CSS (styles.css, .review-strip-track): a second, hidden copy
//   of the cards makes the loop seamless. It pauses on hover, while a card has
//   focus, with the pause button, and while the strip is off screen or the tab
//   is hidden. Reduced motion: no copy, no motion, scroll by hand.
// - A finger holds the row and moves it: the swipe sets the animation's time,
//   so the loop has no edge and goes on from where it was left.
// - Once it shows, the Review invite reads "N senior dah kongsi. Anda?".
const reviewStrip = {
    MIN: 6,
    MAX: 12,
    CUT: 90,
    INVITE_FIRST: tr('strip.invite-first'),

    _sig: null,
    _stopWatch: null,

    // Reviews with text, newest first.
    withText: function(subs) {
        const time = (s) => { const t = Date.parse(s.createdAt); return Number.isFinite(t) ? t : 0; };
        return (subs || []).filter(s => s && typeof s.reviewText === 'string' && s.reviewText.trim())
            .sort((a, b) => time(b) - time(a));
    },

    // About CUT characters, ending at a word where one is close, then "…".
    cut: function(text) {
        return app.cutText(text, this.CUT);
    },

    reduced: function() {
        return typeof Motion !== 'undefined' ? Motion.reduced() : window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    },

    // "UiTM, Diploma Sains Komputer": the short name leaves room for the course.
    from: function(s) {
        return [app.uniShort(s.university), s.course].filter(Boolean).join(', ');
    },

    card: function(s, copy) {
        // Some Reviews have "-" for the model: then the brand stands for it.
        const named = /[\p{L}\p{N}]/u.test(s.laptopModel || '');
        const laptop = named ? ReviewPhoto.laptopName(s) : s.laptopBrand || '';
        const first = String(s.name || '').trim().split(/\s+/)[0] || tr('strip.anonymous');
        const attrs = { type: 'button', class: 'review-card', 'data-model': named ? s.laptopModel : laptop };
        if (copy) { attrs['aria-hidden'] = 'true'; attrs.tabindex = '-1'; }
        const b = app.el('button', attrs, [
            app.el('div', { class: 'review-card-who' }, [
                // First letter by code point, so an emoji stays whole.
                app.el('span', { class: 'avatar', 'aria-hidden': 'true', text: Array.from(first)[0].toUpperCase() }),
                app.el('p', { class: 'review-card-name', text: first }),
                app.el('p', { class: 'review-card-from', text: this.from(s) })
            ]),
            app.el('p', { class: 'review-card-laptop', text: laptop }),
            app.el('span', { class: 'review-card-stars', role: 'img', 'aria-label': tr('strip.stars-aria', { n: s.rating }) }, app.renderStars(s.rating)),
            app.el('p', { class: 'review-card-text', text: this.cut(s.reviewText) })
        ]);
        return b;
    },

    // The invite's second sentence is the link's accent part (hero mockup,
    // 2026-12-12): "Senior? **Kongsi spec laptop anda**", "15 senior dah
    // kongsi. **Anda?**". Built from text nodes, never HTML.
    setInvite: function(count) {
        const t = document.querySelector('#hero-invite .hero-invite-text');
        if (!t) return;
        const text = count ? tr('strip.invite-count', { count }) : this.INVITE_FIRST;
        const m = /^(.*?[.?!])\s+(.+)$/.exec(text);
        const lead = document.createElement('span'), ask = document.createElement('b');
        lead.textContent = m ? m[1] : '';
        ask.textContent = m ? m[2] : text;
        t.replaceChildren(lead, document.createTextNode(m ? ' ' : ''), ask);
    },

    render: function(state) {
        const strip = document.getElementById('review-strip');
        const track = strip && strip.querySelector('.review-strip-track');
        if (!track) return;
        // Still loading: the page starts laid out for the strip (index.html,
        // is-pending), so leave it until the Reviews decide.
        if (!state || state.reviewsStatus === 'loading') return;
        strip.classList.remove('is-pending');
        const all = state && state.reviewsStatus === 'ok' ? this.withText(state.allSubmissions) : [];
        const on = all.length >= this.MIN;
        const picked = on ? all.slice(0, this.MAX) : [];
        const reduced = this.reduced();
        const sig = picked.map(s => s.id).join('|') + (reduced ? ':still' : ':move');

        this.setInvite(on ? all.length : 0);
        strip.hidden = !on;
        const hero = document.getElementById('hero');
        if (hero) hero.classList.toggle('has-strip', on);
        if (sig === this._sig) {
            // The university list can land after the Reviews: give the same
            // cards their short names without restarting the row or losing focus.
            track.querySelectorAll('.review-card-from').forEach((p, i) => { p.textContent = this.from(picked[i % picked.length]); });
            return;
        }
        this._sig = sig;

        track.replaceChildren();
        picked.forEach(s => track.appendChild(this.card(s, false)));
        if (on && !reduced) picked.forEach(s => track.appendChild(this.card(s, true)));
        strip.classList.toggle('is-still', reduced);
        const pause = strip.querySelector('.review-strip-pause');
        if (pause) pause.hidden = reduced || !on;

        if (this._stopWatch) { this._stopWatch(); this._stopWatch = null; }
        if (on && !reduced && typeof Motion !== 'undefined') {
            this._stopWatch = Motion.onVisible(strip, (v) => strip.classList.toggle('is-away', !v));
        }
    },

    setPaused: function(paused) {
        const strip = document.getElementById('review-strip');
        const pause = strip && strip.querySelector('.review-strip-pause');
        if (!strip || !pause) return;
        strip.classList.toggle('is-paused', paused);
        pause.setAttribute('aria-pressed', paused ? 'true' : 'false');
        pause.setAttribute('aria-label', paused ? tr('strip.play') : tr('strip.pause'));
    },

    REST: 2000, // ms the row waits after a swipe

    // The row follows a finger. The browser keeps up-and-down scrolling
    // (touch-action in styles.css) and then ends the touch with pointercancel.
    swipe: function(strip) {
        const view = strip.querySelector('.review-strip-viewport');
        const track = strip.querySelector('.review-strip-track');
        let touch = null, glide = 0, rest = 0;
        const go = () => strip.classList.remove('is-held');
        const shift = (anim, px) => {
            const loop = anim.effect.getTiming().duration;
            const ms = anim.currentTime - px * loop / (track.scrollWidth / 2);
            anim.currentTime = ((ms % loop) + loop) % loop;
        };
        view.addEventListener('pointerdown', (e) => {
            const anim = e.pointerType !== 'mouse' && e.isPrimary && track.getAnimations()[0];
            if (!anim) return;
            cancelAnimationFrame(glide);
            clearTimeout(rest);
            strip.classList.add('is-held');
            this._swiped = false;
            touch = { id: e.pointerId, anim, start: e.clientX, x: e.clientX, at: e.timeStamp, speed: 0 };
        });
        view.addEventListener('pointermove', (e) => {
            if (!touch || e.pointerId !== touch.id) return;
            if (!this._swiped) {
                if (Math.abs(e.clientX - touch.start) < 8) return;
                this._swiped = true;
                view.setPointerCapture(e.pointerId);
            }
            const px = e.clientX - touch.x, ms = Math.max(1, e.timeStamp - touch.at);
            shift(touch.anim, px);
            touch.speed = 0.6 * px / ms + 0.4 * touch.speed;
            touch.x = e.clientX;
            touch.at = e.timeStamp;
        });
        const end = (e) => {
            if (!touch || e.pointerId !== touch.id) return;
            const { anim, at } = touch;
            // A finger that stopped before letting go throws nothing.
            let speed = e.type === 'pointerup' && e.timeStamp - at < 60 ? Math.max(-2, Math.min(2, touch.speed)) : 0;
            touch = null;
            if (!this._swiped) { go(); return; }
            let last = performance.now();
            const slow = (now) => {
                const ms = Math.min(40, Math.max(0, now - last));
                last = now;
                speed *= Math.exp(-ms / 250);
                if (Math.abs(speed) < 0.02) { rest = setTimeout(go, this.REST); return; }
                shift(anim, speed * ms);
                glide = requestAnimationFrame(slow);
            };
            glide = requestAnimationFrame(slow);
        };
        view.addEventListener('pointerup', end);
        view.addEventListener('pointercancel', end);
    },

    // That laptop's Reviews in Teroka: other filters cleared so none hides it.
    open: function(model) {
        if (typeof advisor !== 'undefined') advisor.track('hero_review_card_click');
        app.switchTab('explore', 'reviews');
        ReviewFilter.only({ text: model || '' });
    },

    init: function() {
        const strip = document.getElementById('review-strip');
        if (strip) this.swipe(strip);
        // A pressed copy must open its Reviews but never hold the focus: it is
        // hidden from screen readers.
        document.addEventListener('mousedown', (e) => {
            if (e.target.closest('#review-strip .review-card[aria-hidden="true"]')) e.preventDefault();
        });
        document.addEventListener('click', (e) => {
            const pause = e.target.closest('.review-strip-pause');
            if (pause) { this.setPaused(pause.getAttribute('aria-pressed') !== 'true'); return; }
            const card = e.target.closest('#review-strip .review-card');
            if (card && !(e.detail && this._swiped)) this.open(card.getAttribute('data-model'));
        });
    }
};

document.addEventListener('DOMContentLoaded', () => reviewStrip.init());
