const $ = (id) => document.getElementById(id);
const esc = (value) => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const number = (value, places = 2) => Number(value).toLocaleString('zh-CN', {minimumFractionDigits:places, maximumFractionDigits:places});
const pct = (value, places = 1) => number(value * 100, places) + '%';
const signed = (value, places = 1) => (value > 0 ? '+' : '') + pct(value, places);
const rate = (v) => (v*100).toLocaleString('zh-CN', {maximumFractionDigits:2}) + '%';
const reportFile = (r) => /^reports\/[0-9]{6}-[0-9]{4}-[0-9]{2}-[0-9]{2}(?:-[\w-]+)?\.html$/.test(r.url) ? r.url : null;
const state = {stocks:[],byCode:new Map(),reports:[],selected:null,returnHash:'#overview'};
const reportsFor = (code) => state.reports.filter(r => r.code === code);
const reportLink = (r, label) => '<a class="report-link" href="' + esc(r.url) + '">' + esc(label) + ' <span aria-hidden="true">↗</span></a>';

function renderSnapshot() {
  const dates = state.stocks.map(s => s.asOf).sort();
  const dateLabel = dates[0] === dates.at(-1) ? dates[0] : dates[0] + ' 至 ' + dates.at(-1);
  $('asof').textContent = '工作簿快照  ·  ' + dateLabel.replaceAll('-', '.');
  $('coverage').innerHTML = state.stocks.length + '<small>家</small>';
  const mid = Math.floor(state.stocks.length / 2);
  const median = (state.stocks[mid].upside + state.stocks[Math.floor((state.stocks.length - 1) / 2)].upside) / 2;
  $('median-space').textContent = signed(median);
  $('report-count').innerHTML = state.reports.length + '<small>篇</small>';
  const first = state.stocks[0];
  if (first && state.stocks.every(s => s.years[0].year === first.years[0].year && s.years[2].year === first.years[2].year)) {
    $('cagr-period').textContent = first.years[0].year + '–' + first.years[2].year + 'E 复合';
  }
  const top = state.stocks.slice(0, 5);
  const maxSize = Math.max(...top.map(s => Math.abs(s.upside)), .001);
  $('bars').innerHTML = top.map((s,i) => '<button type="button" class="bar-row" data-chart="' + esc(s.code) + '" title="查看' + esc(s.name) + '的增长路径"><span class="bar-index">' + String(i+1).padStart(2,'0') + '</span><span class="bar-name">' + esc(s.name) + '</span><span class="track" aria-hidden="true"><i class="fill" style="width:' + (Math.abs(s.upside) / maxSize * 100) + '%;' + (s.upside < 0 ? 'background:#d7a278' : '') + '"></i></span><span class="bar-value">' + signed(s.upside) + '</span></button>').join('');
  $('chart-stock').innerHTML = state.stocks.map(s => '<option value="' + esc(s.code) + '">' + esc(s.name) + '</option>').join('');
  state.selected = first.code;
  $('chart-stock').value = state.selected;
  renderRows();
  renderLibrary();
}

function renderRows() {
  const q = $('query').value.trim().toLowerCase();
  const mode = $('report-filter').value;
  const visible = state.stocks.filter(s => (s.name.toLowerCase().includes(q) || s.code.includes(q)) && (mode === 'all' || (mode === 'yes') === Boolean(reportsFor(s.code).length)));
  $('result-count').textContent = visible.length + ' 家';
  $('no-results').hidden = visible.length > 0;
  $('stock-rows').innerHTML = visible.map(s => {
    const reports = reportsFor(s.code);
    const id = esc(s.code);
    const rank = state.stocks.indexOf(s)+1;
    return '<tr class="' + (rank <= 3 ? 'top' : '') + '"><td><span class="rank-id">' + String(rank).padStart(2,'0') + '</span></td><td><a class="company" href="#stock-' + id + '">' + esc(s.name) + '<small>' + id + (reports.length ? '<span class="mobile-extra"> · 有报告</span>' : '') + '</small></a></td><td class="num">' + number(s.price) + '</td><td class="num">' + number(s.fairPrice) + '</td><td class="num"><span class="gain' + (s.upside < 0 ? ' negative' : '') + '">' + signed(s.upside) + '</span></td><td class="num">' + pct(s.reverseCagr3) + '</td><td class="report-cell">' + (reports.length ? reportLink(reports[0],'阅读报告') : '<span class="pending">待补充</span>') + '</td><td class="open-cell"><a class="row-open" href="#stock-' + id + '" aria-label="查看' + esc(s.name) + '估值详情">›</a></td></tr>';
  }).join('');
}

