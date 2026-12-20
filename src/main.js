import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource-variable/nunito/index.css';
import './style.css';
import QRCode from 'qrcode';
import {
  DEFAULT_CARD, decodeCard, loadPrefs, makeShareUrl, normalizeCard,
  normalizeState, savePrefs,
} from './core.js';
import { FluffyStage, OUTFITS } from './wardrobe.js';
import { buildPoster, posterFileName } from './poster.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const dom = {
  app: $('#app'),
  video: $('#dance'),
  outfitCanvas: $('#outfitCanvas'),
  snowCanvas: $('#snowCanvas'),
  globeScreen: $('#globeScreen'),
  globeFrame: $('#globeFrame'),
  fairyLights: $('#fairyLights'),
  soundBtn: $('#soundBtn'),
  soundBtnLabel: $('#soundBtnLabel'),
  soundBubble: $('#soundBubble'),
  editBtn: $('#editBtn'),
  editInlineBtn: $('#editInlineBtn'),
  shareBtn: $('#shareBtn'),
  helpBtn: $('#helpBtn'),
  letterTo: $('#letterTo'),
  letterMessage: $('#letterMessage'),
  letterFrom: $('#letterFrom'),
  outfitBtn: $('#outfitBtn'),
  outfitLabel: $('#outfitLabel'),
  outfitPill: $('#outfitPill'),
  snowBtn: $('#snowBtn'),
  playBtn: $('#playBtn'),
  stageCaption: $('#stageCaption'),
  toast: $('#toast'),
  loader: $('#loader'),
  fallback: $('#fallback'),
  wishDialog: $('#wishDialog'),
  wishForm: $('#wishForm'),
  wishTo: $('#wishTo'),
  wishMessageInput: $('#wishMessageInput'),
  wishFrom: $('#wishFrom'),
  wishError: $('#wishError'),
  restoreWishBtn: $('#restoreWishBtn'),
  shareDialog: $('#shareDialog'),
  shareLink: $('#shareLink'),
  copyLinkBtn: $('#copyLinkBtn'),
  qrImage: $('#qrImage'),
  qrLoading: $('#qrLoading'),
  posterLoading: $('#posterLoading'),
  posterPreview: $('#posterPreview'),
  downloadPosterBtn: $('#downloadPosterBtn'),
  nativeShareBtn: $('#nativeShareBtn'),
  helpDialog: $('#helpDialog'),
};

let state = normalizeState(loadPrefs());
let soundOn = false;
let stage = null;
let toastTimer = 0;
let posterUrl = '';
let posterBlob = null;
let posterRequest = 0;

function persist() {
  savePrefs(state);
}

function showToast(message, duration = 2600) {
  window.clearTimeout(toastTimer);
  dom.toast.textContent = message;
  dom.toast.classList.add('is-visible');
  toastTimer = window.setTimeout(() => dom.toast.classList.remove('is-visible'), duration);
}

function outfitFor(value) {
  return OUTFITS.find((outfit) => outfit.id === value) || OUTFITS[0];
}

function renderCard() {
  dom.letterTo.textContent = state.card.to;
  dom.letterMessage.textContent = state.card.message;
  dom.letterFrom.textContent = state.card.from;
  dom.letterFrom.hidden = !state.card.from;
}

function updateOutfitUi() {
  const outfit = outfitFor(state.outfit);
  dom.outfitLabel.textContent = outfit.name;
  dom.outfitPill.textContent = `今日冬装 · ${outfit.name}`;
  dom.outfitBtn.title = `换一套毛茸茸冬装 (O) · 当前：${outfit.name} · ${outfit.note}`;
}

function setOutfit(outfitId, { announce = true } = {}) {
  const outfit = outfitFor(outfitId);
  state.outfit = outfit.id;
  if (stage) stage.setOutfit(OUTFITS.indexOf(outfit));
  updateOutfitUi();
  persist();
  if (announce) showToast(`已换上「${outfit.name}」冬装 ♥ ${outfit.note}`);
  if (dom.shareDialog.open) prepareShare();
}

function cycleOutfit() {
  const current = OUTFITS.findIndex((item) => item.id === state.outfit);
  setOutfit(OUTFITS[(current + 1) % OUTFITS.length].id);
}

function updateSoundUi() {
  dom.soundBtn.setAttribute('aria-pressed', String(soundOn));
  dom.soundBtn.setAttribute('aria-label', soundOn ? '关闭原片原声' : '开启原片原声');
  dom.soundBtn.title = soundOn ? '原声开 · 点击静音 (M)' : '开启原片原声 (M)';
  dom.soundBtnLabel.textContent = soundOn ? '原声开' : '原声';
  dom.soundBubble.hidden = soundOn;
}

