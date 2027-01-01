// The sentences of the admin log (admin-log.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
vm.runInNewContext(readFileSync(new URL('../admin-log.js', import.meta.url), 'utf8'), { window, Intl, Date });
const { sentence, days, ago } = window.AdminLog;

const NAMES = {
  'submission:s1': 'HP Victus 15', 'question:q1': 'Laptop untuk seni bina?', 'answer:a1': 'Laptop untuk seni bina?',
  'partner:p1': 'Laptop Contoh', 'application:x1': 'Kedai Baharu', 'aid:d1': 'Student laptop, Sabah'
};
const nameOf = (kind, id) => NAMES[kind + ':' + id];
const say = (action, kind, postId, more) => sentence({ action, kind, postId, ok: true, detail: '', ...more }, nameOf);

test('posts and photos are named', () => {
  assert.equal(say('hide', 'submission', 's1'), 'You hid a review of HP Victus 15');
  assert.equal(say('hide', 'question', 'q1'), 'You hid the question “Laptop untuk seni bina?”');
  assert.equal(say('hide', 'answer', 'a1'), 'You hid an answer to “Laptop untuk seni bina?”');
  assert.equal(say('photo-approve', 'submission', 's1'), 'You approved a photo of HP Victus 15');
  assert.equal(say('photo-reject', 'submission', 's1'), 'You rejected a photo of HP Victus 15');
  assert.equal(say('photo-remove', 'submission', 's1'), 'You removed a photo of HP Victus 15');
});

// The API writes "unhide" for Unhide and for Keep it, so the words fit both.
test('unhide reads right for a reported post that was kept', () => {
  assert.equal(say('unhide', 'submission', 's1'), 'You let students see a review of HP Victus 15');
});

test('shops are named', () => {
  assert.equal(say('application-approve', 'partner', 'p1'), 'You approved Laptop Contoh');
  assert.equal(say('application-status', 'application', 'x1', { detail: 'waitlist' }), 'You put Kedai Baharu on the waiting list');
  assert.equal(say('application-status', 'application', 'x1', { detail: 'info' }), 'You asked Kedai Baharu for more');
  assert.equal(say('application-status', 'application', 'x1', { detail: 'new' }), 'You put the application from Kedai Baharu back');
  assert.equal(say('application-status', 'application', 'x1', { detail: 'rejected ssm' }), 'You rejected Kedai Baharu: SSM not confirmed');
  assert.equal(say('partner-draft', 'partner', 'p1'), 'You saved the card of Laptop Contoh');
  assert.equal(say('partner-publish', 'partner', 'p1'), 'You published Laptop Contoh');
  assert.equal(say('partner-term', 'partner', 'p1', { detail: 'trial until 2027-03-01' }), 'You set the period of Laptop Contoh: free until 1 Mar 2027');
  assert.equal(say('partner-term', 'partner', 'p1', { detail: 'paid until 2027-03-01' }), 'You set the period of Laptop Contoh: paid until 1 Mar 2027');
  assert.equal(say('partner-reject', 'partner', 'p1'), 'You rejected the changes from Laptop Contoh');
  assert.equal(say('partner-reject', 'partner', 'p1', { detail: 'undone' }), 'You took back the rejection of Laptop Contoh');
  assert.equal(say('partner-request', 'partner', 'p1', { detail: 'done' }), 'You finished a request from Laptop Contoh');
  assert.equal(say('partner-request', 'partner', 'p1', { detail: 'dismissed' }), 'You dismissed a request from Laptop Contoh');
  assert.equal(say('partner-request', 'partner', 'p1', { detail: 'open' }), 'You opened a request from Laptop Contoh again');
});

test('laptop aid is named', () => {
  const said = { add: 'You added', save: 'You changed', hide: 'You hid', show: 'You let students see', right: 'You cleared the reports about', opens: 'You checked the page of', approve: 'You approved' };
  for (const [action, words] of Object.entries(said)) assert.equal(say('aid-' + action, 'aid', 'd1'), words + ' Student laptop, Sabah');
  assert.equal(say('aid-hide', 'aid', 'gone'), 'You hid a laptop aid');
  // A rejected one is not on any list, so it has no name.
  assert.equal(say('aid-reject', 'aid', 'ap-1'), 'You rejected a laptop aid from OpenBot');
  assert.equal(say('aid-key-create'), 'You made a laptop aid key for OpenBot');
  assert.equal(say('aid-key-revoke'), 'You revoked the laptop aid key of OpenBot');
});

test('something deleted still makes a sentence', () => {
  assert.equal(say('hide', 'submission', 'gone'), 'You hid a review');
  assert.equal(say('hide', 'question', 'gone'), 'You hid a question');
  assert.equal(say('hide', 'answer', 'gone'), 'You hid an answer');
  assert.equal(say('photo-approve', 'submission', 'gone'), 'You approved a photo');
  assert.equal(say('partner-delete', 'partner', 'gone'), 'You deleted a shop');
  assert.equal(say('application-delete', 'application', 'gone'), 'You deleted an application');
  assert.equal(say('application-status', 'application', 'gone', { detail: 'rejected area' }), 'You rejected an application: outside our area');
  assert.equal(say('application-status', 'application', 'gone', { detail: 'new' }), 'You put an application back');
  assert.equal(say('hide', null, 'odd'), 'You hid a post');
});