function axisRange(rates) {
  const max = Math.max(0, ...rates), min = Math.min(0, ...rates);
  const rough = (max - min || 10) / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = ([1,1.5,2,2.5,3,4,5,7.5,10].find(k => k*magnitude >= rough) || 10) * magnitude;
  const start = Math.floor(min/step + .000001)*step;
  const stop = Math.max(start+step, Math.ceil(max/step - .000001)*step);
  return {start,stop,step};
}

function renderTrend() {
  const s = state.byCode.get(state.selected);
  const host = $('trend');
  if (!s || !host.clientWidth) return;
  const years = s.years.slice(0,5);
  $('growth-caption').textContent = years[0].year + '–' + years.at(-1).year + 'E · 逐年同比增速';
  const width = Math.max(210,host.clientWidth), height = host.clientHeight < 120 ? 146 : host.querySelector('svg')?.getBoundingClientRect().height || 149;
  const left = 37, right = 17, top = 7, bottom = height - 22;
  const {start,stop,step} = axisRange(years.flatMap(y => [y.authorGrowth*100,y.reverseGrowth*100]));
  const x = (i) => left + i*(width-right-left)/Math.max(1,years.length-1);
  const y = (value) => bottom - (value*100-start)/(stop-start)*(bottom-top);
  let grid = '';
  for(let v=start; v < stop+step/2; v+=step) {
    grid += '<path d="M'+left+' '+y(v/100)+' H'+(width-right)+'" stroke="#dce1d5" stroke-dasharray="3 4"/><text x="'+(left-6)+'" y="'+(y(v/100)+3)+'" text-anchor="end">'+Number(v.toFixed(1))+'%</text>';
  }
  const points = key => years.map((d,i) => x(i) + ',' + y(d[key])).join(' ');
  const dots = (key,color,dash) => '<polyline points="'+points(key)+'" fill="none" stroke="'+color+'" stroke-width="2.4" '+(dash?'stroke-dasharray="5 4"':'')+' stroke-linecap="round" stroke-linejoin="round"/>' + years.map((d,i) => '<circle cx="'+x(i)+'" cy="'+y(d[key])+'" r="3.25" fill="'+(dash?'#fdfdf9':color)+'" stroke="'+color+'" stroke-width="1.6"/>').join('');
  const titles = years.map(d => d.year+'E，个人预测 '+rate(d.authorGrowth)+'，现价反推 '+rate(d.reverseGrowth));
  const targets = years.map((d,i) => '<text x="'+x(i)+'" y="'+(height-4)+'" text-anchor="middle">'+d.year+'E</text><rect class="chart-target" tabindex="0" role="img" aria-label="'+esc(titles[i])+'" data-year="'+i+'" x="'+(x(i)-12)+'" y="'+top+'" height="'+(bottom-top+7)+'" width="24" fill="transparent"><title>'+esc(titles[i])+'</title></rect>').join('');
  host.innerHTML = '<svg viewBox="0 0 '+width+' '+height+'" role="group" aria-label="'+esc(s.name)+'个人预测与现价反推净利润增速" font-size="10" font-family="Menlo,Consolas,monospace" fill="#738171"><defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#a4b995" stop-opacity=".26"/><stop offset="1" stop-color="#c0cfab" stop-opacity=".05"/></linearGradient></defs>'+grid+'<polygon points="'+x(0)+','+y(0)+' '+points('authorGrowth')+' '+x(years.length-1)+','+y(0)+'" fill="url(#chart-fill)"/>'+dots('authorGrowth','#35654f',false)+dots('reverseGrowth','#ac7441',true)+targets+'</svg><div class="chart-tip" hidden></div>';
  const tip = host.querySelector('.chart-tip');
  host.querySelectorAll('[data-year]').forEach(node => {
    const show = () => {tip.textContent = titles[Number(node.dataset.year)];tip.hidden=false;};
    node.addEventListener('mouseenter',show);node.addEventListener('focus',show);
    node.addEventListener('mouseleave',()=>{tip.hidden=true;});node.addEventListener('blur',()=>{tip.hidden=true;});
  });
}

