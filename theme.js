/* Theme resolution. Loaded SYNCHRONOUSLY from <head>, before styles.css paints.
 *
 * Why a separate file and not an inline <script>: the CSP in _headers is
 * `script-src 'self'` with no 'unsafe-inline'. The usual one-liner inline
 * anti-FOUC snippet would be blocked outright, so the whole page would flash
 * light before app.js ran. A file is the only version that works here, and it
 * costs one extra request that is a few hundred bytes and cached.
 *
 * Why in <head> and not in app.js at the bottom: app.js runs after first paint.
 * Setting data-theme there means a dark-mode visitor sees a full white flash on
 * every single navigation. This must resolve before the first pixel.
 *
 * Deliberately standalone: no dependency on `app`, and it must stay that way.
 * If this ever needs something from app.js the flash comes straight back.
 */
(function () {
    'use strict';

    var KEY = 'siswaSpecs_theme';
    var VALID = { light: 1, dark: 1 };

    // localStorage throws in Safari private mode and when storage is disabled
    // by policy, not just when it is full. A theme preference is never worth
    // breaking the page for, so every access is guarded and failure means
    // "no stored preference" rather than an exception.
    function readStored() {
        try {
            var v = localStorage.getItem(KEY);
            return VALID[v] ? v : null;
        } catch (e) {
            return null;
        }
    }

    function systemPrefers() {
        try {
            return window.matchMedia &&
                window.matchMedia('(prefers-color-scheme: dark)').matches
                ? 'dark'
                : 'light';
        } catch (e) {
            return 'light';
        }
    }

    // The <meta name="theme-color"> value must follow the theme or mobile
    // browser chrome keeps the light paper colour above a dark page. These are
    // the sRGB resolutions of --paper in each theme, computed through the same
    // Oklab matrix the browser uses; they are not eyeballed, and if the palette
    // hue changes they have to be recomputed rather than guessed.
    var THEME_COLOR = { light: '#fbf6ef', dark: '#1a1712' };

    function apply(theme, persist) {
        var root = document.documentElement;
        root.setAttribute('data-theme', theme);

        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta && THEME_COLOR[theme]) {
            meta.setAttribute('content', THEME_COLOR[theme]);
        }

        if (persist) {
            try {
                localStorage.setItem(KEY, theme);
            } catch (e) {
                // Preference is lost on reload. The page still works, so this
                // is intentionally silent rather than surfaced to the visitor.
            }
        }
    }

    var stored = readStored();
    apply(stored || systemPrefers(), false);

    // A link straight to a page (#/explore, #/share ...) showed Utama until
    // app.js arrived, about a second on a slow connection (2026-12-25). This is
    // the only script that runs before the first paint, so it names the page
    // in the link and styles.css shows that one; app.showTab takes over. Names
    // other than app.ROUTES match no rule and leave Utama.
    var first = /^#\/(explore|share|quickmatch|compare|qa|bantuan|leaderboard)(\/|$)/.exec(window.location.hash);
    if (first) document.documentElement.setAttribute('data-first', first[1]);
    // Kedai Berdekatan and Cari Model share the #/explore view.
    var pane = /^#\/explore\/(shops|models)(\/|$)/.exec(window.location.hash);
    if (pane) document.documentElement.setAttribute('data-first', 'explore ' + pane[1]);

    // Exposed so app.js can drive the toggle without duplicating any of the
    // storage guards or the theme-color bookkeeping above.
    window.SiswaTheme = {
        current: function () {
            return document.documentElement.getAttribute('data-theme') === 'dark'
                ? 'dark'
                : 'light';
        },
        set: function (theme) {
            if (!VALID[theme]) return;
            apply(theme, true);
        },
        toggle: function () {
            var next = this.current() === 'dark' ? 'light' : 'dark';
            apply(next, true);
            return next;
        },
        // True only when the visitor has never chosen explicitly, so the system
        // listener below knows whether it is allowed to override.
        followsSystem: function () {
            return readStored() === null;
        }
    };

    // Follow the OS only while the visitor has made no explicit choice. Once
    // they have picked, an OS change must not silently override them.
    try {
        var mq = window.matchMedia('(prefers-color-scheme: dark)');
        var onChange = function (e) {
            if (readStored() === null) {
                apply(e.matches ? 'dark' : 'light', false);
                // An event, NOT a direct call: app.js declares `const app`, which
                // is script-scoped and never lands on window, so `window.app`
                // here would be permanently undefined and the button would
                // silently desync from the page. The event also keeps this file
                // standalone, which is what lets it run before app.js exists.
                try {
                    document.dispatchEvent(new CustomEvent('siswatheme:change', {
                        detail: { theme: e.matches ? 'dark' : 'light', source: 'system' }
                    }));
                } catch (err) {
                    // No CustomEvent constructor: the theme still applied above.
                }
            }
        };
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        else if (mq.addListener) mq.addListener(onChange);
    } catch (e) {
        // No matchMedia: the resolved theme above still stands.
    }
})();
