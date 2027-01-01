/* Admin page, Today: one list of everything that waits for the owner, oldest
   first, with the thing itself open beside it (a sheet from below on a phone).
   It holds no data and saves nothing. admin.js gives it the jobs, and each job
   brings its own card, whose buttons do the work. */
(() => {
  'use strict';

  const ICONS = {
    shop: 'M4 10v10h16V10M3 10l2-6h14l2 6q-2 3-4.500 0q-2.300 3-4.500 0q-2.300 3-4.500 0Q5 13 3 10zM10 20v-5h4v5',
    flag: 'M5 22V4q4-3 8 0t7 0v11q-4 3-8 0t-7 0',
    photo: 'M3 6h18v13H3zM3 16l5-5 4 4 3-3 6 5M15.500 9.500h.01',
    key: 'M14 14a6 6 0 1 0-4-4L2.500 17.500v4h4v-3h3v-2h2zM16.500 7.500h.01',
    edit: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
    pin: 'M12 21s-7-6.200-7-11a7 7 0 0 1 14 0c0 4.800-7 11-7 11zM12 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
    phone: 'M6.500 3.500h3l1.500 4-2 1.500a12 12 0 0 0 6 6l1.500-2 4 1.500v3a2 2 0 0 1-2.200 2A17 17 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200z',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    cap: 'M2 9l10-5 10 5-10 5zM6 11v5q6 4 12 0v-5',
    doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h4',
    warn: 'M12 3 2 20h20zM12 10v4m0 3h.01',
    laptop: 'M5 5h14v10H5zM2 19h20',
    tick: 'M5 12.500l4.500 4.500L19 7.500'
  };
  const GROUPS = { all: 'All', shops: 'Shops', aid: 'Aid', posts: 'Posts', photos: 'Photos' };

  function waited(value) {
    const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60000));
    if (minutes < 60) return minutes < 2 ? 'Just now' : minutes + ' min';
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + ' h';
    const days = Math.floor(hours / 24);
    return days + (days === 1 ? ' day' : ' days');
  }

  // sources(): { jobs, loading: bool, failed: [{ name, retry }] }.
  // A job: { key, group, icon, title, sub, at, wait, ref, card(), stays() }.
  // ref changes when the card must be built again. stays(): whether the card
  // still has something to say once the job is done.
  function start({ element, sources, go }) {
    const $ = selector => document.querySelector(selector);
    const page = $('[data-page="today"]');
    const lead = $('#lead');
    const badge = $('#due');
    const queue = $('#queue');
    const detail = $('#detail');
    const holder = $('#detail-card');
    const next = $('#detail-next');
    const small = matchMedia('(max-width: 760px)');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const rows = new Map(); // key -> li
    const seen = new Set(); // every job there has been since signing in
    let jobs = [];
    let current = null; // { job, over }
    let filter = 'all';
    let sheet = false;
    let from = null;
    let looks = []; // what to look at when there is time

    function icon(name) {
      const holder = element('span', null, 'td-icon');
      holder.setAttribute('aria-hidden', 'true');
      holder.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><path pathLength="1" d="${ICONS[name]}"/></svg>`;
      return holder;
    }
    function again(node, name) {
      node.classList.remove(name);
      void node.offsetWidth;
      node.classList.add(name);
    }
    function button(text, className, action) {
      const node = element('button', text, className);
      node.type = 'button';
      node.addEventListener('click', action);
      return node;
    }
    const shown = () => jobs.filter(job => filter === 'all' || job.group === filter);
    const visible = () => !page.hidden && page.getClientRects().length > 0;

    // --- the sheet, on a phone ---
    // One step in the browser's history, so Back closes it.
    function openSheet() {
      if (sheet || !small.matches) return;
      sheet = true;
      from = current.job.key;
      history.pushState({ sheet: true }, '');
      document.body.classList.add('sheet');
      detail.setAttribute('role', 'dialog');
      detail.setAttribute('aria-modal', 'true');
      for (const node of document.querySelectorAll('.rail, .td-top, #queue-side')) node.inert = true;
      detail.focus({ preventScroll: true });
    }
    function closeSheet(back = true) {
      if (!sheet) return;
      sheet = false;
      if (back && history.state?.sheet) history.back();
      document.body.classList.remove('sheet');
      detail.removeAttribute('role');
      detail.removeAttribute('aria-modal');
      for (const node of document.querySelectorAll('[inert]')) node.inert = false;
      if (small.matches && current) drop();
      (rows.get(from)?.querySelector('button:enabled') || queue.querySelector('li:not(.gone) button') || lead).focus({ preventScroll: true });
    }
    const shut = back => { if (sheet) { closeSheet(back); update(); } };
    addEventListener('popstate', () => shut(false));
    $('#detail-close').addEventListener('click', () => shut());
    $('#shade').addEventListener('click', () => shut());
    detail.addEventListener('keydown', event => { if (event.key === 'Escape') shut(); });
    small.addEventListener('change', () => { closeSheet(); update(); });

    // --- the thing itself ---
    function drop() {
      current = null;
      mark();
    }
    function show(job, focus) {
      const inside = detail.contains(document.activeElement);
      current = { job, over: false };
      if (sheet) from = job.key;
      next.hidden = true;
      holder.replaceChildren(job.card());
      holder.scrollTop = 0;
      again(holder, 'swap');
      mark();
      if (!sheet && detail.getBoundingClientRect().top < 0) detail.scrollIntoView();
      if (sheet && inside) detail.focus({ preventScroll: true });
      if (focus) rows.get(job.key)?.querySelector('button').focus({ preventScroll: true });
    }
    function mark() {
      for (const [key, row] of rows) {
        const node = row.querySelector('button');
        if (current && !current.over && key === current.job.key) node.setAttribute('aria-current', 'true');
        else node.removeAttribute('aria-current');
      }
    }
    next.addEventListener('click', () => {
      const job = shown()[0] || jobs[0];
      current = null;
      if (!job) {
        closeSheet();
        update();
        return lead.focus({ preventScroll: true });
      }
      if (!shown().includes(job)) pick('all');
      show(job, !sheet);
    });

    // --- the list ---
    function fill(row, job) {
      const node = button(null, null, () => { show(jobs.find(item => item.key === job.key) || job); openSheet(); });
      const words = element('span', null, 'td-words');
      words.append(element('strong', job.title), element('small', job.sub));
      node.append(icon(job.icon), words);
      if (job.wait) node.append(element('time', waited(job.at)));
      row.replaceChildren(node);
      row.job = job;
    }
    function list() {
      const wanted = shown();
      const keys = new Set(wanted.map(job => job.key));
      for (const [key, row] of rows) {
        if (keys.has(key)) continue;
        rows.delete(key);
        // Done here: tick it, then let it go. Only filtered out: just go.
        if (still.matches || jobs.some(job => job.key === key)) { row.remove(); continue; }
        row.classList.add('gone');
        const node = row.querySelector('button');
        node.disabled = true;
        node.firstChild.replaceWith(icon('tick'));
        setTimeout(() => row.remove(), 700);
      }
      let spot = queue.firstElementChild;
      const pass = () => { while (spot?.classList.contains('gone')) spot = spot.nextElementSibling; };
      wanted.forEach((job, index) => {
        let row = rows.get(job.key);
        if (!row) {
          row = element('li');
          row.style.setProperty('--i', Math.min(index, 9));
          rows.set(job.key, row);
        }
        if (!row.job || ['title', 'sub', 'at', 'icon'].some(part => row.job[part] !== job[part])) fill(row, job);
        else if (job.wait) row.querySelector('time').textContent = waited(job.at);
        pass();
        if (row === spot) spot = spot.nextElementSibling;
        else queue.insertBefore(row, spot);
      });
      $('#queue-none').hidden = wanted.length > 0;
    }

    function pick(name) {
      filter = name;
      const head = $('#queue-filter');
      [...head.children].forEach((node, index) => {
        const on = node.dataset.group === name;
        node.setAttribute('aria-pressed', on);
        if (on) head.style.setProperty('--at', index);
      });
    }
    for (const [name, text] of Object.entries(GROUPS)) {
      const node = button(text, null, () => {
        pick(name);
        if (current && !shown().includes(current.job)) current = null;
        update();
      });
      node.dataset.group = name;
      $('#queue-filter').append(node);
    }
    pick('all');

    // --- everything, after any change ---
    function update() {
      const now = sources();
      jobs = [...now.jobs].sort((a, b) => a.at.localeCompare(b.at));
      for (const job of jobs) seen.add(job.key);
      const count = jobs.length;
      const text = now.loading && !count ? '…' : String(count);
      if (badge.textContent !== text && badge.textContent) again(badge, 'pop');
      badge.textContent = text;
      badge.hidden = text === '0';
      if (!visible()) return;

      const sure = !now.loading && !now.failed.length;
      const words = count ? `${count} ${count === 1 ? 'thing needs' : 'things need'} you`
        : now.loading ? 'Checking what is waiting…' : sure ? 'All done. Nothing is waiting' : "Some lists couldn't load";
      if (lead.textContent !== words) lead.textContent = words;
      const ended = seen.size - count;
      const ring = $('#ring');
      if (ring.dataset.done && ended > Number(ring.dataset.done)) again($('#pal'), 'hop');
      ring.dataset.done = ended;
      ring.hidden = !seen.size;
      ring.classList.toggle('some', ended > 0);
      ring.querySelector('circle + circle').style.strokeDashoffset = seen.size ? 1 - ended / seen.size : 1;
      ring.querySelector('b').firstChild.data = `${ended}/${seen.size}`;

      const missing = $('#missing');
      missing.hidden = !now.failed.length;
      missing.querySelector('p').textContent = now.failed.map(item => `Couldn't load ${item.name}.`).join(' ');
      missing.querySelector('button').onclick = () => { for (const item of now.failed) item.retry(); };

      list();
      settle(now.loading);
      $('#work').hidden = !count && !current;
      $('#ideas').hidden = !sure || count > 0 || !!current;
      detail.hidden = !current && !small.matches;
    }

    // Nothing opens by itself until every list is in, so the first is the oldest.
    function settle(loading) {
      if (current) {
        const job = jobs.find(item => item.key === current.job.key);
        if (job && job.ref !== current.job.ref) show(job);
        else if (job) { if (current.over) { current.over = false; next.hidden = true; mark(); } }
        else if (current.job.stays()) {
          current.over = true;
          next.textContent = jobs.length ? 'Next thing' : 'Done';
          next.hidden = false;
          mark();
        } else {
          // Done, with nothing left to say: on to the next one.
          const lost = detail.contains(document.activeElement) || document.activeElement === document.body;
          current = null;
          if (sheet) return closeSheet();
          if (!small.matches && shown().length) return show(shown()[0], lost);
          if (lost) (queue.querySelector('li:not(.gone) button') || lead).focus({ preventScroll: true });
        }
      }
      if (!current && !loading && !small.matches && shown().length) show(shown()[0]);
      if (!current) holder.replaceChildren();
    }

    // --- how the site is doing ---
    // state: { tanya: [text, tone], prices: [text, tone], alarms: [{ title, text, link, mild }], names: unlisted
    // university names }, or null when it could not be read. shops: the partner shops.
    function health(state, shops) {
      const pill = (text, tone, action) => {
        const node = button(null, tone, action);
        node.append(element('i'), text);
        return node;
      };
      const numbers = () => go('numbers');
      const pills = [];
      if (!state) pills.push(pill("Couldn't check the site", 'soon', numbers));
      else {
        if (state.tanya) pills.push(pill(...state.tanya, numbers));
        if (state.prices) pills.push(pill(...state.prices, numbers));
      }
      looks = [];
      if (shops) {
        const many = (n, one, more) => n + ' ' + (n === 1 ? one : more);
        pills.push(pill(many(shops.live, 'partner shop live', 'partner shops live'), '', () => shops.open()));
        if (shops.ending.length) pills.push(pill(many(shops.ending.length, 'shop ends soon', 'shops end soon'), 'soon', () => shops.open(shops.ending.length === 1 ? shops.ending[0] : null)));
        if (shops.prices.length) pills.push(pill(many(shops.prices.length, 'price check due', 'price checks due'), 'soon', () => shops.open(shops.prices.length === 1 ? shops.prices[0] : null)));
        for (const shop of shops.ending) looks.push(['clock', `${shop.name} ends on ${shop.ends}. Ask if it wants to continue.`, 'Open shop', () => shops.open(shop)]);
        for (const shop of shops.prices) looks.push(['edit', `${shop.name} confirmed its prices ${shop.months} months ago. Ask if they are still right.`, 'Open shop', () => shops.open(shop)]);
      }
      if (state?.names) looks.push(['cap', state.names === 1 ? '1 university name is not in the list.' : `${state.names} university names are not in the list.`, 'See them', numbers]);
      $('#pulse').replaceChildren(...pills);
      $('#alarms').replaceChildren(...(state?.alarms || []).map(alarm => {
        const node = element('div', null, 'td-alarm' + (alarm.mild ? ' mild' : ''));
        const words = element('div');
        words.append(element('strong', alarm.title), element('p', alarm.text));
        node.append(icon('warn'), words);
        if (alarm.link) {
          const link = element('a', alarm.link[0], 'outline');
          Object.assign(link, { href: alarm.link[1], target: '_blank', rel: 'noopener noreferrer' });
          node.append(link);
        }
        return node;
      }));
      $('#ideas ul').replaceChildren(...looks.map(([shape, text, label, action]) => {
        const row = element('li');
        row.append(icon(shape), element('span', text), button(label, 'outline', action));
        return row;
      }));
    }

    $('#pal').addEventListener('click', event => again(event.currentTarget, 'hop'));

    return {
      update,
      health,
      // Leaving the page puts a finished card away.
      leave() { closeSheet(false); if (current?.over) current = null; },
      clear() {
        closeSheet(false);
        current = null;
        jobs = [];
        seen.clear();
        rows.clear();
        pick('all');
        badge.textContent = '';
        badge.hidden = true;
        delete $('#ring').dataset.done;
        lead.textContent = 'Checking what is waiting…';
        for (const id of ['queue', 'detail-card', 'pulse', 'alarms']) $('#' + id).replaceChildren();
        $('#ideas ul').replaceChildren();
        for (const id of ['work', 'ideas', 'missing', 'ring']) $('#' + id).hidden = true;
      }
    };
  }

  window.AdminToday = { start };
})();
