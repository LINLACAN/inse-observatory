'use strict';
(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const still = new URLSearchParams(location.search).has('still');
  const quiet = () => motion.matches || still;
  const appearances = new Set();
  const observing = new Set();
  const elementKeys = new WeakMap();
  const numbers = new Map();
  let numberFrame = 0;
  const header = document.querySelector('#siteHeader');
  let darkObserver, themeTargets = [], darkSections = new Set();
  let scrollFrame = 0, lastY = scrollY;

  function count(element) {
    const node = [...element.childNodes].find(child => child.nodeType === 3 && child.textContent.trim());
    const text = node?.textContent;
    const parts = text?.trim().match(/^(\d+)(?:\.(\d+))?$/);
    if (!parts) return;
    numbers.set(element, {node, text, value:Number(parts[0]), width:parts[1].length, digits:parts[2]?.length || 0, start:performance.now()});
    if (!numberFrame) numberFrame = requestAnimationFrame(advanceCounts);
  }

  function advanceCounts(now) {
    for (const [element, item] of numbers) {
      const progress = Math.min(1, (now - item.start) / 1400);
      if (progress === 1 || quiet() || !element.isConnected) {
        item.node.textContent = item.text;
        numbers.delete(element);
        continue;
      }
      const [integer, decimals] = (item.value * (1 - 2 ** (-10 * progress))).toFixed(item.digits).split('.');
      item.node.textContent = integer.padStart(item.width, '0') + (decimals ? '.' + decimals : '');
    }
    numberFrame = numbers.size ? requestAnimationFrame(advanceCounts) : 0;
  }

  function finishPhoto(figure, image) {
    const ready = () => figure.classList.add('is-loaded');
    if (image.decode) image.decode().then(ready, ready);
    else if (image.complete) ready();
    else image.addEventListener('load', ready, {once:true});
    // Slow or failed images leave a neutral tile after the short loading effect.
    const canvas = figure.querySelector('canvas');
    if (canvas) setTimeout(() => canvas.remove(), 920);
  }

  function photoVisible(figure) {
    const image = figure.querySelector('img');
    if (!image) return;
    if (!quiet() && !image.complete) {
      const meta = window.INSE_PHOTOS[figure.dataset.photo];
      const ratio = Math.max(1, figure.clientWidth / Math.max(1, figure.clientHeight));
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.className = 'ph-dots';
      canvas.width = 320;
      canvas.height = Math.max(60, Math.min(420, Math.round(320 / ratio)));
      const context = canvas.getContext('2d');
      if (context && meta?.dots) {
        const {cols, rows, data} = meta.dots;
        const modelRatio = meta.w / meta.h;
        const viewRatio = canvas.width / canvas.height;
        const fractionX = Math.min(1, viewRatio / modelRatio);
        const fractionY = Math.min(1, modelRatio / viewRatio);
        const [fx, fy] = figure.dataset.focal.split(' ').map(x => Number(x) / 100);
        context.fillStyle = '#F2F2F0';
        for (let y = 5; y < canvas.height; y += 10) {
          const row = Math.min(rows - 1, Math.floor((y / canvas.height * fractionY + (1 - fractionY) * fy) * rows));
          for (let x = 5; x < canvas.width; x += 10) {
            const column = Math.min(cols - 1, Math.floor((x / canvas.width * fractionX + (1 - fractionX) * fx) * cols));
            const value = parseInt(data[row * cols + column], 16) / 15;
            if (value < .12) continue;
            context.globalAlpha = .22 + value * .64;
            context.beginPath();
            context.arc(x, y, 4.1 * Math.sqrt(value), 0, 2 * Math.PI);
            context.fill();
          }
        }
        figure.prepend(canvas);
        figure.classList.add('ph-preparing');
      }
    }
    finishPhoto(figure, image);
  }

  const entrance = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      entrance.unobserve(el);
      observing.delete(el);
      if (!el.isConnected) continue;
      if (el.classList.contains('ph')) photoVisible(el);
      else {
        appearances.add(elementKeys.get(el));
        el.classList.add('is-in');
        if (el.hasAttribute('data-count') && !quiet()) count(el);
      }
    }
  }, {threshold:0}) : null;

  function photos(root) {
    for (const old of observing) {
      if (!old.isConnected) { entrance?.unobserve(old); observing.delete(old); }
    }
    for (const figure of root.querySelectorAll('figure.ph[data-photo]')) {
      if (figure.dataset.photoReady) continue;
      figure.dataset.photoReady = '1';
      if (!entrance || quiet() || figure.classList.contains('ph-hero')) photoVisible(figure);
      else {
        entrance.observe(figure);
        observing.add(figure);
      }
    }
  }

  function reveal(root, view) {
    root.querySelectorAll('[data-stagger]').forEach(group => [...group.children].forEach((child, index) => {
      child.setAttribute('data-reveal', '');
      child.style.setProperty('--i', index);
    }));
    const collection = root.querySelectorAll('[data-reveal], .lines, [data-count=""]');
    collection.forEach((element, index) => {
      if (elementKeys.has(element)) return;
      const key = [view, root.id || root.className, index, element.className].join('|');
      elementKeys.set(element, key);
      if (quiet() || !entrance || appearances.has(key)) {
        if (appearances.has(key)) element.classList.add('was-in');
        element.classList.add('is-in');
        return;
      }
      element.classList.add('v3-enter');
      if (element.matches('.pcard, .tile, .ed-reading-art, .ed-feature-card')) element.classList.add('rv-photo');
      element.querySelectorAll('.ln>span').forEach((line, i) => line.style.setProperty('--l', i));
      const entering = document.documentElement.classList.contains('vt-entering');
      if (entering && element.getBoundingClientRect().top < innerHeight * 1.05) {
        element.classList.add('is-now', 'is-in');
        if (element.hasAttribute('data-count')) count(element);
      } else {
        entrance.observe(element);
        observing.add(element);
      }
    });
  }

  function nav() {
    darkObserver?.disconnect();
    darkSections = new Set();
    themeTargets = [...document.querySelectorAll('main [data-nav="dk"], main .hero, main .dark, .ftr')];
    const centre = innerWidth < 768 ? 38 : 46;
    const immediate = themeTargets.some(section => {
      const box = section.getBoundingClientRect();
      return box.top <= centre && box.bottom >= centre;
    });
    header.classList.toggle('dk', immediate);
    if (!('IntersectionObserver' in window)) return;
    darkObserver = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (e.isIntersecting) darkSections.add(e.target);
        else darkSections.delete(e.target);
      }
      header.classList.toggle('dk', darkSections.size > 0);
    }, {rootMargin:`-${centre}px 0px -${Math.max(0, innerHeight - centre - 1)}px 0px`});
    themeTargets.forEach(section => darkObserver.observe(section));
  }

  window.addEventListener('scroll', () => {
    window.INSE_perf?.ping(500);
    if (scrollFrame || quiet()) return;
    scrollFrame = requestAnimationFrame(() => {
      const y = Math.max(0, scrollY);
      if (y < 160 || y < lastY) header.classList.remove('hide');
      else if (y > lastY && !header.contains(document.activeElement)) header.classList.add('hide');
      lastY = y;
      scrollFrame = 0;
    });
  }, {passive:true});
  window.addEventListener('resize', nav, {passive:true});
  motion.addEventListener?.('change', () => {
    header.classList.remove('hide');
    if (quiet()) for (const el of observing) {
      entrance?.unobserve(el);
      if (el.classList.contains('ph')) photoVisible(el);
      else el.classList.add('is-in');
      observing.delete(el);
    }
  });
  if (still) document.documentElement.classList.add('still');
  // ---- paper → photo. Rules are tested in order against topics + method + tags.
  // Each rule: [regex, equivalent photos, alternates].
  // STABLE by default: a paper always gets the same photo site-wide — hash(id) only chooses
  // between *equivalent* photos (two ISS shots, two growth rigs), so meaning never drifts.
  // Pass a Set as `used` only for side-by-side large cards (featured pair, compare heads):
  // then the first unused photo among equivalents → alternates → FALLBACK is taken.
  var RULES = [
    [/空间|微重力/, ['space-orbit', 'space-station'], []],
    [/晶圆/, ['growth-wafer'], ['crystal-specimen']],
    [/MBE|MOCVD|外延/, ['epitaxy-chamber', 'growth-furnace'], []],
    [/CVD|气相生长|成核/, ['growth-furnace'], ['epitaxy-chamber']],
    [/Raman|PL|光谱|光氧化|光电探测|非线性|瞬态|光生|激光/, ['optics-laser'], ['defect-microscope']],
    [/缺陷|AFM|STEM|HRTEM|电子束|边缘|摩擦/, ['defect-microscope'], ['optics-laser']]
  ];
  var DEFAULT = [['crystal-specimen'], ['growth-wafer']];
  var FALLBACK = ['crystal-specimen', 'growth-wafer', 'epitaxy-chamber', 'growth-furnace', 'optics-laser', 'defect-microscope'];
  function hash(s) { var x = 0; for (var i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return Math.abs(x); }
  window.INSE_photoFor = function (paper, used) {
    var hay = [].concat(paper.topics || [], paper.method || '', paper.tags || []).join(' ');
    var eq = DEFAULT[0], alt = DEFAULT[1];
    for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(hay)) { eq = RULES[i][1]; alt = RULES[i][2]; break; }
    var k = hash(String(paper.id || '')) % eq.length;
    var list = eq.slice(k).concat(eq.slice(0, k));
    if (!used) return list[0];
    list = list.concat(alt, FALLBACK);
    for (var j = 0; j < list.length; j++) if (!used.has(list[j])) { used.add(list[j]); return list[j]; }
    return list[0];
  };

  window.INSEVisual = {photos, reveal, nav};
})();
