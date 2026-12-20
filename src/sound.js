import './sound.css';

/**
 * Original-audio switch for the full-screen wallpaper.
 * The video's own soundtrack is the only audio source: no music is added.
 * Browsers block audible autoplay, so the wallpaper starts muted and this
 * switch (or pressing M) lets the viewer turn the original sound on or off.
 */

const toggle = document.getElementById('soundToggle');
const video = document.getElementById('wallpaper');
const label = document.getElementById('soundToggleLabel');

if (toggle && video) {
  let soundOn = false;

  function renderUi() {
    toggle.setAttribute('aria-pressed', String(soundOn));
    toggle.setAttribute('aria-label', soundOn ? '关闭原视频原声' : '开启原视频原声');
    toggle.title = soundOn ? '原声开 · 点击关闭 (M)' : '原声关 · 点击开启 (M)';
    if (label) label.textContent = soundOn ? '原声 · 开' : '原声 · 关';
  }

  function setSound(next) {
    soundOn = next;
    video.muted = !next;
    if (next) {
      try { video.volume = 1; } catch { /* ignore */ }
      const attempt = video.play();
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch(() => {
          soundOn = false;
          video.muted = true;
          renderUi();
        });
      }
    }
    renderUi();
  }

  toggle.addEventListener('click', () => setSound(!soundOn));

  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() !== 'm') return;
    const target = event.target;
    if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    setSound(!soundOn);
  });

  // Keep the pill in sync if an ancestor/car browser mutes or unmutes playback.
  video.addEventListener('volumechange', () => {
    const actual = !video.muted;
    if (actual !== soundOn) {
      soundOn = actual;
      renderUi();
    }
  });

  // Explicitly start muted; audible autoplay is commonly blocked by browsers.
  video.muted = true;
  renderUi();
}
