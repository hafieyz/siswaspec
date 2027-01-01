/* Admin, laptop aid (docs/specs/laptop-aid.md): what waits on Today, and the
   page with the list. What OpenBot sent is put here as text. The API checks
   everything again; the rules here only say sooner what is wrong. */
(() => {
  'use strict';

  const GIVES = { laptop: ['Laptop', 'Laptop worth'], voucher: ['Voucher for a laptop', 'Voucher worth'], money: ['Money for a laptop', 'Money for a laptop,'] };
  const WHO = {
    native: 'From that state', b40: 'B40 family', b40m40: 'B40 or M40 family', muslim: 'Muslim student', year1: 'First year',
    left3: 'At least 3 semesters left', degree: 'Diploma or degree', once: 'Never had a laptop from the government'
  };
  const WIDE = { all: 'All of Malaysia', uni: 'One university' }; // places that are not a state
  const MOST = 50000; // ringgit
  const LATE_MS = 48 * 60 * 60 * 1000; // OpenBot looks every day

  const longDay = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  const day = value => longDay.format(new Date(value)); // "2027-01-20", no clock in it
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());

  // A government's or a university's address in Malaysia.
  function official(url) {
    try { return /\.(gov|edu)\.my$/.test(new URL(url).hostname); } catch { return false; }
  }
  const host = url => new URL(url).hostname;
  const ringgit = text => text.replace(/^rm|[\s,]/gi, '');

  // What is wrong in the form, by box. v: what each box holds, as text.
  function wrong(v, now) {
    const faults = {};
    const last = (Number(now.slice(0, 4)) + 3) + now.slice(4);
    const likely = date => date >= '2020-01-01' && date <= last;
    if (!v.place) faults.place = 'Choose where it is for.';
    if (v.place === 'uni' && !v.uni) faults.uni = 'Write which university.';
    if (!v.ms) faults.ms = 'Write its name.';
    if (!v.giver) faults.giver = 'Write who gives it.';
    if (v.amount && !(/^\d+$/.test(ringgit(v.amount)) && ringgit(v.amount) >= 1 && ringgit(v.amount) <= MOST)) faults.amount = 'Whole ringgit, from 1 to 50,000.';
    if (v.nen && !v.nms) faults.nms = 'Write the note in Malay too.';
    if (v.opens && !likely(v.opens)) faults.opens = 'Check the year.';
    if (v.closes && !likely(v.closes)) faults.closes = 'Check the year.';
    else if (v.opens && v.closes && v.closes < v.opens) faults.closes = 'This is before it opens.';
    if (!v.opens && !v.closes) faults.opens = 'Choose at least one date.';
    if (!/^https:\/\/([a-z0-9-]+\.)+[a-z][a-z0-9-]+([/?#]\S*)?$/i.test(v.url)) faults.url = 'Paste the full address, starting with https://';
    return faults;
  }
  const payload = v => ({
    place: v.place, uni: v.place === 'uni' ? v.uni : '', name: { ms: v.ms, en: v.en }, giver: v.giver, gives: v.gives, amount: v.amount ? Number(ringgit(v.amount)) : null,
    who: v.who.filter(key => key !== 'native' || !WIDE[v.place]), note: { ms: v.nms, en: v.nen }, opens: v.opens || null, closes: v.closes || null, url: v.url
  });

  const CHANGED = { closes: 'New closing date', opens: 'New opening date', amount: 'New amount', gives: 'Gives something else', who: 'New conditions', url: 'New address' };
  function changed(set) {
    const keys = Object.keys(set);
    if (keys.length === 1) return CHANGED[keys[0]];
    return keys.length === 2 && 'opens' in set && 'closes' in set ? 'New dates' : keys.length + ' things changed';
  }

  const placeOf = a => (a.place === 'uni' ? a.uni : WIDE[a.place] || a.place);
  const title = a => `${a.name.en}, ${placeOf(a)}`;
  const gives = a => (a.amount ? `${GIVES[a.gives][1]} RM${a.amount.toLocaleString('en-MY')}` : GIVES[a.gives][0]);
  const who = a => a.who.map(key => (key === 'native' ? 'From ' + a.place : WHO[key])).join(', ') || 'None given';
  const closing = a => (a.closes ? day(a.closes) : 'Not announced');
  const opening = a => (a.opens ? day(a.opens) : 'Not given');
  const students = n => `${n} ${n === 1 ? 'student' : 'students'} said it is wrong`;

  const SAID = {
    'address not checked': 'Open the page first, then tick that it is the official one.',
    'already listed': 'The list already has this page for the same place. Change that one, or reject this.',
    'does not fit': 'This does not go with the details we have now. Press Edit first.'
  };

  // kit: the small parts of the partner shops' cards (admin-rakan.js).
  // moved: the list changed, so Today counts again. logged: something was done.
  function start({ element, authenticated, notify, logged, moved, go, kit }) {
    const { add, icon, badge, button, link, field, choice, group, facts, ask, done, save } = kit;
    const panel = document.querySelector('#aid');
    const adding = document.querySelector('#aid-add');
    const call = path => new Promise((resolve, reject) => authenticated(path, undefined, resolve, reject));
    let data = null; // { aids, waiting, lastSeen }, as the API sends it
    let state = 'loading'; // loading, ready, off (not set up yet) or failed
    let run = 0;
    let opened = false; // the form is open on the page: leave it there
    let asked = 0;
    const cards = new Map(); // job -> { ref, node }: what is typed in one stays while another is open
    const ended = new Set(); // jobs done here, whose card says what happened

    // The newest list. What is being typed stays, here and on Today.
    async function load() {
      const mine = ++run;
      if (!data) { state = 'loading'; show(); }
      try {
        const got = await call('aid');
        if (mine !== run) return;
        data = got;
        state = 'ready';
      } catch (error) {
        if (mine !== run) return;
        data = null;
        state = error.detail === 'laptop aid not available yet' ? 'off' : 'failed';
      }
      show();
      moved();
    }
    // Something was done here. load() drops a list that is still on its way: it is older than that.
    function did(change) {
      if (data) change?.();
      logged();
      moved();
      return load();
    }
    function failed(error, node) {
      const why = error.detail?.why || error.detail;
      if (error.status === 404 || why === 'stale') {
        notify('This changed meanwhile. What you see now is the newest.', true);
        return load();
      }
      notify(SAID[why] || "Couldn't save. Try again.", true);
      node.focus({ preventScroll: true });
    }

    // --- small parts ---
    function judged(url) {
      const good = official(url);
      return add(element('span', null, good ? 'aa-good' : 'aa-check'), icon(good ? 'tick' : 'warn'), good ? 'Ends in ' + host(url).slice(-7) : 'Check this address. It is not .gov.my or .edu.my');
    }
    function address(a) {
      const open = link('', a.url, 'outline');
      return add(element('div', null, 'aa-link'), add(open, icon('out'), 'Open the page'), add(element('p'), element('b', host(a.url)), judged(a.url)));
    }
    const MUST_OPEN = 'I opened it, and it is the official page';
    const malay = text => Object.assign(element('span', text), { lang: 'ms' });
    const lines = a => facts([
      ['Given by', a.giver], a.name.ms !== a.name.en && ['In Malay', malay(a.name.ms)], ['Gives', gives(a)], ['Who', who(a)],
      a.note.ms && ['Note', malay(a.note.ms), a.note.en !== a.note.ms && element('br'), a.note.en !== a.note.ms && a.note.en], ['Opens', opening(a)], ['Closes', closing(a)]
    ].filter(Boolean));

    // One form for a new aid, a proposal to correct, and a change by hand.
    // known: an address that needs no tick any more. asks: others do.
    function form(a, { yes, asks, known, ticked, cancel, send }) {
      const node = element('form', null, 'aa-form');
      node.noValidate = true;
      const options = [['', 'Choose'], ...Object.entries(WIDE), ...window.ShopInfo.STATES.map(name => [name, name])];
      const boxes = {
        place: field('Where', a.place, { options }),
        uni: field('University', a.uni, { maxLength: 70 }),
        ms: field('Name in Malay', a.name.ms, { maxLength: 70 }),
        en: field('Name in English', a.name.en, { maxLength: 70, hint: 'Empty: the Malay name is shown' }),
        giver: field('Who gives it', a.giver, { maxLength: 70 }),
        gives: field('What they give', a.gives, { options: Object.entries(GIVES).map(([key, [text]]) => [key, text]) }),
        amount: field('Amount in RM', a.amount, { inputMode: 'numeric', maxLength: 12, hint: 'Empty if there is none' }),
        nms: field('Note in Malay', a.note.ms, { maxLength: 90, hint: 'One short line, or empty' }),
        nen: field('Note in English', a.note.en, { maxLength: 90 }),
        opens: field('Opens', a.opens, { type: 'date', hint: 'Empty if the page does not say' }),
        closes: field('Closes', a.closes, { type: 'date', hint: 'Empty if not announced' }),
        url: field('Official page', a.url, { type: 'url', maxLength: 400, placeholder: 'https://' })
      };
      const ticks = Object.entries(WHO).map(([key, text]) => ({ key, ...choice('checkbox', text, '', a.who.includes(key)) }));
      const tick = key => ticks.find(one => one.key === key);
      for (const [one, other] of [['b40', 'b40m40'], ['b40m40', 'b40']]) tick(one).input.addEventListener('change', event => { if (event.target.checked) tick(other).input.checked = false; });
      const seen = choice('checkbox', MUST_OPEN, '', ticked);
      const unseen = element('p', 'Open the page first, then tick this.', 'rk-error');
      unseen.id = 'aa-seen-' + ++asked;
      seen.input.setAttribute('aria-describedby', unseen.id);
      const verdict = element('p', null, 'aa-judged');
      const must = () => asks && !official(boxes.url.value) && boxes.url.value !== known;
      const draw = () => {
        boxes.uni.node.hidden = boxes.place.value !== 'uni';
        tick('native').node.hidden = !boxes.place.value || !!WIDE[boxes.place.value];
        const whole = !wrong({ ...read(), url: boxes.url.value }, today()).url;
        verdict.replaceChildren(...(whole ? [judged(boxes.url.value)] : []));
        seen.node.hidden = !whole || !must();
        unseen.hidden = true;
      };
      const read = () => ({ ...Object.fromEntries(Object.entries(boxes).map(([key, box]) => [key, box.value])), who: ticks.filter(one => one.input.checked).map(one => one.key) });
      const pair = (...list) => add(element('div', null, 'rk-pair'), ...list.map(box => box.node));
      const ok = Object.assign(button(yes, 'primary'), { type: 'submit' });
      add(node, pair(boxes.place, boxes.uni), pair(boxes.ms, boxes.en), boxes.giver.node, pair(boxes.gives, boxes.amount), group('Who can apply', ...ticks.map(one => one.node)),
        pair(boxes.nms, boxes.nen), pair(boxes.opens, boxes.closes), add(element('div'), boxes.url.node, verdict, seen.node, unseen), add(element('div', null, 'rk-acts'), ok, button('Cancel', 'outline', cancel)));
      node.addEventListener('input', event => {
        node.dataset.typed = '';
        if (event.target === boxes.url.input) seen.input.checked = false; // another address: to be opened again
        draw();
      });
      draw();
      node.addEventListener('submit', async event => {
        event.preventDefault();
        if (ok.disabled) return;
        const values = read();
        const faults = wrong(values, today());
        // Half a date reads as an empty one.
        for (const key of ['opens', 'closes']) if (boxes[key].input.validity.badInput) faults[key] = 'Finish this date.';
        for (const [key, box] of Object.entries(boxes)) box.complain(faults[key]);
        unseen.hidden = !must() || seen.input.checked || !!faults.url;
        const first = Object.keys(boxes).find(key => faults[key]);
        if (first) return boxes[first].input.focus();
        if (!unseen.hidden) return seen.input.focus();
        try { await send(payload(values), ok, seen.input.checked && must()); } catch (error) { failed(error, ok); }
      });
      return node;
    }

    // --- what waits on Today ---
    // A card whose buttons do one thing and then say what happened.
    function card(key, heading, tag, about, fill) {
      const node = element('article', null, 'card rk-change aa-card');
      const body = element('div', null, 'rk-inside');
      const holder = add(element('span'), badge(...tag));
      add(node, add(element('header', null, 'rk-head'), element('h3', heading), holder), element('p', about, 'rk-meta'), body);
      // change: what it does to the list on the screen, before the new one is here.
      async function send(path, sent, press, text, end, change) {
        await save(node, press, 'Saving…', path, sent);
        ended.add(key);
        cards.delete(key);
        holder.replaceChildren(badge(...end));
        const said = done(text);
        body.replaceChildren(said);
        said.focus({ preventScroll: true });
        did(change);
      }
      const press = (text, look, ...what) => button(text, look, b => send(what[0], what[1], b, ...what.slice(2)).catch(error => failed(error, b)));
      const edit = (a, options, back) => {
        const box = form(a, { ...options, cancel: () => { fill(body, parts); body.querySelector('.rk-decide button:enabled').focus({ preventScroll: true }); } });
        body.replaceChildren(box);
        box.querySelector('select').focus({ preventScroll: true });
      };
      const parts = { send, press, edit };
      fill(body, parts);
      return node;
    }
    const LIVE = ['Live', 'live', 'tick'];

    function proposal(p) {
      const now = p.aidId && data.aids.find(a => a.id === p.aidId);
      const a = p.aid;
      const path = `aid/proposals/${p.id}/`;
      const gone = () => { data.waiting = data.waiting.filter(one => one.id !== p.id); };
      const approved = b => (now ? 'Approved. The list has the new details now.' : `Approved. It is on the list under ${placeOf(b)} now.`);
      const mark = choice('checkbox', MUST_OPEN);
      return card('aid:' + p.id, title(a), ['Waiting', 'wait', 'clock'], now ? 'OpenBot saw a change.' : 'New, found by OpenBot.', (body, { send, press, edit }) => {
        const why = element('p', 'To approve: open the page and check the box above.', 'quiet');
        const yes = button('Approve', 'primary', b => send(path + 'approve', { rev: p.rev, checked: mark.input.checked }, b, approved(a), LIVE, gone).catch(error => failed(error, b)));
        const sure = ask('Reject this? OpenBot will not send it again unless its dates or address change.', 'Reject', b => send(path + 'reject', { rev: p.rev }, b, 'Rejected. It never reached the list.', ['Rejected', 'no'], gone).catch(error => failed(error, b)));
        const wake = () => { yes.disabled = p.askAddress && !mark.input.checked; why.hidden = !yes.disabled; };
        mark.input.onchange = wake;
        wake();
        const fix = button('Edit first', 'outline', () => edit(a, { yes: 'Save and approve', asks: true, known: now?.url, ticked: mark.input.checked,
          send: (aid, b, checked) => send(path + 'approve', { rev: p.rev, checked, aid }, b, approved(aid), LIVE, gone) }));
        body.replaceChildren();
        add(body, now ? versus(now, a, p.set) : lines(a), add(element('blockquote', null, 'aa-quote'), element('small', 'On the official page'), element('p', p.quote)), address(a),
          p.askAddress && mark.node, why, sure.node, add(element('div', null, 'rk-acts rk-decide'), yes, fix, button('Reject', 'outline danger', b => sure.open(b))));
      });
    }
    // What we have beside what OpenBot saw, only where they differ.
    function versus(now, next, set) {
      const rows = [['gives', 'Gives', gives], ['who', 'Who', who], ['opens', 'Opens', opening], ['closes', 'Closes', closing], ['url', 'Page', a => a.url]].filter(([key]) => key in set || (key === 'gives' && 'amount' in set));
      const cell = (tag, scope, text) => Object.assign(element(tag, text), scope && { scope });
      const head = add(element('tr'), element('td'), cell('th', 'col', 'Now'), cell('th', 'col', 'New'));
      const body = add(element('tbody'), ...rows.map(([, name, say]) => add(element('tr'), cell('th', 'row', name), element('td', say(now)), add(element('td'), element('b', say(next))))));
      return add(element('table', null, 'rk-diff'), add(element('thead'), head), body);
    }

    // What the owner can do with an aid that is on the list: correct or hide it.
    const settled = a => () => Object.assign(a, { reports: 0, linkBadAt: null });
    const correct = (a, label, { send, edit }) => button(label, 'outline', () => edit(a, { yes: 'Save', send: (aid, b) => send('aid/' + a.id, { rev: a.rev, aid }, b, 'Saved. The list has the new details now.', LIVE, settled(a)) }));
    const hide = (a, { press }) => press('Hide', 'outline danger', `aid/${a.id}/hide`, {}, 'Hidden. You can show it again on the page Aid.', ['Hidden', 'plain'], () => { a.hidden = true; data.waiting = data.waiting.filter(p => p.aidId !== a.id); });

    const reported = a => card('aid-report:' + a.id, title(a), ['Reported', 'wait', 'clock'], students(a.reports) + '.', (body, parts) => {
      body.replaceChildren(lines(a), address(a), element('p', 'Compare this with the official page. “It is right” clears the reports.', 'quiet'),
        add(element('div', null, 'rk-acts rk-decide'), parts.press('It is right', 'primary', `aid/${a.id}/right`, {}, 'Kept. The reports are cleared.', LIVE, () => { a.reports = 0; }), correct(a, 'Edit', parts), hide(a, parts)));
    });
    const broken = a => card('aid-link:' + a.id, title(a), ['Link broken', 'no', 'warn'], 'The official page did not open for OpenBot.', (body, parts) => {
      body.replaceChildren(element('p', 'Students cannot press its button until it opens again. The rest of the card is still there.'), address(a),
        add(element('div', null, 'rk-acts rk-decide'), parts.press('It opens now', 'primary', `aid/${a.id}/opens`, {}, 'The button is back on the card.', LIVE, () => { a.linkBadAt = null; }), correct(a, 'Change address', parts), hide(a, parts)));
    });

    function jobs() {
      if (!data) return [];
      const shown = data.aids.filter(a => !a.hidden);
      // ref: a card is built again when what it was built from has changed.
      const job = (key, shape, name, sub, at, ref, make) => ({
        key, group: 'aid', icon: shape, title: name, sub, at, wait: true, ref, stays: () => ended.has(key),
        card() {
          const have = cards.get(key);
          if (have?.ref === ref) return have.node;
          ended.delete(key);
          const node = make();
          cards.set(key, { ref, node });
          return node;
        }
      });
      const list = [
        ...data.waiting.map(p => job('aid:' + p.id, 'laptop', p.aidId ? title(p.aid) : 'Laptop aid in ' + placeOf(p.aid), (p.aidId ? changed(p.set) : 'New, ' + lower(gives(p.aid))) + (p.askAddress ? ', check the address' : ''),
          p.sentAt, `${p.rev}:${data.aids.find(a => a.id === p.aidId)?.rev}`, () => proposal(p))),
        ...shown.filter(a => a.reports).map(a => job('aid-report:' + a.id, 'flag', title(a), students(a.reports), a.reportedAt, `${a.rev}:${a.reports}`, () => reported(a))),
        ...shown.filter(a => a.linkBadAt).map(a => job('aid-link:' + a.id, 'flag', title(a), 'The official page did not open', a.linkBadAt, `${a.rev}:${a.linkBadAt}`, () => broken(a)))
      ];
      for (const key of cards.keys()) if (!list.some(one => one.key === key)) cards.delete(key);
      return list;
    }
    const lower = text => text[0].toLowerCase() + text.slice(1);

    // --- the page ---
    const LOOK = { open: ['Open', 'live', 'tick'], soon: ['Opens soon', 'wait', 'clock'], shut: ['Closed', 'plain'], hidden: ['Hidden', 'no'] };
    const kind = a => (a.hidden ? 'hidden' : a.state);
    // Open first, the one that closes soonest on top; then the next to open; then the last to close.
    function order(a, b) {
      const place = ['open', 'soon', 'shut', 'hidden'];
      const by = place.indexOf(kind(a)) - place.indexOf(kind(b));
      if (by) return by;
      if (a.state === 'shut' && b.state === 'shut') return b.closes.localeCompare(a.closes);
      const when = one => (kind(one) === 'soon' ? one.opens : one.closes || '9');
      return when(a).localeCompare(when(b));
    }
    function row(a, index) {
      const node = button(null, 'rk-open aa-open', () => editor(a));
      node.style.setProperty('--i', Math.min(index, 9));
      const when = a.state === 'soon' ? 'Opens ' + day(a.opens) : a.closes ? `${a.state === 'shut' ? 'Closed' : 'Closes'} ${day(a.closes)}` : 'No closing date';
      const worry = a.hidden ? '' : a.linkBadAt ? 'The official page did not open' : a.reports ? students(a.reports) : a.unchecked ? 'Not checked since ' + day(a.checked) : '';
      const { page, whatsapp } = a.taps;
      const more = worry || (a.tooOld ? 'Too old, students no longer see it' : page || whatsapp ? `This month: ${page} opened, ${whatsapp} shared` : 'No taps this month');
      return add(node, add(element('span', null, 'rk-names'), element('strong', a.name.en), element('small', `${placeOf(a)}, ${a.giver}`)), badge(...LOOK[kind(a)]),
        add(element('span', null, 'rk-seen'), element('strong', when), element('small', more, worry && 'aa-check')), icon('next'));
    }
    function looked() {
      const node = element('p', null, 'aa-bot');
      if (!data.lastSeen) return add(node, element('b', 'OpenBot has not looked yet.'), button('Its key is on Numbers', 'link', () => go('numbers')));
      const ago = window.AdminLog.ago(data.lastSeen, new Date());
      const late = Date.now() - Date.parse(data.lastSeen) > LATE_MS;
      const n = jobs().length;
      return add(node, add(element('span'), element('b', `OpenBot last looked ${ago === 'Just now' ? 'just now' : ago}.`, late && 'aa-check'), ' ', n ? `${n} ${n === 1 ? 'thing waits' : 'things wait'} for you.` : 'Nothing waits for you.'),
        n > 0 && button('Open Today', 'link', () => go('today')));
    }
    // Draws the page as things are now, unless something is open on it.
    function show() {
      adding.hidden = opened || state !== 'ready';
      if (opened) return;
      if (state === 'loading') return panel.replaceChildren(element('p', 'Loading…', 'notice'));
      if (state === 'off') return panel.replaceChildren(element('p', 'Laptop aid is not set up yet.', 'card notice'));
      if (state === 'failed') return panel.replaceChildren(add(element('div', "Couldn't load.", 'notice'), button('Try again', 'link', load)));
      const box = element('div', null, 'card rk-partners');
      if (data.aids.length) add(box, ...[...data.aids].sort(order).map(row));
      else add(box, add(element('div', null, 'rk-none'), element('p', 'No laptop aid yet.'), element('p', 'What OpenBot finds waits on Today. You can also add one yourself.', 'quiet')));
      const empty = window.ShopInfo.STATES.filter(name => !data.aids.some(a => a.place === name && !a.hidden && !a.tooOld));
      const names = empty.length > 1 ? `${empty.slice(0, -1).join(', ')} and ${empty.at(-1)}` : empty[0];
      panel.replaceChildren(looked(), box, ...(data.aids.length && names ? [element('p', `Nothing found yet for ${names}.`, 'quiet aa-none')] : []));
    }
    function leave(text) {
      opened = false;
      show();
      document.querySelector('#aid-title').focus({ preventScroll: true });
      if (text) notify(text);
    }
    const NEW = { place: '', uni: '', name: { ms: '', en: '' }, giver: '', gives: 'laptop', amount: null, who: [], note: { ms: '', en: '' }, opens: null, closes: null, url: '' };
    function editor(a) {
      opened = true;
      adding.hidden = true;
      const box = element('div', null, 'card');
      async function send(path, body, b, text) {
        await save(box, b, 'Saving…', path, body);
        await did();
        leave(text);
      }
      // Changed elsewhere since it was opened: start again from the newest.
      const fault = async (error, b) => {
        await failed(error, b);
        if (error.status !== 404 && error.detail !== 'stale') return;
        const newest = data?.aids.find(one => one.id === a?.id);
        if (newest) editor(newest); else leave();
      };
      const press = (text, look, what, said) => button(text, look, b => send(`aid/${a.id}/${what}`, {}, b, said).catch(error => fault(error, b)));
      add(box, add(element('header', null, 'rk-head'), element('h3', a ? title(a) : 'Add aid'), a && badge(...LOOK[kind(a)])),
        a?.unchecked && add(element('div', null, 'aa-old'), element('p', `Nobody has checked this since ${day(a.checked)}.`, 'aa-check'), address(a), add(element('div', null, 'rk-acts'), press('It is still right', 'outline', 'opens', 'Checked today.'))),
        form(a || NEW, { yes: a ? 'Save' : 'Add aid', cancel: () => leave(), send: (aid, b) => send(a ? 'aid/' + a.id : 'aid', a ? { rev: a.rev, aid } : aid, b, a ? 'Saved.' : 'Added.').catch(error => fault(error, b)) }),
        a && add(element('div', null, 'rk-acts aa-hide'), a.hidden ? press('Show to students', 'outline', 'show', 'On the list again.') : press('Hide from students', 'outline danger', 'hide', 'Hidden.')));
      panel.replaceChildren(button('Back to the list', 'link rk-back', () => leave()), box);
      scrollTo(0, 0);
      box.querySelector('select').focus({ preventScroll: true });
    }
    adding.addEventListener('click', () => editor(null));

    const typed = () => [panel, ...[...cards.values()].map(one => one.node)].some(node => node.querySelector('[data-typed]'));
    addEventListener('beforeunload', event => { if (typed()) event.preventDefault(); });

    return {
      load,
      jobs,
      state: () => state,
      shown: show,
      // For the log: what an aid is called, if it is still on the list.
      nameOf(id) { const a = data?.aids.find(one => one.id === id); return a && title(a); },
      clear() { run++; data = null; state = 'loading'; opened = false; cards.clear(); ended.clear(); adding.hidden = true; panel.replaceChildren(); }
    };
  }

  window.AdminAid = { start, official, wrong, payload, changed };
})();