function setSound(enabled, { announce = false } = {}) {
  const video = dom.video;
  if (enabled) {
    video.muted = false;
    video.volume = 1;
    soundOn = true;
    const started = video.play();
    if (started?.catch) started.catch(() => {});
  } else {
    video.muted = true;
    soundOn = false;
  }
  updateSoundUi();
  if (announce) showToast(enabled ? '原片原声已开启 · 曲风不变，一起晃起来 ♪' : '原声已静音，但小毛团还在跳');
}

function toggleSound() {
  setSound(!soundOn, { announce: true });
}

function updatePlayUi(playing) {
  dom.playBtn.setAttribute('aria-pressed', String(playing));
  dom.playBtn.setAttribute('aria-label', playing ? '暂停舞蹈' : '继续舞蹈');
  dom.playBtn.title = playing ? '暂停舞蹈 (Space)' : '继续舞蹈 (Space)';
}

async function togglePlay(force) {
  const video = dom.video;
  if (force === true || video.paused) {
    try {
      await video.play();
    } catch {
      updatePlayUi(false);
    }
  } else {
    video.pause();
  }
}

function triggerSnow({ shake = true } = {}) {
  stage?.snowBurst(78);
  if (shake && !reducedMotion) {
    dom.globeScreen.classList.remove('is-shaking');
    void dom.globeScreen.offsetWidth;
    dom.globeScreen.classList.add('is-shaking');
    window.setTimeout(() => dom.globeScreen.classList.remove('is-shaking'), 620);
  }
  dom.stageCaption.innerHTML = '<span>雪下得更大啦</span><i aria-hidden="true">✦</i><span>原片原声 · 曲风不变</span>';
  window.setTimeout(() => {
    dom.stageCaption.innerHTML = '<span>轻点舞台会下雪</span><i aria-hidden="true">✦</i><span>原片原声 · 循环播放</span>';
  }, 2800);
}

function handleStageTap() {
  if (!soundOn) setSound(true);
  if (dom.video.paused) togglePlay(true);
  triggerSnow();
}

function createFairyLights() {
  const container = dom.fairyLights;
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 16');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const colors = [
    ['#ffcf7e', 'rgba(255,202,120,.75)'],
    ['#ff8d8f', 'rgba(255,133,139,.7)'],
    ['#a8f1da', 'rgba(149,235,208,.65)'],
    ['#fff0bc', 'rgba(255,235,183,.65)'],
  ];
  const count = 17;
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const x = 1.4 + t * 97.2;
    const y = 2.3 + Math.pow(Math.sin(t * Math.PI * 4), 2) * 4.7;
    points.push([x, y]);
  }
  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('class', 'fairy-wire');
  path.setAttribute('d', points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' '));
  svg.append(path);
  container.append(svg);
  for (let i = 1; i < count - 1; i += 1) {
    const [x, y] = points[i];
    const bulb = document.createElement('i');
    const [color, glow] = colors[(i + 1) % colors.length];
    bulb.style.left = `${x}%`;
    bulb.style.top = `${(y / 16) * 100}%`;
    bulb.style.setProperty('--bulb', color);
    bulb.style.setProperty('--glow', glow);
    bulb.style.setProperty('--delay', `${(-i * 0.27).toFixed(2)}s`);
    container.append(bulb);
  }
}

function openWishDialog() {
  if (dom.wishDialog.open) return;
  dom.wishTo.value = state.card.to;
  dom.wishMessageInput.value = state.card.message;
  dom.wishFrom.value = state.card.from;
  dom.wishError.hidden = true;
  dom.wishError.textContent = '';
  for (const field of [dom.wishTo, dom.wishMessageInput]) field.removeAttribute('aria-invalid');
  dom.wishDialog.showModal();
  window.setTimeout(() => dom.wishTo.focus({ preventScroll: true }), 50);
}

function handleWishSubmit(event) {
  event.preventDefault();
  const raw = { to: dom.wishTo.value, message: dom.wishMessageInput.value, from: dom.wishFrom.value };
  const errors = [];
  if (!raw.to.trim()) {
    errors.push('先写给收件人的称呼吧。');
    dom.wishTo.setAttribute('aria-invalid', 'true');
  }
  if (!raw.message.trim()) {
    errors.push('祝福语不能留空。');
    dom.wishMessageInput.setAttribute('aria-invalid', 'true');
  }
  if (errors.length) {
    dom.wishError.textContent = errors.join(' ');
    dom.wishError.hidden = false;
    (raw.to.trim() ? dom.wishMessageInput : dom.wishTo).focus();
    return;
  }
  state.card = normalizeCard(raw);
  renderCard();
  persist();
  dom.wishDialog.close();
  showToast('贺卡已经贴好啦，软乎乎 ♥');
}

