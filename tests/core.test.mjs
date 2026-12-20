import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARD_LIMITS, DEFAULT_CARD, DEFAULT_STATE, OUTFIT_IDS, decodeCard, encodeCard,
  loadPrefs, makeShareUrl, normalizeCard, normalizeOutfit, normalizeState, savePrefs,
} from '../src/core.js';
import { posterFileName } from '../src/poster.js';

test('defaults and outfit ids are stable', () => {
  assert.equal(DEFAULT_STATE.outfit, 'berry');
  assert.equal(DEFAULT_STATE.card.to, DEFAULT_CARD.to);
  assert.deepEqual(OUTFIT_IDS, ['berry', 'candy']);
  assert.equal(normalizeOutfit('candy'), 'candy');
  assert.equal(normalizeOutfit('unknown'), 'berry');
});

test('normalizeCard trims, preserves line breaks and clamps by code point', () => {
  const card = normalizeCard({
    to: '  正在看雪的你  ',
    message: '愿你被这个冬天\r\n温柔以待\n\n\n\n笑口常开  ',
    from: '  —— 小毛团  ',
  });
  assert.equal(card.to, '正在看雪的你');
  assert.equal(card.message, '愿你被这个冬天\n温柔以待\n\n笑口常开');
  assert.equal(card.from, '—— 小毛团');
  const long = normalizeCard({ to: '🎄'.repeat(50), message: '好'.repeat(200), from: '—'.repeat(40) });
  assert.equal(Array.from(long.to).length, CARD_LIMITS.to);
  assert.equal(Array.from(long.message).length, CARD_LIMITS.message);
  assert.equal(Array.from(long.from).length, CARD_LIMITS.from);
  assert.equal(normalizeCard({ to: ' ', message: '' }).to, DEFAULT_CARD.to);
  assert.equal(normalizeCard({ to: ' ', message: '' }).message, DEFAULT_CARD.message);
  assert.equal(normalizeCard({ from: '' }).from, '', 'an explicitly blank signature is allowed');
  assert.equal(normalizeCard({}).from, DEFAULT_CARD.from);
  assert.equal(normalizeCard({ from: undefined }).from, DEFAULT_CARD.from);
});

test('card hash round-trips Chinese, emoji, punctuation and outfit', () => {
  const source = {
    outfit: 'candy',
    card: {
      to: '最可爱的你 🎄',
      message: '圣诞快乐！\n愿你被这个冬天温柔以待 ♥\nAll soft & bright.',
      from: '—— 小毛团',
    },
  };
  const encoded = encodeCard(source);
  assert.match(encoded, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeCard(`#card=${encoded}`), { outfit: 'candy', card: normalizeCard(source.card) });
  assert.deepEqual(decodeCard(`x=1&card=${encoded}&y=2`), { outfit: 'candy', card: normalizeCard(source.card) });
  assert.equal(decodeCard('#nope'), null);
  assert.equal(decodeCard('#card=not_valid'), null);
  assert.equal(decodeCard(''), null);
  assert.equal(decodeCard(123), null);
  const url = makeShareUrl('https://example.github.io/fluffy-christmas/', source);
  assert.equal(url, `https://example.github.io/fluffy-christmas/#card=${encoded}`);
  assert.equal(decodeCard('#card=' + encodeCard({ outfit: 'bogus', card: {} })).outfit, 'berry');
});

test('normalizeState protects unknown and partial local storage input', () => {
  assert.deepEqual(normalizeState(null), { card: normalizeCard({}), outfit: 'berry' });
  const state = normalizeState({ card: { to: 'Yule' }, outfit: 'candy' });
  assert.equal(state.card.to, 'Yule');
  assert.equal(state.card.message, DEFAULT_CARD.message);
  assert.equal(state.outfit, 'candy');
});

test('preferences are stored and restored through a small storage adapter', () => {
  const map = new Map();
  const storage = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, v) };
  const state = { outfit: 'candy', card: { to: '小雪人', message: '圣诞快乐！', from: '— 我' } };
  assert.equal(savePrefs(state, storage), true);
  assert.deepEqual(loadPrefs(storage), normalizeState(state));
  assert.equal(loadPrefs({ getItem: () => '{bad json' }).outfit, 'berry');
  assert.equal(loadPrefs({ getItem: () => { throw new Error('blocked'); } }).outfit, 'berry');
  assert.equal(savePrefs(state, { setItem: () => { throw new Error('full'); } }), false);
});

test('poster filenames are safe and personable', () => {
  assert.equal(posterFileName({ to: '最可爱的你' }), 'fluffy-christmas-最可爱的你.png');
  assert.equal(posterFileName({ to: 'A/B: "C"?' }), 'fluffy-christmas-AB-C.png');
  assert.equal(posterFileName({}), 'fluffy-christmas-fluffy-christmas.png');
});
