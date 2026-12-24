/* A small celebration for something a person has just sent: the mascot, a
   tick, one burst of confetti and what happens next. It plays once, in CSS
   only (celebrate.css), and stands still under reduced motion. Used by the
   Jadi Rakan form and Kongsi Laptop, and knows nothing about either.

   Celebrate({ tag: 'h2', title, text, steps: [three short words], icon })
   returns an element to put on the page and then focus. steps: the first is
   done, the second is what happens now; none, and there is no such row.
   icon: 'chat' or 'eye', for the last. card and actions: elements of the
   caller's own, shown under the text and at the end. */
(function () {
    const svg = (d, w) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const TICK = '<path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/>';
    const ICONS = {
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        chat: '<path d="M4 20l1.300-4A8 8 0 1 1 8.500 19z"/>',
        eye: '<path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="2.800"/>'
    };

    window.Celebrate = function (o) {
        const box = document.createElement('div');
        box.className = 'celebrate';
        box.setAttribute('role', 'status');
        box.tabIndex = -1;
        box.innerHTML = `<div class="celebrate-art" aria-hidden="true"><div class="celebrate-confetti">${'<i></i>'.repeat(28)}</div>`
            + `<img src="/assets/brand/siswa-mascot-still.webp" alt="" width="150" height="150"><span class="celebrate-tick">${svg(TICK, 3)}</span></div>`
            + '<p></p>'
            + `<ol><li><span>${svg(TICK)}</span></li><li><span>${svg(ICONS.clock)}</span></li><li><span>${svg(ICONS[o.icon] || ICONS.chat)}</span></li></ol>`;
        const title = document.createElement(o.tag || 'h2');
        title.textContent = o.title;
        const text = box.querySelector('p');
        text.textContent = o.text;
        text.before(title);
        if (o.steps) box.querySelectorAll('li').forEach((li, i) => li.append(o.steps[i]));
        else box.querySelector('ol').remove();
        if (o.card) text.after(o.card);
        if (o.actions) box.append(o.actions);
        return box;
    };
})();
