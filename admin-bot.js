/* Admin page, Numbers: a key for OpenBot. There are two, one to read the owner's
   notices and one to send laptop aid. A new key is on the screen once and is
   never kept here. */
(() => {
  'use strict';

  // path: its routes. about: what the key is for. loses: what stops without it.
  // late: after how long without a check it stands out.
  window.AdminBot = ({ panel, path, about, loses, late, element, since, lines, authenticated, notify }) => {
    let run = 0;
    let busy = false;
    let open = false; // a new key or a question is on the screen: leave it there

    function button(label, className, action) {
      const node = element('button', label, className);
      node.type = 'button';
      node.addEventListener('click', () => { if (!busy) action(node); });
      return node;
    }
    function choices(...buttons) {
      const row = element('div', null, 'bot-do');
      row.append(...buttons);
      return row;
    }
    const quiet = text => element('p', text, 'quiet');
    const focusFirst = () => panel.querySelector('button')?.focus({ preventScroll: true });

    function show(state) {
      open = false;
      if (!state.exists) {
        panel.replaceChildren(quiet(about),
          choices(button('Create key', 'outline', node => create(node))));
        return;
      }
      let seen = element('span', 'Not yet');
      if (state.lastUsedAt) {
        seen = since(state.lastUsedAt);
        if (Date.now() - Date.parse(state.lastUsedAt) > late) seen.className = 'caution';
      }
      panel.replaceChildren(lines([['Last check', seen], ['Key made', since(state.createdAt)]]), choices(
        button('New key', 'outline', () => ask(state, 'Make a new key? The old one stops working at once.', 'Make new key', 'outline', create)),
        button('Revoke', 'outline danger', () => ask(state, 'Revoke the key? ' + loses, 'Revoke key', 'outline danger', revoke))));
    }

    function ask(state, text, label, className, action) {
      open = true;
      const question = element('p', text, 'bot-ask');
      question.id = path + '-ask';
      const cancel = button('Cancel', 'outline', () => { show(state); focusFirst(); });
      const yes = button(label, className, action);
      for (const node of [cancel, yes]) node.setAttribute('aria-describedby', question.id);
      panel.replaceChildren(question, choices(yes, cancel));
      cancel.focus({ preventScroll: true });
    }

    function send(to, node, working, success, failure) {
      const label = node.textContent;
      node.textContent = working;
      busy = true;
      const mine = ++run;
      authenticated(to, {}, data => { busy = false; if (mine === run) success(data); }, error => {
        busy = false;
        if (mine !== run) return;
        node.textContent = label;
        failure(error);
      });
    }

    function create(node) {
      send(path, node, 'Making…', ({ key }) => {
        open = true;
        const box = element('input');
        box.readOnly = true;
        box.value = key;
        box.setAttribute('aria-label', 'Key for OpenBot');
        box.spellcheck = false;
        box.addEventListener('focus', () => box.select());
        const copy = button('Copy key', 'outline', async () => {
          try {
            await navigator.clipboard.writeText(key);
            notify('Key copied.');
          } catch {
            box.focus();
            notify("Couldn't copy. The key is selected, so copy it yourself.", true);
          }
        });
        panel.replaceChildren(element('p', 'Copy the key now. It is not shown again.', 'bot-ask'), box, choices(copy,
          button('Done', 'outline', () => { show({ exists: true, createdAt: new Date().toISOString(), lastUsedAt: null }); focusFirst(); load(); })));
        copy.focus({ preventScroll: true });
      }, () => notify("Couldn't make a key. Try again.", true));
    }

    function revoke(node) {
      const gone = () => { show({ exists: false }); focusFirst(); notify('Key revoked.'); };
      // 404: it was already gone.
      send(path + '/revoke', node, 'Revoking…', gone, error => error.status === 404 ? gone() : notify("Couldn't revoke the key. Try again.", true));
    }

    function load() {
      if (busy || open) return;
      const mine = ++run;
      const still = () => mine === run && !open;
      authenticated(path, undefined, state => { if (still()) show(state); }, error => {
        if (still()) panel.replaceChildren(quiet(error.status === 503 || error.status === 404 ? 'Not set up yet.' : "Couldn't check the key. Press Refresh."));
      });
    }

    function clear() {
      run++;
      busy = open = false;
      panel.replaceChildren();
    }
    return { load, clear };
  };
})();
