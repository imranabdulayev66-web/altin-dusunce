/* Altın Düşünce — Challenge Lab arayüzü */
(function () {
  'use strict';
  const AD = window.AD, F = AD.fmt, $ = AD.$, t = AD.t, Sim = window.ADSim, Rules = window.ADRules, Ev = window.ADEval;
  const LAB_SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'PAXGUSDT'];
  const KEY_CUR = 'ad.lab.current', KEY_HIST = 'ad.lab.history';
  const Pay = window.ADPay, payOn = () => !!(Pay && Pay.enabled());   // ücretli değerlendirme (config.pay)
  // config.lab: yalnızca açıkça true ise açık. Kapalıyken oturum başlamaz ("Yakında"), değerlendirme hiç gösterilmez.
  const LC = () => (AD.config && AD.config.lab) || {};
  const labOpen = () => LC().open === true || AD.owner === true, evOn = () => LC().evaluation === true || AD.owner === true;   // sahip modunda hep açık
  const DAY = 8.64e7, MIN_DATE = '2021-01-01';
  const hot = window.claude && window.claude.hot;
  let S = null, P = null, chart = null, tools = null, pendingDraw = null, posKey = '', finishArm = 0, clearArm = 0, lastHistId = null;

  const ruleSet = id => Rules.SETS.find(s => s.id === id) || Rules.SETS[1];
  const ruleName = id => t('rules.' + id);
  const preset = id => Sim.PRESETS[id] || Sim.PRESETS['intraday-15m'];
  const presetName = id => t('preset.' + (Sim.PRESETS[id] ? id : 'intraday-15m'));
  const utcDay = str => Date.parse(str + 'T00:00:00Z');
  const isoDay = ts => new Date(ts).toISOString().slice(0, 10);
  const userErr = m => Object.assign(new Error(m), { user: true, msgReady: true });
  const r2 = v => Math.round(v * 100) / 100;
  const pctS = v => F.pct(v, Math.abs(v * 100 - Math.round(v * 100)) < 1e-9 ? 0 : 1, false);
  const rulesText = s => Rules.describe(s).map(x => t(x[0], x[1] ? { v: pctS(x[1].v) } : null)).join(' · ');
  const errText = e => {
    if (e.msgReady) return e.message;
    if (e.user && e.code) { const p = Object.assign({}, e.params); if (p.m != null) p.m = F.int(p.m); return t('err.' + e.code, p); }
    return t('lab.errAction');
  };
  function num(s) {
    s = String(s == null ? '' : s).trim().replace(/\s/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(',', '.');
    const v = Number(s);
    return isFinite(v) ? v : NaN;
  }
  function plain(v) {
    const a = Math.abs(v), d = a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : 8;
    return String(Number(v.toFixed(d)));
  }
  function maxDateFor(pid) {
    const p = preset(pid);
    return isoDay(Math.floor((Date.now() - p.session * p.ms - 60000) / DAY) * DAY);
  }
  function dur(ms) {
    const m = Math.round(ms / 6e4);
    if (m < 60) return t('dur.min', { n: m });
    const h = Math.floor(m / 60), mm = m % 60;
    if (h < 24) return mm ? t('dur.hm', { h, m: mm }) : t('dur.h', { h });
    return t('dur.d', { n: F.num(m / 1440, 1) });
  }
  function chkLabel(c, set) {
    if (c.id === 'daily') return t('chk.daily');
    if (c.id === 'total') return t(c.trailing ? 'chk.totalTrail' : 'chk.totalFixed');
    if (c.id === 'sl') return t('chk.sl');
    return t('chk.risk', { v: pctS(set.maxRisk) });
  }
  function condText(x) {
    const k = x[0], p = x[1];
    if (!p) return t(k);
    if (k === 'cond.balance') return t(k, { v: F.int(p.v) });
    if (k === 'cond.leverage') return t(k, { v: F.int(p.v) });
    return t(k, { v: F.pct(p.v, 2, false) });
  }

  /* ---------------- Kurulum ---------------- */
  function renderRuleDesc() {
    const id = (AD.$('input[name=lab-rules]:checked') || {}).value || 'orta';
    $('#lab-rules-desc').textContent = t('rules.' + id + '.tag') + ': ' + rulesText(ruleSet(id)) + '. ' + t('lab.rulesNote');
  }
  function updateDateBounds() {
    const el = $('#lab-date');
    el.min = MIN_DATE; el.max = maxDateFor($('#lab-preset').value);
    if (el.value && el.value > el.max) el.value = el.max;
    if (el.value && el.value < el.min) el.value = el.min;
  }
  function randomDay() {
    const max = utcDay(maxDateFor($('#lab-preset').value)), min = utcDay(MIN_DATE);
    return isoDay(min + Math.floor(Math.random() * ((max - min) / DAY + 1)) * DAY);
  }
  function readSetup() {
    return { symbol: $('#lab-symbol').value, preset: $('#lab-preset').value, date: $('#lab-date').value, rules: (AD.$('input[name=lab-rules]:checked') || {}).value || 'orta' };
  }
  async function showVolatile() {
    const box = $('#lab-vol');
    box.classList.remove('hide');
    box.innerHTML = '<p class="small muted">' + AD.esc(t('c.calc')) + '</p>';
    const s = $('#lab-symbol').value;
    try {
      const r = await AD.data.klines(s, '1d', { limit: 365 });
      const maxD = $('#lab-date').max;
      const days = r.rows.filter(k => isoDay(k.t) <= maxD && k.l > 0).map(k => ({ d: isoDay(k.t), v: (k.h - k.l) / k.l })).sort((a, b) => b.v - a.v).slice(0, 8);
      box.innerHTML = '<p class="small dim" style="margin:0 0 6px">' + AD.esc(t('lab.volMethod', { b: AD.asset(s).b })) + (r.demo ? ' <b>' + AD.esc(t('demo.chip')) + '</b>' : '') + '</p>' +
        '<div class="vol-days">' + days.map(x => '<button type="button" class="chip chip-gold" data-day="' + x.d + '">' + AD.esc(F.date(utcDay(x.d), true)) + ' · ' + F.pct(x.v, 1, false) + '</button>').join('') + '</div>';
      AD.$$('[data-day]', box).forEach(b => b.addEventListener('click', () => { $('#lab-date').value = b.dataset.day; updateDateBounds(); }));
    } catch (e) {
      box.innerHTML = '<p class="err small">' + AD.esc(t('lab.volErr')) + '</p>';
    }
  }
  function initSetup() {
    $('#lab-symbol').innerHTML = LAB_SYMS.map(s => { const a = AD.asset(s); return '<option value="' + s + '">' + AD.esc(a.b + ' · ' + AD.assetName(a)) + '</option>'; }).join('');
    $('#lab-preset').innerHTML = Object.keys(Sim.PRESETS).map(k => '<option value="' + k + '">' + AD.esc(presetName(k)) + '</option>').join('');
    const h = location.hash.replace('#', '');
    if (LAB_SYMS.indexOf(h) >= 0) $('#lab-symbol').value = h;
    updateDateBounds();
    if (!$('#lab-date').value) $('#lab-date').value = randomDay();
    $('#lab-preset').addEventListener('change', updateDateBounds);
    $('#lab-date').addEventListener('change', updateDateBounds);
    $('#lab-random').addEventListener('click', () => { $('#lab-date').value = randomDay(); });
    $('#lab-volatile').addEventListener('click', showVolatile);
    $('#lab-symbol').addEventListener('change', () => $('#lab-vol').classList.add('hide'));
    AD.$$('input[name=lab-rules]').forEach(r => r.addEventListener('change', renderRuleDesc));
    renderRuleDesc();
    $('#lab-conds').innerHTML = Sim.describe().map(x => '<li>' + AD.esc(condText(x)) + '</li>').join('');
    $('#lab-start').addEventListener('click', () => start(readSetup(), null, true));
  }

  /* ---------------- Yakında (config.lab.open = false) ---------------- */
  function soon() {
    let d = $('#lab-soon');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'lab-soon'; d.className = 'sheet soon-sheet'; d.setAttribute('aria-labelledby', 'soon-t');
      document.body.appendChild(d);
      d.addEventListener('click', e => { if (e.target === d || (e.target.closest && e.target.closest('[data-soon-x]'))) d.close(); });   // dışına basınca da kapanır
    }
    const sym = ($('#lab-symbol') || {}).value || '';
    d.innerHTML = '<div class="sheet-in"><div class="sheet-head"><span class="soon-ic" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24"><rect x="5" y="9" width="3" height="8" rx=".5"/><rect x="11" y="5" width="3" height="12" rx=".5"/><path d="M18 4v16" stroke-dasharray="2 3"/></svg></span>' +
      '<button type="button" class="sheet-close" data-soon-x aria-label="' + AD.esc(t('c.close')) + '">×</button></div>' +
      '<h2 id="soon-t" class="soon-t goldtext">' + AD.esc(t('c.soon')) + '</h2>' +
      '<p class="muted soon-d">' + AD.esc(t('lab.soonD')) + '</p>' +
      '<div class="row soon-row"><a class="btn" id="soon-go" href="grafik.html' + (LAB_SYMS.indexOf(sym) >= 0 ? '#' + sym : '') + '">' + AD.esc(t('lab.soonGo')) + '</a>' +
      '<button type="button" class="btn btn-glass" data-soon-x>' + AD.esc(t('c.close')) + '</button></div></div>';
    if (d.open) return;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  }

  /* ---------------- Oturum başlatma ---------------- */
  async function start(p, log, scroll, draw) {
    if (!labOpen()) { soon(); return; }
    const msg = $('#lab-start-msg');
    msg.textContent = t('lab.loading');
    $('#lab-start').disabled = true;
    try {
      const pr = preset(p.preset), s0 = utcDay(p.date);
      if (!p.date || !isFinite(s0)) throw userErr(t('lab.errDate'));
      if (p.date > maxDateFor(p.preset)) throw userErr(t('lab.errLate', { d: F.date(utcDay(maxDateFor(p.preset)), true) }));
      if (p.date < MIN_DATE) throw userErr(t('lab.errEarly', { d: F.date(utcDay(MIN_DATE), true) }));
      if (p.demo && !AD.demoMode) AD.enableDemo();
      const res = await AD.data.klines(p.symbol, pr.interval, { startTime: s0 - pr.context * pr.ms, endTime: s0 + pr.session * pr.ms - 1, limit: 1000 });
      const now = Date.now();
      const rows = res.rows.filter(k => k.t + pr.ms <= now);
      const si = rows.findIndex(k => k.t >= s0);
      if (si < 10 || rows.length - si < Math.floor(pr.session * 0.9)) throw userErr(t('lab.errNoData'));
      p.demo = !!res.demo;
      S = log ? Sim.LabSession.replay(rows, si, null, log) : new Sim.LabSession(rows, si);
      P = p; posKey = '';
      pendingDraw = Array.isArray(draw) ? draw : [];
      ['#t-sl', '#t-tp', '#t-note'].forEach(s => { $(s).value = ''; });
      $('#t-msg').textContent = ''; $('#p-msg').textContent = '';
      $('#lab-resume').classList.add('hide');
      msg.textContent = '';
      showSession(scroll);
      save();
    } catch (e) {
      if (e.user) msg.textContent = errText(e);
      else {
        msg.innerHTML = AD.esc(t('lab.errLoad')) + ' <button type="button" class="btn btn-sm btn-dark" id="lab-demo-btn">' + AD.esc(t('lab.demoTry')) + '</button>';
        $('#lab-demo-btn').addEventListener('click', () => { AD.enableDemo(); start(p, log, scroll); });
      }
    } finally {
      $('#lab-start').disabled = false;
    }
  }
  function showSession(scroll) {
    finishArm = 0; clearArm = 0; // önceki oturumun "emin misin" onayı yeni oturuma geçmesin
    $('#lab-setup').classList.add('hide');
    $('#lab-session').classList.remove('hide');
    $('#lab-report').classList.add('hide');
    if (!chart) {
      chart = new AD.Chart($('#lab-chart'), { utc: true, space: 9, rightPad: 4, touchAll: true });   // grafiğin üstünde bütün dokunuşlar grafiğin
      tools = AD.chartTools(chart, { bar: $('#lab-tools'), wrap: $('#lab-cv'), full: $('#lab-card'), panel: true, undo: true, onFull: fsBar, onDraw: () => save(),
        unit: () => AD.asset(($('#lab-symbol') || {}).value || 'BTCUSDT').b });
    }
    chart.offset = 0;
    chart.setTool(null);
    chart.setData(S.k);
    chart.setDrawings(pendingDraw || []); pendingDraw = null;
    $('#st-asset').textContent = AD.asset(P.symbol).b + ' · ' + F.date(utcDay(P.date), true) + (P.demo ? ' · ' + t('lab.demoTag') : '');
    $('#st-preset').textContent = presetName(P.preset);
    $('#st-set').textContent = ruleName(P.rules);
    renderAll();
    if (S.done) showReport();
    if (scroll) $('#lab-session').scrollIntoView({ block: 'start' });
  }

  /* ---------------- Çizim ---------------- */
  function overlays() {
    const lines = [], markers = [], vlines = [{ index: S.start, label: t('lab.sessionStart') }];
    for (const x of S.trades) {
      markers.push({ index: x.openIdx, type: x.side, color: x.side === 'long' ? '#40de9a' : '#ff6f6f' });
      markers.push({ index: x.closeIdx, type: 'exit', price: x.exit, color: x.net >= 0 ? '#9ff3cc' : '#ffb0b0' });
    }
    if (S.pos) {
      lines.push({ price: S.pos.entry, color: '#eab654', label: t('lab.entryLbl') });
      if (S.pos.sl != null) lines.push({ price: S.pos.sl, color: '#ff6f6f', label: 'SL', dash: true });
      if (S.pos.tp != null) lines.push({ price: S.pos.tp, color: '#40de9a', label: 'TP', dash: true });
      markers.push({ index: S.pos.openIdx, type: S.pos.side, color: S.pos.side === 'long' ? '#40de9a' : '#ff6f6f' });
    } else if (!S.done) {
      const sl = num($('#t-sl').value), tp = num($('#t-tp').value);
      if (sl > 0) lines.push({ price: sl, color: 'rgba(255,111,111,0.75)', label: 'SL?', dash: true });
      if (tp > 0) lines.push({ price: tp, color: 'rgba(64,222,154,0.75)', label: 'TP?', dash: true });
    }
    return { lines, markers, vlines };
  }
  function dayLossNow() {
    const pts = S.points;
    if (!pts.length) return 0;
    const day = pts[pts.length - 1].day;
    let st = S.initial, worst = Infinity;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].day !== day) { st = pts[i].close; continue; }
      if (pts[i].worst < worst) worst = pts[i].worst;
    }
    return Math.max(0, st - worst);
  }
  function evalInput(includeOpen) {
    const tr = S.trades.slice();
    if (includeOpen && S.pos) tr.push({ noSL: S.pos.noSL, maxRiskPct: S.pos.maxRiskPct });
    return { initial: S.initial, points: S.points, trades: tr };
  }
  function ruleStatus() {
    const set = ruleSet(P.rules);
    const r = Rules.evaluate(evalInput(true), set);
    const bad = r.checks.filter(c => !c.ok);
    $('#st-rules').innerHTML = bad.length
      ? '<span class="down">' + AD.esc(t('lab.rulesBad', { list: bad.map(c => chkLabel(c, set)).join(', ') })) + '</span>'
      : '<span class="up">' + AD.esc(t('lab.rulesOk')) + '</span>';
    $('#st-rules-sub').textContent = t('lab.dayLoss', { a: F.usd(dayLossNow(), 0), b: F.usd(set.dailyLoss * S.initial, 0) });
  }
  const dl = rows => rows.map(r => '<dt>' + AD.esc(r[0]) + '</dt><dd>' + r[1] + '</dd>').join('');
  function tradeOrPosition() {
    const open = !!S.pos;
    $('#trade-card').classList.toggle('hide', open || S.done);
    $('#pos-card').classList.toggle('hide', !open);
    if (!open) return;
    const p = S.pos, last = S.last().c, eq = S.equity(), tnet = eq - (S.balance + p.fee), long = p.side === 'long';
    $('#pos-title').textContent = t(long ? 'lab.posLong' : 'lab.posShort');
    $('#pos-chip').innerHTML = '<span class="chip ' + (long ? 'chip-up' : 'chip-down') + '">' + AD.esc(t(long ? 'lab.sideLong' : 'lab.sideShort')) + '</span>';
    $('#pos-pnl').innerHTML = '<span class="' + (tnet >= 0 ? 'up' : 'down') + '">' + F.usdSigned(tnet) + '</span>';
    $('#pos-r').textContent = (p.risk ? F.num(tnet / p.risk, 2) + 'R · ' : '') + t('lab.posNow');
    $('#pos-info').innerHTML = dl([
      [t('lab.pEntry'), F.price(p.entry)], [t('lab.pLast'), F.price(last)], [t('lab.pSize'), F.usd(p.notional, 0)],
      [t('lab.sl'), p.sl != null ? F.price(p.sl) : '<span class="down">' + AD.esc(t('lab.none')) + '</span>'],
      [t('lab.tp'), p.tp != null ? F.price(p.tp) : AD.esc(t('lab.none'))],
      [t('lab.pDur'), AD.esc(t('lab.pBars', { n: S.cursor - 1 - p.openIdx }))],
      [t('lab.pNote'), AD.esc(p.note || '—')]
    ]);
    const key = p.openIdx + '|' + p.sl + '|' + p.tp;
    if (key !== posKey) { posKey = key; $('#p-sl').value = p.sl != null ? plain(p.sl) : ''; $('#p-tp').value = p.tp != null ? plain(p.tp) : ''; }
  }
  function reasonTxt(x) {
    const m = { SL: 'lab.rSL', TP: 'lab.rTP', Manuel: 'lab.rManual', 'Oturum sonu': 'lab.rEnd' };
    return t(m[x.reason] || 'lab.rManual') + (x.ambiguous ? ' · ' + t('lab.rAmb') : '');
  }
  function tradesTable() {
    const el = $('#lab-trades');
    $('#tr-count').textContent = S.trades.length ? t('lab.nTrades', { n: S.trades.length }) : '';
    if (!S.trades.length) { el.innerHTML = '<p class="muted small" style="margin:0">' + AD.esc(t('lab.noTrades')) + '</p>'; return; }
    const H = { s: t('lab.thSide'), e: t('lab.thEntry'), x: t('lab.thExit'), r: t('lab.thResult'), c: t('lab.thClose'), n: t('lab.thNote') };
    el.innerHTML = '<div class="scroll"><table class="stack"><thead><tr><th>#</th><th>' + AD.esc(H.s) + '</th><th class="r">' + AD.esc(H.e) + '</th><th class="r">' + AD.esc(H.x) + '</th><th class="r">' + AD.esc(H.r) + '</th><th class="r">R</th><th>' + AD.esc(H.c) + '</th><th>' + AD.esc(H.n) + '</th></tr></thead><tbody>' +
      S.trades.slice().reverse().map(x => '<tr><td data-l="#">' + x.n + '</td><td data-l="' + AD.esc(H.s) + '">' + (x.side === 'long' ? '<span class="up">' + AD.esc(t('lab.sideLong')) + '</span>' : '<span class="down">' + AD.esc(t('lab.sideShort')) + '</span>') +
        '</td><td data-l="' + AD.esc(H.e) + '" class="r num">' + F.price(x.entry) + '</td><td data-l="' + AD.esc(H.x) + '" class="r num">' + F.price(x.exit) +
        '</td><td data-l="' + AD.esc(H.r) + '" class="r num ' + (x.net >= 0 ? 'up' : 'down') + '">' + F.usdSigned(x.net) +
        '</td><td data-l="R" class="r num">' + (x.r != null ? F.num(x.r, 2) + 'R' : '—') + '</td><td data-l="' + AD.esc(H.c) + '">' + AD.esc(reasonTxt(x)) +
        '</td><td data-l="' + AD.esc(H.n) + '">' + AD.esc(x.note || '—') + '</td></tr>').join('') + '</tbody></table></div>';
  }
  function preview() {
    if (!S || S.pos || S.done) return;
    const side = (AD.$('input[name=side]:checked') || {}).value || 'long';
    const c = S.c, hs = c.spread / 2, last = S.last().c;
    const entry = side === 'long' ? last * (1 + hs + c.slippage) : last * (1 - hs - c.slippage);
    const size = num($('#t-size').value), sl = num($('#t-sl').value), tp = num($('#t-tp').value);
    const eq = S.equity(), set = ruleSet(P.rules);
    const parts = [t('lab.pvLast', { p: F.price(last), e: F.price(entry) })], warn = [];
    if (size > 0) {
      parts.push(t('lab.pvFee', { v: F.usd(size * c.commission * 2) }));
      if (size > eq * c.maxLeverage) warn.push(t('lab.wLev', { x: c.maxLeverage, m: F.usd(eq * c.maxLeverage, 0) }));
    }
    if (sl > 0 && size > 0) {
      const dist = Math.abs(entry - sl) / entry, risk = Math.abs(entry - sl) * size / entry;
      parts.push(t('lab.pvRisk', { d: F.pct(dist, 2, false), r: F.usd(risk), p: F.pct(risk / eq, 2, false) }));
      if (set.maxRisk != null && risk / eq > set.maxRisk) warn.push(t('lab.wRisk', { s: ruleName(set.id), v: pctS(set.maxRisk) }));
      if (tp > 0) parts.push(t('lab.pvTarget', { v: F.num(Math.abs(tp - entry) / Math.abs(entry - sl), 2) }));
    }
    if (!(sl > 0) && set.requireSL) warn.push(t('lab.wSL', { s: ruleName(set.id) }));
    $('#t-preview').innerHTML = parts.map(AD.esc).join('<br>') + (warn.length ? '<br><b style="color:#ffd08a">' + AD.esc(t('lab.warn')) + '</b> ' + warn.map(AD.esc).join(' ') : '');
    const btn = $('#btn-open');
    btn.textContent = t(side === 'long' ? 'lab.openLong' : 'lab.openShort');
    btn.className = 'btn ' + (side === 'long' ? 'btn-up' : 'btn-down');
  }
  function renderAll() {
    chart.setVisible(S.cursor);
    chart.setOverlays(overlays());
    const n = S.revealed(), tot = S.sessionLength();
    $('#st-progress').textContent = AD.ltr(F.int(n) + ' / ' + F.int(tot));
    $('#st-bar').style.width = (n / tot * 100).toFixed(1) + '%';
    const eq = S.equity(), net = eq - S.initial;
    $('#st-equity').textContent = F.usd(eq);
    $('#st-net').innerHTML = '<span class="' + (net >= 0 ? 'up' : 'down') + '">' + F.usdSigned(net) + ' (' + F.pct(net / S.initial) + ')</span>';
    ruleStatus();
    const left = S.remaining();
    $('#btn-step').disabled = $('#btn-step5').disabled = left <= 0 || S.done;
    $('#btn-step').textContent = t(left <= 0 ? 'lab.done' : 'lab.step');
    $('#btn-finish').textContent = t(S.done ? 'lab.reportBelow' : left <= 0 ? 'lab.seeReport' : 'lab.finish');
    $('#btn-finish').disabled = S.done;
    tradeOrPosition(); tradesTable(); preview();
    if (tools && tools.isFull()) fsBar();
  }
  /* Tam ekranda üst şerit: varlık, hesap, açık pozisyon; pozisyonu kapat / işlem aç */
  function fsBar() {
    if (!S || !P) return;
    const eq = S.equity(), net = eq - S.initial;
    $('#fs-asset').textContent = AD.asset(P.symbol).b + ' · ' + F.date(utcDay(P.date), true);
    $('#fs-eq').innerHTML = AD.esc(t('lab.stEquity')) + ': <b>' + F.usd(eq) + '</b> <span class="' + (net >= 0 ? 'up' : 'down') + '">' + F.usdSigned(net) + '</span>';
    if (S.pos) {
      const p = S.pos, tnet = eq - (S.balance + p.fee), long = p.side === 'long';
      $('#fs-pos').innerHTML = '<span class="chip ' + (long ? 'chip-up' : 'chip-down') + '">' + AD.esc(t(long ? 'lab.sideLong' : 'lab.sideShort')) + '</span> <b class="' + (tnet >= 0 ? 'up' : 'down') + '">' + F.usdSigned(tnet) + '</b>';
    } else $('#fs-pos').textContent = '';
    $('#fs-close').classList.toggle('hide', !S.pos || S.done);
    $('#fs-trade').classList.toggle('hide', !!S.pos || S.done);
  }

  /* ---------------- Eylemler ---------------- */
  function say(el, text, cls) { el.className = 'small ' + (cls || ''); el.textContent = text; }
  function step(times) {
    if (!S || S.done) return;
    let closed = null;
    for (let i = 0; i < times && S.remaining() > 0; i++) { const r = S.step(); if (r && r.closed) { closed = r.closed; break; } }
    if (closed) say($('#t-msg'), t('lab.msgClosed', { reason: reasonTxt(closed), net: F.usdSigned(closed.net) + (closed.r != null ? ' (' + F.num(closed.r, 2) + 'R)' : '') }), closed.net >= 0 ? 'up' : 'down');
    if (S.remaining() <= 0) say(S.pos ? $('#p-msg') : $('#t-msg'), t('lab.msgAllOpen'), 'gold');
    renderAll(); save();
  }
  function openTrade() {
    const side = (AD.$('input[name=side]:checked') || {}).value || 'long';
    try {
      S.open({ side, notional: num($('#t-size').value), sl: num($('#t-sl').value), tp: num($('#t-tp').value), note: $('#t-note').value });
      $('#t-note').value = ''; $('#t-sl').value = ''; $('#t-tp').value = '';
      say($('#t-msg'), ''); say($('#p-msg'), t(side === 'long' ? 'lab.msgOpenedLong' : 'lab.msgOpenedShort'), 'gold');
      renderAll(); save();
    } catch (e) { say($('#t-msg'), errText(e), 'down'); }
  }
  function closeTrade() {
    try {
      const x = S.close();
      say($('#t-msg'), t('lab.msgManual', { net: F.usdSigned(x.net) + (x.r != null ? ' (' + F.num(x.r, 2) + 'R)' : '') }), x.net >= 0 ? 'up' : 'down');
      say($('#p-msg'), '');
      renderAll(); save();
    } catch (e) { say($('#p-msg'), errText(e), 'down'); }
  }
  function setLevels() {
    try {
      S.setLevels({ sl: num($('#p-sl').value), tp: num($('#p-tp').value) });
      say($('#p-msg'), t('lab.msgLevels'), 'gold');
      renderAll(); save();
    } catch (e) { say($('#p-msg'), errText(e), 'down'); }
  }
  function quickSL(x) {
    const side = (AD.$('input[name=side]:checked') || {}).value || 'long', p = S.last().c;
    $('#t-sl').value = x > 0 ? plain(side === 'long' ? p * (1 - x) : p * (1 + x)) : '';
    preview(); chart.setOverlays(overlays());
  }
  function quickTP(rr) {
    const side = (AD.$('input[name=side]:checked') || {}).value || 'long', p = S.last().c, sl = num($('#t-sl').value);
    if (rr > 0 && !(sl > 0)) { say($('#t-msg'), t('lab.msgNeedSL'), 'down'); return; }
    const d = Math.abs(p - sl);
    $('#t-tp').value = rr > 0 ? plain(side === 'long' ? p + rr * d : p - rr * d) : '';
    say($('#t-msg'), '');
    preview(); chart.setOverlays(overlays());
  }
  function calcSize() {
    const side = (AD.$('input[name=side]:checked') || {}).value || 'long', c = S.c;
    const risk = num($('#t-risk').value), sl = num($('#t-sl').value), last = S.last().c;
    if (!(risk > 0)) { say($('#t-msg'), t('lab.msgNeedRisk'), 'down'); return; }
    if (!(sl > 0)) { say($('#t-msg'), t('lab.msgNeedSL2'), 'down'); return; }
    const entry = side === 'long' ? last * (1 + c.spread / 2 + c.slippage) : last * (1 - c.spread / 2 - c.slippage);
    const dist = Math.abs(entry - sl) / entry;
    if (!(dist > 0)) return;
    const eq = S.equity(), cap = eq * c.maxLeverage;
    let size = eq * (risk / 100) / dist, note = '';
    if (size > cap) { size = cap; note = ' ' + t('lab.msgCap', { x: c.maxLeverage }); }
    $('#t-size').value = String(Math.floor(size));
    say($('#t-msg'), t('lab.msgCalc', { eq: F.usd(eq, 0), r: F.pct(risk / 100, 2, false), d: F.pct(dist, 2, false), s: F.usd(Math.floor(size), 0) }) + note, 'gold');
    preview();
  }
  function finishClick() {
    if (!S || S.done) return;
    if (S.remaining() > 0 && Date.now() - finishArm > 4000) {
      finishArm = Date.now();
      $('#btn-finish').textContent = t('lab.finishSure');
      setTimeout(() => { if (S && !S.done && Date.now() - finishArm >= 4000) renderAll(); }, 4100);
      return;
    }
    S.finish(); addHistory(); save(); renderAll(); showReport(); renderHistory();
    if (tools) tools.setFull(false);
    $('#lab-report').scrollIntoView({ block: 'start' });
  }

  /* ---------------- Rapor ---------------- */
  function verdictText(r) {
    const s = ruleName(r.set.id);
    if (r.verdict === 'ihlal') return t('lab.vBad', { s, n: r.violations });
    if (r.verdict === 'hedef') return t('lab.vTarget', { s, t: pctS(r.set.target) });
    return t('lab.vOk', { s, t: pctS(r.set.target), p: F.pct(Math.max(0, r.progress), 0, false) });
  }
  function ruleCol(r, selected) {
    const set = r.set;
    const items = r.checks.map(c => '<li><span class="' + (c.ok ? 'ok-dot' : 'bad-dot') + '"></span>' + AD.esc(chkLabel(c, set)) +
      (c.limit != null && c.id !== 'risk' ? ' · ' + pctS(c.limit) : '') + (c.count ? ' · <b class="down">' + AD.esc(t('lab.viol', { n: c.count })) + '</b>' : '') + '</li>').join('');
    const chip = r.verdict === 'ihlal' ? '<span class="chip chip-down">' + AD.esc(t('lab.cBad')) + '</span>'
      : r.verdict === 'hedef' ? '<span class="chip chip-up">' + AD.esc(t('lab.cTarget')) + '</span>' : '<span class="chip chip-gold">' + AD.esc(t('lab.cOk')) + '</span>';
    return '<div class="card' + (selected ? ' card-gold' : '') + '"><div class="spread"><b>' + AD.esc(ruleName(set.id)) + (selected ? ' · ' + AD.esc(t('lab.chosen')) : '') + '</b>' + chip + '</div>' +
      '<div class="small dim" style="margin-top:4px">' + AD.esc(rulesText(set)) + '</div><ul>' + items +
      '<li><span class="' + (r.reached ? 'ok-dot' : 'off-dot') + '"></span>' + AD.esc(t('lab.tgt', { v: pctS(set.target) })) + ' · ' + AD.esc(t(r.reached ? 'lab.reached' : 'lab.notReached')) + '</li></ul></div>';
  }
  const metric = (label, value, key, cls) => '<div class="card"><span class="label">' + (key ? AD.q(key, label) : AD.esc(label)) + '</span><b class="' + (cls || '') + '">' + value + '</b></div>';
  function showReport() {
    const rep = S.report();
    const all = Rules.evaluateAll({ initial: S.initial, points: S.points, trades: S.trades });
    const sel = all.results.find(r => r.set.id === P.rules);
    const pr = preset(P.preset);
    const seen = {};
    for (const p of S.points) seen[p.i] = p.close;
    const closes = Object.keys(seen).map(Number).sort((a, b) => a - b).map(i => seen[i]);
    const m = [
      metric(t('lab.kNet'), F.usdSigned(rep.net) + ' <span class="small">(' + F.pct(rep.netPct) + ')</span>', null, rep.net >= 0 ? 'up' : 'down'),
      metric(t('lab.kTrades'), F.int(rep.trades)),
      metric(t('lab.kWin'), rep.winRate == null ? '—' : F.pct(rep.winRate, 0, false), 'win-rate'),
      metric(t('lab.kDD'), F.usd(rep.maxDD) + ' <span class="small">(' + F.pct(rep.maxDDPct, 2, false) + ')</span>', 'drawdown'),
      metric(t('lab.kBigWin'), rep.largestWin == null ? '—' : F.usdSigned(rep.largestWin), null, 'up'),
      metric(t('lab.kBigLoss'), rep.largestLoss == null ? '—' : F.usdSigned(rep.largestLoss), null, 'down'),
      metric(t('lab.kAvgWin'), rep.avgWin == null ? '—' : F.usdSigned(rep.avgWin)),
      metric(t('lab.kAvgLoss'), rep.avgLoss == null ? '—' : F.usdSigned(rep.avgLoss)),
      metric(t('lab.kPayoff'), rep.payoff == null ? '—' : F.num(rep.payoff, 2), 'risk-odul'),
      metric(t('lab.kAvgR'), rep.avgR == null ? '—' : F.num(rep.avgR, 2) + 'R', 'r-kavrami'),
      metric(t('lab.kPlanRR'), rep.plannedRR == null ? '—' : '1:' + F.num(rep.plannedRR, 2), 'risk-odul'),
      metric(t('lab.kStreak'), F.int(rep.maxLosingStreak), 'kayip-serisi'),
      metric(t('lab.kDur'), rep.avgBars == null ? '—' : AD.esc(dur(rep.avgBars * pr.ms))),
      metric(t('lab.kFees'), F.usd(rep.fees), 'komisyon')
    ].join('');
    const notes = [];
    if (!all.sampleOk) notes.push(t('lab.nSample', { m: Rules.MIN_TRADES, n: rep.trades }));
    notes.push(all.strictestOk ? t('lab.nStrict', { s: ruleName(all.strictestOk.id) }) : t('lab.nNone'));
    if (rep.ambiguous) notes.push(t('lab.nAmb', { n: rep.ambiguous }));
    if (rep.worstDD > rep.maxDD + 0.005) notes.push(t('lab.nWorst', { v: F.usd(rep.worstDD), p: F.pct(rep.worstDDPct, 2, false) }));
    notes.push(t('lab.nVirtual'));
    const ev = evalNow(sel);
    const evShow = evOn(), locked = evShow && payOn() && !AD.owner && !!ev.sc && !Pay.isUnlocked(lastHistId);   // sahip ödeme yapmaz
    $('#lab-report').innerHTML = '<div class="card card-gold">' +
      '<div class="spread"><h2 style="margin:0">' + AD.esc(t('lab.rep')) + '</h2><span class="row"><span class="chip">' + AD.esc(AD.asset(P.symbol).b) + ' · ' + AD.esc(F.date(utcDay(P.date), true)) + '</span>' + (P.demo ? '<span class="chip chip-warn">' + AD.esc(t('demo.chip')) + '</span>' : '') + '</span></div>' +
      '<p class="muted" style="margin:10px 0 16px">' + AD.esc(verdictText(sel)) + '</p>' +
      (!evShow ? '' : locked ? payHTML() : evalHTML(ev)) +
      '<h3 style="margin-top:22px">' + AD.esc(t('ev.statsTitle')) + '</h3>' +
      '<div class="metrics">' + m + '</div>' +
      '<h3 style="margin-top:20px">' + AD.esc(t('lab.eqTitle')) + '</h3>' + (closes.length > 1 ? AD.equitySvg(closes, S.initial) : '<p class="muted small">' + AD.esc(t('lab.eqNone')) + '</p>') +
      '<h3 style="margin-top:20px">' + AD.esc(t('lab.rcTitle')) + '</h3><div class="rule-cols">' + all.results.map(r => ruleCol(r, r.set.id === P.rules)).join('') + '</div>' +
      '<ul class="small muted" style="margin-top:14px">' + notes.map(x => '<li>' + AD.esc(x) + '</li>').join('') + '</ul>' +
      '<div class="ev-legal small">' + (evShow ? ['ev.nRetake', 'ev.nNoFirm', 'ev.nNoAdvice', 'ev.nLocal'] : ['ev.nNoAdvice']).map(k => '<p>' + AD.esc(t(k)) + '</p>').join('') + '</div>' +
      '<div class="row" style="margin-top:14px"><button type="button" class="btn" id="rep-again">' + AD.esc(t('lab.again')) + '</button><button type="button" class="btn btn-glass" id="rep-new">' + AD.esc(t('lab.new')) + '</button>' +
      (evShow && ev.sc && !locked ? '<button type="button" class="btn btn-glass" id="rep-share">' + AD.esc(t('ev.share')) + '</button>' : '') + '<span id="rep-share-msg" class="small muted" role="status"></span></div></div>';
    $('#lab-report').classList.remove('hide');
    $('#rep-new').addEventListener('click', () => backToSetup(false));
    $('#rep-again').addEventListener('click', () => backToSetup(true));
    if (evShow && ev.sc && !locked) $('#rep-share').addEventListener('click', () => shareCard(ev));
    if (locked) bindPay();
  }

  /* ---------------- Ücretli değerlendirme (config.pay; varsayılan kapalı) ---------------- */
  function payHTML() {
    const c = (window.AD_CONFIG || {}).pay || {}, n = Pay.left();
    const buy = c.buyUrl && /^https:\/\//.test(c.buyUrl) ? c.buyUrl : '';
    const auto = !!(Pay.autoOn && Pay.autoOn()), card = auto && Pay.cardUrl ? Pay.cardUrl() : '';
    let btns = '';
    if (n > 0) btns = '<button type="button" class="btn" id="pay-use">' + AD.esc(t('pay.use', { n })) + '</button>';
    else if (auto) btns = Pay.packs().map(p => '<button type="button" class="btn" data-pack="' + AD.esc(p.id) + '">' + AD.esc(t('pay.crypto', { n: +p.credits, p: p.price || '' })) + '</button>').join('') +
      (card ? '<a class="btn btn-glass" id="pay-card" href="' + AD.esc(card) + '" target="_blank" rel="noopener">' + AD.esc(t('pay.card')) + '</a>' : '');
    else if (buy) btns = '<a class="btn" id="pay-buy" href="' + AD.esc(buy) + '" target="_blank" rel="noopener">' + AD.esc(t('pay.buy', { n: c.credits || 3, p: c.price || '5 $' })) + '</a>';
    return '<div class="card pay"><div class="label">' + AD.esc(t('ev.title')) + '</div>' +
      '<h3 style="margin:4px 0 6px">' + AD.esc(t('pay.title')) + '</h3>' +
      '<p class="small muted" style="margin:0">' + AD.esc(t('pay.desc')) + '</p>' +
      '<ul class="pay-list small">' + ['pay.f1', 'pay.f2', 'pay.f3'].map(k => '<li>' + AD.esc(t(k)) + '</li>').join('') + '</ul>' +
      '<div class="row">' + btns + '</div>' +
      (auto && n <= 0 ? '<p class="small dim pay-how">' + AD.esc(t('pay.cryptoNote')) + (card ? ' ' + AD.esc(t('pay.cardNote')) : '') + '</p>' : '') +
      (auto ? '<div id="pay-wait" class="pay-wait" hidden><span class="spin" aria-hidden="true"></span><span class="pay-wait-t">' + AD.esc(t('pay.wait')) + '</span>' +
        '<span class="row"><button type="button" class="btn btn-sm" id="pay-check">' + AD.esc(t('pay.check')) + '</button>' +
        '<a class="btn btn-glass btn-sm" id="pay-reopen" href="#" target="_blank" rel="noopener">' + AD.esc(t('pay.reopen')) + '</a>' +
        '<button type="button" class="link-btn" id="pay-cancel">' + AD.esc(t('pay.cancel')) + '</button></span></div>' : '') +
      '<details class="pay-code"' + (n > 0 || auto ? '' : ' open') + '><summary>' + AD.esc(t('pay.have')) + '</summary>' +
      '<div class="field"><label for="pay-code">' + AD.esc(t('pay.codeLabel')) + '</label><textarea id="pay-code" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="AD1.…"></textarea></div>' +
      '<button type="button" class="btn btn-glass btn-sm" id="pay-add">' + AD.esc(t('pay.add')) + '</button></details>' +
      '<p id="pay-msg" class="small" role="status"></p>' +
      '<p class="small dim" style="margin:10px 0 0">' + AD.esc(t('ev.nRetake')) + ' ' + AD.esc(t('pay.note')) + '</p></div>';
  }
  function bindPay() {
    const use = $('#pay-use');
    if (use) use.addEventListener('click', () => { if (Pay.unlock(lastHistId)) showReport(); });
    AD.$$('#lab-report [data-pack]').forEach(b => b.addEventListener('click', () => buyPack(b.dataset.pack, b)));
    if ($('#pay-check')) $('#pay-check').addEventListener('click', () => payPoll(true));
    if ($('#pay-cancel')) $('#pay-cancel').addEventListener('click', () => { Pay.cancel(); clearTimeout(payT); payWaitUI(); $('#pay-msg').textContent = ''; });
    payWaitUI();
    if (Pay.pending && Pay.pending()) payPoll(true);
    $('#pay-add').addEventListener('click', async () => {
      const b = $('#pay-add'), msg = $('#pay-msg');
      b.disabled = true; msg.textContent = '';
      const r = await Pay.redeem($('#pay-code').value);
      b.disabled = false;
      if (r.ok) { Pay.unlock(lastHistId); showReport(); return; }
      msg.className = 'small down';
      msg.textContent = t({ format: 'pay.eFormat', expired: 'pay.eExpired', dupe: 'pay.eDupe', crypto: 'pay.eCrypto' }[r.reason] || 'pay.eSig');
    });
  }

  /* ---------------- Otomatik ödeme: sipariş aç, ödeme sayfasını aç, hakları kendiliğinden ekle ---------------- */
  let payT = 0, payBusy = false;
  const autoPay = () => payOn() && !!(Pay.autoOn && Pay.autoOn());
  function payToast(msg, ok) {
    let el = $('#pay-toast');
    if (!el) { el = document.createElement('div'); el.id = 'pay-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.className = 'pay-toast show' + (ok ? ' ok' : '');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 7000);
  }
  function payWaitUI() {
    const box = $('#pay-wait'); if (!box) return;
    const o = Pay.pending ? Pay.pending() : null;
    box.hidden = !o;
    const a = $('#pay-reopen'); if (a && o) a.href = o.url;
    AD.$$('#lab-report [data-pack]').forEach(b => { b.disabled = !!o; });
  }
  async function buyPack(id, btn) {
    const msg = $('#pay-msg');
    msg.className = 'small'; msg.textContent = ''; btn.disabled = true;
    let w = null;
    try { w = window.open('', '_blank'); if (w) w.opener = null; } catch (e) { w = null; }   // önce aç: yoksa engellenir
    try {
      const o = await Pay.order(id);
      if (w && !w.closed) w.location.href = o.url;
      else msg.textContent = t('pay.popup');
      payWaitUI();
      payT = setTimeout(payPoll, 5000);
    } catch (e) {
      if (w && !w.closed) w.close();
      msg.className = 'small down'; msg.textContent = t('pay.err');
      btn.disabled = false;
    }
  }
  async function payPoll(now) {
    clearTimeout(payT); payT = 0;
    if (!autoPay() || !Pay.pending()) { payWaitUI(); return; }
    if (document.hidden && now !== true) { payT = setTimeout(payPoll, 5000); return; }
    if (payBusy) return;
    payBusy = true;
    let r;
    try { r = await Pay.check(); } catch (e) { r = { st: 'error' }; } finally { payBusy = false; }
    const msg = $('#pay-msg');
    if (r.st === 'paid') {
      payToast(t('pay.paidOk', { n: r.added || 0 }), true);
      if ($('#pay-wait') && lastHistId != null && Pay.unlock(lastHistId)) showReport();
      payWaitUI();
      return;
    }
    if (r.st === 'expired' || r.st === 'unknown' || r.st === 'none') {
      if (msg && r.st !== 'none') { msg.className = 'small down'; msg.textContent = t('pay.expired'); }
      payWaitUI();
      return;
    }
    if (r.st === 'amount') { if (msg) { msg.className = 'small down'; msg.textContent = t('pay.amountErr'); } Pay.cancel(); payWaitUI(); return; }
    if (msg) { msg.className = 'small'; msg.textContent = r.st === 'paying' ? t('pay.paying') : r.st === 'underpaid' ? t('pay.under') : r.st === 'error' ? t('pay.netErr') : ''; }
    payT = setTimeout(payPoll, r.st === 'error' ? 10000 : 5000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && autoPay() && Pay.pending()) payPoll(true); });

  /* ---------------- Değerlendirme: puan, seviye, program türü uyumu ---------------- */
  function sessMetrics(sel) {
    const set = ruleSet(P.rules);
    return Ev.metrics({ initial: S.initial, points: S.points, trades: S.trades, target: set.target, breach: !!(sel && sel.verdict === 'ihlal') });
  }
  function histList() { return AD.store.get(KEY_HIST, []).filter(x => !!x.demo === !!AD.demoMode); }
  function evalNow(sel) {
    const m = sessMetrics(sel), sc = Ev.score(m);
    const others = histList().filter(x => x.id !== lastHistId && x.sc != null && (!payOn() || AD.owner || Pay.isUnlocked(x.id)));
    const prev = others.length ? others[0].sc : null;
    const best = others.length ? Math.max.apply(null, others.map(x => x.sc)) : null;
    const ms = [m].concat(histList().filter(x => x.id !== lastHistId && x.m).slice(0, 9).map(x => x.m));
    const fit = Ev.fit(Ev.profile(ms));
    return { m, sc, prev, best, fit };
  }
  const pctP = v => F.pct(v, Math.abs(v) < 0.1 ? 1 : 0, false);
  function fitParams(p) {
    const o = {};
    Object.keys(p || {}).forEach(k => { o[k] = k === 'h' ? (p.h == null ? '—' : dur(p.h)) : pctP(p[k]); });
    return o;
  }
  function evalHTML(ev) {
    let h = '<div class="ev">';
    if (!ev.sc) h += '<p class="muted">' + AD.esc(t('ev.noScore')) + '</p>';
    else {
      const sc = ev.sc, lv = t('ev.lvl.' + sc.id);
      const lines = [];
      if (ev.prev == null) lines.push(t('ev.first'));
      else {
        const d = sc.total - ev.prev;
        lines.push(t('ev.prev', { v: (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d) }));
        lines.push(t('ev.best', { v: Math.max(ev.best, sc.total) }) + (sc.total > ev.best ? ' · ' + t('ev.newBest') : ''));
      }
      lines.push(sc.next ? t('ev.toNext', { lvl: t('ev.lvl.' + sc.next), n: sc.toNext }) : t('ev.top'));
      if (payOn()) lines.push(t('pay.left', { n: Pay.left() }));
      h += '<div class="ev-top"><div class="ev-ring lvl-' + sc.id + '" style="--p:' + sc.total + '" role="img" aria-label="' + AD.esc(t('ev.score') + ': ' + sc.total + ' / 100') + '"><b>' + sc.total + '</b><span dir="ltr">/100</span></div>' +
        '<div class="ev-info"><div class="label">' + AD.esc(t('ev.title')) + '</div><span class="lvl lvl-' + sc.id + '">' + AD.esc(lv) + '</span>' +
        lines.map(x => '<div class="small">' + AD.esc(x) + '</div>').join('') + '</div></div>' +
        '<div class="ev-parts">' + ['disc', 'risk', 'res', 'cons'].map(k => '<div><div class="spread small"><span>' + AD.esc(t('ev.p.' + k)) + '</span><b dir="ltr">' + sc.parts[k] + ' / ' + sc.max[k] + '</b></div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' + (sc.parts[k] / sc.max[k] * 100).toFixed(0) + '%"></div></div></div>').join('') + '</div>' +
        '<p class="small dim" style="margin:8px 0 0">' + AD.esc(t('ev.partsNote')) + '</p>';
    }
    // program türü uyumu
    h += '<h3 style="margin-top:22px">' + AD.esc(t('ev.fitTitle')) + '</h3>';
    if (!ev.fit.ok) h += '<p class="muted small">' + AD.esc(t('ev.fitWait', { m: Ev.MIN_FIT_TRADES, n: ev.fit.trades })) + '</p>';
    else {
      h += '<p class="small dim" style="margin-top:-4px">' + AD.esc(t('ev.fitSub', { k: ev.fit.sessions, n: ev.fit.trades })) + '</p>' +
        '<ul class="fit-list">' + ev.fit.items.map(x => '<li><b>' + AD.esc(t(x.k + '.t')) + '</b><span>' + AD.esc(t(x.k + '.r', fitParams(x.p))) + '</span></li>').join('') + '</ul>';
    }
    if (ev.fit.tips.length) h += '<h3 style="margin-top:18px">' + AD.esc(t('ev.tipsTitle')) + '</h3><ul class="tip-list">' + ev.fit.tips.map(x => '<li>' + AD.esc(t(x.k, fitParams(x.p))) + '</li>').join('') + '</ul>';
    return h + '</div>';
  }
  /* Paylaşılabilir sonuç kartı (PNG): puan, seviye, varlık · gün, kural sonucu, iki program türü, uyarı */
  function shareCard(ev) {
    const W = 1080, Hh = 1350, cv = document.createElement('canvas');
    cv.width = W; cv.height = Hh;
    const c = cv.getContext('2d'), sc = ev.sc, dirT = AD.rtl ? 'rtl' : 'ltr';
    c.direction = 'ltr';
    const g = c.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, '#16203a'); g.addColorStop(1, '#0a0e16');
    c.fillStyle = g; c.fillRect(0, 0, W, Hh);
    const rg = c.createRadialGradient(W * 0.5, 380, 40, W * 0.5, 380, 520); rg.addColorStop(0, 'rgba(255,196,92,0.22)'); rg.addColorStop(1, 'rgba(255,196,92,0)');
    c.fillStyle = rg; c.fillRect(0, 0, W, Hh);
    const gold = c.createLinearGradient(0, 0, W, 0); gold.addColorStop(0, '#b8862f'); gold.addColorStop(0.5, '#ffe39b'); gold.addColorStop(1, '#c9953a');
    c.textAlign = 'center'; c.fillStyle = gold; c.font = '800 64px Montserrat, system-ui, sans-serif';
    c.fillText('ALTIN DÜŞÜNCE', W / 2, 140);
    c.fillStyle = '#c7d0e0'; c.font = '600 36px Montserrat, system-ui, sans-serif'; c.fillText('Challenge Lab', W / 2, 200);
    // halka
    const cx = W / 2, cy = 470, R = 190;
    c.lineWidth = 34; c.strokeStyle = 'rgba(170,190,235,0.12)'; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = gold; c.lineCap = 'round'; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sc.total / 100); c.stroke();
    c.fillStyle = '#fff6dc'; c.font = '800 150px Montserrat, system-ui, sans-serif'; c.fillText(String(sc.total), cx, cy + 50);
    c.fillStyle = '#8d99af'; c.font = '600 40px Montserrat, system-ui, sans-serif'; c.fillText('/ 100', cx, cy + 110);
    c.direction = dirT;
    c.fillStyle = gold; c.font = '800 58px Montserrat, system-ui, sans-serif'; c.fillText(t('ev.lvl.' + sc.id).toLocaleUpperCase(AD.locale), W / 2, 760);
    c.fillStyle = '#c7d0e0'; c.font = '600 34px Montserrat, system-ui, sans-serif';
    c.fillText(AD.asset(P.symbol).b + ' · ' + F.date(utcDay(P.date), true) + ' · ' + ruleName(P.rules), W / 2, 830);
    if (ev.fit.ok) {
      c.font = '600 30px Montserrat, system-ui, sans-serif'; c.fillStyle = '#ffd98a';
      ev.fit.items.slice(0, 2).forEach((x, i) => {
        let s2 = '• ' + t(x.k + '.t');
        while (c.measureText(s2).width > W - 140 && s2.length > 10) s2 = s2.slice(0, -2) + '…';
        c.fillText(s2, W / 2, 920 + i * 52);
      });
    }
    c.fillStyle = '#8d99af'; c.font = '500 26px Montserrat, system-ui, sans-serif';
    c.fillText(t('ev.cardNote'), W / 2, Hh - 110);
    c.direction = 'ltr'; c.fillStyle = gold; c.font = '700 30px Montserrat, system-ui, sans-serif';
    c.fillText('imranabdulayev66-web.github.io/altin-dusunce', W / 2, Hh - 60);
    const msg = $('#rep-share-msg');
    cv.toBlob(blob => {
      if (!blob) return;
      const file = typeof File === 'function' ? new File([blob], 'altin-dusunce-lab.png', { type: 'image/png' }) : null;
      const text = t('ev.shareText', { v: sc.total, lvl: t('ev.lvl.' + sc.id) });
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: t('ev.shareTitle'), text }).catch(() => {});
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'altin-dusunce-lab.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (msg) msg.textContent = t('ev.saved');
    }, 'image/png');
  }
  function backToSetup(same) {
    const p = P;
    S = null; P = null;
    if (tools) tools.setFull(false);
    if (chart) { chart.setTool(null); chart.setDrawings([]); }
    AD.store.del(KEY_CUR);
    $('#lab-session').classList.add('hide');
    $('#lab-report').classList.add('hide');
    $('#lab-setup').classList.remove('hide');
    if (same && p) {
      $('#lab-symbol').value = p.symbol; $('#lab-preset').value = p.preset;
      const r = $('#rules-' + p.rules); if (r) r.checked = true;
      renderRuleDesc(); updateDateBounds();
      $('#lab-date').value = randomDay();
    }
    $('#lab-setup').scrollIntoView({ block: 'start' });
  }

  /* ---------------- Yerel geçmiş ---------------- */
  function addHistory() {
    const rep = S.report();
    const all = Rules.evaluateAll({ initial: S.initial, points: S.points, trades: S.trades });
    const v = {}; all.results.forEach(r => { v[r.set.id] = r.verdict; });
    const entry = {
      id: Date.now(), at: Date.now(), symbol: P.symbol, preset: P.preset, date: P.date, rules: P.rules, demo: !!P.demo,
      net: r2(rep.net), trades: rep.trades, winRate: rep.winRate, maxDDPct: rep.maxDDPct, verdicts: v,
      points: S.points.map(p => [p.day, r2(p.worst - S.initial), r2(p.close - S.initial), r2(p.bal - S.initial), p.open ? 1 : 0]),
      tr: S.trades.map(x => ({ net: r2(x.net), noSL: x.noSL ? 1 : 0, maxRiskPct: x.maxRiskPct == null ? null : +x.maxRiskPct.toFixed(5) }))
    };
    const sel = all.results.find(r => r.set.id === P.rules);
    entry.m = sessMetrics(sel);
    const sc = Ev.score(entry.m); entry.sc = sc ? sc.total : null;
    lastHistId = entry.id;
    const h = AD.store.get(KEY_HIST, []);
    h.unshift(entry);
    if (!AD.store.set(KEY_HIST, h.slice(0, 30))) AD.store.set(KEY_HIST, h.slice(0, 10));
  }
  function renderHistory() {
    const box = $('#lab-history');
    const h = AD.store.get(KEY_HIST, []).filter(x => !!x.demo === !!AD.demoMode);
    if (!h.length) { box.innerHTML = ''; return; }
    const comb = Rules.combine(h.slice().reverse().map(x => ({ net: x.net, points: x.points, trades: x.tr })), Sim.CONDITIONS.balance);
    const agg = Rules.evaluateAll(comb);
    const totalNet = h.reduce((s, x) => s + x.net, 0), totalTr = h.reduce((s, x) => s + x.trades, 0);
    const vchip = v => v === 'ihlal' ? '<span class="chip chip-down">' + AD.esc(t('lab.cBad')) + '</span>' : v === 'hedef' ? '<span class="chip chip-up">' + AD.esc(t('lab.cTarget')) + '</span>' : '<span class="chip chip-gold">' + AD.esc(t('lab.cOk')) + '</span>';
    const H = { p: t('lab.hPlayed'), a: t('lab.hAssetDay'), s: t('lab.hStyle'), tr: t('lab.kTrades'), r: t('lab.hResult'), k: t('lab.hRule'), sc: t('lab.hScore') };
    box.innerHTML = '<div class="card"><div class="spread"><h2 style="margin:0">' + AD.esc(t('lab.hTitle')) + '</h2><button type="button" class="btn btn-sm btn-dark" id="hist-clear">' + AD.esc(t('lab.hClear')) + '</button></div>' +
      '<p class="small dim" style="margin:6px 0 14px">' + AD.esc(t('lab.hLocal')) + (AD.demoMode ? ' ' + AD.esc(t('lab.hDemo')) : '') + '</p>' +
      '<div class="metrics" style="margin-bottom:14px">' + metric(t('lab.hSessions'), F.int(h.length)) + metric(t('lab.hTotalTr'), F.int(totalTr)) + metric(t('lab.hTotalNet'), F.usdSigned(totalNet), null, totalNet >= 0 ? 'up' : 'down') + '</div>' +
      '<h3>' + AD.esc(t('lab.hComb')) + '</h3><p class="small muted">' + AD.esc(t('lab.hCombNote', { v: F.usd(Sim.CONDITIONS.balance, 0) })) + '</p>' +
      '<div class="row" style="margin-bottom:8px">' + agg.results.map(r => '<span class="chip">' + AD.esc(ruleName(r.set.id)) + '</span>' + vchip(r.verdict)).join('<span style="width:8px"></span>') + '</div>' +
      '<p class="small muted">' + AD.esc(agg.sampleOk ? t('lab.nStrict', { s: agg.strictestOk ? ruleName(agg.strictestOk.id) : t('lab.hNoneOk') }) : t('lab.hSample', { m: Rules.MIN_TRADES, n: totalTr })) + '</p>' +
      '<div class="scroll"><table class="stack"><thead><tr><th>' + AD.esc(H.p) + '</th><th>' + AD.esc(H.a) + '</th><th>' + AD.esc(H.s) + '</th><th class="r">' + AD.esc(H.tr) + '</th><th class="r">' + AD.esc(H.r) + '</th>' + (evOn() ? '<th class="r">' + AD.esc(H.sc) + '</th>' : '') + '<th>' + AD.esc(H.k) + '</th></tr></thead><tbody>' +
      h.slice(0, 15).map(x => '<tr><td data-l="' + AD.esc(H.p) + '">' + AD.esc(F.dateShort(x.at) + ' ' + F.hm(x.at)) + '</td><td data-l="' + AD.esc(H.a) + '">' + AD.esc(AD.asset(x.symbol).b + ' · ' + F.date(utcDay(x.date), true)) +
        '</td><td data-l="' + AD.esc(H.s) + '">' + AD.esc(presetName(x.preset).split(' · ').slice(0, 2).join(' · ')) + '</td><td data-l="' + AD.esc(H.tr) + '" class="r num">' + x.trades +
        '</td><td data-l="' + AD.esc(H.r) + '" class="r num ' + (x.net >= 0 ? 'up' : 'down') + '">' + F.usdSigned(x.net) + '</td>' + (evOn() ? '<td data-l="' + AD.esc(H.sc) + '" class="r num">' + (x.sc == null || (payOn() && !AD.owner && !Pay.isUnlocked(x.id)) ? '—' : x.sc + (x.m && Ev.level(x.sc) ? ' <span class="lvl lvl-' + Ev.level(x.sc).id + ' lvl-sm">' + AD.esc(t('ev.lvl.' + Ev.level(x.sc).id)) + '</span>' : '')) + '</td>' : '') + '<td data-l="' + AD.esc(H.k) + '">' + AD.esc(ruleName(x.rules)) + ' ' + vchip(x.verdicts[x.rules]) + '</td></tr>').join('') +
      '</tbody></table></div></div>';
    $('#hist-clear').addEventListener('click', () => {
      if (Date.now() - clearArm > 4000) { clearArm = Date.now(); $('#hist-clear').textContent = t('lab.finishSure'); return; }
      AD.store.del(KEY_HIST); renderHistory();
    });
  }

  /* ---------------- Kayıt ve geri yükleme ---------------- */
  function save() {
    if (!S || !P) return;
    if (S.done) AD.store.del(KEY_CUR);
    else AD.store.set(KEY_CUR, { v: 1, p: P, log: S.log, at: Date.now(), draw: chart ? chart.drawings : [] });
  }
  if (hot && hot.snapshot) hot.snapshot(() => (S && P && !S.done ? { v: 1, p: P, log: S.log, draw: chart ? chart.drawings : [] } : {}));

  function boot(data) {
    initSetup();
    renderHistory();
    document.addEventListener('ad:demo', renderHistory);
    $('#btn-step').addEventListener('click', () => step(1));
    $('#btn-step5').addEventListener('click', () => step(5));
    $('#btn-finish').addEventListener('click', finishClick);
    $('#btn-open').addEventListener('click', openTrade);
    $('#btn-close').addEventListener('click', closeTrade);
    $('#btn-levels').addEventListener('click', setLevels);
    $('#btn-calc').addEventListener('click', calcSize);
    $('#btn-zin').addEventListener('click', () => chart && chart.zoom(1.25));
    $('#btn-zout').addEventListener('click', () => chart && chart.zoom(0.8));
    $('#btn-latest').addEventListener('click', () => chart && chart.resetView());
    $('#fs-close').addEventListener('click', closeTrade);
    $('#fs-trade').addEventListener('click', () => {
      if (tools) tools.setFull(false);
      const c = $('#trade-card'); if (c) setTimeout(() => c.scrollIntoView({ block: 'start' }), 60);
    });
    AD.$$('#q-sl [data-slp]').forEach(b => b.addEventListener('click', () => quickSL(+b.dataset.slp)));
    AD.$$('#q-tp [data-tpr]').forEach(b => b.addEventListener('click', () => quickTP(+b.dataset.tpr)));
    ['#t-size', '#t-sl', '#t-tp'].forEach(s => $(s).addEventListener('input', () => { preview(); if (S) chart.setOverlays(overlays()); }));
    AD.$$('input[name=side]').forEach(r => r.addEventListener('change', preview));
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z') && chart && !(e.target.closest && e.target.closest('input, textarea, select'))) { if (chart.undo()) e.preventDefault(); return; }
      if (e.key !== 'ArrowRight' || !S || S.done) return;
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      e.preventDefault(); step(1);
    });
    if (autoPay() && (Pay.pending() || /#paid=/.test(location.hash || ''))) payPoll(true);   // ödeme sayfasından dönüş
    if (/#paid=/.test(location.hash || '')) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* çerçevede izin yok */ } }
    const saved = data && data.p && data.log ? data : AD.store.get(KEY_CUR, null);
    if (labOpen() && saved && saved.p && saved.log && saved.log.length) {   // kapalıyken yarım oturum da açılmaz
      if (data && data.p) { start(saved.p, saved.log, false, saved.draw); return; }
      const box = $('#lab-resume');
      box.classList.remove('hide');
      box.innerHTML = AD.esc(t('lab.resume', { x: AD.asset(saved.p.symbol).b + ' · ' + F.date(utcDay(saved.p.date), true) + (saved.p.demo ? ' (' + t('lab.demoTag') + ')' : '') })) +
        '<div class="row" style="margin-top:10px"><button type="button" class="btn btn-sm" id="res-go">' + AD.esc(t('lab.resumeGo')) + '</button><button type="button" class="btn btn-sm btn-dark" id="res-del">' + AD.esc(t('lab.resumeDel')) + '</button></div>';
      $('#res-go').addEventListener('click', () => start(saved.p, saved.log, true, saved.draw));
      $('#res-del').addEventListener('click', () => { AD.store.del(KEY_CUR); box.classList.add('hide'); });
    }
  }
  if (hot && hot.ready) hot.ready(d => AD.ready(() => boot(d)));
  else AD.ready(() => boot(null));
})();
