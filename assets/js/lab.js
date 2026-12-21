/* Altın Düşünce — Challenge Lab arayüzü */
(function () {
  'use strict';
  const AD = window.AD, F = AD.fmt, $ = AD.$, Sim = window.ADSim, Rules = window.ADRules;
  const LAB_SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'PAXGUSDT'];
  const KEY_CUR = 'ad.lab.current', KEY_HIST = 'ad.lab.history';
  const DAY = 8.64e7, MIN_DATE = '2021-01-01';
  const hot = window.claude && window.claude.hot;
  let S = null, P = null, chart = null, posKey = '', finishArm = 0, clearArm = 0;

  const ruleSet = id => Rules.SETS.find(s => s.id === id) || Rules.SETS[1];
  const preset = id => Sim.PRESETS[id] || Sim.PRESETS['intraday-15m'];
  const utcDay = str => Date.parse(str + 'T00:00:00Z');
  const isoDay = t => new Date(t).toISOString().slice(0, 10);
  const userErr = m => Object.assign(new Error(m), { user: true });
  const r2 = v => Math.round(v * 100) / 100;
  const pctLabel = v => '%' + String(+(v * 100).toFixed(2)).replace('.', ',');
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
    return String(Number(v.toFixed(d))).replace('.', ',');
  }
  function maxDateFor(pid) {
    const p = preset(pid);
    return isoDay(Math.floor((Date.now() - p.session * p.ms - 60000) / DAY) * DAY - 0);
  }
  function dur(ms) {
    const m = Math.round(ms / 6e4);
    if (m < 60) return m + ' dk';
    const h = Math.floor(m / 60), mm = m % 60;
    if (h < 24) return h + ' sa' + (mm ? ' ' + mm + ' dk' : '');
    return F.num(m / 1440, 1) + ' gün';
  }

  /* ---------------- Kurulum ---------------- */
  const rulesText = s => Rules.describe(s).join(' · ');
  function renderRuleDesc() {
    const id = (AD.$('input[name=lab-rules]:checked') || {}).value || 'orta';
    $('#lab-rules-desc').textContent = ruleSet(id).tag + ': ' + rulesText(ruleSet(id)) + '. Genel kategoridir, belirli bir firmanın kuralı değildir.';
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
    return {
      symbol: $('#lab-symbol').value, preset: $('#lab-preset').value, date: $('#lab-date').value,
      rules: (AD.$('input[name=lab-rules]:checked') || {}).value || 'orta'
    };
  }
  async function showVolatile() {
    const box = $('#lab-vol');
    box.classList.remove('hide');
    box.innerHTML = '<p class="small muted">Hesaplanıyor…</p>';
    const s = $('#lab-symbol').value;
    try {
      const r = await AD.data.klines(s, '1d', { limit: 365 });
      const maxD = $('#lab-date').max;
      const days = r.rows.filter(k => isoDay(k.t) <= maxD && k.l > 0)
        .map(k => ({ d: isoDay(k.t), v: (k.h - k.l) / k.l }))
        .sort((a, b) => b.v - a.v).slice(0, 8);
      box.innerHTML = '<p class="small dim" style="margin:0 0 6px">Seçim yöntemi: son 365 günlük ' + AD.esc(AD.asset(s).b) +
        ' günlük mumlarında (UTC) en düşükten en yükseğe farkı en büyük 8 gün.' + (r.demo ? ' <b>Demo veri.</b>' : '') + '</p>' +
        '<div class="vol-days">' + days.map(x => '<button type="button" class="chip chip-gold" style="min-height:36px;cursor:pointer" data-day="' + x.d + '">' +
          F.date(utcDay(x.d), true) + ' · ' + F.pct(x.v, 1, false) + '</button>').join('') + '</div>';
      AD.$$('[data-day]', box).forEach(b => b.addEventListener('click', () => { $('#lab-date').value = b.dataset.day; updateDateBounds(); }));
    } catch (e) {
      box.innerHTML = '<p class="err small">Günlük veri alınamadı. Bağlantını kontrol edip tekrar dene.</p>';
    }
  }
  function initSetup() {
    $('#lab-symbol').innerHTML = LAB_SYMS.map(s => {
      const a = AD.asset(s);
      return '<option value="' + s + '">' + AD.esc(a.b + ' · ' + (a.proxy ? 'Altın göstergesi (PAXG)' : a.name)) + '</option>';
    }).join('');
    $('#lab-preset').innerHTML = Object.keys(Sim.PRESETS).map(k => '<option value="' + k + '">' + AD.esc(Sim.PRESETS[k].label) + '</option>').join('');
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
    $('#lab-conds').innerHTML = Sim.describe().map(x => '<li>' + AD.esc(x) + '</li>').join('');
    $('#lab-start').addEventListener('click', () => start(readSetup(), null, true));
  }

  /* ---------------- Oturum başlatma ---------------- */
  async function start(p, log, scroll) {
    const msg = $('#lab-start-msg');
    msg.textContent = 'Mumlar yükleniyor…';
    $('#lab-start').disabled = true;
    try {
      const pr = preset(p.preset);
      const s0 = utcDay(p.date);
      if (!p.date || !isFinite(s0)) throw userErr('Önce geçerli bir gün seç.');
      if (p.date > maxDateFor(p.preset)) throw userErr('Bu tarz için en geç ' + F.date(utcDay(maxDateFor(p.preset)), true) + ' seçilebilir.');
      if (p.date < MIN_DATE) throw userErr('En erken ' + F.date(utcDay(MIN_DATE), true) + ' seçilebilir.');
      if (p.demo && !AD.demoMode) AD.enableDemo();
      const res = await AD.data.klines(p.symbol, pr.interval, { startTime: s0 - pr.context * pr.ms, endTime: s0 + pr.session * pr.ms - 1, limit: 1000 });
      const now = Date.now();
      const rows = res.rows.filter(k => k.t + pr.ms <= now);
      const si = rows.findIndex(k => k.t >= s0);
      if (si < 10 || rows.length - si < Math.floor(pr.session * 0.9)) {
        throw userErr('Bu gün için yeterli mum verisi yok. Varlık o tarihte listelenmemiş olabilir; başka bir gün seç.');
      }
      p.demo = !!res.demo;
      S = log ? Sim.LabSession.replay(rows, si, null, log) : new Sim.LabSession(rows, si);
      P = p;
      posKey = '';
      ['#t-sl', '#t-tp', '#t-note'].forEach(s => { $(s).value = ''; });
      $('#t-msg').textContent = ''; $('#p-msg').textContent = '';
      $('#lab-resume').classList.add('hide');
      msg.textContent = '';
      showSession(scroll);
      save();
    } catch (e) {
      if (e.user) msg.textContent = e.message;
      else {
        msg.innerHTML = 'Mum verisi alınamadı. Bağlantını kontrol edip tekrar dene. <button type="button" class="btn btn-sm btn-dark" id="lab-demo-btn">Demo verilerle dene</button>';
        $('#lab-demo-btn').addEventListener('click', () => { AD.enableDemo(); start(p, log, scroll); });
      }
    } finally {
      $('#lab-start').disabled = false;
    }
  }

  function showSession(scroll) {
    $('#lab-setup').classList.add('hide');
    $('#lab-session').classList.remove('hide');
    $('#lab-report').classList.add('hide');
    if (!chart) chart = new AD.Chart($('#lab-chart'), { utc: true, space: 9, rightPad: 4 });
    chart.offset = 0;
    chart.setData(S.k);
    const a = AD.asset(P.symbol);
    $('#st-asset').textContent = a.b + ' · ' + F.date(utcDay(P.date), true) + (P.demo ? ' · DEMO' : '');
    $('#st-preset').textContent = preset(P.preset).label;
    $('#st-set').textContent = ruleSet(P.rules).name;
    renderAll();
    if (S.done) showReport();
    if (scroll) $('#lab-session').scrollIntoView({ block: 'start' });
  }

  /* ---------------- Çizim ---------------- */
  function overlays() {
    const lines = [], markers = [], vlines = [{ index: S.start, label: 'Oturum başlangıcı' }];
    for (const t of S.trades) {
      markers.push({ index: t.openIdx, type: t.side, color: t.side === 'long' ? '#2fbf7f' : '#f0525f' });
      markers.push({ index: t.closeIdx, type: 'exit', price: t.exit, color: t.net >= 0 ? '#6fe0ab' : '#ff8d97' });
    }
    if (S.pos) {
      lines.push({ price: S.pos.entry, color: '#d9b35b', label: 'Giriş' });
      if (S.pos.sl != null) lines.push({ price: S.pos.sl, color: '#f0525f', label: 'SL', dash: true });
      if (S.pos.tp != null) lines.push({ price: S.pos.tp, color: '#2fbf7f', label: 'TP', dash: true });
      markers.push({ index: S.pos.openIdx, type: S.pos.side, color: S.pos.side === 'long' ? '#2fbf7f' : '#f0525f' });
    } else if (!S.done) {
      const sl = num($('#t-sl').value), tp = num($('#t-tp').value);
      if (sl > 0) lines.push({ price: sl, color: 'rgba(240,82,95,0.75)', label: 'SL?', dash: true });
      if (tp > 0) lines.push({ price: tp, color: 'rgba(47,191,127,0.75)', label: 'TP?', dash: true });
    }
    return { lines, markers, vlines };
  }

  function dayLossNow() {
    const pts = S.points;
    if (!pts.length) return 0;
    const day = pts[pts.length - 1].day;
    let start = S.initial, worst = Infinity;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].day !== day) { start = pts[i].close; continue; }
      if (pts[i].worst < worst) worst = pts[i].worst;
    }
    return Math.max(0, start - worst);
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
      ? '<span class="down">İhlal: ' + AD.esc(bad.map(c => c.label.toLowerCase()).join(', ')) + '</span>'
      : '<span class="up">Kurallara uygun</span>';
    $('#st-rules-sub').textContent = 'Bugünkü düşüş: ' + F.usd(dayLossNow(), 0) + ' / sınır ' + F.usd(set.dailyLoss * S.initial, 0);
  }

  function dl(rows) { return rows.map(r => '<dt>' + AD.esc(r[0]) + '</dt><dd>' + r[1] + '</dd>').join(''); }

  function tradeOrPosition() {
    const open = !!S.pos;
    $('#trade-card').classList.toggle('hide', open || S.done);
    $('#pos-card').classList.toggle('hide', !open);
    if (!open) return;
    const p = S.pos, last = S.last().c, eq = S.equity();
    const tnet = eq - (S.balance + p.fee);
    const long = p.side === 'long';
    $('#pos-title').textContent = (long ? 'Long' : 'Short') + ' pozisyon açık';
    $('#pos-chip').innerHTML = '<span class="chip ' + (long ? 'chip-up' : 'chip-down') + '">' + (long ? 'LONG' : 'SHORT') + '</span>';
    $('#pos-pnl').innerHTML = '<span class="' + (tnet >= 0 ? 'up' : 'down') + '">' + F.usdSigned(tnet) + '</span>';
    $('#pos-r').textContent = (p.risk ? F.num(tnet / p.risk, 2) + 'R · ' : '') + 'şimdi kapatılsa, ücretler dahil yaklaşık sonuç';
    $('#pos-info').innerHTML = dl([
      ['Giriş fiyatı', F.price(p.entry)], ['Son fiyat', F.price(last)],
      ['Büyüklük', F.usd(p.notional, 0)],
      ['Stop-loss', p.sl != null ? F.price(p.sl) : '<span class="down">yok</span>'],
      ['Take-profit', p.tp != null ? F.price(p.tp) : 'yok'],
      ['Süre', (S.cursor - 1 - p.openIdx) + ' mum'],
      ['Gerekçe', AD.esc(p.note || '—')]
    ]);
    const key = p.openIdx + '|' + p.sl + '|' + p.tp;
    if (key !== posKey) {
      posKey = key;
      $('#p-sl').value = p.sl != null ? plain(p.sl) : '';
      $('#p-tp').value = p.tp != null ? plain(p.tp) : '';
    }
  }

  function reasonTR(t) {
    const m = { SL: 'Stop-loss', TP: 'Take-profit', Manuel: 'Elle kapatıldı', 'Oturum sonu': 'Oturum sonu' };
    return (m[t.reason] || t.reason) + (t.ambiguous ? ' · belirsiz mum' : '');
  }
  function tradesTable() {
    const el = $('#lab-trades');
    $('#tr-count').textContent = S.trades.length ? S.trades.length + ' işlem' : '';
    if (!S.trades.length) { el.innerHTML = '<p class="muted small" style="margin:0">Henüz kapanmış işlem yok.</p>'; return; }
    el.innerHTML = '<div class="scroll"><table class="stack"><thead><tr><th>#</th><th>Yön</th><th class="r">Giriş</th><th class="r">Çıkış</th><th class="r">Sonuç</th><th class="r">R</th><th>Kapanış</th><th>Gerekçe</th></tr></thead><tbody>' +
      S.trades.slice().reverse().map(t => '<tr><td data-l="#">' + t.n + '</td><td data-l="Yön">' + (t.side === 'long' ? '<span class="up">Long</span>' : '<span class="down">Short</span>') +
        '</td><td data-l="Giriş" class="r num">' + F.price(t.entry) + '</td><td data-l="Çıkış" class="r num">' + F.price(t.exit) +
        '</td><td data-l="Sonuç" class="r num ' + (t.net >= 0 ? 'up' : 'down') + '">' + F.usdSigned(t.net) +
        '</td><td data-l="R" class="r num">' + (t.r != null ? F.num(t.r, 2) + 'R' : '—') + '</td><td data-l="Kapanış">' + reasonTR(t) +
        '</td><td data-l="Gerekçe">' + AD.esc(t.note || '—') + '</td></tr>').join('') + '</tbody></table></div>';
  }

  function preview() {
    if (!S || S.pos || S.done) return;
    const side = (AD.$('input[name=side]:checked') || {}).value || 'long';
    const c = S.c, hs = c.spread / 2, last = S.last().c;
    const entry = side === 'long' ? last * (1 + hs + c.slippage) : last * (1 - hs - c.slippage);
    const size = num($('#t-size').value), sl = num($('#t-sl').value), tp = num($('#t-tp').value);
    const eq = S.equity(), set = ruleSet(P.rules);
    const parts = ['Son fiyat ' + F.price(last) + ' · tahmini giriş ' + F.price(entry)];
    const warn = [];
    if (size > 0) {
      parts.push('Tahmini komisyon ≈ ' + F.usd(size * c.commission * 2));
      if (size > eq * c.maxLeverage) warn.push('Büyüklük ' + c.maxLeverage + 'x sınırını aşıyor (en fazla ' + F.usd(eq * c.maxLeverage, 0) + ').');
    }
    if (sl > 0 && size > 0) {
      const dist = Math.abs(entry - sl) / entry, risk = Math.abs(entry - sl) * size / entry;
      parts.push('Stop mesafesi ' + F.pct(dist, 2, false) + ' · risk ≈ ' + F.usd(risk) + ' (hesabın ' + F.pct(risk / eq, 2, false) + ')');
      if (set.maxRisk != null && risk / eq > set.maxRisk) warn.push(set.name + ' kurallarında işlem başına risk sınırı ' + pctLabel(set.maxRisk) + '; bu işlem sınırı aşıyor.');
      if (tp > 0) parts.push('Hedef ' + F.num(Math.abs(tp - entry) / Math.abs(entry - sl), 2) + 'R');
    }
    if (!(sl > 0) && set.requireSL) warn.push(set.name + ' kurallarında stop-loss zorunlu; stopsuz işlem ihlal sayılır.');
    $('#t-preview').innerHTML = parts.map(AD.esc).join('<br>') + (warn.length ? '<br><b style="color:#f5c06e">Uyarı:</b> ' + warn.map(AD.esc).join(' ') : '');
    const btn = $('#btn-open');
    btn.textContent = side === 'long' ? 'Long aç' : 'Short aç';
    btn.className = 'btn ' + (side === 'long' ? 'btn-up' : 'btn-down');
  }

  function renderAll() {
    chart.setVisible(S.cursor);
    chart.setOverlays(overlays());
    const n = S.revealed(), tot = S.sessionLength();
    $('#st-progress').textContent = n + ' / ' + tot;
    $('#st-bar').style.width = (n / tot * 100).toFixed(1) + '%';
    const eq = S.equity(), net = eq - S.initial;
    $('#st-equity').textContent = F.usd(eq);
    $('#st-net').innerHTML = '<span class="' + (net >= 0 ? 'up' : 'down') + '">' + F.usdSigned(net) + ' (' + F.pct(net / S.initial) + ')</span>';
    ruleStatus();
    const left = S.remaining();
    $('#btn-step').disabled = $('#btn-step5').disabled = left <= 0 || S.done;
    $('#btn-step').textContent = left <= 0 ? 'Mumlar bitti' : 'Yeni mum aç ▶';
    $('#btn-finish').textContent = S.done ? 'Rapor aşağıda' : left <= 0 ? 'Raporu gör' : 'Oturumu bitir';
    $('#btn-finish').disabled = S.done;
    tradeOrPosition(); tradesTable(); preview();
  }

  /* ---------------- Eylemler ---------------- */
  function say(el, text, cls) { el.className = 'small ' + (cls || ''); el.textContent = text; }
  function step(times) {
    if (!S || S.done) return;
    let closed = null;
    for (let i = 0; i < times && S.remaining() > 0; i++) {
      const r = S.step();
      if (r && r.closed) { closed = r.closed; break; }
    }
    if (closed) {
      say($('#t-msg'), 'Pozisyon ' + reasonTR(closed).toLowerCase() + ' ile kapandı: ' + F.usdSigned(closed.net) + (closed.r != null ? ' (' + F.num(closed.r, 2) + 'R)' : ''), closed.net >= 0 ? 'up' : 'down');
    }
    if (S.remaining() <= 0) say(S.pos ? $('#p-msg') : $('#t-msg'), 'Bütün mumlar açıldı. Raporu görmek için "Raporu gör" düğmesine bas.', 'gold');
    renderAll(); save();
  }
  function openTrade() {
    const side = (AD.$('input[name=side]:checked') || {}).value || 'long';
    try {
      S.open({ side, notional: num($('#t-size').value), sl: num($('#t-sl').value), tp: num($('#t-tp').value), note: $('#t-note').value });
      $('#t-note').value = ''; $('#t-sl').value = ''; $('#t-tp').value = '';
      say($('#t-msg'), ''); say($('#p-msg'), (side === 'long' ? 'Long' : 'Short') + ' pozisyon açıldı. Şimdi yeni mum açarak ilerle.', 'gold');
      renderAll(); save();
    } catch (e) { say($('#t-msg'), e.user ? e.message : 'İşlem açılamadı.', 'down'); }
  }
  function closeTrade() {
    try {
      const t = S.close();
      say($('#t-msg'), 'Pozisyon elle kapatıldı: ' + F.usdSigned(t.net) + (t.r != null ? ' (' + F.num(t.r, 2) + 'R)' : ''), t.net >= 0 ? 'up' : 'down');
      say($('#p-msg'), '');
      renderAll(); save();
    } catch (e) { say($('#p-msg'), e.user ? e.message : 'Kapatılamadı.', 'down'); }
  }
  function setLevels() {
    try {
      S.setLevels({ sl: num($('#p-sl').value), tp: num($('#p-tp').value) });
      say($('#p-msg'), 'Seviyeler güncellendi.', 'gold');
      renderAll(); save();
    } catch (e) { say($('#p-msg'), e.user ? e.message : 'Güncellenemedi.', 'down'); }
  }
  function quickSL(x) {
    const side = (AD.$('input[name=side]:checked') || {}).value || 'long', p = S.last().c;
    $('#t-sl').value = x > 0 ? plain(side === 'long' ? p * (1 - x) : p * (1 + x)) : '';
    preview(); chart.setOverlays(overlays());
  }
  function quickTP(rr) {
    const side = (AD.$('input[name=side]:checked') || {}).value || 'long', p = S.last().c, sl = num($('#t-sl').value);
    if (rr > 0 && !(sl > 0)) { say($('#t-msg'), 'R ile hedef koymak için önce stop-loss belirle.', 'down'); return; }
    const d = Math.abs(p - sl);
    $('#t-tp').value = rr > 0 ? plain(side === 'long' ? p + rr * d : p - rr * d) : '';
    say($('#t-msg'), '');
    preview(); chart.setOverlays(overlays());
  }
  function calcSize() {
    const side = (AD.$('input[name=side]:checked') || {}).value || 'long', c = S.c;
    const risk = num($('#t-risk').value), sl = num($('#t-sl').value), last = S.last().c;
    if (!(risk > 0)) { say($('#t-msg'), 'Önce risk yüzdesini yaz (örnek: 1).', 'down'); return; }
    if (!(sl > 0)) { say($('#t-msg'), 'Riske göre hesap için stop-loss gerekli.', 'down'); return; }
    const entry = side === 'long' ? last * (1 + c.spread / 2 + c.slippage) : last * (1 - c.spread / 2 - c.slippage);
    const dist = Math.abs(entry - sl) / entry;
    if (!(dist > 0)) return;
    const eq = S.equity();
    let size = eq * (risk / 100) / dist;
    const cap = eq * c.maxLeverage;
    let note = '';
    if (size > cap) { size = cap; note = ' ' + c.maxLeverage + 'x sınırı nedeniyle küçültüldü.'; }
    $('#t-size').value = String(Math.floor(size));
    say($('#t-msg'), 'Hesap ' + F.usd(eq, 0) + ', risk %' + String(risk).replace('.', ',') + ', stop mesafesi ' + F.pct(dist, 2, false) + ' → büyüklük ' + F.usd(Math.floor(size), 0) + '.' + note, 'gold');
    preview();
  }
  function finishClick() {
    if (!S || S.done) return;
    if (S.remaining() > 0 && Date.now() - finishArm > 4000) {
      finishArm = Date.now();
      $('#btn-finish').textContent = 'Emin misin? Tekrar bas';
      setTimeout(() => { if (S && !S.done && Date.now() - finishArm >= 4000) renderAll(); }, 4100);
      return;
    }
    S.finish();
    addHistory();
    save();
    renderAll();
    showReport();
    renderHistory();
    $('#lab-report').scrollIntoView({ block: 'start' });
  }

  /* ---------------- Rapor ---------------- */
  function verdictText(r) {
    const s = r.set;
    if (r.verdict === 'ihlal') return 'Bu örneklemde ' + s.name + ' kurallarında ' + r.violations + ' ihlal oluştu.';
    if (r.verdict === 'hedef') return 'Bu örneklemde ' + s.name + ' kurallarına uyuldu ve ' + pctLabel(s.target) + ' kâr hedefine ulaşıldı.';
    return 'Bu örneklemde ' + s.name + ' kurallarına uyuldu; ' + pctLabel(s.target) + ' kâr hedefine ulaşılmadı (ilerleme ' + F.pct(Math.max(0, r.progress), 0, false) + ').';
  }
  function ruleCol(r, selected) {
    const items = r.checks.map(c => '<li><span class="' + (c.ok ? 'ok-dot' : 'bad-dot') + '"></span>' + AD.esc(c.label) + (c.limit != null && c.id !== 'risk' ? ' · ' + pctLabel(c.limit) : '') +
      (c.count ? ' · <b class="down">' + c.count + ' ihlal</b>' : '') + '</li>').join('');
    const chip = r.verdict === 'ihlal' ? '<span class="chip chip-down">İhlal var</span>' : r.verdict === 'hedef' ? '<span class="chip chip-up">Uydu + hedef</span>' : '<span class="chip chip-gold">Uydu</span>';
    return '<div class="card' + (selected ? ' card-gold' : '') + '"><div class="spread"><b>' + AD.esc(r.set.name) + (selected ? ' · seçtiğin' : '') + '</b>' + chip + '</div>' +
      '<div class="small dim" style="margin-top:4px">' + AD.esc(rulesText(r.set)) + '</div><ul>' + items +
      '<li><span class="' + (r.reached ? 'ok-dot' : 'bad-dot') + '" style="' + (r.reached ? '' : 'background:var(--ink3)') + '"></span>Kâr hedefi ' + pctLabel(r.set.target) + ' · ' + (r.reached ? 'ulaşıldı' : 'ulaşılmadı') + '</li></ul></div>';
  }
  function metric(label, value, key, cls) {
    return '<div class="card"><span class="label">' + (key ? AD.q(key, label) : AD.esc(label)) + '</span><b class="' + (cls || '') + '">' + value + '</b></div>';
  }
  function showReport() {
    const rep = S.report();
    const all = Rules.evaluateAll({ initial: S.initial, points: S.points, trades: S.trades });
    const sel = all.results.find(r => r.set.id === P.rules);
    const pr = preset(P.preset);
    const closes = [];
    const seen = {};
    for (const p of S.points) { seen[p.i] = p.close; }
    Object.keys(seen).map(Number).sort((a, b) => a - b).forEach(i => closes.push(seen[i]));
    const m = [
      metric('Net sonuç', F.usdSigned(rep.net) + ' <span class="small">(' + F.pct(rep.netPct) + ')</span>', null, rep.net >= 0 ? 'up' : 'down'),
      metric('İşlem sayısı', F.int(rep.trades)),
      metric('Kazanma oranı', rep.winRate == null ? '—' : F.pct(rep.winRate, 0, false), 'win-rate'),
      metric('En büyük düşüş', F.usd(rep.maxDD) + ' <span class="small">(' + F.pct(rep.maxDDPct, 2, false) + ')</span>', 'drawdown'),
      metric('En büyük kazanç', rep.largestWin == null ? '—' : F.usdSigned(rep.largestWin), null, 'up'),
      metric('En büyük kayıp', rep.largestLoss == null ? '—' : F.usdSigned(rep.largestLoss), null, 'down'),
      metric('Ortalama kazanç', rep.avgWin == null ? '—' : F.usdSigned(rep.avgWin)),
      metric('Ortalama kayıp', rep.avgLoss == null ? '—' : F.usdSigned(rep.avgLoss)),
      metric('Ort. kazanç ÷ ort. kayıp', rep.payoff == null ? '—' : F.num(rep.payoff, 2), 'risk-odul'),
      metric('Ortalama sonuç (R)', rep.avgR == null ? '—' : F.num(rep.avgR, 2) + 'R', 'r-kavrami'),
      metric('Planlanan risk/ödül', rep.plannedRR == null ? '—' : '1:' + F.num(rep.plannedRR, 2), 'risk-odul'),
      metric('En uzun kayıp serisi', F.int(rep.maxLosingStreak), 'kayip-serisi'),
      metric('Ortalama işlem süresi', rep.avgBars == null ? '—' : dur(rep.avgBars * pr.ms)),
      metric('Toplam ücret', F.usd(rep.fees), 'komisyon')
    ].join('');
    const notes = [];
    if (!all.sampleOk) notes.push('Örneklem yetersiz: anlamlı bir değerlendirme için en az ' + Rules.MIN_TRADES + ' işlem gerekir (bu oturumda ' + rep.trades + '). Birkaç oturum oynayıp aşağıdaki birleşik değerlendirmeye bak.');
    notes.push(all.strictestOk ? 'Bu örneklemde kurallarına uyulan en sıkı kategori: ' + all.strictestOk.name + '.' : 'Bu örneklemde hiçbir kategoride kurallar tam korunmadı.');
    if (rep.ambiguous) notes.push(rep.ambiguous + ' işlemde aynı mum içinde hem stop hem hedef görüldü; kötü senaryo (önce stop) varsayıldı.');
    if (rep.worstDD > rep.maxDD + 0.005) notes.push('Mum içi en kötü an dahil en büyük düşüş: ' + F.usd(rep.worstDD) + ' (' + F.pct(rep.worstDDPct, 2, false) + '). Kural kontrolleri bu değeri kullanır.');
    $('#lab-report').innerHTML = '<div class="card card-gold">' +
      '<div class="spread"><h2 style="margin:0">Oturum raporu</h2><span class="row"><span class="chip">' + AD.esc(AD.asset(P.symbol).b) + ' · ' + F.date(utcDay(P.date), true) + '</span>' + (P.demo ? '<span class="chip chip-warn">Demo veri</span>' : '') + '</span></div>' +
      '<p class="muted" style="margin:10px 0 16px">' + AD.esc(verdictText(sel)) + '</p>' +
      '<div class="metrics">' + m + '</div>' +
      '<h3 style="margin-top:20px">Hesap değeri eğrisi</h3>' + (closes.length > 1 ? AD.equitySvg(closes, S.initial) : '<p class="muted small">Eğri için yeterli veri yok.</p>') +
      '<h3 style="margin-top:20px">Kural uyumu</h3><div class="rule-cols">' + all.results.map(r => ruleCol(r, r.set.id === P.rules)).join('') + '</div>' +
      '<ul class="small muted" style="margin-top:14px">' + notes.map(x => '<li>' + AD.esc(x) + '</li>').join('') +
      '<li>Bu sonuçlar sanal hesapla elde edildi. Belirli bir firmanın sınavını geçmeyi ya da fon kazanmayı garanti etmez.</li></ul>' +
      '<div class="row" style="margin-top:14px"><button type="button" class="btn" id="rep-new">Yeni oturum</button><button type="button" class="btn btn-ghost" id="rep-again">Aynı ayarlarla başka gün</button></div></div>';
    $('#lab-report').classList.remove('hide');
    $('#rep-new').addEventListener('click', () => backToSetup(false));
    $('#rep-again').addEventListener('click', () => backToSetup(true));
  }
  function backToSetup(sameSettings) {
    const p = P;
    S = null; P = null;
    AD.store.del(KEY_CUR);
    $('#lab-session').classList.add('hide');
    $('#lab-report').classList.add('hide');
    $('#lab-setup').classList.remove('hide');
    if (sameSettings && p) {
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
    const v = {};
    all.results.forEach(r => { v[r.set.id] = r.verdict; });
    const entry = {
      id: Date.now(), at: Date.now(), symbol: P.symbol, preset: P.preset, date: P.date, rules: P.rules, demo: !!P.demo,
      net: r2(rep.net), trades: rep.trades, winRate: rep.winRate, maxDDPct: rep.maxDDPct, verdicts: v,
      points: S.points.map(p => [p.day, r2(p.worst - S.initial), r2(p.close - S.initial), r2(p.bal - S.initial), p.open ? 1 : 0]),
      tr: S.trades.map(t => ({ net: r2(t.net), noSL: t.noSL ? 1 : 0, maxRiskPct: t.maxRiskPct == null ? null : +t.maxRiskPct.toFixed(5) }))
    };
    const h = AD.store.get(KEY_HIST, []);
    h.unshift(entry);
    if (!AD.store.set(KEY_HIST, h.slice(0, 30))) AD.store.set(KEY_HIST, h.slice(0, 10));
  }
  function renderHistory() {
    const box = $('#lab-history');
    const hist = AD.store.get(KEY_HIST, []);
    const h = hist.filter(x => !!x.demo === !!AD.demoMode);
    if (!h.length) { box.innerHTML = ''; return; }
    const sessions = h.slice().reverse().map(x => ({ net: x.net, points: x.points, trades: x.tr }));
    const comb = Rules.combine(sessions, Sim.CONDITIONS.balance);
    const agg = Rules.evaluateAll(comb);
    const totalNet = h.reduce((s, x) => s + x.net, 0);
    const totalTr = h.reduce((s, x) => s + x.trades, 0);
    const vchip = v => v === 'ihlal' ? '<span class="chip chip-down">İhlal</span>' : v === 'hedef' ? '<span class="chip chip-up">Uydu + hedef</span>' : '<span class="chip chip-gold">Uydu</span>';
    box.innerHTML = '<div class="card"><div class="spread"><h2 style="margin:0">Geçmiş oturumların</h2><button type="button" class="btn btn-sm btn-dark" id="hist-clear">Geçmişi sil</button></div>' +
      '<p class="small dim" style="margin:6px 0 14px">Yalnızca bu cihazdaki tarayıcında saklanır.' + (AD.demoMode ? ' Demo modundaki oturumlar gösteriliyor.' : '') + '</p>' +
      '<div class="metrics" style="margin-bottom:14px">' + metric('Oturum', F.int(h.length)) + metric('Toplam işlem', F.int(totalTr)) +
      metric('Toplam sonuç', F.usdSigned(totalNet), null, totalNet >= 0 ? 'up' : 'down') + '</div>' +
      '<h3>Birleşik kural değerlendirmesi</h3><p class="small muted">Oturumlar art arda tek bir sanal hesapta oynanmış gibi birleştirilir. Her oturum ' + F.usd(Sim.CONDITIONS.balance, 0) + ' ile başladığı için yaklaşık bir değerlendirmedir.</p>' +
      '<div class="row" style="margin-bottom:8px">' + agg.results.map(r => '<span class="chip">' + AD.esc(r.set.name) + '</span>' + vchip(r.verdict)).join('<span style="width:8px"></span>') + '</div>' +
      '<p class="small muted">' + (agg.sampleOk ? 'Bu örneklemde kurallarına uyulan en sıkı kategori: ' + (agg.strictestOk ? AD.esc(agg.strictestOk.name) : 'yok') + '.' : 'Örneklem yetersiz: birleşik değerlendirme için toplam en az ' + Rules.MIN_TRADES + ' işlem gerekir (şu an ' + totalTr + ').') + '</p>' +
      '<div class="scroll"><table class="stack"><thead><tr><th>Oynandı</th><th>Varlık · gün</th><th>Tarz</th><th class="r">İşlem</th><th class="r">Sonuç</th><th>Seçilen kural</th></tr></thead><tbody>' +
      h.slice(0, 15).map(x => '<tr><td data-l="Oynandı">' + F.dateShort(x.at) + ' ' + F.hm(x.at) + '</td><td data-l="Varlık · gün">' + AD.esc(AD.asset(x.symbol).b) + ' · ' + F.date(utcDay(x.date), true) +
        '</td><td data-l="Tarz">' + AD.esc((preset(x.preset).label || '').split(' · ').slice(0, 2).join(' · ')) + '</td><td data-l="İşlem" class="r num">' + x.trades +
        '</td><td data-l="Sonuç" class="r num ' + (x.net >= 0 ? 'up' : 'down') + '">' + F.usdSigned(x.net) + '</td><td data-l="Seçilen kural">' + AD.esc(ruleSet(x.rules).name) + ' ' + vchip(x.verdicts[x.rules]) + '</td></tr>').join('') +
      '</tbody></table></div></div>';
    $('#hist-clear').addEventListener('click', () => {
      if (Date.now() - clearArm > 4000) { clearArm = Date.now(); $('#hist-clear').textContent = 'Emin misin? Tekrar bas'; return; }
      AD.store.del(KEY_HIST); renderHistory();
    });
  }

  /* ---------------- Kayıt ve geri yükleme ---------------- */
  function save() {
    if (!S || !P) return;
    if (S.done) AD.store.del(KEY_CUR);
    else AD.store.set(KEY_CUR, { v: 1, p: P, log: S.log, at: Date.now() });
  }
  if (hot && hot.snapshot) hot.snapshot(() => (S && P && !S.done ? { v: 1, p: P, log: S.log } : {}));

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
    AD.$$('#q-sl [data-slp]').forEach(b => b.addEventListener('click', () => quickSL(+b.dataset.slp)));
    AD.$$('#q-tp [data-tpr]').forEach(b => b.addEventListener('click', () => quickTP(+b.dataset.tpr)));
    ['#t-size', '#t-sl', '#t-tp'].forEach(s => $(s).addEventListener('input', () => { preview(); if (S) chart.setOverlays(overlays()); }));
    AD.$$('input[name=side]').forEach(r => r.addEventListener('change', preview));
    document.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' || !S || S.done) return;
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      e.preventDefault(); step(1);
    });
    const saved = data && data.p && data.log ? data : AD.store.get(KEY_CUR, null);
    if (saved && saved.p && saved.log && saved.log.length) {
      if (data && data.p) { start(saved.p, saved.log, false); return; }
      const box = $('#lab-resume');
      box.classList.remove('hide');
      box.innerHTML = 'Yarım kalan bir oturumun var: <b>' + AD.esc(AD.asset(saved.p.symbol).b) + ' · ' + F.date(utcDay(saved.p.date), true) + '</b>' + (saved.p.demo ? ' (demo)' : '') +
        '<div class="row" style="margin-top:10px"><button type="button" class="btn btn-sm" id="res-go">Kaldığın yerden devam et</button><button type="button" class="btn btn-sm btn-dark" id="res-del">Sil</button></div>';
      $('#res-go').addEventListener('click', () => start(saved.p, saved.log, true));
      $('#res-del').addEventListener('click', () => { AD.store.del(KEY_CUR); box.classList.add('hide'); });
    }
  }
  if (hot && hot.ready) hot.ready(d => AD.ready(() => boot(d)));
  else AD.ready(() => boot(null));
})();
