/* Admin page: the SSM certificate of a partner shop (docs/specs/ssm-certificate.md).
   On Today, a certificate to check and a live card whose certificate has
   expired. On a shop's page, the step before Publish and the card in Private.
   admin-rakan.js holds the shops and hands this file its helpers. The API
   decides everything again: the checks here only save a trip. */
(() => {
  'use strict';

  const SOON = 30; // days before the expiry date that the shop is reminded
  const LONGEST = 3660; // days: SSM renews for 5 years at most, so further away is a typing mistake
  const LEAF = 'Hantar helaian sijil sahaja.';
  const PAGE = 'siswaspecs.com/rakan';

  // Why one is rejected: for the owner, then for the shop. The shop's page says
  // the same (rakan-ssm.js). "unchecked" is ours: nobody looked in 30 days.
  const WHY = {
    blurry: ['Blurry picture', 'Gambar kabur. Ambil semula di tempat terang, dengan seluruh sijil dalam gambar.'],
    expired: ['Already expired', 'Sijil itu sudah luput. Perbaharui di SSM, kemudian hantar sijil baharu.'],
    mismatch: ["Name or number doesn't match", 'Nama atau nombor tidak sama dengan maklumat kedai anda.'],
    ic: ['Shows an IC number', `Fail itu menunjukkan nombor IC. ${LEAF}`],
    other: ['Not an SSM certificate', 'Fail itu bukan sijil pendaftaran SSM. Lihat contoh di halaman muat naik.']
  };

  const addDays = (value, n) => new Date(Date.parse(value + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const malay = value => new Intl.DateTimeFormat('ms-MY', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value + 'T00:00:00Z'));

  // Ready to send on WhatsApp. shop: { name, expiresOn, reason }.
  function message(kind, { name, expiresOn, reason }) {
    return {
      // Not live yet, taken off the site, and live but never checked.
      first: () => `Hai, halaman ${name} hampir siap. Kami cuma perlukan sijil SSM anda sebelum kad dipaparkan. Muat naik di ${PAGE}. ${LEAF}`,
      back: () => `Hai, kami perlukan sijil SSM ${name} yang terkini sebelum kad anda dipaparkan semula. Muat naik di ${PAGE}. ${LEAF}`,
      live: () => `Hai, kami kini semak sijil SSM setiap kedai rakan. Sila muat naik sijil SSM ${name} di ${PAGE}. ${LEAF} Kad anda kekal dipaparkan.`,
      ask: () => `Hai, kami perlu semak semula sijil SSM ${name}. Sila muat naik sijil terkini di ${PAGE}. ${LEAF} Kad anda kekal dipaparkan.`,
      late: () => `Hai, sijil SSM ${name} luput pada ${malay(expiresOn)}. Kad anda masih dipaparkan buat masa ini. Sila perbaharui di SSM, kemudian muat naik sijil baharu di ${PAGE} dalam 14 hari.`,
      no: () => `Hai, kami sudah semak sijil SSM ${name}. ${WHY[reason][1]} Fail tadi sudah kami padam. Muat naik semula di ${PAGE}.`
    }[kind]();
  }
  // The one that fits a shop which has to send a certificate.
  function letter(p) {
    const c = p.certificate;
    if (c.state === 'rejected' && WHY[c.reason]) return 'no';
    if (p.state === 'live') return c.due === 'none' ? 'live' : c.due === 'expired' ? 'late' : 'ask';
    return p.startsOn ? 'back' : 'first';
  }

  function start(kit) {
    const { element, add, icon, badge, button, link, field, choice, group, facts, step, copy, done, ask, folding, save, failed, call, at, id,
      day, addMonths, timestamp, notify, today, whatsapp, shopName, campusName, inPage, logged, moved, follow, reload, openPage } = kit;
    const path = (p, action) => 'partners/' + at(p.id, 'certificate') + (action ? '/' + action : '');
    const again = c => addMonths(c.checkedOn, 12);

    // --- parts ---
    // A ready message: read it, open WhatsApp or copy it.
    function say(p, kind = letter(p), lead = 'Message for the shop') {
      const text = message(kind, { name: p.draft.name || p.live?.name || 'kedai anda', expiresOn: p.certificate.expiresOn, reason: p.certificate.reason });
      const bubble = element('p', text, 'rk-bubble');
      bubble.lang = 'ms';
      const take = button('Copy message', 'outline', async () => {
        try {
          await navigator.clipboard.writeText(text);
          notify('Message copied.');
        } catch { notify("Couldn't copy the message. Try again.", true); }
      });
      return add(element('div', null, 'sm-say'), element('p', lead, 'rk-sub'), bubble,
        add(element('div', null, 'rk-acts'), link('Open WhatsApp', whatsapp(p.contactPhone, text), 'outline'), take));
    }
    // A tick that has to be there, with what to say when it is not.
    function need(label, text) {
      const tick = choice('checkbox', label, '');
      const error = element('p', null, 'rk-error');
      error.id = id();
      error.hidden = true;
      tick.input.setAttribute('aria-describedby', error.id);
      const complain = words => {
        error.textContent = words || '';
        error.hidden = !words;
      };
      tick.input.addEventListener('change', () => complain(''));
      return { node: add(element('div'), tick.node, error), input: tick.input, complain, wrong: () => (tick.input.checked ? '' : text) };
    }
    // Only without premises: elsewhere the shop's address is checked by itself.
    const HOME = 'A Sdn. Bhd. or PLT certificate has no address: check it with SSM first. It may be a home address, so it is not typed or kept here.';
    const addressTick = () => need('The SSM address is confirmed', 'Tick this after you checked the address.');
    function expiry() {
      const date = field('Expiry date', '', { type: 'date', hint: 'After “registered until” on the certificate.' });
      const none = choice('checkbox', 'No expiry date (Sdn. Bhd. or PLT)', '');
      const year = element('p', 'We ask for a new certificate 12 months from today.', 'quiet');
      year.hidden = true;
      none.input.addEventListener('change', () => { year.hidden = !none.input.checked; date.input.disabled = none.input.checked; date.complain(''); });
      // While 2027 is typed the box holds the years 2, 20 and 202: not a date yet.
      const typed = () => (date.value >= '2000' ? date.value : '');
      const box = {
        node: add(element('div', null, 'sm-date'), date.node, none.node, year), input: date.input, complain: date.complain,
        get expiresOn() { return none.input.checked ? null : typed(); },
        get empty() { return !none.input.checked && !typed(); },
        wrong: () => (box.empty ? 'Fill in the expiry date.' : none.input.checked ? '' : typed() <= today() ? 'This date has passed.' : typed() > addDays(today(), LONGEST) ? 'That is more than 10 years away. Check the year.' : '')
      };
      return box;
    }
    function complainAll(boxes) {
      const bad = boxes.map(box => [box, box.wrong()]).filter(([, text]) => text);
      for (const [box, text] of bad) box.complain(text);
      bad[0]?.[0].input.focus();
      return bad.length > 0;
    }

    // "I saw the certificate": shown in person or on WhatsApp, so there is no
    // file. here: { busy(), saved(text) }, from the page it is on.
    function saw(p, here, opened = () => {}) {
      const boxes = [need('I saw the certificate, the name and number match', 'Tick that you saw the certificate.'), p.reach && addressTick(), expiry()].filter(Boolean);
      const node = element('div', null, 'rk-ask');
      node.hidden = true;
      let from = null;
      const keep = button('Save', 'outline', async b => {
        if (here.busy() || complainAll(boxes)) return;
        try {
          await save(node, b, 'Saving…', path(p, 'seen'), { matches: true, expiresOn: boxes.at(-1).expiresOn, ...(p.reach && { addressChecked: true }) });
        } catch (error) { return failed(error, b); }
        await here.saved('Certificate saved.');
      });
      add(node, ...boxes.map(box => box.node), add(element('div', null, 'rk-acts'), keep, button('Cancel', 'outline', () => { node.hidden = true; from.focus(); })));
      return { node, button: button('I saw the certificate', 'outline', b => { from = b; opened(); node.hidden = false; boxes[0].input.focus(); }) };
    }

    // What the shop still has to do, in words.
    function lacks(c) {
      if (c.state === 'rejected') return WHY[c.reason] ? `Rejected: ${WHY[c.reason][0]}. Waiting for a new one.` : 'The last file was deleted after 30 days, unchecked.';
      return c.due === 'expired' ? `It expired on ${day(c.expiresOn)}.` : 'The shop has not uploaded it yet.';
    }

    // --- one shop: the step before Publish ---
    const missing = p => p.missing.includes('certificate');
    function stepOf(p, here) {
      const c = p.certificate;
      if (!missing(p)) return [element('p', c.expiresOn ? `Valid until ${day(c.expiresOn)}.` : `No expiry date. We ask again on ${day(again(c))}.`)];
      if (c.file) return [element('p', 'The shop sent it.'), inPage('Check it on Today', '#today')];
      const seen = saw(p, here);
      return [element('p', lacks(c)), say(p, letter(p), 'Reminder for the shop'), add(element('div', null, 'rk-acts'), seen.button), seen.node];
    }
    // A page the shop sent for checking, while its certificate is not checked.
    function holdUp(p) {
      if (!missing(p)) return null;
      const c = p.certificate;
      if (c.file) return [element('p', 'Check its SSM certificate first. It waits in this list.', 'rk-note')];
      return [element('p', c.state === 'rejected' ? `Its SSM certificate is not checked yet. ${lacks(c)}` : c.due === 'expired' ? `Its SSM certificate expired on ${day(c.expiresOn)}. You can approve this after you check a new one.`
        : 'The shop has not uploaded its SSM certificate yet. You can approve this after you check it.', 'rk-note'), say(p)];
    }

    // --- one shop: Private ---
    function card(p, here) {
      const c = p.certificate;
      const node = element('section', null, 'card');
      // One thing open at a time: the message or the form.
      const seen = saw(p, here, () => word.replaceChildren());
      const top = element('div', null, 'rk-inside');
      const word = element('div', null, 'rk-inside');
      const over = p.state === 'ended';
      const send = !over && !c.file && button(['none', 'expired'].includes(c.due) ? 'Send a reminder' : 'Ask for a new certificate', 'outline', async b => {
        // Not checked or expired: the shop is asked on its page already.
        if (!['none', 'expired'].includes(c.due)) {
          try { await save(node, b, 'Saving…', path(p, 'ask'), {}); } catch (error) { return failed(error, b); }
          logged();
          Object.assign(c, { state: 'asked', due: 'asked', reason: null, askedOn: today() });
          kit.refresh();
          draw();
        }
        seen.node.hidden = true;
        word.replaceChildren(say(p));
        word.querySelector('a').focus({ preventScroll: true });
      });
      function draw() {
        const tag = { waiting: ['Waiting', 'wait', 'clock'], rejected: ['Rejected', 'no'], none: ['Not checked', 'plain'], expired: ['Expired', 'no', 'warn'], asked: ['Asked', 'wait', 'clock'], soon: ['Ends soon', 'wait', 'clock'], valid: ['Checked', 'live', 'tick'] }[c.state === 'rejected' && c.reason === 'unchecked' ? c.due : c.state];
        const until = c.checkedOn && (!c.expiresOn ? 'No expiry date' : c.due === 'expired' ? `Expired on ${day(c.expiresOn)}` : `Valid until ${day(c.expiresOn)}`);
        const more = {
          waiting: () => (c.checkedOn ? 'The shop sent a new one.' : 'The shop sent it.'),
          rejected: () => lacks(c),
          none: () => (over ? 'It was never checked.' : 'The shop has not uploaded it yet. It sees a reminder on its page.'),
          expired: () => (c.waitUntil > today() ? `You gave the shop until ${day(c.waitUntil)}.` : p.state === 'live' ? 'The card is still live. The shop sees a reminder.' : 'It needs a new one before its card can be published.'),
          asked: () => (c.askedOn ? `You asked for a new one on ${day(c.askedOn)}.` : `Checked ${day(c.checkedOn)}, more than 12 months ago. The shop sees a reminder.`),
          soon: () => `Checked ${day(c.checkedOn)}. The shop sees a reminder.`,
          valid: () => `Checked ${day(c.checkedOn)}. ${c.expiresOn ? `The shop is reminded from ${day(addDays(c.expiresOn, -SOON))}.` : `The shop is asked for a new one from ${day(again(c))}.`}`
        }[c.state]();
        top.replaceChildren(add(element('div', null, 'rk-head'), element('h3', 'SSM certificate'), badge(...tag)));
        add(top, until && element('p', until, 'sm-until'), element('p', more, 'quiet'), (c.file || c.late) && inPage(c.file ? 'Check it on Today' : 'Decide on Today', '#today'));
      }
      draw();
      return add(node, top, add(element('div', null, 'rk-acts'), send, seen.button), word, seen.node);
    }

    // --- Today: a certificate to check ---
    // The picture, behind a link that works for 10 minutes. seen(): it loaded.
    function pictureOf(p, wake) {
      const node = element('div', null, 'sm-look');
      let shown = null; // { id, img } once it is on the page
      function broken() {
        shown = null;
        node.replaceChildren(element('p', "Couldn't load the picture."), button('Try again', 'outline', b => { b.disabled = true; fetchIt(true); }));
        wake();
      }
      async function fetchIt(asked) {
        let got;
        try { got = await call(path(p)); } catch (error) {
          // Gone means decided on somewhere else. Never by itself, or a list
          // that disagrees with the API would load for ever.
          if (asked && error.status === 404) return failed(error);
          return broken();
        }
        const img = Object.assign(element('img'), { alt: '' });
        img.addEventListener('load', () => {
          shown = { id: got.id, img };
          const open = button('', 'sm-page', () => enlarge(p, got.url, open, broken));
          open.setAttribute('aria-label', 'Open the certificate large');
          node.replaceChildren(add(open, img, element('span', 'Open large')));
          wake();
        }, { once: true });
        img.addEventListener('error', broken);
        img.src = got.url;
      }
      node.append(element('p', 'Loading the picture…', 'quiet'));
      fetchIt();
      return { node, get file() { return shown?.id || null; } };
    }
    function enlarge(p, src, from, broken) {
      const box = element('dialog', null, 'sm-big');
      box.setAttribute('aria-label', 'SSM certificate, large');
      const frame = element('div', null, 'sm-frame');
      frame.tabIndex = 0;
      frame.setAttribute('role', 'region');
      frame.setAttribute('aria-label', 'The picture');
      const img = Object.assign(element('img'), { src, alt: 'SSM certificate of ' + shopName(p) });
      img.addEventListener('error', () => { box.close(); broken(); });
      const zoom = button('Zoom in', 'outline', () => { zoom.textContent = frame.classList.toggle('zoomed') ? 'Zoom out' : 'Zoom in'; });
      add(box, add(frame, img), add(element('div', null, 'rk-acts'), zoom, button('Close', 'outline', () => box.close())));
      box.addEventListener('click', event => { if (event.target === box) box.close(); });
      box.addEventListener('close', () => { box.remove(); if (from.isConnected) from.focus({ preventScroll: true }); });
      document.body.append(box);
      box.showModal();
    }

    const live = p => ({ live: 'Card is live.', stopped: 'Card is off, its period has ended.' }[p.state] || 'Card not live yet.');
    function checkCard(p) {
      const { node, body, state, head } = folding('rk-cert', shopName(p), true, true);
      const c = p.certificate;
      add(node, head, add(element('p', null, 'rk-meta'), 'SSM certificate, sent ', timestamp(c.sentAt), '. ', p.reach && element('strong', 'No physical shop.'), p.reach && ' ', live(p)), body);
      state.replaceChildren(badge('Waiting', 'wait', 'clock'));

      const match = choice('checkbox', 'The name and number match', '');
      const address = p.reach && choice('checkbox', 'The SSM address is confirmed', '');
      const date = expiry();
      const when = add(element('div', null, 'rk-step'), date.node);
      const why = element('p', null, 'quiet');
      why.id = id();
      const verify = button('Verify', 'primary', verifyIt);
      verify.setAttribute('aria-describedby', why.id);
      const picture = pictureOf(p, wake);
      const reasons = Object.entries(WHY).map(([key, [text]], i) => {
        const option = choice('radio', text, 'sm-why-' + why.id, i === 0);
        option.input.value = key;
        return option;
      });
      const no = ask('The shop sees the reason on its page and can upload again at once. The file is deleted.', 'Reject certificate', rejectIt);
      no.node.firstChild.classList.add('quiet');
      no.node.prepend(group('What is wrong?', ...reasons.map(option => option.node)));
      const refuse = button('Reject', 'outline danger', b => {
        no.open(b);
        const right = !date.empty && date.expiresOn && date.expiresOn <= today() ? reasons[1] : reasons.find(option => option.input.checked);
        right.input.checked = true;
        right.input.focus();
      });

      function wake() {
        const wrong = date.empty ? '' : date.wrong();
        date.complain(wrong === 'This date has passed.' ? wrong + ' Reject it as “Already expired”.' : wrong);
        when.classList.toggle('checked', !date.empty && !wrong);
        const left = [!picture?.file && 'look at the certificate', !match.input.checked && 'tick that the name and number match', address && !address.input.checked && 'confirm the SSM address',
          date.empty && 'fill in the expiry date', wrong && 'use a date that has not passed'].filter(Boolean);
        if (wrong && !/passed/.test(wrong)) left[left.length - 1] = 'check the expiry date';
        verify.disabled = left.length > 0;
        why.textContent = left.length ? `To verify: ${left.join(', ')}.` : 'The file is deleted as soon as you verify. Only the SSM number and dates are kept.';
      }
      for (const kind of ['input', 'change']) body.addEventListener(kind, wake);

      const lost = (error, b) => {
        if (error.detail !== 'replaced') return failed(error, b);
        return reload().then(() => notify('The shop sent another file meanwhile. This is the new one.', true));
      };
      function end(tag, title, ...more) {
        state.replaceChildren(badge(...tag));
        const said = done(title);
        body.replaceChildren(said, ...more);
        said.focus({ preventScroll: true });
      }
      async function verifyIt(b) {
        const { expiresOn } = date;
        try {
          await save(node, b, 'Saving…', path(p, 'verify'), { file: picture.file, matches: true, expiresOn, ...(p.reach && { addressChecked: true }) });
        } catch (error) { return lost(error, b); }
        logged();
        const now = today();
        const from = expiresOn && addDays(expiresOn, -SOON);
        Object.assign(c, { state: from && from <= now ? 'soon' : 'valid', due: from && from <= now ? 'soon' : 'valid', reason: null, checkedOn: now, expiresOn, askedOn: null, waitUntil: null, late: false, file: null, sentAt: null });
        p.missing = p.missing.filter(key => key !== 'certificate');
        moved();
        end(['Checked', 'live', 'tick'], expiresOn ? `Verified until ${day(expiresOn)}.` : 'Verified, no expiry date.',
          element('p', `${!expiresOn ? `We ask for a new certificate on ${day(again(c))}.` : from <= now ? 'It ends within 30 days, so the shop sees a reminder now.' : 'The shop is reminded 30 days before.'} The file is deleted.`),
          p.state === 'draft' && element('p', `You can publish ${shopName(p)} once its page is ready.`),
          p.state === 'draft' && add(element('div', null, 'rk-acts'), button('Open its page', 'outline', x => openPage(p, x))));
        follow();
      }
      async function rejectIt(b) {
        const reason = reasons.find(option => option.input.checked).input.value;
        try { await save(node, b, 'Saving…', path(p, 'reject'), { file: c.file, reason }); } catch (error) { return lost(error, b); }
        logged();
        Object.assign(c, { state: 'rejected', reason, file: null, sentAt: null });
        moved();
        end(['Rejected', 'no'], `Rejected: ${WHY[reason][0]}.`, element('p', 'The file is deleted. The shop sees the reason on its page.'), say(p, 'no'));
        follow();
      }

      const place = p.reach ? p.reach.campuses.map(key => element('span', campusName(key))) : [element('span', p.address)];
      add(body,
        add(element('div', null, 'sm-duo'), picture.node, facts([
          ['Shop name', element('span', shopName(p))],
          ['SSM number', element('span', p.ssm), copy(p.ssm)],
          [p.reach ? 'Works at' : 'Address', ...place]])),
        step(match, element('p', 'If there is a serial number under the QR code, you can check it on SSM4U.', 'quiet')),
        address && step(address, element('p', HOME, 'quiet')),
        when, why, no.node, add(element('div', null, 'rk-acts rk-decide'), verify, refuse));
      wake();
      return node;
    }

    // --- Today: a live card whose certificate has expired ---
    function lateCard(p) {
      const { node, body, state, head } = folding('rk-cert', shopName(p), true, true);
      const c = p.certificate;
      const since = addDays(c.expiresOn, -SOON);
      add(node, head, element('p', `Expired ${day(c.expiresOn)}. The card is still live.`, 'rk-meta'), body);
      state.replaceChildren(badge('SSM expired', 'no', 'warn'));
      function end(tag, title, text, ...more) {
        state.replaceChildren(badge(...tag));
        const said = done(title);
        body.replaceChildren(said, element('p', text), ...more);
        said.focus({ preventScroll: true });
        follow();
      }
      const off = ask(`Take ${shopName(p)} off the site?`, 'Take off the site', async b => {
        try { await save(node, b, 'Saving…', 'partners/' + at(p.id, 'hide'), {}); } catch (error) { return failed(error, b); }
        logged();
        Object.assign(p, { state: 'draft', live: null });
        c.late = false;
        moved();
        end(['Not published', 'plain'], `${shopName(p)} is off the site.`, 'Its page and period are kept. Publish it again after you verify a new certificate.');
      });
      off.node.firstChild.after(element('p', 'Students stop seeing the card now. Its page, photos and period are kept, and you can publish it again after a new certificate.', 'quiet'));
      const give = button('Give 14 days', 'primary', async b => {
        let got;
        try { got = await save(node, b, 'Saving…', path(p, 'wait'), {}); } catch (error) { return failed(error, b); }
        logged();
        Object.assign(c, { waitUntil: got.until, late: false });
        moved();
        end(['Live', 'live', 'tick'], `The shop has until ${day(got.until)}.`, 'The card stays live. OpenBot reminds you once more if nothing is uploaded by then.', say(p));
      });
      add(body, facts([
        ['SSM number', element('span', p.ssm)],
        ['Last checked', element('span', day(c.checkedOn))],
        ['Reminder', element('span', `On the shop's page since ${day(since > c.checkedOn ? since : c.checkedOn)}`)],
        ...(c.waitUntil ? [['Time you gave', element('span', 'Until ' + day(c.waitUntil))]] : []),
        ['New certificate', element('span', c.state !== 'rejected' ? 'Not uploaded' : WHY[c.reason] ? `Rejected: ${WHY[c.reason][0]}` : 'Deleted after 30 days, unchecked')]]),
        say(p, 'late'), off.node, add(element('div', null, 'rk-acts rk-decide'), give, button('Take off the site', 'outline danger', b => off.open(b))));
      return node;
    }

    // --- a shop that closes its premises: its SSM address, before the change ---
    // p: the shop, if it is still in the list. Before the SQL there is nothing
    // to ask for on its page.
    function closing(p) {
      const tick = addressTick();
      const c = p?.certificate;
      const word = element('div', null, 'rk-inside');
      const send = c && !c.file && button('Ask for a new certificate', 'outline', async b => {
        try { await save(word.parentNode, b, 'Saving…', path(p, 'ask'), {}); } catch (error) { return failed(error, b); }
        logged();
        kit.refresh();
        word.replaceChildren(element('p', 'The shop is asked for it on its page. It comes to Today when it is sent.', 'quiet'), say(p, 'ask'));
        b.remove();
        word.querySelector('a').focus({ preventScroll: true });
      });
      return { ...tick, node: add(element('div', null, 'rk-step'), tick.node, element('p', HOME, 'quiet'), c?.file && element('p', 'It sent a new certificate. It waits in this list.', 'rk-note'), send && add(element('div', null, 'rk-acts'), send), word) };
    }

    // --- everything that waits for the owner ---
    // [key, icon, title, sub, since, card, what the card was built from]
    const jobs = partners => partners.filter(p => p.certificate && p.state !== 'ended').flatMap(p => {
      const c = p.certificate;
      if (c.file) return [['certificate:' + p.id, 'doc', shopName(p), 'Sent its SSM certificate' + (p.reach ? ', no physical shop' : ''), c.sentAt, () => checkCard(p), c.file]];
      if (c.late) return [['late:' + p.id, 'warn', shopName(p), `SSM expired ${day(c.expiresOn)}, card still live`, (c.waitUntil || c.expiresOn) + 'T00:00:00Z', () => lateCard(p), c.reason]];
      return [];
    });

    return { need, addressTick, expiry, step: stepOf, holdUp, card, closing, jobs, missing };
  }

  window.RakanSsmAdmin = { start, message, letter, WHY };
})();
