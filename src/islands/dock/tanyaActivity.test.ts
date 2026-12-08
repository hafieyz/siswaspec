import { describe, expect, it } from 'vitest';
import { initialTanya, nextTanya, tanyaShows, type TanyaTrack } from './tanyaActivity';

const run = (steps: Array<['tab', string] | ['advisor', 'working' | 'done' | 'failed' | 'idle']>, from: TanyaTrack = initialTanya('dashboard', 'idle')) =>
  steps.reduce((s, [kind, v]) => nextTanya(s, kind === 'tab' ? { tab: v } : { advisor: v as never }), from);

describe('Tanya on the Utama tile', () => {
  it('shows nothing while you stay on Utama', () => {
    expect(tanyaShows(run([['advisor', 'working']]))).toBe('none');
    expect(tanyaShows(run([['advisor', 'working'], ['advisor', 'done']]))).toBe('none');
  });

  it('shows the running dot once you leave Utama while an answer is coming', () => {
    expect(tanyaShows(run([['advisor', 'working'], ['tab', 'explore']]))).toBe('running');
  });

  it('shows the check when the answer arrives while you are away', () => {
    expect(tanyaShows(run([['advisor', 'working'], ['tab', 'explore'], ['advisor', 'done']]))).toBe('done');
  });

  it('shows "!" when the answer fails while you are away', () => {
    expect(tanyaShows(run([['advisor', 'working'], ['tab', 'quickmatch'], ['advisor', 'failed']]))).toBe('failed');
  });

  it('clears as soon as you are back on Utama', () => {
    expect(tanyaShows(run([['advisor', 'working'], ['tab', 'explore'], ['advisor', 'done'], ['tab', 'dashboard']]))).toBe('none');
    expect(tanyaShows(run([['advisor', 'working'], ['tab', 'explore'], ['advisor', 'failed'], ['tab', 'dashboard']]))).toBe('none');
  });

  it('stays clear when you leave Utama after the answer was already there', () => {
    expect(tanyaShows(run([['advisor', 'working'], ['advisor', 'done'], ['tab', 'explore']]))).toBe('none');
  });

  it('a retry away from Utama shows the running dot again', () => {
    expect(tanyaShows(run([['advisor', 'working'], ['tab', 'explore'], ['advisor', 'failed'], ['advisor', 'working']]))).toBe('running');
  });

  it('starting while already away (the island mounted late) counts as away', () => {
    expect(tanyaShows(initialTanya('explore', 'working'))).toBe('running');
    expect(tanyaShows(initialTanya('explore', 'done'))).toBe('none');
  });

  it('idle clears it', () => {
    expect(tanyaShows(run([['advisor', 'working'], ['tab', 'explore'], ['advisor', 'idle']]))).toBe('none');
  });
});
