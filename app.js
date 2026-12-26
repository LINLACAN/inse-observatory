'use strict';
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const asArray = value => Array.isArray(value) ? value : value ? [value] : [];
  const unique = values => [...new Set(values.filter(Boolean))];
  const textValue = value => typeof value === 'string' ? value : Array.isArray(value) ? value.map(textValue).join('；') : value == null ? '未核实' : typeof value === 'object' ? Object.values(value).map(textValue).join(' · ') : String(value);
  const dateText = value => value ? String(value).slice(0, 10).replace(/-/g, '.') : '日期待核实';
  const dateISO = value => String(value || '').slice(0, 10);
  const num = value => String(value).padStart(2, '0');
  const safeUrl = raw => { try { const url = new URL(raw); return ['https:', 'http:'].includes(url.protocol) ? url.href : '#'; } catch { return '#'; } };

  const icons = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    bookmark: '<path d="M6 3h12v18l-6-4-6 4V3Z"/>',
    bookmarkf: '<path d="M6 3h12v18l-6-4-6 4V3Z" fill="currentColor"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.1"/>',
    arrow: '<path d="M4 12h15M14 7l5 5-5 5"/>',
    arrowur: '<path d="M7 17 17 7M8 7h9v9"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    close: '<path d="m5 5 14 14M5 19 19 5"/>',
    external: '<path d="M14 3h7v7m0-7L10 14"/><path d="M10 3H3v18h18v-7"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chev: '<path d="M7 10l5 5 5-5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 8V4H4v12h4"/>',
    compare: '<path d="M5 3v18M19 3v18M3 7h4m10 10h4M10 8h4M10 12h4M10 16h4"/>'
  };
  const icon = (name, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="flex:none;vertical-align:middle" aria-hidden="true">${icons[name] || icons.info}</svg>`;
  const hydrateIcons = (root = document) => $$('[data-icon]', root).forEach(el => { el.innerHTML = icon(el.dataset.icon, Number(el.dataset.size) || 18); });

  const views = {
    overview: ['总览', 'InSe 薄片生长研究', ''],
    library: ['论文库', '论文库', 'InSe 薄片的气相生长、晶体结构与缺陷研究，按主题与方法索引。'],
    reading: ['值得精读', '值得精读', '每期推荐 1—2 篇，附研究问题、关键数据与阅读路线。'],
    favorites: ['我的收藏', '我的收藏', '收藏保存在本设备。清理浏览器数据可能清除收藏，请用导出备份。'],
    archive: ['更新档案', '更新档案', ''],
    about: ['追踪说明', '追踪说明', '本站的定位、证据符号、数据阅读规则与更新流程。']
  };
  const params = new URLSearchParams(location.search);
  const state = {
    view: views[params.get('view')] ? params.get('view') : 'overview',
    data: null,
    favorites: new Set(),
    compare: new Set(),
    filters: {
      q: params.get('q') || '',
      topic: params.get('topic') || '',
      method: params.get('method') || '',
      material: params.get('material') || '',
      type: params.get('type') || '',
      period: params.get('period') || '',
      from: params.get('from') || '',
      to: params.get('to') || '',
      sort: params.get('sort') || 'newest'
    },
    overviewFeedTopic: ''
  };
  let toastTimer = 0, searchTimer = 0, globalSearchTimer = 0, activePaperId = null, compareDifferences = false, viewSwitch = false;
  let favoriteDates = {};
  try { favoriteDates = JSON.parse(localStorage.getItem('inse-favorite-dates') || '{}') || {}; } catch {}
  try {
    const saved = JSON.parse(localStorage.getItem('inse-favorites') || '[]');
    if (Array.isArray(saved)) state.favorites = new Set(saved);
  } catch {}

  const storeFavorites = () => { try { localStorage.setItem('inse-favorites', JSON.stringify([...state.favorites])); } catch {} };
  const storeFavoriteDates = () => { try { localStorage.setItem('inse-favorite-dates', JSON.stringify(favoriteDates)); } catch {} };

  function toast(message) {
    const element = $('#toast');
    if (!element) return;
    element.textContent = message;
    element.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove('on'), 3000);
  }

  const getIssue = () => state.data?.issues?.[0];
  const paperById = id => state.data?.papers?.find(paper => paper.id === id);
  const displayTitle = paper => paper.titleZh || paper.title || '未命名论文';
  const sourceType = paper => paper.publicationType === 'preprint' ? '预印本 · 未同行评议' : '同行评议论文';
  const isSpace = paper => asArray(paper.topics).some(topic => topic === '空间微重力' || topic === '空间与地面对照');
  const issueOrdinal = (issue = getIssue()) => {
    if (!state.data?.issues?.length) return '01';
    const index = state.data.issues.findIndex(item => item.id === issue?.id);
    return num(Math.max(1, state.data.issues.length - index));
  };
  const latestRecommended = () => asArray(getIssue()?.recommended).map(paperById).filter(Boolean).slice(0, 2);
  const metricItems = paper => asArray(paper.metrics).map(metric => typeof metric === 'string' ? { label: '论文报告', value: metric, conditions: '测试条件见原文' } : metric);
  const sourceLinks = paper => {
    const links = asArray(paper.sources).map(source => typeof source === 'string' ? { label: '原始来源', url: source } : source).filter(source => source?.url);
    if (paper.preprintUrl && !links.some(source => source.url === paper.preprintUrl)) links.push({ label: '早期预印本（同一研究，未重复计数）', url: paper.preprintUrl });
    if (paper.doi && !links.some(source => source.url.includes(paper.doi))) links.push({ label: 'DOI: ' + paper.doi, url: 'https://doi.org/' + paper.doi });
    return links;
  };
  const link = (url, label, cls = '', size = 14) => `<a class="${cls}" href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external', size)}</a>`;

  function filterValues(key) { return String(state.filters[key] || '').split('|').filter(Boolean); }

  function filteredPapers() {
    if (!state.data) return [];
    const f = state.filters;
    const papers = state.data.papers.filter(paper => {
      const text = [paper.title, paper.titleZh, paper.question, paper.mechanism, paper.method, paper.journal, ...asArray(paper.materials), ...asArray(paper.topics), ...asArray(paper.tags)].join(' ').toLowerCase();
      if (f.q && !f.q.toLowerCase().trim().split(/\s+/).every(term => text.includes(term))) return false;
      if (filterValues('topic').length && !filterValues('topic').some(topic => asArray(paper.topics).includes(topic))) return false;
      if (filterValues('method').length && !filterValues('method').includes(paper.method)) return false;
      if (f.material && !asArray(paper.materials).includes(f.material)) return false;
      if (f.type && paper.publicationType !== f.type) return false;
      const date = dateISO(paper.date);
      if (f.from && date < f.from) return false;
      if (f.to && date > f.to) return false;
      if (f.period === 'current' && (date < dateISO(getIssue()?.start) || date > dateISO(getIssue()?.end))) return false;
      if (/^\d{4}$/.test(f.period) && !date.startsWith(f.period)) return false;
      if (f.period === 'recent') {
        const threshold = new Date(dateISO(state.data.meta.updatedAt) + 'T00:00:00Z');
        threshold.setUTCFullYear(threshold.getUTCFullYear() - 2);
        if (date < threshold.toISOString().slice(0, 10)) return false;
      }
      return true;
    });
    return papers.sort(f.sort === 'oldest' ? (a, b) => String(a.date).localeCompare(String(b.date)) : f.sort === 'title' ? (a, b) => displayTitle(a).localeCompare(displayTitle(b), 'zh') : (a, b) => String(b.date).localeCompare(String(a.date)));
  }

  function buildURL() {
    const query = new URLSearchParams();
    if (state.view !== 'overview') query.set('view', state.view);
    if (state.view === 'library') {
      for (const [key, value] of Object.entries(state.filters)) if (value && !(key === 'sort' && value === 'newest')) query.set(key, value);
    }
    return location.pathname + (query.size ? '?' + query.toString() : '');
  }
  function syncURL(mode = 'replace') {
    const url = buildURL();
    if (mode === 'push') history.pushState(null, '', url);
    else history.replaceState(null, '', url);
  }

  function evidenceBadge(kind, label = '') {
    const labels = { measured: '实测结果', author: '作者解释与模型推断', editor: '编辑综合', unverified: '待核实' };
    return `<span class="evl"><span class="ev ${kind}" aria-hidden="true"></span><span>${esc(label || labels[kind])}</span></span>`;
  }
  function metricEvidence(paper, metric) {
    const explicit = metric.evidenceType || metric.evidence;
    if (['measured', 'author', 'editor', 'unverified'].includes(explicit)) return explicit;
    if (/THz|模型|Drude|拟合|本征|DFT|第一性原理|计算/i.test(metric.label || '')) return 'author';
    if (/^未|^暂无|^不提供/.test(metric.value || '')) return 'unverified';
    if (/摘要报告/.test(metric.value || '') && /未核实/.test(metric.value || '')) return 'unverified';
    return 'measured';
  }
  function splitMetric(value) {
    const match = String(value).match(/^([≈<>≤≥~约超过不低于不超过\s]*\d[\d.\s,×→–—:+/·\-⁰¹²³⁴⁵⁶⁷⁸⁹]*)(.*)$/u);
    if (!match) return null;
    const head = match[1].trim(), tail = match[2].trim();
    return head.length <= 13 && tail.length <= 24 && !/约/.test(tail) ? [head, tail] : null;
  }
  function metricMarkup(paper, metric, cls = 'mt') {
    const kind = metricEvidence(paper, metric);
    const value = textValue(metric.value);
    const split = splitMetric(value);
    return `<div class="${cls}"><div class="lbl">${evidenceBadge(kind)}<span class="mono g">${esc(metric.label)}</span></div>${split ? `<p class="val"><span class="num">${esc(split[0])}</span><span class="unit">${esc(split[1])}</span></p>` : `<p class="val long">${esc(value)}</p>`}<p class="cond">${esc(metric.conditions || '测试条件未完整核实，请核查原文。')}</p></div>`;
  }

  function toggleFavorite(id) {
    const paper = paperById(id);
    if (!paper) return;
    if (state.favorites.has(id)) { state.favorites.delete(id); delete favoriteDates[id]; }
    else { state.favorites.add(id); favoriteDates[id] = new Date().toISOString(); }
    storeFavorites(); storeFavoriteDates();
    refreshFavoriteUI();
    toast(state.favorites.has(id) ? '已加入收藏。' : '已取消收藏。');
  }
  function refreshFavoriteUI() {
    updateCounts();
    $$('[data-favorite]').forEach(button => {
      const id = button.dataset.favorite;
      const active = state.favorites.has(id);
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', (active ? '取消收藏' : '收藏') + '：' + displayTitle(paperById(id) || {}));
      if (button.classList.contains('saved') || button.classList.contains('lib-fav') || button.classList.contains('paper-fav')) button.innerHTML = icon(active ? 'bookmarkf' : 'bookmark', 16);
    });
    if (state.view === 'favorites') render();
  }
  function toggleCompare(id, checkbox) {
    if (!paperById(id)) return;
    if (state.compare.has(id)) state.compare.delete(id);
    else if (state.compare.size < 3) state.compare.add(id);
    else { if (checkbox) checkbox.checked = false; toast('最多同时对比 3 篇论文。'); syncCompareUI(); return; }
    renderTray();
  }
  function syncCompareUI() {
    $$('[data-compare]').forEach(input => {
      const id = input.dataset.compare;
      const selected = state.compare.has(id);
      input.checked = selected;
      input.setAttribute('aria-label', (selected ? '移出对比：' : '加入对比：') + displayTitle(paperById(id) || {}));
      const label = input.closest('.cmp');
      label?.classList.toggle('on', selected);
      const copy = label?.querySelector('.cmp-copy');
      if (copy) copy.textContent = selected ? '已加入对比' : '加入对比';
    });
    $$('[data-card-id]').forEach(card => card.classList.toggle('selected', state.compare.has(card.dataset.cardId)));
    $$('.cmp-count').forEach(element => { element.textContent = state.compare.size + ' / 3'; });
  }
  function renderTray() {
    const tray = $('#compareTray');
    if (!tray) return;
    const papers = [...state.compare].map(paperById).filter(Boolean);
    tray.hidden = !papers.length;
    tray.innerHTML = `<span class="mono dk">对比 <b class="num">${papers.length}</b> / 3</span><div class="slot">${papers.map(paper => `<button type="button" data-remove-compare="${esc(paper.id)}" aria-label="移除对比：${esc(displayTitle(paper))}"><span>${esc(displayTitle(paper))}</span>${icon('close', 12)}</button>`).join('')}${papers.length < 3 ? `<span class="e">+ 再选 ${3 - papers.length} 篇</span>` : ''}</div><button class="tray-clear" id="clearCompare" type="button">清空</button><button class="btn red sm" id="openCompare" type="button"${papers.length < 2 ? ' disabled' : ''}>开始对比 ${icon('arrow', 16)}</button>`;
    document.body.classList.toggle('has-compare', !!papers.length);
    syncCompareUI();
  }

  function updateCounts() {
    if (!state.data) return;
    const count = $('#favoriteCount');
    if (count) { count.textContent = state.favorites.size; count.hidden = !state.favorites.size; }
    $$('[data-count="favorites"]').forEach(el => { el.textContent = num(state.favorites.size); });
    const updated = $('#updatedAt');
    if (updated) updated.textContent = '文献更新至 ' + dateText(state.data.meta.updatedAt);
    const sync = $('#syncStatus');
    if (sync) sync.textContent = '收藏保存在本设备';
  }

  function saveDownload(content, mime, name) {
    const url = URL.createObjectURL(new Blob([content], { type: mime + ';charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = name; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function getExportPapers(favs = false) {
    if (!state.data) { toast('文献尚未载入，请稍后再导出。'); return []; }
    if (favs || state.view === 'favorites') return state.data.papers.filter(paper => state.favorites.has(paper.id));
    if (state.view === 'reading') return latestRecommended();
    if (state.view === 'archive' || state.view === 'about') return state.data.papers;
    return filteredPapers();
  }
  function download(format = 'json', favs = false) {
    const papers = getExportPapers(favs);
    if (!papers.length) { toast('当前没有可以导出的论文。'); return; }
    let content, mime, extension;
    if (format === 'bibtex') {
      const clean = value => String(value || '').replace(/[{}\\]/g, ' ').replace(/\s+/g, ' ');
      content = '% 仅导出已核实的题名、来源、日期与 DOI；缺失作者等字段不补写。\n\n' + papers.map(paper => `@${paper.publicationType === 'preprint' ? 'misc' : 'article'}{${paper.id},\n  title = {${clean(paper.title)}},\n  ${paper.publicationType === 'preprint' ? 'howpublished' : 'journal'} = {${clean(paper.journal)}},\n  year = {${String(paper.date || '').slice(0, 4)}},\n${paper.doi ? '  doi = {' + clean(paper.doi) + '},\n' : ''}  url = {${clean(paper.url)}},\n  note = {Curated record. Author metadata not yet verified.}\n}`).join('\n\n');
      mime = 'application/x-bibtex'; extension = 'bib';
    } else {
      content = JSON.stringify({ exportedAt: new Date().toISOString(), scope: 'InSe 薄片生长研究 · 当前结果', note: '原始论文为准；缺失内容未补造。', papers }, null, 2);
      mime = 'application/json'; extension = 'json';
    }
    saveDownload(content, mime, `InSe-${favs ? 'favorites' : 'papers'}-${new Date().toISOString().slice(0, 10)}.${extension}`);
    toast(`已导出 ${papers.length} 篇${format === 'bibtex' ? '，未核实作者字段留空' : ''}。`);
  }
  function exportMenu(button) {
    const existing = $('#exportMenu');
    if (existing?.previousElementSibling === button) { existing.remove(); return; }
    existing?.remove();
    let wrap = button.parentElement;
    if (!wrap.classList.contains('export-wrap')) {
      wrap = document.createElement('div'); wrap.className = 'export-wrap';
      button.replaceWith(wrap); wrap.append(button);
    }
    wrap.insertAdjacentHTML('beforeend', '<div class="export-menu" id="exportMenu"><button type="button" data-export="json">JSON · 完整研究卡片</button><button type="button" data-export="bibtex">BibTeX · 引用基本信息</button></div>');
    wrap.querySelector('[data-export]')?.focus({ preventScroll: true });
  }
  async function copyText(text, message = '已复制。') {
    try { await navigator.clipboard.writeText(text); toast(message); }
    catch { toast('复制未完成，请使用原始来源链接手动复制。'); }
  }
  function exportComparison() {
    const papers = [...state.compare].map(paperById).filter(Boolean);
    const rows = [['比较维度', ...papers.map(displayTitle)]];
    comparisonGroupDefinitions().forEach(([group, items]) => items.forEach(([label, formatter]) => rows.push([group + ' / ' + label, ...papers.map(formatter)])));
    rows.push(['性能数据与测试条件', ...papers.map(paper => metricItems(paper).map(metric => metric.label + '：' + textValue(metric.value) + '；' + (metric.conditions || '条件未完整核实')).join('\n'))]);
    const csv = '\uFEFF' + rows.map(row => row.map(cell => '"' + String(cell ?? '').replaceAll('"', '""') + '"').join(',')).join('\r\n');
    saveDownload(csv, 'text/csv', 'InSe-comparison.csv');
    toast('已导出对比表，保留研究条件与局限。');
  }

  function showDialog(dialog) {
    if (!dialog.open) dialog.showModal();
    document.body.classList.add('dialog-open');
  }
  function closeDialog(dialog) {
    if (dialog?.open) dialog.close();
    if (!$('dialog[open]')) document.body.classList.remove('dialog-open');
  }
  function setMenu(open) {
    const menu = $('#menuDialog');
    const button = $('#menuToggle');
    if (!menu) return;
    if (open && state.data && !menu.open) {
      renderMenu();
      showDialog(menu);
      button?.setAttribute('aria-expanded', 'true');
      initReveal(menu);
      hydratePhotos(menu);
    } else if (!open && menu.open) {
      closeDialog(menu);
      button?.setAttribute('aria-expanded', 'false');
    }
  }

  const HERO_SIZES = '(max-width: 1100px) 100vw, (min-width: 1800px) 1280px, 1024px';
  function photo(name, options = {}) {
    const meta = window.INSE_PHOTOS?.[name];
    if (!meta) return '';
    const focal = (options.focal || meta.focal || [50, 50]).map(Number);
    const focalText = focal.join(' ');
    const sizes = options.sizes || (options.hero ? HERO_SIZES : '(max-width: 767px) calc(100vw - 32px), 640px');
    const set = extension => meta.widths.map(width => `./photos/${name}-${width}.${extension} ${width}w`).join(', ');
    const scrim = options.scrim ? ' scrim-' + options.scrim : '';
    const extra = ' ' + (options.cls || (options.hero ? 'ph-hero' : '')).trim();
    const alt = options.alt === true ? meta.alt : (options.alt || '');
    const priority = options.hero ? 'loading="eager" fetchpriority="high"' : options.eager ? 'loading="eager"' : 'loading="lazy"';
    const avif = meta.avif === false ? '' : `<source type="image/avif" srcset="${set('avif')}" sizes="${sizes}">`;
    return `<figure class="ph${scrim}${extra.trim() ? extra : ''}" data-photo="${name}" data-focal="${focalText}">
      <picture>${avif}<source type="image/webp" srcset="${set('webp')}" sizes="${sizes}">
      <img src="./photos/${name}-640.webp" srcset="${set('webp')}" sizes="${sizes}" width="${meta.w}" height="${meta.h}" alt="${esc(alt)}" style="object-position:${focalText.replace(' ', '% ')}%" ${priority} decoding="async"></picture>
    </figure>`;
  }
  function paperPhoto(paper, options = {}) { return photo(window.INSE_photoFor(paper), options); }
  function issuePhoto(issue, options = {}) {
    const first = paperById(asArray(issue?.recommended)[0]);
    return first ? paperPhoto(first, options) : photo('cryo-wiring', options);
  }
  function hydratePhotos(root = document) { window.INSEVisual?.photos(root); }
  function initReveal(root = document) { window.INSEVisual?.reveal(root, state.view); }
  function refreshNavTheme() { window.INSEVisual?.nav(); }

  const TOPIC_CATS = [['气相生长', '气相生长'], ['晶体结构', '晶体结构'], ['缺陷与表征', '缺陷'], ['空间与地面', '空间微重力']];
  const editorialTopics = [
    ['cleanroom-fab', '气相生长', '气相生长', '前驱体化学、生长温度与相选择'],
    ['die-8086', '晶体结构', '晶体结构', '层间堆垛、相变与对称性'],
    ['asml-wafer-map-graphic', '缺陷与表征', '缺陷', '缺陷演化、谱学与原子尺度表征'],
    ['dilution-chandelier', '空间与地面', '空间微重力', '空间微重力与地面制造对照']
  ];

  function statusChip(issue) {
    if (!issue) return '';
    if (issue.status === 'progress') return `<span class="chip"><span class="led"><i aria-hidden="true"></i></span>本期新增 ${asArray(issue.newPaperIds).length} 篇</span>`;
    if (issue.status === 'pending-review') return `<span class="chip">${evidenceBadge('unverified', '线索待核查 · 不作进展判断')}</span>`;
    if (issue.status === 'search-limited') return `<span class="chip">${evidenceBadge('unverified', '检索受限 · 暂不判断')}</span>`;
    return `<span class="chip">${evidenceBadge('unverified', '本期无新增原始研究')}</span>`;
  }
  function issueBrief(issue) {
    const added = asArray(issue?.newPaperIds).length;
    const picks = asArray(issue?.recommended).length;
    if (issue?.status === 'progress' && added > 0) return `本期新增 ${added} 篇经核查论文，精选 ${picks} 篇重点文献。`;
    if (issue?.status === 'pending-review') return `自动索引发现待核线索，本期不作实质性进展判断；精选 ${picks} 篇往期文献。`;
    if (issue?.status === 'search-limited') return `本次检索覆盖不完整，暂不判断是否取得进展；精选 ${picks} 篇往期文献。`;
    return `本期已核查来源范围内无新增原始研究，精选 ${picks} 篇往期文献。`;
  }
  function hero(kind, image, crumb, lines, lead = '', actions = '', focal = [50, 55]) {
    return `<section class="hero inner" data-nav="dk">
      ${photo(image, { hero: true, scrim: 'b', alt: true, focal, sizes: HERO_SIZES })}
      <div class="hero-copy">
        <p class="crumb mono" data-reveal>研究追踪 <span>/</span> <b>${esc(crumb)}</b></p>
        <h1 class="display lines">${lines.map((line, index) => `<span class="ln"><span>${esc(line)}${index === lines.length - 1 ? '<span class="reddot" aria-hidden="true"></span>' : ''}</span></span>`).join('')}</h1>
        ${lead ? `<p class="lead" data-reveal style="--i:3">${lead}</p>` : ''}
        ${actions ? `<div class="hero-actions" data-reveal style="--i:4">${actions}</div>` : ''}
      </div>
    </section>`;
  }
  function phead(crumb, title, lead = '', right = '') {
    return `<header class="phead"><div class="top"><div>
      <p class="crumb mono" data-reveal>研究追踪 <span>/</span> <b>${esc(crumb)}</b></p>
      <h1 class="display h1" data-reveal style="--i:1">${esc(title)}<span class="reddot" aria-hidden="true"></span></h1>
      ${lead ? `<p class="lead" data-reveal style="--i:2">${lead}</p>` : ''}
      </div>${right ? `<div class="count" data-reveal style="--i:2">${right}</div>` : ''}</div></header>`;
  }
  function sechead(title, trailing = '') {
    return `<div class="sechead" data-reveal><h2 class="display h2">${title}</h2>${trailing || ''}</div>`;
  }
  function tags(paper, limit = 3) { return asArray(paper.topics).slice(0, limit).map(topic => `<span class="chip">${esc(topic)}</span>`).join(''); }
  function paperChips(paper) {
    return `<span class="chip m glass${paper.publicationType === 'preprint' ? ' preprint' : ''}">${sourceType(paper)}</span>${isSpace(paper) ? '<span class="chip m glass">空间 / 地面对照</span>' : ''}`;
  }
  function catalogYearOptions(papers) {
    const counts = new Map();
    for (const paper of papers) {
      const year = dateISO(paper.date).slice(0, 4);
      if (/^\d{4}$/.test(year)) counts.set(year, (counts.get(year) || 0) + 1);
    }
    const years = [...counts.keys()].sort();
    return { counts, years, label: years.length > 1 ? years[0] + '—' + years.at(-1) : years[0] || '' };
  }

  function shortMethod(paper) {
    const method = String(paper.method || '').trim();
    if (method.includes('AFM 纳米划刻')) return 'AFM 振动划刻';
    if (method.includes('AFM 摩擦处理')) return '剥离＋AFM 摩擦';
    if (method.startsWith('局域紫外氧化')) return '局域 UV 氧化';
    if (method.includes('剥离') && method.includes('瞬态反射')) return '剥离＋瞬态反射';
    if (method.startsWith('分子束外延')) return 'MBE';
    if (method === 'Bridgman 块体生长＋机械剥离') return 'Bridgman＋剥离';
    if (method.includes('限域') && method.includes('CVD')) return '限域 CVD';
    if (method.includes('ADF-STEM')) return '剥离＋ADF-STEM';
    if (method.includes('剥离') && method.includes('激光处理')) return '剥离＋激光处理';
    if (method.startsWith('温度梯度块体生长')) return '温度梯度块体生长';
    return method || '方法未核实';
  }
  function rowList(papers) {
    return papers.map(paper => `<button class="row" type="button" data-paper="${esc(paper.id)}" data-photo="${window.INSE_photoFor(paper)}" data-topics="${esc(asArray(paper.topics).join('|'))}">
      <time class="mono g" datetime="${esc(dateISO(paper.date))}">${dateText(paper.date)}</time>
      <span class="t">${esc(displayTitle(paper))}<span class="en" lang="en">${esc(paper.title)}</span></span>
      <span class="journal">${esc(paper.journal)}</span>
      <span class="row-tag"><span class="chip">${esc(shortMethod(paper))}</span></span>${icon('arrow', 18)}
    </button>`).join('');
  }
  function sortedPapers() {
    return state.data.papers.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }
  function overviewFeedRows() {
    const base = sortedPapers();
    const list = state.overviewFeedTopic ? base.filter(paper => asArray(paper.topics).includes(state.overviewFeedTopic)) : base;
    return rowList(list.slice(0, 5));
  }
  function renderOverviewFeed() {
    const target = $('#overviewFeed');
    if (!target) return;
    target.innerHTML = overviewFeedRows();
    $$('.overview-literature [data-feed]').forEach(button => button.classList.toggle('on', (button.dataset.feed || '') === state.overviewFeedTopic));
    hydrateIcons(target);
    initReveal(target);
  }

  function topicCollection() {
    const papers = state.data.papers;
    return `<section class="sec overview-topics">
      ${sechead('研究主题', `<button class="link" type="button" data-view="library">全部 ${papers.length} 篇 ${icon('arrow', 16)}</button>`)}
      <div class="topics" data-stagger>${editorialTopics.map(([image, title, topic, copy]) => {
        const count = papers.filter(paper => asArray(paper.topics).includes(topic)).length;
        return `<article class="topic">
          <button class="topic-btn" type="button" data-category="${esc(topic)}" aria-label="查看${title}论文">
            <span class="topic-media tile">${photo(image, { sizes: '(max-width:767px) 50vw, (max-width:1023px) 50vw, 25vw' })}</span>
            <span class="topic-copy"><span class="topic-top"><span class="h4">${title}</span><span class="num">${num(count)}</span></span><span class="small">${copy}</span></span>
          </button>
        </article>`;
      }).join('')}</div>
    </section>`;
  }

  function readingCard(paper, index, full = false) {
    if (full) {
      const guide = asArray(paper.readingGuide);
      return `<section class="rd-feature"><article class="tile rd-art pcard on-photo rv-photo" data-reveal>
        ${paperPhoto(paper, { scrim: 'tb', sizes: '(max-width:1100px) calc(100vw - 32px), 58vw' })}
        <div class="lab"><span class="chip m glass">精读 ${num(index + 1)}</span><span class="chip m glass">${esc(paper.journal)} · ${dateText(paper.date)}</span></div>
        <div class="foot"><span class="num" aria-hidden="true">${num(index + 1)}</span><button class="go" type="button" data-paper="${esc(paper.id)}" aria-label="打开研究卡片">${icon('arrow', 18)}</button></div>
      </article>
      <div class="rd-body" data-stagger>
        <div class="tags">${tags(paper, 4)}</div>
        <div><h2>${esc(displayTitle(paper))}</h2><p class="en" lang="en">${esc(paper.title)}</p></div>
        <div class="why">${evidenceBadge('editor', '推荐理由')}<p class="body" style="margin-top:8px">${esc(paper.readingReason || '结合实验设计与证据边界阅读。')}</p></div>
        <div class="route"><p class="mono g" style="margin-bottom:14px">阅读路线 · ${guide.length} 步</p>
          ${guide.map((step, stepIndex) => `<div class="step"><span class="n">${stepIndex + 1}</span><p class="body">${esc(textValue(step))}</p></div>`).join('')}</div>
        <div class="mrow">${metricItems(paper).slice(0, 3).map(metric => metricMarkup(paper, metric, '')).join('')}</div>
        <div class="actions"><button class="btn pri" type="button" data-paper="${esc(paper.id)}">打开阅读卡片 ${icon('arrow', 18)}</button><a class="btn out" href="${esc(safeUrl(paper.url || 'https://doi.org/' + paper.doi))}" target="_blank" rel="noopener noreferrer">原文</a></div>
      </div></section>`;
    }
    const metric = metricItems(paper)[0];
    const split = metric ? splitMetric(textValue(metric.value)) : null;
    return `<article class="feat-card"><button class="feat-btn" type="button" data-paper="${esc(paper.id)}">
      <span class="feat-media tile">${paperPhoto(paper, { sizes: '(max-width:900px) calc(100vw - 32px), 50vw' })}</span>
      <span class="feat-copy">
        <span class="feat-meta mono g3">${num(index + 1)} · ${esc(paper.journal)} · ${dateText(paper.date)}</span>
        <span class="feat-heading"><span class="h3">${esc(displayTitle(paper))}</span><span class="feat-go">${icon('arrow', 18)}</span></span>
        <span class="feat-why small">${esc(paper.readingReason || '结合实验设计与证据边界阅读。')}</span>
        ${metric ? `<span class="feat-metric">${evidenceBadge(metricEvidence(paper, metric))}<span class="mono">${esc(metric.label)}</span>${split ? `<span class="feat-val"><b class="num">${esc(split[0])}</b><span class="unit">${esc(split[1])}</span></span>` : `<span class="feat-val long">${esc(textValue(metric.value))}</span>`}</span>` : ''}
      </span>
    </button></article>`;
  }
  function readingPreview() {
    const papers = latestRecommended();
    if (!papers.length) return '';
    return `<section class="sec overview-reading">
      ${sechead('重点论文', `<button class="link" type="button" data-view="reading">本期 ${papers.length} 篇 · 往期回顾 ${icon('arrow', 16)}</button>`)}
      <div class="feat" data-stagger>${papers.map((paper, index) => readingCard(paper, index, false)).join('')}</div>
    </section>`;
  }

  function homeHero() {
    const papers = state.data.papers;
    const issue = getIssue() || {};
    return `<section class="hero home" data-nav="dk">
      <div class="hero-bg" aria-hidden="true">${photo('euv-cleanroom', { cls: 'hero-photo', focal: [50, 50], hero: true, sizes: HERO_SIZES })}</div>
      <div class="hero-inner">
        <div class="hero-copy">
          <p class="hero-kicker mono" data-reveal><span>第 ${issueOrdinal(issue)} 期</span><span>文献更新至 ${dateText(state.data.meta.updatedAt)}</span></p>
          <h1 class="hero-title lines"><span class="ln"><span>InSe 薄片生长研究</span></span></h1>
          <p class="hero-lead" data-reveal style="--i:2">收录 ${papers.length} 篇经核查文献，覆盖气相生长、晶体结构、缺陷表征与空间制造。</p>
          <div class="hero-actions" data-reveal style="--i:3"><button class="btn hero-cta" type="button" data-view="library">浏览论文库 ${icon('arrow', 16)}</button></div>
        </div>
      </div>
    </section>`;
  }

  function researchBand() {
    const evidence = [
      ['measured', '实测结果', '实验读数、图谱或器件结果，保留单位与测试条件。'],
      ['author', '作者解释与模型推断', '作者提出的机制、拟合或计算结果，不等同于直接观测。'],
      ['editor', '编辑综合', '跨研究的比较与阅读提示，不替代原文结论。'],
      ['unverified', '待核实', '来源未提供或尚未读全，明确保留证据缺口。']
    ];
    return `<section class="band dark" data-nav="dk">${sechead('证据类型')}
      <div class="evgrid" data-stagger>${evidence.map(([kind, title, copy]) => `<div><span class="ev ${kind}" aria-hidden="true"></span><h3>${title}</h3><p class="small">${copy}</p></div>`).join('')}</div>
    </section>`;
  }

  function overview() {
    const issue = getIssue() || {};
    const papers = state.data.papers;
    const recommended = latestRecommended();
    const years = papers.map(paper => Number(String(paper.date).slice(0, 4))).filter(Boolean);
    const stats = [
      ['收录论文', num(papers.length), true],
      ['本期精选', num(recommended.length), true],
      ['覆盖年份', `${years.length ? Math.min(...years) : '—'}<small>→</small>${years.length ? Math.max(...years) : ''}`, false]
    ];
    const feedTopics = ['', '气相生长', '晶体结构', '缺陷', '空间微重力'];
    return `<div class="view view-overview" data-view="overview">
      ${homeHero()}
      <section class="issue-sheet"><div class="issue-wrap">
        <div class="issue-no" data-reveal><p class="mono g3">最新一期</p><div class="num" data-count>${issueOrdinal(issue)}</div><p class="mono g3">文献更新至 ${dateText(state.data.meta.updatedAt)}</p></div>
        <div class="issue-main">
          <div class="issue-top" data-stagger>
            <div class="issue-status">${statusChip(issue)}</div>
            <h2 class="display issue-title">${esc(String(issue.title || '研究简报').replace('InSe 研究动态', '研究简报'))}</h2>
            <p class="lead issue-lead">${esc(issueBrief(issue))}</p>
          </div>
          <div class="issue-actions" data-reveal><button class="btn pri" type="button" data-view="archive">查看本期记录 ${icon('arrow', 18)}</button></div>
          <div class="issue-figures" data-stagger aria-label="论文库统计">${stats.map(([label, value, animate]) => `<div><div class="num"${animate ? ' data-count' : ''}>${value}</div><p class="mono g3">${label}</p></div>`).join('')}</div>
        </div>
      </div></section>
      ${topicCollection()}
      ${readingPreview()}
      <section class="sec overview-literature"><div class="feed">
        ${sechead('文献索引', `<div class="ed-tags">${feedTopics.map(topic => `<button class="chip${state.overviewFeedTopic === topic ? ' on' : ''}" type="button" data-feed="${esc(topic)}">${topic || '全部'}</button>`).join('')}</div>`)}
        <div class="rows" id="overviewFeed" data-stagger>${overviewFeedRows()}</div>
        <div class="feed-all"><button class="btn out" type="button" data-view="library">浏览全部 ${papers.length} 篇 ${icon('arrow', 16)}</button></div>
      </div></section>
      <section class="signals" id="new-papers" tabindex="-1"><div class="signals-in">
        <div class="signals-copy" data-reveal><h2 class="display h2">待核查文献</h2><p class="small">每周五自动检索 Crossref 与 arXiv；候选文献尚未完成全文核查。</p><p class="mono g3" data-candidate-meta>正在读取自动检索结果…</p></div>
        <div class="rows signal-rows" data-candidate-feed data-stagger aria-live="polite" aria-busy="true"><p class="small">正在读取自动检索结果…</p></div>
      </div></section>
      ${researchBand()}
    </div>`;
  }

  function librarySpec(papers) {
    const total = papers.length;
    const yearData = catalogYearOptions(papers);
    return `<section class="lib-spec" aria-labelledby="libSpecTitle">
      <div class="ls-head">
        <div class="ls-title"><p class="ls-kicker mono g3" data-reveal>研究追踪 <span>/</span> 论文库</p>
          <h1 id="libSpecTitle" class="display ls-h1" data-reveal>论文库<span class="reddot" aria-hidden="true"></span></h1>
          <p class="ls-lead" data-reveal style="--i:2">InSe 薄片的气相生长、晶体结构与缺陷研究，按主题与方法索引。</p></div>
        <div class="ls-count" data-reveal style="--i:2"><div class="num" data-count>${total}</div><p class="mono g3">篇已核查<br>${esc(yearData.label)}</p></div>
      </div>
      <div class="ls-arc" data-reveal style="--i:2">${photo('wafer-lens-macro', { focal: [50, 50], eager: true, sizes: '(max-width:767px) calc(100vw - 32px), (max-width:1408px) calc(100vw - 128px), 1280px' })}</div>
    </section>`;
  }

  function paperCard(paper) {
    const id = esc(paper.id);
    const title = esc(displayTitle(paper));
    const selected = state.compare.has(paper.id);
    const favorite = state.favorites.has(paper.id);
    const metric = metricItems(paper)[0];
    const split = metric ? splitMetric(textValue(metric.value)) : null;
    const theme = window.INSE_paperTheme(paper);
    return `<article class="lib-card${selected ? ' selected' : ''}" data-card="${id}" data-card-id="${id}" data-theme="${theme.key}" data-topics="${esc(asArray(paper.topics).join('|'))}">
      <button class="lib-hit" type="button" data-paper="${id}" aria-label="打开研究卡片：${title}">
        <span class="thumb">${paperPhoto(paper, { sizes: '(max-width:767px) calc(100vw - 32px), (max-width:1100px) 50vw, 33vw' })}${paper.publicationType === 'preprint' ? '<span class="lib-kind">预印本 · 未同行评议</span>' : ''}</span>
        <span class="bd">
          <span class="lib-meta mono g3"><span class="lib-journal" title="${esc(paper.journal)}">${esc(paper.journal)}</span><time datetime="${esc(dateISO(paper.date))}">${dateText(paper.date)}</time></span>
          <span class="lib-title">${title}</span>
          <span class="en" lang="en">${esc(paper.title)}</span>
          <span class="lib-topics">${asArray(paper.topics).slice(0, 2).map(topic => `<span>${esc(topic)}</span>`).join('')}</span>
          ${metric ? `<span class="lib-measure${split ? '' : ' long'}"><span class="lib-mlabel">${evidenceBadge(metricEvidence(paper, metric))}<span>${esc(metric.label)}</span></span>${split ? `<span class="lib-mval"><b class="num">${esc(split[0])}</b><span class="unit">${esc(split[1])}</span></span>` : `<span class="lib-fact">${esc(textValue(metric.value))}</span>`}</span>` : ''}
        </span>
      </button>
      <button class="lib-fav bm favorite-button${favorite ? ' active' : ''}" type="button" data-favorite="${id}" aria-pressed="${favorite}" aria-label="${favorite ? '取消收藏' : '收藏'}：${title}">${icon(favorite ? 'bookmarkf' : 'bookmark', 16)}</button>
      <div class="ft"><label class="cmp${selected ? ' on' : ''}"><input type="checkbox" data-compare="${id}"${selected ? ' checked' : ''} aria-label="${selected ? '移出对比' : '加入对比'}：${title}"><span class="bx">${icon('check', 12)}</span><span class="cmp-copy">${selected ? '已加入对比' : '加入对比'}</span></label><button class="link" type="button" data-paper="${id}">研究卡片 ${icon('arrow', 16)}</button></div>
    </article>`;
  }

  function library() {
    const papers = state.data.papers;
    const showing = filteredPapers();
    const f = state.filters;
    const cats = [['全部', '', papers.length], ...TOPIC_CATS.map(([label, raw]) => [label, raw, papers.filter(paper => asArray(paper.topics).includes(raw)).length])];
    return `<div class="view view-library">
      ${librarySpec(papers)}
      <section class="lib-browse">
        <div class="lib-searchrow" data-reveal>
          <form class="sbar" id="librarySearchForm" role="search"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
            <input id="keywordSearch" type="search" aria-label="检索论文关键词" placeholder="检索标题、机制或研究问题…" value="${esc(f.q)}"><span class="kbd">/</span><button class="btn pri sm" type="submit">搜索</button>
          </form>
          <div class="lib-sum" id="resultCount"><span class="num">${num(showing.length)}</span><span class="small">篇 / 共 ${papers.length} 篇</span></div>
        </div>
        <nav class="lib-tabs ls-cats" data-reveal aria-label="研究主题">${cats.map(([label, raw, count]) => `<button type="button" class="${f.topic === raw ? 'on' : ''}" aria-pressed="${f.topic === raw}" data-topic="${esc(raw)}">${label}<em class="mono">${num(count)}</em></button>`).join('')}</nav>
        <div class="cards${showing.length ? '' : ' cards-empty'}" id="paperResults" data-stagger>${showing.length ? showing.map(paperCard).join('') : empty('试试减少筛选条件，或重新检索关键词。', '没有匹配的研究', 'library')}</div>
        <div class="note"><span class="ev unverified" aria-hidden="true"></span><p class="small">数值须连同测试条件阅读；预印本未经同行评议。详情页保留数据边界、来源与局限。</p></div>
      </section>
    </div>`;
  }

  function renderResults() {
    if (state.view !== 'library' || !state.data) return;
    const target = $('#paperResults');
    if (!target) return;
    const papers = filteredPapers();
    target.className = 'cards' + (papers.length ? '' : ' cards-empty');
    target.innerHTML = papers.length ? papers.map(paperCard).join('') : empty('试试减少筛选条件，或重新检索关键词。', '没有匹配的研究', 'library');
    const summary = $('#resultCount');
    if (summary) summary.innerHTML = `<span class="num">${num(papers.length)}</span><span class="small">篇 / 共 ${state.data.papers.length} 篇</span>`;
    $$('.ls-cats [data-topic]').forEach(button => {
      const on = (button.dataset.topic || '') === (state.filters.topic || '');
      button.classList.toggle('on', on); button.setAttribute('aria-pressed', String(on));
    });
    hydrateIcons(target);
    hydratePhotos(target);
    initReveal(target);
    renderTray();
    syncURL('replace');
  }
  function setFilter(key, value) {
    state.filters[key] = value;
    if (key === 'period' && value !== 'custom') { state.filters.from = ''; state.filters.to = ''; }
    if (state.view === 'library') renderResults();
  }
  function resetFilters() {
    clearTimeout(searchTimer);
    state.filters = { q: '', topic: '', method: '', material: '', type: '', period: '', from: '', to: '', sort: 'newest' };
    const input = $('#keywordSearch');
    if (input) input.value = '';
    if (state.view === 'library') renderResults(); else syncURL('replace');
  }

  function empty(copy, title = '没有找到论文', view = 'library') {
    const saved = state.view === 'favorites';
    return `<section class="empty" data-reveal>
      <div class="l">
        <div class="num" aria-hidden="true">00</div>
        <div><h2 class="display h3">${esc(title)}</h2><p class="lead" style="margin-top:10px">${esc(copy)}</p></div>
        <div class="actions" style="margin-top:24px">${saved
          ? `<button class="btn pri" type="button" data-view="library">浏览论文库 ${icon('arrow', 18)}</button><button class="btn out" type="button" data-view="reading">查看值得精读</button>`
          : `<button class="btn pri" type="button" data-action="reset">清除筛选 ${icon('arrow', 18)}</button><button class="btn out" type="button" data-view="${esc(view)}">全部论文</button>`}</div>
      </div>
      <div class="pic">${photo(saved ? 'cryo-wiring' : 'lithography-cleanroom', { sizes: '(max-width:767px) calc(100vw - 32px), 640px' })}<span class="cap mono">InSe Observatory</span></div>
    </section>`;
  }

  function comparisonGroupDefinitions() {
    return [
      ['基本信息', [
        ['发表与版本', paper => [paper.journal, dateText(paper.date), sourceType(paper)].filter(Boolean).join(' / ')],
        ['材料与制备', paper => `${asArray(paper.materials).join(' / ') || '未核实'} / ${paper.method || '方法未核实'}`],
        ['研究问题', paper => textValue(paper.question)]
      ]],
      ['生长与实验', [
        ['实验设计', paper => textValue(paper.design)],
        ['可复现实验方法', paper => textValue(paper.reproducibility)]
      ]],
      ['性能与物理机制', [
        ['关键物理机制', paper => textValue(paper.mechanism)]
      ]],
      ['证据与局限', [
        ['局限性', paper => textValue(paper.limitations)],
        ['与既有研究差异', paper => textValue(paper.difference)],
        ['来源核查深度', paper => textValue(paper.sourceAccess)]
      ]]
    ];
  }

  function showComparison() {
    const papers = [...state.compare].map(paperById).filter(Boolean);
    if (papers.length < 2) {
      toast('至少选择两篇论文后开始对比。');
      return;
    }
    const dialog = $('#compareDialog');
    const sheet = $('#compareDialogContent');
    const alreadyOpen = dialog.open;
    const previousTop = sheet.scrollTop;
    const previousFocusId = document.activeElement?.id || '';

    const metricCell = paper => {
      const items = metricItems(paper);
      if (!items.length) return '<span style="color:var(--g3)">—</span>';
      return items.map(metric => {
        const split = splitMetric(textValue(metric.value));
        return `<div style="margin-bottom:14px"><span class="mono g" style="text-transform:none;letter-spacing:.02em;display:block;margin-bottom:8px">${esc(metric.label)}</span>${split
          ? `<div class="val"><span class="num">${esc(split[0])}</span><span class="unit">${esc(split[1])}</span></div>`
          : `<div style="font-size:14px;line-height:1.65">${esc(textValue(metric.value))}</div>`}<small>${esc(metric.conditions || '测试条件未完整核实，请核查原文。')}</small></div>`;
      }).join('');
    };

    const headCards = papers.map(paper => `<div class="hc">
      <div class="pic">${paperPhoto(paper, { sizes: '(max-width:767px) 44vw, 280px' })}<button class="x" type="button" data-remove-compare="${esc(paper.id)}" aria-label="移除对比：${esc(displayTitle(paper))}">${icon('close', 14)}</button></div>
      <h3>${esc(displayTitle(paper))}</h3><p class="mono g3">${esc(paper.journal)} · ${dateText(paper.date)}</p>
    </div>`).join('');

    let groupsHtml = comparisonGroupDefinitions().map(([group, rows]) => {
      const visible = rows.map(([label, formatter]) => ({ label, values: papers.map(paper => textValue(formatter(paper))) }))
        .filter(row => !compareDifferences || new Set(row.values).size > 1);
      if (!visible.length) return '';
      return `<div class="cmp-grp"><h4 class="h4"><span>${esc(group)}</span></h4>${visible.map(row => `<div class="cmp-row">
        <div class="k">${esc(row.label)}</div>${row.values.map(value => `<div class="v">${esc(value)}</div>`).join('')}${papers.length < 3 ? '<div class="v na">—</div>' : ''}
      </div>`).join('')}</div>`;
    }).join('');

    const metricSignature = paper => JSON.stringify(metricItems(paper).map(metric => [metric.label, textValue(metric.value), metric.conditions || '']));
    if (!compareDifferences || new Set(papers.map(metricSignature)).size > 1) {
      groupsHtml += `<div class="cmp-grp"><h4 class="h4"><span>性能数据与测试条件</span></h4>
        <div class="cmp-row"><div class="k">${evidenceBadge('measured', '报告数据')}</div>${papers.map(paper => `<div class="v">${metricCell(paper)}</div>`).join('')}${papers.length < 3 ? '<div class="v na">—</div>' : ''}</div>
        <p class="small" style="margin-top:24px">数值须连同测试条件阅读：不同厚度、温度与器件结构的数据不能直接排名。</p></div>`;
    }
    if (!groupsHtml) groupsHtml = '<p class="small" style="margin-top:40px">当前论文在所列维度没有差异。</p>';

    sheet.innerHTML = `<div class="ov-bar dbar glass"><span class="mono g">论文对比 · ${papers.length} / 3</span>
        <div class="acts"><button class="diff" id="diffToggle" type="button" role="switch" aria-checked="${compareDifferences}" aria-label="仅显示差异"><span class="sw${compareDifferences ? '' : ' off'}" aria-hidden="true"></span><span class="small">仅显示差异</span></button>
          <button class="btn out sm" type="button" data-action="export-comparison" style="margin-left:12px">${icon('download', 14)} 导出 CSV</button><button class="ib x" type="button" data-close="compareDialog" aria-label="关闭对比">${icon('close')}</button></div></div>
      <div style="padding:32px var(--pad) 64px"><div class="cmp-head"><div class="lab"><div class="num">${papers.length}<span> / 3</span></div><p class="small" style="margin-top:10px">并排读条件，不做性能排名</p></div>${headCards}${papers.length < 3 ? `<button class="cmp-add" type="button" data-action="add-comparison"><span class="plus">${icon('plus', 22)}</span><span class="small">再选 ${3 - papers.length} 篇</span></button>` : ''}</div>${groupsHtml}</div>`;

    showDialog(dialog);
    if (alreadyOpen) sheet.scrollTop = previousTop; else sheet.scrollTop = 0;
    hydratePhotos(sheet);
    if (alreadyOpen && previousFocusId === 'diffToggle') $('#diffToggle')?.focus({ preventScroll: true });
    else if (!alreadyOpen) sheet.querySelector('[data-close="compareDialog"]')?.focus({ preventScroll: true });
  }

  function renderMenu() {
    const sheet = $('#menuSheet');
    if (!sheet || !state.data) return;
    const issue = getIssue() || {};
    const items = [
      ['overview', '研究总览', ''],
      ['library', '论文库', num(state.data.papers.length)],
      ['reading', '值得精读', num(latestRecommended().length)],
      ['favorites', '我的收藏', num(state.favorites.size)],
      ['archive', '更新档案', num(state.data.issues.length)],
      ['about', '追踪说明', ''],
      ['devices', '器件前沿', '']
    ];
    const issuePaper = paperById(asArray(issue.recommended)[0]);
    sheet.innerHTML = `<div class="mn-top"><div class="mn-bar"><span class="brand"><img src="./brand/inse-wordmark.svg" alt="InSe" width="55" height="17"><span class="mono">Observatory</span></span><span class="mono">Menu</span><button class="ib mn-x" type="button" data-close="menuDialog" aria-label="关闭导航">${icon('close')}</button></div></div>
      <div class="mn-grid"><nav class="mn-list" aria-label="全部栏目">${items.map(([view, label, count], index) => view === 'devices'
        ? `<a class="mi${state.view === view ? ' on' : ''}" href="./devices/" data-reveal style="--i:${index}"><span class="n">${num(index + 1)}</span><span class="t">${label}</span><span class="c">${icon('arrow', 24)}</span></a>`
        : `<button class="mi${state.view === view ? ' on' : ''}" type="button" data-view="${view}" data-reveal style="--i:${index}"><span class="n">${num(index + 1)}</span><span class="t">${label}</span>${count ? `<span class="num c">${count}</span>` : `<span class="c">${icon('arrow', 24)}</span>`}</button>`).join('')}</nav>
        <div class="mn-side"><article class="tile mn-issue on-photo" data-reveal style="--i:2">${issuePaper ? paperPhoto(issuePaper, { scrim: 'tb', sizes: '360px' }) : ''}
          <div class="top"><span class="chip m glass">最新一期</span>${statusChip(issue)}</div>
          <div><h4>${esc(String(issue.title || '研究简报').replace('InSe 研究动态', '研究简报'))}</h4><div class="foot"><span class="mono" style="color:rgba(255,255,255,.62)">${dateText(issue.start)} — ${dateText(issue.end)}</span><button class="btn inv sm" type="button" data-view="archive">查看记录 ${icon('arrow', 16)}</button></div></div></article>
          <div class="mn-box" data-reveal style="--i:4"><div class="r"><span class="small" style="color:#c9c9cc">导出文献</span><button class="btn sm out dk" type="button" data-action="export-papers">${icon('download', 15)} 导出</button></div></div></div></div>
      <div class="mn-bot mono"><span><span class="kbd">/</span>搜索　<span class="kbd">Esc</span>关闭</span><span>InSe Growth Research Observatory</span></div>`;
  }

  function highlight(raw, query) {
    const terms = String(query || '').trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return esc(raw);
    const pattern = terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const regex = new RegExp('(' + pattern + ')', 'gi');
    return String(raw || '').split(regex).map((part, index) => index % 2 ? '<mark>' + esc(part) + '</mark>' : esc(part)).join('');
  }

  function renderGlobalSearch() {
    if (!state.data) return;
    const input = $('#globalSearch');
    const host = $('#globalSearchResults');
    if (!input || !host) return;
    const query = input.value.trim();
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const papers = state.data.papers.filter(paper => {
      const searchable = [paper.title, paper.titleZh, paper.question, paper.mechanism, paper.method, paper.journal, ...asArray(paper.materials), ...asArray(paper.topics), ...asArray(paper.tags)].join(' ').toLowerCase();
      return terms.every(term => searchable.includes(term));
    });
    const topics = [['气相生长', '气相生长'], ['晶体结构', '晶体结构'], ['缺陷与表征', '缺陷'], ['空间与地面', '空间微重力']];
    host.innerHTML = `<div class="col">
        <p class="mono g3 lab" role="status">${query ? '检索结果' : '全部论文'} · ${num(papers.length)} 篇</p>
        ${papers.length ? papers.map((paper, index) => {
          const englishHit = query && paper.title && paper.title !== displayTitle(paper) && terms.some(term => paper.title.toLowerCase().includes(term));
          return `<button class="it${index === 0 ? ' on' : ''}" type="button" data-search-paper="${esc(paper.id)}"><span class="th">${paperPhoto(paper, { sizes: '56px' })}</span><span><span class="tt">${highlight(displayTitle(paper), query)}</span>${englishHit ? `<span class="en" lang="en" style="display:block;margin-top:2px">${highlight(paper.title, query)}</span>` : ''}<span class="mono g3" style="display:block;margin-top:4px">${esc(paper.journal)} · ${dateText(paper.date)}</span></span>${icon('arrow', 16)}</button>`;
        }).join('') : '<p class="small" style="padding:12px">没有匹配的论文。可尝试材料、制备方法或物理机制。</p>'}
      </div>
      <div class="col"><p class="mono g3 lab">按研究主题查看</p>${topics.map(([label, topic], index) => {
        const count = state.data.papers.filter(paper => asArray(paper.topics).includes(topic)).length;
        return `<button class="it" type="button" data-search-topic="${esc(topic)}"><span class="th" style="display:grid;place-items:center;background:var(--ink);color:#fff"><span class="num" style="font-size:22px">${num(index + 1)}</span></span><span><span class="tt">${label}</span><span class="mono g3" style="display:block;margin-top:4px">${num(count)} 篇已核查文献</span></span>${icon('arrow', 16)}</button>`;
      }).join('')}</div>`;
    host.scrollTop = 0;
    hydratePhotos(host);
  }

  function showSearch() {
    if (!state.data) return;
    const dialog = $('#searchDialog');
    const input = $('#globalSearch');
    input.value = state.filters.q || '';
    renderGlobalSearch();
    showDialog(dialog);
    requestAnimationFrame(() => { input.focus(); input.select?.(); });
  }

  function paperField(label, kind, text) {
    return `<div class="fld" data-reveal><div class="lab"><span class="mono g">${label}</span>${kind ? evidenceBadge(kind) : ''}</div><p class="t">${esc(textValue(text))}</p></div>`;
  }

  function showPaper(id) {
    const paper = paperById(id);
    if (!paper) return;
    const dialog = $('#paperDialog');
    const sheet = $('#paperDialogContent');
    if (!dialog || !sheet) return;
    const focusedStep = dialog.open ? document.activeElement?.dataset.paperStep : null;
    activePaperId = id;
    const position = state.data.papers.findIndex(record => record.id === id);
    const favorite = state.favorites.has(id);
    const selected = state.compare.has(id);
    const recIndex = asArray(getIssue()?.recommended).indexOf(id);
    const guide = asArray(paper.readingGuide);
    const params = String(textValue(paper.reproducibility)).split(/[；;]/).filter(Boolean);
    const metrics = metricItems(paper);
    const sources = sourceLinks(paper);
    const title = esc(displayTitle(paper));

    sheet.innerHTML = `<div class="ov-bar dbar glass"><span class="mono g">研究卡片 · ${num(position + 1)} / ${num(state.data.papers.length)}</span>
        <div class="acts"><button class="ib" type="button" data-action="copy-paper" aria-label="复制论文来源">${icon('copy', 17)}</button><button class="ib paper-fav favorite-button${favorite ? ' active' : ''}" type="button" data-favorite="${esc(id)}" aria-pressed="${favorite}" aria-label="${favorite ? '取消收藏' : '收藏'}：${title}">${icon(favorite ? 'bookmarkf' : 'bookmark', 17)}</button><button class="ib x" type="button" data-close="paperDialog" aria-label="关闭研究卡片">${icon('close', 17)}</button></div></div>
      <div class="cover on-photo">${paperPhoto(paper, { scrim: 'tb', eager: true, sizes: '(max-width: 1000px) 100vw, 1000px' })}
        <div class="cover-top"><div class="chips">${paperChips(paper)}${recIndex > -1 ? `<span class="chip m redc">本期精读 ${num(recIndex + 1)}</span>` : ''}</div></div>
        <div class="cover-bot"></div></div>
      <div class="dbody"><p class="mono g3" data-reveal>${esc(paper.journal)} · ${dateText(paper.date)}</p>
        <h1 id="paperDialogTitle" class="display" data-reveal style="--i:1">${title}</h1><p class="en" lang="en" data-reveal style="--i:2;margin-top:10px">${esc(paper.title)}</p>
        <div class="spec" data-reveal style="--i:3">
          <div><span class="mono g">发表</span><p>${dateText(paper.date)}</p>${paper.dateNote ? `<p class="s">${esc(paper.dateNote)}</p>` : ''}</div>
          <div><span class="mono g">方法</span><p>${esc(paper.method || '方法未核实')}</p></div>
          <div><span class="mono g">材料</span><p>${esc(asArray(paper.materials).join(' / ') || '未核实')}</p></div>
          <div><span class="mono g">主题</span><p>${esc(asArray(paper.topics).join(' · ') || '未分类')}</p></div>
        </div>
        ${paperField('研究问题', '', paper.question)}
        ${paperField('实验设计', '', paper.design)}
        ${paperField('机制解释', 'author', paper.mechanism)}
        ${metrics.length ? `<div class="full" data-reveal><div class="blockhead"><span class="mono g">关键数据 · 必须连同条件阅读</span></div><div class="metrics">${metrics.map(metric => metricMarkup(paper, metric, 'mt')).join('')}</div></div>` : ''}
        <div class="full" data-reveal><div class="blockhead"><span class="mono g">可复现参数</span>${evidenceBadge('editor', '整理自原文方法')}</div><div class="params">${params.map((text, index) => `<div><span class="mono">${num(index + 1)}</span><p class="s" style="font-size:13px;line-height:1.7;color:#c9c9cc;margin-top:12px">${esc(text)}</p></div>`).join('')}</div></div>
        <div class="full" data-reveal><div class="blockhead"><span class="mono g">局限性</span></div><div class="dr-limit"><p class="body">${esc(textValue(paper.limitations))}</p></div></div>
        ${paperField('与既有研究差异', 'editor', paper.difference)}
        ${guide.length ? `<div class="full" data-reveal><div class="blockhead"><span class="mono g">阅读路线 · ${guide.length} 步</span></div><div class="steps">${guide.map((step, index) => `<div><b>${index + 1}</b><span>${esc(textValue(step))}</span></div>`).join('')}</div></div>` : ''}
        <div class="full" data-reveal style="border-bottom:0"><div class="blockhead"><span class="mono g">来源</span></div><p class="small" style="margin-bottom:14px">${esc(textValue(paper.sourceAccess || '来源访问深度待核查。'))}</p><div class="src">${sources.map(source => `<a href="${esc(safeUrl(source.url))}" target="_blank" rel="noopener noreferrer"><span>${esc(source.label || '原始来源')}</span><span class="mono g3">${esc(String(source.url || '').replace(/^https?:\/\//, '').slice(0, 44))} ${icon('arrowur', 14)}</span></a>`).join('')}</div></div>
      </div>
      <div class="ov-foot dock glass"><label class="cmp${selected ? ' on red' : ''}"><input type="checkbox" data-compare="${esc(id)}"${selected ? ' checked' : ''} aria-label="${selected ? '移出对比' : '加入对比'}：${title}"><span class="ck">${icon('check', 12)}</span><span class="cmp-copy">${selected ? '已加入对比' : '加入对比'}</span><span class="mono g cmp-count">${state.compare.size} / 3</span></label>
        <div class="acts" style="display:flex;gap:8px"><button class="btn out sm" type="button" data-paper-step="-1">← 上一篇</button><button class="btn pri sm" type="button" data-paper-step="1">下一篇 →</button></div></div>`;
    showDialog(dialog);
    sheet.scrollTop = 0;
    hydratePhotos(sheet);
    initReveal(sheet);
    if (focusedStep) sheet.querySelector(`[data-paper-step="${focusedStep}"]`)?.focus({ preventScroll: true });
    else sheet.querySelector('[data-close="paperDialog"]')?.focus({ preventScroll: true });
  }

  function reading() {
    const issue = getIssue() || {};
    const picks = latestRecommended();
    const past = state.data.issues.slice(1, 5).map(previous => ({ previous, paper: paperById(asArray(previous.recommended)[0]) })).filter(item => item.paper);
    const criteria = [['01', '问题直接相关'], ['02', '实验可追溯'], ['03', '训练判断力'], ['≤2', '每期上限']];
    return `<div class="view view-reading" data-view="reading">
      ${hero('reading', 'asml-immersion-lens-wafer', '值得精读', ['值得精读'], '每期推荐 1—2 篇，附研究问题、关键数据与阅读路线。', '')}
      <div class="strip" data-nav="dk"><div class="strip-in" data-stagger>
        <div><p class="mono">本期</p><p>${esc(issue.title || '研究简报')}</p></div>
        <div><p class="mono">核查区间</p><p>${dateText(issue.start)} — ${dateText(issue.end)}</p></div>
        <div><p class="mono">推荐方式</p><p>${issue.status === 'progress' ? '本期推荐 · 详见核查记录' : '回溯精读 · 非本周新发表'}</p></div>
        <div><p class="mono">推荐篇数</p><p class="num" data-count>${num(picks.length)}</p></div>
      </div></div>
      <div class="notice" data-reveal>${statusChip(issue)}<p class="small">${esc(textValue(issue.summary))}</p></div>
      ${picks.length ? picks.map((paper, index) => readingCard(paper, index, true)).join('') : empty('本期尚无经核实的精读推荐。', '推荐待核查', 'library')}
      <section class="sec"><div class="wrap">
        ${sechead('入选标准')}
        <div class="rd-crit" data-stagger>${criteria.map(([mark, label]) => `<div><span class="num">${mark}</span><h3 class="h4">${label}</h3></div>`).join('')}</div>
      </div></section>
      ${past.length ? `<section class="sec" style="padding-top:0"><div class="wrap">
        ${sechead('往期精读', `<button class="link" type="button" data-view="archive">全部更新档案 ${icon('arrow', 16)}</button>`)}
        <div class="rd-past" data-stagger>${past.map(({ previous, paper }) => `<button class="rd-past-card" type="button" data-paper="${esc(paper.id)}"><span class="th">${paperPhoto(paper, { sizes: '84px' })}</span><span><span class="mono g">Issue ${issueOrdinal(previous)} · ${dateText(previous.end)}</span><p>${esc(displayTitle(paper))}</p></span></button>`).join('')}</div>
      </div></section>` : ''}
    </div>`;
  }

  function favorites() {
    const papers = state.data.papers.filter(paper => state.favorites.has(paper.id));
    const doiCount = papers.filter(paper => paper.doi).length;
    return `<div class="view view-favorites" data-view="favorites">
      ${phead('我的收藏', '我的收藏', '收藏保存在本设备。清理浏览器数据可能清除收藏，请用导出备份。')}
      ${!papers.length ? empty('点击论文卡片上的书签，把有启发的研究留在自己的阅读清单。收藏保存在当前浏览器中。', '还没有收藏论文', 'library') : `<div class="fav-lay">
        <div data-stagger>${papers.map(paper => {
          const id = esc(paper.id), title = esc(displayTitle(paper));
          return `<article class="fav"><div class="pic">${paperPhoto(paper, { sizes: '(max-width:767px) 96px, 232px' })}</div>
            <div class="info"><p class="mono g3">${esc(paper.journal)} · ${dateText(paper.date)}</p><h3>${title}</h3><p class="en" lang="en">${esc(paper.title)}</p><div class="chips">${tags(paper, 3)}</div></div>
            <div class="r"><button class="saved" type="button" data-favorite="${id}" aria-pressed="true" aria-label="取消收藏：${title}">${icon('bookmarkf', 16)}</button><button class="link" type="button" data-paper="${id}">研究卡片 ${icon('arrow', 16)}</button></div></article>`;
        }).join('')}
        <div class="note"><span class="ev unverified" aria-hidden="true" style="margin-top:5px"></span><p class="small">文献导出只包含已核实的题名、来源、日期与 DOI，不补造缺失作者。</p></div></div>
        <aside class="panel" data-reveal><p class="mono dk">已收藏</p><div class="num" data-count>${num(papers.length)}</div>
          <button class="exp" type="button" data-export="json"><span>导出 JSON</span><span class="mono">全部字段</span></button>
          <button class="exp" type="button" data-export="bibtex"><span>导出 BibTeX</span><span class="mono">题名 · 来源 · DOI</span></button>
          <button class="exp" type="button" data-action="copy-favorite-dois"><span>复制 DOI</span><span class="mono">${doiCount} 条</span></button>
          <button class="btn out dk" type="button" data-action="compare-favorites" style="width:100%;justify-content:center;margin-top:20px">对比收藏</button></aside>
      </div>`}
    </div>`;
  }

  function issueCard(issue) {
    const recommended = asArray(issue.recommended).map(paperById).filter(Boolean);
    const logs = asArray(issue.searchLog);
    const sourceHost = raw => { try { return new URL(raw).hostname.replace(/^www\./, ''); } catch { return ''; } };
    return `<div class="tl-row"><div class="tl-rail" data-reveal><p class="mono g">Issue</p><div class="num" data-count>${issueOrdinal(issue)}</div><p class="mono g3">${dateText(issue.end)}</p></div>
      <article class="ar-issue${issue.status === 'progress' ? '' : ' dim'}" data-reveal>
        <div class="ihead"><span class="mono g3">${esc(issue.id)}</span>${statusChip(issue)}</div>
        <h2 class="display">${esc(issue.title || '研究简报')}</h2><p class="lead">${esc(textValue(issue.summary))}</p>
        <div class="meta4">
          <div><p class="mono g">核查区间</p><p class="num sm">${dateText(issue.start)} — ${dateText(issue.end)}</p></div>
          <div><p class="mono g">本期新增</p><p class="num" data-count>${num(asArray(issue.newPaperIds).length)}</p></div>
          <div><p class="mono g">推荐精读</p><p class="num" data-count>${num(recommended.length)}</p></div>
          <div><p class="mono g">检索记录</p><p class="num" data-count>${num(logs.length)}</p></div>
        </div>
        ${recommended.length ? `<p class="mono g" style="margin-bottom:4px">推荐精读</p>${recommended.map(paper => `<button class="rec" type="button" data-paper="${esc(paper.id)}"><span class="th">${paperPhoto(paper, { sizes: '72px' })}</span><span><span class="mono g3">${esc(paper.journal)} · ${dateText(paper.date)}</span><p class="t">${esc(displayTitle(paper))}</p></span>${icon('arrow', 18)}</button>`).join('')}` : ''}
        <button class="acc" type="button" aria-expanded="false" data-acc><span class="h4">检索范围、来源与局限</span><span class="ib">${icon('chev', 18)}</span></button>
        <div class="acc-body" hidden><p class="body">${esc(textValue(issue.searchScope))}</p>
          <table><thead><tr><th>检索式</th><th>来源</th><th>结果</th></tr></thead><tbody>${logs.map(log => {
            const host = sourceHost(log.url), href = safeUrl(log.url);
            const source = host ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(host)} ${icon('external', 12)}</a>` : esc(log.source || '—');
            return `<tr><td class="query">${esc(textValue(log.query || '—'))}</td><td class="src">${source}</td><td>${esc(textValue(log.result || '—'))}</td></tr>`;
          }).join('')}</tbody></table>
          <div class="limit"><p class="small">${esc(textValue(issue.limitations))}</p></div></div>
      </article></div>`;
  }

  function archive() {
    const issues = state.data.issues;
    return `<div class="view view-archive" data-view="archive">
      ${phead('更新档案', '更新档案', '', `<div class="num" data-count>${num(issues.length)}</div><p class="mono g3">期 · 资料截至 ${dateText(state.data.meta.updatedAt)}</p>`)}
      <div class="legend" data-reveal><span class="chip"><span class="led"><i aria-hidden="true"></i></span>有实质进展</span><span class="chip">线索待核查</span><span class="chip">检索受限</span><span class="chip">本期无新增原始研究</span></div>
      <div class="tl">
        <div class="tl-row"><div class="tl-rail" data-reveal><p class="mono g">Next</p><div class="num">${num(issues.length + 1)}</div><p class="mono g3">待核查</p></div>
          <article class="ar-issue next" data-reveal><h2 class="display">下一期研究简报</h2><p class="body" style="margin-top:10px">完成新的原文核查后新增一期。<button class="link" type="button" data-candidate-link data-view="overview">待核查文献</button></p></article></div>
        ${issues.map(issueCard).join('')}
      </div>
    </div>`;
  }

  function about() {
    const meta = state.data.meta;
    const sections = [['scope', '本站定位'], ['evidence', '证据符号'], ['versions', '同行评议与预印本'], ['reading-notes', '数据阅读注意事项'], ['selection', '入选流程'], ['storage', '收藏与导出']];
    const scope = [
      ['asml-highna-euv-visual', '气相生长', '气相生长', 'CVD、MOCVD、相选择与薄片并合。'],
      ['ion-trap-macro', '结构与缺陷', '缺陷', '原子结构、堆垛、Raman、PL 与氧化。'],
      ['bluefors-dilution-refrigerator-chandelier', '空间与地面', '空间微重力', '明确区分微重力证据与地面模拟、块体与薄膜。']
    ];
    const definitions = [
      ['measured', '实测结果', '原论文报告的实验观察或测量值，连同条件阅读。'],
      ['author', '作者解释与模型推断', '模型拟合、计算与机制解释；不能当作直接器件测量。'],
      ['editor', '编辑综合', '本站对研究问题、差异与阅读顺序的整理。'],
      ['unverified', '待核实', '尚未给出或没有完整读到的信息；保留缺失。']
    ];
    const notes = [
      ['材料与相', '区分 InSe 与 In₂Se₃，确认材料相与样品形态。'],
      ['制备方法', '块体后剥离与衬底上直接生长，不能视为同一种制备。'],
      ['迁移率', '光学 THz 模型、Hall 与 FET 场效应迁移率不能直接排名。'],
      ['性能数据的测试条件', '厚度、温度、气氛、栅介质与提取公式必须连同数据阅读。'],
      ['证据层级', '区分实验观察、作者解释、编辑归纳与待验证假设。'],
      ['复现实验方法', '未读全方法或补充材料时，复现配方与参数明确标注缺口。']
    ];
    const peerCount = state.data.papers.filter(paper => paper.publicationType === 'peer-reviewed').length;
    const preprintCount = state.data.papers.filter(paper => paper.publicationType === 'preprint').length;
    return `<div class="view view-about" data-view="about">
      ${hero('about', 'asml-cleanroom-assembly', '追踪说明', ['追踪说明'], '本站的定位、证据符号、数据阅读规则与更新流程。', '', [50, 50])}
      <div class="doc"><aside class="toc" aria-label="说明章节"><p class="mono g" style="margin-bottom:12px">目录</p>
        ${sections.map(([id, title], index) => `<a href="#about-${id}"${index ? '' : ' class="on"'}><b>${num(index + 1)}</b>${title}</a>`).join('')}
        <div class="card"><p class="mono g">文献更新至</p><div class="num">${meta.updatedAt ? dateText(meta.updatedAt).slice(5) : '—'}</div><a href="?view=overview#new-papers" data-candidate-link>待核查文献</a></div></aside>
        <div>
          <section class="sblk" id="about-scope" data-reveal><h2 class="display">本站定位</h2>
            <p class="lead">聚焦 CVD / 气相沉积制备 InSe 薄片，连接晶体结构、缺陷表征与器件表现，并跟踪空间微重力与地面制造之间的差异。</p>
            <p class="body">这是研究阅读与核查记录，不是实验结论的替代品，也不是对整个领域的穷尽检索。</p>
            <div class="scope" data-stagger>${scope.map(([image, title, topic, copy]) => `<article class="tile pcard on-photo rv-photo">${photo(image, { cls: 'scrim-tb', scrim: 'tb', sizes: '(max-width:767px) calc(100vw - 32px), 33vw' })}<button class="topic-btn" type="button" data-category="${esc(topic)}" aria-label="查看${title}论文"><span class="top"><span class="go">${icon('arrow', 18)}</span></span><span class="bot"><span><span class="h4">${title}</span><span class="small">${copy}</span></span></span></button></article>`).join('')}</div></section>
          <section class="sblk" id="about-evidence" data-reveal><h2 class="display">证据符号</h2>
            <div class="evtab" data-stagger>${definitions.map(([kind, title, copy]) => `<div class="card"><span class="ev ${kind}" aria-hidden="true"></span><div><h3 class="h4">${title}</h3><p class="body">${copy}</p></div></div>`).join('')}</div></section>
          <section class="sblk" id="about-versions" data-reveal><h2 class="display">同行评议与预印本</h2>
            <div class="two" data-stagger><div class="card"><div class="top"><span class="chip">同行评议论文</span><span class="num" data-count>${num(peerCount)}</span></div><h3 class="h4" style="margin-top:20px">核查正式发表记录</h3><p class="body">同行评议状态并不等于本站取得并逐项核查了最终全文。每张卡片注明实际阅读深度。</p></div>
            <div class="card"><div class="top"><span class="chip preprint">预印本 · 未同行评议</span><span class="num" data-count>${num(preprintCount)}</span></div><h3 class="h4" style="margin-top:20px">保留版本与不确定性</h3><p class="body">同一工作正式发表后合并为一张卡片，保留早期预印本链接，不重复计为新成果。</p></div></div></section>
          <section class="sblk" id="about-reading-notes" data-reveal><h2 class="display">数据阅读注意事项</h2>
            <div class="note6" data-stagger>${notes.map(([title, copy], index) => `<div><p class="num">${num(index + 1)}</p><h3>${title}</h3><p class="small">${copy}</p></div>`).join('')}</div>
            <div class="limit">${asArray(meta.evidenceNotes).map(note => `<p class="small" style="margin-bottom:8px">${esc(textValue(note))}</p>`).join('')}</div></section>
          <section class="sblk" id="about-selection" data-reveal><h2 class="display">入选流程</h2>
            <div class="flow" data-stagger>${['定位原始来源', '核查日期与版本', '提取实验与条件', '记录来源和局限', '回读与发布'].map((label, index) => `<div><span class="num">${num(index + 1)}</span><p>${label}</p></div>`).join('')}</div>
            <p class="body" style="margin-top:28px">每期回溯推荐 1—2 篇并附阅读路线。自动索引发现线索但尚未核查全文时标记“线索待核查”，来源不完整时标记“检索受限”；两种情况都不作实质性进展判断。只有来源完整且本周期未检出线索时，才显示“本期无重大进展（在本次已核查来源范围内）”。</p></section>
          <section class="sblk" id="about-storage" data-reveal><h2 class="display">收藏与导出</h2>
            <p class="lead">收藏保存在本设备，不提供跨设备账号同步。文献导出只包含已核实的题名、来源、日期与 DOI，不补造缺失作者。</p>
            <div class="limit"><strong>当前更新方式</strong><p class="body" style="margin-top:6px">每周五自动检索 Crossref 与 arXiv 并发布该周周报。索引发现线索时标记为待核查，来源不完整时标记为检索受限，均不作实质性进展判断；只有来源完整且本周期无线索时才在已核查来源范围内显示无重大进展。原站完成全文核查后会自动替换升级。</p></div>
            <div class="actions"><button class="btn pri" type="button" data-export="json">${icon('download', 16)} 导出 JSON</button><button class="btn out" type="button" data-export="bibtex">导出 BibTeX</button></div></section>
        </div></div>
    </div>`;
  }

  let candidateFeedCache = null;

  function candidateMeta(feed) {
    const sources = asArray(feed.sources);
    const ok = sources.filter(source => source.status === 'ok');
    const parts = ok.map(source => `${source.name} ${source.count}`);
    const range = feed.start && feed.end ? `${dateText(feed.start)} — ${dateText(feed.end).slice(5)}` : '';
    const notice = feed.status === 'partial' ? '部分来源未返回' : feed.status === 'failed' ? '检索失败' : sources.some(source => source.status !== 'ok') ? '部分来源未返回' : '';
    return [notice, parts.join(' · '), range].filter(Boolean).join(' · ') || '自动检索结果';
  }

  async function mountCandidateFeed() {
    const host = $('[data-candidate-feed]');
    if (!host) return;
    const meta = $('[data-candidate-meta]');
    const paint = feed => {
      host.setAttribute('aria-busy', 'false');
      if (meta) meta.textContent = candidateMeta(feed);
      const list = asArray(feed.candidates).filter(candidate => candidate && candidate.title && candidate.url);
      host.innerHTML = list.length ? list.map(candidate => `<a class="row crow" href="${esc(safeUrl(candidate.url))}" target="_blank" rel="noopener noreferrer"><time class="mono g" datetime="${esc(dateISO(candidate.date))}">${dateText(candidate.date)}</time><span class="t"><span class="ct" lang="en">${esc(candidate.title)}</span><span class="en">${esc(candidate.journal || candidate.source || 'arXiv')}</span></span><span class="row-tag"><span class="chip">${esc(candidate.source || '线索')}</span></span>${icon('arrowur', 18)}</a>`).join('') : '<p class="small" style="grid-column:1/-1">本次检索没有新的待核查线索。</p>';
      [...host.children].forEach((child, index) => {
        if (child.tagName !== 'A') return;
        child.setAttribute('data-reveal', '');
        child.style.setProperty('--i', index);
      });
      initReveal(host);
    };
    if (candidateFeedCache) { paint(candidateFeedCache); return; }
    try {
      const response = await fetch('./candidates.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('candidates');
      const feed = await response.json();
      if (!feed || !Array.isArray(feed.candidates)) throw new Error('schema');
      candidateFeedCache = feed;
      if (host.isConnected) paint(feed);
    } catch {
      if (!host.isConnected) return;
      host.setAttribute('aria-busy', 'false');
      if (meta) meta.textContent = '自动检索结果暂时不可用';
      host.innerHTML = '<p class="small" style="grid-column:1/-1">待核查线索暂时没有读取成功，稍后可刷新页面重试。</p>';
    }
  }

  function hydrateHero(hero) {
    if (!hero || !state.data) return;
    const issue = getIssue() || {};
    const period = $('[data-hero="period"]', hero);
    const updated = $('[data-hero="updated"]', hero);
    const lead = $('.hero-lead', hero);
    if (period) period.textContent = `第 ${issueOrdinal(issue)} 期`;
    if (updated) updated.textContent = `文献更新至 ${dateText(state.data.meta.updatedAt)}`;
    if (lead) lead.textContent = `收录 ${state.data.papers.length} 篇经核查文献，覆盖气相生长、晶体结构、缺陷表征与空间制造。`;
  }

  function updateNavigation() {
    document.body.dataset.view = state.view;
    $$('.nav-button, .header-favorite').forEach(button => {
      const selected = button.dataset.view === state.view;
      button.classList.toggle('on', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  }

  function render() {
    if (!state.data) return;
    updateNavigation();
    const handlers = { overview, library, reading, favorites, archive, about };
    const main = $('#mainContent');
    const openingHero = $('#openingHero');
    if (openingHero && state.view === 'overview') {
      const template = document.createElement('template');
      template.innerHTML = overview();
      const generated = template.content.querySelector('.view-overview');
      const generatedHero = generated?.querySelector('.hero.home');
      if (generated && generatedHero) {
        const host = openingHero.parentElement;
        host.classList.add('view');
        host.dataset.view = 'overview';
        generatedHero.remove();
        host.append(...generated.childNodes);
        hydrateHero(host.querySelector('.hero.home'));
      } else {
        main.innerHTML = overview();
      }
      $('.v3-bootstrap-state', main)?.remove();
    } else {
      main.innerHTML = handlers[state.view]();
    }
    document.documentElement.classList.remove('v3-boot-loading');
    updateCounts();
    if (state.view === 'library') renderResults();
    renderTray();
    hydrateIcons(main);
    hydratePhotos(main);
    initReveal(main);
    refreshNavTheme();
    mountCandidateFeed();
  }

  function syncStateFromLocation() {
    const query = new URLSearchParams(location.search);
    const nextView = views[query.get('view')] ? query.get('view') : 'overview';
    if (nextView === 'library') {
      state.filters = {
        q: query.get('q') || '', topic: query.get('topic') || '', method: query.get('method') || '', material: query.get('material') || '',
        type: query.get('type') || '', period: query.get('period') || '', from: query.get('from') || '', to: query.get('to') || '', sort: query.get('sort') || 'newest'
      };
    }
    return nextView;
  }

  function navigate(view, push = true, after = null) {
    if (!views[view] || viewSwitch) return;
    const root = document.documentElement;
    const menuWasOpen = $('#menuDialog')?.open;
    if (menuWasOpen) setMenu(false);
    if (view === state.view) {
      if (typeof after === 'function') after();
      return;
    }
    root.classList.remove('is-cold');
    const commit = entering => {
      root.classList.toggle('vt-entering', entering);
      state.view = view;
      render();
      syncURL(push ? 'push' : 'replace');
      window.scrollTo(0, 0);
      root.classList.remove('vt-entering');
      if (typeof after === 'function') after();
    };
    if (root.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      commit(false);
      return;
    }
    viewSwitch = true;
    const release = () => { viewSwitch = false; };
    const start = () => {
      const main = $('#mainContent');
      if (!root.classList.contains('fx-lite') && !root.classList.contains('fx-filter') && document.startViewTransition) {
        try {
          window.INSE_perf?.pingSwitch(1000);
          const transition = document.startViewTransition(() => commit(true));
          transition.finished.then(release, release);
          transition.ready.catch(() => {});
          transition.updateCallbackDone.catch(() => {});
          return;
        } catch { root.classList.remove('vt-entering'); }
      }
      if (root.classList.contains('fx-lite')) {
        const out = main.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
        setTimeout(() => {
          out.cancel();
          commit(false);
          const incoming = main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
          incoming.finished.then(() => { incoming.cancel(); release(); }, release);
        }, 160);
        return;
      }
      root.classList.add('fx-filter');
      const mobile = matchMedia('(max-width: 767px)').matches;
      const scale = Number(getComputedStyle(root).getPropertyValue('--blur-k')) || 1;
      const blur = (mobile ? 6 : 11) * scale;
      const outMs = mobile ? 208 : 260, inMs = mobile ? 512 : 640;
      const out = main.animate([
        { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
        { opacity: 0, filter: `blur(${blur}px)`, transform: 'scale(1.01)' }
      ], { duration: outMs, easing: 'cubic-bezier(.5,0,.9,.3)', fill: 'both' });
      setTimeout(() => {
        out.cancel();
        commit(true);
        const incoming = main.animate([
          { opacity: 0, filter: `blur(${blur}px)`, transform: 'scale(1.014)' },
          { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' }
        ], { duration: inMs, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' });
        incoming.finished.then(() => { incoming.cancel(); release(); }, release);
      }, outMs);
    };
    if (menuWasOpen) setTimeout(start, 150); else start();
  }

  function initializeOverlayShortcuts() {
    const paperDialog = $('#paperDialog');
    paperDialog?.addEventListener('keydown', event => {
      const key = event.key.toLowerCase();
      if (event.altKey || event.ctrlKey || event.metaKey || (key !== 'j' && key !== 'k')) return;
      if (event.target.matches('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      paperDialog.querySelector(`[data-paper-step="${key === 'j' ? 1 : -1}"]`)?.click();
    });
    const searchDialog = $('#searchDialog');
    searchDialog?.addEventListener('keydown', event => {
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      const input = $('#globalSearch');
      if (event.key === 'Enter' && document.activeElement === input) {
        event.preventDefault();
        clearTimeout(globalSearchTimer);
        renderGlobalSearch();
        searchDialog.querySelector('[data-search-paper]')?.click();
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const results = [...searchDialog.querySelectorAll('[data-search-paper]')];
      if (!results.length) return;
      const index = results.indexOf(document.activeElement);
      if (document.activeElement !== input && index === -1) return;
      event.preventDefault();
      const destination = event.key === 'ArrowDown' ? results[Math.min(index + 1, results.length - 1)] : results[index - 1] || input;
      destination.focus();
      results.forEach((item, i) => item.classList.toggle('on', item === destination || (destination === input && i === 0)));
    });
    searchDialog?.addEventListener('focusin', event => {
      const item = event.target.closest('#globalSearchResults .it');
      if (!item) return;
      $$('#globalSearchResults .it').forEach(button => button.classList.toggle('on', button === item));
    });
  }

  function bindEvents() {
    $$('dialog').forEach(dialog => {
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeDialog(dialog);
      });
      dialog.addEventListener('close', () => {
        if (dialog.id === 'menuDialog') $('#menuToggle')?.setAttribute('aria-expanded', 'false');
        if (!$('dialog[open]')) document.body.classList.remove('dialog-open');
      });
    });

    document.addEventListener('click', event => {
      const existingExport = $('#exportMenu');
      const exportTrigger = event.target.closest('#exportButton, [data-action="export-papers"]');
      if (existingExport && !event.target.closest('#exportMenu') && !exportTrigger) existingExport.remove();
      const target = event.target.closest('button, a');
      if (!target) return;
      const data = target.dataset;
      if (target.tagName === 'A' && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;

      if (data.candidateLink !== undefined) {
        event.preventDefault();
        const dialog = target.closest('dialog');
        if (dialog) closeDialog(dialog);
        const scrollToFeed = () => {
          const feed = $('#new-papers');
          if (!feed) return;
          const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
          feed.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
          feed.focus({ preventScroll: true });
          try { history.replaceState(history.state, '', location.pathname + '?view=overview#new-papers'); } catch {}
        };
        if (state.view !== 'overview') navigate('overview', true, () => setTimeout(scrollToFeed, 80));
        else if (dialog?.id === 'menuDialog') setTimeout(scrollToFeed, 150);
        else setTimeout(scrollToFeed, 0);
        return;
      }
      if (data.view) {
        event.preventDefault();
        const dialog = target.closest('dialog');
        if (dialog) closeDialog(dialog);
        const view = data.view;
        if (dialog?.id === 'menuDialog') setTimeout(() => navigate(view), 140);
        else navigate(view);
        return;
      }
      if (target.id === 'menuToggle') {
        event.preventDefault();
        const menu = $('#menuDialog');
        if (menu?.open) setMenu(false); else setMenu(true);
        return;
      }
      if (target.id === 'searchToggle') {
        event.preventDefault();
        showSearch();
        return;
      }
      if (data.close) {
        event.preventDefault();
        closeDialog($('#' + data.close) || target.closest('dialog'));
        return;
      }
      if (data.export) {
        event.preventDefault();
        download(data.export, state.view === 'favorites');
        $('#exportMenu')?.remove();
        return;
      }
      if (data.action) {
        const action = data.action;
        if (action === 'export-papers') {
          event.preventDefault();
          exportMenu(target);
        } else if (action === 'reset') {
          event.preventDefault();
          resetFilters();
        } else if (action === 'retry') {
          location.reload();
        } else if (action === 'copy-paper') {
          event.preventDefault();
          const paper = paperById(activePaperId);
          copyText(paper?.doi ? 'https://doi.org/' + paper.doi : paper?.url || '', '已复制论文来源。');
        } else if (action === 'copy-favorite-dois') {
          event.preventDefault();
          const dois = state.data.papers.filter(paper => state.favorites.has(paper.id) && paper.doi).map(paper => 'https://doi.org/' + paper.doi);
          if (!dois.length) toast('收藏中没有可复制的 DOI。');
          else copyText(dois.join('\n'), `已复制 ${dois.length} 条 DOI。`);
        } else if (action === 'compare-favorites') {
          event.preventDefault();
          const ids = [...state.favorites].filter(id => paperById(id)).slice(0, 3);
          if (ids.length < 2) toast('至少收藏两篇论文后再对比。');
          else { state.compare = new Set(ids); renderTray(); showComparison(); }
        } else if (action === 'export-comparison') {
          event.preventDefault();
          exportComparison();
        } else if (action === 'add-comparison') {
          event.preventDefault();
          closeDialog($('#compareDialog'));
          if (state.view !== 'library') navigate('library');
        } else if (action === 'search-library') {
          event.preventDefault();
          const query = $('#globalSearch').value.trim();
          closeDialog($('#searchDialog'));
          state.filters = { q: query, topic: '', method: '', material: '', type: '', period: '', from: '', to: '', sort: 'newest' };
          if (state.view === 'library') render(); else navigate('library');
        }
        return;
      }
      if (data.removeCompare !== undefined) {
        event.preventDefault();
        state.compare.delete(data.removeCompare);
        renderTray();
        const dialog = $('#compareDialog');
        if (dialog?.open) {
          if (state.compare.size < 2) { closeDialog(dialog); toast('已移除；至少保留两篇论文才能继续对比。'); }
          else showComparison();
        }
        return;
      }
      if (target.id === 'clearCompare') {
        event.preventDefault();
        state.compare.clear();
        renderTray();
        return;
      }
      if (target.id === 'openCompare') {
        event.preventDefault();
        showComparison();
        return;
      }
      if (target.id === 'diffToggle') {
        event.preventDefault();
        compareDifferences = !compareDifferences;
        showComparison();
        return;
      }
      if (data.paperStep !== undefined) {
        event.preventDefault();
        if (!state.data?.papers.length) return;
        const index = state.data.papers.findIndex(paper => paper.id === activePaperId);
        if (index < 0) return;
        const step = Number(data.paperStep) || 1;
        const next = state.data.papers[(index + step + state.data.papers.length) % state.data.papers.length];
        showPaper(next.id);
        return;
      }
      if (data.searchPaper !== undefined) {
        event.preventDefault();
        closeDialog($('#searchDialog'));
        showPaper(data.searchPaper);
        return;
      }
      if (data.searchTopic !== undefined) {
        event.preventDefault();
        closeDialog($('#searchDialog'));
        state.filters = { q: '', topic: data.searchTopic, method: '', material: '', type: '', period: '', from: '', to: '', sort: 'newest' };
        if (state.view === 'library') render(); else navigate('library');
        return;
      }
      if (data.category !== undefined) {
        event.preventDefault();
        const dialog = target.closest('dialog');
        if (dialog) closeDialog(dialog);
        state.filters = { q: '', topic: data.category, method: '', material: '', type: '', period: '', from: '', to: '', sort: 'newest' };
        if (state.view === 'library') render(); else navigate('library');
        return;
      }
      if (data.topic !== undefined) {
        event.preventDefault();
        setFilter('topic', data.topic);
        return;
      }
      if (data.feed !== undefined) {
        event.preventDefault();
        state.overviewFeedTopic = data.feed;
        renderOverviewFeed();
        return;
      }
      if (data.favorite !== undefined) {
        event.preventDefault();
        toggleFavorite(data.favorite);
        return;
      }
      if (data.paper !== undefined) {
        event.preventDefault();
        $$('dialog[open]').forEach(dialog => { if (dialog.id !== 'paperDialog') closeDialog(dialog); });
        showPaper(data.paper);
        return;
      }
      if (data.acc !== undefined) {
        event.preventDefault();
        const open = target.getAttribute('aria-expanded') === 'true';
        target.setAttribute('aria-expanded', String(!open));
        if (target.nextElementSibling) target.nextElementSibling.hidden = open;
      }
    });

    document.addEventListener('change', event => {
      const target = event.target;
      if (target.dataset?.compare) toggleCompare(target.dataset.compare, target);
    });
    document.addEventListener('submit', event => {
      if (event.target.id !== 'librarySearchForm') return;
      event.preventDefault();
      clearTimeout(searchTimer);
      state.filters.q = $('#keywordSearch')?.value || '';
      renderResults();
    });
    document.addEventListener('input', event => {
      const target = event.target;
      if (target.id === 'keywordSearch') {
        clearTimeout(searchTimer);
        const value = target.value;
        searchTimer = setTimeout(() => { state.filters.q = value; renderResults(); }, 130);
      } else if (target.id === 'globalSearch') {
        clearTimeout(globalSearchTimer);
        globalSearchTimer = setTimeout(renderGlobalSearch, 90);
      }
    });
    document.addEventListener('keydown', event => {
      const tag = document.activeElement?.tagName || '';
      if (event.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(tag) && !$$('dialog[open]').length) {
        event.preventDefault();
        if (state.view === 'library' && $('#keywordSearch')) $('#keywordSearch').focus();
        else showSearch();
      } else if (event.key === 'Escape' && $('#exportMenu')) {
        event.preventDefault();
        const trigger = $('#exportMenu').previousElementSibling;
        $('#exportMenu')?.remove();
        trigger?.focus?.({ preventScroll: true });
      }
    });
    window.addEventListener('popstate', () => {
      const nextView = syncStateFromLocation();
      navigate(nextView, false);
    });
  }

  function initializeApp() {
    hydrateIcons();
    bindEvents();
    initializeOverlayShortcuts();
    initReveal($('.ftr'));
    load();
  }

  async function loadDataset() {
    const response = await fetch('./data.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('data');
    return response.json();
  }

  async function load() {
    try {
      const data = await loadDataset();
      if (!Array.isArray(data.papers) || !Array.isArray(data.issues)) throw new Error('schema');
      state.data = { ...data, meta: data.meta || {} };
      state.favorites = new Set([...state.favorites].filter(id => paperById(id)));
      storeFavorites();
      render();
      const requestedPaper = params.get('paper');
      if (requestedPaper && paperById(requestedPaper)) showPaper(requestedPaper);
      else if (location.hash && state.view === 'overview') {
        const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (target) requestAnimationFrame(() => { target.scrollIntoView(); target.focus?.({ preventScroll: true }); });
      }
    } catch {
      $('#updatedAt').textContent = '数据暂时不可用';
      $('.v3-bootstrap-state', $('#mainContent'))?.remove();
      $('#mainContent').innerHTML = `<div class="error-state">${icon('info', 24)}<h3>文献暂时没有加载成功</h3><p>请确认网络连接后重试；页面不会用演示数据替代真实文献。</p><button class="btn pri" type="button" data-action="retry">重新加载</button></div>`;
    }
  }

  initializeApp();
})();


