/* Admin page, Rakan tab: applications from the Jadi Rakan form and partner
   shops (design: docs/superpowers/specs/2026-12-24-rakan-accounts-design.md).
   admin.js signs in, sends requests and hands this file its helpers. What a
   shop typed is always put on the page as text. The API checks everything
   again; the checks here only save a trip. */
(() => {
  'use strict';

  // ------------------------------------------------------------ rules ---
  const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const SERVICES = {
    'windows': 'Format and install Windows', 'ssd': 'Install SSD', 'ram': 'Add RAM', 'battery': 'Replace battery',
    'screen': 'Replace screen', 'keyboard': 'Replace keyboard', 'cleaning': 'Clean, change thermal paste',
    'data': 'Recover data', 'used-check': 'Check a used laptop', 'software': 'Software help'
  };
  const LABELS = { front: 'Shop front', counter: 'Counter', service: 'Service area', laptops: 'Laptops', parts: 'Parts', other: 'Other' };
  const REASONS = { area: 'Outside our area', ssm: 'SSM not confirmed', address: 'Address not confirmed', details: 'Details missing' };
  const MISSING = { name: 'shop name', place: 'area', hours: 'opening hours', whatsapp: 'WhatsApp number', services: 'services', pricesOn: 'date the prices were confirmed' };
  const NEAR_KM = 10;
  const MOST = 5;
  const NEVER_SHOWN = 'Never shown to students.';

  // "Mo-Sa 10:00-19:00; Su off" as seven days, Monday first.
  function week(raw) {
    const days = DAYS.map(() => ({ open: false, from: '10:00', to: '19:00' }));
    for (const piece of String(raw || '').split('; ')) {
      const m = /^(\S+) (\d\d:\d\d)-(\d\d:\d\d)$/.exec(piece);
      if (!m) continue;
      for (const part of m[1].split(',')) {
        const [first, last = first] = part.split('-').map(code => DAYS.indexOf(code));
        if (first < 0 || last < 0) continue; // PH: the form has no holidays
        for (let i = first; ; i = (i + 1) % 7) {
          days[i] = { open: true, from: m[2], to: m[3] };
          if (i === last) break;
        }
      }
    }
    return days;
  }

  function hoursFrom(days) {
    if (!days.some(day => day.open)) return null;
    const said = days.map(day => day.open ? `${day.from}-${day.to}` : 'off');
    const out = [];
    for (let i = 0; i < 7;) {
      let end = i;
      while (end < 6 && said[end + 1] === said[i]) end++;
      out.push(`${DAYS[i]}${end > i ? '-' + DAYS[end] : ''} ${said[i]}`);
      i = end + 1;
    }
    return out.join('; ');
  }

  // Coordinates, or a full Google Maps link that holds them. A short link
  // holds none, and following it is not something this page may do.
  function position(text) {
    const N = '(-?\\d{1,3}\\.\\d+)';
    const m = ['!3d' + N + '!4d' + N, '@' + N + ',' + N, '[?&](?:q|query|destination|ll)=' + N + '(?:,|%2C)' + N, '^\\s*\\(?' + N + '\\s*,\\s*' + N + '\\)?\\s*$']
      .map(rule => new RegExp(rule).exec(text || '')).find(Boolean);
    if (!m) return null;
    const lat = Number(m[1]);
    const lon = Number(m[2]);
    return lat >= 0.8 && lat <= 7.5 && lon >= 99.5 && lon <= 119.5 ? { lat, lon } : null;
  }

  function mapUrl(address) {
    try {
      const url = new URL(address);
      const maps = url.hostname === 'maps.app.goo.gl' || url.hostname === 'maps.google.com'
        || (/^(www\.)?google\.com(\.my)?$/.test(url.hostname) && /^\/maps(\/|$)/.test(url.pathname));
      if (url.protocol === 'https:' && maps) return url.href;
    } catch { /* an address, not a link */ }
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address);
  }

  function km(a, b) {
    const rad = degrees => degrees * Math.PI / 180;
    const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
      + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }
  const distance = far => far < 1 ? Math.round(far * 1000) + ' m' : far.toFixed(1) + ' km';

  const COMMON = new Set(['kedai', 'komputer', 'computer', 'computers', 'laptop', 'laptops', 'notebook', 'repair', 'service', 'services', 'servis', 'centre', 'center', 'shop', 'store', 'sdn', 'bhd', 'enterprise', 'trading', 'technology', 'technologies', 'tech', 'system', 'systems', 'solution', 'solutions', 'the', 'and', 'dan']);
  const words = name => new Set(String(name).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(word => word.length > 2 && !COMMON.has(word)));

  // Shops in our list that may be this one: a shared telling word within 1 km
  // (anywhere while we have no position), or right on the same spot.
  function similar(name, at, shops, taken) {
    const mine = words(name);
    return shops.filter(shop => !taken.includes(shop.id))
      .map(shop => ({ shop, km: at ? km(at, shop) : null, same: [...words(shop.name)].some(word => mine.has(word)) }))
      .filter(s => at ? s.km <= (s.same ? 1 : 0.05) : s.same)
      .sort((a, b) => b.same - a.same || a.km - b.km).slice(0, 3);
  }

  // The same count as the API: drafts and live partners within 10 km.
  function room(at, partners, campuses, self) {
    const holding = partners.filter(p => p.id !== self && (p.state === 'draft' || p.state === 'live'));
    const near = campuses.map(campus => ({ campus, km: km(at, campus), used: holding.filter(p => km(p, campus) <= NEAR_KM).length }))
      .sort((a, b) => a.km - b.km);
    const full = near.find(c => c.km <= NEAR_KM && c.used >= MOST);
    return { nearest: near[0]?.campus ?? null, km: near[0]?.km ?? Infinity, used: near[0]?.used ?? 0, full: full ? full.campus : null };
  }

  function message(kind, app) {
    const name = app.shopName;
    const again = 'Anda boleh hantar permohonan semula di siswaspecs.com/jadi-rakan.html.';
    return {
      approved: `Hai, permohonan ${name} untuk menjadi rakan SiswaSpecs sudah diluluskan. Kami akan sediakan kad kedai anda. Sila hantar di sini: waktu buka, harga upah bermula bagi setiap servis, satu tawaran pelajar (jika ada) dan foto depan kedai yang menunjukkan papan tanda. Kami tunjukkan kad itu kepada anda sebelum memaparkannya.`,
      info: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Sebelum kami boleh luluskan, kami perlukan: `,
      waitlist: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Tempat rakan di kawasan anda sudah penuh buat masa ini. Permohonan anda ada dalam senarai menunggu dan kami simpan selama 12 bulan. Kami akan hubungi anda apabila ada tempat.`,
      area: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Buat masa ini kami belum sampai ke kawasan kedai anda. Kami simpan permohonan anda selama 12 bulan dan akan hubungi anda jika kami buka di sana.`,
      ssm: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Kami tidak dapat mengesahkan nombor SSM yang diberi, jadi permohonan ini belum dapat diluluskan. ${again}`,
      address: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Kami tidak dapat mengesahkan alamat kedai yang diberi, jadi permohonan ini belum dapat diluluskan. ${again}`,
      details: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Butiran yang diberi belum lengkap, jadi permohonan ini belum dapat diluluskan. ${again}`
    }[kind];
  }
  const whatsapp = (number, text) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

  // 60123456789 as 012-345 6789.
  function phone(number) {
    const n = '0' + String(number || '').replace(/^60/, '');
    const code = n.startsWith('01') ? 3 : n.startsWith('08') ? 3 : 2;
    const rest = n.slice(code);
    return `${n.slice(0, code)}-${rest.slice(0, -4)} ${rest.slice(-4)}`;
  }
  const phoneOk = value => /^60(1\d{8,9}|[3-9]\d{7,8})$/.test(value.replace(/[\s()+.-]/g, '').replace(/^0/, '60'));

  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  const day = value => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value + 'T00:00:00Z'));
  function monthsAgo(value) {
    const [y, m, d] = value.split('-').map(Number);
    const [ty, tm, td] = today().split('-').map(Number);
    return (ty - y) * 12 + tm - m - (td < d ? 1 : 0);
  }

  // ------------------------------------------------------------- page ---
  // tools: element, timestamp, authenticated, notify, logged (from admin.js)
  function start({ element, timestamp, authenticated, notify, logged }) {
    const panel = document.querySelector('#rakan');
    const tabCount = document.querySelector('#tab-rakan span');
    let data = null; // { waiting, rejected, partners, shops, campuses }
    let view = 'applications';
    let run = 0;
    let serial = 0;
    let unsaved = false;

    const call = (path, body) => new Promise((resolve, reject) => authenticated(path, body, resolve, reject));
    const at = (id, action) => [id, action].map(encodeURIComponent).join('/');
    const fresh = () => data.waiting.filter(app => app.status === 'new').length;

    // --- small parts ---
    function add(parent, ...children) {
      parent.append(...children.filter(child => child != null && child !== false));
      return parent;
    }
    function icon(shape) {
      const holder = element('span', null, 'rk-icon');
      holder.setAttribute('aria-hidden', 'true');
      holder.innerHTML = `<svg class="icon" viewBox="0 0 24 24">${{
        tick: '<path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        chat: '<path d="M4 20l1.3-4A8 8 0 1 1 8.5 19z"/>',
        next: '<path d="M9 6l6 6-6 6"/>'
      }[shape]}</svg>`;
      return holder;
    }
    function badge(text, tone, shape) {
      const node = element('span', null, 'badge rk-' + tone);
      return add(node, shape && icon(shape), text);
    }
    function button(text, className, action) {
      const node = element('button', text, className);
      node.type = 'button';
      if (action) node.addEventListener('click', () => action(node));
      return node;
    }
    function link(text, href, className = 'link') {
      const node = element('a', text, className);
      node.href = href;
      node.target = '_blank';
      node.rel = 'noopener noreferrer';
      return node;
    }
    function field(label, value, { hint, type = 'text', ...rest } = {}) {
      const id = 'rk-' + ++serial;
      const node = element('div', null, 'rk-field');
      const name = element('label', label);
      name.htmlFor = id;
      const input = Object.assign(element('input'), { id, type, ...rest });
      input.value = value ?? '';
      const error = element('p', null, 'rk-error');
      error.id = id + '-error';
      error.hidden = true;
      const help = hint && element('small', hint);
      if (help) help.id = id + '-hint';
      input.setAttribute('aria-describedby', [help && help.id, error.id].filter(Boolean).join(' '));
      const complain = text => {
        error.textContent = text || '';
        error.hidden = !text;
        if (text) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
      };
      input.addEventListener('input', () => complain(''));
      add(node, name, input, help, error);
      return { node, input, complain, get value() { return input.value.trim(); } };
    }
    function choice(type, label, name, checked = false) {
      const node = element('label', null, 'rk-tick');
      const input = Object.assign(element('input'), { type, name, checked });
      return { node: add(node, input, element('span', label)), input };
    }
    function select(label, options, value) {
      const id = 'rk-' + ++serial;
      const node = element('div', null, 'rk-field');
      const name = element('label', label);
      name.htmlFor = id;
      const input = element('select');
      input.id = id;
      for (const [key, text] of Object.entries(options)) input.append(new Option(text, key));
      if (value) input.value = value;
      return { node: add(node, name, input), input };
    }
    function group(title, ...children) {
      const node = element('fieldset');
      return add(node, element('legend', title), ...children);
    }
    function facts(rows) {
      const list = element('dl');
      for (const [name, ...values] of rows) add(list, add(element('div'), element('dt', name), add(element('dd'), ...values)));
      return list;
    }
    function done(text) {
      const node = element('p', null, 'rk-done');
      node.tabIndex = -1;
      return add(node, icon('tick'), element('strong', text));
    }
    function send(app, kind, className) {
      const text = message(kind, app);
      const go = link('', whatsapp(app.contactPhone, text), className);
      add(go, icon('chat'), 'Open in WhatsApp');
      return [element('p', 'Send this message to ' + phone(app.contactPhone) + ':'), element('p', text, 'rk-bubble'), add(element('div', null, 'rk-acts'), go)];
    }
    // Ask before something that cannot be taken back.
    function ask(question, yes, action) {
      const node = element('div', null, 'rk-ask');
      const go = button(yes, 'outline danger', action);
      const text = element('p', question);
      text.id = 'rk-' + ++serial;
      go.setAttribute('aria-describedby', text.id);
      node.hidden = true;
      let from = null;
      add(node, text, add(element('div', null, 'rk-acts'), go, button('Keep it', 'outline', () => { node.hidden = true; from?.focus(); })));
      return { node, open(opener) { from = opener; node.hidden = false; go.focus(); } };
    }

    // One change at a time per card: its buttons wait, and come back as they
    // were if it fails.
    async function save(card, node, busy, path, body) {
      const label = [...node.childNodes];
      const were = [...card.querySelectorAll('button')].map(b => [b, b.disabled]);
      notify('');
      for (const [b] of were) b.disabled = true;
      node.textContent = busy;
      try {
        return await call(path, body);
      } finally {
        for (const [b, off] of were) b.disabled = off;
        node.replaceChildren(...label);
      }
    }
    function failed(error, node) {
      const known = {
        stale: 'This shop was changed in another tab. Go back and open it again.',
        full: 'A campus near this shop already has 5 partners. Use the waiting list.',
        'listing taken': 'Another partner already has that shop from our list.',
        'end date passed': 'The end date has passed. Set a new one under Period first.',
        'too many photos': 'The page already has 5 photos. Save any you removed, then try again.',
        'photos not available': "Photos aren't available right now. Try again later."
      };
      notify(known[error.detail] || (error.status === 404 ? 'That was already handled. The list has been loaded again.' : "Couldn't save. Try again."), true);
      if (error.status === 404) load();
      else node?.focus({ preventScroll: true });
    }

    // --- loading ---
    async function fetchJson(path) {
      const response = await fetch(path, { credentials: 'same-origin' });
      if (!response.ok) throw new Error(response.statusText);
      return response.json();
    }
    async function load() {
      const mine = ++run;
      unsaved = false;
      tabCount.textContent = '(…)';
      if (panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
      const rows = element('div', null, 'rk-loading');
      const text = element('p', 'Loading…', 'sr-only');
      panel.replaceChildren(add(rows, text, element('i'), element('i'), element('i')));
      try {
        const [applications, partners, shops, campuses] = await Promise.all([
          call('applications'), call('partners'), fetchJson('/data/shops.json'), fetchJson('/data/campuses.json')]);
        if (mine !== run) return;
        data = { ...applications, partners, shops: shops.shops, campuses: campuses.campuses };
        show(view === 'partners' ? 'partners' : 'applications');
      } catch (error) {
        if (mine !== run) return;
        data = null;
        tabCount.textContent = '';
        if (error.status === 503) {
          panel.replaceChildren(element('p', 'Rakan is not set up yet.', 'card notice'));
          return;
        }
        panel.replaceChildren(add(element('div', "Couldn't load.", 'notice'), button('Try again', 'link', load)));
      }
    }
    async function refreshPartners() {
      const partners = await call('partners');
      if (data) data.partners = partners;
    }
    function count(pop) {
      tabCount.textContent = '(' + fresh() + ')';
      const node = panel.querySelector('.rk-count');
      if (!node) return;
      node.textContent = fresh();
      node.classList.toggle('pop', !!pop);
    }

    // --- the two lists ---
    function show(name, focus) {
      const from = view;
      view = name;
      unsaved = false;
      const head = element('div', null, 'rk-switch');
      head.setAttribute('role', 'group');
      head.setAttribute('aria-label', 'Rakan lists');
      head.dataset.on = from;
      for (const [key, text] of [['applications', 'Applications'], ['partners', 'Partners']]) {
        const node = button(text, '', () => { if (view !== key) show(key, true); });
        node.setAttribute('aria-pressed', key === name);
        if (key === 'applications') add(node, ' ', element('span', fresh(), 'rk-count'));
        head.append(node);
      }
      const body = element('div', null, 'rk-body');
      add(body, ...(name === 'partners' ? partnerList() : applicationList()));
      panel.replaceChildren(head, body);
      count();
      requestAnimationFrame(() => { head.dataset.on = name; });
      if (focus) head.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    }

    // --- applications ---
    function applicationList() {
      const waiting = [...data.waiting].sort((a, b) => (b.status === 'new') - (a.status === 'new'));
      const out = [];
      if (!waiting.length) {
        const card = element('section', null, 'card rk-empty');
        const mascot = Object.assign(element('img'), { src: '/assets/brand/siswa-mascot-still.webp', alt: '', width: 110, height: 110 });
        const page = link('Open the Jadi Rakan page', '/jadi-rakan.html');
        out.push(add(card, mascot, element('h3', 'No applications waiting'),
          element('p', 'New ones appear here when a shop sends the form on the Jadi Rakan page. The site does not alert you, so check every few days.'), page));
      }
      const cards = waiting.map((app, index) => applicationCard(app, index === 0));
      for (const card of cards) {
        card.toggle.addEventListener('click', () => {
          const opening = card.body.hidden;
          for (const other of cards) other.open(other === card && opening);
        });
      }
      out.push(...cards.map(card => card.node));
      if (data.rejected.length) out.push(rejectedList());
      return out;
    }

    const STATUS = { new: ['Waiting', 'wait', 'clock'], info: ['Asked for more', 'plain'], waitlist: ['Waiting list', 'plain'], rejected: ['Rejected', 'no'] };

    function applicationCard(app, opened) {
      const node = element('article', null, 'card rk-app');
      const body = element('div', null, 'rk-inside');
      body.id = 'rk-' + ++serial;
      const toggle = button(app.shopName, 'rk-toggle');
      toggle.setAttribute('aria-controls', body.id);
      const state = element('span');
      const open = on => { body.hidden = !on; toggle.setAttribute('aria-expanded', on); };
      open(opened);
      const meta = add(element('p', null, 'rk-meta'), 'Sent ', timestamp(app.createdAt), `. ${app.area}.`);
      add(node, add(element('header', null, 'rk-head'), add(element('h3'), toggle), state), meta, body);
      const draw = () => state.replaceChildren(badge(...STATUS[app.status]));

      const spot = field('Position on the map', '', { hint: 'In Google Maps, right-click the shop and tap the numbers to copy them. A full Google Maps link works too.', placeholder: '3.1276, 101.7374', autocomplete: 'off' });
      const known = position(app.address);
      if (known) spot.input.value = `${known.lat}, ${known.lon}`;
      const where = element('p', null, 'rk-where');
      const ssm = choice('checkbox', 'SSM checked', '');
      const address = choice('checkbox', 'Address confirmed', '');
      const listed = element('div');
      const listedName = 'rk-listed-' + ++serial;
      const approve = button('Approve', 'primary', approveIt);
      const why = element('p', null, 'quiet');
      why.id = 'rk-' + ++serial;
      approve.setAttribute('aria-describedby', why.id);
      let picked; // the listing the owner chose; undefined until then

      function suggest() {
        const place = position(spot.value);
        const taken = data.partners.map(p => p.shopId).filter(Boolean);
        const found = similar(app.shopName, place, data.shops, taken);
        listed.replaceChildren();
        if (!found.length) { picked = undefined; return; }
        if (picked && !found.some(s => s.shop.id === picked)) picked = undefined;
        const chosen = picked !== undefined ? picked : found[0].same && place ? found[0].shop.id : null;
        const options = found.map(s => {
          const option = choice('radio', `Yes, ${s.shop.name}, ${s.km == null ? s.shop.city || s.shop.state : distance(s.km) + ' away'}`, listedName, chosen === s.shop.id);
          option.input.value = s.shop.id;
          return option;
        });
        const none = choice('radio', 'No, it is a new shop', listedName, chosen === null);
        listed.append(group('Is this shop already in our list?', ...options.map(o => o.node), none.node));
      }
      function wake() {
        const place = position(spot.value);
        const spots = place && room(place, data.partners, data.campuses);
        where.textContent = !place ? (spot.value ? 'No position found in that. Copy the two numbers from Google Maps.' : '')
          : `${distance(spots.km)} from ${spots.nearest.name}. ${spots.km <= NEAR_KM ? `${spots.used} of ${MOST} partner places used.` : 'Outside our area for now.'}`;
        const left = [!ssm.input.checked && 'tick the SSM check', !address.input.checked && 'tick the address check', !place && 'add the position'].filter(Boolean);
        const full = spots && spots.full;
        const ready = !left.length && !full;
        if (ready && approve.disabled) approve.classList.add('wake');
        if (!ready) approve.classList.remove('wake');
        approve.disabled = !ready;
        why.textContent = full ? `${full.name} already has ${MOST} partners within ${NEAR_KM} km. Use the waiting list.`
          : left.length ? `To approve: ${left.join(', ')}.` : 'Approving does not publish anything.';
      }
      listed.addEventListener('change', event => { picked = event.target.value === 'on' ? null : event.target.value; });
      spot.input.addEventListener('input', () => { suggest(); wake(); });
      for (const tick of [ssm, address]) tick.input.addEventListener('change', wake);

      function decide(focus) {
        draw();
        const reason = select('Reason. The message for the shop says this in Malay.', REASONS);
        const reject = ask('Reject this application?', 'Reject application', b => setStatus(b, 'rejected', reason.input.value));
        reject.node.firstChild.after(reason.node);
        const acts = add(element('div', null, 'rk-acts'), approve,
          button('Ask for more', 'outline', b => setStatus(b, 'info')),
          button('Waiting list', 'outline', b => setStatus(b, 'waitlist')),
          button('Reject', 'outline danger', b => reject.open(b)));
        body.replaceChildren();
        add(body,
          app.repeat && element('p', 'This phone or SSM number is also in another application or belongs to a partner.', 'rk-note'),
          facts([
            ['Address', element('span', app.address), link('Open map', mapUrl(app.address))],
            ['SSM number', element('span', app.ssm)],
            ['Contact', element('span', `${app.contactName}, ${phone(app.contactPhone)}`)],
            ['Services', element('span', app.services.map(key => SERVICES[key] || key).join(', '))]]),
          group('Checks you made', ssm.node, address.node), spot.node, where, listed, acts, why, reject.node);
        suggest();
        wake();
        if (focus) toggle.focus({ preventScroll: true });
      }

      async function setStatus(b, status, reason) {
        const before = { status: app.status, reason: app.reason };
        try {
          await save(node, b, 'Saving…', 'applications/' + at(app.id, 'status'), reason ? { status, reason } : { status });
        } catch (error) { return failed(error, b); }
        app.status = status;
        app.reason = reason || null;
        logged();
        if (!data) return;
        const keep = list => list.filter(item => item !== app);
        data.waiting = status === 'rejected' ? keep(data.waiting) : [...keep(data.waiting), app];
        data.rejected = status === 'rejected' ? [app, ...keep(data.rejected)] : keep(data.rejected);
        count(true);
        draw();
        const said = done({ info: 'Marked as asked for more.', waitlist: 'Moved to the waiting list.', rejected: 'Application rejected.' }[status] || 'Undone.');
        const undo = button('Undo', 'link', async u => {
          try {
            await save(node, u, 'Undoing…', 'applications/' + at(app.id, 'status'), before.reason ? before : { status: before.status });
          } catch (error) { return failed(error, u); }
          Object.assign(app, before);
          logged();
          if (!data) return;
          data.waiting = before.status === 'rejected' ? keep(data.waiting) : [...keep(data.waiting), app];
          data.rejected = before.status === 'rejected' ? [app, ...keep(data.rejected)] : keep(data.rejected);
          count(true);
          decide(true);
        });
        body.replaceChildren(add(element('div', null, 'rk-line'), said, undo), ...send(app, reason || status, 'outline'));
        said.focus({ preventScroll: true });
      }

      async function approveIt() {
        const chosen = listed.querySelector('input:checked');
        const shopId = chosen && chosen.value !== 'on' ? chosen.value : null;
        let made;
        try {
          made = await save(node, approve, 'Approving…', 'applications/' + at(app.id, 'approve'), { ssmChecked: true, addressChecked: true, shopId, ...position(spot.value) });
        } catch (error) { return failed(error, approve); }
        logged();
        if (!data) return;
        data.waiting = data.waiting.filter(item => item !== app);
        count(true);
        state.replaceChildren(badge('Not published', 'plain'));
        const said = done('Approved. Students cannot see it yet.');
        body.replaceChildren(said, ...send(app, 'approved', 'primary'));
        body.lastChild.append(button('Fill in the shop page', 'outline', async b => {
          b.disabled = true;
          try {
            await refreshPartners();
            const partner = data.partners.find(p => p.id === made.id);
            if (partner) partnerPage(partner);
          } catch (error) { b.disabled = false; failed(error, b); }
        }));
        said.focus({ preventScroll: true });
        refreshPartners().catch(() => {});
      }

      decide();
      return { node, toggle, body, open };
    }

    function rejectedList() {
      const box = element('details', null, 'card rk-rejected');
      add(box, element('summary', `Rejected (${data.rejected.length})`), element('p', 'Deleted automatically after 90 days, or 12 months when outside our area.', 'quiet'));
      for (const app of data.rejected) {
        const row = element('div', null, 'rk-row');
        const sure = ask(`Delete ${app.shopName} for good?`, 'Delete', async b => {
          try { await save(row, b, 'Deleting…', 'applications/' + at(app.id, 'delete'), {}); } catch (error) { return failed(error, b); }
          logged();
          if (!data) return;
          data.rejected = data.rejected.filter(item => item !== app);
          show('applications', true);
          notify('Application deleted.');
        });
        const back = button('Put back', 'link', async b => {
          try { await save(row, b, 'Saving…', 'applications/' + at(app.id, 'status'), { status: 'new' }); } catch (error) { return failed(error, b); }
          logged();
          if (!data) return;
          Object.assign(app, { status: 'new', reason: null });
          data.rejected = data.rejected.filter(item => item !== app);
          data.waiting.push(app);
          show('applications', true);
          notify('Application put back.');
        });
        add(row, add(element('div'), element('strong', app.shopName), element('small', `${REASONS[app.reason] || 'Rejected'}, ${app.area}`)),
          add(element('div', null, 'rk-acts'), back, button('Delete', 'link danger', b => sure.open(b))), sure.node);
        box.append(row);
      }
      return box;
    }

    // --- partners ---
    const shopName = p => p.draft.name || p.live?.name || 'No name yet';
    const STATES = { live: ['Live', 'live', 'tick'], draft: ['Not published', 'plain'], stopped: ['Off, date passed', 'no'], ended: ['Ended', 'plain'] };
    const list = keys => keys.map(key => MISSING[key] || key).join(', ');
    function period(p) {
      if (p.state === 'ended') return 'Ended ' + day(p.endedOn);
      if (p.endsOn) return `${p.plan === 'paid' ? 'Paid' : 'Free'} until ${day(p.endsOn)}`;
      return 'Free for 3 months from the day you publish';
    }

    function partnerList() {
      const card = element('section', null, 'card rk-partners');
      if (!data.partners.length) card.append(element('p', 'No partners yet. Approve an application, or add a shop yourself.', 'notice'));
      for (const p of data.partners) {
        const row = button('', 'rk-open', () => partnerPage(p));
        const priced = p.live?.pricesOn;
        const sub = p.state === 'draft' ? (p.missing.length ? 'Still needed: ' + list(p.missing) : 'Ready to publish')
          : period(p) + (p.state === 'live' && priced && monthsAgo(priced) >= 3 ? '. Ask if the prices are still right' : '') + (p.live && p.changed ? '. Has changes not published' : '');
        add(row, add(element('span', null, 'rk-names'), element('strong', shopName(p)), element('small', sub)), badge(...STATES[p.state]), icon('next'));
        card.append(row);
      }
      card.append(add(element('div', null, 'rk-acts'), button('Add a shop yourself', 'outline', newPartner)));
      return [card];
    }

    function page(title, ...children) {
      const head = element('h2', title, 'rk-title');
      head.tabIndex = -1;
      const back = button('Back to partners', 'link rk-back', b => { if (unsaved) leave.open(b); else show('partners', true); });
      const leave = ask('Leave without saving your changes?', 'Leave', () => show('partners', true));
      leave.node.querySelector('.outline:last-child').textContent = 'Stay';
      const body = element('div', null, 'rk-body');
      add(body, back, leave.node, head, ...children);
      panel.replaceChildren(body);
      head.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start' });
    }

    // Contact, SSM, address, position, listing and notes: never on the card.
    function privateFields(p) {
      const f = {
        contactName: field('Contact name', p.contactName, { maxLength: 80 }),
        contactPhone: field('Contact WhatsApp number', p.contactPhone && phone(p.contactPhone), { type: 'tel', maxLength: 30, placeholder: '012-345 6789' }),
        ssm: field('SSM number', p.ssm, { maxLength: 40 }),
        address: field('Address', p.address, { maxLength: 300 }),
        spot: field('Position on the map', p.lat && `${p.lat}, ${p.lon}`, { placeholder: '3.1276, 101.7374', hint: 'Copy the two numbers from Google Maps.' }),
        notes: field('Your notes', p.notes, { maxLength: 500 })
      };
      const taken = data.partners.filter(other => other.id !== p.id).map(other => other.shopId);
      const shops = data.shops.filter(shop => !taken.includes(shop.id)).sort((a, b) => a.name.localeCompare(b.name));
      const listing = select('Same shop in our list', { '': 'Not in our list', ...Object.fromEntries(shops.map(s => [s.id, `${s.name}, ${s.city || s.state}`])) }, p.shopId || '');
      const nodes = [f.contactName.node, f.contactPhone.node, f.ssm.node, f.address.node, f.spot.node, listing.node, f.notes.node];
      function read() {
        const place = position(f.spot.value);
        const bad = [
          [f.contactName, !f.contactName.value && 'Enter a name.'],
          [f.contactPhone, !phoneOk(f.contactPhone.value) && 'Enter a Malaysian phone number.'],
          [f.ssm, (f.ssm.value.match(/\d/g) || []).length < 5 && 'Enter the SSM number.'],
          [f.address, !f.address.value && 'Enter the address.'],
          [f.spot, !place && 'Copy the two numbers from Google Maps.']].filter(([, text]) => text);
        for (const [box, text] of bad) box.complain(text);
        if (bad.length) { bad[0][0].input.focus(); return null; }
        return { contactName: f.contactName.value, contactPhone: f.contactPhone.value, ssm: f.ssm.value, address: f.address.value, ...place, shopId: listing.input.value || null, notes: f.notes.value };
      }
      return { nodes, read };
    }

    function newPartner() {
      const form = privateFields({});
      const card = element('section', null, 'card');
      const ssm = choice('checkbox', 'SSM checked', '');
      const address = choice('checkbox', 'Address confirmed', '');
      const agreed = field('Date the shop agreed to the partner conditions', today(), { type: 'date', max: today() });
      const go = button('Add this shop', 'primary', async b => {
        const details = form.read();
        if (!details) return;
        if (!agreed.value) { agreed.complain('Choose the date.'); agreed.input.focus(); return; }
        try {
          const made = await save(card, b, 'Adding…', 'partners', { ...details, ssmChecked: true, addressChecked: true, agreedOn: agreed.value });
          logged();
          unsaved = false;
          await refreshPartners();
          partnerPage(data.partners.find(p => p.id === made.id));
          notify('Shop added. It is not published yet.');
        } catch (error) { failed(error, b); }
      });
      const wake = () => { go.disabled = !(ssm.input.checked && address.input.checked); };
      wake();
      card.addEventListener('change', wake);
      card.addEventListener('input', () => { unsaved = true; });
      add(card, element('p', NEVER_SHOWN, 'quiet'), ...form.nodes, group('Checks you made', ssm.node, address.node), agreed.node, add(element('div', null, 'rk-acts'), go), element('p', 'Tick both checks to add the shop.', 'quiet'));
      page('Add a shop', card);
    }

    async function reopen(id, text) {
      logged();
      await refreshPartners();
      const p = data?.partners.find(item => item.id === id);
      if (p) partnerPage(p);
      notify(text);
    }

    function partnerPage(p) {
      unsaved = false;
      page(shopName(p), statusCard(p), cardForm(p), periodCard(p), detailsCard(p), endCard(p));
    }

    let publishState = () => {};
    function statusCard(p) {
      const card = element('section', null, 'card');
      const publish = button(p.live ? 'Publish changes' : 'Publish', 'primary', async b => {
        try { await save(card, b, 'Publishing…', 'partners/' + at(p.id, 'publish'), { rev: p.rev }); } catch (error) {
          if (error.detail?.missing) return notify('Still needed: ' + list(error.detail.missing) + '.', true);
          return failed(error, b);
        }
        await reopen(p.id, 'Published.').catch(load);
      });
      const why = element('p', null, 'quiet');
      why.id = 'rk-' + ++serial;
      publish.setAttribute('aria-describedby', why.id);
      publishState = () => {
        const nothing = p.state === 'live' && !p.changed;
        publish.hidden = nothing;
        publish.disabled = unsaved || p.missing.length > 0;
        why.textContent = unsaved ? 'Save the shop card first.' : p.missing.length ? 'To publish, add: ' + list(p.missing) + '.'
          : nothing ? '' : p.live ? 'Students see the old version until you publish.' : 'Show the card to the shop before you publish.';
        why.hidden = !why.textContent;
      };
      publishState();
      const totals = (name, t) => [name, `${t.open} opened, ${t.whatsapp} WhatsApp, ${t.directions} directions, ${t.phone} calls, ${t.code} code views`];
      const last = p.taps.lastMonth;
      const [y, m] = today().split('-').map(Number);
      const month = new Intl.DateTimeFormat('ms-MY', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 2, 1)));
      const report = `Hai, ini laporan ${month} untuk ${shopName(p)} di SiswaSpecs. Kad dibuka: ${last.open}. WhatsApp: ${last.whatsapp}. Arah: ${last.directions}. Telefon: ${last.phone}. Kod dilihat: ${last.code}. Ini jumlah tekanan sahaja, kami tidak tahu siapa yang menekan.`;
      add(card, add(element('header', null, 'rk-head'), element('h3', period(p)), badge(...STATES[p.state])),
        p.startsOn && facts([totals('This month', p.taps.thisMonth), totals('Last month', last)]),
        add(element('div', null, 'rk-acts'), publish, p.startsOn && p.state !== 'ended' && link("Send last month's report", whatsapp(p.contactPhone, report), 'outline')), why);
      return card;
    }

    function cardForm(p) {
      const c = p.draft;
      const card = element('section', null, 'card');
      const name = field('Shop name', c.name, { maxLength: 80 });
      const place = field('Area', c.place, { maxLength: 80, hint: 'Shown under the name, for example: Cheras, Kuala Lumpur' });
      const ring = field('Phone number to call', c.phone && phone(c.phone), { type: 'tel', maxLength: 30, hint: 'Leave empty to show no call button.' });
      const chat = field('WhatsApp number on the card', c.whatsapp && phone(c.whatsapp), { type: 'tel', maxLength: 30, hint: 'Students see this one. Ask the shop if it should differ from the contact number.' });

      const days = week(c.hours).map((d, i) => {
        const row = element('div', null, 'rk-day');
        const open = choice('checkbox', DAY_NAMES[i], '', d.open);
        const from = Object.assign(element('input'), { type: 'time', value: d.from, disabled: !d.open });
        const to = Object.assign(element('input'), { type: 'time', value: d.to, disabled: !d.open });
        from.setAttribute('aria-label', DAY_NAMES[i] + ' opens');
        to.setAttribute('aria-label', DAY_NAMES[i] + ' closes');
        open.input.addEventListener('change', () => { from.disabled = to.disabled = !open.input.checked; });
        return { node: add(row, open.node, from, to), from, to, read: () => ({ open: open.input.checked, from: from.value, to: to.value }) };
      });
      const hoursError = element('p', null, 'rk-error');
      hoursError.hidden = true;

      const priced = new Map(c.services.map(s => [s.key, s.priceRm]));
      const services = [...priced.keys(), ...Object.keys(SERVICES).filter(key => !priced.has(key))].map(key => {
        const row = element('div', null, 'rk-price');
        const tick = choice('checkbox', SERVICES[key] || key, '', priced.has(key));
        const price = Object.assign(element('input'), { type: 'text', inputMode: 'numeric', maxLength: 4, placeholder: 'By quote', value: priced.get(key) ?? '', disabled: !priced.has(key) });
        price.setAttribute('aria-label', `${SERVICES[key] || key}, price from, RM`);
        tick.input.addEventListener('change', () => { price.disabled = !tick.input.checked; });
        price.addEventListener('input', () => { price.value = price.value.replace(/\D/g, ''); });
        return { node: add(row, tick.node, add(element('span', null, 'rk-rm'), element('span', 'RM'), price)), key, tick: tick.input, price };
      });
      const servicesError = element('p', null, 'rk-error');
      servicesError.hidden = true;
      const pricesOn = field('Date the shop confirmed these prices', c.pricesOn, { type: 'date', max: today() });

      const offer = field('Offer in Malay', c.offer?.ms, { maxLength: 80, placeholder: '10% diskaun upah servis' });
      const offerEn = field('Offer in English', c.offer?.en, { maxLength: 80, hint: 'Leave empty to show the Malay one.' });
      const code = field('Code', c.offer?.code, { maxLength: 12, hint: '3 to 12 capital letters and numbers.', placeholder: 'UPTM10' });
      code.input.addEventListener('input', () => { code.input.value = code.input.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });

      // Photos: adding one saves it at once; order, labels and removals wait for Save.
      let photos = c.photos.map(photo => ({ ...photo }));
      const strip = element('ul', null, 'rk-photos');
      const changed = () => { unsaved = true; publishState(); };
      function drawPhotos() {
        strip.replaceChildren(...photos.map((photo, index) => {
          const item = element('li');
          const src = p.photoUrls[photo.id]?.card;
          const image = src ? Object.assign(element('img'), { src, alt: LABELS[photo.label] }) : element('p', 'No preview', 'quiet');
          const label = element('select');
          label.setAttribute('aria-label', `What photo ${index + 1} shows`);
          for (const [key, text] of Object.entries(LABELS)) label.append(new Option(text, key));
          label.value = photo.label;
          label.addEventListener('change', () => { photo.label = label.value; changed(); });
          const cover = index === 0 ? element('span', 'Main photo', 'rk-cover')
            : button('Make main', 'link', () => { photos = [photo, ...photos.filter(x => x !== photo)]; changed(); drawPhotos(); strip.querySelector('select').focus(); });
          const remove = button('Remove', 'link danger', () => { photos = photos.filter(x => x !== photo); changed(); drawPhotos(); (strip.querySelector('select') || file).focus(); });
          return add(item, image, label, add(element('div', null, 'rk-acts'), cover, remove));
        }));
        adding.hidden = photos.length >= 5;
      }
      const kind = select('What the new photo shows', LABELS);
      const file = Object.assign(element('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp', id: 'rk-' + ++serial });
      const fileLabel = element('label', 'Add a photo');
      fileLabel.htmlFor = file.id;
      const adding = add(element('div', null, 'rk-pair'), kind.node, add(element('div', null, 'rk-field'), fileLabel, file));
      const photoNote = element('p', null, 'quiet');
      photoNote.setAttribute('role', 'status');
      file.addEventListener('change', async () => {
        if (!file.files[0]) return;
        photoNote.textContent = 'Adding photo…';
        file.disabled = saveButton.disabled = true;
        try {
          const { out } = await window.ReviewPhoto.shrink(file.files[0]).catch(() => { throw Object.assign(new Error(), { status: 422 }); });
          const label = kind.input.value;
          const made = await call(`partners/${at(p.id, 'photos')}?label=${label}`, out);
          p.rev = made.rev;
          p.draft.photos.push({ id: made.id, label });
          p.changed = true;
          photos.push({ id: made.id, label });
          logged();
          await refreshPartners().then(() => {
            const newer = data?.partners.find(x => x.id === p.id);
            if (newer) p.photoUrls = newer.photoUrls;
          }, () => {});
          photoNote.textContent = 'Photo added.';
          drawPhotos();
        } catch (error) {
          photoNote.textContent = '';
          if (error.status === 422) notify("That photo can't be read. Choose a JPG, PNG or WebP photo.", true);
          else failed(error);
        }
        file.value = '';
        file.disabled = saveButton.disabled = false;
        publishState();
      });

      function read() {
        const bad = [];
        const complain = (box, text) => { box.complain(text); bad.push(box.input); };
        for (const box of [ring, chat]) if (box.value && !phoneOk(box.value)) complain(box, 'Enter a Malaysian phone number.');
        const wrong = days.find(d => { const v = d.read(); return v.open && !(v.from && v.to && v.to > v.from); });
        hoursError.textContent = wrong ? 'Closing time must be after opening time, on the same day.' : '';
        hoursError.hidden = !wrong;
        if (wrong) bad.push(wrong.from);
        const chosen = services.filter(s => s.tick.checked);
        const zero = chosen.find(s => s.price.value && Number(s.price.value) < 1);
        servicesError.textContent = chosen.length > 6 ? 'Choose at most 6 services.' : zero ? 'A price starts at RM1. Leave it empty for By quote.' : '';
        servicesError.hidden = !servicesError.textContent;
        if (chosen.length > 6) bad.push(chosen[6].tick);
        else if (zero) bad.push(zero.price);
        const hasOffer = offer.value || offerEn.value || code.value;
        if (hasOffer && !offer.value) complain(offer, 'Enter the offer in Malay.');
        if (hasOffer && !/^[A-Z0-9]{3,12}$/.test(code.value)) complain(code, 'Enter a code of 3 to 12 letters and numbers.');
        if (bad.length) { bad[0].focus(); return null; }
        const prices = chosen.some(s => s.price.value);
        return {
          name: name.value || null, place: place.value || null, hours: hoursFrom(days.map(d => d.read())),
          phone: ring.value || null, whatsapp: chat.value || null,
          services: chosen.map(s => ({ key: s.key, priceRm: s.price.value ? Number(s.price.value) : null })),
          pricesOn: prices && pricesOn.value || null,
          offer: hasOffer ? { ms: offer.value, en: offerEn.value || null, code: code.value } : null,
          photos: photos.map(({ id, label }) => ({ id, label }))
        };
      }
      const saveButton = button('Save shop card', 'outline', async b => {
        const content = read();
        if (!content) return;
        try { await save(card, b, 'Saving…', 'partners/' + at(p.id, 'draft'), { rev: p.rev, content }); } catch (error) { return failed(error, b); }
        await reopen(p.id, 'Shop card saved.').catch(load);
      });
      for (const kindOf of ['input', 'change']) card.addEventListener(kindOf, event => { if (event.target !== file && event.target !== kind.input) changed(); });
      drawPhotos();
      add(card, element('h3', 'Shop card'), element('p', 'What students see. Saving does not publish.', 'quiet'),
        add(element('div', null, 'rk-pair'), name.node, place.node), add(element('div', null, 'rk-pair'), chat.node, ring.node),
        group('Opening hours', ...days.map(d => d.node), hoursError),
        group('Services and prices, up to 6', element('p', 'The starting price for labour only. Students are told parts are not included. Leave it empty for “By quote”.', 'quiet'), ...services.map(s => s.node), servicesError),
        pricesOn.node,
        group('Student offer', offer.node, offerEn.node, code.node),
        group('Photos, up to 5', element('p', 'The main photo should show the shop sign. Avoid faces, screens with personal data and price posters.', 'quiet'), strip, adding, photoNote),
        add(element('div', null, 'rk-acts'), saveButton));
      return card;
    }

    function periodCard(p) {
      const card = element('section', null, 'card');
      const plan = select('Plan', { trial: 'Free', paid: 'Paid' }, p.plan);
      const amount = field('Amount paid, RM', p.amountRm, { inputMode: 'numeric', maxLength: 4 });
      const paidOn = field('Paid on', p.paidOn, { type: 'date', max: today() });
      const ends = field('Last day', p.endsOn, { type: 'date' });
      const paid = add(element('div', null, 'rk-pair'), amount.node, paidOn.node);
      const draw = () => { paid.hidden = plan.input.value !== 'paid'; };
      plan.input.addEventListener('change', draw);
      draw();
      const go = button('Save period', 'outline', async b => {
        const isPaid = plan.input.value === 'paid';
        const bad = [[ends, !ends.value && 'Choose the last day.'], [amount, isPaid && !(Number(amount.value) >= 1) && 'Enter the amount.'], [paidOn, isPaid && !paidOn.value && 'Choose the date.']].filter(([, text]) => text);
        for (const [box, text] of bad) box.complain(text);
        if (bad.length) return bad[0][0].input.focus();
        try {
          await save(card, b, 'Saving…', 'partners/' + at(p.id, 'term'), { plan: plan.input.value, endsOn: ends.value, ...(isPaid && { amountRm: Number(amount.value), paidOn: paidOn.value }) });
        } catch (error) { return failed(error, b); }
        await after(p, 'Period saved.');
      });
      return add(card, element('h3', 'Period'), element('p', 'RM30 a month or RM300 a year. The card stays up 7 days after the last day.', 'quiet'), plan.node, paid, ends.node, add(element('div', null, 'rk-acts'), go));
    }

    // Saved beside an unsaved shop card: keep what is being typed there.
    async function after(p, text) {
      if (!unsaved) return reopen(p.id, text).catch(load);
      logged();
      notify(text);
    }

    function detailsCard(p) {
      const card = element('section', null, 'card');
      const form = privateFields(p);
      const go = button('Save details', 'outline', async b => {
        const details = form.read();
        if (!details) return;
        try { await save(card, b, 'Saving…', 'partners/' + at(p.id, 'details'), details); } catch (error) { return failed(error, b); }
        await after(p, 'Details saved.');
      });
      return add(card, element('h3', 'Private details'), element('p', `${NEVER_SHOWN} Agreed ${day(p.agreedOn)}, SSM checked ${day(p.ssmCheckedOn)}, address checked ${day(p.addressCheckedOn)}.`, 'quiet'), ...form.nodes, add(element('div', null, 'rk-acts'), go));
    }

    function endCard(p) {
      const card = element('section', null, 'card');
      const acts = element('div', null, 'rk-acts');
      const offer = (label, question, yes, path, text) => {
        const sure = ask(question, yes, async b => {
          try { await save(card, b, 'Saving…', 'partners/' + at(p.id, path), {}); } catch (error) { return failed(error, b); }
          if (path !== 'delete') return reopen(p.id, text).catch(load);
          logged();
          await refreshPartners().catch(() => {});
          show('partners', true);
          notify(text);
        });
        acts.append(button(label, 'outline danger', b => sure.open(b)));
        return sure.node;
      };
      const asks = [];
      if (p.live) asks.push(offer('Take off the site', 'Hide the card from students? The dates stay the same.', 'Take off the site', 'hide', 'Taken off the site.'));
      if (p.state === 'ended') asks.push(offer('Delete everything', 'Delete this shop, its photos and its details for good?', 'Delete everything', 'delete', 'Shop deleted.'));
      else asks.push(offer('End partnership', 'End this partnership? The card goes. The free listing stays. Details are kept for 12 months.', 'End partnership', 'end', 'Partnership ended.'));
      return add(card, element('h3', 'Stop'), acts, ...asks);
    }

    addEventListener('beforeunload', event => { if (unsaved) event.preventDefault(); });

    return {
      load,
      clear() { run++; data = null; unsaved = false; view = 'applications'; tabCount.textContent = ''; panel.replaceChildren(); }
    };
  }

  window.RakanAdmin = { start, week, hoursFrom, position, mapUrl, similar, room, message, whatsapp, phone };
})();
