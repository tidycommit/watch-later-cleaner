import { afterEach, expect, it } from 'vitest';
import { loadWLC, loadFixture } from './helpers.mjs';

const WLC = loadWLC();
let panel;
const $ = (s) => panel.shadow.querySelector(s);
async function setup() {
  loadFixture();
  panel = WLC.createPanel(document);
  await panel.reloadSettings();
  $('[data-k="loadAllFirst"]').checked = false;
  panel.show();
}
afterEach(() => panel?.destroy());

it('uses stable row identity across sorting, filtering, confirmation and batch undo', async () => {
  await setup();
  await panel.preview();
  $('.sort').value = 'durationSec';
  $('.sort').dispatchEvent(new Event('change'));
  expect($('.list input').dataset.i).toBe('1');
  $('.review input[type=number]').value = '1';
  $('.batch').click();
  expect($('.btn-remove').textContent).toBe('Remove 1…');
  expect($('.list input[data-i="1"]').checked).toBe(true);
  $('.btn-remove').click();
  const search = $('.review input[type=search]');
  search.value = 'RUST tech';
  search.dispatchEvent(new Event('input'));
  expect(panel.state.armed).toBe(false);
  expect($('.review-count').textContent).toContain('1 selected outside view');
  $('.btn-remove').click();
  expect($('.status').textContent).toContain('Includes 1 outside');
  $('.revert').click();
  expect($('.btn-remove').textContent).toBe('Remove 4…');
  $('.keep-shown').click();
  expect($('.list input[data-i="0"]').checked).toBe(false);
  expect($('.btn-remove').textContent).toBe('Remove 3…');
  $('.reset-view').click();
  expect($('.list input').dataset.i).toBe('0');
});

it('presets reset dangerous criteria, preserve protections and require a new preview', async () => {
  await setup();
  $('[data-k="removeAll"]').checked = true;
  $('[data-k="keepChannels"]').value = 'Tech';
  await panel.preview();
  $('[data-preset="stale"]').click();
  expect(panel.state.plan).toBeNull();
  expect($('.review').hidden).toBe(true);
  expect($('.list').children).toHaveLength(0);
  expect(panel.state.settings).toMatchObject({ watched: true, olderThan: true, matchMode: 'all',
    keepChannels: 'Tech', removeAll: false, unavailable: false });
});

it('plans by remaining time, skips duplicates and respects the channel limit', () => {
  const v = (videoId, channel, durationSec, progress = 0) => ({ videoId, channel, durationSec, progress });
  const videos = [v('a', 'A', 90), v('b', 'A', 240, 50), v('c', 'B', null), v('d', 'C', 60, 90),
    v('b', 'A', 10), v('e', 'B', 61), v('f', 'C', 30), { ...v('g', 'D', 10), unavailable: true }];
  const result = WLC.planSession(videos, { minutes: 1.5, speed: 2, diverse: true });
  expect(result.items.map((i) => i.video.videoId)).toEqual(['b', 'f']);
  expect(result.items[0].start).toBe(120);
  expect(result.seconds).toBe(75);
  expect(WLC.planSession(videos, { minutes: 10 }).items.map((i) => i.video.videoId)).toEqual(['b', 'a', 'e', 'f']);
});

it('updates watch links without changing the removal plan', async () => {
  await setup();
  const plan = await panel.preview();
  await panel.analyze();
  expect($('.session-list a').href).toMatch(/^https:\/\/www.youtube.com\/watch\?v=/);
  $('.minutes').value = '0';
  $('.minutes').dispatchEvent(new Event('input', { bubbles: true }));
  expect($('.session-list a')).toBeNull();
  expect(panel.state.plan).toBe(plan);
});

it('keeps selections on cancel and drops the old preview on edit', async () => {
  await setup();
  panel.showTab('analytics');
  await panel.preview();
  expect($('.view-clean').hidden).toBe(false);
  expect($('.setup').hidden).toBe(true);
  expect($('.results').hidden).toBe(false);
  $('.list input').click();
  $('.btn-remove').click();
  expect($('.cancel').hidden).toBe(false);
  $('.cancel').click();
  expect(panel.state.armed).toBe(false);
  expect($('.btn-remove').textContent).toBe('Remove 3…');
  expect($('.status').textContent).not.toContain('Confirm:');
  $('.edit').click();
  expect($('.setup').hidden).toBe(false);
  expect($('.results').hidden).toBe(true);
  expect($('.btn-remove').hidden).toBe(true);
  expect(panel.state.plan).toBeNull();
});

it('tracks presets and makes Remove ALL visible in the filter summary', async () => {
  await setup();
  $('[data-preset="short"] svg').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect($('[data-preset="short"]').getAttribute('aria-pressed')).toBe('true');
  $('[data-k="removeAll"]').click();
  expect($('.more').open).toBe(true);
  expect($('.more summary').textContent).toContain('Remove ALL');
  expect($('.presets [aria-pressed="true"]')).toBeNull();
});
