'use strict';
const $ = selector => document.querySelector(selector);
const query = new URLSearchParams(location.search);
const currentPage = document.body.dataset.page;
let consent = false;
let currentSite = null;
let adObserver = null;
let toastTimer;

async function request(path, body) {
  const options = { credentials: 'same-origin', cache: 'no-store' };
  if (body !== undefined) {
    options.method = 'POST';
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  const response = await fetch('api/' + path, options);
  let result;
  try { result = await response.json(); } catch { throw new Error('服务器返回的数据无法读取'); }
  if (!response.ok) throw new Error(result.error || '服务暂时不可用');
  return result;
}
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function notice(message, error = false) {
  const toast = $('#toast'); if (!toast) return;
  toast.textContent = message; toast.classList.toggle('error', error); toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 4500);
}
function showFailure(target, message) {
  target.replaceChildren(element('p', message, 'failure'));
}
function showConsent() {
  const status = $('#consent-status');
  if (status) status.textContent = consent ? '当前状态：已开启个性化推荐' : '当前状态：未开启个性化推荐';
}
async function refreshConsent() {
  const data = await request('consent');
  consent = data.enabled === true; showConsent();
}
function setupConsent() {
  const dialog = $('#privacy-dialog'); if (!dialog) return;
  document.querySelectorAll('.privacy-toggle').forEach(button => button.addEventListener('click', () => { showConsent(); dialog.showModal(); }));
  $('#close-privacy').addEventListener('click', () => dialog.close());
  for (const action of ['enable', 'disable']) {
    $('#consent-' + action).addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const data = await request('consent', {action});
        consent = data.enabled === true; showConsent(); dialog.close();
        notice(consent ? '已开启个性化推荐' : '已关闭个性化并清除兴趣记录');
        if (currentSite) await loadAd();
      } catch (error) { notice('设置失败：' + error.message, true); }
      finally { button.disabled = false; }
    });
  }
}
function siteLink(id) { return 'site.html?id=' + encodeURIComponent(id); }
// 每组主题拥有独立的配色和图片；同主题的两站采用不同排版与图片。
const siteThemes = {
  watch:    { index: 0,  color: '#5e554c', pale: '#f0e9e0', alt: 'watch-alt.jpg', label: '时间与细节' },
  shoes:    { index: 1,  color: '#6a513a', pale: '#efe6d9', alt: 'shoes-alt.jpg', label: '步履与日常' },
  books:    { index: 2,  color: '#605548', pale: '#eee9dc', alt: 'books-alt.jpg', label: '阅读与想象' },
  coffee:   { index: 3,  color: '#73503d', pale: '#f1e4d7', alt: 'coffee-alt.jpg', label: '咖啡与风味' },
  outdoor:  { index: 4,  color: '#455f4b', pale: '#e2eadc', alt: 'outdoor-alt.jpg', label: '自然与远行' },
  camera:   { index: 5,  color: '#435566', pale: '#e1e9ed', alt: 'camera-alt.jpg', label: '光影与观察' },
  audio:    { index: 6,  color: '#564c68', pale: '#e9e4f0', alt: 'audio-alt.jpg', label: '声音与聆听' },
  computer: { index: 7,  color: '#455e65', pale: '#e0e9e9', alt: 'computer-alt.jpg', label: '工具与创造' },
  travel:   { index: 8,  color: '#486577', pale: '#e0ebef', alt: 'travel-alt.jpg', label: '旅行与发现' },
  home:     { index: 9,  color: '#816653', pale: '#f0e8df', alt: 'kitchen.jpg', label: '居住与美感' },
  fitness:  { index: 10, color: '#755a4c', pale: '#f0e5df', alt: 'fitness-alt.jpg', label: '运动与活力' },
  plants:   { index: 11, color: '#526c4d', pale: '#e5ecdc', alt: 'plants-alt.jpg', label: '植物与生长' },
};
function applySiteTheme(site) {
  const match = /^([a-z]+)-(\d+)$/.exec(site.id);
  const knownTheme = match && siteThemes[match[1]];
  // 新增站点无需改代码：用站点编号稳定选择配色和版式。
  const palettes = [
    ['#5e554c', '#f0e9e0'], ['#455f4b', '#e2eadc'],
    ['#435566', '#e1e9ed'], ['#73503d', '#f1e4d7'],
    ['#564c68', '#e9e4f0'], ['#816653', '#f0e8df']
  ];
  const hash = Array.from(site.id || '').reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 0);
  const [color, pale] = palettes[hash % palettes.length];
  const theme = knownTheme || { color, pale, label: site.category || '生活与发现' };
  const second = match ? Number(match[2]) % 2 === 0 : hash % 2 === 0;
  document.body.dataset.edition = second ? 'feature' : 'journal';
  document.body.style.setProperty('--site-accent', theme.color);
  document.body.style.setProperty('--site-pale', theme.pale);
  $('#site-edition').textContent = second ? 'THE EDIT / 专题观察' : 'THE JOURNAL / 生活笔记';
  $('#stories-label').textContent = second ? 'PERSPECTIVES / 观点与观察' : 'FIELD NOTES / 内容手记';
  $('#stories-title').textContent = second ? '换个角度，继续发现' : '从这里，展开探索';
  $('#site-art-number').textContent = 'THEME / ' + (site.category || '发现');
  $('#site-art-title').textContent = theme.label;
  const image = $('#site-image');
  const file = second && theme.alt ? theme.alt : site.image;
  if (typeof file === 'string' && /^[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(file)) {
    image.src = 'assets/' + file;
    image.alt = site.name + '主题图片';
    image.hidden = false;
  }
}
// 规范地址仅为未来公开版准备；localhost 仍用于本机调试。
function updateSearchMetadata(title, description, page, id) {
  document.title = title + ' | 漫游网络';
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.content = description || '漫游网络主题内容';
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.append(canonical); }
  canonical.href = 'https://a.xn--4rr70v.site/ad-v1/' + page + '?id=' + encodeURIComponent(id);
}
function renderSites(sites) {
  const container = $('#sites');
  const input = $('#site-search');
  function update() {
    const term = input.value.trim().toLowerCase();
    const filtered = sites.filter(site => [site.name, site.category, site.description].some(value => String(value || '').toLowerCase().includes(term)));
    $('#empty').hidden = filtered.length !== 0;
    container.replaceChildren(...filtered.map((site, index) => {
      const link = element('a', null, 'site-card'); link.href = siteLink(site.id);
      const top = element('div', null, 'card-top'); top.append(element('span', String(index + 1).padStart(2, '0') + ' / JOURNAL'), element('span', '↗', 'arrow'));
    const graphic = element('div', null, 'card-graphic'); graphic.dataset.tone = String(index % 6);
    if (typeof site.image === 'string' && /^[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(site.image)) {
      const image = document.createElement('img'); image.src = 'assets/' + site.image; image.alt = ''; image.loading = 'lazy'; graphic.append(image);
    } else graphic.append(element('span', '✳'));
    graphic.append(element('small', site.category || '发现'));
      const bottom = element('div', null, 'card-bottom'); bottom.append(element('span', site.category || '主题', 'card-category'), element('h3', site.name), element('p', site.description));
      link.append(top, graphic, bottom); return link;
    }));
  }
  input.addEventListener('input', update); update();
}
async function loadDirectory() {
  const target = $('#sites');
  try {
    const data = await request('sites');
    if (!Array.isArray(data.sites)) throw new Error('站点数据格式不正确');
    const count = $('#site-count');
    if (count) count.textContent = data.sites.length + ' 个主题站点';
    renderSites(data.sites);
  } catch (error) { showFailure(target, '暂时无法加载站点：' + error.message); }
}
function renderArticles(articles) {
  const target = $('#articles');
  if (!Array.isArray(articles) || !articles.length) { showFailure(target, '这个站点暂时没有内容。'); return; }
  target.replaceChildren(...articles.map((article, index) => {
    const button = element('button', null, 'article-card'); button.type = 'button';
    button.append(element('span', String(index + 1).padStart(2, '0'), 'article-index'));
    const body = element('div'); body.append(element('span', article.category || currentSite.category, 'card-category'), element('h3', article.title), element('p', article.summary));
    button.append(body, element('span', '↗', 'article-arrow'));
    button.addEventListener('click', async () => {
      $('#article-category').textContent = article.category || currentSite.category;
      $('#article-title').textContent = article.title;
      $('#article-summary').textContent = article.summary;
      $('#article-dialog').showModal();
      if (!consent) return;
      try { await request('behavior', {siteId: currentSite.id, articleId: article.id}); await loadAd(); }
      catch (error) { notice('浏览记录暂时无法更新：' + error.message, true); }
    });
    return button;
  }));
}
async function loadAd() {
  const target = $('#advertisement');
  if (adObserver) { adObserver.disconnect(); adObserver = null; }
  try {
    const data = await request('recommend?siteId=' + encodeURIComponent(currentSite.id));
    if (!data.ad || !data.ad.id) throw new Error('没有可展示的广告');
    const ad = data.ad;
    const label = element('span', '广告 · SPONSORED', 'ad-label');
    const art = element('div', null, 'ad-art');
    if (typeof ad.image === 'string' && /^[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(ad.image)) {
      const image = document.createElement('img'); image.src = 'assets/' + ad.image; image.alt = ''; art.append(image);
    } else art.append(element('span', '✳'));
    art.append(element('small', ad.category || 'DISCOVER'));
    const body = element('div', null, 'ad-content');
    body.append(element('span', data.personalized ? '为你推荐' : '发现精选', 'ad-tag'), element('h3', ad.title), element('p', ad.description), element('p', data.reason || '', 'ad-reason'));
    const link = element('a', '查看广告详情 ↗', 'ad-link');
    link.href = 'ad.html?id=' + encodeURIComponent(ad.id);
    link.addEventListener('click', async event => {
      // 普通点击先等待统计请求，最多等 1 秒；其他打开方式保留浏览器原有行为。
      const plainClick = event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
      if (plainClick) event.preventDefault();
      const count = fetch('api/clicks', {method:'POST', credentials:'same-origin', keepalive:true, headers:{'Content-Type':'application/json'}, body:JSON.stringify({siteId:currentSite.id, adId:ad.id})}).then(response => response.text()).catch(() => {});
      if (plainClick) {
        await Promise.race([count, new Promise(resolve => setTimeout(resolve, 1000))]);
        window.location.assign(link.href);
      }
    });
    body.append(link); target.replaceChildren(label, art, body);
    if ('IntersectionObserver' in window) {
      adObserver = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.25)) return;
        adObserver.disconnect(); adObserver = null;
        request('impressions', {siteId:currentSite.id, adId:ad.id}).catch(() => notice('展示统计暂时不可用', true));
      }, {threshold: 0.25});
      adObserver.observe(target);
    }
  } catch (error) { showFailure(target, '广告暂时不可用：' + error.message); }
}
async function loadSite() {
  const id = query.get('id');
  if (!id) { showFailure($('#articles'), '没有找到站点编号，请返回站点目录。'); return; }
  try {
    const data = await request('sites/' + encodeURIComponent(id));
    currentSite = data.site || data;
    if (!currentSite.id) throw new Error('站点不存在');
    applySiteTheme(currentSite);
    updateSearchMetadata(currentSite.name, currentSite.description, 'site.html', currentSite.id);
    $('#crumb').textContent = currentSite.name;
    $('#site-name').textContent = currentSite.name;
    $('#site-category').textContent = currentSite.category || '主题站点';
    $('#site-description').textContent = currentSite.description;
    renderArticles(currentSite.articles);
    await loadAd();
  } catch (error) { $('#site-name').textContent = '暂时无法打开'; showFailure($('#articles'), error.message); }
}
async function loadAdPage() {
  const id = query.get('id');
  try {
    if (!id) throw new Error('没有找到广告编号');
    const data = await request('ads/' + encodeURIComponent(id));
    const ad = data.ad || data;
    if (!ad.id) throw new Error('广告不存在');
    updateSearchMetadata(ad.title, ad.description, 'ad.html', ad.id);
    $('#ad-title').textContent = ad.title; $('#ad-category').textContent = ad.category || '精选';
    $('#ad-description').textContent = ad.description; $('#ad-product').textContent = ad.productName || ad.title;
    // 仅在配置了合法 HTTPS 地址时展示外部推广链接；原有站内广告详情和点击统计仍保留。
    if (typeof ad.landingUrl === 'string' && /^https:\/\//i.test(ad.landingUrl)) {
      try {
        const url = new URL(ad.landingUrl);
        if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) {
          const link = $('#external-link');
          link.href = url.href;
          link.textContent = ad.provider ? '前往' + ad.provider + '查看 ↗' : '前往商家查看 ↗';
          $('#external-offer').hidden = false;
          $('#ad-disclosure').textContent = '以下为推广内容；点击链接将离开本站。';
        }
      } catch { /* 无效链接不展示 */ }
    }
    if (typeof ad.image === 'string' && /^[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(ad.image)) {
      const image = document.createElement('img'); image.src = 'assets/' + ad.image; image.alt = ad.productName || ad.title; $('.ad-visual').replaceChildren(image);
    }
  } catch (error) { $('#ad-title').textContent = '广告暂时无法打开'; $('#ad-description').textContent = error.message; }
}
const pct = (clicks, impressions) => impressions ? (clicks * 100 / impressions).toFixed(1) + '%' : '—';
async function loadStats() {
  const rows = $('#stats-rows');
  try {
    const data = await request('stats');
    if (!Array.isArray(data.stats)) throw new Error('统计数据格式不正确');
    let impressions = 0, clicks = 0;
    const elements = data.stats.map(row => {
      const imp = Number(row.impressions) || 0, click = Number(row.clicks) || 0;
      impressions += imp; clicks += click;
      const tr = document.createElement('tr');
      [row.siteId, row.adId, imp, click, pct(click, imp)].forEach(value => tr.append(element('td', String(value))));
      return tr;
    });
    if (!elements.length) { const tr=document.createElement('tr'), td=element('td','还没有投放数据，去主题站浏览广告吧。'); td.colSpan=5; tr.append(td); elements.push(tr); }
    rows.replaceChildren(...elements);
    $('#total-impressions').textContent = impressions; $('#total-clicks').textContent = clicks; $('#total-ctr').textContent = pct(clicks, impressions);
  } catch (error) { const tr=document.createElement('tr'), td=element('td','统计暂时不可用：' + error.message); td.colSpan=5; tr.append(td); rows.replaceChildren(tr); }
}
async function init() {
  setupConsent();
  if ($('#privacy-dialog')) {
    try { await refreshConsent(); } catch { notice('暂时无法读取兴趣设置', true); }
  }
  if (currentPage === 'directory') await loadDirectory();
  if (currentPage === 'site') {
    $('#close-article').addEventListener('click', () => $('#article-dialog').close());
    $('#done-article').addEventListener('click', () => $('#article-dialog').close());
    await loadSite();
  }
  if (currentPage === 'ad') await loadAdPage();
  if (currentPage === 'stats') { $('#reload-stats').addEventListener('click', loadStats); await loadStats(); }
}
init();
