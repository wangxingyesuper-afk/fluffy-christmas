export const OUTFIT_IDS = ['berry', 'candy'];

export const CARD_LIMITS = Object.freeze({
  to: 18,
  message: 80,
  from: 24,
});

export const DEFAULT_CARD = Object.freeze({
  to: '最可爱的你',
  message: '愿这个圣诞，\n所有柔软与好运都奔向你。',
  from: '— 你的圣诞小精灵',
});

export const DEFAULT_STATE = Object.freeze({
  card: DEFAULT_CARD,
  outfit: 'berry',
});

const PREFS_KEY = 'fluffy-christmas:prefs:v1';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function cleanText(value, limit, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const normalized = value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return Array.from(normalized).slice(0, limit).join('').trim() || fallback;
}

export function normalizeOutfit(value) {
  return OUTFIT_IDS.includes(value) ? value : OUTFIT_IDS[0];
}

/** Clean a greeting card, keeping line breaks and counting emoji as one character. */
export function normalizeCard(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const from = source.from === undefined
    ? DEFAULT_CARD.from
    : cleanText(source.from, CARD_LIMITS.from, '');
  return {
    to: cleanText(source.to, CARD_LIMITS.to, DEFAULT_CARD.to),
    message: cleanText(source.message, CARD_LIMITS.message, DEFAULT_CARD.message),
    from,
  };
}

export function normalizeState(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    card: normalizeCard(source.card),
    outfit: normalizeOutfit(source.outfit),
  };
}

/** Encode the greeting + outfit choice into a short URL-safe fragment. */
export function encodeCard({ card, outfit }) {
  const normalized = normalizeCard(card);
  const payload = {
    v: 1,
    o: normalizeOutfit(outfit),
    t: normalized.to,
    m: normalized.message,
    f: normalized.from,
  };
  return toBase64Url(encoder.encode(JSON.stringify(payload)));
}

/** Decode `#card=...` (or a full fragment such as `x=1&card=...`); invalid input returns null. */
export function decodeCard(fragment) {
  if (typeof fragment !== 'string' || !fragment) return null;
  try {
    const raw = fragment.startsWith('#') ? fragment.slice(1) : fragment;
    const match = /(?:^|&)card=([A-Za-z0-9_-]+)/.exec(raw);
    if (!match) return null;
    const payload = JSON.parse(decoder.decode(fromBase64Url(match[1])));
    if (!payload || payload.v !== 1) return null;
    return {
      outfit: normalizeOutfit(payload.o),
      card: normalizeCard({ to: payload.t, message: payload.m, from: payload.f }),
    };
  } catch {
    return null;
  }
}

export function makeShareUrl(href, state) {
  const url = new URL(href);
  url.hash = `card=${encodeCard(state)}`;
  return url.toString();
}

export function loadPrefs(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(PREFS_KEY);
    return raw ? normalizeState(JSON.parse(raw)) : normalizeState({});
  } catch {
    return normalizeState({});
  }
}

export function savePrefs(state, storage = globalThis.localStorage) {
  try {
    storage?.setItem(PREFS_KEY, JSON.stringify(normalizeState(state)));
    return true;
  } catch {
    return false;
  }
}
