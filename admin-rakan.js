/* Admin page, partner shops. On Today: new applications from the Jadi Rakan
   form and what shops changed or asked for. On Shops: the shops, one shop in
   its tabs, and the applications on hold or rejected (design: docs/superpowers/specs/2026-12-24-rakan-accounts-design.md).
   admin.js signs in, sends requests and hands this file its helpers. The SSM
   certificate is in admin-ssm.js and the branches in admin-branches.js, which
   get their helpers from here. What a
   shop typed is always put on the page as text. The API checks everything
   again; the checks here only save a trip. */
(() => {
  'use strict';

  // ------------------------------------------------------------ rules ---
  const { week, hoursFrom, phone, phoneOk, digits, apart, loginLink, today } = window.RakanCommon;
  const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const SERVICES = {
    'windows': 'Format and install Windows', 'ssd': 'Install SSD', 'ram': 'Add RAM', 'battery': 'Replace battery',
    'screen': 'Replace screen', 'keyboard': 'Replace keyboard', 'cleaning': 'Clean, change thermal paste',
    'data': 'Recover data', 'used-check': 'Check a used laptop', 'software': 'Software help'
  };
  const LABELS = { front: 'Shop front', counter: 'Counter', service: 'Service area', laptops: 'Laptops', parts: 'Parts', other: 'Other' };
  const AWAY = ['service', 'laptops', 'parts', 'other']; // what a shop without premises can photograph
  const WAYS = { visit: "Goes to the student's place", campus: 'Meets on campus', post: 'Takes laptops by post' };
  const REASONS = { area: 'Outside our area', ssm: 'SSM not confirmed', address: 'Address not confirmed', details: 'Details missing', branch: 'A branch of a partner' };
  const PARTS = { name: 'Shop name', place: 'Area', hours: 'Opening hours', whatsapp: 'WhatsApp number', services: 'Services', pricesOn: 'Date the prices were confirmed', photos: 'Photos', offer: 'Student offer' };
  const MISSING = { name: 'shop name', place: 'area', hours: 'opening hours', whatsapp: 'WhatsApp number', services: 'services', pricesOn: 'date the prices were confirmed', certificate: 'SSM certificate' };
  const PRICES_HIDE_MONTHS = 4; // then students see "Ask the shop", as in the API
  const NEAR_KM = 10;
  const MOST = 5;
  const NO_SHOP = 'No physical shop';
  const NEVER_SHOWN = 'Never shown to students.';

  // Coordinates, or a full Google Maps link that holds them. A short link
  // holds none, and following it is not something this page may do.
  function numbers(text) {
    const N = '(-?\\d{1,3}\\.\\d+)';
    const m = ['!3d' + N + '!4d' + N, '@' + N + ',' + N, '[?&](?:q|query|destination|ll)=' + N + '(?:,|%2C)' + N, '^\\s*\\(?' + N + '\\s*,\\s*' + N + '\\)?\\s*$']
      .map(rule => new RegExp(rule).exec(text || '')).find(Boolean);
    if (!m) return null;
    const lat = Number(m[1]);
    const lon = Number(m[2]);
    return { lat, lon };
  }
  const inMalaysia = (lat, lon) => lat >= 0.8 && lat <= 7.5 && lon >= 99.5 && lon <= 119.5;
  function position(text) {
    const at = numbers(text);
    return at && inMalaysia(at.lat, at.lon) ? at : null;
  }
  // Why position() finds nothing, in words, or null. found: there were two
  // numbers. swap: the same numbers the right way round.
  function wrongSpot(text) {
    if (position(text)) return null;
    if (!String(text || '').trim()) return { text: 'Choose the position on the map, or paste the two numbers.' };
    const at = numbers(text);
    if (!at) return { text: /goo\.gl\//.test(text) ? 'A short link does not hold the position. Open it in Google Maps, then copy the two numbers.' : 'No position found in that. Copy the two numbers from Google Maps, or choose on the map.' };
    if (inMalaysia(at.lon, at.lat)) return { text: 'The two numbers are in the wrong order.', found: true, swap: pair({ lat: at.lon, lon: at.lat }) };
    return { text: 'This spot is outside Malaysia. Copy the numbers again, or choose on the map.', found: true };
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

  const pair = at => [at.lat, at.lon].map(n => Number.isInteger(n) ? n.toFixed(1) : String(n)).join(', ');
  const pinUrl = at => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(pair(at));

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

  // Listed shops within 1 km of a new one, for the owner to compare.
  function nearby(name, at, shops, taken) {
    if (!at) return [];
    const mine = words(name);
    return shops.filter(shop => !taken.includes(shop.id))
      .map(shop => ({ shop, km: km(at, shop), same: [...words(shop.name)].some(word => mine.has(word)) }))
      .filter(s => s.km <= 1).sort((a, b) => b.same - a.same || a.km - b.km).slice(0, 4);
  }

  // The same count as the API: drafts and live partners that hold a place at a
  // campus. A shop does so within 10 km, one without premises where it goes.
  // Its branches count with it: one place at a campus, however many are near.
  // but: a branch to leave out.
  const holds = (p, campus, but) => (p.state === 'draft' || p.state === 'live')
    && (p.reach ? p.reach.campuses.includes(campus.id) : [p, ...liveOf(p, but)].some(place => km(place, campus) <= NEAR_KM));
  const liveOf = (p, but) => (p.branches || []).filter(b => b.live && b.id !== but).map(b => b.live);
  const holders = (campus, partners, self) => partners.filter(p => p.id !== self && holds(p, campus)).length;
  function room(at, partners, campuses, self) {
    const near = campuses.map(campus => ({ campus, km: km(at, campus), used: holders(campus, partners, self) }))
      .sort((a, b) => a.km - b.km);
    const full = near.find(c => c.km <= NEAR_KM && c.used >= MOST);
    return { nearest: near[0]?.campus ?? null, km: near[0]?.km ?? Infinity, used: near[0]?.used ?? 0, full: full ? full.campus : null };
  }
  // The same for a branch of p (b, or null for a new one) at a position. has:
  // the shop has its place at the nearest campus without it.
  function branchRoom(p, b, at, partners, campuses) {
    const has = campus => holds(p, campus, b ? b.id : null);
    const { nearest, km: far, used } = room(at, partners, campuses, p.id);
    const full = campuses.filter(campus => km(at, campus) <= NEAR_KM && !has(campus)).find(campus => holders(campus, partners, p.id) >= MOST);
    return { nearest, km: far, used: used + (nearest && has(nearest) ? 1 : 0), has: !!nearest && has(nearest), full: full || null };
  }
  // The same for the campuses a shop without premises chose.
  const seats = (ids, partners, campuses, self) => ids.map(id => campuses.find(campus => campus.id === id)).filter(Boolean)
    .map(campus => { const used = holders(campus, partners, self); return { campus, used, full: used >= MOST }; });

  // What a new login number does to the numbers on the card (the API's rule):
  // those that were the same go along. chat: the card's WhatsApp does.
  // Design: docs/specs/shop-number.md.
  function goesWith(p, next) {
    const { whatsapp: chat, phone: ring } = p.live || p.draft;
    const was = p.contactPhone;
    if (chat === was) return { chat: true, first: 'Login and card change.', rest: !ring ? '' : ring === was ? 'WhatsApp and Call use the new number.' : `The Call button keeps ${phone(ring)}.` };
    return { chat: false, first: ring === was ? 'Login and Call button change.' : 'Only the login changes.', rest: !chat ? 'The card has no WhatsApp number yet.' : chat === next ? 'The card already shows this number.' : `The card keeps ${phone(chat)}.` };
  }

  // app.card: the new number is on the card too. app.area: the branch it is
  // about. app.branchOf: the partner with the same SSM number.
  function message(kind, app) {
    const name = app.shopName;
    const goes = app.reach; // a shop without premises
    const again = 'Anda boleh hantar permohonan semula di siswaspecs.com/jadi-rakan.html.';
    return {
      approved: `Hai, permohonan ${name} untuk menjadi rakan SiswaSpecs sudah diluluskan. Tekan pautan ini untuk tetapkan kata laluan dan lengkapkan halaman kedai anda. Pautan sah selama 3 hari dan hanya boleh digunakan sekali: ${app.link}`,
      link: `Hai, ini pautan untuk menetapkan kata laluan halaman rakan ${name} di SiswaSpecs. Jika anda tidak memintanya, abaikan mesej ini. Pautan sah selama 3 hari dan hanya boleh digunakan sekali: ${app.link}`,
      number: `Hai, nombor WhatsApp untuk ${name} di SiswaSpecs sudah ditukar. Mulai sekarang, log masuk di siswaspecs.com/rakan dengan nombor ini. Kata laluan anda tetap sama.${app.card ? ' Kad anda juga guna nombor ini.' : ''}`,
      published: `Hai, halaman ${name} sudah kami semak dan kad anda kini dipaparkan di SiswaSpecs. Terima kasih. Anda boleh ubah ${goes ? 'waktu servis' : 'waktu buka'}, harga dan foto bila-bila masa di siswaspecs.com/rakan.`,
      changed: `Hai, perubahan ${name} di SiswaSpecs sudah diluluskan dan kini dipaparkan. Terima kasih.`,
      refused: `Hai, kami sudah semak halaman ${name} di SiswaSpecs. Ada perkara yang perlu dibetulkan: ${app.reason} Apa yang anda isi masih tersimpan. Betulkan dan hantar semula di siswaspecs.com/rakan.`,
      branch: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Nombor SSM ini sama dengan ${app.branchOf || 'kedai lain'}, yang sudah menjadi rakan. Cawangan tidak perlu permohonan baharu: log masuk di siswaspecs.com/rakan, kemudian tekan Tambah cawangan.`,
      branchLive: `Hai, cawangan ${app.area} untuk ${name} sudah kami semak dan kini dipaparkan di SiswaSpecs. Terima kasih.`,
      branchChanged: `Hai, perubahan cawangan ${app.area} untuk ${name} di SiswaSpecs sudah diluluskan dan kini dipaparkan. Terima kasih.`,
      branchNo: `Hai, kami sudah semak cawangan ${app.area} untuk ${name}. Ada perkara yang perlu dibetulkan: ${app.reason} Apa yang anda isi masih tersimpan. Betulkan dan hantar semula di siswaspecs.com/rakan.`,
      info: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Sebelum kami boleh luluskan, kami perlukan: `,
      waitlist: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. ${goes && !goes.campuses.length ? 'Kampus anda belum ada dalam senarai kami.' : `Tempat rakan di ${goes ? 'kampus' : 'kawasan'} anda sudah penuh buat masa ini.`} Permohonan anda ada dalam senarai menunggu dan kami simpan selama 12 bulan. Kami akan hubungi anda apabila ada tempat.`,
      area: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Buat masa ini kami belum sampai ke ${goes ? 'kampus' : 'kawasan kedai'} anda. Kami simpan permohonan anda selama 12 bulan dan akan hubungi anda jika kami buka di sana.`,
      ssm: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Kami tidak dapat mengesahkan nombor SSM yang diberi, jadi permohonan ini belum dapat diluluskan. ${again}`,
      address: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Kami tidak dapat mengesahkan ${goes ? 'alamat SSM anda' : 'alamat kedai yang diberi'}, jadi permohonan ini belum dapat diluluskan. ${again}`,
      details: `Hai, terima kasih kerana memohon menjadi rakan SiswaSpecs untuk ${name}. Butiran yang diberi belum lengkap, jadi permohonan ini belum dapat diluluskan. ${again}`
    }[kind];
  }
  const whatsapp = (number, text) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

  const price = rm => rm == null ? 'By quote' : 'RM' + rm;
  const day = value => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value + 'T00:00:00Z'));
  function monthsAgo(value) {
    const [y, m, d] = value.split('-').map(Number);
    const [ty, tm, td] = today().split('-').map(Number);
    return (ty - y) * 12 + tm - m - (td < d ? 1 : 0);
  }

  // Months later, never past the end of a month: 31 Jan and 1 month is 28 Feb.
  function addMonths(value, n) {
    const [y, m, d] = value.split('-').map(Number);
    const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
  }
  // How much of a period is left, 0 to 100.
  function left(from, to, now) {
    const [a, b, c] = [from, to, now].map(value => Date.parse(value + 'T00:00:00Z'));
    return b > a ? Math.max(0, Math.min(100, Math.round(100 * (b - c) / (b - a)))) : 0;
  }

  // ------------------------------------------------------------- page ---
  // tools: element, timestamp, authenticated, notify, logged, changed (called
  // after any change to the lists) and visit (shows this page), from admin.js
  function start({ element, timestamp, authenticated, notify, logged, changed, visit }) {
    const panel = document.querySelector('#rakan');
    let data = null; // { waiting, rejected, partners, requests, shops, campuses }
    let run = 0;
    let state = 'loading'; // loading, ready, off (not set up yet) or failed
    let version = 0; // which load the lists on screen come from
    let stale = false; // the lists changed while this page was not on screen
    let paged = false; // one shop, or the form for a new one, is open
    let serial = 0;
    let unsaved = false;
    let uploading = false; // a photo is on its way: the page waits for it
    let find = ''; // the list: what is searched for and which shops are shown
    let only = 'all';
    let renew = null; // draws the open shop again if it changed meanwhile
    let last = null; // the shop opened last, to come back to its row
    let renumbered = null; // { id, card }: its number was changed on the open Private tab
    const top = document.querySelector('#shops-top');
    const adding = document.querySelector('#shop-add');
    adding.addEventListener('click', () => newPartner());
    const writing = document.querySelector('#shop-message');
    writing.addEventListener('click', () => messages.compose(null));

    const call = (path, body) => new Promise((resolve, reject) => authenticated(path, body, resolve, reject));
    const at = (id, action) => [id, action].map(encodeURIComponent).join('/');
    const sent = () => data.partners.filter(p => p.sentAt && p.state !== 'ended');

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
        swap: '<path d="M4 8.5h15M15 4.5l4 4-4 4M20 15.5H5M9 11.5l-4 4 4 4"/>',
        next: '<path d="M9 6l6 6-6 6"/>',
        find: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
        warn: '<path d="M12 3 2 20h20zM12 10v4M12 17h.01"/>',
        out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'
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
    // rows: a box for more than one line. options: a list to choose from, [[key, text], …].
    function field(label, value, { hint, type = 'text', rows, options, ...rest } = {}) {
      const id = 'rk-' + ++serial;
      const node = element('div', null, 'rk-field');
      const name = element('label', label);
      name.htmlFor = id;
      const input = Object.assign(element(options ? 'select' : rows ? 'textarea' : 'input'), { id, ...(options ? {} : rows ? { rows } : { type }), ...rest });
      for (const [key, text] of options || []) input.append(new Option(text, key));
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
    // "Padang Serai, Kedah" as two boxes. read() gives the line, or null with
    // the missing box marked; first is the box to go to.
    function areaBox(label, value, hint) {
      const was = window.ShopInfo.splitPlace(value);
      const area = field(label, was.area, { maxLength: 60, hint });
      const state = select('State', { '': 'Choose the state', ...Object.fromEntries(window.ShopInfo.STATES.map(s => [s, s])) }, was.state);
      const error = element('p', 'Choose the state.', 'rk-error');
      error.id = state.input.id + '-error';
      error.hidden = true;
      state.input.setAttribute('aria-describedby', error.id);
      const mark = bad => { error.hidden = !bad; if (bad) state.input.setAttribute('aria-invalid', 'true'); else state.input.removeAttribute('aria-invalid'); };
      state.input.addEventListener('change', () => mark(!state.input.value));
      state.node.append(error);
      const box = {
        area, state, first: area.input,
        read() {
          const noArea = !area.value;
          const noState = !state.input.value;
          area.complain(noArea ? 'Enter the area.' : '');
          mark(noState);
          box.first = noArea ? area.input : state.input;
          return noArea || noState ? null : window.ShopInfo.joinPlace(area.value, state.input.value);
        }
      };
      return box;
    }
    // Opening hours: a tick and two times for each day. wrong() says what is not
    // right and gives the box to go to, or null. needed: at least one day.
    function weekBox(raw, reach) {
      const days = week(raw).map((d, i) => {
        const row = element('div', null, 'rk-day');
        const open = choice('checkbox', DAY_NAMES[i], '', d.open);
        const from = Object.assign(element('input'), { type: 'time', value: d.from, disabled: !d.open });
        const to = Object.assign(element('input'), { type: 'time', value: d.to, disabled: !d.open });
        from.setAttribute('aria-label', DAY_NAMES[i] + (reach ? ' starts' : ' opens'));
        to.setAttribute('aria-label', DAY_NAMES[i] + (reach ? ' ends' : ' closes'));
        open.input.addEventListener('change', () => { from.disabled = to.disabled = !open.input.checked; });
        return { node: add(row, open.node, from, to), tick: open.input, from, read: () => ({ open: open.input.checked, from: from.value, to: to.value }) };
      });
      const error = element('p', null, 'rk-error');
      error.hidden = true;
      return {
        nodes: [...days.map(d => d.node), error], first: days[0].tick,
        get value() { return hoursFrom(days.map(d => d.read())); },
        wrong(needed) {
          const bad = days.find(d => { const v = d.read(); return v.open && !(v.from && v.to && v.to > v.from); });
          const none = needed && !days.some(d => d.tick.checked);
          error.textContent = bad ? `${reach ? 'The end must be after the start' : 'Closing time must be after opening time'}, on the same day.` : none ? 'Tick at least one day.' : '';
          error.hidden = !error.textContent;
          return bad ? bad.from : none ? days[0].tick : null;
        }
      };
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
    // Where a shop is: a small map of the pin, and "Edit position" to move it
    // or paste numbers. Without a pin the box is open, as there is nothing to
    // check yet. pinned: what the shop marked. start: where the map opens.
    function spotter({ pinned, known, start, changed }) {
      const at = pinned || known;
      const spot = field('Position on the map', at ? pair(at) : '', { hint: 'In Google Maps, right-click the shop and tap the numbers to copy them. A full Google Maps link works too.', placeholder: '3.1276, 101.7374', autocomplete: 'off' });
      const head = element('p', null, 'rk-sub');
      const frame = element('div', null, 'rk-map');
      const move = button('', 'outline', async () => {
        const got = await window.ShopPin.pick({ lang: 'en', owner: true, at: position(spot.value), start });
        if (got.broken) notify("The map couldn't load. Paste the two numbers instead.", true);
        if (got.at) { spot.input.value = pair(got.at); spot.complain(''); draw(); changed(); }
        move.focus({ preventScroll: true });
      });
      const swap = button('Swap the numbers', 'outline', () => { spot.input.value = wrongSpot(spot.value).swap; spot.complain(''); draw(); changed(); spot.input.focus({ preventScroll: true }); });
      const panel = add(element('div', null, 'rk-spot'), spot.node, add(element('div', null, 'rk-acts'), move, swap));
      panel.id = 'rk-' + ++serial;
      const edit = button('Edit position', 'link', () => open(panel.hidden));
      edit.setAttribute('aria-controls', panel.id);
      const visit = link('Open pin', '');
      const links = add(element('div', null, 'rk-links'), visit, edit);
      let map = null;
      function open(yes) {
        panel.hidden = !yes;
        edit.setAttribute('aria-expanded', yes);
      }
      function draw() {
        const now = position(spot.value);
        swap.hidden = !wrongSpot(spot.value)?.swap;
        head.hidden = frame.hidden = visit.hidden = !now;
        move.textContent = now ? 'Move the pin' : 'Choose on the map';
        if (!now) return;
        const theirs = pinned && now.lat === pinned.lat && now.lon === pinned.lon;
        head.textContent = theirs ? 'Pin from the shop' : 'Position you set';
        visit.href = pinUrl(now);
        if (map) map.move(now); else frame.append((map = window.ShopPin.still('en', now)).node);
      }
      // Two numbers can be judged while typing; anything else once it is left.
      const judge = left => { const wrong = spot.value && wrongSpot(spot.value); if (wrong && (left || wrong.found)) spot.complain(wrong.text); };
      spot.input.addEventListener('input', () => { draw(); judge(false); changed(); });
      spot.input.addEventListener('change', () => judge(true));
      edit.hidden = !at;
      open(!at);
      draw();
      return { head, frame, links, panel, get text() { return spot.value; }, input: spot.input, get at() { return position(spot.value); }, complain(text) { open(true); spot.complain(text); spot.input.focus(); } };
    }
    const nearest = spots => `${distance(spots.km)} from ${spots.nearest.name}. ${spots.km <= NEAR_KM ? `${spots.used} of ${MOST} partner places used.` : 'Outside our area for now.'}`;
    // One thing to check, with what is needed to check it. Green once ticked.
    function step(tick, ...more) {
      const node = add(element('div', null, 'rk-step'), tick.node, ...more);
      tick.input.addEventListener('change', () => node.classList.toggle('checked', tick.input.checked));
      node.classList.toggle('checked', tick.input.checked);
      return node;
    }
    function copy(text) {
      const node = button('Copy number', 'outline', async () => {
        try {
          await navigator.clipboard.writeText(text);
          notify('Number copied.');
        } catch { notify("Couldn't copy. Select the number instead.", true); }
      });
      return node;
    }

    // --- a shop without premises (docs/specs/shops-without-premises.md) ---
    const how = ways => {
      const text = Object.keys(WAYS).filter(key => ways.includes(key)).map(key => WAYS[key]);
      return [text[0], ...text.slice(1).map(way => way[0].toLowerCase() + way.slice(1))].join(', ');
    };
    const campusName = id => data.campuses.find(campus => campus.id === id)?.label || id;
    // The campuses it goes to, which the owner can change, and the partner
    // places left at each. full: the first campus without room, or null.
    function chooser(value, self, changed) {
      const pick = window.RakanReach.campuses({ lang: 'en', kit: 'rk', owner: true, id: 'rk-' + ++serial, value, known: data.campuses, changed: () => { draw(); changed(); } });
      const lines = element('div', null, 'rk-seats');
      const box = {
        node: add(element('div'), pick.node, lines), input: pick.input,
        get value() { return pick.value.campuses; },
        get full() { return seats(box.value, data.partners, data.campuses, self).find(c => c.full)?.campus || null; },
        complain: pick.complain, wrong: pick.wrong, focus: pick.focus
      };
      const draw = () => lines.replaceChildren(...seats(box.value, data.partners, data.campuses, self).map(c => element('p', `${c.campus.name}: ${c.used} of ${MOST} partner places used.`, 'rk-where')));
      draw();
      return box;
    }
    const noRoom = campus => `${campus.name} already has ${MOST} partners. Remove it, or use the waiting list.`;
    // A phone number in a sentence stays on one line.
    const whole = text => apart(text).map((part, i) => (i % 2 ? element('span', part, 'rk-whole') : part));
    function done(text) {
      const node = element('p', null, 'rk-done');
      node.tabIndex = -1;
      return add(node, icon('tick'), add(element('strong'), ...whole(text)));
    }
    function send(app, kind, className) {
      const text = message(kind, app);
      const go = link('', whatsapp(app.contactPhone, text), className);
      add(go, icon('chat'), 'Open in WhatsApp');
      return [element('p', 'Send this message to ' + phone(app.contactPhone) + ':'), element('p', text, 'rk-bubble'), add(element('div', null, 'rk-acts'), go)];
    }
    // Makes a login link and puts the message for it in holder, then calls
    // ready. A failure stays there with a way to try again.
    async function sendLink(holder, shop, kind, className, ready = () => {}) {
      try {
        const { code } = await call('partners/' + at(shop.id, 'link'), {});
        logged();
        if (data) data.requests = data.requests.filter(r => r.partnerId !== shop.id || r.kind !== 'password');
        holder.replaceChildren(...send({ ...shop, link: loginLink(code) }, kind, className));
        ready();
      } catch (error) {
        const again = button('Try again', 'outline', async b => { b.disabled = true; await sendLink(holder, shop, kind, className, ready); });
        holder.replaceChildren(element('p', error.detail === 'number in use' ? 'No login link: another partner already logs in with this number.' : "Couldn't make the login link."), add(element('div', null, 'rk-acts'), again));
        if (document.activeElement === document.body) again.focus({ preventScroll: true });
      }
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

    // Fills box with what a new number changes. closes: it is the one asked for.
    function sayWhatGoes(box, p, next, closes) {
      const { first, rest } = goesWith(p, next);
      box.className = 'rk-goes';
      box.replaceChildren(icon('swap'), add(element('span'), element('b', first), rest && ' ', ...whole(rest), closes && " The shop's request closes too."));
      return box;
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
        'number in use': 'Another partner already logs in with that number.',
        'already open': 'The shop has asked again. Load the page again to see it.',
        full: 'A campus near this shop already has 5 partners. Use the waiting list.',
        'campus full': 'One of these campuses already has 5 partners. Remove it, or use the waiting list.',
        'listing taken': 'Another partner already has that shop from our list.',
        'branch full': 'A campus near this branch already has 5 partners.',
        'same area': 'This shop already has a branch in that area. Write a smaller one, for example the taman.',
        'too many branches': 'This shop already has 5 branches besides the main one.',
        'has branches': 'This shop has branches. Remove them first: only a shop with premises can have them.',
        'not live': 'This shop is not live now, so its branches cannot change.',
        'address not checked': 'Tick that the SSM address is confirmed.',
        'end date passed': 'The end date has passed. Set a new one under Period first.',
        'too many photos': 'The page already has 5 photos. Save any you removed, then try again.',
        'photos not available': "Photos aren't available right now. Try again later."
      };
      const gone = error.status === 404 || error.detail === 'not expired';
      notify(known[error.detail] || (gone ? 'That was already handled. The list has been loaded again.' : "Couldn't save. Try again."), true);
      if (gone) load();
      else node?.focus({ preventScroll: true });
    }

    // The SSM certificate: Today, the step before Publish and Private.
    const certs = window.RakanSsmAdmin.start({
      element, add, icon, badge, button, link, field, choice, group, facts, step, copy, done, ask, folding, save, failed, call, at,
      day, addMonths, timestamp, notify, today, whatsapp, shopName: p => shopName(p), campusName, inPage, logged, moved, follow,
      id: () => 'rk-' + ++serial,
      reload: load,
      refresh: () => refreshPartners().catch(() => {}),
      openPage: newest
    });
    // A shop's branches: Today, their tab and the lines about them.
    const branches = window.AdminBranches.start({
      element, add, badge, button, link, field, areaBox, weekBox, choice, group, facts, step, spotter, ask, done, send, folding, save, failed,
      distance, wrongSpot, mapUrl, phone, phoneOk, digits, timestamp, notify, logged, moved, follow, inPage, complainAll, nearby, branchRoom, listed,
      NEAR_KM, SEATS: MOST,
      shopName: p => shopName(p),
      data: () => data,
      reload: load,
      reopen,
      // yes, no, or null to ask if another form may open: it says what to do first.
      typing(on, ui) {
        if (on === null) { if (unsaved) held(); return !unsaved; }
        if (unsaved !== on) { unsaved = on; ui.again(); }
        return true;
      }
    });
    // Our messages to shops: one, or all that are live.
    const messages = window.AdminMessages.start({
      element, add, icon, button, link, field, select, ask, done, save, call, page, notify, logged, whatsapp,
      shopName: p => shopName(p),
      partners: () => data.partners,
      back: p => partnerPage(data.partners.find(item => item.id === p.id) || p),
      unsaved: yes => { unsaved = yes; }
    });
    // A shop's page from a card on Today, as it is now.
    async function newest(p, b) {
      if (unsaved || uploading) return openShop();
      b.disabled = true;
      try {
        await refreshPartners();
        openShop(data.partners.find(item => item.id === p.id));
      } catch (error) { b.disabled = false; failed(error, b); }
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
      header(false);
      if (panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
      const rows = element('div', null, 'rk-loading');
      const text = element('p', 'Loading…', 'sr-only');
      panel.replaceChildren(add(rows, text, element('i'), element('i'), element('i')));
      try {
        const [applications, partners, requests, shops, campuses] = await Promise.all([
          call('applications'), call('partners'), call('requests'), fetchJson('/data/shops.json'), fetchJson('/data/campuses.json')]);
        if (mine !== run) return;
        data = { ...applications, partners, requests, shops: shops.shops, campuses: campuses.campuses };
        state = 'ready';
        version++;
        show();
      } catch (error) {
        if (mine !== run) return;
        data = null;
        state = error.status === 503 ? 'off' : 'failed';
        version++;
        changed();
        if (error.status === 503) {
          panel.replaceChildren(element('p', 'Rakan is not set up yet.', 'card notice'));
          return;
        }
        panel.replaceChildren(add(element('div', "Couldn't load.", 'notice'), button('Try again', 'link', load)));
      }
    }
    async function refreshPartners() {
      const partners = await call('partners');
      if (!data) return;
      data.partners = partners;
      changed();
    }
    // After something done on Today: the shops again, and the one that is open
    // here if you came back before they arrived.
    function follow() {
      refreshPartners().then(() => { if (paged && panel.getClientRects().length) renew?.(); }).catch(() => {});
    }
    // The lists changed: Today counts again, and this page is drawn again if
    // it was not on screen.
    function moved() {
      if (!panel.getClientRects().length) stale = true;
      changed();
    }

    // A card whose name opens and closes it, and a list with one open at a time.
    // alone: the only card in view (Today), so it cannot be closed.
    function folding(className, title, opened, alone) {
      const node = element('article', null, 'card ' + className);
      const body = element('div', null, 'rk-inside');
      body.id = 'rk-' + ++serial;
      const toggle = alone ? element('span', title) : button(title, 'rk-toggle');
      if (alone) toggle.tabIndex = -1;
      else toggle.setAttribute('aria-controls', body.id);
      const state = element('span');
      const open = on => { body.hidden = !on; if (!alone) toggle.setAttribute('aria-expanded', on); };
      open(opened || alone);
      return { node, body, toggle, state, open, head: add(element('header', null, 'rk-head'), add(element('h3'), toggle), state) };
    }
    function oneOpen(cards) {
      for (const card of cards) {
        card.toggle.addEventListener('click', () => {
          const opening = card.body.hidden;
          for (const other of cards) other.open(other === card && opening);
        });
      }
      return cards.map(card => card.node);
    }

    // --- applications ---
    function empty(title, text, ...more) {
      const mascot = Object.assign(element('img'), { src: '/assets/brand/siswa-mascot-still.webp', alt: '', width: 110, height: 110 });
      return add(element('section', null, 'card rk-empty'), mascot, element('h3', title), element('p', text), ...more);
    }

    // Those that wait for the shop or for room. New ones are on Today.
    function holdList() {
      const held = data.waiting.filter(app => app.status !== 'new');
      if (!held.length) return null;
      const box = element('details', null, 'card rk-hold');
      return add(box, element('summary', `Applications on hold (${held.length})`), element('p', 'On the waiting list, or asked for more.', 'quiet'),
        ...oneOpen(held.map(app => applicationCard(app, held.length === 1))));
    }

    const STATUS = { new: ['Waiting', 'wait', 'clock'], info: ['Asked for more', 'plain'], waitlist: ['Waiting list', 'plain'], rejected: ['Rejected', 'no'] };

    // The listed shops that a partner or a branch already is. but: the id of one
    // to leave out.
    function listed(but) {
      return data.partners.flatMap(p => [p, ...(p.branches || [])]).filter(x => x.id !== but).map(x => x.shopId).filter(Boolean);
    }

    // What the owner checks about the place of an application, one for each
    // kind: nodes to show, what is left(), why it is full(), and the body().
    function premisesOf(app, wake) {
      const spot = spotter({ pinned: app.lat == null ? null : { lat: app.lat, lon: app.lon }, known: position(app.address), changed: () => { suggest(); wake(); } });
      const where = element('p', null, 'rk-where');
      const address = choice('checkbox', 'The address and pin match', '');
      const taken = () => listed();
      const choices = element('div');
      const listedName = 'rk-listed-' + ++serial;
      let picked; // the listing the owner chose; undefined until then

      function suggest() {
        const place = spot.at;
        const found = similar(app.shopName, place, data.shops, taken());
        choices.replaceChildren();
        if (!found.length) { picked = undefined; return; }
        if (picked && !found.some(s => s.shop.id === picked)) picked = undefined;
        const chosen = picked !== undefined ? picked : found[0].same && place ? found[0].shop.id : null;
        const options = found.map(s => {
          const option = choice('radio', `Yes, ${s.shop.name}, ${s.km == null ? s.shop.city || s.shop.state : distance(s.km) + ' away'}`, listedName, chosen === s.shop.id);
          option.input.value = s.shop.id;
          return option;
        });
        const none = choice('radio', 'No, it is a new shop', listedName, chosen === null);
        choices.append(group('Is this shop already in our list?', ...options.map(o => o.node), none.node));
      }
      choices.addEventListener('change', event => { picked = event.target.value === 'on' ? null : event.target.value; });
      address.input.addEventListener('change', wake);
      suggest();
      return {
        nodes: [step(address, element('p', app.address), link('Open map', mapUrl(app.address)), spot.head, spot.frame, spot.links, spot.panel, where), choices],
        left: () => [!address.input.checked && 'check the address', !spot.at && 'add the position'],
        full() {
          const spots = spot.at && room(spot.at, data.partners, data.campuses);
          where.textContent = spots ? nearest(spots) : '';
          return spots && spots.full ? `${spots.full.name} already has ${MOST} partners within ${NEAR_KM} km. Use the waiting list.` : '';
        },
        body() {
          const chosen = choices.querySelector('input:checked');
          return { addressChecked: true, shopId: chosen && chosen.value !== 'on' ? chosen.value : null, ...spot.at };
        },
        refused: failed
      };
    }
    function campusesOf(app, wake) {
      const chosen = chooser(app.reach.campuses, undefined, wake);
      return {
        nodes: [element('p', 'Its SSM address is checked later, on the certificate it uploads after you approve.', 'rk-note'), chosen.node],
        left: () => [!chosen.value.length && 'choose a campus'],
        full: () => (chosen.full ? noRoom(chosen.full) : ''),
        body: () => ({ shopId: null, campuses: chosen.value }),
        refused: noSeat
      };
    }
    const noSeat = (error, node) => failed(error.detail === 'full' ? { ...error, detail: 'campus full' } : error, node);

    function applicationCard(app, opened, alone) {
      const card = folding('rk-app', app.shopName, opened, alone);
      const { node, body, toggle, state } = card;
      const meta = add(element('p', null, 'rk-meta'), 'Sent ', timestamp(app.createdAt), `. ${app.area}.`, app.reach && ' ', app.reach && element('strong', NO_SHOP + '.'));
      add(node, card.head, meta, body);
      const draw = () => state.replaceChildren(badge(...STATUS[app.status]));

      const ssm = choice('checkbox', 'The SSM number is real', '');
      const place = app.reach ? campusesOf(app, wake) : premisesOf(app, wake);
      const approve = button('Approve', 'primary', approveIt);
      const why = element('p', null, 'quiet');
      why.id = 'rk-' + ++serial;
      approve.setAttribute('aria-describedby', why.id);

      function wake() {
        const left = [!ssm.input.checked && 'check the SSM number', ...place.left()].filter(Boolean);
        const full = place.full();
        const ready = !left.length && !full;
        if (ready && approve.disabled) approve.classList.add('wake');
        if (!ready) approve.classList.remove('wake');
        approve.disabled = !ready;
        why.textContent = full || (left.length ? `To approve: ${left.join(', ')}.` : 'Approving does not publish anything.');
      }
      ssm.input.addEventListener('change', wake);

      function decide(focus) {
        draw();
        const reason = select('Reason. The message for the shop says this in Malay.', Object.fromEntries(Object.entries(REASONS).filter(([key]) => key !== 'branch' || app.branchOf)), app.branchOf ? 'branch' : '');
        const reject = ask('Reject this application?', 'Reject application', b => setStatus(b, 'rejected', reason.input.value));
        reject.node.firstChild.after(reason.node);
        const acts = add(element('div', null, 'rk-acts rk-decide'), approve,
          button('Ask for more', 'outline', b => setStatus(b, 'info')),
          button('Waiting list', 'outline', b => setStatus(b, 'waitlist')),
          button('Reject', 'outline danger', b => reject.open(b)));
        body.replaceChildren();
        add(body,
          app.branchOf && add(element('div', null, 'rk-note ab-maybe'), element('strong', 'May be a branch'),
            element('p', `This SSM number is the same as ${app.branchOf}, already a partner. If it is a branch, reject it with “${REASONS.branch}”. The message then tells the shop to add it on its own page.`)),
          app.repeat && !app.branchOf && element('p', 'This phone or SSM number is also in another application or belongs to a partner.', 'rk-note'),
          facts([
            ['Contact', element('span', `${app.contactName}, ${phone(app.contactPhone)}`)],
            ['Services', element('span', app.services.map(key => SERVICES[key] || key).join(', '))],
            ...(app.reach ? [['How', element('span', how(app.reach.ways))]] : []),
            ...(app.reach?.other ? [['Also asked for', element('span', app.reach.other + ', not on our list')]] : [])]),
          step(ssm, add(element('div', null, 'rk-line'), element('strong', app.ssm), copy(app.ssm))),
          ...place.nodes, why, reject.node, acts);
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
        moved();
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
          moved();
          decide(true);
        });
        body.replaceChildren(add(element('div', null, 'rk-line'), said, undo), ...send(app, reason || status, 'outline'));
        said.focus({ preventScroll: true });
      }

      async function approveIt() {
        let made;
        try {
          made = await save(node, approve, 'Approving…', 'applications/' + at(app.id, 'approve'), { ssmChecked: true, ...place.body() });
        } catch (error) { return place.refused(error, approve); }
        logged();
        if (!data) return;
        data.waiting = data.waiting.filter(item => item !== app);
        moved();
        state.replaceChildren(badge('Not published', 'plain'));
        const said = window.Celebrate({ tag: 'h4', title: `${app.shopName} is now a partner`, text: 'Students cannot see it yet. Send the login link so the shop can fill in its page.' });
        const letter = add(element('div', null, 'rk-inside'), element('p', 'Making the login link…', 'quiet'));
        body.replaceChildren(said, letter, add(element('div', null, 'rk-acts'), button('Fill in the shop page', 'outline', async b => {
          if (unsaved || uploading) return openShop();
          b.disabled = true;
          try {
            await refreshPartners();
            const partner = data.partners.find(p => p.id === made.id);
            if (partner) openShop(partner, 'card');
          } catch (error) { b.disabled = false; failed(error, b); }
        })));
        said.focus({ preventScroll: true });
        await sendLink(letter, { id: made.id, shopName: app.shopName, contactPhone: app.contactPhone }, 'approved', 'primary');
        refreshPartners().catch(() => {});
      }

      decide();
      return card;
    }

    function rejectedList() {
      const box = element('details', null, 'card rk-rejected');
      add(box, element('summary', `Rejected applications (${data.rejected.length})`), element('p', 'Deleted automatically after 90 days, or 12 months when outside our area.', 'quiet'));
      for (const app of data.rejected) {
        const row = element('div', null, 'rk-row');
        const sure = ask(`Delete ${app.shopName} for good?`, 'Delete', async b => {
          try { await save(row, b, 'Deleting…', 'applications/' + at(app.id, 'delete'), {}); } catch (error) { return failed(error, b); }
          logged();
          if (!data) return;
          data.rejected = data.rejected.filter(item => item !== app);
          show(true);
          notify('Application deleted.');
        });
        const back = button('Put back', 'link', async b => {
          try { await save(row, b, 'Saving…', 'applications/' + at(app.id, 'status'), { status: 'new' }); } catch (error) { return failed(error, b); }
          logged();
          if (!data) return;
          Object.assign(app, { status: 'new', reason: null });
          data.rejected = data.rejected.filter(item => item !== app);
          data.waiting.push(app);
          show(true);
          notify('Application put back. It is on Today.');
        });
        add(row, add(element('div'), element('strong', app.shopName), element('small', `${REASONS[app.reason] || 'Rejected'}, ${app.area}`)),
          add(element('div', null, 'rk-acts'), back, button('Delete', 'link danger', b => sure.open(b))), sure.node);
        box.append(row);
      }
      return box;
    }

    // --- changes: what shops sent for checking ---
    // The old and the new side by side, only what differs. A new shop has
    // nothing live yet: everything it sent is listed.
    function compared(p) {
      const old = p.live;
      const table = element('table', null, 'rk-diff');
      const head = table.createTHead().insertRow();
      for (const text of ['', old && 'Live now', 'Shop wants'].filter(text => text != null)) {
        const cell = element(text ? 'th' : 'td', text);
        if (text) cell.scope = 'col';
        head.append(cell);
      }
      const body = table.createTBody();
      const row = (name, was, wants, mark) => {
        const line = body.insertRow();
        const title = element('th', name);
        title.scope = 'row';
        if (mark) title.append(element('small', mark));
        line.append(title);
        if (old) line.insertCell().textContent = was ?? 'Nothing';
        line.insertCell().append(mark ? element('b', wants ?? 'Nothing') : wants ?? 'Nothing');
        return line;
      };
      const differs = key => !old || JSON.stringify(old[key]) !== JSON.stringify(p.draft[key]);
      const mark = old && 'Changed';
      if (differs('name')) row('Shop name', old?.name, p.draft.name, mark);
      if (!old) {
        row(p.reach ? 'Service hours' : 'Opening hours', null, window.ShopInfo.hoursText(p.draft.hours, 'en') || p.draft.hours);
        row('Phone to call', null, p.draft.phone ? phone(p.draft.phone) : 'No call button');
      }
      const same = [];
      if (differs('services')) {
        const was = new Map((old?.services || []).map(s => [s.key, s.priceRm]));
        const wants = new Map(p.draft.services.map(s => [s.key, s.priceRm]));
        for (const key of new Set([...wants.keys(), ...was.keys()])) {
          const gone = !wants.has(key);
          const isNew = !was.has(key);
          const text = old && (gone ? 'Removed' : isNew ? 'New' : was.get(key) !== wants.get(key) ? 'Changed' : '');
          const line = row(SERVICES[key] || key, isNew ? 'Not listed' : price(was.get(key)), gone ? 'Not listed' : price(wants.get(key)), text);
          if (old && !text) same.push(line);
        }
      }
      for (const [key, name] of [['ms', 'Offer'], ['en', 'Offer in English'], ['code', 'Code']]) {
        const was = old?.offer?.[key];
        const wants = p.draft.offer?.[key];
        if (was !== wants && (was || wants)) row(name, was, wants, mark);
      }
      for (const line of same) line.hidden = true;
      const all = same.length > 0 && button(`See all ${p.draft.services.length} prices`, 'link', b => {
        const on = b.getAttribute('aria-expanded') !== 'true';
        for (const line of same) line.hidden = !on;
        b.setAttribute('aria-expanded', on);
        b.textContent = on ? 'Show only what changed' : `See all ${p.draft.services.length} prices`;
      });
      if (all) all.setAttribute('aria-expanded', 'false');
      const strip = (title, photos, before) => {
        const list = element('ul', null, 'rk-photos');
        photos.forEach((photo, index) => {
          const urls = p.photoUrls[photo.id];
          const label = LABELS[photo.label] || LABELS.other;
          const picture = urls ? link('', urls.full, 'rk-zoom') : element('p', 'No preview', 'quiet');
          if (urls) picture.append(Object.assign(element('img'), { src: urls.card, alt: `${label}, open large` }));
          const isNew = before && !before.some(x => x.id === photo.id);
          add(list, add(element('li'), picture, element('small', [index === 0 && 'Main photo', label, isNew && 'New'].filter(Boolean).join(', '))));
        });
        return group(title, list);
      };
      // New links open from here: look at each before students can.
      const Links = window.ShopLinks, names = Links.names('en');
      const fresh = element('ul', null, 'rk-tocheck');
      for (const kind of Links.KINDS) {
        const was = old?.links?.[kind], wants = p.draft.links?.[kind];
        if (was === wants) continue;
        if (!wants) { row(names[kind], Links.short(kind, was), null, mark); continue; }
        const open = link('', Links.href(kind, wants));
        for (const bit of Links.short(kind, wants).split(/(?<=[./])/)) open.append(bit, element('wbr')); // a long address breaks at a dot or a slash
        const note = !old ? '' : was ? `, now ${Links.short(kind, was)}` : ', new';
        add(fresh, add(element('li'), Links.shape(kind), add(element('div'), open, element('small', names[kind] + note))));
      }
      const n = fresh.children.length;
      const look = n > 0 && add(element('section'), element('h4', n === 1 ? '1 link to check' : `${n} links to check`), fresh,
        element('p', n === 1 ? 'Open it and check that it is this shop.' : 'Open each one and check that it is this shop.', 'quiet'));
      const photos = !differs('photos') ? [] : old
        ? [strip(`Photos live now (${old.photos.length})`, old.photos), strip(`Photos the shop wants (${p.draft.photos.length})`, p.draft.photos, old.photos)]
        : [strip(`Photos (${p.draft.photos.length})`, p.draft.photos)];
      return [body.rows.length > 0 && table, all, look, ...photos].filter(Boolean);
    }

    function changeCard(p) {
      const first = !p.live;
      const shop = { id: p.id, shopName: shopName(p), contactPhone: p.contactPhone };
      const card = folding('rk-change', shopName(p), true, true);
      const { node, body, state } = card;
      add(node, card.head,
        add(element('p', null, 'rk-meta'), first ? 'New page, sent ' : 'Sent ', timestamp(p.sentAt), '.'), body);

      function decide(focus) {
        state.replaceChildren(badge('Waiting', 'wait', 'clock'));
        const reason = field('Reason', '', { maxLength: 300, hint: first ? 'The shop sees this. Nothing it filled in is lost.' : 'The shop sees this. Its live page stays the same.' });
        const no = ask(first ? 'Reject this page?' : 'Reject these changes?', first ? 'Reject page' : 'Reject changes', b => reject(b, reason));
        no.node.firstChild.after(reason.node);
        const yes = button('Approve', 'primary', approve);
        const refuse = button('Reject', 'outline danger', b => { no.open(b); reason.input.focus(); });
        const wait = p.certificate && certs.holdUp(p);
        yes.disabled = !!wait;
        body.replaceChildren(...compared(p), ...(wait || [element('p', first ? 'Approving shows the card to students and starts the 3 free months.' : 'Approving shows all of this to students at once.', 'quiet')]),
          no.node, add(element('div', null, 'rk-acts rk-decide'), yes, refuse));
        if (focus) refuse.focus({ preventScroll: true });
      }
      const gone = error => {
        if (error.detail !== 'stale') return false;
        load().then(() => notify('The shop changed this again. The list has been loaded again.', true));
        return true;
      };
      async function approve(b) {
        try { await save(node, b, 'Approving…', 'partners/' + at(p.id, 'publish'), { rev: p.rev }); } catch (error) {
          if (gone(error)) return;
          if (error.detail?.missing) return notify('Still needed: ' + list(error.detail.missing, p) + '. Add it on the shop page.', true);
          return failed(error, b);
        }
        logged();
        p.sentAt = null;
        if (data) moved();
        state.replaceChildren(badge('Live', 'live', 'tick'));
        const said = done(first ? 'Approved. Students can see the card now.' : 'Approved. Students see the new version now.');
        body.replaceChildren(said, ...send(shop, first ? 'published' : 'changed', 'outline'));
        said.focus({ preventScroll: true });
        follow();
      }
      async function reject(b, reason) {
        if (!reason.value) { reason.complain('Write what the shop should fix.'); return reason.input.focus(); }
        try { await save(node, b, 'Saving…', 'partners/' + at(p.id, 'reject'), { rev: p.rev, reason: reason.value }); } catch (error) { return gone(error) || failed(error, b); }
        logged();
        const before = p.sentAt;
        Object.assign(p, { sentAt: null, rejectReason: reason.value });
        if (data) moved();
        state.replaceChildren(badge('Rejected', 'no'));
        const said = done(first ? 'Page rejected.' : 'Changes rejected.');
        const undo = button('Undo', 'link', async u => {
          try { await save(node, u, 'Undoing…', 'partners/' + at(p.id, 'reject'), { rev: p.rev, reason: null }); } catch (error) { return gone(error) || failed(error, u); }
          logged();
          Object.assign(p, { sentAt: before, rejectReason: null });
          if (data) moved();
          decide(true);
        });
        const words = reason.value.replace(/([^.!?])$/, '$1.');
        body.replaceChildren(add(element('div', null, 'rk-line'), said, undo), ...send({ ...shop, reason: words }, 'refused', 'outline'));
        said.focus({ preventScroll: true });
      }
      decide();
      return card;
    }

    // --- requests: what shops ask the owner to do ---
    // What "address" means for the two kinds of shop.
    const MOVES = {
      address: { title: 'Change address', ask: 'Wants to change its address', go: 'Change address' },
      campuses: { title: 'Change campuses or area', ask: 'Wants to change its campuses', go: 'Change campuses and area' },
      closed: { title: 'No physical shop any more', ask: 'Closed its premises', go: 'Change to no physical shop' },
      opened: { title: 'Opened a physical shop', ask: 'Opened a physical shop', go: 'Change address' }
    };
    const moving = r => (r.reach ? (r.nowReach ? 'campuses' : 'closed') : r.nowReach ? 'opened' : 'address');

    function requestCard(r) {
      const node = element('article', null, 'card rk-request');
      const state = element('span');
      const body = element('div', null, 'rk-inside');
      const shop = { id: r.partnerId, shopName: r.shopName || 'Kedai anda', contactPhone: r.contactPhone };
      const title = { password: 'Forgot password', address: MOVES[moving(r)].title, number: 'Change WhatsApp number', continue: 'Wants to continue' }[r.kind];
      add(node, add(element('header', null, 'rk-head'), element('h3', title), state),
        add(element('p', null, 'rk-meta'), `${r.shopName || 'No name yet'}, `, timestamp(r.createdAt)), body);
      const drop = () => { if (!data) return; data.requests = data.requests.filter(item => item !== r); moved(); };
      const path = 'requests/' + encodeURIComponent(r.id);

      function end(text, ...more) {
        state.replaceChildren();
        const said = done(text);
        body.replaceChildren(said, ...more);
        said.focus({ preventScroll: true });
      }
      const finish = (text, after) => async b => {
        try { await save(node, b, 'Saving…', path, { status: 'done' }); } catch (error) { return failed(error, b); }
        logged();
        drop();
        if (after) after();
        end(text);
      };
      async function dismiss(b) {
        try { await save(node, b, 'Saving…', path, { status: 'dismissed' }); } catch (error) { return failed(error, b); }
        logged();
        drop();
        const undo = button('Undo', 'link', async u => {
          try { await save(node, u, 'Undoing…', path, { status: 'open' }); } catch (error) { return failed(error, u); }
          logged();
          if (data) { data.requests.push(r); moved(); }
          decide(true);
        });
        end('Request dismissed. Nothing changed for the shop.', undo);
      }
      function newLink() {
        const letter = add(element('div', null, 'rk-inside'), element('p', 'Making the login link…', 'quiet'));
        body.replaceChildren(letter);
        return sendLink(letter, shop, 'link', 'outline', () => {
          if (data) moved();
          end('Link made. Finish sending it in WhatsApp.', letter);
        });
      }
      const side = (name, ...more) => add(element('div'), element('p', name, 'quiet'), ...more);
      const places = (reach, other) => add(element('div', null, 'rk-places'), element('p', how(reach.ways)), ...reach.campuses.map(id => element('b', campusName(id))), other && element('b', other + ', not on our list'));
      const was = () => (r.nowReach ? side('Now', places(r.nowReach))
        : side('Now', element('p', r.address), add(element('div', null, 'rk-map'), window.ShopPin.still('en', { lat: r.nowLat, lon: r.nowLon }).node)));
      const live = () => data?.partners.find(p => p.id === r.partnerId)?.state === 'live';
      const changeTo = async (b, position, refused, text) => {
        try {
          await save(node, b, 'Changing…', path, { status: 'done', position });
        } catch (error) { return refused(error, b); }
        logged();
        const on = live();
        drop();
        follow();
        end(text(on));
      };
      // The address, the position and the area change together, on the live card
      // too. The owner may have moved the pin the shop sent.
      function newAddress() {
        const start = r.nowLat == null ? undefined : { lat: r.nowLat, lon: r.nowLon };
        const where = element('p', null, 'rk-where');
        const say = () => {
          const place = spot.at;
          const near = place && room(place, data.partners, data.campuses, r.partnerId);
          where.textContent = near ? `New position: ${distance(near.km)} from ${near.nearest.label}.` : '';
        };
        const spot = spotter({ pinned: r.lat == null ? null : { lat: r.lat, lon: r.lon }, known: position(r.value), start, changed: say });
        const area = areaBox('Area students see', r.place);
        const go = button('Change address', 'primary', b => {
          const place = spot.at;
          const line = area.read();
          if (!line) area.first.focus();
          if (!place) spot.complain(spot.text ? wrongSpot(spot.text).text : 'Choose the new position on the map, or paste the two numbers.');
          if (!line || !place) return;
          return changeTo(b, { ...place, place: line }, (error, node) => {
            if (error.detail !== 'full') return failed(error, node);
            notify('A campus near the new position already has 5 partners, so this shop cannot move there.', true);
            node.focus({ preventScroll: true });
          }, on => (on ? 'Address changed. Students see the new place now.' : 'Address changed.'));
        });
        say();
        return [add(element('div', null, 'rk-sides'), was(), side('Shop wants', add(element('p'), element('b', r.value)), spot.frame)),
          where, add(spot.links, link('Search the address', mapUrl(r.value))), spot.panel, add(element('div', null, 'rk-pair'), area.area.node, area.state.node), [go]];
      }
      // The same without premises: campuses for a position. r.value is the area.
      function newReach() {
        const chosen = chooser(r.reach.campuses, r.partnerId, () => {});
        const area = areaBox('Area students see', r.value);
        const home = !r.nowReach && certs.closing(data.partners.find(p => p.id === r.partnerId));
        const go = button(MOVES[moving(r)].go, 'primary', b => {
          const line = area.read();
          const wrong = chosen.wrong();
          const unchecked = home && home.wrong();
          chosen.complain(wrong);
          if (home) home.complain(unchecked);
          if (!line) area.first.focus();
          if (wrong) chosen.focus();
          if (unchecked) home.input.focus();
          if (!line || wrong || unchecked) return;
          return changeTo(b, { campuses: chosen.value, place: line }, noSeat, on => (on ? 'Changed. Students see it now.' : 'Changed.'));
        });
        return [add(element('div', null, 'rk-sides'), was(), side('Shop wants', places(r.reach, r.reach.other))),
          ...(home ? [home.node] : []), chosen.node, add(element('div', null, 'rk-pair'), area.area.node, area.state.node), [go]];
      }
      // The login, and the numbers on the card that were the same.
      function newNumber() {
        const p = data.partners.find(item => item.id === r.partnerId);
        const old = element('a', phone(r.contactPhone), 'link');
        old.href = 'tel:+' + r.contactPhone;
        const lost = choice('checkbox', 'Phone lost or stolen: also log out everywhere', '');
        const go = button('Change number', 'primary', async b => {
          const card = goesWith(p, r.value).chat;
          const logout = lost.input.checked;
          try { await save(node, b, 'Saving…', path, { status: 'done', logout }); } catch (error) { return failed(error, b); }
          logged();
          drop();
          follow();
          end(`Number changed. The shop now logs in with ${phone(r.value)}.${logout ? ' It is logged out everywhere.' : ''}`, ...send({ ...shop, contactPhone: r.value, card }, 'number', 'primary'));
        });
        return [facts([['Now', old], ['Shop wants', element('b', phone(r.value))]]), sayWhatGoes(element('p'), p, r.value),
          add(element('div', null, 'rk-calls'), element('p', 'Call the old number to confirm before you change it.'),
            element('p', `Old number not working? Ask for a photo of the SSM certificate. The name and the number must match: SSM ${p.ssm}.`, 'quiet')),
          lost.node, [go]];
      }
      const visit = () => button('Open shop page', 'outline', () => { const p = data.partners.find(item => item.id === r.partnerId); if (p) openShop(p); });

      function decide(focus) {
        state.replaceChildren(badge('Waiting', 'wait', 'clock'));
        const links = window.ShopLinks.line(data.partners.find(item => item.id === r.partnerId)?.live?.links, { lang: 'en', shop: r.shopName });
        const what = {
          password: () => [element('p', `The new link goes to ${phone(r.contactPhone)}, the number you confirmed. Not sure it was the shop? Ask them first.`),
            [add(button('', 'primary', newLink), icon('chat'), 'Send new link')]],
          address: r.reach ? newReach : newAddress,
          number: newNumber,
          continue: () => [element('p', r.endsOn ? `Its last day is ${day(r.endsOn)}. Agree on the payment in WhatsApp, then set the new period on the shop page.` : 'It has no last day yet.'),
            ...[branches.places(data.partners.find(item => item.id === r.partnerId))].filter(Boolean),
            ...(links ? [add(element('div'), element('p', 'Check that its links still work and are still this shop:'), links)] : []),
            [visit(), button('Mark as done', 'outline', finish('Marked as done.'))]]
        }[r.kind]();
        const acts = add(element('div', null, 'rk-acts rk-decide'), ...what.pop(), button('Dismiss', 'outline', dismiss));
        if (r.kind === 'address') what.push(element('p', `The live card stays the same until you press ${MOVES[moving(r)].go}.`, 'quiet'));
        body.replaceChildren(...what, acts);
        if (focus) acts.querySelector('button').focus({ preventScroll: true });
      }
      decide();
      return node;
    }

    // --- the list of partner shops ---
    const shopName = p => p.draft.name || p.live?.name || 'No name yet';
    const STATES = { live: ['Live', 'live', 'tick'], draft: ['Not published', 'plain'], stopped: ['Off, date passed', 'no'], ended: ['Ended', 'plain'] };
    const list = (keys, p) => keys.map(key => (key === 'hours' && p.reach ? 'service hours' : MISSING[key] || key)).join(', ');
    function period(p) {
      if (p.state === 'ended') return 'Ended ' + day(p.endedOn);
      if (p.endsOn) return `${p.plan === 'paid' ? 'Paid' : 'Free'} until ${day(p.endsOn)}`;
      return 'Free for 3 months from the day you publish';
    }
    const inDays = n => new Date(Date.parse(today() + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
    const endsSoon = p => p.state === 'live' && !!p.endsOn && p.endsOn <= inDays(14);
    // The time that is left, as a bar. The words beside it say the same.
    function life(p) {
      if (p.state !== 'live' || !p.startsOn || !p.endsOn) return null;
      const node = element('span', null, 'rk-life' + (endsSoon(p) ? ' soon' : ''));
      const bar = element('i');
      bar.style.width = left(p.startsOn, p.endsOn, today()) + '%';
      return add(node, bar);
    }
    function note(p) {
      if (p.state === 'draft') return p.sentAt ? 'Sent its page, waiting for you' : p.missing.length ? 'Still needed: ' + list(p.missing, p) : 'Ready to publish';
      const live = p.state === 'live';
      return period(p) + (live && p.certificate?.due === 'expired' ? '. SSM certificate expired' : '') + (live && p.live?.pricesOn && monthsAgo(p.live.pricesOn) >= 3 ? '. Ask if the prices are still right' : '')
        + (live && p.closedUntil ? `. Closed until ${day(p.closedUntil)}` : '')
        + (p.sentAt && p.state !== 'ended' ? '. Changes waiting for you' : p.live && p.changed ? '. Has changes not published' : '');
    }

    // The page's own heading steps aside while one shop is open.
    function header(ready, inside) {
      top.classList.toggle('inside', !!inside);
      adding.hidden = !ready || !!inside;
      writing.hidden = adding.hidden || !data.partners.length;
    }

    const ONLY = {
      all: ['All', () => true], live: ['Live', p => p.state === 'live'], soon: ['Ending soon', endsSoon],
      draft: ['Not published', p => p.state === 'draft'], ended: ['Ended', p => p.state === 'ended' || p.state === 'stopped']
    };

    function show(focus) {
      paged = false;
      unsaved = false;
      stale = false;
      header(true);
      const body = element('div', null, 'rk-body');
      const rows = element('section', null, 'card rk-partners');
      rows.setAttribute('aria-label', 'Partner shops');
      const wait = jobs().length;
      const waits = wait > 0 && add(element('p', null, 'rk-line'), `${wait} ${wait === 1 ? 'thing from shops waits' : 'things from shops wait'} on Today.`, inPage('Open Today', '#today'));
      if (data.partners.length) add(body, shopTools(rows), waits, rows);
      else add(body, waits, empty('No partner shops yet', 'Approve an application on Today, or add a shop yourself.', link('Open the Jadi Rakan page', '/jadi-rakan.html')));
      add(body, holdList(), data.rejected.length > 0 && rejectedList());
      panel.replaceChildren(body);
      body.querySelector('.rk-filter [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      changed();
      if (focus) (rows.querySelector(`[data-id="${CSS.escape(last || '')}"]`) || top.firstElementChild).focus();
    }
    function inPage(text, href) {
      const node = element('a', text, 'link');
      node.href = href;
      return node;
    }

    // Search and filter, both kept while a shop is open. Only the rows change,
    // so the search box keeps what is being typed.
    function shopTools(rows) {
      const said = element('p', '', 'sr-only');
      said.setAttribute('role', 'status');
      const box = Object.assign(element('input'), { type: 'search', placeholder: 'Shop name or area', value: find, autocomplete: 'off', maxLength: 80 });
      box.setAttribute('aria-label', 'Find a shop');
      const group = element('div', null, 'rk-filter');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', 'Shops shown');
      function draw() {
        const words = find.trim().toLowerCase();
        const wanted = data.partners.filter(p => ONLY[only][1](p)
          && [shopName(p), p.live?.name, p.draft.place, p.live?.place, ...branches.areas(p)].some(text => (text || '').toLowerCase().includes(words)));
        rows.replaceChildren(...wanted.map(shopRow));
        said.textContent = `${wanted.length} ${wanted.length === 1 ? 'shop' : 'shops'}`;
        if (!wanted.length) add(rows, add(element('div', null, 'rk-none'), element('p', 'No shop matches.'), button('Show all shops', 'link', () => { find = box.value = ''; only = 'all'; draw(); box.focus(); })));
        for (const node of group.children) node.setAttribute('aria-pressed', node.dataset.only === only);
      }
      for (const [key, [text]] of Object.entries(ONLY)) {
        const node = button(text, '', () => { only = key; draw(); });
        node.dataset.only = key;
        group.append(node);
      }
      // The rows only move in when the list opens, not at every letter.
      box.addEventListener('input', () => { find = box.value; rows.classList.add('still'); draw(); });
      draw();
      return add(element('div', null, 'rk-tools'), add(element('div', null, 'rk-find'), icon('find'), box), group, said);
    }

    function shopRow(p, index) {
      const row = button('', 'rk-open', () => partnerPage(p));
      row.dataset.id = p.id;
      row.style.setProperty('--i', Math.min(index, 9));
      const seen = p.state === 'live' && add(element('span', null, 'rk-seen'), element('strong', `${p.taps.thisMonth.open} opened`), element('small', 'this month'));
      const place = p.draft.place || p.live?.place;
      return add(row, add(element('span', null, 'rk-names'), element('strong', shopName(p)), (place || p.reach) && element('small', [place, branches.and(p), p.reach && (place ? 'no physical shop' : NO_SHOP)].filter(Boolean).join(', '))), badge(...STATES[p.state]),
        add(element('span', null, 'rk-until'), element('small', note(p)), life(p)), seen, icon('next'));
    }

    // One shop (state: its badge), or a form: what its way back says, asks and
    // does.
    function page(title, state, { label = 'Back to shops', question = 'Leave without saving your changes?', leave: away = () => show(true) }, ...children) {
      visit();
      if (!state) renew = null;
      paged = true;
      header(true, true);
      const head = element('h2', title, 'rk-title');
      head.tabIndex = -1;
      const leave = ask(question, 'Leave', away);
      leave.node.querySelector('.outline:last-child').textContent = 'Stay';
      const back = button(label, 'link rk-back', b => {
        if (!unsaved && !uploading) return away();
        if (state) return held();
        leave.open(b);
      });
      const body = element('div', null, 'rk-body');
      add(body, back, !state && leave.node, add(element('div', null, 'rk-head rk-name'), head, state), ...children);
      panel.replaceChildren(body);
      return head;
    }

    // Contact, SSM, where it is and notes: never on the card. Where it is has
    // two sets of boxes, one hidden: address and position, or how it goes to
    // students. changed: something was set without typing.
    function privateFields(p, changed) {
      const f = {
        contactName: field('Contact name', p.contactName, { maxLength: 80 }),
        contactPhone: field('Contact WhatsApp number', p.contactPhone && phone(p.contactPhone), { type: 'tel', maxLength: 30, placeholder: '012-345 6789' }),
        ssm: field('SSM number', p.ssm, { maxLength: 40 }),
        address: field('Address', p.address, { maxLength: 300 }),
        spot: spotter({ known: p.lat == null ? null : { lat: p.lat, lon: p.lon }, changed }),
        kind: window.RakanReach.kind({ lang: 'en', kit: 'rk', owner: true, id: 'rk-' + ++serial, value: p.reach ? 'none' : 'shop', changed: () => { settle(); changed(); } }),
        ways: window.RakanReach.ways({ lang: 'en', kit: 'rk', owner: true, id: 'rk-' + ++serial, value: p.reach?.ways, changed }),
        campuses: chooser(p.reach?.campuses || [], p.id, changed),
        notes: field(p.id ? 'Your notes' : 'Your notes (optional)', p.notes, { maxLength: 500 })
      };
      const goes = () => f.kind.value === 'none';
      const kinds = { shop: [], none: [] }; // what each kind shows
      function settle() {
        for (const node of kinds.shop) node.hidden = goes();
        for (const node of kinds.none) node.hidden = !goes();
      }
      // Each box that is not right yet, with what to say.
      function wrong() {
        return [
          [f.contactName, !f.contactName.value && 'Enter a name.'],
          [f.contactPhone, !phoneOk(f.contactPhone.value) && 'Enter a Malaysian phone number.'],
          [f.ssm, (f.ssm.value.match(/\d/g) || []).length < 5 && 'Enter the SSM number.'],
          ...(goes() ? [[f.ways, f.ways.wrong()], [f.campuses, f.campuses.wrong()]]
            : [[f.address, !f.address.value && 'Enter the address.'], [f.spot, wrongSpot(f.spot.text)?.text]])].filter(([, text]) => text);
      }
      const read = shopId => ({ contactName: f.contactName.value, contactPhone: f.contactPhone.value, ssm: f.ssm.value,
        ...(goes() ? { reach: { ways: f.ways.value, campuses: f.campuses.value }, shopId: null } : { address: f.address.value, ...f.spot.at, shopId }), notes: f.notes.value });
      // The question, then both sets, each in one box.
      function where(shop, none) {
        kinds.shop.push(add(element('div', null, 'rk-kind'), ...shop));
        kinds.none.push(add(element('div', null, 'rk-kind'), f.ways.node, f.campuses.node, ...none));
        settle();
        return [f.kind.node, ...kinds.shop, ...kinds.none];
      }
      return { f, wrong, read, goes, where, onlyShop(node) { kinds.shop.push(node); settle(); return node; } };
    }
    function complainAll(bad) {
      for (const [box, text] of bad) box.complain(text);
      bad[0][0].input.focus();
    }

    // For a shop that agreed in person: one card for each thing to check, and at
    // the end what is still missing.
    function newPartner() {
      const name = field('Shop name', '', { maxLength: 80, hint: 'As on the shop sign or the SSM certificate. It goes on the card students see.' });
      const { f, wrong, read, goes, where: whereIt, onlyShop } = privateFields({}, changed);
      const ssm = choice('checkbox', 'I checked this SSM number', '');
      const address = choice('checkbox', 'I confirmed the address and the pin', '');
      // Optional: without it the shop uploads its certificate on its own page.
      const saw = choice('checkbox', 'I saw the certificate, the name and number match (optional)', '');
      const expiry = certs.expiry();
      const papers = certs.addressTick();
      const seen = add(element('div', null, 'rk-kind'), expiry.node, papers.node);
      const agreed = field('Date the shop agreed to the partner conditions', today(), { type: 'date', max: today() });
      const where = element('p', null, 'rk-where');
      const taken = () => listed();
      const choices = element('div', null, 'rk-listed');
      const takes = element('p', null, 'quiet');
      takes.setAttribute('role', 'status');
      const listedName = 'rk-listed-' + ++serial;
      const left = element('ul', null, 'rk-left');
      const count = element('h3');
      const go = button('Add this shop', 'primary', create);
      let picked = null;
      let offered;

      function compare() {
        const found = nearby(name.value, f.spot.at, data.shops, taken());
        if (picked && !found.some(s => s.shop.id === picked)) picked = null;
        const key = f.spot.at ? found.map(s => s.shop.id + distance(s.km)).join() : null;
        if (key !== offered) {
          offered = key;
          if (!found.length) choices.replaceChildren(element('h3', 'Is this shop already in our list?'), element('p', f.spot.at ? 'No listed shop within 1 km, so this is added as a new shop.' : 'Add the position first. Listed shops near it then show here.', 'quiet'));
          else {
            const options = [...found.map(s => [s.shop.id, `Yes, ${s.shop.name}, ${distance(s.km)} away`]), ['', 'No, it is a new shop']].map(([id, text]) => {
              const option = choice('radio', text, listedName, (picked || '') === id);
              option.input.value = id;
              return option.node;
            });
            choices.replaceChildren(group('Is this shop already in our list?', ...options), takes);
          }
        }
        const same = found.find(s => s.shop.id === picked);
        takes.textContent = same ? `While it is live, the partner card takes the place of ${same.shop.name} on Kedai Berdekatan.` : '';
      }
      // Everything not right yet: the box, what to say, and its name in the list.
      function todo() {
        const spots = f.spot.at && room(f.spot.at, data.partners, data.campuses);
        const bad = new Map(wrong());
        if (spots?.full) bad.set(f.spot, `${spots.full.name} already has ${MOST} partners within ${NEAR_KM} km. Use the waiting list.`);
        if (f.campuses.full) bad.set(f.campuses, noRoom(f.campuses.full));
        return [
          [name, !name.value && 'Enter the shop name.', 'Shop name'],
          [f.contactName, bad.get(f.contactName), 'Contact name'],
          [f.contactPhone, bad.get(f.contactPhone), 'Contact WhatsApp number'],
          [f.ssm, bad.get(f.ssm), 'SSM number'],
          [ssm, !ssm.input.checked, 'Tick: SSM number checked'],
          ...(saw.input.checked ? [[expiry, expiry.wrong(), 'Expiry date of the certificate'], ...(goes() ? [[papers, papers.wrong(), 'Tick: SSM address confirmed']] : [])] : []),
          ...(goes() ? [
            [f.ways, bad.get(f.ways), 'How it gives its service'],
            [f.campuses, bad.get(f.campuses), 'Campuses it can reach']
          ] : [
            [f.address, bad.get(f.address), 'Address'],
            [f.spot, bad.get(f.spot), 'Position on the map'],
            [address, !address.input.checked, 'Tick: address and pin confirmed']]),
          [agreed, !agreed.value && 'Choose the date.', 'Date the shop agreed']].filter(([, text]) => text);
      }
      const visitBox = box => { box.input.scrollIntoView({ block: 'center' }); box.input.focus({ preventScroll: true }); };
      function draw() {
        const spots = f.spot.at && room(f.spot.at, data.partners, data.campuses);
        where.textContent = spots && spots.nearest ? nearest(spots) : '';
        seen.hidden = !saw.input.checked;
        papers.node.hidden = !goes();
        compare();
        const rest = todo();
        count.textContent = rest.length ? `${rest.length} still needed` : 'Ready to add';
        left.hidden = !rest.length;
        left.replaceChildren(...rest.map(([box, , label]) => add(element('li'), button(label, 'link', () => visitBox(box)))));
      }
      function changed() { unsaved = true; draw(); }

      async function create(b) {
        const rest = todo();
        if (rest.length) {
          for (const [box, text] of rest) box.complain?.(text);
          return visitBox(rest[0][0]);
        }
        let made;
        try {
          made = await save(panel, b, 'Adding…', 'partners', { ...read(picked), ssmChecked: true, addressChecked: !goes() || saw.input.checked, agreedOn: agreed.value, ...(saw.input.checked && { certificate: { matches: true, expiresOn: expiry.expiresOn } }) });
        } catch (error) { return failed(error, b); }
        // Added from here on, so nothing below may send it a second time.
        logged();
        unsaved = false;
        let named = true;
        try {
          await refreshPartners();
          const p = data.partners.find(x => x.id === made.id);
          await call('partners/' + at(p.id, 'draft'), { rev: p.rev, content: { ...p.draft, name: name.value } }).catch(() => { named = false; });
          logged();
          await refreshPartners();
          partnerPage(data.partners.find(x => x.id === made.id), 'card');
        } catch {
          await load();
          return notify('Shop added. Open it from the list of shops to go on.');
        }
        if (named) notify('Shop added. It is not published yet.');
        else notify('Shop added, but its name was not saved. Add it on the card.', true);
      }

      const card = (title, ...nodes) => add(element('section', null, 'card rk-part'), title && element('h3', title), ...nodes);
      const cards = [
        element('p', 'For a shop that agreed in person or on WhatsApp. Students see nothing until you publish.', 'rk-when'),
        card('The shop', name.node),
        card('Contact person', element('p', NEVER_SHOWN, 'quiet'), add(element('div', null, 'rk-pair'), f.contactName.node, f.contactPhone.node)),
        card('Check the business', f.ssm.node, ssm.node, saw.node, seen),
        card('Where it is', ...whereIt([f.address.node, f.spot.panel, f.spot.head, f.spot.frame, where, f.spot.links, address.node],
          [element('p', 'No address is typed or kept here. The SSM address is checked on its certificate.', 'quiet')])),
        onlyShop(card(null, choices)),
        card('Agreement', agreed.node, f.notes.node),
        card(null, count, left, add(element('div', null, 'rk-acts'), go), element('p', 'Next: fill in the card, then publish.', 'quiet'))];
      const head = page('Add a shop', null, {}, ...cards);
      choices.addEventListener('change', event => { picked = event.target.value || null; });
      for (const kind of ['input', 'change']) panel.firstElementChild.addEventListener(kind, changed);
      draw();
      head.focus({ preventScroll: true });
      scrollTo(0, 0);
    }

    // --- one shop ---
    async function reopen(id, text, tab) {
      logged();
      await refreshPartners();
      const p = data?.partners.find(item => item.id === id);
      if (p) partnerPage(p, tab, true);
      notify(text);
    }
    // Leaving a form with changes: say what to do, and show where.
    function held() {
      notify(uploading ? 'Wait until the photo is added.' : panel.querySelector('.am-form') ? 'Send or clear your message first.' : panel.querySelector('.ab-form') ? 'Save this branch or press Cancel first.' : 'Save or discard your changes first.', true);
      const bar = panel.querySelector('.rk-save');
      if (!bar) return;
      bar.classList.remove('nudge');
      void bar.offsetWidth;
      bar.classList.add('nudge');
    }
    // From another card: never over a form that is still being edited.
    function openShop(p, tab) {
      if (!unsaved && !uploading) return partnerPage(p, tab);
      visit();
      held();
    }

    const SHOP_TABS = { summary: ['Summary', summaryTab], card: ['Shop card', cardTab], branches: ['Branches', branches.tab], period: ['Period', periodTab], private: ['Private', privateTab] };
    // stay: the same shop drawn again, so the page does not jump.
    function partnerPage(p, now = 'summary', stay) {
      last = p.id;
      unsaved = false;
      // Photo links are new on every load, so they do not count as a change.
      const facts = shop => JSON.stringify({ ...shop, photoUrls: null });
      renew = () => { if (!unsaved && !uploading && facts(newest()) !== facts(p)) partnerPage(newest(), now, true); };
      const base = 'rk-' + ++serial;
      const keys = Object.keys(SHOP_TABS).filter(key => key !== 'branches' || branches.hasTab(p));
      if (!keys.includes(now)) now = 'summary';
      const tabs = element('div', null, 'rk-tabs');
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', 'Shop page');
      const holder = element('div', null, 'rk-panel');
      holder.id = base;
      holder.setAttribute('role', 'tabpanel');
      let form = null;

      // For a certificate: this page, never over a form that is being edited.
      const here = {
        busy() { if (unsaved || uploading) held(); return unsaved || uploading; },
        saved: text => reopen(p.id, text, now).catch(load)
      };
      const publish = p.state === 'draft' ? publishSteps(p, trouble, here, part => {
        if (now !== 'card') {
          if (unsaved || uploading) return held();
          draw('card');
        }
        const box = holder.querySelector(`[data-part="${part}"]`);
        box.scrollIntoView({ block: 'center' });
        box.focus({ preventScroll: true });
      }) : publishLine(p, trouble);
      const newest = () => data?.partners.find(item => item.id === p.id) || p;
      const discard = button('Discard', 'outline', () => { if (uploading) return held(); partnerPage(newest(), now, true); });
      const keep = button('Save', 'primary', async b => {
        if (uploading) return held();
        const what = form();
        if (!what) return;
        try { await save(panel, b, 'Saving…', 'partners/' + at(p.id, what.path), what.body); } catch (error) { return trouble(error, b); }
        if (what.renumbered) {
          const { card, to } = what.renumbered;
          renumbered = { id: p.id, card };
          // The API has answered a request for this very number.
          if (data) data.requests = data.requests.filter(r => !(r.partnerId === p.id && r.kind === 'number' && r.value === to));
        }
        await reopen(p.id, what.text, now).catch(load);
        if (!what.renumbered) return;
        const said = panel.querySelector('.rk-moved .rk-done');
        said?.scrollIntoView({ block: 'center' });
        said?.focus({ preventScroll: true });
      });
      const bar = add(element('div', null, 'rk-save'), element('span', 'Not saved yet'), discard, keep);
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', 'Your changes');
      bar.inert = true;

      const ui = {
        dirty() { unsaved = true; bar.classList.add('open'); bar.inert = false; publish.draw(); },
        form(read) { form = read; },
        again: publish.draw,
        here,
        go: name => go(name, true)
      };
      function go(name, focus) {
        if (name !== now && (unsaved || uploading)) return held();
        if (name !== now) draw(name);
        if (focus) tabs.children[keys.indexOf(name)].focus({ preventScroll: true });
      }
      function draw(name) {
        now = name;
        form = null;
        if (name !== 'private' || renumbered?.id !== p.id) renumbered = null;
        keys.forEach((key, index) => {
          const node = tabs.children[index];
          node.setAttribute('aria-selected', key === name);
          node.tabIndex = key === name ? 0 : -1;
        });
        holder.setAttribute('aria-labelledby', base + '-' + name);
        holder.replaceChildren(SHOP_TABS[name][1](p, ui));
      }
      for (const key of keys) {
        const node = button(SHOP_TABS[key][0], '', () => go(key));
        node.id = base + '-' + key;
        node.setAttribute('role', 'tab');
        node.setAttribute('aria-controls', base);
        tabs.append(node);
      }
      tabs.addEventListener('keydown', event => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        const to = event.key === 'Home' ? 0 : event.key === 'End' ? keys.length - 1 : step && (keys.indexOf(now) + step + keys.length) % keys.length;
        if (to == null) return;
        event.preventDefault();
        go(keys[to], true);
      });

      // Changed somewhere else since this page was opened: never overwritten.
      function trouble(error, b) {
        if (error.detail !== 'stale') return failed(error, b);
        const fresh = refreshPartners();
        if (unsaved) {
          fresh.catch(() => {});
          notify('This shop was changed in another tab. Discard your changes to see the newest version.', true);
          return b.focus({ preventScroll: true });
        }
        return fresh.then(() => {
          partnerPage(newest(), now, true);
          notify('This shop was changed in another tab. This is the newest version.', true);
        }).catch(load);
      }

      draw(now);
      const head = page(shopName(p), badge(...STATES[p.state]), {}, element('p', period(p), 'rk-when'), publish.node, tabs, holder);
      if (p.state !== 'ended') head.parentElement.append(add(button('', 'outline am-one', () => (unsaved || uploading ? held() : messages.compose(p))), icon('chat'), 'Message'));
      panel.append(bar);
      if (stay) {
        panel.firstElementChild.classList.add('still');
        return go(now, true);
      }
      head.focus({ preventScroll: true });
      scrollTo(0, 0);
    }

    // What stops this shop from being published, or the button. Gone when
    // students already see everything.
    function publishButton(p, trouble) {
      return button(p.live ? 'Publish changes' : 'Publish', 'primary', async b => {
        try { await save(panel, b, 'Publishing…', 'partners/' + at(p.id, 'publish'), { rev: p.rev }); } catch (error) {
          if (error.detail?.missing) return notify('Still needed: ' + list(error.detail.missing, p) + '.', true);
          return trouble(error, b);
        }
        await reopen(p.id, p.live ? 'Published.' : 'Published. Students can see this shop now.').catch(load);
      });
    }
    function publishLine(p, trouble) {
      const go = publishButton(p, trouble);
      const why = element('p');
      why.id = 'rk-' + ++serial;
      go.setAttribute('aria-describedby', why.id);
      const node = add(element('div', null, 'rk-publish'), why, go);
      const need = p.missing.filter(key => key !== 'certificate');
      function draw() {
        node.hidden = p.state === 'live' && !p.changed;
        go.hidden = unsaved;
        go.disabled = p.missing.length > 0;
        why.textContent = unsaved ? 'Save or discard your changes before you publish.'
          : need.length ? 'To publish, add: ' + list(need, p) + '.'
          : p.missing.length ? 'To publish, check its SSM certificate first. It is under Private.'
          : p.live ? 'Students see the old version until you publish.' : 'Show the card to the shop before you publish.';
      }
      draw();
      return { node, draw };
    }

    // A shop students can't see yet: what is left before they can, part by part.
    // fill(part) goes to that part of the card.
    function publishSteps(p, trouble, here, fill) {
      const go = publishButton(p, trouble);
      const why = element('p');
      why.id = 'rk-' + ++serial;
      go.setAttribute('aria-describedby', why.id);
      const title = element('h3');
      const need = element('p');
      const parts = element('div', null, 'rk-parts');
      const letter = element('div', null, 'rk-inside');
      const invite = !p.hasPassword && button('Send login link', 'outline', async b => {
        b.disabled = true;
        await sendLink(letter, { id: p.id, shopName: shopName(p), contactPhone: p.contactPhone }, 'approved', 'outline', () => letter.querySelector('a').focus({ preventScroll: true }));
        b.disabled = false;
      });
      const mark = (node, number, done) => { node.classList.toggle('done', done); node.firstChild.replaceChildren(done ? icon('tick') : String(number)); };
      const row = (name, ...more) => add(element('li'), element('span', null, 'rk-num'), add(element('div'), element('strong', name), ...more));
      const added = row('Shop added', element('p', 'Details checked and agreement dated.'));
      const fillIn = row('Fill in the card', need, parts, add(element('div', null, 'rk-acts'), invite), letter);
      const paper = p.certificate && row('SSM certificate', ...certs.step(p, here));
      const last = row('Publish', why, add(element('div', null, 'rk-acts'), go));
      const node = add(element('section', null, 'card rk-steps'), title, add(element('ol'), added, fillIn, paper, last));
      function draw() {
        const c = p.draft;
        const n = p.missing.filter(key => key !== 'certificate').length;
        const unchecked = p.missing.includes('certificate');
        const steps = 1 + !!n + unchecked;
        title.textContent = `${steps} ${steps === 1 ? 'step' : 'steps'} to go live`;
        need.textContent = n ? `${n} still needed. Tap one to fill it in${invite ? ', or let the shop do it with its login link' : ''}.` : 'Everything needed is there.';
        const all = [...['name', 'place', 'hours', 'whatsapp', 'services'].map(key => [key, !p.missing.includes(key)]),
          ...(p.missing.includes('pricesOn') ? [['pricesOn', false]] : []), ['photos', c.photos.length > 0, true], ['offer', !!c.offer, true]];
        parts.replaceChildren(...all.map(([key, done, optional]) => {
          const label = (key === 'hours' && p.reach ? 'Service hours' : PARTS[key]) + (optional && !done ? ' (optional)' : '');
          const b = button('', 'outline', () => fill(key));
          b.classList.toggle('done', done);
          return add(b, done && icon('tick'), label, done && element('span', ', done', 'sr-only'));
        }));
        mark(added, 1, true);
        mark(fillIn, 2, !n);
        if (paper) mark(paper, 3, !unchecked);
        mark(last, paper ? 4 : 3, false);
        go.hidden = unsaved;
        go.disabled = n > 0 || unchecked;
        why.textContent = unsaved ? 'Save or discard your changes before you publish.' : n ? 'Opens when the card is ready.' : unchecked ? 'Check the SSM certificate first.'
          : p.startsOn || p.plan === 'paid' ? 'Students see the card at once.' : 'Students see the card at once, and the free 3 months start.';
      }
      draw();
      return { node, draw };
    }

    // The student's card in short, in English, with nothing to press. Everything
    // a shop typed goes in as text. The full card is rakan-cards.js.
    function preview(p) {
      const node = element('article', null, 'rk-preview');
      let image = null;
      function draw(c) {
        const src = c.photos[0] && p.photoUrls[c.photos[0].id]?.card;
        if (!src) image = null;
        else if (!image || image.src !== src) image = Object.assign(element('img'), { src, alt: '' });
        const hidden = c.pricesOn && today() > addMonths(c.pricesOn, PRICES_HIDE_MONTHS);
        const offer = c.offer && (c.offer.en || c.offer.ms);
        const hours = window.ShopInfo.hoursText(c.hours, 'en');
        const prices = element('dl');
        for (const s of c.services) add(prices, add(element('div'), element('dt', SERVICES[s.key] || s.key), element('dd', hidden ? 'Ask the shop' : price(s.priceRm))));
        node.replaceChildren();
        add(node, image, element('h3', c.name || 'No name yet'), p.reach && element('p', NO_SHOP, 'rk-noshop'),
          c.place && element('p', p.reach ? window.ShopInfo.around(c.place, 'en') : c.place, 'rk-place'), p.reach && element('p', how(p.reach.ways)),
          offer && add(element('p', null, 'rk-offer'), element('strong', offer), c.offer.code && element('small', 'Code ' + c.offer.code)),
          c.services.length > 0 && prices, hours && element('p', hours),
          add(element('p', null, 'rk-calls'), c.whatsapp && element('span', 'WhatsApp'), !p.reach && element('span', 'Directions'), c.phone && element('span', 'Call')),
          window.ShopLinks.line(c.links, { lang: 'en', shop: c.name || 'this shop' }));
      }
      return { node, draw };
    }

    function summaryTab(p, ui) {
      const card = element('section', null, 'card');
      const [now, was] = [p.taps.thisMonth, p.taps.lastMonth];
      if (p.sentAt && p.state !== 'ended') add(card, add(element('p', null, 'rk-line rk-note'), p.live ? 'This shop sent changes.' : 'This shop sent its page.', inPage('Check them on Today', '#today')));
      add(card, add(element('header', null, 'rk-head'), element('h3', 'This month'), p.startsOn && now.open > was.open && element('span', 'Up from last month', 'rk-up')));
      if (!p.startsOn) add(card, element('p', 'Numbers start when the shop goes live.'));
      else {
        // Its own links: only for a shop that has or had them.
        const linked = window.ShopLinks.kinds((p.live || p.draft).links).length || now.website + now.social + was.website + was.social > 0;
        const rows = [['Opened', 'open'], ...(p.reach ? [] : [['Directions', 'directions']]), ['WhatsApp', 'whatsapp'], ['Calls', 'phone'], ['Code views', 'code'], ...(linked ? [['Website', 'website'], ['Social media', 'social']] : [])];
        const most = Math.max(1, ...rows.flatMap(([, key]) => [now[key], was[key]]));
        const bar = n => { const node = element('i'); node.style.width = 100 * n / most + '%'; return node; };
        const chart = element('dl', null, 'rk-versus');
        for (const [name, key] of rows) add(chart, add(element('div'), element('dt', name), add(element('dd'), add(element('span'), bar(now[key]), bar(was[key])), element('b', String(now[key])), element('small', '/ ' + was[key]))));
        const [y, m] = today().split('-').map(Number);
        const month = new Intl.DateTimeFormat('ms-MY', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 2, 1)));
        const report = `Hai, ini laporan ${month} untuk ${shopName(p)} di SiswaSpecs. Kad dibuka: ${was.open}. WhatsApp: ${was.whatsapp}.${p.reach ? '' : ` Arah: ${was.directions}.`} Telefon: ${was.phone}. Kod dilihat: ${was.code}.${linked ? ` Laman web: ${was.website}. Media sosial: ${was.social}.` : ''}${branches.report(p)} Ini jumlah tekanan sahaja, kami tidak tahu siapa yang menekan.`;
        add(card, chart, element('p', 'Gold is this month, grey is the whole of last month.', 'quiet'), branches.byBranch(p),
          p.state !== 'ended' && add(element('div', null, 'rk-acts'), link("Send last month's report", whatsapp(p.contactPhone, report), 'outline')));
      }
      const near = p.state !== 'ended' && !p.reach && [p, ...liveOf(p)].map(place => room(place, data.partners, data.campuses, p.id)).sort((a, b) => a.km - b.km)[0];
      const goesTo = p.reach && p.state !== 'ended' && new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(p.reach.campuses.map(campusName));
      const far = goesTo ? element('p', `Shown to students at ${goesTo}, to those within ${NEAR_KM} km of a campus on this list, and in searches for its area or name.`, 'quiet rk-far') : near && near.nearest && near.km > NEAR_KM && element('p', `The nearest campus is ${near.nearest.name}, ${distance(near.km)} away. Students see this card when they search for its area or use their own location within ${NEAR_KM} km of the shop.`, 'quiet rk-far');
      const see = preview(p);
      see.draw(p.live || p.draft);
      return add(element('div', null, 'rk-duo'), add(card, far),
        add(element('section', null, 'card'), element('h3', p.live ? 'What students see' : 'What students will see'), see.node, add(element('div', null, 'rk-acts'), button('Edit the card', 'outline', () => ui.go('card')))));
    }

    function loginCard(p) {
      const card = element('section', null, 'card');
      const letter = element('div', null, 'rk-inside');
      const make = button(p.hasPassword ? 'Make a new password link' : 'Make a login link', 'outline', async b => {
        b.disabled = true;
        await sendLink(letter, { id: p.id, shopName: shopName(p), contactPhone: p.contactPhone }, p.hasPassword ? 'link' : 'approved', 'outline', () => letter.querySelector('a').focus({ preventScroll: true }));
        b.disabled = false;
      });
      const out = ask('Log this shop out on every phone and computer? Its password stays the same.', 'Log out everywhere', async b => {
        try { await save(card, b, 'Saving…', 'partners/' + at(p.id, 'logout'), {}); } catch (error) { return failed(error, b); }
        logged();
        out.node.hidden = true;
        everywhere.focus({ preventScroll: true });
        notify('Logged out everywhere.');
      });
      const everywhere = p.hasPassword && button('Log out everywhere', 'outline', b => out.open(b));
      return add(card, element('h3', 'Login'), element('p', p.hasPassword ? `The shop logs in with ${phone(p.contactPhone)} and its own password.` : 'The shop has not set a password yet.'),
        add(element('div', null, 'rk-acts'), make, everywhere), out.node, letter, element('p', 'A link works once, for 3 days. A new link replaces the last one.', 'quiet'));
    }

    // What each tab with a form gets: dirty() shows the save bar, form(read) says
    // what Save sends (null while something is wrong), again() after a photo.
    function cardTab(p, ui) {
      const c = p.draft;
      const card = element('section', null, 'card');
      const labels = Object.fromEntries(Object.entries(LABELS).filter(([key]) => !p.reach || AWAY.includes(key)));
      const name = field('Shop name', c.name, { maxLength: 80 });
      const place = areaBox('Area', c.place, 'Shown under the name with the state, for example: Cheras');
      const ring = field('Phone number to call', c.phone && phone(c.phone), { type: 'tel', maxLength: 30, hint: 'Leave empty to show no call button.' });
      const chat = field('WhatsApp number on the card', c.whatsapp && phone(c.whatsapp), { type: 'tel', maxLength: 30, hint: 'Students see this one. Ask the shop if it should differ from the contact number.' });

      const hours = weekBox(c.hours, p.reach);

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

      const Links = window.ShopLinks;
      const links = Links.KINDS.map(kind => ({ kind, box: field(Links.names('en')[kind], c.links?.[kind] && Links.typed(kind, c.links[kind]), { placeholder: kind === 'website' ? 'kedaicontoh.com.my' : Links.short(kind, 'kedaicontoh'), autocapitalize: 'none', spellcheck: false }) }));
      const linked = () => Object.fromEntries(links.map(l => [l.kind, Links.read(l.kind, l.box.value, 'en').value]).filter(([, value]) => value));

      // Photos: adding one saves it at once; order, labels and removals wait for Save.
      let photos = c.photos.map(photo => ({ ...photo }));
      const strip = element('ul', null, 'rk-photos');
      const see = preview(p);
      const changed = () => { ui.dirty(); draw(); };
      const draw = () => see.draw({
        name: name.value, place: window.ShopInfo.joinPlace(place.area.value, place.state.input.value), hours: hours.value,
        phone: phoneOk(ring.value) && ring.value, whatsapp: phoneOk(chat.value) && chat.value,
        services: services.filter(s => s.tick.checked).map(s => ({ key: s.key, priceRm: s.price.value || null })), pricesOn: pricesOn.value,
        offer: { ms: offer.value, en: offerEn.value, code: code.value }, photos, links: linked()
      });
      function drawPhotos() {
        strip.replaceChildren(...photos.map((photo, index) => {
          const item = element('li');
          const src = p.photoUrls[photo.id]?.card;
          const image = src ? Object.assign(element('img'), { src, alt: LABELS[photo.label] }) : element('p', 'No preview', 'quiet');
          const label = element('select');
          label.setAttribute('aria-label', `What photo ${index + 1} shows`);
          for (const [key, text] of Object.entries({ [photo.label]: LABELS[photo.label], ...labels })) label.append(new Option(text, key));
          label.value = photo.label;
          label.addEventListener('change', () => { photo.label = label.value; changed(); });
          const cover = index === 0 ? element('span', 'Main photo', 'rk-cover')
            : button('Make main', 'link', () => { photos = [photo, ...photos.filter(x => x !== photo)]; changed(); drawPhotos(); strip.querySelector('select').focus(); });
          const remove = button('Remove', 'link danger', () => { photos = photos.filter(x => x !== photo); changed(); drawPhotos(); (strip.querySelector('select') || file).focus(); });
          return add(item, image, label, add(element('div', null, 'rk-acts'), cover, remove));
        }));
        more.hidden = photos.length >= 5;
      }
      const kind = select('What the new photo shows', labels);
      const file = Object.assign(element('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp', id: 'rk-' + ++serial });
      const fileLabel = element('label', 'Add a photo');
      fileLabel.htmlFor = file.id;
      const more = add(element('div', null, 'rk-pair'), kind.node, add(element('div', null, 'rk-field'), fileLabel, file));
      const photoNote = element('p', null, 'quiet');
      photoNote.setAttribute('role', 'status');
      file.addEventListener('change', async () => {
        if (!file.files[0]) return;
        photoNote.textContent = 'Adding photo…';
        file.disabled = uploading = true;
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
          draw();
        } catch (error) {
          photoNote.textContent = '';
          if (error.status === 422) notify("That photo can't be read. Choose a JPG, PNG or WebP photo.", true);
          else failed(error);
        }
        file.value = '';
        file.disabled = uploading = false;
        ui.again();
      });

      function read() {
        const bad = [];
        const complain = (box, text) => { box.complain(text); bad.push(box.input); };
        const line = place.read();
        if (!line) bad.push(place.first);
        for (const box of [ring, chat]) if (box.value && !phoneOk(box.value)) complain(box, 'Enter a Malaysian phone number.');
        const late = hours.wrong();
        if (late) bad.push(late);
        const chosen = services.filter(s => s.tick.checked);
        const zero = chosen.find(s => s.price.value && Number(s.price.value) < 1);
        servicesError.textContent = zero ? 'A price starts at RM1. Leave it empty for By quote.' : '';
        servicesError.hidden = !servicesError.textContent;
        if (zero) bad.push(zero.price);
        const hasOffer = offer.value || offerEn.value || code.value;
        if (hasOffer && !offer.value) complain(offer, 'Enter the offer in Malay.');
        if (hasOffer && !/^[A-Z0-9]{3,12}$/.test(code.value)) complain(code, 'Enter a code of 3 to 12 letters and numbers.');
        for (const l of links) { const { wrong: text } = Links.read(l.kind, l.box.value, 'en'); if (text) complain(l.box, text); }
        if (bad.length) { bad[0].focus(); return null; }
        const prices = chosen.some(s => s.price.value);
        return {
          name: name.value || null, place: line, hours: hours.value,
          phone: ring.value || null, whatsapp: chat.value || null,
          services: chosen.map(s => ({ key: s.key, priceRm: s.price.value ? Number(s.price.value) : null })),
          pricesOn: prices && pricesOn.value || null,
          offer: hasOffer ? { ms: offer.value, en: offerEn.value || null, code: code.value } : null,
          photos: photos.map(({ id, label }) => ({ id, label })), links: linked()
        };
      }
      ui.form(() => {
        const content = read();
        return content && { path: 'draft', body: { rev: p.rev, content }, text: 'Shop card saved.' };
      });
      for (const kindOf of ['input', 'change']) card.addEventListener(kindOf, event => { if (event.target !== file && event.target !== kind.input) changed(); });
      drawPhotos();
      draw();
      add(card, element('p', 'What students see. Saving does not publish.', 'quiet'),
        name.node, add(element('div', null, 'rk-pair'), place.area.node, place.state.node), add(element('div', null, 'rk-pair'), chat.node, ring.node),
        group(p.reach ? 'Service hours' : 'Opening hours', ...hours.nodes),
        group('Services and prices', element('p', 'The starting price for labour only. Students are told parts are not included. Leave it empty for “By quote”.', 'quiet'), ...services.map(s => s.node), servicesError),
        pricesOn.node,
        group('Student offer', offer.node, offerEn.node, code.node),
        group('Website and social media', element('p', "All optional. The shop's own website and accounts, not Shopee or Lazada. Empty a box to take the link off the card.", 'quiet'),
          add(element('div', null, 'rk-pair'), ...links.map(l => l.box.node))),
        group('Photos, up to 5', element('p', `The main photo should show ${p.reach ? 'its work or tools' : 'the shop sign'}. Avoid faces, screens with personal data and price posters.`, 'quiet'), strip, more, photoNote));
      // Where "Fill in the card" goes for each part.
      for (const [part, box] of Object.entries({ name: name.input, place: place.area.input, hours: hours.first, whatsapp: chat.input, services: services[0].tick, pricesOn: pricesOn.input, photos: c.photos.length >= 5 ? strip.querySelector('select') : file, offer: offer.input })) box.dataset.part = part;
      return add(element('div', null, 'rk-duo'), card, add(element('div', null, 'rk-see'), element('h3', 'Live preview'), see.node));
    }

    function periodTab(p, ui) {
      const card = element('section', null, 'card');
      const plan = select('Plan', { trial: 'Free', paid: 'Paid' }, p.plan);
      const amount = field('Amount paid, RM', p.amountRm, { inputMode: 'numeric', maxLength: 4 });
      const paidOn = field('Paid on', p.paidOn, { type: 'date', max: today() });
      const latest = inDays(750); // the API takes no later day (LONGEST_TERM)
      const ends = field('Last day', p.endsOn, { type: 'date', max: latest });
      const paid = add(element('div', null, 'rk-pair'), amount.node, paidOn.node);
      const draw = () => { paid.hidden = plan.input.value !== 'paid'; };
      plan.input.addEventListener('change', draw);
      draw();
      // Filled in for you to check. Nothing is sent until Save.
      const more = (text, months, rm) => button(text, 'outline', () => {
        plan.input.value = 'paid';
        amount.input.value = rm;
        paidOn.input.value = today();
        ends.input.value = addMonths(p.endsOn > today() ? p.endsOn : today(), months);
        for (const box of [amount, paidOn, ends]) box.complain('');
        draw();
        ui.dirty();
      });
      for (const kind of ['input', 'change']) card.addEventListener(kind, ui.dirty);
      ui.form(() => {
        const isPaid = plan.input.value === 'paid';
        const bad = [[amount, isPaid && !(Number(amount.value) >= 1) && 'Enter the amount.'], [paidOn, isPaid && !paidOn.value && 'Choose the date.'], [ends, !ends.value ? 'Choose the last day.' : ends.value > latest && `Choose ${day(latest)} or earlier.`]].filter(([, text]) => text);
        for (const [box, text] of bad) box.complain(text);
        if (bad.length) { bad[0][0].input.focus(); return null; }
        return { path: 'term', body: { plan: plan.input.value, endsOn: ends.value, ...(isPaid && { amountRm: Number(amount.value), paidOn: paidOn.value }) }, text: 'Period saved.' };
      });
      return add(card, element('h3', period(p)), life(p), branches.places(p), element('p', 'RM30 a month or RM300 a year. The card stays up 7 days after the last day.', 'quiet'),
        p.endsOn && add(element('div', null, 'rk-acts'), more('Add 1 month', 1, 30), more('Add 1 year', 12, 300)), plan.node, paid, ends.node);
    }

    function privateTab(p, ui) {
      const card = element('section', null, 'card');
      const { f, wrong, read, goes, where, onlyShop } = privateFields(p, ui.dirty);
      const taken = listed(p.id);
      const shops = data.shops.filter(shop => !taken.includes(shop.id)).sort((a, b) => a.name.localeCompare(b.name));
      const listing = select('Same shop in our list', { '': 'Not in our list', ...Object.fromEntries(shops.map(s => [s.id, `${s.name}, ${s.city || s.state}`])) }, p.shopId || '');
      for (const kind of ['input', 'change']) card.addEventListener(kind, ui.dirty);
      // A shop that closes its premises: only the owner can have seen its address.
      const home = !p.reach && certs.addressTick();
      // Under the number: what a new one changes, or that the card has another.
      const goesToo = element('p', null, 'rk-differs');
      goesToo.setAttribute('role', 'status');
      const next = () => (phoneOk(f.contactPhone.value) ? digits(f.contactPhone.value) : p.contactPhone);
      function sayNumber() {
        const wanted = data.requests.find(r => r.partnerId === p.id && r.kind === 'number');
        const now = element('p', null, 'rk-differs');
        const shown = (p.live || p.draft).whatsapp;
        if (p.state !== 'ended' && next() !== p.contactPhone) sayWhatGoes(now, p, next(), wanted?.value === next());
        else if (shown && shown !== p.contactPhone) add(now, `The card shows ${phone(shown)}.`, button('Edit the card', 'link', () => ui.go('card')));
        if (now.textContent === goesToo.textContent) return; // said already
        goesToo.className = now.className;
        goesToo.replaceChildren(...now.childNodes);
      }
      f.contactPhone.node.append(goesToo);
      f.contactPhone.input.addEventListener('input', sayNumber);
      sayNumber();
      ui.form(() => {
        const bad = wrong();
        if (home && goes() && home.wrong()) bad.push([home, home.wrong()]);
        if (bad.length) return complainAll(bad);
        return { path: 'details', body: read(listing.input.value || null), text: 'Details saved.',
          renumbered: next() !== p.contactPhone && { card: goesWith(p, next()).chat, to: next() } };
      });
      add(card, element('h3', 'Private details'), element('p', `${NEVER_SHOWN} Agreed ${day(p.agreedOn)}, ${p.certificate ? '' : `SSM checked ${day(p.ssmCheckedOn)}, `}${p.reach ? 'SSM address' : 'address'} ${p.addressCheckedOn ? 'checked ' + day(p.addressCheckedOn) : 'not checked yet'}.`, 'quiet'), f.contactName.node, f.contactPhone.node, f.ssm.node, ...where([f.address.node, f.spot.head, f.spot.frame, f.spot.links, f.spot.panel],
        home ? [home.node, element('p', 'Ask for a new certificate, look at the address on it, then tick this. Do not type a home address anywhere.', 'quiet')] : []), onlyShop(listing.node), f.notes.node);
      const duo = add(element('div', null, 'rk-duo'), card, add(element('div', null, 'rk-side'), p.certificate && certs.card(p, ui.here), p.state !== 'ended' && loginCard(p), endCard(p)));
      return renumbered && p.state !== 'ended' ? add(element('div', null, 'rk-body'), numberCard(p), duo) : duo;
    }
    // After a new login number: tell the shop, on that number. Without a
    // password it needs a new login link, because the one it has stopped working.
    function numberCard(p) {
      const shop = { id: p.id, shopName: shopName(p), contactPhone: p.contactPhone, card: renumbered.card };
      const gold = p.state === 'live' && !p.changed ? 'primary' : 'outline'; // otherwise Publish is
      const node = element('section', null, 'card rk-moved');
      if (p.hasPassword) return add(node, done(`Number changed. The shop now logs in with ${phone(p.contactPhone)}.`), ...send(shop, 'number', gold));
      const letter = element('div', null, 'rk-inside');
      const make = button('Make a new login link', gold, b => {
        b.disabled = true;
        return sendLink(letter, shop, 'approved', gold, () => letter.querySelector('a').focus({ preventScroll: true }));
      });
      add(letter, element('p', 'This shop has no password yet. A login link you sent before no longer works.'), add(element('div', null, 'rk-acts'), make));
      return add(node, done(`Number changed to ${phone(p.contactPhone)}.`), letter);
    }

    function endCard(p) {
      const card = element('section', null, 'card');
      const acts = element('div', null, 'rk-acts');
      const offer = (label, question, yes, path, text) => {
        const sure = ask(question, yes, async b => {
          try { await save(card, b, 'Saving…', 'partners/' + at(p.id, path), {}); } catch (error) { return failed(error, b); }
          if (path !== 'delete') return reopen(p.id, text, 'private').catch(load);
          logged();
          await refreshPartners().catch(() => {});
          last = null;
          show(true);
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

    addEventListener('beforeunload', event => { if (unsaved || uploading) event.preventDefault(); });

    // Everything here that waits for the owner, each with its own card (Today).
    const ASKS = { password: ['Forgot password', 'key'], address: ['', 'pin'], number: ['Wants a new WhatsApp number', 'phone'], continue: ['Wants to continue', 'clock'] };
    function jobs() {
      if (!data) return [];
      const mine = version;
      // of: what else the card was built from, so it is built again when that changes.
      const job = (key, shape, title, sub, at, card, of = '') => ({ key, group: 'shops', icon: shape, title, sub, at, wait: true, ref: mine + String(of), card, stays: () => mine === version });
      return [
        ...data.waiting.filter(app => app.status === 'new').map(app => job('application:' + app.id, 'shop', app.shopName, `Wants to be a partner, ${app.reach ? 'no physical shop, ' : ''}${app.area}`, app.createdAt, () => applicationCard(app, true, true).node)),
        ...sent().map(p => job('change:' + p.id, 'edit', shopName(p), p.live ? 'Changed its page' : 'Sent its new page', p.sentAt, () => changeCard(p).node, p.missing.includes('certificate') ? p.certificate?.file || p.certificate?.state : '')),
        ...certs.jobs(data.partners).map(one => job(...one)),
        ...branches.jobs(data.partners).map(one => job(...one)),
        ...data.requests.map(r => job('request:' + r.id, ASKS[r.kind][1], r.shopName || 'No name yet', r.kind === 'address' ? MOVES[moving(r)].ask : ASKS[r.kind][0], r.createdAt, () => requestCard(r)))
      ];
    }
    // The partner shops in short: how many are live, which end within 14 days
    // and whose prices are 3 months old (the API counts the same way).
    function glance() {
      if (!data) return null;
      const on = data.partners.filter(p => p.state === 'live');
      return {
        live: on.length,
        ending: on.filter(endsSoon).map(p => ({ id: p.id, name: shopName(p), ends: day(p.endsOn) })),
        prices: on.filter(p => p.live?.pricesOn && monthsAgo(p.live.pricesOn) >= 3).map(p => ({ id: p.id, name: shopName(p), months: monthsAgo(p.live.pricesOn) })),
        // One shop, or the list. A shop card being edited stays as it is.
        open(shop) {
          const p = shop && data?.partners.find(item => item.id === shop.id);
          if (!data) return visit();
          if (p) return openShop(p);
          visit();
          if (unsaved || uploading) return;
          show();
        }
      };
    }

    return {
      // The small parts, for the other cards that wait for the owner (admin-aid.js).
      kit: { add, icon, badge, button, link, field, choice, group, facts, ask, done, save },
      load,
      jobs,
      glance,
      state: () => state,
      unsaved: () => unsaved,
      // For the log: the name of a shop or an application, if it is still here.
      nameOf(kind, id) {
        if (!data) return '';
        if (kind === 'application') return [...data.waiting, ...data.rejected].find(app => app.id === id)?.shopName;
        const p = data.partners.find(item => item.id === id);
        return p && (p.draft.name || p.live?.name);
      },
      // Drawn again only if something changed on Today, so a message that is
      // not sent yet stays. One open shop stays open.
      shown() { if (!data) return; if (paged) renew?.(); else if (stale) show(); },
      clear() { run++; data = null; state = 'loading'; version++; unsaved = false; paged = false; find = ''; only = 'all'; last = renew = renumbered = null; header(false); panel.replaceChildren(); }
    };
  }

  window.RakanAdmin = { start, week, hoursFrom, position, wrongSpot, mapUrl, similar, nearby, room, branchRoom, seats, goesWith, message, whatsapp, phone, addMonths, left };
})();
