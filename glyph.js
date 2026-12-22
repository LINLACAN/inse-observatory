'use strict';
(() => {
  const root = document.documentElement;
  const query = new URLSearchParams(location.search);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const still = query.has('still');
  const setBlurScale = () => root.style.setProperty('--blur-k', Math.max(.5, Math.min(1, 1 / (window.devicePixelRatio || 1))).toFixed(3));
  setBlurScale();
  root.classList.add('js');
  if (still) root.classList.add('still');
  else if (!reduce.matches) root.classList.add('is-cold');
  if (query.has('lite')) root.classList.add('fx-lite');
  if (query.has('filter')) root.classList.add('fx-filter');

  /* Frame-time watchdog: six consecutive slow frames during an effect window → lite mode. */
  const perf = (() => {
    let raf = 0, last = 0, until = 0, slow = 0, armed = false, switches = 0;
    const sample = now => {
      const delta = now - last;
      last = now;
      if (document.hidden) slow = 0;
      else if (delta > 34 && delta < 400) {
        if (++slow >= 6 && !root.classList.contains('fx-lite')) {
          root.classList.add('fx-lite');
          window.dispatchEvent(new CustomEvent('inse:lite'));
        }
      } else slow = 0;
      raf = now < until && !root.classList.contains('fx-lite') ? requestAnimationFrame(sample) : 0;
    };
    const ping = ms => {
      if (!armed || reduce.matches || root.classList.contains('fx-lite')) return;
      until = Math.max(until, performance.now() + ms);
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(sample); }
    };
    const pingSwitch = ms => { if (switches++ >= 2) ping(ms); };
    return { ping, pingSwitch, arm: () => { armed = true; } };
  })();
  window.INSE_perf = perf;

  /* Only the drawer's own scroll area and existing window scroll sample frames. */
  document.addEventListener('scroll', () => perf.ping(500), { capture: true, passive: true });
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(setBlurScale, 200);
  }, { passive: true });

  /* Idle warm-up prevents the first View Transition from paying shader setup. */
  let dry = null, dryTimer = 0;
  function warmTransition() {
    if (dry || !document.startViewTransition || still || reduce.matches || document.hidden || root.classList.contains('fx-lite') || root.classList.contains('fx-filter') || document.querySelector('dialog[open]')) return;
    root.classList.add('vt-dry');
    const done = () => { root.classList.remove('vt-dry'); dry = null; };
    try {
      dry = document.startViewTransition(() => {});
      dry.finished.then(done, done);
      dry.ready.catch(() => {});
      dry.updateCallbackDone.catch(() => {});
      setTimeout(() => { if (dry) { try { dry.skipTransition(); } catch {} } }, 140);
    } catch { done(); }
  }
  function scheduleWarm() {
    clearTimeout(dryTimer);
    if (dry) { try { dry.skipTransition(); } catch {} }
    dryTimer = setTimeout(warmTransition, 800);
  }
  ['scroll', 'wheel', 'pointerdown', 'keydown', 'touchstart', 'touchmove'].forEach(type => window.addEventListener(type, scheduleWarm, { passive: true, capture: true }));

  if (!still && !reduce.matches && !query.has('nowatch')) setTimeout(() => perf.arm(), 1500);
  setTimeout(scheduleWarm, 1500);
  setTimeout(() => root.classList.remove('is-cold'), 1600);
})();
