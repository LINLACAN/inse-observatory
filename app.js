'use strict';
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icons = {
    grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    book:'<path d="M12 5.5C9 3.5 5.5 3.5 3 4.5v15c2.5-1 6-1 9 1 3-2 6.5-2 9-1v-15c-2.5-1-6-1-9 1Z"/><path d="M12 5.5v15"/>',
    spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/><path d="m20 2 .7 1.3L22 4l-1.3.7L20 6l-.7-1.3L18 4l1.3-.7L20 2Z"/>',
    bookmark:'<path d="M6 3h12v18l-6-4-6 4V3Z"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.1"/>',
    arrow:'<path d="M4 12h15M14 7l5 5-5 5"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    close:'<path d="m5 5 14 14M5 19 19 5"/>',
    external:'<path d="M14 3h7v7m0-7L10 14"/><path d="M10 3H3v18h18v-7"/>',
    orbit:'<circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-35 12 12)"/><ellipse cx="12" cy="12" rx="4" ry="10" transform="rotate(-35 12 12)"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    layers:'<path d="m12 3 10 5-10 5L2 8l10-5Z"/><path d="m2 12 10 5 10-5M2 16l10 5 10-5"/>',
    compare:'<path d="M5 3v18M19 3v18M3 7h4m10 10h4M10 8h4M10 12h4M10 16h4"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.info}</svg>`;
  const hydrateIcons = (root = document) => $$('[data-icon]',root).forEach(el => {el.innerHTML = icon(el.dataset.icon);});
  const safeUrl = raw => {try{const u = new URL(raw);return ['https:','http:'].includes(u.protocol) ? u.href : '#';}catch{return '#';}};
  const link = (url, label, cls = '') => `<a class="${cls}" href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external')}</a>`;
  const asArray = value => Array.isArray(value) ? value : value ? [value] : [];
  const textValue = value => typeof value === 'string' ? value : Array.isArray(value) ? value.map(textValue).join('；') : value == null ? '未核实' : typeof value === 'object' ? Object.values(value).map(textValue).join(' · ') : String(value);
  const unique = values => [...new Set(values.filter(Boolean))];
  const dateText = date => date ? String(date).slice(0,10).replace(/-/g,'.') : '日期待核实';
  const dateISO = date => String(date || '').slice(0,10);
  const views = {overview:['动态总览','InSe 薄片生长研究动态','从生长条件到物理机制，为下一次实验积累证据。'],library:['论文库','论文库','按研究主题、制备方法、材料体系与发表年份筛选已核查论文。'],reading:['值得精读','值得精读','每期推荐 1—2 篇，附研究问题、关键数据与阅读路线。'],favorites:['我的收藏','我的收藏','收藏保存在本设备。清理浏览器数据可能清除收藏，请用导出备份。'],archive:['更新档案','更新档案',''],about:['追踪说明','追踪说明','本站的定位、证据符号、数据阅读规则与更新流程。']};
  const params = new URLSearchParams(location.search);
  const state = {view:views[params.get('view')] ? params.get('view') : 'overview',data:null,favorites:new Set(),compare:new Set(),cloud:false,authRequired:false,filters:{q:params.get('q')||'',topic:params.get('topic')||'',method:params.get('method')||'',material:params.get('material')||'',type:params.get('type')||'',period:params.get('period')||'',from:params.get('from')||'',to:params.get('to')||'',sort:params.get('sort')||'newest'}};
  let toastTimer, searchTimer, preferencesLoading=true, pendingOps={};
  try{const saved=JSON.parse(localStorage.getItem('inse-favorites-ops')||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))pendingOps=saved;}catch{}
  hydrateIcons();
  const toast = message => {$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3500);};
  const storeLocal = () => {try{localStorage.setItem('inse-favorites',JSON.stringify([...state.favorites]));}catch{}};
  const readLocal = () => {try{return JSON.parse(localStorage.getItem('inse-favorites')||'[]');}catch{return [];}};
  const getIssue = () => state.data?.issues?.[0];
  const paperById = id => state.data?.papers?.find(p=>p.id===id);
  const displayTitle = p => p.titleZh || p.title || '未命名论文';
  const sourceType = p => p.publicationType === 'preprint' ? '预印本' : '同行评议';
  const isSpace = p => asArray(p.topics).some(topic =>
    topic === '空间微重力' || topic === '空间与地面对照');
  const paperBadge = p => `<span class="badge ${p.publicationType==='preprint'?'preprint':''}">${p.publicationType==='preprint'?'预印本 · 未经同行评议':'同行评议论文'}</span>${isSpace(p)?'<span class="badge space">空间 / 地面对照</span>':''}`;
  const sourceLinks = p => {const sources=asArray(p.sources).map(s=>typeof s==='string'?{label:'原始来源',url:s}:s).filter(s=>s?.url);if(p.preprintUrl&&!sources.some(s=>s.url===p.preprintUrl))sources.push({label:'早期预印本（同一研究，未重复计数）',url:p.preprintUrl});return sources;};
  const metricItems = p => asArray(p.metrics).map(m=>typeof m==='string'?{label:'论文报告',value:m,conditions:'测试条件见原文'}:m);
  const refreshURL = () => {const p=new URLSearchParams();if(state.view!=='overview')p.set('view',state.view);for(const [k,v]of Object.entries(state.filters))if(v&&!(k==='sort'&&v==='newest'))p.set(k,v);history.replaceState(null,'',location.pathname+(p.size?'?'+p:''));};
  const closeMobile = () => setMenu(false);
  let viewSwitch = false;
  const navigate = view => {
    if (!views[view] || viewSwitch) return;
    const root = document.documentElement;
    const menuWasOpen = $('#menuDialog')?.open;
    closeMobile();
    if (view === state.view) return;
    root.classList.remove('is-cold');
    const swap = entering => {
      root.classList.toggle('vt-entering', entering);
      state.view = view;
      render();
      refreshURL();
      window.scrollTo({top:0,behavior:'instant'});
      root.classList.remove('vt-entering');
    };
    if (root.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches) { swap(false); return; }
    viewSwitch = true;
    const release = () => { viewSwitch = false; };
    const start = () => {
      const main = $('#mainContent');
      if (!root.classList.contains('fx-lite') && !root.classList.contains('fx-filter') && document.startViewTransition) {
        try {
          window.INSE_perf?.pingSwitch(1000);
          const transition = document.startViewTransition(() => swap(true));
          transition.finished.then(release, release);
          transition.ready.catch(() => {});
          transition.updateCallbackDone.catch(() => {});
          return;
        } catch { root.classList.remove('vt-entering'); }
      }
      if (root.classList.contains('fx-lite')) {
        const out = main.animate([{opacity:1},{opacity:0}], {duration:160,easing:'cubic-bezier(.4,0,.2,1)',fill:'both'});
        setTimeout(() => {
          out.cancel(); swap(false);
          const incoming = main.animate([{opacity:0},{opacity:1}], {duration:160,easing:'cubic-bezier(.4,0,.2,1)',fill:'both'});
          incoming.finished.then(() => { incoming.cancel(); release(); }, release);
        }, 160);
        return;
      }
      root.classList.add('fx-filter');
      const mobile = matchMedia('(max-width:767px)').matches;
      const scale = Number(getComputedStyle(root).getPropertyValue('--blur-k')) || 1;
      const blur = (mobile ? 6 : 11) * scale;
      const outMs = mobile ? 208 : 260, inMs = mobile ? 512 : 640;
      const out = main.animate([{opacity:1,filter:'blur(0px)',transform:'scale(1)'},{opacity:0,filter:`blur(${blur}px)`,transform:'scale(1.01)'}], {duration:outMs,easing:'cubic-bezier(.5,0,.9,.3)',fill:'both'});
      setTimeout(() => {
        out.cancel(); swap(true);
        const incoming = main.animate([{opacity:0,filter:`blur(${blur}px)`,transform:'scale(1.014)'},{opacity:1,filter:'blur(0px)',transform:'scale(1)'}], {duration:inMs,easing:'cubic-bezier(.16,1,.3,1)',fill:'both'});
        incoming.finished.then(() => { incoming.cancel(); release(); }, release);
      }, outMs);
    };
    if (menuWasOpen) setTimeout(start, 160); else start();
  };
  function updateCounts(){if(!state.data)return;$('#navCount').textContent=num(state.data.papers.length);$('#favoriteCount').textContent=state.favorites.size;$('#favoriteCount').hidden=!state.favorites.size;$$('[data-count="favorites"]').forEach(el=>el.textContent=num(state.favorites.size));$('#syncStatus').textContent='收藏保存在本设备';$('#updatedAt').textContent='资料截至 '+dateText(state.data.meta.updatedAt);}
  function latestRecommended(){const issue=getIssue();const ids=asArray(issue?.recommended);return ids.map(paperById).filter(Boolean).slice(0,2);}
  function options(values,current,allLabel){return `<option value="">${esc(allLabel)}</option>${values.map(v=>`<option value="${esc(v)}"${v===current?' selected':''}>${esc(v)}</option>`).join('')}`;}
  function filteredPapers(){const f=state.filters;const papers=state.data.papers.filter(p=>{const text=[p.title,p.titleZh,p.question,p.mechanism,p.method,p.journal,...asArray(p.materials),...asArray(p.topics),...asArray(p.tags)].join(' ').toLowerCase();if(f.q&&!f.q.toLowerCase().trim().split(/\s+/).every(t=>text.includes(t)))return false;if(filterValues('topic').length&&!filterValues('topic').some(t=>asArray(p.topics).includes(t)))return false;if(filterValues('method').length&&!filterValues('method').includes(p.method))return false;if(f.material&&!asArray(p.materials).includes(f.material))return false;if(f.type&&p.publicationType!==f.type)return false;const date=dateISO(p.date);if(f.from&&date<f.from)return false;if(f.to&&date>f.to)return false;if(f.period==='current'&&(date<dateISO(getIssue()?.start)||date>dateISO(getIssue()?.end)))return false;if(/^\d{4}$/.test(f.period)&&!date.startsWith(f.period))return false;if(f.period==='recent'){const threshold=new Date(dateISO(state.data.meta.updatedAt)+'T00:00:00Z');threshold.setUTCFullYear(threshold.getUTCFullYear()-2);if(date<threshold.toISOString().slice(0,10))return false;}return true;});return papers.sort(f.sort==='oldest'?(a,b)=>String(a.date).localeCompare(String(b.date)):f.sort==='title'?(a,b)=>displayTitle(a).localeCompare(displayTitle(b),'zh'):(a,b)=>String(b.date).localeCompare(String(a.date)));}
  function renderResults(){if(state.view==='overview'){$('#overviewFeed').innerHTML=rowList(filteredPapers().slice(0,5));$$('[data-topic]').forEach(b=>b.classList.toggle('on',b.dataset.topic===state.filters.topic));refreshURL();return;}const target=$('#paperResults');if(!target)return;const papers=filteredPapers();target.className='cards'+(layoutMode==='list'?' list-mode':'');target.innerHTML=papers.length?papers.map(paperCard).join(''):empty('试试减少筛选条件，或重新检索关键词。','没有匹配的研究');$('#resultCount').textContent=`找到 ${num(papers.length)} 篇 / 收录 ${state.data.papers.length} 篇`;const filters=[];for(const key of ['topic','method'])for(const value of filterValues(key))filters.push([key,value,value]);for(const key of ['q','material','type','period','from','to'])if(state.filters[key])filters.push([key,state.filters[key],key==='type'?(state.filters[key]==='preprint'?'预印本':'同行评议'):key==='period'?state.filters[key]==='current'?'本期发表':state.filters[key]==='recent'?'近两年':state.filters[key]==='custom'?'自定义日期':state.filters[key]+' 年':state.filters[key]]);$('#activeFilters').innerHTML=filters.map(([key,value,label])=>`<button class="chip fill" data-remove-filter="${key}" data-remove-value="${esc(value)}" aria-label="移除筛选：${esc(label)}">${esc(label)} ${icon('close')}</button>`).join('');updateCatalogResults(papers.length,filters.length);const custom=$('#customDates');if(custom)custom.hidden=state.filters.period!=='custom';renderTray();hydrateIcons(target);hydratePhotos(target);refreshURL();}
  function setFilter(key,value){state.filters[key]=value;if(key==='period'&&value!=='custom'){state.filters.from='';state.filters.to='';}if(state.view==='library'){const custom=$('#customDates');if(custom)custom.hidden=state.filters.period!=='custom';$$('.ls-cats [data-topic]').forEach(b=>b.classList.toggle('on',(b.dataset.topic||'')===(state.filters.topic||'')));renderResults();}else renderResults();}
  function resetFilters(){clearTimeout(searchTimer);state.filters={q:'',topic:'',method:'',material:'',type:'',period:'',from:'',to:'',sort:'newest'};if(state.view==='library')$$('.ls-cats [data-topic]').forEach(b=>b.classList.toggle('on',(b.dataset.topic||'')===''));renderPreservingFilters();refreshURL();}
  function persistPending(){try{localStorage.setItem('inse-favorites-ops',JSON.stringify(pendingOps));}catch{}}
  function withOps(base,operations){const result=new Set(asArray(base).filter(id=>paperById(id)));for(const [id,on]of Object.entries(operations)){if(!paperById(id))continue;on?result.add(id):result.delete(id);}return result;}
  function refreshFavoriteUI(){updateCounts();$$('[data-favorite]').forEach(b=>{const id=b.dataset.favorite,active=state.favorites.has(id);b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',(active?'取消收藏':'收藏')+'：'+displayTitle(paperById(id)||{}));});if(state.view==='favorites')render();}
  function toggleFavorite(id){if(!paperById(id))return;const desired=!state.favorites.has(id);desired?state.favorites.add(id):state.favorites.delete(id);if(desired)favoriteDates[id]=new Date().toISOString();else delete favoriteDates[id];try{localStorage.setItem('inse-favorite-dates',JSON.stringify(favoriteDates));}catch{}pendingOps[id]=desired;persistPending();storeLocal();refreshFavoriteUI();queueSync();}
  function queueSync(notify=false){state.cloud=false;state.authRequired=false;storeLocal();persistPending();updateCounts();if(notify)toast('收藏保存在本设备，可通过导出收藏备份。');return Promise.resolve();}
  function toggleCompare(id,checkbox){if(!paperById(id))return;if(state.compare.has(id))state.compare.delete(id);else if(state.compare.size<3)state.compare.add(id);else{if(checkbox)checkbox.checked=false;syncCompareUI();toast('最多同时对比 3 篇论文。');return;}renderTray();}
  function renderTray(){syncCompareUI();const papers=[...state.compare].map(paperById).filter(Boolean);$('#compareTray').hidden=!papers.length;$('#compareTray').innerHTML=`<span class="mono">对比 <b>${papers.length}</b> / 3</span><div class="slot">${papers.map(p=>`<button data-remove-compare="${esc(p.id)}" aria-label="移除对比：${esc(displayTitle(p))}"><span>${esc(displayTitle(p))}</span>${icon('close')}</button>`).join('')}${papers.length<3?'<span class="e">+ 再选 '+(3-papers.length)+' 篇</span>':''}</div><button class="tray-clear" id="clearCompare">清空</button><button class="btn red sm" id="openCompare"${papers.length<2?' disabled':''}>开始对比 ${icon('arrow')}</button>`;document.body.classList.toggle('has-compare',!!papers.length);}
  function detailSection(num,title,content,warning=false){return `<section class="detail-section${warning?' warning':''}"><h3><b>${String(num).padStart(2,'0')}</b>${esc(title)}</h3><div>${content}</div></section>`;}
  function getExportPapers(favs=false){if(!state.data){toast('文献尚未载入，请稍后再导出。');return [];}if(favs||state.view==='favorites')return state.data.papers.filter(p=>state.favorites.has(p.id));if(state.view==='reading')return latestRecommended();return filteredPapers();}
  function download(format='json',favs=false){const papers=getExportPapers(favs);if(!papers.length){toast('当前没有可以导出的论文。');return;}let content,mime,ext;if(format==='bibtex'){const clean=v=>String(v||'').replace(/[{}\\]/g,' ').replace(/\s+/g,' ');content='% 仅导出已核实的题名、来源、日期与 DOI；缺失作者等字段不补写。\n\n'+papers.map(p=>`@${p.publicationType==='preprint'?'misc':'article'}{${p.id},\n  title = {${clean(p.title)}},\n  ${p.publicationType==='preprint'?'howpublished':'journal'} = {${clean(p.journal)}},\n  year = {${String(p.date||'').slice(0,4)}},\n${p.doi?'  doi = {'+clean(p.doi)+'},\n':''}  url = {${clean(p.url)}},\n  note = {Curated record. Author metadata not yet verified.}\n}`).join('\n\n');mime='application/x-bibtex';ext='bib';}else{content=JSON.stringify({exportedAt:new Date().toISOString(),scope:'InSe 薄片生长研究动态 · 当前筛选结果',note:'原始论文为准；缺失内容未补造。',papers},null,2);mime='application/json';ext='json';}const blob=new Blob([content],{type:mime+';charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`InSe-${favs?'favorites':'papers'}-${new Date().toISOString().slice(0,10)}.${ext}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(`已导出 ${papers.length} 篇${format==='bibtex'?'，未核实作者字段留空':''}。`);}
  function exportMenu(button){
    const menu = $('#exportMenu');
    if (menu?.previousElementSibling === button) { menu.remove(); return; }
    menu?.remove();
    let wrap = button.parentElement;
    if (!wrap.classList.contains('export-wrap')) {
      wrap = document.createElement('div');
      wrap.className = 'export-wrap';
      button.replaceWith(wrap);
      wrap.append(button);
    }
    wrap.insertAdjacentHTML('beforeend','<div class="export-menu" id="exportMenu"><button data-export="json">JSON · 完整研究卡片</button><button data-export="bibtex">BibTeX · 引用基本信息</button></div>');
    wrap.querySelector('[data-export]').focus({preventScroll:true});
  }
  document.addEventListener('click',event=>{const target=event.target.closest('button,a');if(!target)return;if(target.dataset.view){event.preventDefault();navigate(target.dataset.view);return;}if(target.dataset.action==='menu-close'){closeMobile();$('#menuToggle').focus();return;}if(target.dataset.category){state.filters.topic=target.dataset.category;navigate('library');return;}if(target.dataset.paper){showPaper(target.dataset.paper);return;}if(target.dataset.favorite){toggleFavorite(target.dataset.favorite);return;}if(target.dataset.topic!==undefined){setFilter('topic',target.dataset.topic);return;}if(target.dataset.close){closeDialog($('#'+target.dataset.close));return;}if(target.dataset.export){download(target.dataset.export);$('#exportMenu')?.remove();return;}if(target.id==='exportButton'||target.dataset.action==='export-papers'){exportMenu(target);return;}if(target.id==='resetFilters'||target.dataset.action==='reset'){resetFilters();return;}if(target.id==='openCompare'){showComparison();return;}if(target.id==='clearCompare'){state.compare.clear();$$('[data-compare]').forEach(c=>c.checked=false);$$('.paper-card.selected').forEach(c=>c.classList.remove('selected'));renderTray();return;}if(target.id==='menuToggle'){setMenu(true);return;}if(target.dataset.action==='space-focus'){state.filters.topic='空间微重力';state.view='library';render();refreshURL();return;}if(target.dataset.action==='export-favorites'){download('json',true);return;}if(target.dataset.action==='retry-sync'){retrySync();return;}if(target.dataset.action==='retry'){load();return;}if(!target.closest('.export-wrap'))$('#exportMenu')?.remove();});
  document.addEventListener('change',event=>{const target=event.target;if(target.dataset.filter){setFilter(target.dataset.filter,target.value);return;}if(target.dataset.compare){toggleCompare(target.dataset.compare,target);return;}if(target.id==='sortSelect'){state.filters.sort=target.value;renderResults();}});
  document.addEventListener('input',event=>{if(event.target.id==='keywordSearch'){clearTimeout(searchTimer);const value=event.target.value;searchTimer=setTimeout(()=>{state.filters.q=value;renderResults();},130);}});
  document.addEventListener('keydown',event=>{if(event.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&!$$('dialog[open]').length){const search=$('#keywordSearch');if(search){event.preventDefault();search.focus();}}if(event.key==='Escape'){closeMobile();$('#exportMenu')?.remove();}});
    $$('dialog').forEach(dialog=>{dialog.addEventListener('click',e=>{if(e.target===dialog){const box=dialog.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)closeDialog(dialog);}});dialog.addEventListener('close',()=>{if(!$$('dialog[open]').length)document.body.classList.remove('dialog-open');});});
  async function retrySync(){return queueSync(true);}
  async function load(){try{const data=await loadDataset();if(!Array.isArray(data.papers)||!Array.isArray(data.issues))throw Error('schema');state.data={...data,meta:data.meta||{}};state.cloud=false;state.authRequired=false;state.favorites=withOps(readLocal(),pendingOps);storeLocal();pendingOps={};persistPending();preferencesLoading=false;$('#updatedAt').textContent='资料截至 '+dateText(state.data.meta.updatedAt);render();const paper=params.get('paper');if(paper&&paperById(paper))showPaper(paper);}catch{preferencesLoading=false;$('#updatedAt').textContent='数据暂时不可用';$('#mainContent').innerHTML='<div class="error-state">'+icon('info')+'<h3>文献暂时没有加载成功</h3><p>请通过网站服务器访问本页面，并确认 data.json 已随网页上传。页面不会用演示数据替代真实文献。</p><button class="button secondary" data-action="retry">重新加载</button></div>';}}

  let activePaperId=null;
  let layoutMode='grid', compareDifferences=false, globalSearchTimer;
  let favoriteDates={};
  try{layoutMode=localStorage.getItem('inse-layout')==='list'?'list':'grid';favoriteDates=JSON.parse(localStorage.getItem('inse-favorite-dates')||'{}')||{};}catch{}


  function chipList(values,limit=3){return asArray(values).slice(0,limit).map(t=>`<span class="chip">${esc(t)}</span>`).join('');}

  function evidenceBadge(kind,label=''){const labels={measured:'实测结果',author:'作者解释／模型提取',editor:'编辑归纳',unverified:'未核实'};return `<span class="evl"><span class="ev ${kind}" aria-hidden="true"></span><span>${esc(label||labels[kind])}</span></span>`;}

  function filterOption(key,value,label,count){return `<label class="opt"><input type="checkbox" data-multi-filter="${key}" value="${esc(value)}"${filterValues(key).includes(value)?' checked':''}><span>${esc(label||value)}</span><em class="mono">${num(count)}</em></label>`;}

  function filterValues(key){return String(state.filters[key]||'').split('|').filter(Boolean);}

  function issueOrdinal(issue=getIssue()){return num(Math.max(1,state.data.issues.length-state.data.issues.findIndex(i=>i.id===issue?.id)));}

  function legendMarkup(){return `<div class="evidence-legend">${evidenceBadge('measured')}${evidenceBadge('author')}${evidenceBadge('editor')}${evidenceBadge('unverified')}</div>`;}

  function metricEvidence(p,m,index=0){const explicit=m.evidenceType||m.evidence;if(['measured','author','editor','unverified'].includes(explicit))return explicit;if(/THz|模型|Drude|拟合|本征|DFT|第一性原理|计算/i.test(m.label||''))return 'author';if(/^未|^暂无|^不提供/.test(m.value||''))return 'unverified';if(/摘要报告/.test(m.value||'')&&/未核实/.test(m.value||''))return 'unverified';return 'measured';}

  function metricMarkup(p,m,cls='met'){const kind=metricEvidence(p,m);const value=textValue(m.value);const split=value.match(/^([约≈<>≤≥\d.\s,×→–—:+/⁰¹²³⁴⁵⁶⁷⁸⁹-]+)(.*)$/u);const short=split&&split[1].trim().length<24&&split[2].length<35;return `<div class="${cls}"><div class="lbl">${evidenceBadge(kind)}<span class="mono g">${esc(m.label)}</span></div>${short?`<div class="metric-line"><strong class="num metric-value">${esc(split[1].trim())}</strong><span class="unit">${esc(split[2].trim())}</span></div>`:`<p class="metric-value value-copy long">${esc(value)}</p>`}<p class="cond">${esc(m.conditions||'测试条件未完整核实，请核查原文。')}</p></div>`;}

  function num(value){return String(value).padStart(2,'0');}

  function pageHead(view,count,label='RECORDS'){
    return `<section class="phead v3-page-head"><div class="crumb mono g">研究追踪 <span>/</span> <b>${views[view][0]}</b></div>
      <div class="v3-page-title"><div><h1 class="display h1 lines"><span class="ln"><span>${titleDot(views[view][1])}</span></span></h1><p class="lead">${views[view][2]}</p></div>
      <div class="v3-page-count"><span class="num" data-count>${num(count)}</span><span class="mono g">${label}</span></div></div></section>`;
  }

  function paperChips(p){return `<span class="chip m${p.publicationType==='preprint'?' preprint':''}">${p.publicationType==='preprint'?'预印本 · 未同行评议':'同行评议论文'}</span>${isSpace(p)?'<span class="chip m">空间 / 地面对照</span>':''}`;}


  function rowList(papers){return papers.map(p=>`<button class="row" data-paper="${esc(p.id)}"><time class="mono g" datetime="${dateISO(p.date)}">${dateText(p.date)}</time><span class="t">${esc(displayTitle(p))}<span class="en" lang="en">${esc(p.title)}</span></span><span class="journal small">${esc(p.journal)}</span><span class="chip method">${esc(shortMethod(p))}</span>${icon('arrow')}</button>`).join('');}

  function shortMethod(p) {
    const method = String(p.method || '').trim();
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

  function titleDot(title){return esc(title)+'<span class="reddot" aria-hidden="true"></span>';}

  function comparisonGroups(){return [['基本信息',[['发表与版本',p=>p.journal+' / '+dateText(p.date)+' / '+sourceType(p)],['材料与制备',p=>asArray(p.materials).join(' / ')+' / '+p.method],['研究问题',p=>textValue(p.question)]]],['生长与实验',[['实验设计',p=>textValue(p.design)],['可复现实验方法',p=>textValue(p.reproducibility)]]],['性能与物理机制',[['性能数据与测试条件',p=>metricItems(p).map(m=>m.label+'：'+textValue(m.value)+'；'+m.conditions).join('\n')],['关键物理机制',p=>textValue(p.mechanism)]]],['证据与局限',[['局限性',p=>textValue(p.limitations)],['与既有研究差异',p=>textValue(p.difference)],['来源核查深度',p=>textValue(p.sourceAccess)]]]];}

  async function copyText(text,message='已复制。'){try{await navigator.clipboard.writeText(text);toast(message);}catch{toast('复制未完成，请使用原始来源链接手动复制。');}}

  function exportComparison(){const papers=[...state.compare].map(paperById).filter(Boolean),rows=[['比较维度',...papers.map(displayTitle)]];comparisonGroups().forEach(([group,items])=>items.forEach(([label,fn])=>rows.push([group+' / '+label,...papers.map(fn)])));const csv='\uFEFF'+rows.map(row=>row.map(cell=>'"'+String(cell??'').replaceAll('"','""')+'"').join(',')).join('\r\n');saveDownload(csv,'text/csv','InSe-comparison.csv');toast('已导出对比表，保留研究条件与局限。');}


  function highlight(raw,q){const terms=String(q||'').trim().split(/\s+/).filter(Boolean);if(!terms.length)return esc(raw);const pattern=terms.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');const re=new RegExp('('+pattern+')','gi');return String(raw||'').split(re).map((t,i)=>i%2?'<mark>'+esc(t)+'</mark>':esc(t)).join('');}

  function initializeRedesign(){document.addEventListener('click',event=>{const target=event.target.closest('button,a');if(!target)return;const action=target.dataset.action;let handled=true;if(target.dataset.view){filterOpen(false);if($('#searchDialog').open)closeDialog($('#searchDialog'));handled=false;}else if(target.id==='menuToggle'){setMenu(true);}else if(target.id==='searchToggle')showSearch();else if(target.id==='filterToggle')filterOpen(true);else if(action==='close-filters')filterOpen(false);else if(target.dataset.layout){layoutMode=target.dataset.layout;try{localStorage.setItem('inse-layout',layoutMode);}catch{}renderResults();$$('[data-layout]').forEach(b=>{b.classList.toggle('on',b.dataset.layout===layoutMode);b.setAttribute('aria-pressed',String(b.dataset.layout===layoutMode));});}else if(target.dataset.material!==undefined){state.filters.material=state.filters.material===target.dataset.material?'':target.dataset.material;renderPreservingFilters();refreshURL();}else if(target.dataset.year){state.filters.period=target.dataset.year;state.filters.from='';state.filters.to='';renderPreservingFilters();refreshURL();}else if(target.dataset.removeFilter){const key=target.dataset.removeFilter,value=target.dataset.removeValue;if(value!==undefined)state.filters[key]=filterValues(key).filter(v=>v!==value).join('|');else state.filters[key]='';renderPreservingFilters();refreshURL();}else if(target.dataset.removeCompare){state.compare.delete(target.dataset.removeCompare);$$('[data-compare]').forEach(el=>el.checked=state.compare.has(el.dataset.compare));$$('[data-card-id]').forEach(el=>el.classList.toggle('selected',state.compare.has(el.dataset.cardId)));renderTray();if($('#compareDialog').open){if(state.compare.size<2)closeDialog($('#compareDialog'));else showComparison();}}else if(target.dataset.paperStep){const index=state.data.papers.findIndex(p=>p.id===activePaperId);showPaper(state.data.papers[(index+Number(target.dataset.paperStep)+state.data.papers.length)%state.data.papers.length].id);}else if(target.dataset.searchPaper){closeDialog($('#searchDialog'));showPaper(target.dataset.searchPaper);}else if(target.dataset.searchTopic){state.filters.topic=target.dataset.searchTopic;closeDialog($('#searchDialog'));navigate('library');}else if(action==='search-library'){state.filters.q=$('#globalSearch').value;closeDialog($('#searchDialog'));navigate('library');}else if(action==='copy-paper'){const p=paperById(activePaperId);copyText(p?.doi?'https://doi.org/'+p.doi:p?.url||'','已复制论文来源。');}else if(action==='copy-favorite-dois'){copyText(state.data.papers.filter(p=>state.favorites.has(p.id)&&p.doi).map(p=>'https://doi.org/'+p.doi).join('\n'),'已复制收藏论文 DOI。');}else if(action==='compare-favorites'){const ids=[...state.favorites].slice(0,3);if(ids.length<2)toast('至少收藏两篇论文后再对比。');else{state.compare=new Set(ids);renderTray();showComparison();}}else if(action==='export-comparison')exportComparison();else if(action==='add-comparison'){closeDialog($('#compareDialog'));navigate('library');}else handled=false;if(handled){event.preventDefault();event.stopImmediatePropagation();}},true);document.addEventListener('change',event=>{const el=event.target;if(el.dataset.multiFilter){const key=el.dataset.multiFilter;const selected=new Set(filterValues(key));el.checked?selected.add(el.value):selected.delete(el.value);state.filters[key]=[...selected].join('|');renderResults();}if(el.id==='differencesOnly'){compareDifferences=el.checked;showComparison();}},true);document.addEventListener('submit',event=>{if(event.target.id==='librarySearchForm'){event.preventDefault();clearTimeout(searchTimer);state.filters.q=$('#keywordSearch').value;renderResults();}});document.addEventListener('input',event=>{if(event.target.id==='globalSearch'){clearTimeout(globalSearchTimer);globalSearchTimer=setTimeout(renderGlobalSearch,100);}});document.addEventListener('keydown',event=>{if(event.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&!$$('dialog[open]').length){event.preventDefault();event.stopImmediatePropagation();showSearch();}if(event.key==='Escape'&&document.body.classList.contains('filters-open')){event.preventDefault();filterOpen(false);}if(event.key==='Escape' && $('#exportMenu')){event.preventDefault();$('#exportMenu').previousElementSibling?.focus();$('#exportMenu')?.remove();}else if(event.key==='Escape')closeMobile();},true);}

  function parameterMarkup(p){return `<div class="params">${String(p.reproducibility||'复现参数未完整核实').split(/[；;]/).filter(Boolean).map((text,i)=>`<div><span class="mono">${num(i+1)}</span><p>${esc(text)}</p></div>`).join('')}</div>`;}


  function renderPreservingFilters(){const open=document.body.classList.contains('filters-open'),scrollTop=$('#filterPanel')?.scrollTop||0;render();if(open&&state.view==='library'){filterOpen(true);$('#filterPanel').scrollTop=scrollTop;}}

  function saveDownload(content,mime,name){const url=URL.createObjectURL(new Blob([content],{type:mime+';charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

  function showSearch(){if(!state.data)return;$('#globalSearch').value=state.filters.q;renderGlobalSearch();showDialog($('#searchDialog'));$('#globalSearch').focus();}

  function syncCompareUI(){$$('[data-compare]').forEach(input=>{const id=input.dataset.compare,selected=state.compare.has(id),label=input.closest('.cmp');input.checked=selected;input.setAttribute('aria-label',(selected?'移出对比：':'加入对比：')+displayTitle(paperById(id)||{}));label?.classList.toggle('on',selected);const copy=label?.querySelector('span');if(copy)copy.textContent=selected?'已加入对比':'加入对比';});$$('[data-card-id]').forEach(card=>card.classList.toggle('selected',state.compare.has(card.dataset.cardId)));}

  function updateNavigation() {
    document.body.dataset.view = state.view;
    $$('.nav-button, .header-favorite').forEach(button => {
      const selected = button.dataset.view === state.view;
      button.classList.toggle('on', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    $("[data-menu-count='reading']").textContent = num(latestRecommended().length);
    $("[data-menu-count='archive']").textContent = num(state.data.issues.length);
    const issue = getIssue();
    const progress = issue?.status === 'progress';
    $('#menuIssue').innerHTML = `
      <a href="?view=archive" data-view="archive" class="v3-menu-issue on-photo pcard">
        ${issuePhoto(issue, {scrim:'tb'})}
        <div class="v3-issue-top"><span class="mono">最新一期 · ${issueOrdinal()}</span>
          <span class="chip glass">${progress?'<span class="led"><i></i></span>本期有新进展':'本期无重大进展'}</span></div>
        <div class="v3-issue-foot"><div><p class="mono">${dateText(issue?.start)} — ${dateText(issue?.end)}</p>
          <h3 class="display h3">${esc(issue?.title || '研究核查记录')}</h3>
          <p class="small">新增 ${asArray(issue?.newPaperIds).length} 篇 · 推荐精读 ${latestRecommended().length} 篇</p></div>
          <span class="go">${icon('arrow')}</span></div>
      </a>
      <div class="v3-menu-box"><a class="link" href="?view=overview#new-papers" data-candidate-link>新论文线索 ${icon('external')}</a><span class="small">每周五自动检索</span></div>
      <div class="v3-menu-box"><div><span class="mono dk">导出文献</span><p class="small">BibTeX / JSON</p></div><button class="btn sm out dk" data-action="export-papers">${icon('download')} 导出</button></div>`;
  }

  function setMenu(open) {
    const menu = $('#menuDialog');
    const button = $('#menuToggle');
    if (open && state.data && !menu.open) {
      showDialog(menu);
      button.setAttribute('aria-expanded', 'true');
      hydratePhotos(menu);
    } else if (!open && menu.open) {
      closeDialog(menu);
      button.setAttribute('aria-expanded', 'false');
    }
  }

  function filterOpen(open) {
    const panel = $('#filterPanel');
    const toggle = $('#filterToggle');
    const wasOpen = document.body.classList.contains('filters-open');
    open = Boolean(open && panel && matchMedia('(max-width: 767px)').matches);
    panel?.classList.toggle('mobile-open', open);
    toggle?.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('filters-open', open);
    const nonModal = [$('#siteHeader'), $('.ftr'), $('#compareTray'), $('.skip-link')];
    if (panel) {
      // The filter lives inline at desktop widths. In the mobile sheet its siblings are inert.
      for (let branch = panel; branch !== $('#main') && branch.parentElement; branch = branch.parentElement) {
        nonModal.push(...[...branch.parentElement.children].filter(el => el !== branch));
      }
      if (open) {
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
      } else {
        panel.removeAttribute('role');
        panel.removeAttribute('aria-modal');
      }
    }
    nonModal.forEach(el => { if (el) el.inert = open; });
    if (open && !panel.contains(document.activeElement)) panel.querySelector('[data-action="close-filters"]')?.focus({preventScroll:true});
    if (wasOpen && !open) toggle?.focus({preventScroll:true});
  }

  function render() {
    if (!state.data) return;
    stopFeedPreview();
    updateNavigation();
    const handlers = {overview, library, reading, favorites, archive, about};
    const main = $('#mainContent');
    const openingHero = $('#openingHero');
    if (openingHero && state.view === 'overview') {
      const view = document.createElement('template');
      view.innerHTML = overview();
      const generated = view.content.querySelector('.hero.home');
      if (generated) {
        openingHero.removeAttribute('id');
        const continuation = generated.parentElement;
        generated.remove();
        openingHero.parentElement.append(...continuation.childNodes);
      } else main.innerHTML = overview();
      $('.v3-bootstrap-state', main)?.remove();
    } else main.innerHTML = handlers[state.view]();
    document.documentElement.classList.remove('v3-boot-loading');
    updateCounts();
    if (state.view === 'library') renderResults();
    renderTray();
    hydrateIcons();
    hydratePhotos(main);
    initReveal(main);
    refreshNavTheme();
    mountCandidateFeed();
  }

  function showDialog(dialog) {
    if (!dialog.open) dialog.showModal();
    document.body.classList.add('dialog-open');
  }

  function closeDialog(dialog) {
    if (dialog?.open) dialog.close();
    if (!$('dialog[open]')) document.body.classList.remove('dialog-open');
  }

  function photo(name, options = {}) {
    const meta = window.INSE_PHOTOS?.[name];
    if (!meta) return '';
    const focal = (options.focal || meta.focal).join(' ');
    const sizes = options.sizes || (options.hero ? heroSizes : '(max-width: 767px) calc(100vw - 32px), 640px');
    const set = ext => meta.widths.map(w => `./photos/${name}-${w}.${ext} ${w}w`).join(', ');
    const scrim = options.scrim ? ' scrim-' + options.scrim : '';
    const alt = options.alt === true ? meta.alt : options.alt || '';
    const priority = options.hero ? 'loading="eager" fetchpriority="high"' : options.eager ? 'loading="eager"' : 'loading="lazy"';
    const variant = options.hero ? ' ph-hero' : '';
    return `<figure class="ph${scrim}${variant}" data-photo="${name}" data-focal="${focal}">
      <picture><source type="image/avif" srcset="${set('avif')}" sizes="${sizes}">
      <img src="./photos/${name}-640.webp" srcset="${set('webp')}" sizes="${sizes}" width="${meta.w}" height="${meta.h}" alt="${esc(alt)}" style="object-position:${focal.replace(' ', '% ')}%" ${priority} decoding="async"></picture>
    </figure>`;
  }

  function paperPhoto(paper, options = {}, usedSet) {
    return photo(window.INSE_photoFor(paper, usedSet), options);
  }

  function issuePhoto(issue, options = {}) {
    const first = paperById(asArray(issue?.recommended)[0]);
    return first ? paperPhoto(first, options) : photo('crystal-specimen', options);
  }

  function hydratePhotos(root = document) {
    window.INSEVisual.photos(root);
  }

  function initReveal(root = document) {
    window.INSEVisual.reveal(root, state.view);
  }

  function refreshNavTheme() {
    window.INSEVisual.nav();
  }

  const heroSizes = '100vw';
  let feedFrame = 0;
  let previewRow = null;
  let mouseX = 0, mouseY = 0, previewX = 0, previewY = 0;

  function stopFeedPreview() {
    cancelAnimationFrame(feedFrame);
    feedFrame = 0;
    previewRow = null;
    $('.ed-feed-peek')?.classList.remove('on');
  }

  function trackFeedPreview(event) {
    if (event.pointerType !== 'mouse' || !matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches) return;
    const row = event.target.closest('#overviewFeed [data-paper]');
    const preview = $('.ed-feed-peek');
    if (!row || !preview) { if (previewRow) stopFeedPreview(); return; }
    const paper = paperById(row.dataset.paper);
    if (!paper) return;
    mouseX = Math.min(event.clientX + 22, innerWidth - preview.offsetWidth - 16);
    mouseY = Math.min(event.clientY + 22, innerHeight - preview.offsetHeight - 16);
    if (row !== previewRow) {
      if (!previewRow) { previewX = mouseX; previewY = mouseY; }
      previewRow = row;
      preview.innerHTML = paperPhoto(paper, {eager:true, sizes:'280px'});
      hydratePhotos(preview);
      preview.classList.add('on');
    }
    if (!feedFrame) feedFrame = requestAnimationFrame(updateFeedPreview);
  }

  function updateFeedPreview() {
    const preview = $('.ed-feed-peek');
    if (!preview || !previewRow) { stopFeedPreview(); return; }
    previewX += (mouseX - previewX) * .18;
    previewY += (mouseY - previewY) * .18;
    preview.style.transform = `translate3d(${previewX}px,${previewY}px,0)`;
    if (Math.abs(mouseX-previewX) + Math.abs(mouseY-previewY) < .5) feedFrame = 0;
    else feedFrame = requestAnimationFrame(updateFeedPreview);
  }

  function initializeV3() {
    document.documentElement.classList.add('js');
    document.addEventListener('pointermove', trackFeedPreview, {passive:true});
    document.addEventListener('pointerout', event => {
      if (previewRow && !event.relatedTarget?.closest?.('#overviewFeed')) stopFeedPreview();
    });
    $('#menuDialog').addEventListener('close', () => $('#menuToggle').setAttribute('aria-expanded', 'false'));
    document.addEventListener('click', event => {
      if (!event.target.closest('[data-candidate-link]') || !state.data || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (state.view !== 'overview') navigate('overview');
      else closeMobile();
      history.replaceState(null, '', location.pathname + location.search + '#new-papers');
      $('#new-papers')?.scrollIntoView();
      $('#new-papers')?.focus({preventScroll:true});
    });
    if ($('#offlineData')) document.addEventListener('click', event => {
      const href = event.target.closest('a[href^="#"]')?.getAttribute('href');
      const target = href && document.getElementById(href.slice(1));
      if (!target) return;
      event.preventDefault();
      history.replaceState(null, '', location.pathname + location.search + href);
      target.scrollIntoView();
      target.focus({preventScroll:true});
    });
    matchMedia('(max-width: 767px)').addEventListener?.('change', () => filterOpen(false));
    document.addEventListener('keydown', event => {
      if (event.key !== 'Tab' || !document.body.classList.contains('filters-open')) return;
      const panel = $('#filterPanel');
      const tabs = $$('button, input, select, summary, a[href]', panel).filter(el => !el.disabled && el.getClientRects().length);
      const edge = event.shiftKey ? tabs[0] : tabs.at(-1);
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? tabs.at(-1) : tabs[0])?.focus();
      }
    });
  }

  const editorialTopics = [
    ['growth-furnace', '气相生长', '气相生长', '温度、前驱体与相选择', 'Growth'],
    ['growth-wafer', '晶体结构', '晶体结构', '层间堆垛、相与对称性', 'Structure'],
    ['optics-laser', '缺陷与表征', '缺陷', '光谱与原子像中的证据', 'Defects'],
    ['space-station', '空间与地面', '空间微重力', '辨别微重力的作用', 'Space']
  ];

  function editorialHeading(label, title, trailing = '') {
    return `<div class="sechead ed-section-head" data-reveal>
      <div>${label ? `<p class="mono g">${label}</p>` : ''}<h2 class="display h2">${title}</h2></div>${trailing}
    </div>`;
  }

  function editorialTitle(lines) {
    return `<h1 class="display lines">${lines.map((line, i) =>
      `<span class="ln"><span>${line}${i === lines.length - 1 ? '<span class="reddot" aria-hidden="true"></span>' : ''}</span></span>`
    ).join('')}</h1>`;
  }

  function editorialDate(start, end) {
    return `<time datetime="${esc(dateISO(start))}">${dateText(start)}</time> — <time datetime="${esc(dateISO(end))}">${dateText(end)}</time>`;
  }

  function editorialHero(kind, image, label, lines, lead, actions = '') {
    const breadcrumb = `<p class="crumb mono">研究追踪 <span>/</span> <b>${label}</b></p>`;
    const live = `<div class="ed-hero-meta mono">
      <span class="led"><i aria-hidden="true"></i><span>Live</span></span>
      <span>Issue ${issueOrdinal()}</span><span>资料截至 ${dateText(state.data.meta.updatedAt)}</span>
    </div>`;
    return `<section class="ed-hero ed-hero-${kind}" data-nav="dk">
      ${photo(image,{hero:true,scrim:'b',alt:true})}
      <div class="ed-hero-copy">
        <div data-reveal>${kind === 'overview' ? live : breadcrumb}</div>
        ${editorialTitle(lines)}
        <p class="lead" data-reveal style="--i:3">${lead}</p>
        ${actions ? `<div class="ed-actions" data-reveal style="--i:4">${actions}</div>` : ''}
      </div>
    </section>`;
  }

  function topicCollection() {
    return `<section class="sec ed-topics-section">
      ${editorialHeading('', '研究主题')}
      <div class="ed-topics" data-stagger>${editorialTopics.map(([image, title, topic, copy, en], i) => {
        const count = state.data.papers.filter(p => asArray(p.topics).includes(topic)).length;
        return `<article class="tile ed-topic pcard on-photo">
          ${photo(image,{scrim:'tb'})}
          <button class="ed-tile-button" data-category="${topic}" aria-label="查看${title}论文">
            <span class="ed-tile-top"><span class="go">${icon('arrow')}</span></span>
            <span class="ed-tile-bottom"><span><span class="h4">${title}</span><span class="small">${copy}</span></span><span class="num">${num(count)}</span></span>
          </button>
        </article>`;
      }).join('')}</div>
    </section>`;
  }

  function editorialMetric(paper, metric) {
    const value = textValue(metric.value);
    const parts = value.match(/^((?:超过|约|不低于|不超过)?\s*[≈<>≤≥+-]?\s*\d+(?:\.\d+)?)(.*)$/u);
    const short = parts && parts[1].length <= 13 && parts[2].length <= 22 && !/[、／]/.test(value);
    return `<div class="ed-metric">
      <div class="ed-metric-label"><span class="mono g">${esc(metric.label)}</span>${evidenceBadge(metricEvidence(paper,metric))}</div>
      ${short ? `<p class="ed-metric-value"><span class="num">${esc(parts[1])}</span><span class="unit">${esc(parts[2])}</span></p>` : `<p class="ed-metric-value ed-metric-long">${esc(value)}</p>`}
      <p class="cond">${esc(metric.conditions || '测试条件未完整核实，请核查原文。')}</p>
    </div>`;
  }

  function readingCard(p, i, full = false, used) {
    if (full) return `<section class="ed-reading-feature${i % 2 ? ' is-mirrored' : ''}">
      <article class="tile ed-reading-art pcard on-photo" data-reveal>
        ${paperPhoto(p,{scrim:'tb'})}
        <div class="ed-reading-art-meta"><span class="mono">精读 ${num(i + 1)}</span><span class="chip m glass">${esc(p.journal)} · ${dateText(p.date)}</span></div>
        <div class="ed-reading-art-footer"><span class="num" aria-hidden="true">${num(i + 1)}</span><button class="go" data-paper="${esc(p.id)}" aria-label="打开${esc(displayTitle(p))}的研究卡片">${icon('arrow')}</button></div>
      </article>
      <div class="ed-reading-body" data-stagger>
        <div class="ed-tags">${chipList(p.topics)}</div>
        <div><h2>${esc(displayTitle(p))}</h2><p class="en" lang="en">${esc(p.title)}</p></div>
        <div class="card ed-reading-why">${evidenceBadge('editor','推荐理由')}<p class="body">${esc(p.readingReason || '结合实验设计与证据边界阅读。')}</p></div>
        <div class="ed-reading-route">
          <div class="mono g">阅读路线 · ${asArray(p.readingGuide).length} 步</div>
          <ol>${asArray(p.readingGuide).map((step, j) => `<li><span class="mono ed-step-number" aria-hidden="true">${j + 1}</span><p class="body">${esc(textValue(step))}</p></li>`).join('')}</ol>
        </div>
        <div class="ed-reading-metrics">${metricItems(p).slice(0,3).map(m => editorialMetric(p,m)).join('')}</div>
        <div class="ed-actions"><button class="btn pri" data-paper="${esc(p.id)}">打开阅读卡片 ${icon('arrow')}</button>${link(p.url || 'https://doi.org/' + p.doi,'原文','btn out')}</div>
      </div>
    </section>`;
    const metric = metricItems(p)[0];
    const historical = getIssue()?.status === 'no-major-progress';
    return `<article class="tile ed-feature-card pcard on-photo">
      ${paperPhoto(p,{scrim:'tb'},used)}
      <div class="ed-feature-meta"><span class="mono">${num(i + 1)} / ${esc(p.journal)}</span><span class="chip m glass">${dateText(p.date)}</span></div>
      <div class="ed-feature-copy">
        <span class="chip m glass">${historical ? '回溯精读' : '本期精读'} ${num(i + 1)}</span>
        <h3>${esc(displayTitle(p))}</h3>
        <p class="small">${esc(p.readingReason || '结合实验设计与证据边界阅读。')}</p>
        ${metric ? editorialMetric(p,metric) : ''}
        <button class="btn inv sm" data-paper="${esc(p.id)}">阅读研究卡片 ${icon('arrow')}</button>
      </div>
    </article>`;
  }

  function readingPreview() {
    const papers = latestRecommended();
    if (!papers.length) return '';
    const used = new Set();
    const button = `<button class="link" data-view="reading">本期 ${papers.length} 篇 · ${getIssue()?.status === 'no-major-progress' ? '回溯精读' : '值得精读'} ${icon('arrow')}</button>`;
    return `<section class="sec ed-feature-section">
      ${editorialHeading('','值得精读',button)}
      <div class="ed-feature-grid${papers.length === 1 ? ' is-single' : ''}" data-stagger>${papers.map((p,i) => readingCard(p,i,false,used)).join('')}</div>
    </section>`;
  }

  function editorialIssueStatus(issue) {
    if (issue.status === 'progress') {
      return '<span class="chip"><span class="ed-status-light" aria-hidden="true"></span>本期有新进展</span>';
    }
    if (issue.status === 'no-major-progress') {
      return `<span class="chip">${evidenceBadge('unverified','本期无重大进展')}</span>`;
    }
    return '<span class="chip">本期研究动态</span>';
  }

  function homeHero() {
    const words = [['气相生长','气相生长'],['晶体结构','晶体结构'],['缺陷与表征','缺陷'],['空间微重力','空间微重力'],['相选择','相选择'],['制备方法',''],['证据符号','']];
    return `<section class="hero home" data-nav="dk">
      ${photo('optics-laser',{hero:true,scrim:'tb',focal:[50,50],sizes:'100vw'})}
      <nav class="home-strip" aria-label="研究主题">${words.map(([word,topic]) => `<button type="button"${topic ? ` data-category="${topic}"` : ' data-view="library"'}${word === '空间微重力' ? ' class="on"' : ''}>${word}</button>`).join('')}</nav>
      <div class="home-foot">
        <div class="home-cap"><h1>InSe 薄片生长研究动态</h1><p>气相生长 · 晶体结构 · 缺陷表征 · 空间微重力</p></div>
        <div class="home-seg" role="group" aria-label="快捷入口"><button type="button" data-view="library">论文库</button><button type="button" class="on" data-view="reading">本期精读</button></div>
        <p class="mono home-credit">InSe Growth Research Observatory</p>
      </div>
    </section>`;
  }

  function overview() {
    const issue = getIssue() || {};
    const papers = state.data.papers;
    const recommended = latestRecommended();
    const years = papers.map(p => Number(String(p.date).slice(0,4))).filter(Boolean);
    const supplements = papers.filter(p => dateISO(p.checkedAt) === dateISO(issue.checkedAt) && asArray(p.tags).includes('上期后补录')).length;
    const shortDate = state.data.meta.updatedAt ? dateText(state.data.meta.updatedAt).slice(5) : '—';
    const events = [
      ['已核查论文', num(papers.length), '收录原始研究与预印本',true],
      ['本期精读', num(recommended.length), issue.status === 'no-major-progress' ? '回溯精读' : '推荐阅读',true],
      ['覆盖年份', years.length ? `${Math.min(...years)}<small>→ ${Math.max(...years)}</small>` : '—', '按已收录论文发表日期',false],
      ['资料截至', shortDate, esc(dateText(state.data.meta.updatedAt)),false]
    ];
    return `<div class="view-overview">
      ${homeHero()}
      <section class="ed-index" data-nav="dk" aria-label="论文库统计">
        <div class="ed-index-grid" data-stagger>${events.map(([label,value,note,animate]) => `<div class="ed-index-cell"><p class="mono">${label}</p><div class="num"${animate ? ' data-count' : ''}>${value}</div></div>`).join('')}</div>
      </section>
      <section class="sec ed-brief-section">
        <div class="ed-brief">
          <div class="ed-issue-number" data-reveal><p class="mono g">最新一期</p><div class="num" data-count>${issueOrdinal()}</div><div class="mono g">${editorialDate(issue.start,issue.end)}</div></div>
          <div class="ed-brief-copy" data-stagger>
            <div class="ed-status">${editorialIssueStatus(issue)}</div>
            <div><h2 class="display h2" id="issueBriefTitle">${esc(issue.title || '研究核查记录')}</h2><p class="lead">${esc(issue.summary || '详情见核查记录。')}</p></div>
            <div class="ed-issue-stats">${[['本期新增',asArray(issue.newPaperIds).length],['间隔期补录',supplements],['推荐精读',recommended.length]].map(([label,value]) =>
              `<div><p class="mono g">${label}</p><p class="num" data-count>${num(value)}</p></div>`).join('')}</div>
            <div class="ed-actions"><button class="btn pri" data-view="archive">查看本期核查 ${icon('arrow')}</button><button class="btn out" data-view="archive">检索范围与局限</button></div>
          </div>
        </div>
      </section>
      <section class="sec ed-candidates" id="new-papers" tabindex="-1" aria-labelledby="candidatesTitle">
        <div class="ed-brief ed-candidate-brief">
          <div class="ed-candidate-heading">
            <h2 class="display h2" id="candidatesTitle">新论文线索</h2>
            <p class="body">每周五 12:17（北京时间）自动检索。材料、主题相关性与正文证据待核查。</p>
          </div>
          <div class="ed-candidate-panel" data-candidate-feed aria-live="polite" aria-busy="true"><p class="small">正在读取自动检索结果…</p></div>
        </div>
      </section>
      ${topicCollection()}
      ${readingPreview()}
      <section class="sec ed-feed-section research-feed">
        ${editorialHeading('','研究文献',`<div class="ed-tags">${['','气相生长','晶体结构','缺陷','空间微重力'].map(t => `<button class="chip${state.filters.topic === t ? ' on' : ''}" data-topic="${t}">${t || '全部'}</button>`).join('')}</div>`)}
        <div class="ed-feed-surface">
          <div class="rows" id="overviewFeed">${rowList(filteredPapers().slice(0,5))}</div>
          <div class="ed-feed-peek" aria-hidden="true"></div>
        </div>
        <div class="ed-all-papers"><button class="btn out" data-view="library">查看全部 ${papers.length} 篇论文 ${icon('arrow')}</button></div>
      </section>
      ${researchBand()}
    </div>`;
  }

  let candidateRequest, candidateObserver;

  function candidateDate(value, fallback = '待核实') {
    const date = dateISO(value);
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? dateText(date) : fallback;
  }

  function candidateTime(value) {
    if (!value || !Number.isFinite(Date.parse(value))) return '';
    const parts = new Intl.DateTimeFormat('sv-SE', {
      timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit'
    }).format(new Date(value));
    return parts.replace(/-/g, '.');
  }

  function candidateRow(paper) {
    const types = {'journal-article':'期刊书目', preprint:'预印本', 'posted-content':'发布稿', unknown:'类型待核实'};
    const version = paper.versionDate ? ' · 版本 ' + [paper.versionLabel, candidateDate(paper.versionDate)].filter(Boolean).join(' ') : '';
    const identifier = paper.doi ? 'DOI ' + paper.doi : paper.arxivId ? 'arXiv:' + paper.arxivId : '';
    const meta = [types[paper.publicationType] || types.unknown, paper.journal, paper.source, identifier].filter(Boolean).join(' · ');
    const url = safeUrl(paper.url);
    const title = esc(paper.title);
    return `<li class="ed-candidate-row">
      <div class="ed-candidate-date"><span class="mono g">${esc(paper.publicationType === 'preprint' ? '首次提交' : '发布日期')}</span><br>
        <span>${candidateDate(paper.date)}${esc(version)}</span></div>
      <div>${url === '#' ? `<p class="ed-candidate-title" lang="en">${title}</p>` : `<a class="ed-candidate-title" lang="en" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${title} ${icon('external')}</a>`}
        <p class="small ed-candidate-meta">${esc(meta)}</p></div>
    </li>`;
  }

  function candidateMarkup(feed) {
    const records = feed.candidates.filter(paper => paper && typeof paper.title === 'string' && paper.title.trim());
    const labels = {ok:'检索完成', partial:'部分来源暂不可用', failed:'检索失败'};
    const sources = feed.sources.map(item => {
      if (!item?.name) return '';
      const status = item.message || (item.status === 'ok' ? '可用' : '暂不可用');
      return `${item.name} ${status}`;
    }).filter(Boolean).join(' · ');
    const checked = candidateTime(feed.checkedAt);
    const previous = candidateTime(feed.lastSuccessAt);
    const retain = feed.status === 'failed' && records.length ? '已保留上次取得的线索。' : feed.status === 'partial' && records.length ? '列表可能包含已保留的线索。' : '';
    const note = feed.status === 'ok' ? '此次检索未发现新增候选线索。' : '本次检索范围不完整。';
    const first = records.slice(0,6).map(candidateRow).join('');
    const rest = records.slice(6);
    return `<div class="ed-candidate-status">
      <div><span class="chip">${labels[feed.status]}</span> <span class="small">${records.length} 条线索</span>
        ${checked ? `<p class="small">最近检索 ${esc(checked)}（北京时间）</p>` : ''}</div>
      <div class="small"><p>补查范围 ${candidateDate(feed.start,'—')} — ${candidateDate(feed.end,'—')}</p>
        <p>${esc(sources)}</p></div>
    </div>
    ${feed.status !== 'ok' && (retain || previous) ? `<p class="small ed-candidate-notice">${retain} ${previous ? '上次完整检索 ' + esc(previous) + '（北京时间）。' : ''}</p>` : ''}
    ${records.length ? `<ul class="ed-candidate-list">${first}</ul>` : `<p class="ed-candidate-empty body">${note}</p>`}
    ${rest.length ? `<details class="ed-candidate-more"><summary>查看其余 ${rest.length} 条线索</summary><ul class="ed-candidate-list">${rest.map(candidateRow).join('')}</ul></details>` : ''}`;
  }

  function mountCandidateFeed() {
    candidateObserver?.disconnect();
    const panel = $('[data-candidate-feed]');
    if (!panel) return;
    const read = async () => {
      try {
        candidateRequest ||= fetch('./candidates.json', {cache:'no-cache'}).then(async response => {
          if (!response.ok) throw new Error('candidates');
          const data = await response.json();
          if (data.schemaVersion !== 1 || !Array.isArray(data.sources) || !Array.isArray(data.candidates) || !['ok','partial','failed'].includes(data.status)) throw new Error('schema');
          return data;
        }).catch(error => { candidateRequest = undefined; throw error; });
        const feed = await candidateRequest;
        if (panel.isConnected) panel.innerHTML = candidateMarkup(feed);
      } catch {
        if (panel.isConnected) panel.innerHTML = '<p class="small">暂时无法读取自动检索结果。已核查论文与期次可继续查阅。</p>';
      } finally {
        panel.removeAttribute('aria-busy');
      }
    };
    if (location.hash === '#new-papers') requestAnimationFrame(() => { if (panel.isConnected) $('#new-papers')?.scrollIntoView(); });
    // Small local JSON: read immediately on render so the list never waits for a scroll observer.
    read();
  }

  function researchBand() {
    const evidence = [
      ['measured','实测结果','原论文报告的实验读数、图谱与器件结果，保留单位与条件。'],
      ['author','作者解释／模型提取','物理机制解释、模型拟合与计算结果，仍需核对假设。'],
      ['editor','编辑归纳','跨论文比较与阅读提示，帮助理解，不替代原始结论。'],
      ['unverified','未核实','来源未给出或尚未读全的内容，明确保留缺口。']
    ];
    return `<section class="sec ed-evidence-band dark" data-nav="dk">
      ${editorialHeading('','证据标记')}
      <div class="ed-evidence-grid" data-stagger>${evidence.map(([kind,title,copy]) => `<div><span class="ev ${kind}" aria-hidden="true"></span><h3>${title}</h3><p class="small">${copy}</p></div>`).join('')}</div>
    </section>`;
  }

  function reading() {
    const issue = getIssue() || {};
    const papers = latestRecommended();
    const criteria = [
      ['01','问题直接相关','与 InSe 生长或结构问题直接相关。'],
      ['02','实验可追溯','实验设计与关键参数可以回溯核对。'],
      ['03','训练判断力','区分实测、作者解释与未验证假设。'],
      ['≤2','每期上限','把有限的阅读时间留给关键问题。']
    ];
    const past = state.data.issues.slice(1).flatMap(previous => asArray(previous.recommended).map(id => ({previous,paper:paperById(id)}))).filter(({paper}) => paper);
    return `<div class="view-reading">
      ${editorialHero('reading','crystal-specimen','值得精读',['值得精读'],'每期推荐 1—2 篇，附研究问题、关键数据与阅读路线。')}
      <div class="ed-reading-strip" data-nav="dk"><div class="ed-index-grid" data-stagger>
        <div class="ed-index-cell"><p class="mono">本期</p><p class="body">${esc(issue.title)}</p></div>
        <div class="ed-index-cell"><p class="mono">核查区间</p><p class="body">${editorialDate(issue.start,issue.end)}</p></div>
        <div class="ed-index-cell"><p class="mono">推荐方式</p><p class="body">${issue.status === 'no-major-progress' ? '回溯精读 · 非本周新发表' : '本期推荐 · 详见核查记录'}</p></div>
        <div class="ed-index-cell"><p class="mono">推荐篇数</p><p class="num" data-count>${num(papers.length)}</p></div>
      </div></div>
      <div class="ed-reading-notice">${editorialIssueStatus(issue)}<p class="small">${esc(issue.summary)}</p></div>
      ${papers.length ? papers.map((p,i) => readingCard(p,i,true)).join('') : empty('本期尚无经核实的精读推荐。','推荐待核查')}
      <section class="sec ed-reading-criteria">
        ${editorialHeading('','入选标准')}
        <div class="ed-criteria-grid" data-stagger>${criteria.map(([n,t],i) => `<div class="card${i === 3 ? ' dark' : ''}"><span class="num">${n}</span><div><h3 class="h4">${t}</h3></div></div>`).join('')}</div>
        ${past.length ? `<div class="ed-past">
          ${editorialHeading('','往期精读',`<button class="link" data-view="archive">全部更新档案 ${icon('arrow')}</button>`)}
          <div class="ed-past-grid" data-stagger>${past.map(({previous,paper}) =>
            `<article class="card ed-past-card pcard"><div class="ed-past-photo">${paperPhoto(paper)}</div><div><p class="mono g">Issue ${issueOrdinal(previous)} · ${dateText(previous.end)}</p><button class="ed-past-title" data-paper="${esc(paper.id)}">${esc(displayTitle(paper))}</button></div></article>`).join('')}</div>
        </div>` : ''}
      </section>
    </div>`;
  }

  function about() {
    const meta = state.data.meta;
    const sections = [['scope','本站定位'],['evidence','证据符号'],['versions','同行评议与预印本'],['reading-notes','数据阅读注意事项'],['selection','入选流程'],['storage','收藏与导出']];
    const scope = [
      ['growth-furnace','气相生长','气相生长','CVD、MOCVD、相选择与薄片并合。','A / Growth'],
      ['defect-microscope','结构与缺陷','缺陷','原子结构、堆垛、Raman、PL 与氧化。','B / Structure'],
      ['space-orbit','空间与地面','空间微重力','明确区分微重力证据与地面模拟、块体与薄膜。','C / Space']
    ];
    const definitions = [
      ['measured','实测结果','原论文报告的实验观察或测量值，连同条件阅读。'],
      ['author','作者解释／模型提取','模型拟合、计算与机制解释；不能当作直接器件测量。'],
      ['editor','编辑归纳','本站对研究问题、差异与阅读顺序的整理。'],
      ['unverified','未核实','尚未给出或没有完整读到的信息；保留缺失。']
    ];
    const notes = [
      ['材料与相','区分 InSe 与 In₂Se₃，确认材料相与样品形态。'],
      ['制备方法','块体后剥离与衬底上直接生长，不能视为同一种制备。'],
      ['迁移率','光学 THz 模型、Hall 与 FET 场效应迁移率不能直接排名。'],
      ['性能数据的测试条件','厚度、温度、气氛、栅介质与提取公式必须连同数据阅读。'],
      ['证据层级','区分实验观察、作者解释、编辑归纳与待验证假设。'],
      ['复现实验方法','未读全方法或补充材料时，复现配方与参数明确标注缺口。']
    ];
    const peerCount = state.data.papers.filter(p => p.publicationType === 'peer-reviewed').length;
    const preprintCount = state.data.papers.filter(p => p.publicationType === 'preprint').length;
    return `<div class="view-about">
      ${editorialHero('about','growth-wafer','追踪说明',['追踪说明'],'本站的定位、证据符号、数据阅读规则与更新流程。')}
      <div class="ed-about-doc">
        <aside class="ed-toc" aria-label="说明章节">
          <p class="mono g">目录</p>${sections.map(([id,title],i) => `<a href="#about-${id}"><span class="mono">${num(i + 1)}</span>${title}</a>`).join('')}
          <div class="card"><p class="mono g">已核查资料截至</p><p class="num">${meta.updatedAt ? dateText(meta.updatedAt).slice(5) : '—'}</p><a href="?view=overview#new-papers" data-candidate-link>新论文线索</a></div>
        </aside>
        <div>
          <section class="ed-doc-section" id="about-scope">
            <h2>本站定位</h2>
            <p class="lead">聚焦 CVD / 气相沉积制备 InSe 薄片，连接晶体结构、缺陷表征与器件表现，并跟踪空间微重力与地面制造之间的差异。</p>
            <p class="body">这是研究阅读与核查记录，不是实验结论的替代品，也不是对整个领域的穷尽检索。</p>
            <div class="ed-scope-grid" data-stagger>${scope.map(([image,title,topic,copy]) => `<article class="tile ed-scope pcard on-photo">${photo(image,{scrim:'tb'})}<button class="ed-tile-button" data-category="${topic}" aria-label="查看${title}论文"><span class="ed-tile-top"><span class="go">${icon('arrow')}</span></span><span class="ed-tile-bottom"><span><span class="h4">${title}</span><span class="small">${copy}</span></span></span></button></article>`).join('')}</div>
          </section>
          <section class="ed-doc-section" id="about-evidence">
            <h2>证据符号</h2>
            <div class="ed-definitions" data-stagger>${definitions.map(([kind,title,copy]) => `<div class="card"><span class="ev ${kind}" aria-hidden="true"></span><div><h3 class="h4">${title}</h3><p class="body">${copy}</p></div></div>`).join('')}</div>
          </section>
          <section class="ed-doc-section" id="about-versions">
            <h2>同行评议与预印本</h2>
            <div class="ed-versions" data-stagger>
              <div class="card"><div class="ed-version-top"><span class="chip">同行评议论文</span><span class="num" data-count>${num(peerCount)}</span></div><h3 class="h4">核查正式发表记录</h3><p class="body">同行评议状态并不等于本站取得并逐项核查了最终全文。每张卡片注明实际阅读深度。</p></div>
              <div class="card"><div class="ed-version-top"><span class="chip preprint">预印本 · 未同行评议</span><span class="num" data-count>${num(preprintCount)}</span></div><h3 class="h4">保留版本与不确定性</h3><p class="body">同一工作正式发表后合并为一张卡片，保留早期预印本链接，不重复计为新成果。</p></div>
            </div>
          </section>
          <section class="ed-doc-section" id="about-reading-notes">
            <h2>数据阅读注意事项</h2>
            <div class="ed-note-grid" data-stagger>${notes.map(([title,copy],i) => `<div><p class="num">${num(i + 1)}</p><h3>${title}</h3><p class="small">${copy}</p></div>`).join('')}</div>
            <div class="ed-limit">${asArray(meta.evidenceNotes).map(note => `<p class="small">${esc(note)}</p>`).join('')}</div>
          </section>
          <section class="ed-doc-section" id="about-selection">
            <h2>入选流程</h2>
            <ol class="ed-flow" data-stagger>${['定位原始来源','核查日期与版本','提取实验与条件','记录来源和局限','回读与发布'].map((label,i) => `<li><p class="mono g">${num(i + 1)}</p><p>${label}</p></li>`).join('')}</ol>
            <p class="body">每期只推荐 1—2 篇。未核实到实质进展时，显示“本期无重大进展（在本次已核查来源范围内）”。检索失败另行说明，不等同于整个领域没有进展。</p>
          </section>
          <section class="ed-doc-section" id="about-storage">
            <h2>收藏与导出</h2>
            <p class="lead">收藏保存在本设备，不提供跨设备账号同步。清理浏览器数据可能清除收藏；请使用 JSON 或 BibTeX 导出备份。文献导出只包含已核实的题名、来源、日期与 DOI，不补造缺失作者。</p>
            <div class="ed-limit"><strong>当前更新方式</strong><p class="body">每周五同步已完成原文核查的研究卡片与周报。Crossref 和 arXiv 检索到的待核查线索单独发布。资料截至日期来自最新一期的核查日期。</p></div>
            <div class="ed-actions">
              <button class="btn pri" data-export="json">导出 JSON ${icon('download')}</button><button class="btn out" data-export="bibtex">导出 BibTeX</button>
            </div>
          </section>
        </div>
      </div>
    </div>`;
  }

  function catalogHeading(view, count, caption) {
    const [navTitle, title, description] = views[view];
    return `<section class="catalog-head">
      <div class="catalog-head-copy">
        <p class="crumb mono g" data-reveal>研究追踪 <span>/</span> <b>${esc(navTitle)}</b></p>
        <h1 class="display h1 lines"><span class="ln"><span>${titleDot(title)}</span></span></h1>
        ${description ? `<p class="lead" data-reveal>${esc(description)}</p>` : ''}
      </div>
      <div class="catalog-head-count" data-reveal>
        <span class="num" data-count>${num(count)}</span>
        <span class="mono g">${esc(caption)}</span>
      </div>
    </section>`;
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

  function catalogFilterPanel(papers, yearData) {
    const f = state.filters;
    const topics = unique(papers.flatMap(p => asArray(p.topics)));
    const mainTopics = ['气相生长', '晶体结构', '缺陷', '相选择', '空间微重力'];
    const extraTopics = topics.filter(t => !mainTopics.includes(t));
    const methods = unique(papers.map(p => p.method));
    const { counts, years, label } = yearData;
    const maxCount = Math.max(1, ...counts.values());
    const visibleYears = Array.from({ length: years.length ? Number(years.at(-1)) - Number(years[0]) + 1 : 0 },
      (_, i) => String(Number(years[0]) + i));
    const publicationTypes = [
      ['', '全部类型', papers.length],
      ['peer-reviewed', '同行评议论文', papers.filter(p => p.publicationType === 'peer-reviewed').length],
      ['preprint', '预印本（未同行评议）', papers.filter(p => p.publicationType === 'preprint').length]
    ];
    const topicOption = t => filterOption('topic', t, t, papers.filter(p => asArray(p.topics).includes(t)).length);
    return `<aside class="catalog-filter rail" id="filterPanel" aria-labelledby="catalogFilterTitle">
      <div class="mobile-filter-heading">
        <button class="catalog-sheet-handle" data-action="close-filters" aria-label="关闭筛选"></button>
        <button class="ib" data-action="close-filters" aria-label="关闭筛选">${icon('close')}</button>
      </div>
      <div class="catalog-filter-title"><h2 id="catalogFilterTitle" class="h4">筛选</h2>
        <button class="link small" id="resetFilters">全部清除</button>
      </div>
      <section class="grp">
        <h3 class="mono g">发表年份 <span>${label}</span></h3>
        <div class="hist" aria-label="按发表年份筛选" style="--years:${Math.max(1, visibleYears.length)}">
          ${visibleYears.map((year, index) => {
            const count = counts.get(year) || 0;
            const tick = index === 0 || index === Math.floor(visibleYears.length / 2) || index === visibleYears.length - 1;
            return `<button type="button" data-year="${year}" aria-label="筛选 ${year} 年论文，共 ${count} 篇" aria-pressed="${f.period === year}" class="year-bar${f.period === year ? ' active' : ''}${count ? '' : ' year-empty'}" style="--year-level:${count / maxCount * 100}%;--n:${count}"><span></span><small class="mono" aria-hidden="true">${tick ? year : ''}</small></button>`;
          }).join('')}
        </div>
        <label class="sr-only" for="periodFilter">发表日期</label>
        <select id="periodFilter" data-filter="period">
          <option value="">全部日期</option>
          <option value="current"${f.period === 'current' ? ' selected' : ''}>本期发表</option>
          ${visibleYears.slice().reverse().map(year => `<option value="${year}"${f.period === year ? ' selected' : ''}>${year} 年</option>`).join('')}
          <option value="recent"${f.period === 'recent' ? ' selected' : ''}>近两年</option>
          <option value="custom"${f.period === 'custom' ? ' selected' : ''}>自定义范围</option>
        </select>
        <div id="customDates" class="custom-dates"${f.period !== 'custom' ? ' hidden' : ''}>
          <label>起始日期<input id="dateFrom" type="date" data-filter="from" value="${esc(f.from)}"></label>
          <label>结束日期<input id="dateTo" type="date" data-filter="to" value="${esc(f.to)}"></label>
        </div>
      </section>
      <section class="grp">
        <h3 class="mono g">研究主题</h3>
        ${mainTopics.filter(t => topics.includes(t)).map(topicOption).join('')}
        ${extraTopics.length ? `<details${extraTopics.some(t => filterValues('topic').includes(t)) ? ' open' : ''}>
          <summary>显示更多主题</summary>${extraTopics.map(topicOption).join('')}
        </details>` : ''}
      </section>
      <section class="grp">
        <h3 class="mono g">制备方法</h3>
        ${methods.map(method => filterOption('method', method, shortMethod({ method }), papers.filter(p => p.method === method).length)).join('')}
      </section>
      <section class="grp">
        <h3 class="mono g">材料体系</h3>
        <div class="tags">${unique(papers.flatMap(p => asArray(p.materials))).map(material => `
          <button class="chip${f.material === material ? ' on' : ''}" data-material="${esc(material)}" aria-pressed="${f.material === material}">${esc(material)}</button>`).join('')}</div>
      </section>
      <section class="grp">
        <h3 class="mono g">论文类型</h3>
        ${publicationTypes.map(([value, label, count]) => `
          <label class="opt"><input type="radio" name="publicationType" data-filter="type" value="${value}"${f.type === value ? ' checked' : ''}><span>${label}</span><em class="mono">${num(count)}</em></label>`).join('')}
      </section>
      <section class="grp">
        <h3 class="mono g">证据符号</h3>${legendMarkup()}
      </section>
      <div class="catalog-filter-dock"><button class="btn pri mobile-filter-done" data-action="close-filters">完成筛选</button></div>
    </aside>`;
  }

  function librarySpec(papers) {
    const total = papers.length;
    const topicCount = topic => papers.filter(paper => asArray(paper.topics).includes(topic)).length;
    const methodCount = pattern => papers.filter(paper => pattern.test(paper.method || '')).length;
    const growth = [['气相生长',topicCount('气相生长')],['相选择',topicCount('相选择')],['MOCVD',methodCount(/MOCVD/)],['CVD',methodCount(/CVD/)],['MBE',methodCount(/MBE/)]];
    const characterization = [['晶体结构',topicCount('晶体结构')],['缺陷',topicCount('缺陷')],['空间微重力',topicCount('空间微重力')],['同行评议',papers.filter(paper => paper.publicationType === 'peer-reviewed').length],['预印本',papers.filter(paper => paper.publicationType === 'preprint').length]];
    const rows = list => `<div class="ls-row ls-h"><span class="k"></span><span class="v mono">篇数</span><span class="v mono">占比</span></div>${list.map(([label,count]) => `<div class="ls-row"><span class="k">${esc(label)}</span><span class="v">${count}</span><span class="v">${total ? Math.round(count / total * 100) : 0}%</span></div>`).join('')}`;
    const categories = [['全部',''],['气相生长','气相生长'],['晶体结构','晶体结构'],['缺陷','缺陷'],['空间微重力','空间微重力'],['相选择','相选择']];
    const yearData = catalogYearOptions(papers);
    return `<section class="lib-spec" aria-labelledby="libSpecTitle">
      <h1 id="libSpecTitle" class="sr-only">论文库</h1>
      <div class="ls-lines" aria-hidden="true">${'<i></i>'.repeat(12)}</div>
      <div class="ls-arc">${photo('crystal-specimen',{focal:[60,50],sizes:'700px'})}<span class="ls-ring" aria-hidden="true"></span></div>
      <p class="ls-lead">InSe 薄片的气相生长、晶体结构与缺陷研究，按主题与方法索引。</p>
      <div class="ls-num num" data-count>${total}</div>
      <div class="ls-rule" aria-hidden="true"><span class="ls-dot"></span></div>
      <span class="ls-tag mono">收录范围 · ${esc(yearData.label)} · ${total} 篇</span>
      <div class="ls-cols">
        <div class="ls-col"><div class="ls-code" aria-hidden="true">GR</div><div class="ls-rows"><span class="ls-colhead mono">气相生长</span>${rows(growth)}</div></div>
        <div class="ls-col"><div class="ls-code" aria-hidden="true">CH</div><div class="ls-rows"><span class="ls-colhead mono">结构与表征</span>${rows(characterization)}</div></div>
      </div>
      <div class="ls-foot"><nav class="ls-cats" aria-label="研究主题">${categories.map(([label,topic]) => `<button type="button" data-topic="${esc(topic)}"${topic === state.filters.topic ? ' class="on"' : ''}>${label}</button>`).join('')}</nav></div>
      <span class="mono ls-date">资料截至 ${dateText(state.data.meta.updatedAt)}</span>
    </section>`;
  }

  function library() {
    const papers = state.data.papers;
    const f = state.filters;
    const years = catalogYearOptions(papers);
    return `<div class="view-library v3-catalog">
      ${librarySpec(papers)}
      <div class="catalog-search-wrap">
        <form class="catalog-search" id="librarySearchForm" role="search" data-reveal>
          ${icon('search')}
          <input id="keywordSearch" type="search" aria-label="检索论文关键词" placeholder="检索标题、关键词、物理机制或研究问题…" value="${esc(f.q)}">
          <kbd>/</kbd><button class="btn pri" type="submit">搜索</button>
        </form>
      </div>
      <div class="catalog-layout">
        ${catalogFilterPanel(papers, years)}
        <button class="filter-scrim" data-action="close-filters" aria-label="关闭筛选遮罩" tabindex="-1"></button>
        <div class="catalog-results">
          <div class="catalog-result-bar">
            <div class="catalog-result-summary">
              <span class="catalog-found" id="resultCount" aria-live="polite"></span>
              <div class="tags" id="activeFilters"></div>
              <button class="link small catalog-clear-inline" data-action="reset">全部清除</button>
            </div>
            <div class="catalog-result-controls">
              <button class="btn out sm mobile-filter-toggle" id="filterToggle" aria-expanded="false" aria-controls="filterPanel">筛选</button>
              <select id="sortSelect" aria-label="论文排序">
                <option value="newest"${f.sort === 'newest' ? ' selected' : ''}>最新发表</option>
                <option value="oldest"${f.sort === 'oldest' ? ' selected' : ''}>最早发表</option>
                <option value="title"${f.sort === 'title' ? ' selected' : ''}>标题排序</option>
              </select>
              <div class="catalog-layout-toggle">
                <button data-layout="grid" class="${layoutMode === 'grid' ? 'on' : ''}" aria-label="网格视图" aria-pressed="${layoutMode === 'grid'}">${icon('grid')}</button>
                <button data-layout="list" class="${layoutMode === 'list' ? 'on' : ''}" aria-label="列表视图" aria-pressed="${layoutMode === 'list'}">${icon('menu')}</button>
              </div>
              <button class="btn out sm catalog-export" data-action="export-papers">${icon('download')} 导出</button>
            </div>
          </div>
          <div class="cards${layoutMode === 'list' ? ' list-mode' : ''}" id="paperResults"></div>
          <p class="catalog-evidence-note">${evidenceBadge('editor', '阅读提示')}<span>数值须连同测试条件阅读；不同厚度、温度、器件结构的数据不能直接排名。预印本未经同行评议，已发表论文的早期版本在详情中列出。</span></p>
        </div>
      </div>
    </div>`;
  }

  function updateCatalogResults(paperCount, activeCount) {
    const count = $('#resultCount');
    if (!count) return;
    count.innerHTML = `<span class="mono g">找到</span><span class="num">${num(paperCount)}</span><span class="mono g">篇 / 收录 ${state.data.papers.length} 篇</span>`;
    $('#filterToggle').textContent = activeCount ? `筛选 · ${activeCount}` : '筛选';
    $('.mobile-filter-done').textContent = `显示 ${num(paperCount)} 篇结果`;
    $('.catalog-clear-inline').hidden = !activeCount;
    $$('[data-year]', $('#filterPanel')).forEach(button => {
      const selected = state.filters.period === button.dataset.year;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function paperCard(p) {
    const id = esc(p.id), title = esc(displayTitle(p));
    const selected = state.compare.has(p.id), favorite = state.favorites.has(p.id);
    const type = p.publicationType === 'preprint' ? '预印本 · 未同行评议' : '同行评议论文';
    const firstMetric = metricItems(p)[0];
    return `<article class="pc paper-card${selected ? ' selected' : ''}" data-card-id="${id}">
      <div class="catalog-thumb">
        ${paperPhoto(p, { scrim:'t' })}
        <button class="catalog-image-link" data-paper="${id}" aria-label="打开研究卡片：${title}"></button>
        <div class="catalog-thumb-tools">
          <span class="chip m glass">${type}</span>
          <button class="bm favorite-button${favorite ? ' active' : ''}" data-favorite="${id}" aria-pressed="${favorite}" aria-label="${favorite ? '取消收藏' : '收藏'}：${title}">${icon('bookmark')}</button>
        </div>
      </div>
      <div class="catalog-card-body">
        <p class="mono g">${esc(p.journal)} · <time datetime="${esc(dateISO(p.date))}">${dateText(p.date)}</time></p>
        <h3><button class="paper-title-button" data-paper="${id}">${title}</button></h3>
        <p class="en" lang="en">${esc(p.title)}</p>
        <div class="catalog-question"><span class="mono g">研究问题</span><p>${esc(textValue(p.question))}</p></div>
        ${firstMetric ? metricMarkup(p, firstMetric) : '<p class="small catalog-missing-metric">未核实可量化数据。</p>'}
        <div class="tags">${chipList([shortMethod(p), ...asArray(p.materials), ...asArray(p.topics)], 4)}</div>
      </div>
      <div class="catalog-card-foot">
        <label class="cmp"><input type="checkbox" data-compare="${id}"${selected ? ' checked' : ''} aria-label="加入对比：${title}"><span>${selected ? '已加入对比' : '加入对比'}</span></label>
        <button class="link" data-paper="${id}">研究卡片 ${icon('arrow')}</button>
      </div>
    </article>`;
  }

  function empty(copy, title = '没有找到论文', view = 'library') {
    const saved = state.view === 'favorites';
    return `<section class="catalog-empty${saved ? ' catalog-empty-saved' : ''}">
      <div class="catalog-empty-copy">
        <span class="num" aria-hidden="true">00</span>
        <div><h2 class="display h3">${esc(title)}</h2><p class="lead">${esc(copy)}</p></div>
        <div class="button-row">
          <button class="btn pri" data-view="${view}">浏览论文库 ${icon('arrow')}</button>
          ${saved ? '<button class="btn out" data-view="reading">看看本期精读</button>' : '<button class="btn out" data-action="reset">清除筛选</button>'}
        </div>
      </div>
      <div class="catalog-empty-image">
        ${photo('crystal-specimen', { scrim:'b' })}
      </div>
    </section>`;
  }

  function favorites() {
    const papers = state.data.papers.filter(p => state.favorites.has(p.id));
    const doiCount = papers.filter(p => p.doi).length;
    return `<div class="view-favorites v3-catalog">
      ${catalogHeading('favorites', papers.length, '保存在本设备')}
      ${!papers.length ? empty('点击论文卡片上的书签，把有启发的研究留在自己的阅读清单。收藏保存在当前浏览器中。', '还没有收藏论文') : `
        <div class="catalog-favorites-layout">
          <div class="catalog-fav-list">
            ${papers.map(p => {
              const id = esc(p.id), title = esc(displayTitle(p));
              return `<article class="catalog-fav">
                <div class="catalog-fav-image">${paperPhoto(p)}<button class="catalog-image-link" data-paper="${id}" aria-label="打开研究卡片：${title}"></button></div>
                <div class="catalog-fav-body">
                  <p class="mono g">${esc(p.journal)} · <time datetime="${esc(dateISO(p.date))}">${dateText(p.date)}</time></p>
                  <h2><button class="paper-title-button" data-paper="${id}">${title}</button></h2>
                  <p class="small">${esc(textValue(p.question))}</p>
                  <div class="tags">${chipList([sourceType(p), shortMethod(p), ...asArray(p.topics)], 3)}</div>
                </div>
                <div class="catalog-fav-actions">
                  <button class="bm active" data-favorite="${id}" aria-pressed="true" aria-label="取消收藏：${title}">${icon('bookmark')}</button>
                  <div><p class="mono g">${favoriteDates[p.id] ? '收藏于 ' + dateText(favoriteDates[p.id]) : '保存在本设备'}</p><button class="link" data-paper="${id}">研究卡片 ${icon('arrow')}</button></div>
                </div>
              </article>`;
            }).join('')}
          </div>
          <aside>
            <div class="catalog-save-panel dark" data-nav="dk">
              <span class="mono dk">保存在本设备</span>
              <span class="num" data-count>${num(papers.length)}</span>
              <div class="catalog-save-exports">
                <button data-export="json">导出 JSON <span class="mono dk">全部字段</span></button>
                <button data-export="bibtex">导出 BibTeX <span class="mono dk">题名 · 来源 · DOI</span></button>
                <button data-action="copy-favorite-dois">复制 DOI 列表 <span class="mono dk">${doiCount} 条</span></button>
              </div>
              <button class="btn out dk sm" data-action="compare-favorites">对比收藏论文 ${icon('arrow')}</button>
            </div>
            <p class="catalog-evidence-note"><span class="ev unverified" aria-hidden="true"></span><span>清理浏览器数据可能清除收藏。导出引用时，未核实的作者等信息不会补造。</span></p>
          </aside>
        </div>`}
    </div>`;
  }

  function catalogIssueStatus(issue) {
    return issue.status === 'no-major-progress'
      ? '<span class="chip"><span class="catalog-status steady" aria-hidden="true"></span>本期无重大进展</span>'
      : '<span class="chip"><span class="catalog-status progress" aria-hidden="true"></span>本期有新进展</span>';
  }

  function catalogIssueMetrics(issue) {
    return `<dl class="catalog-issue-metrics">
      <div><dt class="mono g">核查区间</dt><dd>${dateText(issue.start)} — ${dateText(issue.end)}</dd></div>
      <div><dt class="mono g">本期新增</dt><dd class="num">${num(asArray(issue.newPaperIds).length)}</dd></div>
      <div><dt class="mono g">推荐精读</dt><dd class="num">${num(asArray(issue.recommended).length)}</dd></div>
      <div><dt class="mono g">检索记录</dt><dd class="num">${num(asArray(issue.searchLog).length)}</dd></div>
    </dl>`;
  }

  function catalogIssueSources(issue) {
    return `<details class="catalog-search-log">
      <summary><span class="h4">检索范围、来源与局限</span><span class="ib" aria-hidden="true">${icon('arrow')}</span></summary>
      <div class="catalog-search-log-body">
        <h3 class="mono g">检索范围</h3>
        <p class="body">${esc(textValue(issue.searchScope))}</p>
        <div class="search-log-table"><table>
          <thead><tr><th scope="col">检索式 / 来源</th><th scope="col">核查结果</th></tr></thead>
          <tbody>${asArray(issue.searchLog).map(log => `<tr><td>${link(log.url, log.query || '检索来源')}</td><td>${esc(textValue(log.result))}</td></tr>`).join('')}</tbody>
        </table></div>
        <div class="catalog-issue-limit"><h3 class="mono">核查局限</h3><p>${esc(textValue(issue.limitations))}</p></div>
      </div>
    </details>`;
  }

  function archive() {
    const issues = state.data.issues;
    return `<div class="view-archive v3-catalog">
      ${catalogHeading('archive', issues.length, '期 · 资料截至 ' + dateText(state.data.meta.updatedAt))}
      <div class="catalog-archive-legend">
        <span class="mono g">状态</span>
        <span class="evl"><span class="catalog-status progress" aria-hidden="true"></span>有实质进展</span>
        <span class="evl"><span class="catalog-status steady" aria-hidden="true"></span>本期无重大进展</span>
      </div>
      <div class="catalog-timeline">
        <div class="catalog-timeline-row pending-issue">
          <div class="catalog-timeline-rail"><span class="mono g">Next</span><span class="num">${num(issues.length + 1)}</span></div>
          <div class="catalog-issue">
            <p class="mono g">待核查</p>
            <h2 class="display h3">下一期研究动态</h2>
            <p class="small">完成新的原文核查后新增一期。<a class="link" href="?view=overview#new-papers" data-candidate-link>自动论文线索</a></p>
          </div>
        </div>
        ${issues.map((issue, i) => {
          const recommended = asArray(issue.recommended).map(paperById).filter(Boolean);
          return `<article class="catalog-timeline-row${issue.status === 'no-major-progress' ? ' quiet' : ''}" data-issue-id="${esc(issue.id)}">
            <div class="catalog-timeline-rail">
              <span class="mono g">Issue</span>
              <span class="num">${issueOrdinal(issue)}</span>
              <time class="mono g" datetime="${esc(dateISO(issue.end))}">${dateText(issue.end)}</time>
              <span class="catalog-issue-id mono g">${esc(issue.id)}</span>
            </div>
            <div class="catalog-issue">
              <div class="catalog-issue-head">${catalogIssueStatus(issue)}</div>
              <h2 class="display">${esc(issue.title)}</h2>
              <p class="lead">${esc(issue.summary)}</p>
              ${catalogIssueMetrics(issue)}
              ${recommended.length ? '<h3 class="mono g">推荐精读</h3>' : ''}
              ${recommended.map(p => `<button class="catalog-recommendation" data-paper="${esc(p.id)}">
                <span class="catalog-rec-image">${paperPhoto(p)}</span>
                <span class="catalog-rec-caption"><span class="mono g">${esc(p.journal)} · ${dateText(p.date)}</span><span class="h4">${esc(displayTitle(p))}</span></span>
                ${icon('arrow')}
              </button>`).join('')}
              ${catalogIssueSources(issue)}
            </div>
          </article>`;
        }).join('')}
      </div>
    </div>`;
  }

  function showPaper(id) {
    const paper = paperById(id);
    if (!paper) return;

    const dialog = $('#paperDialog');
    const focusedStep = dialog.open ? document.activeElement?.dataset.paperStep : null;
    activePaperId = id;
    const position = state.data.papers.findIndex(record => record.id === id);
    const title = esc(displayTitle(paper));
    const favorite = state.favorites.has(id);
    const selected = state.compare.has(id);
    const isRecommended = latestRecommended().some(record => record.id === id);
    const readingGuide = asArray(paper.readingGuide);
    const section = (label, kind, content) => `
      <section class="paper-field">
        <div class="paper-label"><h3 class="mono g">${label}</h3>${kind ? evidenceBadge(kind) : ''}</div>
        <div class="field-content">${content}</div>
      </section>`;
    const paragraph = value => `<p>${esc(textValue(value))}</p>`;

    $('#paperDialogContent').innerHTML = `
      <div class="paper-sheet">
        <header class="paper-bar">
          <span class="mono g">研究卡片 · ${num(position + 1)} / ${num(state.data.papers.length)}</span>
          <div class="paper-actions">
            <button type="button" class="ibtn" data-action="copy-paper" aria-label="复制论文 DOI">${icon('external')}</button>
            <button type="button" class="ibtn favorite-button${favorite ? ' active' : ''}" data-favorite="${esc(id)}" aria-pressed="${favorite}" aria-label="${favorite ? '取消收藏' : '收藏'}：${title}">${icon('bookmark')}</button>
            <button type="button" class="ibtn close-paper" data-close="paperDialog" aria-label="关闭研究卡片" autofocus>${icon('close')}</button>
          </div>
        </header>
        <div class="paper-cover tile on-photo">
          ${paperPhoto(paper, { scrim: 'tb', eager: true, sizes: '(max-width: 1000px) 100vw, 976px' })}
          <div class="paper-cover-line paper-cover-bottom">
            <div class="paper-cover-chips">${paperChips(paper)}${isRecommended ? '<span class="chip m featured-label">本期精读</span>' : ''}</div>
          </div>
        </div>
        <div class="paper-body">
          <header class="paper-intro">
            <p class="mono g">${esc(paper.journal)}</p>
            <h2 id="paperDialogTitle" class="display">${title}</h2>
            <p class="en" lang="en">${esc(paper.title)}</p>
          </header>
          ${paper.publicationType === 'preprint' ? '<p class="limit preprint-warning">预印本未经同行评议，请核查最新版本与是否已有正式发表版本。</p>' : ''}
          <dl class="paper-spec">
            <div><dt class="mono g">发表</dt><dd>${dateText(paper.date)}</dd></div>
            <div><dt class="mono g">方法</dt><dd>${esc(paper.method)}</dd></div>
            <div><dt class="mono g">材料</dt><dd>${esc(asArray(paper.materials).join(' · '))}</dd></div>
            <div><dt class="mono g">主题</dt><dd>${esc(asArray(paper.topics).join(' · '))}</dd></div>
          </dl>
          ${paper.dateNote ? `<p class="small date-note">发表日期说明：${esc(paper.dateNote)}</p>` : ''}
          ${section('研究问题', 'editor', paragraph(paper.question))}
          ${section('实验设计', '', paragraph(paper.design))}
          ${section('关键物理机制', 'author', paragraph(paper.mechanism))}
          <section class="paper-full">
            <header class="paper-block-title"><h3 class="mono g">性能 / 结构数据 · 必须连同条件阅读</h3></header>
            <div class="metrics">${metricItems(paper).map(metric => metricMarkup(paper, metric, 'mt')).join('')}</div>
          </section>
          <section class="paper-full">
            <header class="paper-block-title">
              <h3 class="mono g">可复现实验方法</h3>
            </header>
            ${parameterMarkup(paper)}
          </section>
          ${section('局限性', '', `<div class="limit">${paragraph(paper.limitations)}</div>`)}
          ${section('与既有研究的差异', 'editor', paragraph(paper.difference))}
          ${paper.readingReason ? section('推荐理由', 'editor', `
            ${paragraph(paper.readingReason)}
            <ol class="paper-steps">${readingGuide.map((step, index) => `
              <li><span class="paper-step-num mono" aria-hidden="true">${index + 1}</span>${paragraph(step)}</li>`).join('')}
            </ol>`) : ''}
          ${section('来源与核查状态', '', `
            ${paragraph(paper.sourceAccess || '来源访问深度待核查。')}
            <div class="src">${sourceLinks(paper).map(source => link(source.url, source.label || '原始来源')).join('')}${paper.doi ? link('https://doi.org/' + paper.doi, 'DOI: ' + paper.doi) : ''}</div>`)}
        </div>
        <footer class="paper-dock">
          <label class="cmp${selected ? ' on' : ''}">
            <input type="checkbox" data-compare="${esc(id)}" aria-label="${selected ? '移出对比' : '加入对比'}：${title}"${selected ? ' checked' : ''}>
            <span>${selected ? '已加入对比' : '加入对比'}</span>
          </label>
          <div class="paper-actions">
            <button type="button" class="btn out sm paper-prev" data-paper-step="-1">${icon('arrow')} 上一篇</button>
            <button type="button" class="btn pri sm" data-paper-step="1">下一篇 ${icon('arrow')}</button>
          </div>
        </footer>
      </div>`;

    dialog.querySelectorAll('.paper-body > *').forEach((element, index) => element.style.setProperty('--i', index));
    showDialog(dialog);
    dialog.scrollTop = 0;
    if (focusedStep) dialog.querySelector(`[data-paper-step="${focusedStep}"]`)?.focus({ preventScroll: true });
    hydratePhotos(dialog);
  }

  function showComparison() {
    const papers = [...state.compare].map(paperById).filter(Boolean);
    if (papers.length < 2) {
      toast('至少选择两篇论文后开始对比。');
      return;
    }

    const dialog = $('#compareDialog');
    const alreadyOpen = dialog.open;
    const previousFocus = dialog.contains(document.activeElement) ? document.activeElement : null;
    const previousTop = dialog.scrollTop;
    const previousLeft = dialog.querySelector('.compare-scroll')?.scrollLeft || 0;
    const usedPhotos = new Set();
    const metricLabel = '性能数据与测试条件';
    const comparisonValue = (paper, label, formatter) => label === metricLabel
      ? metricItems(paper).map(metric => `
        <div class="comparison-metric">
          ${evidenceBadge(metricEvidence(paper, metric))}
          <strong>${esc(metric.label)}：${esc(textValue(metric.value))}</strong>
          <p class="comparison-conditions">${esc(metric.conditions || '条件未完整核实')}</p>
        </div>`).join('')
      : `<p>${esc(formatter(paper))}</p>`;
    const headCards = papers.map(paper => `
      <article class="compare-card pcard">
        <div class="compare-picture on-photo">
          ${paperPhoto(paper, { scrim: 't', sizes: '(max-width: 767px) 230px, 30vw' }, usedPhotos)}
          <span class="chip m glass">${esc(shortMethod(paper))}</span>
          <button type="button" class="ibtn compare-remove" data-remove-compare="${esc(paper.id)}" aria-label="移除对比：${esc(displayTitle(paper))}">${icon('close')}</button>
        </div>
        <h3 class="display">${esc(displayTitle(paper))}</h3>
        <p class="mono g">${esc(paper.journal)} · ${dateText(paper.date)}</p>
      </article>`).join('');

    const groups = comparisonGroups().map(([group, rows], index) => {
      const visibleRows = rows.map(([label, formatter]) => ({
        label,
        formatter,
        same: new Set(papers.map(formatter)).size === 1,
      })).filter(({ same }) => !compareDifferences || !same);
      if (!visibleRows.length) return '';
      const headerId = `comparisonGroup${index}`;
      return `
        <section class="compare-group">
          <h3 class="mono" id="${headerId}">${num(index + 1)} — ${group}</h3>
          <table class="comparison-table" aria-labelledby="${headerId}">
            <colgroup><col class="compare-label-col"><col span="3"></colgroup>
            <thead class="sr-only"><tr><th scope="col">比较维度</th>${papers.map(paper => `<th scope="col">${esc(displayTitle(paper))}</th>`).join('')}${papers.length < 3 ? '<th scope="col">第三篇待选</th>' : ''}</tr></thead>
            <tbody>${visibleRows.map(({ label, formatter, same }) => `
              <tr${same ? ' class="compare-same"' : ''}>
                <th scope="row">${label}${label === metricLabel ? '<small>测量方法与条件不同<br>不可直接排名</small>' : ''}</th>
                ${papers.map(paper => `<td>${comparisonValue(paper, label, formatter)}</td>`).join('')}
                ${papers.length < 3 ? '<td class="na">—</td>' : ''}
              </tr>`).join('')}</tbody>
          </table>
        </section>`;
    }).join('');

    $('#compareDialogContent').innerHTML = `
      <div class="compare-sheet">
        <header class="compare-top">
          <div>
            <p class="mono g">论文库 / 论文对比</p>
            <h2 class="display" id="compareDialogTitle">论文对比</h2>
            <p class="lead">并排读条件，而不是并排排名数字。</p>
          </div>
          <button type="button" class="ibtn compare-close" data-close="compareDialog" aria-label="关闭论文对比" autofocus>${icon('close')}</button>
        </header>
        <div class="compare-controls">
          <label class="diff">仅显示差异项 <input id="differencesOnly" type="checkbox"${compareDifferences ? ' checked' : ''}></label>
          <button type="button" class="btn out sm" data-action="export-comparison">导出对比表 ${icon('download')}</button>
        </div>
        <div class="compare-scroll" tabindex="0" aria-label="横向滚动论文对比表">
          <div class="compare-track">
            <div class="compare-head">
              <div class="compare-count"><span class="num">${papers.length}<span>/3</span></span><p class="small">最多同时对比 3 篇</p></div>
              ${headCards}
              ${papers.length < 3 ? '<button type="button" class="compare-add" data-action="add-comparison"><span class="compare-plus" aria-hidden="true">+</span><span>添加第三篇</span><span class="small">从论文库或收藏中选择</span></button>' : ''}
            </div>
            ${groups || '<p class="compare-no-difference">当前论文在所列维度没有差异。</p>'}
          </div>
        </div>
        <aside class="limit compare-limit"><p>不同材料、厚度、制备路径与测试条件的数据，不能直接进行性能排名。THz 模型拟合、Hall 与 FET 场效应迁移率分别保留提取条件。</p></aside>
      </div>`;

    showDialog(dialog);
    if (alreadyOpen) {
      dialog.scrollTop = previousTop;
      dialog.querySelector('.compare-scroll').scrollLeft = previousLeft;
      if (previousFocus?.id === 'differencesOnly') $('#differencesOnly').focus({ preventScroll: true });
      else if (previousFocus?.dataset.removeCompare) dialog.querySelector('.compare-close').focus({ preventScroll: true });
    } else {
      dialog.scrollTop = 0;
    }
    hydratePhotos(dialog);
  }

  function renderGlobalSearch() {
    const query = $('#globalSearch').value.trim();
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const papers = state.data.papers.filter(paper => {
      const searchable = [paper.title, paper.titleZh, paper.question, paper.mechanism, paper.method,
        paper.journal, ...asArray(paper.topics), ...asArray(paper.materials)].join(' ').toLowerCase();
      return terms.every(term => searchable.includes(term));
    });
    const resultContainer = $('#globalSearchResults');
    resultContainer.innerHTML = `
      <div class="col search-records">
        <p class="mono g search-col-label" role="status">${query ? '搜索结果' : '研究文献'} · ${num(papers.length)} 篇</p>
        <div class="search-results-list">
          ${papers.length ? papers.map((paper, index) => `
            <div class="search-result-item" style="--result-index:${Math.min(index, 5)}">
              <button type="button" class="it search-result" data-search-paper="${esc(paper.id)}">
                <span class="search-result-text">
                  <strong>${highlight(displayTitle(paper), query)}</strong>
                  ${query && paper.title && paper.title !== displayTitle(paper) && terms.some(term => paper.title.toLowerCase().includes(term)) ? `<span class="search-en" lang="en">${highlight(paper.title, query)}</span>` : ''}
                  <span class="mono g">${esc(paper.journal)} · ${dateText(paper.date)}</span>
                </span>
                ${icon('arrow')}
              </button>
              <div class="search-thumb" aria-hidden="true">${paperPhoto(paper, { sizes: '56px' })}</div>
            </div>`).join('') : '<p class="search-empty">没有匹配论文。试试材料、制备方法或物理机制。</p>'}
        </div>
        <button type="button" class="btn pri sm search-to-library" data-action="search-library">在论文库查看结果 ${icon('arrow')}</button>
      </div>
      <div class="col search-topics">
        <p class="mono g search-col-label">主题与方法</p>
        <div class="tags">${['气相生长', '晶体结构', '缺陷', '空间微重力', '相选择', 'Raman'].map(topic => `
          <button type="button" class="chip" data-search-topic="${topic}">${topic}</button>`).join('')}</div>
        <p class="small">检索已收录的论文与阅读线索，不代表全网实时论文搜索。</p>
        <p class="search-keys mono g"><kbd>↑↓</kbd> 选择 <kbd>↵</kbd> 打开</p>
      </div>`;
    hydratePhotos(resultContainer);
  }

  function initializeOverlayShortcuts() {
    const paperDialog = $('#paperDialog');
    const searchDialog = $('#searchDialog');
    paperDialog.addEventListener('keydown', event => {
      const key = event.key.toLowerCase();
      if (event.altKey || event.ctrlKey || event.metaKey || (key !== 'j' && key !== 'k')) return;
      if (event.target.matches('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      paperDialog.querySelector(`[data-paper-step="${key === 'j' ? 1 : -1}"]`)?.click();
    });
    searchDialog.addEventListener('keydown', event => {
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
    });
  }

  async function loadDataset(){
    const snapshot = $('#offlineData');
    if (snapshot) return JSON.parse(snapshot.textContent);
    const response = await fetch('./data.json', {cache:'no-store'});
    if (!response.ok) throw new Error('data');
    return response.json();
  }

  initializeV3();
  initializeRedesign();
  if (typeof initializeOverlayShortcuts === 'function') initializeOverlayShortcuts();
  initReveal($('.ftr'));
  load();
})();
