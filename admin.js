(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const form = $('#credentials');
  const password = $('#password');
  const code = $('#code');
  const message = $('#message');
  const dashboard = $('#dashboard');
  const status = $('#status');
  const tabs = [...document.querySelectorAll('[data-page="posts"] [role="tab"]')];
  const empty = { reported: 'Nothing reported. All clear.', hidden: 'No hidden posts.', latest: 'No posts yet.' };
  const kinds = { submission: 'Review', question: 'Question', answer: 'Answer' };
  const ended = 'Signed out. Please sign in again.';
  const clock = { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  const time = new Intl.DateTimeFormat('en-GB', clock);
  const dateTime = new Intl.DateTimeFormat('en-GB', { ...clock, day: 'numeric', month: 'short', year: 'numeric' });
  let recovery = false;
  let session;
  let posts = {};
  let logged = null; // the log as the API sent it
  let saving = false;
  const failed = new Set(); // lists that did not load
  // From /data/models.json on each overview load: the Listings panel's
  // figures and the laptop names for Top laptops.
  let listings = null;
  let names = new Map();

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

  // "20 min ago", with the full date and time on hover.
  function since(value) {
    const node = timestamp(value);
    node.title = node.textContent;
    node.textContent = window.AdminLog.ago(value, new Date());
    return node;
  }

  // body: an object, sent as JSON, or a photo (a Blob), sent as it is.
  async function request(path, body) {
    const headers = { 'X-Admin': '1' };
    const file = body instanceof Blob;
    if (body) headers['Content-Type'] = file ? body.type : 'application/json';
    const response = await fetch('/admin-api/' + path, {
      method: body ? 'POST' : 'GET', headers, credentials: 'same-origin',
      cache: 'no-store', body: file ? body : JSON.stringify(body), signal: session?.signal
    });
    if (!response.ok) {
      const error = new Error(response.statusText);
      error.status = response.status;
      // 429 is either the lockout ({detail: 'Locked', until}) or the per-IP
      // rate limit ({detail: 'Too many requests'}, no until).
      if (response.status === 429) error.until = await response.json().then(data => data.until, () => undefined);
      if (response.status === 409 || response.status === 422 || response.status === 503) {
        error.detail = await response.json().then(data => data.detail, () => undefined);
      }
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
    logged = null;
    photos = null;
    photosState = 'loading';
    failed.clear();
    siteHealth = undefined;
    rakan.clear();
    aid.clear();
    today.clear();
    for (const key of keys) key.clear();
    notify('');
    measure.disconnect();
    form.reset();
    showPassword(false);
    useRecovery(false);
    dashboard.hidden = true;
    overviewRun++;
    listings = null;
    names = new Map();
    panels.hidden = true;
    updatedLine.textContent = '';
    $('#checked').textContent = '';
    for (const part of panels.querySelectorAll('.body')) part.replaceChildren();
    figures = {};
    setRange('today');
    showTiles();
    $('#health').hidden = true;
    for (const id of [...Object.keys(empty), 'photos', 'log']) $('#' + id).replaceChildren();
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
      notify('');
      activate(tabs[0]);
      openPage(credentials);
      loadAll();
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
      else failure(error);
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
    if (selected.id === 'tab-photos' && photos && Date.now() - photosAt > LINK_MS) loadPhotos();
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

  // A short message at the edge of the screen, with one thing to press if
  // there is one. It goes by itself, but not while someone is on it.
  const toast = $('#toast');
  const toastButton = $('#toast-do');
  let toastTimer;
  function notify(text, error = false, action = null) {
    clearTimeout(toastTimer);
    status.classList.toggle('error', error);
    status.textContent = text;
    toast.classList.toggle('open', !!text);
    toastButton.hidden = !action;
    toastButton.textContent = action ? action[0] : '';
    toastButton.onclick = action && (() => { notify(''); action[1](); });
    const leave = () => { toastTimer = toast.matches(':hover, :focus-within') ? setTimeout(leave, 2000) : setTimeout(() => notify(''), 0); };
    if (text) toastTimer = setTimeout(leave, error ? 12000 : 8000);
  }

  // The six pages, each with its own address: #today, #shops and so on.
  const pages = [...document.querySelectorAll('[data-page]')];
  const menu = $('#menu');
  const pageNow = () => pages.find(page => !page.hidden)?.dataset.page;
  function openPage(focus) {
    const links = [...menu.children];
    const at = Math.max(0, links.findIndex(link => link.hash === location.hash));
    const name = links[at].hash.slice(1);
    if (pageNow() === name && !focus) return;
    if (pageNow() !== name) today.leave();
    links.forEach((link, index) => { if (index === at) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); });
    menu.style.setProperty('--at', at);
    for (const page of pages) page.hidden = page.dataset.page !== name;
    if (name === 'today') {
      if (photos && Date.now() - photosAt > LINK_MS) loadPhotos();
      today.update();
    }
    if (name === 'shops') rakan.shown();
    if (name === 'aid') aid.shown();
    if (name === 'numbers') showTiles(true);
    if (name === 'posts') activate(tabs.find(tab => tab.getAttribute('aria-selected') === 'true'));
    scrollTo(0, 0);
    if (focus) $(`[data-page="${name}"] h1`).focus({ preventScroll: true });
  }
  function go(name) {
    if (location.hash !== '#' + name) location.hash = name;
    openPage(pageNow() !== name);
  }
  menu.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) location.hash = link.hash;
    openPage();
  });
  addEventListener('hashchange', () => { if (session) openPage(); });
  $('#theme').addEventListener('click', () => window.SiswaTheme.toggle());

  function loadAll() {
    loadOverview();
    for (const list of [...Object.keys(empty), 'log']) load(list);
    loadPhotos();
    aid.load();
    if (!rakan.unsaved()) return rakan.load();
    notify('Shops were not checked: you have changes that are not saved.', true);
  }
  $('#again').addEventListener('click', loadAll);

  function load(list) {
    const panel = $('#' + list);
    const count = $('#tab-' + list + ' span');
    if (count) count.textContent = '(…)';
    const loading = element('p', 'Loading…', 'notice');
    panel.replaceChildren(loading);
    failed.delete(list);
    if (list === 'log') logged = null; // the old one must not be drawn over the new one
    authenticated(list === 'log' ? 'log' : 'posts?list=' + list, undefined, data => {
      if (!loading.isConnected) return;
      if (list === 'log') {
        logged = data;
        renderLog();
      } else {
        render(list, data);
        renderLog();
      }
    }, () => {
      if (!loading.isConnected) return;
      failed.add(list);
      delete posts[list];
      today.update();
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
    if (list === 'reported') today.update();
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
    meta.append(element('span', kinds[post.kind], 'badge'), element('strong', post.author), since(post.createdAt));
    card.append(meta);
    card.classList.add('post');
    card.classList.toggle('off', post.status !== 'approved');
    if (post.title) card.append(element('h3', post.title));
    if (post.kind === 'answer') card.append(element('p', 'On: ' + post.questionTitle, 'context'));
    if (post.text) card.append(...longText(post.text));
    // Three visitors reported it, so the API hid it. Keep hidden settles that.
    if (list === 'hidden' && post.status === 'pending') card.append(element('p', post.reports ? `Hidden by ${reportCount(post)}` : 'Hidden by reports', 'why danger'));
    card.append(postActions(post, list));
    return card;
  }

  // Up to six lines, with Show more when there are more.
  function longText(value) {
    const text = element('p', value, 'content clamped');
    const more = element('button', 'Show more', 'link');
    more.hidden = true;
    more.setAttribute('aria-expanded', 'false');
    more.addEventListener('click', () => {
      const collapsed = text.classList.toggle('clamped');
      more.textContent = collapsed ? 'Show more' : 'Show less';
      more.setAttribute('aria-expanded', !collapsed);
    });
    measure.observe(text);
    return [text, more];
  }

  const reportCount = post => post.reports + (post.reports === 1 ? ' report' : ' reports');

  function postActions(post, list) {
    const footer = element('footer', null, 'actions');
    const showing = post.status === 'approved';
    if (list === 'reported') {
      footer.append(element('span', reportCount(post), 'danger'));
    } else if (list === 'latest') {
      footer.append(element('span', showing ? 'Showing' : 'Hidden', showing ? 'badge showing' : 'badge hidden'));
    }
    const add = (label, className, action) => {
      const button = element('button', label, className);
      button.disabled = saving;
      button.addEventListener('click', () => action(button));
      footer.append(button);
    };
    add(showing ? 'Hide' : 'Unhide', showing ? 'outline danger' : 'outline', button => moderate(post, list, button, showing));
    if (list === 'hidden') {
      if (post.status === 'pending') add('Keep hidden', 'outline', button => moderate(post, list, button, true, ['Kept hidden.']));
      // An API that cannot delete yet does not send the number of answers.
      if ('answers' in post) add('Delete', 'outline danger', () => askDelete(post, footer));
    }
    return footer;
  }

  function setSaving(value) {
    saving = value;
    for (const button of dashboard.querySelectorAll('.actions button')) button.disabled = value || button.classList.contains('unseen');
  }

  // On screen, so focus can move there.
  const inView = panel => panel.getClientRects().length > 0;

  // In the place of the card's buttons, until it is answered.
  let questions = 0;
  function askDelete(post, footer) {
    const sure = element('div', null, 'sure');
    const text = element('p', "Delete for good? This can't be undone."
      + (post.answers ? post.answers === 1 ? ' 1 answer will be deleted too.' : ` ${post.answers} answers will be deleted too.` : '')
      + (post.hasPhoto ? ' Its photo will be deleted too.' : ''));
    text.id = 'sure-' + ++questions;
    const row = element('div', null, 'actions');
    const go = element('button', 'Delete for good', 'outline danger');
    const cancel = element('button', 'Cancel', 'outline');
    cancel.setAttribute('aria-describedby', text.id);
    go.addEventListener('click', () => deletePost(post, go));
    cancel.addEventListener('click', () => {
      sure.replaceWith(footer);
      footer.lastChild.focus({ preventScroll: true });
    });
    row.append(go, cancel);
    sure.append(text, row);
    footer.replaceWith(sure);
    cancel.focus({ preventScroll: true });
    sure.scrollIntoView({ block: 'nearest' });
  }

  const samePost = post => item => item.kind === post.kind && item.id === post.id;

  // The card that took this one's place, or the empty list.
  function focusCard(panel, index) {
    if (!inView(panel)) return;
    const buttons = [...panel.children].map(card => card.querySelector('.actions button')).filter(Boolean);
    (buttons[index] || buttons.at(-1) || panel).focus({ preventScroll: true });
  }

  function deletePost(post, go) {
    if (saving) return;
    const index = posts.hidden.indexOf(post);
    const leave = text => {
      for (const name of Object.keys(empty)) {
        if (posts[name]) render(name, posts[name].filter(item => !samePost(post)(item)));
      }
      const photo = post.kind === 'submission' && allPhotos().find(item => item.submissionId === post.id);
      if (photo) changePhoto(photo, null);
      focusCard($('#hidden'), index);
      notify(text);
      load('log');
    };
    // The lists do not say which question an answer belongs to.
    const reload = () => Object.keys(empty).forEach(load);
    notify('');
    go.textContent = 'Deleting…';
    setSaving(true);
    authenticated(['posts', post.kind, post.id, 'delete'].map(encodeURIComponent).join('/'), {}, result => {
      setSaving(false);
      leave('Deleted' + (result.answers ? ` with ${result.answers} ${result.answers === 1 ? 'answer' : 'answers'}` : '') + '.');
      if (result.answers) {
        // Loading the list again takes the focused card with it.
        if (inView($('#hidden'))) $('#hidden').focus({ preventScroll: true });
        reload();
      }
    }, error => {
      setSaving(false);
      if (error.status === 404) return leave('That post was already gone.');
      if (error.status === 409) {
        $('#hidden').focus({ preventScroll: true });
        notify('Students can see this post again. Hide it first.', true);
        return reload();
      }
      go.textContent = 'Delete for good';
      go.focus({ preventScroll: true });
      notify(error.detail === 'bucket not reachable' ? 'The photo storage did not answer, so the review is still here. Try again.' : "Couldn't delete. Try again.", true);
    });
  }

  // done: what to say when it worked, if not the usual, and a button for it.
  function moderate(post, list, button, hiding, done = []) {
    const action = hiding ? 'hide' : 'unhide';
    const label = button.textContent;
    const path = ['posts', post.kind, post.id, action].map(encodeURIComponent).join('/');
    const index = posts[list]?.indexOf(post);
    notify('');
    button.textContent = hiding && post.status === 'approved' ? 'Hiding…' : done[0] ? 'Saving…' : 'Unhiding…';
    setSaving(true);
    authenticated(path, {}, result => {
      setSaving(false);
      const hidden = result.status !== 'approved';
      // Unhide also clears the post's reports, so it never returns to Reported.
      const updated = { ...post, status: result.status, reports: hidden ? post.reports : 0 };
      const matches = samePost(post);
      for (const name of Object.keys(empty)) {
        const items = posts[name];
        if (!items) {
          load(name);
        } else if (name === 'latest') {
          const position = items.findIndex(matches);
          if (position < 0) continue;
          items[position] = updated;
          const card = $('#latest').children[position];
          card.querySelector('footer').replaceWith(postActions(updated, name));
          card.classList.toggle('off', hidden);
        } else {
          const stays = name === 'hidden' && hidden;
          const remaining = items.flatMap(item => !matches(item) ? [item] : stays ? [updated] : []);
          if (stays && !remaining.includes(updated)) remaining.unshift(updated);
          render(name, remaining);
        }
      }
      focusCard($('#' + list), index);
      const photo = post.kind === 'submission' && allPhotos().find(item => item.submissionId === post.id);
      if (photo) changePhoto(photo, { reviewStatus: result.status });
      notify(done[0] || (hidden ? 'Hidden.' : 'Unhidden.'), false, done[1] && [done[1][0], () => done[1][1](updated)]);
      load('log');
    }, () => {
      setSaving(false);
      button.textContent = label;
      button.focus({ preventScroll: true });
      notify("Couldn't save. Try again.", true);
    });
  }

  // Photos on reviews. Links to the private bucket last 10 minutes, so a list
  // older than 9 is loaded again when the tab is opened.
  const LINK_MS = 9 * 60000;
  let photos = null;
  let photosState = 'loading'; // loading, ready, off (not set up yet) or failed
  let photosAt = 0;
  const photoCards = new WeakMap();
  const allPhotos = () => photos ? [...photos.waiting, ...photos.approved] : [];

  function loadPhotos() {
    const panel = $('#photos');
    const count = $('#tab-photos span');
    const loading = element('p', 'Loading…', 'notice');
    count.textContent = '(…)';
    // The button that asked for this is about to go.
    if (panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    panel.replaceChildren(loading);
    authenticated('photos', undefined, data => {
      if (!loading.isConnected) return;
      photos = data;
      photosState = 'ready';
      photosAt = Date.now();
      renderPhotos();
      renderLog();
    }, error => {
      if (!loading.isConnected) return;
      photos = null;
      photosState = error.status === 503 ? 'off' : 'failed';
      today.update();
      count.textContent = '';
      if (error.status === 503) {
        panel.replaceChildren(element('p', 'Photos are not set up yet.', 'card notice'));
        return;
      }
      const note = element('div', "Couldn't load.", 'notice');
      const retry = element('button', 'Try again', 'link');
      retry.addEventListener('click', loadPhotos);
      note.append(retry);
      panel.replaceChildren(note);
    });
  }

  function renderPhotos() {
    $('#tab-photos span').textContent = '(' + photos.waiting.length + ')';
    const cardFor = photo => {
      if (!photoCards.has(photo)) photoCards.set(photo, photoCard(photo));
      return photoCards.get(photo);
    };
    const panel = $('#photos');
    panel.replaceChildren(...photos.waiting.map(cardFor));
    if (!photos.waiting.length) panel.append(element('p', 'No photos waiting.', 'card notice'));
    if (photos.approved.length) panel.append(element('h2', 'Approved photos'), ...photos.approved.map(cardFor));
    today.update();
  }

  // Replace one photo with a changed copy (or drop it), and draw it again. If
  // the list was reloaded meanwhile, or its links have run out, load it again.
  function changePhoto(photo, change) {
    if (!allPhotos().includes(photo) || Date.now() - photosAt > LINK_MS) {
      loadPhotos();
      return null;
    }
    const updated = change && { ...photo, ...change };
    const swap = items => items.flatMap(item => item !== photo ? [item] : updated ? [updated] : []);
    const { waiting, approved } = photos;
    const wasApproved = approved.includes(photo);
    const isApproved = updated?.status === 'approved';
    if (!updated || wasApproved === isApproved) {
      photos = { waiting: swap(waiting), approved: swap(approved) };
    } else {
      const others = item => item !== photo;
      photos = {
        waiting: [...(isApproved ? [] : [updated]), ...waiting.filter(others)],
        approved: [...(isApproved ? [updated] : []), ...approved.filter(others)]
      };
    }
    renderPhotos();
    return updated;
  }

  // alone: on Today, where Approve can be gold.
  function photoCard(photo, alone) {
    const card = element('article', null, 'card photo');
    const image = element('img');
    image.alt = `Photo of ${photo.title} by ${photo.author}`;
    image.loading = 'lazy';
    // Nobody should approve a photo they have not seen, so Approve opens only
    // when the photo is on screen.
    const approve = photo.status === 'pending' ? element('button', 'Approve', (alone ? 'primary' : 'outline') + ' unseen') : null;
    image.addEventListener('load', () => {
      image.classList.add('loaded');
      approve?.classList.remove('unseen');
      if (approve) approve.disabled = saving;
    });
    image.addEventListener('error', () => {
      const note = element('p', "Photo didn't load.", 'notice');
      const retry = element('button', 'Try again', 'link');
      retry.addEventListener('click', loadPhotos);
      note.append(retry);
      image.replaceWith(note);
    });
    // Full size while it waits, so faces and screens can be checked.
    image.src = photo.status === 'approved' ? photo.cardUrl : photo.fullUrl;
    const meta = element('header', null, 'meta');
    meta.append(element('strong', photo.author), since(photo.createdAt));
    if (photo.status === 'deleting') meta.append(element('span', 'Hidden, not deleted yet', 'badge hidden'));
    if (photo.reviewStatus !== 'approved') meta.append(element('span', 'Review hidden', 'badge hidden'));
    card.append(image, element('h3', photo.title), meta, ...longText(photo.text), photoActions(photo, approve));
    return card;
  }

  function photoActions(photo, approve) {
    const footer = element('footer', null, 'actions');
    const add = (label, className, action) => {
      const button = element('button', label, className);
      button.disabled = saving;
      button.addEventListener('click', () => action(button));
      return button;
    };
    if (photo.status === 'deleting') {
      footer.append(add('Delete', 'outline danger', button => savePhoto(photo, 'delete', button)));
      return footer;
    }
    const buttons = [add(photo.status === 'approved' ? 'Remove photo' : 'Reject', 'outline danger', ask)];
    if (approve) {
      approve.classList.add('approve');
      approve.disabled = true;
      approve.addEventListener('click', () => savePhoto(photo, 'approve', approve));
      buttons.unshift(approve);
    }
    footer.append(...buttons);

    function ask(button) {
      const question = element('span', 'Delete this photo for good?');
      question.id = 'ask-' + photo.submissionId;
      const cancel = add('Cancel', 'outline', () => {
        footer.replaceChildren(...buttons);
        setSaving(saving);
        button.focus();
      });
      const remove = add('Delete', 'outline danger', () => savePhoto(photo, 'delete', remove));
      for (const button of [cancel, remove]) button.setAttribute('aria-describedby', question.id);
      footer.replaceChildren(question, cancel, remove);
      cancel.focus();
    }
    return footer;
  }

  function savePhoto(photo, action, button) {
    const label = button.textContent;
    const group = photo.status === 'approved' ? 'approved' : 'waiting';
    const position = photos[group].indexOf(photo);
    const focusPanel = () => $('#photos').focus({ preventScroll: true });
    notify('');
    button.textContent = action === 'approve' ? 'Approving…' : 'Deleting…';
    setSaving(true);
    authenticated(`photos/${encodeURIComponent(photo.submissionId)}/${action}`, {}, () => {
      setSaving(false);
      const reloading = changePhoto(photo, action === 'approve' ? { status: 'approved' } : undefined) === null;
      const panel = $('#photos');
      if (reloading) {
        focusPanel();
      } else if (inView(panel)) {
        // The next photo in the same group, else its last, else the panel.
        const next = photos[group][position] || photos[group].at(-1);
        (next && photoCards.get(next).querySelector('.actions button:enabled') || panel).focus({ preventScroll: true });
      }
      notify(action === 'approve' ? 'Photo approved.' : 'Photo deleted.');
      load('log');
    }, error => {
      setSaving(false);
      if (error.status === 404) {
        notify(action === 'approve' ? 'That photo was already handled.' : 'That photo is already gone.', true);
        loadPhotos();
        focusPanel();
        return;
      }
      button.textContent = label;
      if (action === 'delete' && error.status === 503) {
        // Already hidden from students; only its files are left to delete.
        const waiting = changePhoto(photo, { status: 'deleting' });
        if (waiting) photoCards.get(waiting).querySelector('.actions button').focus({ preventScroll: true });
        else focusPanel();
        load('log');
      } else {
        button.focus({ preventScroll: true });
      }
      notify(action === 'delete' ? "Couldn't delete. Try again." : "Couldn't save. Try again.", true);
    });
  }

  // Applications and partner shops: admin-rakan.js.
  const rakan = window.RakanAdmin.start({ element, timestamp, authenticated, notify, logged: () => load('log'),
    changed: () => { today.update(); showHealth(); renderLog(); }, visit: () => go('shops') });

  // Laptop aid: admin-aid.js.
  const aid = window.AdminAid.start({ element, authenticated, notify, go, logged: () => load('log'), moved: () => { today.update(); renderLog(); }, kit: rakan.kit });

  // Today: what waits, from every list (admin-today.js draws it).
  const today = window.AdminToday.start({ element, go, sources });
  const shortDay = new Intl.DateTimeFormat('en-GB', { timeZone: clock.timeZone, day: 'numeric', month: 'short' });

  function sources() {
    const jobs = [...rakan.jobs(), ...aid.jobs()];
    for (const post of posts.reported || []) {
      jobs.push({ key: `post:${post.kind}:${post.id}`, group: 'posts', icon: 'flag', title: titleOf(post),
        sub: `${post.reports} ${post.reports === 1 ? 'report' : 'reports'}, posted ${shortDay.format(new Date(post.createdAt))}`,
        at: post.createdAt, wait: false, ref: post, card: () => reportCard(post), stays: () => false });
    }
    for (const photo of photos?.waiting || []) {
      jobs.push({ key: 'photo:' + photo.submissionId, group: 'photos', icon: 'photo', title: 'Photo of ' + photo.title,
        sub: photo.status === 'deleting' ? 'Hidden, not deleted yet' : 'From a review by ' + photo.author,
        at: photo.createdAt, wait: true, ref: photo, card: () => photoCard(photo, true), stays: () => false });
    }
    const problems = [];
    if (rakan.state() === 'failed') problems.push({ name: 'shops', retry: rakan.load });
    if (aid.state() === 'failed') problems.push({ name: 'laptop aid', retry: aid.load });
    if (failed.has('reported')) problems.push({ name: 'reported posts', retry: () => load('reported') });
    if (photosState === 'failed') problems.push({ name: 'photos', retry: loadPhotos });
    return { jobs, failed: problems, loading: rakan.state() === 'loading' || aid.state() === 'loading' || photosState === 'loading' || (!posts.reported && !failed.has('reported')) };
  }

  function titleOf(post) {
    if (post.kind === 'answer') return 'Answer to: ' + post.questionTitle;
    return (post.kind === 'question' ? 'Question: ' : 'Review of ') + post.title;
  }

  // A reported post on Today. Keeping it clears its reports: the API's unhide
  // does that to a post that is showing, too.
  function reportCard(post) {
    const card = element('article', null, 'card');
    const meta = element('header', null, 'meta');
    meta.append(element('span', kinds[post.kind], 'badge'), element('strong', post.author), timestamp(post.createdAt),
      element('span', post.reports + (post.reports === 1 ? ' report' : ' reports'), 'danger'));
    const footer = element('footer', null, 'actions');
    const add = (label, className, action) => {
      const button = element('button', label, className);
      button.disabled = saving;
      button.addEventListener('click', () => action(button));
      footer.append(button);
    };
    add('Hide post', 'outline danger', button => moderate(post, 'reported', button, true,
      ['Hidden.', ['Show it again', hidden => moderate(hidden, 'hidden', element('button'), false)]]));
    add('Keep it', 'outline', button => moderate(post, 'reported', button, false, ['Kept. Its reports are cleared.']));
    card.append(element('h3', titleOf(post)), meta, ...(post.text ? longText(post.text) : []),
      element('p', 'Keep it clears the reports, so it does not come back here unless someone reports it again.', 'quiet'), footer);
    return card;
  }

  // What the log calls a post, a photo, a shop or a laptop aid. The lists here are the only
  // place with names, so it is drawn again when one arrives.
  function nameOf(kind, id) {
    if (kind === 'partner' || kind === 'application') return rakan.nameOf(kind, id);
    if (kind === 'aid') return aid.nameOf(id);
    const post = Object.values(posts).flat().find(item => item.kind === kind && item.id === id);
    if (post) return post.kind === 'answer' ? post.questionTitle : post.title;
    return kind === 'submission' && allPhotos().find(item => item.submissionId === id)?.title;
  }

  function renderLog() {
    if (!logged) return;
    const log = $('#log');
    if (!logged.length) return log.replaceChildren(element('p', 'No entries yet.', 'card notice'));
    log.replaceChildren(...window.AdminLog.days(logged, new Date()).flatMap(day => {
      const list = element('ul', null, 'card');
      for (const entry of day.entries) {
        const row = element('li');
        const at = new Date(entry.at);
        const clockTime = element('time', time.format(at));
        clockTime.dateTime = entry.at;
        clockTime.title = dateTime.format(at);
        row.append(mark(entry.ok), element('span', window.AdminLog.sentence(entry, nameOf)), clockTime);
        list.append(row);
      }
      return [element('h2', day.name), list];
    }));
  }
  // A tick or a cross. The sentence says the same.
  function mark(ok) {
    const shape = (tag, attributes) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      return node;
    };
    const icon = shape('svg', { class: 'icon' + (ok ? '' : ' danger'), viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    icon.append(shape('path', { d: ok ? 'M5 12.5l4.500 4.500L19 7.500' : 'M6 6l12 12M18 6L6 18' }));
    return icon;
  }

  // Overview (docs/specs/admin-dashboard-v2.md, "3. Site").
  const panels = $('#panels');
  const refresh = $('#refresh');
  const updatedLine = $('#updated');
  const longDay = new Intl.DateTimeFormat('en-GB', { timeZone: clock.timeZone, weekday: 'long', day: 'numeric', month: 'short' });
  const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: clock.timeZone, weekday: 'short' });
  const at = value => time.format(new Date(value));
  const countText = value => value == null ? '—' : value.toLocaleString('en-US');
  const dollars = value => value == null ? '—' : '$' + value.toFixed(2);
  const parse = value => typeof value === 'string' ? Date.parse(value) : NaN;
  const age = (now, value) => Math.max(0, (now - parse(value)) / 3600000);
  const note = text => element('p', text, 'quiet');
  const heading = text => element('h4', text);
  let overviewRun = 0;

  // The 8 course categories from app.js's COURSE_CATEGORIES plus OTHER_CATEGORY, with their
  // English labels from i18n/en.json (cat.*). An unknown key is shown as is.
  const COURSE_NAMES = {
    'CS': 'Computer Science',
    'Data-Science-AI': 'Data Science & AI',
    'Engineering': 'Engineering',
    'Architecture': 'Architecture',
    'Art-Design': 'Art & Design',
    'Multimedia-Film': 'Multimedia & Film',
    'Health-Medicine': 'Health & Medicine',
    'Business-Humanities': 'Business & Humanities',
    'Other': 'Other'
  };
  const courseName = key => Object.hasOwn(COURSE_NAMES, key) ? COURSE_NAMES[key] : String(key);

  // The site's name rule (app.js noEmoji): no emoji, then cut at the first "|"
  // and at 60 characters.
  function tidyName(raw) {
    if (typeof raw !== 'string') return '';
    const plain = raw.replace(/[\p{Emoji_Presentation}\u200D\uFE0F]/gu, ' ').replace(/\s+/g, ' ').trim();
    return plain.split('|')[0].trim().slice(0, 60).trim();
  }

  // Badge, colour and message per balance state; the API sets the state.
  const BALANCE = {
    ok: ['Healthy', 'good', ''],
    low: ['Low', 'caution', 'Top up DeepSeek soon'],
    very_low: ['Very low', 'critical', 'Top up DeepSeek soon'],
    failing: ['Check failing', 'caution', ''],
    down: ['Down', 'critical', 'DeepSeek account not usable: Tanya is down']
  };

  function money(amount, currency) {
    if (typeof amount !== 'number' || !currency) return '—';
    const plain = amount.toFixed(2) + ' ' + currency;
    try {
      const parts = new Intl.NumberFormat('en-US', {
        style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2
      }).formatToParts(amount);
      // A code Intl has no symbol for comes back as the code itself.
      const symbol = parts.find(part => part.type === 'currency');
      if (!symbol || symbol.value === currency) return plain;
      return parts.map(part => part.value).join('') + ' ' + currency;
    } catch {
      return plain;
    }
  }

  // What is wrong, above everything else. Down first, then the daily cap, then
  // the other balance messages.
  function renderAlerts(advisor) {
    const balance = advisor?.balance;
    const [, tone, warning] = BALANCE[balance?.state] || BALANCE.failing;
    const alerts = [];
    if (balance?.state === 'down') alerts.push([warning, tone]);
    if (typeof advisor?.spend?.cap === 'number' && advisor.spend.today >= advisor.spend.cap) alerts.push(['Daily cap reached: Tanya is paused until 00:00', 'critical']);
    if (balance?.state === 'failing') {
      alerts.push([balance.lastGoodAt ? "Couldn't check balance since " + at(balance.lastGoodAt) : "Couldn't check balance yet", tone]);
    } else if (balance && warning && balance.state !== 'down') {
      alerts.push([warning, tone]);
    }
    $('#alerts').replaceChildren(...alerts.map(([text, kind]) => element('p', text, 'alert ' + kind)));
  }

  // The four big numbers. They count up when the page opens, and from one
  // period to the other.
  const TILES = { chats: countText, recommended: countText, clicks: countText, spend: dollars };
  let figures = {};
  let range = 'today';
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function showTiles(first) {
    for (const [key, format] of Object.entries(TILES)) {
      const node = $(`[data-tile="${key}"]`);
      const to = figures[key]?.[range];
      const from = first ? 0 : node.shows ?? 0;
      cancelAnimationFrame(node.frame);
      clearTimeout(node.end);
      node.shows = to;
      const done = () => { cancelAnimationFrame(node.frame); node.textContent = format(to); };
      if (to == null || to === from || still.matches || !inView(node)) {
        done();
        continue;
      }
      const start = performance.now();
      const step = now => {
        const part = 1 - (1 - Math.min(1, Math.max(0, (now - start) / 700))) ** 3;
        const value = from + (to - from) * part;
        node.textContent = format(key === 'spend' ? value : Math.round(value));
        node.frame = requestAnimationFrame(step);
      };
      step(start);
      // The right number even when the browser draws nothing for a while.
      node.end = setTimeout(done, 750);
    }
  }
  function setRange(name) {
    range = name;
    for (const button of $('#range').children) button.setAttribute('aria-pressed', button.dataset.range === name);
  }
  $('#range').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    setRange(button.dataset.range);
    showTiles();
  });

  function spendChart(spend) {
    const panel = $('#spend .body');
    panel.replaceChildren();
    const daily = Array.isArray(spend?.daily) ? spend.daily : [];
    if (!daily.length) return panel.append(note('No daily spend data yet.'));
    const peak = Math.max(...daily.map(item => item.usd || 0)) || 1;
    const bars = element('ol', null, 'bars');
    bars.setAttribute('aria-label', 'Daily AI spend in USD, last 7 days');
    daily.forEach(({ day, usd }, index) => {
      // The API sends 7 days, oldest first, so the last one is today.
      const current = index === daily.length - 1;
      const column = element('li', null, current ? 'today' : '');
      const track = element('div', null, 'track');
      const fill = element('div');
      fill.style.height = 100 * (usd || 0) / peak + '%';
      fill.style.setProperty('--i', index);
      track.append(fill);
      const date = new Date(day + 'T00:00:00+08:00');
      const label = current ? 'Today' : isNaN(date) ? String(day) : weekday.format(date);
      column.append(element('span', dollars(usd)), track, element('span', label));
      column.title = day + ', ' + dollars(usd);
      bars.append(column);
    });
    panel.append(bars);
    if (typeof spend.cap === 'number') panel.append(note(`The daily cap is ${dollars(spend.cap)}.`));
  }

  // "Name  value" lines.
  function lines(rows) {
    const list = element('dl', null, 'lines');
    for (const [label, value] of rows) {
      const row = element('div');
      const cell = element('dd');
      cell.append(value);
      row.append(element('dt', label), cell);
      list.append(row);
    }
    return list;
  }

  function renderDeepSeek(data) {
    const panel = $('#deepseek .body');
    const badge = $('#health');
    panel.replaceChildren();
    badge.hidden = !data?.balance;
    if (!data) return panel.append(note('No advisor data yet.'));
    const balance = data.balance;
    if (!balance) panel.append(note('No DeepSeek balance yet.'));
    else {
      [badge.textContent, badge.className] = BALANCE[balance.state] || BALANCE.failing;
      const reading = balance.lastGoodAt || balance.checkedAt;
      const amount = element('p', null, 'money');
      const left = typeof data.daysLeft === 'number' ? `about ${data.daysLeft} ${data.daysLeft === 1 ? 'day' : 'days'} left` : '';
      amount.append(element('strong', money(balance.amount, balance.currency)), element('small', [left, reading && 'checked ' + at(reading)].filter(Boolean).join(', ')));
      panel.append(amount);
    }
    panel.append(lines([['Daily limit hits', `${countText(data.limitHits?.today)} today, ${countText(data.limitHits?.last7)} in 7 days`]]), heading('Top courses, 7 days'));
    const courses = element('ol', null, 'courses');
    for (const course of (data.topCourses || []).slice(0, 3)) courses.append(element('li', courseName(course)));
    panel.append(courses.children.length ? courses : note('No courses picked yet.'));
  }

  function breakdown(panel, title, entries) {
    panel.append(heading(title));
    const total = entries.reduce((sum, pair) => sum + (pair[1] || 0), 0);
    const strip = element('div', null, 'strip');
    strip.setAttribute('aria-hidden', 'true');
    const labels = element('div', null, 'legend');
    for (const [label, value] of entries) {
      const segment = element('span');
      segment.style.width = (total ? (value || 0) / total * 100 : 0) + '%';
      segment.hidden = !value;
      strip.append(segment);
      const item = element('span', label + ' ');
      item.append(element('strong', countText(value)));
      labels.append(item);
    }
    panel.append(strip, labels);
  }

  // Names with a number, longest bar first. rows: [name, small text, number].
  function ranking(rows) {
    const list = element('ol', null, 'laptops');
    const most = Math.max(1, ...rows.map(row => row[2] || 0));
    rows.forEach(([name, more, count], index) => {
      const item = element('li');
      const track = element('div', null, 'level');
      const fill = element('i');
      fill.style.width = 100 * (count || 0) / most + '%';
      fill.style.setProperty('--i', index);
      track.append(fill);
      item.append(element('span', name), element('small', more), element('strong', countText(count)), track);
      list.append(item);
    });
    return list;
  }

  function renderClicks(data, laptopNames) {
    const panel = $('#clicks .body');
    const laptops = $('#laptops .body');
    panel.replaceChildren();
    laptops.replaceChildren();
    if (!data) {
      laptops.append(note('No laptop clicks yet.'));
      return panel.append(note('No click data yet.'));
    }
    breakdown(panel, 'By shop', [['Shopee', data.byShop?.shopee], ['Lazada', data.byShop?.lazada]]);
    breakdown(panel, 'Where they clicked', [
      ['Tanya', data.byPlace?.tanya], ['Browse', data.byPlace?.browse],
      ['Picks', data.byPlace?.picks], ['Quick Match', data.byPlace?.quickmatch]
    ]);
    const top = (data.topLaptops || []).slice(0, 5);
    laptops.append(top.length ? ranking(top.map(laptop => [laptopNames.get(laptop.id) || String(laptop.id), laptop.shop === 'shopee' ? 'Shopee' : 'Lazada', laptop.count])) : note('No laptop clicks yet.'));
  }

  // Taps on nearby shops' Arah and Telefon buttons (API shopTaps).
  function renderShopTaps(data, shopNames) {
    const panel = $('#shop-taps .body');
    panel.replaceChildren();
    if (!data?.last30) return panel.append(note('No shop taps yet.'));
    panel.append(lines([['Last 7 days', countText(data.last7)], ['Last 30 days', countText(data.last30)]]), heading('Top shops, 30 days'),
      ranking((data.topShops || []).map(shop => [shopNames.get(shop.id) || String(shop.id),
        `${countText(shop.directions)} directions, ${countText(shop.phone)} ${shop.phone === 1 ? 'call' : 'calls'}`, shop.directions + shop.phone])));
  }

  // The Listings figures from /data/models.json, or null when it has no Shopee rows.
  function listingsFrom(doc, now) {
    const models = Array.isArray(doc?.models) ? doc.models : [];
    const shopee = models.filter(model => model?.shop === 'shopee');
    if (!shopee.length) return null;
    let newest = null;
    let stale = 0;
    for (const model of shopee) {
      const checked = parse(model.priceCheckedAt);
      if (isNaN(checked) || (now - checked) / 3600000 > 48) stale++;
      if (!isNaN(checked) && (newest === null || checked > parse(newest))) newest = model.priceCheckedAt;
    }
    const lazada = isNaN(parse(doc.lazada_generated_at)) ? null : doc.lazada_generated_at;
    return { shopeeUpdatedAt: newest, lazadaUpdatedAt: lazada, shopeeStale: stale, shopeeTotal: shopee.length };
  }

  function namesFrom(doc) {
    const map = new Map();
    for (const model of Array.isArray(doc?.models) ? doc.models : []) {
      const name = tidyName(model?.name);
      if (typeof model?.id === 'string' && name) map.set(model.id, name);
    }
    return map;
  }

  function renderListings(data, now) {
    const panel = $('#listings .body');
    panel.replaceChildren();
    if (!data) return panel.append(note("Couldn't read listings."));
    let overdue = false;
    const rows = [['Shopee', data.shopeeUpdatedAt, 30], ['Lazada', data.lazadaUpdatedAt, 36]].map(([label, stamp, threshold]) => {
      const hours = age(now, stamp);
      const late = stamp && hours > threshold;
      if (late) overdue = true;
      return [label, element('span', !stamp ? 'No update yet' : (late ? 'Overdue, ' : '') + Math.floor(hours) + ' h ago', late ? 'caution' : stamp ? 'good' : '')];
    });
    panel.append(lines([...rows, ['Prices too old to show', element('strong', countText(data.shopeeStale) + ' of ' + countText(data.shopeeTotal))]]));
    if (overdue) panel.append(element('p', 'The daily update did not run. Check GitHub Actions.', 'alert caution'));
  }

  // University names on posts that are not official names on the site's list
  // (docs/specs/university-list.md). `officialNames` is null when
  // /data/universities.json could not be read.
  const unlistedRows = (data, officialNames) => data.filter(row => typeof row?.name === 'string' && !officialNames.has(row.name));
  function renderUnlisted(data, officialNames) {
    const panel = $('#unlisted .body');
    panel.replaceChildren();
    if (!Array.isArray(data)) return panel.append(note('No university data yet.'));
    if (!officialNames) return panel.append(note("Couldn't read the university list."));
    const missing = unlistedRows(data, officialNames);
    if (!missing.length) return panel.append(note('Every university name is in the list.'));
    const list = element('ul', null, 'unlisted');
    for (const row of missing) {
      const item = element('li');
      item.append(element('span', row.name), element('strong', countText(row.count) + (row.count === 1 ? ' post' : ' posts')));
      list.append(item);
    }
    panel.append(list);
  }

  function officialNamesFrom(doc) {
    const list = Array.isArray(doc?.universities) ? doc.universities : [];
    const names = new Set(list.map(u => u?.name).filter(name => typeof name === 'string'));
    return names.size ? names : null;
  }

  // For Today: Tanya, the prices, and what needs the owner now. null when the
  // overview could not be read, undefined until it has been.
  let siteHealth;
  function readHealth(advisor, listed, unlistedNames, now) {
    const alarms = [];
    const balance = advisor?.balance;
    const left = typeof advisor?.daysLeft === 'number' ? `, ${advisor.daysLeft} ${advisor.daysLeft === 1 ? 'day' : 'days'} left` : '';
    const topUp = ['Open DeepSeek', 'https://platform.deepseek.com/'];
    let tanya = { ok: ['Tanya works' + left, ''], low: ['Tanya works, balance low' + left, 'soon'], very_low: ['Tanya works, balance very low' + left, 'stop'],
      failing: ["Couldn't check Tanya", 'soon'], down: ['Tanya is down', 'stop'] }[balance?.state] || null;
    if (balance?.state === 'down') alarms.push({ title: 'Tanya is down for students', text: 'The DeepSeek account cannot be used. Check its balance.', link: topUp });
    if (balance?.state === 'very_low') alarms.push({ title: 'Top up DeepSeek soon', text: 'When the balance runs out, Tanya stops for students.', link: topUp });
    if (typeof advisor?.spend?.cap === 'number' && advisor.spend.today >= advisor.spend.cap) {
      alarms.push({ title: 'Tanya is paused until 00:00', text: 'Today reached the daily spending cap.' });
      if (balance?.state !== 'down') tanya = ['Tanya is paused until 00:00', 'stop'];
    }
    let prices = null;
    for (const [label, stamp, threshold] of listed ? [['Lazada listings', listed.lazadaUpdatedAt, 36], ['Shopee prices', listed.shopeeUpdatedAt, 30]] : []) {
      if (!stamp) continue;
      const hours = Math.floor(age(now, stamp));
      const late = age(now, stamp) > threshold;
      if (late) alarms.push({ title: `${label} are ${hours} h old`, text: 'The daily update did not run. Prices over 48 h old are hidden from students.', mild: true, link: ['Open GitHub Actions', 'https://github.com/hafieyz/siswaspec/actions'] });
      if (label === 'Shopee prices') prices = [`Prices ${hours} h old`, late ? 'stop' : ''];
    }
    return { tanya, prices, alarms, names: unlistedNames };
  }
  function showHealth() {
    if (siteHealth !== undefined) today.health(siteHealth, rakan.glance());
  }

  // OpenBot has two keys: one for notices, one for laptop aid.
  const HOUR_MS = 60 * 60 * 1000;
  const keys = [
    window.AdminBot({ panel: $('#openbot .body'), path: 'bot-key', late: HOUR_MS, // it checks every 15 minutes
      about: 'OpenBot can tell you about reported posts, new shops and faults. Its key only reads, and it can change nothing.',
      loses: 'OpenBot stops getting notices.', element, since, lines, authenticated, notify }),
    window.AdminBot({ panel: $('#openbot-aid .body'), path: 'aid-key', late: 48 * HOUR_MS, // it looks every day
      about: 'OpenBot can look for laptop aid and send you what it finds. Its key cannot approve, change or delete anything.',
      loses: 'OpenBot can no longer send you laptop aid.', element, since, lines, authenticated, notify })
  ];

  // The overview, models.json and universities.json load in parallel; a
  // models.json failure only affects the prices panel and the laptop names,
  // a universities.json failure only the university names panel.
  function loadOverview() {
    const run = ++overviewRun;
    refresh.disabled = true;
    $('#refresh span').textContent = 'Refresh';
    updatedLine.textContent = panels.hidden ? 'Loading overview…' : 'Refreshing…';
    const models = fetch('/data/models.json', { cache: 'no-store', credentials: 'same-origin', signal: session?.signal })
      .then(response => response.ok ? response.json() : null)
      .catch(() => null);
    const universities = fetch('/data/universities.json', { cache: 'no-store', credentials: 'same-origin', signal: session?.signal })
      .then(response => response.ok ? response.json() : null)
      .catch(() => null);
    const shops = fetch('/data/shops.json', { credentials: 'same-origin', signal: session?.signal })
      .then(response => response.ok ? response.json() : null)
      .catch(() => null);
    authenticated('overview', undefined, async data => {
      const doc = await models;
      const uniDoc = await universities;
      const shopDoc = await shops;
      if (run !== overviewRun) return;
      const now = new Date(data.generatedAt);
      listings = listingsFrom(doc, now);
      names = namesFrom(doc);
      const { advisor, clicks } = data;
      figures = { chats: advisor?.chats, recommended: advisor?.recommended, clicks, spend: advisor?.spend };
      renderAlerts(advisor);
      spendChart(advisor?.spend);
      renderDeepSeek(advisor);
      renderClicks(data.clicks, names);
      renderShopTaps(data.shopTaps, new Map((shopDoc?.shops || []).map(shop => [shop.id, shop.name])));
      renderListings(listings, now);
      const official = officialNamesFrom(uniDoc);
      renderUnlisted(data.universities, official);
      const missing = official && Array.isArray(data.universities) ? unlistedRows(data.universities, official).length : 0;
      siteHealth = readHealth(data.advisor, listings, missing, now);
      showHealth();
      $('#checked').textContent = longDay.format(now) + ', updated ' + at(now) + '.';
      const opening = panels.hidden;
      panels.hidden = false;
      showTiles(opening);
      for (const key of keys) key.load();
      updatedLine.textContent = 'Updated ' + at(now);
      refresh.disabled = false;
    }, error => {
      if (run !== overviewRun) return;
      siteHealth = null;
      showHealth();
      panels.hidden = true;
      updatedLine.textContent = error.status === 503 ? 'Admin is not set up yet.' : "Overview couldn't load.";
      $('#refresh span').textContent = 'Retry';
      refresh.disabled = false;
    });
  }

  refresh.addEventListener('click', loadOverview);

  signIn();
})();