function renderLibrary() {
  const n = new Set(state.reports.map(r=>r.code)).size;
  $('library-meta').textContent = '已收录 ' + n + ' 家公司、' + state.reports.length + ' 篇研究，按报告日期从新到旧排列。';
  $('report-list').innerHTML = state.reports.map(r => '<a href="'+esc(r.url)+'" class="report-card"><div class="rc-head"><span>'+esc(r.code)+' · '+esc(r.name)+'</span><i aria-hidden="true">↗</i></div><h2>'+esc(r.title)+'</h2><div class="rc-foot"><time>'+esc(r.date)+'</time><span>阅读全文 →</span></div></a>').join('');
}

function renderStock(s) {
  const reports = reportsFor(s.code), yrs = s.years;
  const a = s.sourceCells.author, b = s.sourceCells.reverse;
  $('dialog-label').textContent = '个股估值 · ' + s.code + ' · ' + s.asOf + ' 工作簿快照';
  $('dialog-body').innerHTML = '<h2 id="detail-title">'+esc(s.name)+'</h2><dl class="detail-metrics"><div><dt>表内股价 · 元</dt><dd>'+number(s.price)+'</dd></div><div><dt>个人估值 · 元</dt><dd>'+number(s.fairPrice)+'</dd></div><div><dt>估值空间</dt><dd>'+signed(s.upside)+'</dd></div></dl>'+
    '<p>上表模型估值为 <b>'+number(s.value)+'</b> 亿元，表内市值为 <b>'+number(s.marketCap)+'</b> 亿元，估值倍数为 <b>'+number(s.ratio)+' 倍</b>。</p>'+
    '<h3>现价对应怎样的增长？</h3><p>'+yrs.slice(0,3).map(d => d.year+'E 增长 <strong>'+rate(d.reverseGrowth)+'</strong>').join('，')+'。下表这条路径的前三年复合增速为 <strong>'+pct(s.reverseCagr3)+'</strong>，前五年为 <strong>'+pct(s.reverseCagr5)+'</strong>。</p>'+
    '<p class="notes">按该路径折现，估值为 '+number(s.reverseValue)+' 亿元，相对表内市值的拟合差额为 <strong>'+signed(s.reverseGap,2)+'</strong>。其他逐年增长组合也可能得到相近估值。</p>'+
    '<p class="muted">上表折现率 '+rate(s.discountRate)+'，永续增长率 '+rate(s.terminalGrowth)+'。下表折现率 '+rate(s.reverseDiscountRate)+'，永续增长率 '+rate(s.reverseTerminalGrowth)+'。</p>'+
    (s.notes.length?'<div class="notes">'+s.notes.map(t=>'<p class="muted">'+esc(t)+'</p>').join('')+'</div>':'')+
    '<h3>个股研究报告</h3><div class="detail-reports">'+(reports.length ? reports.map(r=>reportLink(r,r.title+' · '+r.date)).join(''):'<span class="pending">报告待补充</span>')+'</div>'+
    '<h3>逐年净利润路径</h3><div class="annual-wrap"><table class="annual"><thead><tr><th>预测年</th><th>个人增速</th><th>反推增速</th><th>个人净利<br>亿元</th><th>反推净利<br>亿元</th></tr></thead><tbody>'+
    yrs.map(d=>'<tr><td>'+d.year+'E</td><td>'+rate(d.authorGrowth)+'</td><td>'+rate(d.reverseGrowth)+'</td><td>'+number(d.authorProfit)+'</td><td>'+number(d.reverseProfit)+'</td></tr>').join('')+
    '</tbody></table></div><h3>数据出处</h3><p class="muted">'+esc(s.sourceFile)+' · '+esc(s.sourceSheet)+'。上表逐年增速 '+esc(a.growthRange)+'，估值比值 '+esc(a.ratioCell)+'；下表逐年增速 '+esc(b.growthRange)+'，拟合比值 '+esc(b.ratioCell)+'。</p>';
}

