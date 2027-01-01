// The admin log in words (docs/specs/admin-dashboard.md): each entry as one
// sentence, grouped by day. The API sends an action and an id; the names come
// from the lists on this page, so something deleted is only "a review".
(() => {
  'use strict';

  const timeZone = 'Asia/Kuala_Lumpur';
  const format = options => new Intl.DateTimeFormat('en-GB', { timeZone, ...options });
  const dayKey = format({ year: 'numeric', month: '2-digit', day: '2-digit' });
  const weekday = format({ weekday: 'long' });
  const shortDay = format({ day: 'numeric', month: 'short' });
  const fullDay = format({ day: 'numeric', month: 'short', year: 'numeric' });
  const year = format({ year: 'numeric' });

  const REASONS = { area: 'outside our area', ssm: 'SSM not confirmed', address: 'address not confirmed', details: 'details missing' };
  const WHY = { 'not found': 'it was already gone', 'bucket not reachable': 'the photo storage did not answer', 'still showing': 'students can see it' };

  // What was done, and how to say that it failed.
  const POSTS = {
    hide: ['You hid', 'Hiding'],
    // Unhide, and also Keep it on a reported post: the API writes the same.
    unhide: ['You let students see', 'Showing'],
    delete: ['You deleted', 'Deleting'],
    'photo-approve': ['You approved', 'Approving'],
    'photo-reject': ['You rejected', 'Deleting'],
    'photo-remove': ['You removed', 'Deleting']
  };
  function post(action, kind, name) {
    if (action.startsWith('photo-')) return name ? 'a photo of ' + name : 'a photo';
    if (kind === 'question') return name ? `the question “${name}”` : 'a question';
    if (kind === 'answer') return name ? `an answer to “${name}”` : 'an answer';
    if (kind === 'submission') return name ? 'a review of ' + name : 'a review';
    return 'a post';
  }

  const APPLICATION = {
    waitlist: (what) => `You put ${what} on the waiting list`,
    info: (what) => `You asked ${what} for more`,
    new: (what, name) => `You put ${name ? 'the application from ' + name : 'an application'} back`
  };
  const REQUEST = {
    done: what => `You finished a request from ${what}`,
    dismissed: what => `You dismissed a request from ${what}`,
    open: what => `You opened a request from ${what} again`
  };
  const CERTIFICATE = { blurry: 'blurry picture', expired: 'already expired', mismatch: 'name or number does not match', ic: 'shows an IC number', other: 'not an SSM certificate' };
  // "until 2027-12-31", or "no expiry date".
  function runsUntil(detail) {
    const [, end] = detail.match(/^until (\d{4}-\d{2}-\d{2})$/) || [];
    return end ? `, until ${fullDay.format(new Date(end))}` : detail === 'no expiry date' ? ', no expiry date' : '';
  }
  const SHOPS = {
    'application-approve': what => `You approved ${what}`,
    'application-status': (what, detail, name) => {
      const [status, reason] = detail.split(' ');
      if (status === 'rejected') return `You rejected ${what}` + (REASONS[reason] ? ': ' + REASONS[reason] : '');
      return APPLICATION[status]?.(what, name) || `You changed ${what}`;
    },
    'application-delete': what => `You deleted ${what}`,
    'partner-create': what => `You added ${what}`,
    'partner-details': what => `You changed the private details of ${what}`,
    'partner-draft': what => `You saved the card of ${what}`,
    'partner-photo': what => `You added a photo to the card of ${what}`,
    'partner-publish': what => `You published ${what}`,
    'partner-hide': what => `You took ${what} off the site`,
    'partner-term': (what, detail) => {
      const [, plan, end] = detail.match(/^(\w+) until (\d{4}-\d{2}-\d{2})$/) || [];
      return `You set the period of ${what}` + (end ? `: ${plan === 'trial' ? 'free' : 'paid'} until ${fullDay.format(new Date(end))}` : '');
    },
    'partner-end': what => `You ended the partnership with ${what}`,
    'partner-delete': what => `You deleted ${what}`,
    'certificate-verify': (what, detail) => `You verified the SSM certificate of ${what}${runsUntil(detail)}`,
    'certificate-seen': (what, detail) => `You saw the SSM certificate of ${what}${runsUntil(detail)}`,
    'certificate-reject': (what, detail) => `You rejected the SSM certificate of ${what}` + (CERTIFICATE[detail] ? ': ' + CERTIFICATE[detail] : ''),
    'certificate-ask': what => `You asked ${what} for a new SSM certificate`,
    'certificate-wait': (what, detail) => `You gave ${what} more time for its SSM certificate${runsUntil(detail)}`,
    'branch-add': what => `You added a branch to ${what}`,
    'branch-save': what => `You changed a branch of ${what}`,
    'branch-approve': what => `You approved a branch of ${what}`,
    'branch-reject': what => `You rejected a branch of ${what}`,
    'branch-remove': what => `You removed a branch of ${what}`,
    'partner-link': what => `You made a login link for ${what}`,
    'partner-logout': what => `You logged ${what} out everywhere`,
    'partner-reject': (what, detail) => detail === 'undone' ? `You took back the rejection of ${what}` : `You rejected the changes from ${what}`,
    'partner-request': (what, detail) => REQUEST[detail]?.(what) || `You answered a request from ${what}`,
    // To one shop, or to all that were live ("to 12 shops").
    'message-send': (what, detail) => `You sent a message ${detail || 'to ' + what}`,
    'message-delete': (what, detail, name, kind) => `You deleted a message to ${kind === 'message' ? 'all shops' : what}`
  };

  const AID = {
    'aid-add': 'You added', 'aid-save': 'You changed', 'aid-hide': 'You hid', 'aid-show': 'You let students see', 'aid-right': 'You cleared the reports about',
    'aid-opens': 'You checked the page of', 'aid-approve': 'You approved'
  };
  const KEYS = {
    'bot-key-create': 'You made a key for OpenBot', 'bot-key-revoke': 'You revoked the key of OpenBot',
    'aid-key-create': 'You made a laptop aid key for OpenBot', 'aid-key-revoke': 'You revoked the laptop aid key of OpenBot',
    'aid-reject': 'You rejected a laptop aid from OpenBot' // it is on no list, so it has no name
  };

  // nameOf(kind, id): the name to say, or nothing when it is not known.
  function sentence(entry, nameOf) {
    const { action, kind, postId, ok } = entry;
    const detail = entry.detail || '';
    const name = postId ? nameOf(kind, postId) : '';
    if (action === 'login') {
      if (!ok) return 'Someone could not sign in' + (detail ? ': ' + detail : '');
      return detail === 'recovery' ? 'You signed in with a recovery code' : 'You signed in';
    }
    if (action === 'logout' && ok) return 'You signed out';
    if (ok && Object.hasOwn(KEYS, action)) return KEYS[action];
    if (ok && Object.hasOwn(AID, action)) return `${AID[action]} ${name || 'a laptop aid'}`;
    if (Object.hasOwn(POSTS, action)) {
      const what = post(action, kind, name);
      const [done, doing] = POSTS[action];
      return ok ? `${done} ${what}` : `${doing} ${what} failed` + (WHY[detail] ? ': ' + WHY[detail] : '');
    }
    if (ok && Object.hasOwn(SHOPS, action)) return SHOPS[action](name || (kind === 'application' ? 'an application' : 'a shop'), detail, name, kind);
    return ok ? action : action + ' failed';
  }

  // Newest first, as the API sends them: [{ name: 'Today', entries }, …]
  function days(entries, now) {
    const today = dayKey.format(now);
    const yesterday = dayKey.format(new Date(now.getTime() - 86400000));
    const groups = [];
    for (const entry of entries) {
      const at = new Date(entry.at);
      const key = dayKey.format(at);
      if (groups.at(-1)?.key !== key) {
        groups.push({ key, name: key === today ? 'Today' : key === yesterday ? 'Yesterday' : `${weekday.format(at)} ${shortDay.format(at)}`, entries: [] });
      }
      groups.at(-1).entries.push(entry);
    }
    return groups;
  }

  function ago(value, now) {
    const at = new Date(value);
    const minutes = Math.floor((now - at) / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes} min ago`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
    const count = Math.floor(minutes / 1440);
    if (count < 7) return count === 1 ? '1 day ago' : `${count} days ago`;
    return (year.format(at) === year.format(now) ? shortDay : fullDay).format(at);
  }

  window.AdminLog = { sentence, days, ago };
})();