function openHelpDialog() {
  if (!dom.helpDialog.open) dom.helpDialog.showModal();
}

function openShareDialog() {
  if (dom.shareDialog.open) return;
  dom.nativeShareBtn.hidden = typeof navigator.share !== 'function';
  dom.shareDialog.showModal();
  prepareShare();
}

async function prepareShare() {
  const request = ++posterRequest;
  posterBlob = null;
  dom.downloadPosterBtn.disabled = true;
  dom.posterPreview.hidden = true;
  dom.posterLoading.hidden = false;
  dom.qrImage.hidden = true;
  dom.qrLoading.hidden = false;
  dom.copyLinkBtn.textContent = '复制';
  const baseHref = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  const url = makeShareUrl(baseHref, state);
  dom.shareLink.value = url;
  try {
    const qrDataUrl = await QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 432,
      color: { dark: '#5d192b', light: '#fff7e8' },
    });
    if (request !== posterRequest || !dom.shareDialog.open) return;
    dom.qrImage.src = qrDataUrl;
    dom.qrImage.hidden = false;
    dom.qrLoading.hidden = true;
    await document.fonts?.ready;
    const snapshot = stage.captureFrame(1240, 698);
    const blob = await buildPoster({
      snapshot,
      card: state.card,
      outfitName: outfitFor(state.outfit).name,
      qrDataUrl,
    });
    if (request !== posterRequest || !dom.shareDialog.open) return;
    posterBlob = blob;
    if (posterUrl) URL.revokeObjectURL(posterUrl);
    posterUrl = URL.createObjectURL(blob);
    dom.posterPreview.src = posterUrl;
    dom.posterPreview.hidden = false;
    dom.posterLoading.hidden = true;
    dom.downloadPosterBtn.disabled = false;
  } catch (error) {
    if (request !== posterRequest) return;
    console.error(error);
    dom.posterLoading.hidden = true;
    showToast('拍立得暂时没有冲印成功，链接和二维码仍可使用');
  }
}

async function copyShareLink() {
  const value = dom.shareLink.value;
  if (!value) return;
  let ok = false;
  try {
    await navigator.clipboard.writeText(value);
    ok = true;
  } catch {
    try {
      dom.shareLink.focus();
      dom.shareLink.select();
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
  }
  if (!ok) {
    dom.shareLink.focus();
    dom.shareLink.select();
    showToast('请按 Ctrl/⌘ + C 复制已选中的链接');
    return;
  }
  dom.copyLinkBtn.textContent = '已复制 ✓';
  showToast('专属贺卡链接已复制，去寄给那个让你心软软的人吧');
  window.setTimeout(() => { dom.copyLinkBtn.textContent = '复制'; }, 1800);
}

function downloadPoster() {
  if (!posterBlob || !posterUrl) return;
  const link = document.createElement('a');
  link.href = posterUrl;
  link.download = posterFileName(state.card);
  document.body.append(link);
  link.click();
  link.remove();
  showToast('绒绒拍立得已保存 ♥ 圣诞快乐！');
}

async function nativeShare() {
  if (typeof navigator.share !== 'function') return;
  const url = dom.shareLink.value;
  try {
    if (posterBlob && typeof navigator.canShare === 'function') {
      const file = new File([posterBlob], posterFileName(state.card), { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ title: 'Fluffy Little Christmas · 绒绒圣诞', text: `${state.card.to}，${state.card.message.replace(/\n/g, ' ')}`, files: [file] });
        return;
      }
    }
    await navigator.share({ title: 'Fluffy Little Christmas · 绒绒圣诞', text: '这个圣诞，把软乎乎穿在身上。', url });
  } catch (error) {
    if (error?.name !== 'AbortError') showToast('系统分享暂时不可用，可以复制链接或保存拍立得');
  }
}

function closeDialog(dialog) {
  if (dialog?.open) dialog.close();
}

