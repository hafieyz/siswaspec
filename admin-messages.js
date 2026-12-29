/* Admin page: our messages to partner shops, which arrive in the bell on the
   shop's own page (docs/specs/shop-bell.md). To one shop, or to every live one.
   admin-rakan.js holds the shops, places the buttons and hands this file its
   helpers. The preview is drawn by the bell's own code (rakan-notices.js). */
(() => {
  'use strict';

  const TITLE = 60, TEXT = 300; // letters; the API refuses more
  const PLACES = { '': 'No button', closing: 'Closing dates', hours: 'Opening hours', photos: 'Photos', services: 'Services and prices', offer: 'Student offer', certificate: 'SSM certificate' };

  const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('');
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kuala_Lumpur' });
  // The words alone: the API tidies the spaces.
  const plain = m => JSON.stringify([m.ms.title, m.ms.text, m.en?.title, m.en?.text, m.go].map(v => (v || '').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim()));

  function start(kit) {
    const { element, add, icon, button, link, field, select, ask, done, save, call, page, notify, logged, whatsapp, shopName, partners, back, unsaved } = kit;

    // A box that shows how many letters it has.
    function box(label, most, lang, rows) {
      const f = field(label, '', { maxLength: most, ...(rows && { rows }) });
      const left = element('small');
      left.id = f.input.id + '-left';
      const name = f.node.querySelector('label');
      const line = element('div', null, 'am-line');
      name.replaceWith(line);
      add(line, name, left);
      f.input.lang = lang;
      f.input.setAttribute('aria-describedby', f.input.getAttribute('aria-describedby') + ' ' + left.id);
      const draw = () => { left.textContent = `${f.input.value.length} / ${most}`; };
      f.input.addEventListener('input', draw);
      f.clear = () => { f.input.value = ''; f.complain(''); draw(); };
      draw();
      return f;
    }

    // p: one shop, or null for every live shop.
    function compose(p) {
      const n = partners().filter(shop => shop.state === 'live').length;
      const nobody = !p && !n;
      const title = box('Title', TITLE, 'ms'), text = box('Message', TEXT, 'ms', 4);
      const titleEn = box('Title in English', TITLE, 'en'), textEn = box('Message in English', TEXT, 'en', 4);
      const boxes = [title, text, titleEn, textEn];
      // Only what this shop can open: no closing dates before it is live, and
      // nothing once its period is over.
      const { closing, ...early } = PLACES;
      const go = select('Button (optional)', p?.state === 'draft' ? early : PLACES);
      const locked = p?.state === 'stopped';
      go.node.append(element('small', "Opens that part of the shop's page."));
      const english = add(element('div', null, 'am-more'), titleEn.node, textEn.node);
      english.hidden = true;
      const more = button('Add English', 'link am-add', () => {
        english.hidden = !english.hidden;
        more.textContent = english.hidden ? 'Add English' : 'Remove English';
        if (english.hidden) { titleEn.clear(); textEn.clear(); } else titleEn.input.focus();
        edited();
      });
      const written = () => ({
        ms: { title: title.value, text: text.value },
        en: english.hidden ? null : { title: titleEn.value, text: textEn.value },
        go: go.input.value || null
      });

      // --- what the shop sees ---
      let lang = 'ms';
      const screen = element('div', null, 'am-screen');
      const langs = element('div', null, 'rk-filter');
      langs.setAttribute('role', 'group');
      langs.setAttribute('aria-label', 'Language of the preview');
      for (const [key, name] of [['ms', 'Malay'], ['en', 'English']]) {
        const b = button(name, '', () => { lang = key; look(); });
        b.dataset.lang = key;
        langs.append(b);
      }
      function look() {
        const { ms, en, go } = written();
        const both = !!en && !!(en.title || en.text);
        langs.hidden = !both;
        if (!both) lang = 'ms';
        for (const b of langs.children) b.setAttribute('aria-pressed', b.dataset.lang === lang);
        screen.lang = lang;
        screen.replaceChildren(window.RakanNotices.row({
          kind: 'message', at: new Date().toISOString(), seen: false, go,
          ms: { title: ms.title || 'Tajuk mesej', text: ms.text || 'Mesej anda muncul di sini semasa anda menaip.' },
          en: both ? { title: en.title || 'Title', text: en.text } : null
        }, { lang }));
      }

      // --- sending ---
      let id = newId(); // the same until it has arrived, so it can't arrive twice
      let tried = false;
      const form = element('section', null, 'card am-form');
      const after = element('div', null, 'am-after');
      const sure = ask(`Send this to ${count(n, 'live shop', 'live shops')}? You can delete it later, but not change it.`, `Send to ${count(n, 'shop', 'shops')}`, deliver);
      sure.node.querySelector('.danger').className = 'primary';
      sure.node.querySelector('.outline').textContent = 'Keep writing';
      const send = button(p || nobody ? 'Send' : `Send to ${count(n, 'shop', 'shops')}`, 'primary', b => {
        const need = [[title, 'Write a title.'], [text, 'Write the message.'],
          ...(english.hidden ? [] : [[titleEn, 'Write the English title, or remove English.'], [textEn, 'Write the English message, or remove English.']])];
        const empty = need.filter(([f, words]) => { f.complain(f.value ? '' : words); return !f.value; });
        if (empty.length) return empty[0][0].input.focus();
        if (p) deliver(b); else sure.open(b);
      });
      send.disabled = nobody;
      const fields = add(element('div', null, 'am-fields'), title.node, text.node, more, english,
        element('p', 'Without English, shops that use English see the Malay words.', 'quiet'), !locked && go.node);
      function edited() {
        unsaved(boxes.some(f => f.value));
        sure.node.hidden = true;
        look();
      }
      form.addEventListener('input', edited);

      async function deliver(b) {
        const m = written();
        let got;
        fields.inert = true;
        try {
          got = await save(form.closest('.rk-body'), b, 'Sending…', 'messages', { id, to: p ? p.id : null, ...m });
        } catch (error) {
          tried = true;
          const why = { ended: 'The partnership with this shop has ended.', 'no live shops': 'No shop is live now.' }[error.detail]
            || (error.status === 404 ? 'This shop has been deleted.' : error.status ? 'Wait a minute, then try again.' : 'Check your internet, then try again.');
          notify('Not sent. ' + why, true);
          return b.focus({ preventScroll: true });
        } finally { fields.inert = false; }
        // The answer to an earlier try was lost, and the words changed since.
        const earlier = tried && plain(got) !== plain(m);
        id = newId();
        tried = false;
        made = [got, ...made];
        sent();
        logged();
        if (earlier) {
          notify(`${p ? 'The shop already has' : 'The shops already have'} the version from before your change. To send this one too, press Send again.`, true);
          return b.focus({ preventScroll: true });
        }
        for (const f of boxes) f.clear();
        go.input.value = '';
        if (!english.hidden) more.click();
        edited();
        const said = done(p ? `Sent to ${shopName(p)}.` : `Sent to ${count(got.sentTo, 'shop', 'shops')}.`);
        after.replaceChildren(said);
        if (p) {
          const open = link('', whatsapp(p.contactPhone, `Hai, ini SiswaSpecs. ${m.ms.title}\n\n${m.ms.text}\n\nBuka halaman kedai anda: https://siswaspecs.com/rakan`), 'outline');
          add(after, add(element('div', null, 'rk-acts'), add(open, icon('chat'), 'Also open in WhatsApp')));
        }
        said.focus({ preventScroll: true });
      }

      // --- sent before, with who has read it ---
      const past = element('section', null, 'am-past');
      let made = []; // sent from this page
      let old = null; // from the API, once it has answered
      async function load() {
        past.hidden = false;
        past.replaceChildren(element('p', 'Loading…', 'quiet'));
        try {
          old = (await call('messages')).filter(m => m.to === (p ? p.id : null));
          sent();
        } catch {
          past.replaceChildren(add(element('div', "Couldn't load the messages you sent before.", 'notice'), button('Try again', 'link', load)));
        }
      }
      function sent() {
        const all = [...made, ...(old || []).filter(m => !made.some(x => x.id === m.id))];
        past.hidden = !all.length;
        const name = element('h3', p ? 'Sent to this shop' : 'Sent to all shops');
        name.tabIndex = -1;
        past.replaceChildren(name, ...all.map(sentRow));
      }
      function sentRow(m) {
        const row = element('article', null, 'card am-sent');
        const name = element('h4', m.ms.title), words = element('p', m.ms.text);
        name.lang = words.lang = 'ms';
        const sure = ask(p ? "Delete this message from the shop's list, also if it was read?" : "Delete this message from every shop's list, also where it was read?", 'Delete', async b => {
          try { await save(row, b, 'Deleting…', `messages/${m.id}/delete`, {}); } catch (error) {
            if (error.status !== 404) { // 404: already gone
              notify('Not deleted. Try again.', true);
              return b.focus({ preventScroll: true });
            }
          }
          made = made.filter(x => x.id !== m.id);
          old = old && old.filter(x => x.id !== m.id);
          sent();
          logged();
          notify('Message deleted.');
          (past.hidden ? head : past.firstElementChild).focus({ preventScroll: true });
        });
        const read = element('p', p ? (m.readAt ? `Read ${when.format(new Date(m.readAt))}` : 'Not read yet') : null, 'am-read');
        if (!p) {
          const part = element('i');
          part.style.width = `${100 * m.readBy / m.sentTo}%`;
          add(read, add(element('span', null, 'rk-life'), part), `Read by ${m.readBy} of ${count(m.sentTo, 'shop', 'shops')}`);
        }
        const remove = button('Delete', 'link', b => sure.open(b));
        remove.setAttribute('aria-label', `Delete “${m.ms.title}”`);
        const at = element('time', when.format(new Date(m.at)));
        at.dateTime = m.at;
        return add(row, add(element('header', null, 'rk-head'), name, at), words, add(element('footer'), read, remove), sure.node);
      }

      add(form, fields, nobody && element('p', 'No shop is live now, so there is nobody to send this to.', 'notice'), add(element('div', null, 'rk-acts am-send'), send), sure.node, after);
      const seen = add(element('section', null, 'card am-look'), add(element('header', null, 'rk-head'), element('h3', 'What the shop sees'), langs), screen,
        element('p', p ? "The bell on its page rings. It doesn't make a phone ring, so use WhatsApp too when it is urgent." : "The bell on every live shop's page rings. It doesn't make a phone ring.", 'quiet'));
      const head = page(p ? `Message ${shopName(p)}` : 'Message all shops', null,
        { question: 'Leave without sending this message?', ...(p && { label: 'Back to the shop', leave: () => back(p) }) },
        add(element('div', null, 'rk-duo am-duo'), form, seen), past);
      look();
      load();
      head.focus({ preventScroll: true });
      scrollTo(0, 0);
    }
    return { compose };
  }

  window.AdminMessages = { start };
})();
