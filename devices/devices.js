(() => {
  const issue = deviceIssue;
  const get = id => document.getElementById(id);
  const set = (id, value) => { get(id).textContent = value; };
  const date = value => value.replaceAll('-', '.');
  const range = date(issue.start) + ' — ' + date(issue.end);
  const topics = new Map([['', '全部'], ['CFET', 'CFET'], ['MOSFET', '新一代 MOSFET']]);
  const statuses = { partial: '检索尚不完整', none: '未发现实质性进展', progress: '有新进展' };
  set('range', range);
  set('number', issue.number);
  set('checked', date(issue.checked));
  set('total', String(issue.studies.length).padStart(2, '0'));
  set('status', statuses[issue.coverage] || statuses.partial);
  set('headline', issue.headline);
  set('finding', issue.finding);
  set('issue-link', '第 ' + issue.number + ' 期　' + range + '　↑');
  function add(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  }
  function render(study, index) {
    const article = add(get('cards'), 'article');
    article.dataset.topic = study.topic;
    const side = add(article, 'div', '', 'identity-panel');
    add(side, 'p', topics.get(study.topic) + '　/　' + study.label, 'kicker');
    const heading = add(side, 'h3', study.title);
    heading.id = 'study-' + index;
    article.setAttribute('aria-labelledby', heading.id);
    add(side, 'p', study.source, 'byline');
    add(side, 'p', study.kind + '　' + date(study.date), 'byline');
    const meta = add(side, 'dl');
    for (const [term, detail] of [['出版类型', study.publication], ['证据类型', study.evidence], ['核查深度', study.depth]]) {
      add(meta, 'dt', term);
      add(meta, 'dd', detail);
    }
    const content = add(article, 'div', '', 'observations');
    for (const [name, value] of [['结构',study.structure], ['机制',study.mechanism], ['指标',study.metrics], ['制造',study.manufacturing], ['局限',study.limit]]) {
      const row = add(content, 'div');
      add(row, 'h4', name);
      if (typeof value === 'string') add(row, 'p', value);
      else {
        const metrics = add(row, 'div', '', 'measurements');
        for (const [subject, entries] of value) {
          add(metrics, 'h5', subject);
          const list = add(metrics, 'dl');
          for (const [label, reading, conditions] of entries) {
            const record = add(list, 'div');
            add(record, 'dt', label);
            const result = add(record, 'dd');
            add(result, 'strong', reading);
            add(result, 'span', conditions);
          }
        }
      }
    }
    const refs = add(content, 'footer');
    for (const [name, url] of study.links) {
      const link = add(refs, 'a', name + ' ↗');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  }
  issue.studies.forEach(render);
  for (const nav of document.querySelectorAll('.topics')) {
    const order = nav.closest('.ribbon') ? ['CFET', '', 'MOSFET'] : topics.keys();
    for (const topic of order) {
      const name = topics.get(topic);
      const link = add(nav, 'a', name);
      link.href = (topic ? '?topic=' + topic : '?') + '#studies';
      link.dataset.filter = topic;
    }
  }
  function filter() {
    const current = (new URLSearchParams(location.search).get('topic') || '').toUpperCase();
    for (const a of document.querySelectorAll('[data-filter]')) {
      if (a.dataset.filter === current) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    let count = 0;
    for (const card of get('cards').children) {
      card.hidden = Boolean(current && current !== card.dataset.topic);
      if (!card.hidden) count++;
    }
    set('count', '（' + count + '）');
    get('empty').hidden = count > 0;
  }
  filter();
  document.addEventListener('click', e => {
    const link = e.target.closest('a[data-filter], #empty a, #issue-link');
    if (!link || e.button || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || location.protocol === 'file:') return;
    e.preventDefault();
    if (location.href !== link.href) history.pushState(null, '', link.href);
    filter();
    const target = get(link.hash.slice(1));
    if (!target.contains(link) || link.closest('#empty')) target.focus({preventScroll:true});
    target.scrollIntoView();
  });
  window.addEventListener('popstate', filter);

  const menu = document.querySelector('.index-menu');
  document.addEventListener('click', e => {
    if (!e.target.closest('.index-menu summary')) menu.open = false;
  });
  document.addEventListener('focusin', e => {
    if (!menu.contains(e.target)) menu.open = false;
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  const photo = get('die-shot');
  document.querySelector('.photo-info').addEventListener('click', () => {
    photo.querySelector('img').src = 'ryzen-2048.webp';
    photo.showModal();
  });
  photo.addEventListener('click', e => {
    const box = photo.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) photo.close();
  });
})();