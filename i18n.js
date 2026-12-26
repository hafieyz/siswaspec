/* Page language (docs/specs/english-support.md). Loaded SYNCHRONOUSLY from
 * <head>, for the same reason as theme.js: someone who chose English and opens the Malay page must be sent
 * to /en/ before the first paint, and the CSP (script-src 'self') rules out an
 * inline snippet. It stays small: the language comes from <html lang>, the
 * live flag from <meta name="i18n-live">, and the dictionary /i18n/<lang>.js
 * loads deferred, before app.js, so it never blocks the first paint.
 *
 * The page's static text is translated at build time (scripts/build-i18n.mjs
 * writes dist/en/index.html). This file only covers what runs in the browser:
 *   I18n.lang      'ms' or 'en', the language of this page
 *   I18n.locale    'ms-MY' or 'en-MY', for dates and sorting
 *   I18n.t(key, vars)  a string from the dictionary, {name} placeholders filled
 *   I18n.setLang(lang) remember the choice and reload in that language, same hash
 *
 * Bahasa Melayu is the default and is never guessed away from: only a choice
 * made with the BM | EN switch is remembered. Until englishLive is on, the
 * switch stays hidden and nobody is redirected; ?lang-preview=1 turns both on
 * for this browser (for the owner's review), ?lang-preview=0 turns them off.
 *
 * Standalone: no dependency on app.js, and every storage access is guarded,
 * because localStorage throws in Safari private mode.
 */
(function () {
    'use strict';

    var KEY = 'siswaSpecs_lang';
    var PREVIEW_KEY = 'siswaSpecs_langPreview';
    var lang = document.documentElement.lang === 'en' ? 'en' : 'ms';
    var liveMeta = document.querySelector('meta[name="i18n-live"]');
    var live = !!liveMeta && liveMeta.getAttribute('content') === '1';
    function strings() {
        var d = window.I18N_DATA;
        return (d && d.strings) || {};
    }

    function read(k) {
        try { return localStorage.getItem(k); } catch (e) { return null; }
    }
    function write(k, v) {
        try {
            if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
        } catch (e) { /* the choice just is not remembered */ }
    }

    var preview = /[?&]lang-preview=([01])\b/.exec(location.search);
    if (preview) write(PREVIEW_KEY, preview[1] === '1' ? '1' : null);
    var enabled = live || read(PREVIEW_KEY) === '1';

    function pathFor(l) {
        return (l === 'en' ? '/en/' : '/') + location.search + location.hash;
    }

    function t(key, vars) {
        var all = strings();
        var s = Object.prototype.hasOwnProperty.call(all, key) ? all[key] : key;
        if (!vars) return s;
        return s.replace(/\{(\w+)\}/g, function (m, name) {
            return Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m;
        });
    }

    function setLang(l) {
        if (l !== 'ms' && l !== 'en') return;
        write(KEY, l);
        if (l !== lang) location.assign(pathFor(l));
    }

    window.I18n = {
        lang: lang,
        locale: lang === 'en' ? 'en-MY' : 'ms-MY',
        enabled: enabled,
        t: t,
        setLang: setLang
    };

    // A remembered English choice opening the Malay page: go before paint.
    // Never the other way: a shared /en/ link stays English.
    if (enabled && lang === 'ms' && read(KEY) === 'en') {
        location.replace(pathFor('en'));
        return;
    }
    // Except a shared Quick Match link: it comes in the sharer's language, and
    // someone who chose Malay before reads it in Malay
    // (docs/specs/quickmatch-share.md).
    if (enabled && lang === 'en' && read(KEY) === 'ms' && /^#\/quickmatch\/./.test(location.hash)) {
        location.replace(pathFor('ms'));
        return;
    }

    function showSwitches() {
        if (!enabled) return;
        var groups = document.querySelectorAll('.lang-switch');
        for (var i = 0; i < groups.length; i++) {
            groups[i].classList.remove('hidden');
            var opts = groups[i].querySelectorAll('[data-lang]');
            for (var j = 0; j < opts.length; j++) {
                opts[j].setAttribute('aria-pressed', opts[j].getAttribute('data-lang') === lang ? 'true' : 'false');
            }
        }
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', showSwitches);
    } else {
        showSwitches();
    }
})();
