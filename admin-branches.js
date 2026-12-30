/* Admin, the branches of a partner shop (docs/specs/shop-branches.md): what
   waits on Today, the Branches tab and the lines about them elsewhere.
   admin-rakan.js gives its helpers. What a shop typed is put on the page as
   text. The API checks everything again. */
window.AdminBranches = {
  start(tools) {
    'use strict';
    const { element, add, badge, button, link, field, areaBox, weekBox, choice, group, facts, step, spotter, ask, done, send, folding, save, failed, distance, wrongSpot, mapUrl, phone, phoneOk, digits, timestamp, notify, logged, moved, follow, reload, reopen, typing, inPage, complainAll, shopName, data, listed, nearby, branchRoom, NEAR_KM, SEATS } = tools;
    const MOST = 5; // besides the main one, the same as the API
    const all = p => p.branches || [];
    const live = p => all(p).filter(b => b.live);
    const areaOf = place => window.ShopInfo.splitPlace(place).area;
    const shown = b => b.live || b.draft; // what its name and picture come from
    const path = (p, ...more) => `partners/${[p.id, 'branches', ...more].map(encodeURIComponent).join('/')}`;
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    function photos(p, list, before) {
      const node = element('ul', null, 'rk-photos ab-photos');
      list.forEach((photo, i) => {
        const urls = p.photoUrls[photo.id];
        const picture = urls ? link('', urls.full, 'rk-zoom') : element('p', 'No preview', 'quiet');
        if (urls) picture.append(Object.assign(element('img'), { src: urls.card, alt: i ? `Photo ${i + 1}, open large` : 'Main photo, open large' }));
        const isNew = before && !before.some(x => x.id === photo.id);
        node.append(add(element('li'), picture, element('small', (i ? `Photo ${i + 1}` : 'Main photo') + (isNew ? ', new' : ''))));
      });
      return node;
    }

    // Where a branch would count, in words. full: the campus without room.
    function seats(p, b, place) {
      const { partners, campuses } = data();
      const r = branchRoom(p, b, place, partners, campuses);
      const text = `${distance(r.km)} from ${r.nearest.name}. ` + (r.km > NEAR_KM ? `No campus within ${NEAR_KM} km, so no partner place is used.`
        : r.has ? 'This shop already has its place there, so no new one is used.' : `${r.used} of ${SEATS} partner places used.`);
      return { text, full: r.full };
    }

    // Asks if it is one of our listed shops, when one is within 1 km: then its
    // row takes that shop's place. draw(where) offers those near a position.
    function listing(p, b) {
      const node = element('div');
      const name = `ab-listed-${b ? b.id : 'new'}`;
      let picked; // undefined until the owner chooses
      const self = {
        node, value: b ? b.shopId : null,
        draw(place) {
          const found = nearby(shopName(p), place, data().shops, listed(b && b.id));
          if (picked && !found.some(s => s.shop.id === picked)) picked = undefined;
          const known = b && found.find(s => s.shop.id === b.shopId);
          self.value = picked !== undefined ? picked : known ? known.shop.id : found.length && found[0].same ? found[0].shop.id : null;
          if (!found.length) return node.replaceChildren();
          const options = [...found.map(s => [s.shop.id, `Yes, ${s.shop.name}, ${distance(s.km)} away`]), [null, 'No, it is new']].map(([id, text]) => {
            const option = choice('radio', text, name, self.value === id);
            option.input.addEventListener('change', () => { self.value = picked = id; });
            return option.node;
          });
          node.replaceChildren(group('Is this branch already in our list?', ...options));
        }
      };
      return self;
    }

    // --- what waits on Today ---
    function card(p, b) {
      const was = b.live, v = b.draft; // was: null for a new one
      const name = areaOf(v.place);
      const shop = { id: p.id, shopName: shopName(p), contactPhone: p.contactPhone, area: name };
      const { node, head, body, state } = folding('rk-change', shopName(p), true, true);
      add(node, head, add(element('p', null, 'rk-meta'), was ? `Changed its ${areaOf(was.place)} branch, sent ` : `New branch in ${name}, sent `, timestamp(b.sentAt), '.'), body);

      function decide() {
        state.replaceChildren(badge('Waiting', 'wait', 'clock'));
        const differs = key => !was || !same(was[key], v[key]);
        const moves = ['address', 'lat', 'lon'].some(differs), pictures = differs('photos') && v.photos.length > 0;
        const tick = choice('checkbox', moves ? `The address${pictures ? ', the pin and the shop-front photo' : ' and the pin'} match` : pictures ? 'The new photos show this branch' : 'The new details are right', '');
        const spot = moves && spotter({ pinned: { lat: v.lat, lon: v.lon }, changed: () => { ours.draw(spot.at); wake(); } });
        const ours = listing(p, b);
        if (spot) ours.draw(spot.at);
        const where = element('p', null, 'rk-where'), why = element('p', null, 'quiet');
        const reason = field('Reason', '', { rows: 3, maxLength: 300, hint: was ? 'The shop sees this. The old details stay on its card.' : 'The shop sees this. Nothing it filled in is lost.' });
        const no = ask(was ? 'Reject this change?' : 'Reject this branch?', was ? 'Reject change' : 'Reject branch', button => reject(button, reason));
        no.node.firstChild.after(reason.node);
        const yes = button('Approve', 'primary', button => approve(button, tick, spot, ours));
        let full = null;
        const refuse = button('Reject', 'outline danger', button => {
          if (full && !reason.value) reason.input.value = `Tempat rakan di ${full.name} sudah penuh buat masa ini. Kami akan hubungi anda apabila ada tempat.`;
          no.open(button);
          reason.input.focus();
        });
        function wake() {
          const got = spot && spot.at && seats(p, b, spot.at);
          where.textContent = got ? got.text : '';
          full = got ? got.full : null;
          yes.disabled = !tick.input.checked || !!full || !!(spot && !spot.at);
          why.textContent = full ? `${full.name} already has ${SEATS} partners within ${NEAR_KM} km, so this branch can't be approved now. Leave it here until a place is free, or reject it with that reason.`
            : spot && !spot.at ? 'To approve: add the position.' : !tick.input.checked ? 'To approve: check the box above.' : was ? 'Approving shows the new details to students at once.' : 'Approving shows this branch to students at once.';
          why.className = full ? 'rk-note' : 'quiet';
        }
        tick.input.addEventListener('change', wake);
        const number = x => (x ? phone(x) : `Same as the main branch, ${phone(p.live.whatsapp)}`);
        const rows = !was ? [['Area', v.place], ['Hours', window.ShopInfo.hoursText(v.hours, 'en')], ['WhatsApp', number(v.whatsapp)], ['Phone', v.phone ? phone(v.phone) : 'No call button'], ['Branches', `${all(p).length} of ${MOST}, with this one`]]
          : [differs('place') && ['Area', `${v.place}, now ${was.place}`], differs('address') && ['Old address', was.address], differs('whatsapp') && ['WhatsApp', `${number(v.whatsapp)}, now ${was.whatsapp ? phone(was.whatsapp) : 'the main number'}`],
            differs('photos') && !v.photos.length && ['Photos', 'Wants none']].filter(Boolean);
        body.replaceChildren();
        add(body, rows.length > 0 && facts(rows.map(([title, text]) => [title, element('span', text)])),
          step(tick, moves && element('p', v.address), moves && link('Open map', mapUrl(v.address)), ...(spot ? [spot.head, spot.frame, spot.links, spot.panel, where] : []), pictures && photos(p, v.photos, was && was.photos)),
          ours.node, why, no.node, add(element('div', null, 'rk-acts rk-decide'), yes, refuse));
        wake();
      }
      const gone = error => {
        if (error.detail !== 'stale') return false;
        reload().then(() => notify('The shop changed this again. The list has been loaded again.', true));
        return true;
      };
      function end(text, tone, ...more) {
        state.replaceChildren(badge(...tone));
        const said = done(text);
        body.replaceChildren(said, ...more);
        said.focus({ preventScroll: true });
        follow();
      }
      async function approve(button, tick, spot, ours) {
        const set = spot && !(spot.at.lat === v.lat && spot.at.lon === v.lon) ? spot.at : null; // the owner moved the pin
        try { await save(node, button, 'Approving…', path(p, b.id, 'approve'), { rev: b.rev, checked: true, shopId: ours.value, ...set }); } catch (error) { return gone(error) || refused(error, button); }
        logged();
        b.live = b.draft = { ...v, ...set };
        Object.assign(b, { state: 'live', sentAt: null, reason: null });
        moved();
        end(was ? 'Approved. Students see the new details now.' : `Approved. Students see the ${name} branch now.`, ['Live', 'live', 'tick'],
          element('p', 'The shop sees this in its bell. You can also tell it yourself:', 'quiet'), ...send(shop, was ? 'branchChanged' : 'branchLive', 'outline'));
      }
      async function reject(button, reason) {
        if (!reason.value) { reason.complain('Write what the shop should fix.'); return reason.input.focus(); }
        try { await save(node, button, 'Saving…', path(p, b.id, 'reject'), { rev: b.rev, reason: reason.value }); } catch (error) { return gone(error) || refused(error, button); }
        logged();
        Object.assign(b, { state: was ? 'live' : 'rejected', sentAt: null, reason: reason.value });
        moved();
        end(was ? 'Change rejected.' : 'Branch rejected.', ['Rejected', 'no'],
          element('p', 'The shop sees the reason in its bell and can send it again. You can also tell it yourself:', 'quiet'), ...send({ ...shop, reason: reason.value.replace(/([^.!?])$/, '$1.') }, 'branchNo', 'outline'));
      }
      decide();
      return node;
    }
    const refused = (error, button) => failed(error.detail === 'full' ? { ...error, detail: 'branch full' } : error, button);
    const jobs = partners => partners.filter(p => p.state === 'live').flatMap(p => all(p).filter(b => b.sentAt).map(b => [`branch:${b.id}`, 'pin', shopName(p),
      b.live ? `Changed its ${areaOf(b.live.place)} branch` : `New branch in ${areaOf(b.draft.place)}`, b.sentAt, () => card(p, b), b.rev]));

    // --- the tab on a shop's page ---
    // One branch to fill in: what students see now, or for a new one the main
    // shop's hours. Its photos are the shop's own to add and change.
    function form(p, b, ui) {
      const v = b && shown(b);
      const place = areaBox('Area', v?.place, 'Students know this branch by its area.');
      const address = field('Address', v?.address, { maxLength: 300 });
      const spot = spotter({ known: v && { lat: v.lat, lon: v.lon }, start: { lat: p.lat, lon: p.lon }, changed: () => { typing(true, ui); look(); } });
      const where = element('p', null, 'rk-where'), ours = listing(p, b);
      const chat = field('WhatsApp number', v?.whatsapp && phone(v.whatsapp), { type: 'tel', maxLength: 30, hint: `Leave empty to use the main branch's, ${phone(p.live.whatsapp)}.` });
      const ring = field('Phone number to call', v?.phone && phone(v.phone), { type: 'tel', maxLength: 30, hint: 'Leave empty to show no call button.' });
      const hours = weekBox(v ? v.hours : p.live.hours);
      let full = null;
      function look() {
        const got = spot.at && seats(p, b, spot.at);
        where.textContent = got ? got.text : '';
        full = got ? got.full : null;
        ours.draw(spot.at);
      }
      look();
      const box = add(element('div', null, 'ab-form'), add(element('div', null, 'rk-pair'), place.area.node, place.state.node), address.node, spot.head, spot.frame, spot.links, spot.panel, where, ours.node,
        add(element('div', null, 'rk-pair'), chat.node, ring.node), group('Opening hours', ...hours.nodes), v && v.photos.length > 0 && photos(p, v.photos));
      for (const kind of ['input', 'change']) box.addEventListener(kind, () => typing(true, ui));

      const keep = button(b ? 'Save branch' : 'Add branch', 'primary', async button => {
        const line = place.read();
        const number = f => [f, f.value && !phoneOk(f.value) && 'Enter a Malaysian phone number.'];
        const bad = [[address, !address.value && 'Enter the address.'], [spot, wrongSpot(spot.text)?.text || (full && `${full.name} already has ${SEATS} partners within ${NEAR_KM} km.`)], number(chat), number(ring)].filter(([, text]) => text);
        const late = hours.wrong(true);
        if (bad.length) complainAll(bad);
        else if (late) late.focus();
        if (!line) place.first.focus();
        if (!line || bad.length || late) return;
        const own = chat.value ? digits(chat.value) : null;
        const branch = { place: line, address: address.value, ...spot.at, hours: hours.value, phone: ring.value ? digits(ring.value) : null, whatsapp: own === p.live.whatsapp ? null : own, photos: v ? v.photos : [] };
        try { await save(box, button, 'Saving…', b ? path(p, b.id, 'save') : path(p), { ...(b && { rev: b.rev }), shopId: ours.value, branch }); } catch (error) {
          if (error.detail !== 'stale') return refused(error, button);
          return reopen(p.id, 'The shop changed this branch meanwhile. This is the newest version.', 'branches').catch(reload);
        }
        reopen(p.id, b ? 'Branch saved. Students see it now.' : 'Branch added. Students see it now.', 'branches').catch(reload);
      });
      const out = b && removal(p, b, box);
      return add(box, add(element('div', null, 'rk-acts'), keep, b && button('Remove branch', 'link danger', button => out.open(button))), out && out.node);
    }
    function removal(p, b, box) {
      return ask(`Remove the ${areaOf(shown(b).place)} branch? It leaves the card at once, with its photos and address.`, 'Remove branch', async button => {
        try { await save(box, button, 'Removing…', path(p, b.id, 'remove'), {}); } catch (error) { return failed(error, button); }
        reopen(p.id, 'Branch removed.', 'branches').catch(reload);
      });
    }

    // Live shops, and others that had branches: those are off with their shop.
    const hasTab = p => !!p.branches && !p.reach && (p.state === 'live' || p.branches.length > 0);
    function tab(p, ui) {
      const box = element('section', null, 'card ab-tab');
      const on = p.state === 'live';
      const row = (v, text, state, more) => {
        const src = v.photos[0] && p.photoUrls[v.photos[0].id]?.card;
        return add(element('div', null, 'ab-row'), src ? Object.assign(element('img'), { src, alt: '' }) : element('span', null, 'ab-none'),
          add(element('span', null, 'ab-names'), element('strong', areaOf(v.place)), element('small', text)), state, more);
      };
      // A button that opens a form under it, and drops it again: one at a time.
      // home: where the button stays while closed, when it moves into the form.
      const opener = (text, name, make, home) => {
        const holder = element('div', null, 'ab-open');
        holder.hidden = true;
        const say = open => {
          go.textContent = open ? 'Cancel' : text;
          go.setAttribute('aria-expanded', open);
          go.setAttribute('aria-label', name ? `${go.textContent}, ${name}` : go.textContent);
        };
        const close = () => { if (home) home.append(go); holder.hidden = true; holder.replaceChildren(); say(false); };
        const go = button(text, 'outline', () => {
          const mine = !holder.hidden;
          if (!mine && !typing(null, ui)) return; // another one has something typed
          for (const other of opened) other();
          opened.length = 0;
          typing(false, ui);
          if (mine) return go.focus();
          holder.append(make());
          holder.hidden = false;
          opened.push(close);
          say(true);
          if (!home) return;
          holder.querySelector('.ab-form > .rk-acts').append(go);
          holder.querySelector('input').focus();
        });
        say(false);
        if (home) home.append(go);
        return { go, holder };
      };
      const opened = [];
      add(box, add(element('header', null, 'rk-head'), element('h3', 'Branches'), element('span', `${all(p).length} of ${MOST}`, 'quiet')),
        element('p', 'The name, services, prices, offer and links come from the shop card. Address, hours, numbers and photos are for each branch.', 'quiet'),
        !on && element('p', 'This shop is not live, so its branches are off the site too. They come back with it.', 'rk-note'),
        row(p.live || p.draft, 'Main branch. ' + p.address, on && badge('Live', 'live', 'tick')));
      for (const b of all(p)) {
        const v = shown(b), name = areaOf(v.place);
        const text = b.reason ? `${b.live ? 'Change rejected' : 'Rejected'}: “${b.reason}”` : v.address;
        const state = b.sentAt ? badge(b.live ? 'Change waiting' : 'Waiting', 'wait', 'clock') : b.live ? on && badge('Live', 'live', 'tick') : badge('Rejected', 'no');
        if (on && b.sentAt) { const check = inPage('Check on Today', '#today'); check.setAttribute('aria-label', 'Check on Today, ' + name); add(box, row(v, text, state, check)); continue; }
        if (on) { const { go, holder } = opener('Edit', name, () => form(p, b, ui)); add(box, row(v, text, state, go), holder); continue; }
        const sure = removal(p, b, box);
        const out = button('Remove', 'outline danger', button => sure.open(button));
        out.setAttribute('aria-label', 'Remove, ' + name);
        add(box, row(v, text, state, out), sure.node);
      }
      if (!on) return box;
      if (all(p).length >= MOST) return add(box, element('p', `This shop has ${MOST} branches besides the main one. Remove one to add another.`, 'quiet'));
      const home = element('div', null, 'rk-acts');
      return add(box, opener('Add a branch', '', () => form(p, null, ui), home).holder, home);
    }

    // --- lines elsewhere ---
    const and = p => { const n = live(p).length; return n ? `and ${n} ${n === 1 ? 'branch' : 'branches'}` : ''; };
    const places = p => { const n = p ? live(p).length : 0; return n > 0 && element('p', `This shop has ${n + 1} places with the main one. Agree on one total for all of them. The date covers them all.`, 'rk-note'); };
    const each = p => [[p.live || p.draft, p.mainTaps], ...live(p).map(b => [b.live, b.taps])].map(([v, taps]) => [areaOf(v.place), taps]);
    function byBranch(p) {
      if (!live(p).length) return null;
      const table = element('table', null, 'ab-by');
      add(table, element('caption', 'By branch, this month'));
      const head = table.createTHead().insertRow();
      for (const name of ['Branch', 'Directions', 'WhatsApp', 'Calls']) { const cell = element('th', name); cell.scope = 'col'; head.append(cell); }
      const body = table.createTBody();
      for (const [area, taps] of each(p)) {
        const line = body.insertRow(), name = element('th', area);
        name.scope = 'row';
        line.append(name);
        for (const key of ['directions', 'whatsapp', 'phone']) line.insertCell().textContent = taps.thisMonth[key];
      }
      return table;
    }
    // Last month, for the message to the shop.
    const report = p => (live(p).length ? ` Ikut cawangan (WhatsApp, arah): ${each(p).map(([area, taps]) => `${area} ${taps.lastMonth.whatsapp}, ${taps.lastMonth.directions}`).join('; ')}.` : '');
    const areas = p => all(p).flatMap(b => [b.draft.place, b.live?.place]);
    return { jobs, tab, hasTab, and, places, byBranch, report, areas };
  }
};