function bindEvents() {
  dom.soundBtn.addEventListener('click', toggleSound);
  dom.soundBubble.addEventListener('click', (event) => {
    event.stopPropagation();
    setSound(true, { announce: true });
  });
  dom.editBtn.addEventListener('click', openWishDialog);
  dom.editInlineBtn.addEventListener('click', openWishDialog);
  dom.shareBtn.addEventListener('click', openShareDialog);
  dom.helpBtn.addEventListener('click', openHelpDialog);
  dom.outfitBtn.addEventListener('click', cycleOutfit);
  dom.snowBtn.addEventListener('click', () => triggerSnow());
  dom.playBtn.addEventListener('click', () => togglePlay());
  dom.globeScreen.addEventListener('click', (event) => {
    if (event.target.closest('#soundBubble')) return;
    handleStageTap();
  });
  dom.globeScreen.addEventListener('keydown', (event) => {
    if (event.target !== dom.globeScreen) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleStageTap();
    }
  });
  dom.video.addEventListener('play', () => updatePlayUi(true));
  dom.video.addEventListener('pause', () => updatePlayUi(false));
  dom.video.addEventListener('error', () => {
    updatePlayUi(false);
    showToast('视频暂时没有加载出来，请刷新后再试');
  });

  dom.wishForm.addEventListener('submit', handleWishSubmit);
  dom.wishTo.addEventListener('input', () => dom.wishTo.removeAttribute('aria-invalid'));
  dom.wishMessageInput.addEventListener('input', () => dom.wishMessageInput.removeAttribute('aria-invalid'));
  dom.restoreWishBtn.addEventListener('click', () => {
    dom.wishTo.value = DEFAULT_CARD.to;
    dom.wishMessageInput.value = DEFAULT_CARD.message;
    dom.wishFrom.value = DEFAULT_CARD.from;
    dom.wishError.hidden = true;
    for (const field of [dom.wishTo, dom.wishMessageInput]) field.removeAttribute('aria-invalid');
  });

  dom.copyLinkBtn.addEventListener('click', copyShareLink);
  dom.downloadPosterBtn.addEventListener('click', downloadPoster);
  dom.nativeShareBtn.addEventListener('click', nativeShare);
  dom.shareDialog.addEventListener('close', () => {
    posterRequest += 1;
    dom.qrLoading.hidden = false;
    dom.qrImage.hidden = true;
    dom.posterPreview.hidden = true;
    dom.posterLoading.hidden = false;
    dom.downloadPosterBtn.disabled = true;
  });
  $$('dialog.modal').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeDialog(dialog);
    });
  });
  $$('[data-close]').forEach((button) => {
    button.addEventListener('click', () => closeDialog(button.closest('dialog')));
  });

  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const target = event.target;
    if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key === ' ') {
      if (target instanceof Element && target.closest('button, a')) return;
      event.preventDefault();
      togglePlay();
      return;
    }
    if (event.key === 'Enter') return;
    const key = event.key.toLowerCase();
    if (key === 'o') cycleOutfit();
    else if (key === 's') triggerSnow();
    else if (key === 'e') openWishDialog();
    else if (key === 'm') toggleSound();
    else if (key === '?') openHelpDialog();
  });
  window.addEventListener('pagehide', () => {
    if (posterUrl) URL.revokeObjectURL(posterUrl);
  });
}

function showFallback(error) {
  console.error('Fluffy Christmas failed to start:', error);
  dom.app.hidden = true;
  dom.fallback.hidden = false;
}

function waitForVideo() {
  if (dom.video.readyState >= 2) return Promise.resolve(true);
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      resolve(ok);
    };
    dom.video.addEventListener('loadeddata', () => finish(true), { once: true });
    dom.video.addEventListener('error', () => finish(false), { once: true });
    window.setTimeout(() => finish(dom.video.readyState >= 2), 5000);
  });
}

async function init() {
  const incoming = decodeCard(window.location.hash);
  if (incoming) {
    state = normalizeState({ ...state, ...incoming });
    persist();
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }

  renderCard();
  updateOutfitUi();
  updateSoundUi();
  updatePlayUi(true);
  createFairyLights();

  const initialOutfit = OUTFITS.findIndex((item) => item.id === state.outfit);
  stage = new FluffyStage({
    video: dom.video,
    overlayCanvas: dom.outfitCanvas,
    snowCanvas: dom.snowCanvas,
    outfitIndex: Math.max(0, initialOutfit),
    reducedMotion,
  });
  bindEvents();

  await Promise.all([document.fonts?.ready, waitForVideo()]);
  stage.renderOutfit();
  dom.video.muted = true;
  try {
    await dom.video.play();
  } catch {
    updatePlayUi(false);
  }
  await nextFrame();
  await nextFrame();
  window.setTimeout(() => dom.app.classList.remove('is-loading'), reducedMotion ? 80 : 380);

  if (incoming) {
    window.setTimeout(() => showToast('收到一张从雪地里寄来的绒绒贺卡 ♥', 3800), 1450);
  }

  // A small, documented surface for browser checks and sharing examples.
  window.__fluffyChristmas = {
    stage,
    video: dom.video,
    getState: () => ({ card: { ...state.card }, outfit: state.outfit, soundOn }),
    setOutfit,
    setSound,
    triggerSnow,
    openShareDialog,
    openWishDialog,
  };
}

init().catch(showFallback);