test('SSM certificates', () => {
  assert.equal(say('certificate-verify', 'partner', 'p1', { detail: 'until 2027-12-31' }), 'You verified the SSM certificate of Laptop Contoh, until 31 Dec 2027');
  assert.equal(say('certificate-verify', 'partner', 'p1', { detail: 'no expiry date' }), 'You verified the SSM certificate of Laptop Contoh, no expiry date');
  assert.equal(say('certificate-seen', 'partner', 'p1', { detail: 'until 2027-12-31' }), 'You saw the SSM certificate of Laptop Contoh, until 31 Dec 2027');
  assert.equal(say('certificate-reject', 'partner', 'p1', { detail: 'ic' }), 'You rejected the SSM certificate of Laptop Contoh: shows an IC number');
  assert.equal(say('certificate-ask', 'partner', 'p1'), 'You asked Laptop Contoh for a new SSM certificate');
  assert.equal(say('certificate-wait', 'partner', 'p1', { detail: 'until 2027-01-07' }), 'You gave Laptop Contoh more time for its SSM certificate, until 7 Jan 2027');
});

test('deleting a hidden post', () => {
  assert.equal(say('delete', 'submission', 'gone'), 'You deleted a review');
  assert.equal(say('delete', 'question', 'gone'), 'You deleted a question');
  assert.equal(say('delete', 'submission', 's1', { ok: false, detail: 'still showing' }), 'Deleting a review of HP Victus 15 failed: students can see it');
  assert.equal(say('delete', 'submission', 'gone', { ok: false, detail: 'bucket not reachable' }), 'Deleting a review failed: the photo storage did not answer');
});

test('what failed says so, and why', () => {
  assert.equal(say('hide', 'submission', 's1', { ok: false, detail: 'not found' }), 'Hiding a review of HP Victus 15 failed: it was already gone');
  assert.equal(say('photo-reject', 'submission', 's1', { ok: false, detail: 'bucket not reachable' }), 'Deleting a photo of HP Victus 15 failed: the photo storage did not answer');
  assert.equal(say('photo-approve', 'submission', 'gone', { ok: false }), 'Approving a photo failed');
  assert.equal(say('login', null, null, { ok: false, detail: 'wrong password' }), 'Someone could not sign in: wrong password');
  assert.equal(say('something-new', null, null, { ok: false }), 'something-new failed');
});

test('signing in, and an action this page does not know', () => {
  assert.equal(say('login', null, null, { detail: 'step' }), 'You signed in');
  assert.equal(say('login', null, null, { detail: 'recovery' }), 'You signed in with a recovery code');
  assert.equal(say('logout', null, null), 'You signed out');
  assert.equal(say('something-new', null, null), 'something-new');
  assert.equal(say('constructor', null, null), 'constructor');
});

test('every action the API writes has words', () => {
  for (const action of ['login', 'logout', 'hide', 'unhide', 'delete', 'photo-approve', 'photo-reject', 'photo-remove', 'application-approve', 'application-status', 'application-delete',
    'partner-create', 'partner-details', 'partner-draft', 'partner-photo', 'partner-publish', 'partner-hide', 'partner-term', 'partner-end', 'partner-delete',
    'partner-link', 'partner-logout', 'partner-reject', 'partner-request', 'certificate-verify', 'certificate-seen', 'certificate-reject', 'certificate-ask', 'certificate-wait',
    'branch-add', 'branch-save', 'branch-approve', 'branch-reject', 'branch-remove']) assert.match(say(action, 'partner', 'p1'), /^You /, action);
});

test('days are Kuala Lumpur days', () => {
  const at = value => ({ at: value });
  // 14 Dec 2026, 00:30 in Kuala Lumpur.
  const groups = days([at('2026-12-13T16:10:00Z'), at('2026-12-13T15:50:00Z'), at('2026-12-12T03:00:00Z'), at('2026-12-12T02:00:00Z')], new Date('2026-12-13T16:30:00Z'));
  assert.deepEqual(JSON.parse(JSON.stringify(groups.map(g => [g.name, g.entries.length]))), [['Today', 1], ['Yesterday', 1], ['Saturday 12 Dec', 2]]);
});

test('how long ago', () => {
  const now = new Date('2026-12-14T06:00:00Z');
  const back = minutes => ago(new Date(now - minutes * 60000).toISOString(), now);
  assert.deepEqual([back(0), back(-5), back(20), back(60), back(23 * 60), back(24 * 60), back(3 * 24 * 60), back(8 * 24 * 60), back(400 * 24 * 60)],
    ['Just now', 'Just now', '20 min ago', '1 h ago', '23 h ago', '1 day ago', '3 days ago', '6 Dec', '9 Nov 2025']);
});

test("OpenBot's key", () => {
  assert.equal(say('bot-key-create'), 'You made a key for OpenBot');
  assert.equal(say('bot-key-revoke'), 'You revoked the key of OpenBot');
});

test('messages to shops: who got them, never the words', () => {
  assert.equal(say('message-send', 'partner', 'p1'), 'You sent a message to Laptop Contoh');
  assert.equal(say('message-send', 'partner', 'gone'), 'You sent a message to a shop');
  assert.equal(say('message-send', 'message', 'f'.repeat(32), { detail: 'to 12 shops' }), 'You sent a message to 12 shops');
  assert.equal(say('message-send', 'message', 'f'.repeat(32), { detail: 'to 1 shop' }), 'You sent a message to 1 shop');
  assert.equal(say('message-delete', 'partner', 'p1'), 'You deleted a message to Laptop Contoh');
  assert.equal(say('message-delete', 'message', 'f'.repeat(32)), 'You deleted a message to all shops');
});
