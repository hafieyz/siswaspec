(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const form = $('#credentials');
  const password = $('#password');
  const code = $('#code');
  const message = $('#message');
  const dashboard = $('#dashboard');
  const status = $('#status');
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const empty = { reported: 'Nothing reported. All clear.', hidden: 'No hidden posts.', latest: 'No posts yet.' };
  const kinds = { submission: 'Review', question: 'Question', answer: 'Answer' };
  const actions = { login: 'Sign in', logout: 'Sign out', hide: 'Hide', unhide: 'Unhide' };
  const ended = 'Signed out. Please sign in again.';
  const clock = { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  const time = new Intl.DateTimeFormat('en-GB', clock);
  const dateTime = new Intl.DateTimeFormat('en-GB', { ...clock, day: 'numeric', month: 'short', year: 'numeric' });
  let recovery = false;
  let session;
  let posts = {};
  let saving = false;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function timestamp(value) {
    const node = element('time', dateTime.format(new Date(value)));
    node.dateTime = value;
    return node;
  }

  async function request(path, body) {
    const headers = { 'X-Admin': '1' };
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch('/admin-api/' + path, {
      method: body ? 'POST' : 'GET', headers, credentials: 'same-origin',
      cache: 'no-store', body: JSON.stringify(body), signal: session?.signal
    });
    if (!response.ok) {
      const error = new Error(response.statusText);
      error.status = response.status;
      // 429 is either the lockout ({detail: 'Locked', until}) or the per-IP
      // rate limit ({detail: 'Too many requests'}, no until).
      if (response.status === 429) error.until = await response.json().then(data => data.until, () => undefined);
      throw error;
    }
    if (response.status !== 204) return response.json();
  }

  function showPassword(visible) {
    password.type = visible ? 'text' : 'password';
    $('#reveal').setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  }

  function useRecovery(enabled) {
    recovery = enabled;
    code.value = '';
    code.inputMode = enabled ? 'text' : 'numeric';
    code.autocomplete = enabled ? 'off' : 'one-time-code';
    code.placeholder = enabled ? 'abcd-ef23' : ' ';
    if (enabled) {
      code.removeAttribute('maxlength');
      code.removeAttribute('pattern');
    } else {
      code.maxLength = 6;
      code.pattern = '[0-9]{6}';
    }
    $('#code-wrap').classList.toggle('otp', !enabled);
    $('#code-label').textContent = enabled ? 'Recovery code' : 'Authenticator code';
    $('#switch-code span').textContent = enabled ? 'Use an authenticator code instead' : 'Use a recovery code instead';
  }

  $('#reveal').addEventListener('click', () => showPassword(password.type === 'password'));
  $('#switch-code').addEventListener('click', () => {
    useRecovery(!recovery);
    code.focus();
  });
  code.addEventListener('input', () => {
    if (!recovery) code.value = code.value.replace(/\D/g, '');
  });

  function signedOut(reason = '') {
    session?.abort();
    session = null;
    saving = false;
    posts = {};
    measure.disconnect();
    form.reset();
    showPassword(false);
    useRecovery(false);
    dashboard.hidden = true;
    for (const id of [...Object.keys(empty), 'log']) $('#' + id).replaceChildren();
    $('#login').hidden = false;
    message.textContent = reason;
    password.focus({ preventScroll: true });
  }

  async function signIn(credentials) {
    message.textContent = '';
    const submit = $('.primary');
    submit.disabled = true;
    $('#switch-code').disabled = true;
    $('.primary span').textContent = 'Signing in…';
    let checking = !credentials;
    try {
      if (credentials) {
        await request('login', credentials);
        checking = true;
      }
      const { expiresAt } = await request('session');
      $('#expiry').textContent = 'Signed in until ' + time.format(new Date(expiresAt));
      form.reset();
      showPassword(false);
      useRecovery(false);
      session = new AbortController();
      $('#login').hidden = true;
      dashboard.hidden = false;
      status.textContent = '';
      activate(tabs[0]);
      if (credentials) tabs[0].focus();
      for (const list of [...Object.keys(empty), 'log']) load(list);
    } catch (error) {
      $('#login').hidden = false;
      if (error.status === 401 && checking) {
        if (credentials) signedOut(ended);
      } else if (error.status === 401) {
        message.textContent = 'Wrong password or code.';
        code.value = '';
      } else if (error.status === 429) {
        const until = new Date(error.until);
        message.textContent = error.until && !isNaN(until)
          ? 'Too many tries. Try again at ' + time.format(until) + '.'
          : 'Too many tries. Wait a minute and try again.';
      } else if (error.status === 503) {
        message.textContent = 'Admin is not set up yet.';
      } else {
        message.textContent = "Couldn't connect. Try again.";
      }
      // On first load and after any failed try, the cursor waits in the password field.
      password.focus({ preventScroll: true });
    } finally {
      $('#loading').hidden = true;
      submit.disabled = false;
      $('#switch-code').disabled = false;
      $('.primary span').textContent = 'Sign in';
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    signIn({ password: password.value, code: code.value.trim() });
  });

  // Ignore late responses from a previous session, including after signing back in.
  async function authenticated(path, body, success, failure) {
    const current = session;
    try {
      const result = await request(path, body);
      if (session === current) success(result);
    } catch (error) {
      if (session !== current) return;
      if (error.status === 401) signedOut(ended);
      else failure();
    }
  }

  $('#logout').addEventListener('click', async () => {
    $('#logout').disabled = true;
    await authenticated('logout', {}, () => signedOut(), () => notify("Couldn't sign out. Try again.", true));
    $('#logout').disabled = false;
  });

  function activate(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', active);
      tab.tabIndex = active ? 0 : -1;
      $('#' + tab.getAttribute('aria-controls')).hidden = !active;
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', event => {
      const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      const next = tabs[(keys[event.key] + tabs.length) % tabs.length];
      activate(next);
      next.focus();
    });
  });

  function notify(text, error = false) {
    status.classList.toggle('error', error);
    status.textContent = text;
  }

  function load(list) {
    const panel = $('#' + list);
    const count = $('#tab-' + list + ' span');
    if (count) count.textContent = '(…)';
    const loading = element('p', 'Loading…', 'notice');
    panel.replaceChildren(loading);
    authenticated(list === 'log' ? 'log' : 'posts?list=' + list, undefined, data => {
      if (!loading.isConnected) return;
      if (list === 'log') renderLog(data);
      else render(list, data);
    }, () => {
      if (!loading.isConnected) return;
      if (count) count.textContent = '';
      const note = element('div', "Couldn't load.", 'notice');
      const retry = element('button', 'Try again', 'link');
      retry.addEventListener('click', () => load(list));
      note.append(retry);
      panel.replaceChildren(note);
    });
  }

  function render(list, data) {
    const panel = $('#' + list);
    const existing = new Map(posts[list]?.map((item, index) => [item, panel.children[index]]));
    posts[list] = data;
    const count = $('#tab-' + list + ' span');
    if (count) count.textContent = '(' + data.length + ')';
    panel.replaceChildren(...data.map(post => existing.get(post) || postCard(post, list)));
    if (!data.length) panel.append(element('p', empty[list], 'card notice'));
  }

  // A hidden tab has no measurable width until it becomes active.
  const measure = new ResizeObserver(entries => {
    for (const { target } of entries) {
      if (target.classList.contains('clamped')) {
        target.nextElementSibling.hidden = target.scrollHeight <= target.clientHeight + 1;
      }
    }
  });

  function postCard(post, list) {
    const card = element('article', null, 'card');
    const meta = element('header', null, 'meta');
    meta.append(element('span', kinds[post.kind], 'badge'), element('strong', post.author), timestamp(post.createdAt));
    card.append(meta);
    if (post.title) card.append(element('h3', post.title));
    if (post.kind === 'answer') card.append(element('p', 'On: ' + post.questionTitle, 'context'));
    if (post.text) {
      const text = element('p', post.text, 'content clamped');
      const more = element('button', 'Show more', 'link');
      more.hidden = true;
      more.setAttribute('aria-expanded', 'false');
      more.addEventListener('click', () => {
        const collapsed = text.classList.toggle('clamped');
        more.textContent = collapsed ? 'Show more' : 'Show less';
        more.setAttribute('aria-expanded', !collapsed);
      });
      card.append(text, more);
      measure.observe(text);
    }
    card.append(postActions(post, list));
    return card;
  }

  function postActions(post, list) {
    const footer = element('footer', null, 'actions');
    const showing = post.status === 'approved';
    if (list === 'reported') {
      footer.append(element('span', post.reports + (post.reports === 1 ? ' report' : ' reports'), 'danger'));
    } else if (list === 'latest') {
      footer.append(element('span', showing ? 'Showing' : 'Hidden', showing ? 'badge showing' : 'badge hidden'));
    }
    const button = element('button', showing ? 'Hide' : 'Unhide', showing ? 'outline danger' : 'outline');
    button.disabled = saving;
    button.addEventListener('click', () => moderate(post, list, button, showing));
    footer.append(button);
    return footer;
  }

  function setSaving(value) {
    saving = value;
    for (const button of dashboard.querySelectorAll('.actions button')) button.disabled = value;
  }

  function moderate(post, list, button, hiding) {
    const action = hiding ? 'hide' : 'unhide';
    const path = ['posts', post.kind, post.id, action].map(encodeURIComponent).join('/');
    const index = posts[list].indexOf(post);
    notify('');
    button.textContent = hiding ? 'Hiding…' : 'Unhiding…';
    setSaving(true);
    authenticated(path, {}, result => {
      setSaving(false);
      const hidden = result.status !== 'approved';
      // Unhide also clears the post's reports, so it never returns to Reported.
      const updated = { ...post, status: result.status, reports: hidden ? post.reports : 0 };
      const matches = item => item.kind === post.kind && item.id === post.id;
      for (const name of Object.keys(empty)) {
        const items = posts[name];
        if (!items) {
          load(name);
        } else if (name === 'latest') {
          const position = items.findIndex(matches);
          if (position < 0) continue;
          items[position] = updated;
          $('#latest').children[position].querySelector('footer').replaceWith(postActions(updated, name));
        } else {
          const remaining = items.filter(item => !matches(item));
          if (name === 'hidden' && hidden) remaining.unshift(updated);
          render(name, remaining);
        }
      }
      const panel = $('#' + list);
      if (!panel.hidden) {
        const buttons = panel.querySelectorAll('.actions button');
        (buttons[index] || buttons[buttons.length - 1] || panel).focus({ preventScroll: true });
      }
      notify(hidden ? 'Hidden.' : 'Unhidden.');
      load('log');
    }, () => {
      setSaving(false);
      button.textContent = actions[action];
      button.focus({ preventScroll: true });
      notify("Couldn't save. Try again.", true);
    });
  }

  function renderLog(entries) {
    const log = $('#log');
    if (!entries.length) {
      log.replaceChildren(element('p', 'No entries yet.', 'notice'));
      return;
    }
    const table = element('table');
    table.setAttribute('aria-labelledby', 'log-title');
    const header = table.createTHead().insertRow();
    for (const label of ['Time', 'Action', 'Post ID', 'Result']) header.append(element('th', label));
    const body = table.createTBody();
    for (const entry of entries) {
      const row = body.insertRow();
      row.insertCell().append(timestamp(entry.at));
      row.insertCell().textContent = actions[entry.action] ?? entry.action;
      row.insertCell().textContent = entry.postId ?? '—';
      const result = row.insertCell();
      const mark = element('span', entry.ok ? '✓' : '✗', entry.ok ? 'ok' : 'danger');
      mark.setAttribute('aria-hidden', 'true');
      result.append(mark, element('span', entry.ok ? 'OK' : 'Failed', 'sr-only'));
    }
    log.replaceChildren(table);
  }

  signIn();
})();