function renderMethod() {
  $('dialog-label').textContent = '估值口径';
  $('dialog-body').innerHTML = '<h2 id="detail-title">怎样读这张表？</h2><h3>估值空间决定排名</h3><p>采用每份工作簿“未来场景评估”上方的个人预测。模型把预测净利润和终值折现，加总为当前模型估值。每股估值等于该估值除以表内股本。</p><p class="formula">估值空间 = 上表模型估值 ÷ 表内市值 − 1</p><p>例如估值空间为 +50%，表示模型估值是表内市值的 1.5 倍。这个比例描述同一时点的估值差距，年化投资回报还取决于兑现时间和实际股价。</p><h3>现价对应的净利润增速</h3><p>采用同一页下方近似匹配表内收盘价的增长路径。详情保留每一年的净利润与增速，并列出反推估值相对市值的差额。</p><p class="formula">前三年复合增速 =（第三个预测年净利润 ÷ 下表基年净利润）<sup>1/3</sup> − 1</p><p>三年复合增速概括整个区间。首年高增长、随后持平，也可以得到正的三年复合增速。</p><h3>股价与报告日期</h3><p>股价使用工作簿保存的收盘价。页面标注工作簿快照日期；每篇研究保留各自的报告日期，文中当时的价格与假设可能与估值看板不同。</p>';
}

const dialog = $('detail-dialog');
function navigate() {
  const hash = location.hash;
  const fromLibrary = hash === '#reports';
  $('library').hidden = !fromLibrary;
  $('overview').hidden = fromLibrary;
  for (const [id,current] of [['nav-reports',fromLibrary],['nav-overview',!fromLibrary]]) {
    if(current) $(id).setAttribute('aria-current','page'); else $(id).removeAttribute('aria-current');
  }
  const company = hash.startsWith('#stock-') && state.byCode.get(hash.slice(7));
  if (hash === '#method' || company) {
    if(company) renderStock(company); else renderMethod();
    if(!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
  } else {
    if(dialog.open) dialog.close();
    state.returnHash = hash || '#overview';
    if(fromLibrary) window.scrollTo(0,0);
    if(hash === '#ranking') $('ranking').scrollIntoView();
    if(hash === '#overview') window.scrollTo(0,0);
  }
  if(!fromLibrary) requestAnimationFrame(renderTrend);
}

function closeDialog() {
  if(location.hash.startsWith('#stock-') || location.hash === '#method') history.replaceState(null,'',state.returnHash);
  navigate();
}
function selectStock(code) {
  if(!state.byCode.has(code)) return;
  state.selected=code;
  $('chart-stock').value=code;
  renderTrend();
}
async function fetchJSON(path) {
  const response=await fetch(path,{cache:'no-cache'});
  if(!response.ok) throw new Error(path+' '+response.status);
  return response.json();
}
try {
  const [model,library] = await Promise.all([fetchJSON('./data/valuations.json'),fetchJSON('./data/reports.json')]);
  state.stocks = model.stocks.slice().sort((a,b)=>b.ratio-a.ratio || a.code.localeCompare(b.code));
  state.byCode = new Map(state.stocks.map(s=>[s.code,s]));
  state.reports = library.reports.filter(reportFile).sort((a,b)=>b.date.localeCompare(a.date));
  renderSnapshot();
  $('query').addEventListener('input',renderRows);
  $('report-filter').addEventListener('change',renderRows);
  $('reset').addEventListener('click',()=>{$('query').value='';$('report-filter').value='all';renderRows();$('query').focus();});
  $('bars').addEventListener('click',e=>{const row=e.target.closest('[data-chart]');if(row) selectStock(row.dataset.chart);});
  $('chart-stock').addEventListener('change',e=>selectStock(e.target.value));
  $('method').addEventListener('click',()=>{location.hash='method';});
  $('close-dialog').addEventListener('click',closeDialog);
  dialog.addEventListener('cancel',e=>{e.preventDefault();closeDialog();});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();}});
  window.addEventListener('hashchange',navigate);
  new ResizeObserver(entries => {if(entries[0].contentRect.width > 0) renderTrend();}).observe($('trend'));
  navigate();
} catch (err) {
  $('error').textContent='未能载入估值数据。请刷新页面重试。';
  $('error').hidden=false;
  console.error(err);
}
