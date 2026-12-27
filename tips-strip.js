// Tips for new students on Tanya Komuniti (owner, 2026-12-27;
// docs/specs/community-tips.md). A moving row of
// questions; a tap stops it and the mascot under it answers.
//
// The motion is CSS (styles.css, .qa-tips-track) with a hidden second copy for
// a seamless loop, like the Review strip. Stopped, the row becomes an ordinary
// scroller at the same place, so every question can be reached by hand or
// keyboard; going again turns the scroll position back into the animation.
const tipsStrip = {
    LOOP: 45000, // ms, one loop; the CSS duration

    _paused: false,
    _focus: false,

    start: function() {
        const box = this.box = document.getElementById('qa-tips');
        if (!box) return;
        this.view = box.querySelector('.qa-tips-view');
        this.track = box.querySelector('.qa-tips-track');
        this.button = box.querySelector('.qa-tips-pause');
        const still = Motion.reduced();
        const tips = SEED_DATA.survivalTips;
        const chips = copy => tips.map((tip, i) => app.el('button', Object.assign(
            { type: 'button', class: 'qa-tip-chip', 'data-tip': i, 'aria-pressed': 'false' },
            copy ? { 'aria-hidden': 'true', tabindex: '-1' } : {}
        ), [app.lineIcon(tip.icon), app.el('span', { text: tr(`tip.${tip.id}.question`) })]));
        this.track.replaceChildren(...chips(false), ...(still ? [] : chips(true)));
        box.querySelector('.qa-tips-answers').replaceChildren(...tips.map(tip => app.el('div', { class: 'qa-tip-answer' }, [
            app.el('h3', { text: tr(`tip.${tip.id}.title`) }),
            app.el('p', { text: tr(`tip.${tip.id}.content`) })
        ])));
        this.show(0);

        this.pal = box.querySelector('.empty-pal');
        app.watchPal(this.pal);
        this.button.hidden = still;
        if (still) { box.classList.add('is-held'); }

        box.addEventListener('click', e => {
            const chip = e.target.closest('.qa-tip-chip');
            if (chip) this.pick(+chip.dataset.tip);
            else if (e.target.closest('.empty-pal-tap')) this.show((this.now + 1) % tips.length); // mascot.js makes it hop
            else if (e.target.closest('.qa-tips-pause')) { this._paused = !this._paused; this.hold(); }
        });
        // A tapped copy must not keep the focus: it is hidden from screen readers.
        this.track.addEventListener('mousedown', e => { if (e.target.closest('[aria-hidden="true"].qa-tip-chip')) e.preventDefault(); });
        this.track.addEventListener('focusin', e => {
            if (!e.target.matches(':focus-visible')) return;
            this._focus = true;
            this.hold();
            e.target.scrollIntoView({ block: 'nearest', inline: 'center' });
        });
        this.track.addEventListener('focusout', () => { this._focus = false; this.hold(); });
        if (!still) Motion.onVisible(box, v => box.classList.toggle('is-away', !v));
    },

    show: function(n) {
        this.now = n;
        this.box.querySelectorAll('.qa-tip-answer').forEach((a, i) => a.classList.toggle('is-on', i === n));
        this.track.querySelectorAll('.qa-tip-chip').forEach(c => c.setAttribute('aria-pressed', String(+c.dataset.tip === n)));
    },

    pick: function(n) {
        this._paused = true;
        this.hold();
        this.show(n);
        if (window.Mascot) window.Mascot.hop(this.pal);
    },

    // Stops or starts the row to match _paused and _focus, without a jump.
    hold: function() {
        if (this.button.hidden) return;
        this.button.setAttribute('aria-pressed', String(this._paused));
        this.button.setAttribute('aria-label', tr(this._paused ? 'tips.play' : 'tips.pause'));
        const held = this._paused || this._focus, half = this.track.offsetWidth / 2;
        if (held === this.box.classList.contains('is-held')) return;
        if (held) {
            const x = new DOMMatrix(getComputedStyle(this.track).transform).m41;
            this.box.classList.add('is-held');
            this.view.scrollLeft = -x;
        } else {
            const x = this.view.scrollLeft % half;
            this.box.classList.remove('is-held');
            this.view.scrollLeft = 0;
            const run = this.track.getAnimations()[0];
            if (run) run.currentTime = x / half * this.LOOP;
        }
    }
};

document.addEventListener('DOMContentLoaded', () => tipsStrip.start());
