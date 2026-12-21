/* Altın Düşünce — Challenge Lab simülasyon motoru
   Tarayıcıda window.ADSim, Node'da module.exports olarak çalışır.
   Herkes için aynı koşullar: aşağıdaki CONDITIONS değişmeden uygulanır. */
(function (root) {
  'use strict';

  const CONDITIONS = Object.freeze({
    balance: 10000,     // sanal başlangıç bakiyesi (USDT)
    commission: 0.001,  // her işlem yönünde %0,1 (Binance spot standart ücreti düzeyi)
    spread: 0.0002,     // alış-satış farkı %0,02; yarısı alışta, yarısı satışta ödenir
    slippage: 0.0001,   // piyasa ve stop emirlerinde %0,01 ek kayma
    maxLeverage: 3      // pozisyon büyüklüğü en fazla hesap değerinin 3 katı
  });

  const PRESETS = Object.freeze({
    'intraday-15m': { style: 'intraday', interval: '15m', ms: 9e5, context: 48, session: 96, label: 'Gün içi · 15 dakikalık mumlar · 1 gün' },
    'intraday-5m': { style: 'intraday', interval: '5m', ms: 3e5, context: 72, session: 288, label: 'Gün içi · 5 dakikalık mumlar · 1 gün' },
    'swing-1h': { style: 'swing', interval: '1h', ms: 3.6e6, context: 72, session: 120, label: 'Swing · 1 saatlik mumlar · 5 gün' },
    'swing-4h': { style: 'swing', interval: '4h', ms: 1.44e7, context: 60, session: 90, label: 'Swing · 4 saatlik mumlar · 15 gün' }
  });

  const dayKey = t => new Date(t).toISOString().slice(0, 10);
  function fail(msg) { const e = new Error(msg); e.user = true; return e; }
  const num = v => (v === '' || v == null ? null : (isFinite(+v) ? +v : NaN));

  class LabSession {
    constructor(candles, startIndex, cond) {
      if (!Array.isArray(candles) || candles.length < 2) throw fail('Yeterli mum verisi yok.');
      this.k = candles;
      this.start = Math.max(1, Math.min(startIndex, candles.length - 1));
      this.c = Object.assign({}, CONDITIONS, cond || {});
      this.cursor = this.start;
      this.balance = this.c.balance;
      this.pos = null;
      this.trades = [];
      this.points = [];
      this.log = [];
      this.done = false;
    }
    get initial() { return this.c.balance; }
    last() { return this.k[this.cursor - 1]; }
    remaining() { return this.k.length - this.cursor; }
    revealed() { return this.cursor - this.start; }
    sessionLength() { return this.k.length - this.start; }
    _active() { if (this.done) throw fail('Oturum bitti.'); }
    _dayOf(i) { return dayKey(this.k[Math.max(i, this.start)].t); }

    /* Açık pozisyonun p fiyatından kapatılması varsayımıyla hesap değeri (çıkış maliyetleri dahil) */
    equityAt(p) {
      if (!this.pos) return this.balance;
      const hs = this.c.spread / 2, ps = this.pos;
      const exitP = ps.side === 'long' ? p * (1 - hs) : p * (1 + hs);
      const gross = ps.side === 'long' ? (exitP - ps.entry) * ps.qty : (ps.entry - exitP) * ps.qty;
      return this.balance + gross - exitP * ps.qty * this.c.commission;
    }
    equity() { return this.equityAt(this.last().c); }

    _mark(worst) {
      const eq = this.equity();
      const i = this.cursor - 1;
      this.points.push({ i, t: this.k[i].t, day: this._dayOf(i), worst: Math.min(worst == null ? eq : worst, eq), close: eq, bal: this.balance, open: !!this.pos });
    }

    _checkLevels(side, sl, tp, p) {
      if (sl != null && !(sl > 0)) throw fail('Stop-loss geçerli bir fiyat olmalı.');
      if (tp != null && !(tp > 0)) throw fail('Take-profit geçerli bir fiyat olmalı.');
      if (side === 'long') {
        if (sl != null && sl >= p) throw fail('Long işlemde stop-loss şu anki fiyatın altında olmalı.');
        if (tp != null && tp <= p) throw fail('Long işlemde take-profit şu anki fiyatın üstünde olmalı.');
      } else {
        if (sl != null && sl <= p) throw fail('Short işlemde stop-loss şu anki fiyatın üstünde olmalı.');
        if (tp != null && tp >= p) throw fail('Short işlemde take-profit şu anki fiyatın altında olmalı.');
      }
    }

    open(o) {
      this._active();
      if (this.pos) throw fail('Zaten açık bir pozisyon var. Önce onu kapat.');
      if (this.remaining() <= 0) throw fail('Açılacak mum kalmadı.');
      const side = o.side === 'short' ? 'short' : 'long';
      const notional = num(o.notional);
      const sl = num(o.sl), tp = num(o.tp);
      if (!(notional > 0)) throw fail('Pozisyon büyüklüğü 0\'dan büyük olmalı.');
      if (Number.isNaN(sl) || Number.isNaN(tp)) throw fail('Stop-loss ve take-profit sayı olmalı.');
      const eq = this.equity();
      const maxN = eq * this.c.maxLeverage;
      if (notional > maxN + 1e-6) throw fail('En fazla ' + Math.floor(maxN) + ' USDT büyüklüğünde pozisyon açabilirsin (' + this.c.maxLeverage + 'x sınırı).');
      const p = this.last().c;
      this._checkLevels(side, sl, tp, p);
      const hs = this.c.spread / 2, sp = this.c.slippage;
      const entry = side === 'long' ? p * (1 + hs + sp) : p * (1 - hs - sp);
      const qty = notional / entry;
      const fee = notional * this.c.commission;
      this.balance -= fee;
      const risk = sl != null ? Math.abs(entry - sl) * qty : null;
      this.pos = {
        side, qty, entry, notional, sl, tp, fee, note: String(o.note || '').slice(0, 300),
        openIdx: this.cursor - 1, openT: this.last().t, risk, riskPct: risk != null ? risk / eq : null,
        maxRiskPct: risk != null ? risk / eq : null, noSL: sl == null
      };
      this.log.push({ a: 'open', side, notional, sl, tp, note: this.pos.note });
      this._mark();
      return this.pos;
    }

    setLevels(o) {
      this._active();
      if (!this.pos) throw fail('Açık pozisyon yok.');
      const sl = num(o.sl), tp = num(o.tp);
      if (Number.isNaN(sl) || Number.isNaN(tp)) throw fail('Stop-loss ve take-profit sayı olmalı.');
      const ps = this.pos;
      this._checkLevels(ps.side, sl, tp, this.last().c);
      ps.sl = sl; ps.tp = tp;
      if (sl == null) ps.noSL = true;
      else {
        const r = Math.max(0, ps.side === 'long' ? ps.entry - sl : sl - ps.entry) * ps.qty;
        const rp = r / this.equity();
        ps.maxRiskPct = ps.maxRiskPct == null ? rp : Math.max(ps.maxRiskPct, rp);
        if (ps.risk == null) ps.risk = r > 0 ? r : null;
      }
      this.log.push({ a: 'levels', sl, tp });
    }

    _exitIn(k) {
      const ps = this.pos, hs = this.c.spread / 2, sp = this.c.slippage, sl = ps.sl, tp = ps.tp;
      if (ps.side === 'long') {
        if (sl != null && k.o <= sl) return { price: k.o * (1 - hs - sp), reason: 'SL', gap: true };
        if (tp != null && k.o >= tp * (1 + hs)) return { price: k.o * (1 - hs), reason: 'TP', gap: true };
        const slHit = sl != null && k.l <= sl, tpHit = tp != null && k.h >= tp * (1 + hs);
        if (slHit) return { price: sl * (1 - hs - sp), reason: 'SL', ambiguous: tpHit };
        if (tpHit) return { price: tp, reason: 'TP' };
      } else {
        if (sl != null && k.o >= sl) return { price: k.o * (1 + hs + sp), reason: 'SL', gap: true };
        if (tp != null && k.o <= tp * (1 - hs)) return { price: k.o * (1 + hs), reason: 'TP', gap: true };
        const slHit = sl != null && k.h >= sl, tpHit = tp != null && k.l <= tp * (1 - hs);
        if (slHit) return { price: sl * (1 + hs + sp), reason: 'SL', ambiguous: tpHit };
        if (tpHit) return { price: tp, reason: 'TP' };
      }
      return null;
    }

    _close(price, reason, idx, ambiguous) {
      const ps = this.pos;
      const gross = ps.side === 'long' ? (price - ps.entry) * ps.qty : (ps.entry - price) * ps.qty;
      const exitFee = price * ps.qty * this.c.commission;
      this.balance += gross - exitFee;
      const net = gross - ps.fee - exitFee;
      this.trades.push({
        n: this.trades.length + 1, side: ps.side, entry: ps.entry, exit: price, qty: ps.qty, notional: ps.notional,
        sl: ps.sl, tp: ps.tp, fees: ps.fee + exitFee, gross, net, r: ps.risk ? net / ps.risk : null,
        riskPct: ps.riskPct, maxRiskPct: ps.maxRiskPct, noSL: ps.noSL,
        openIdx: ps.openIdx, closeIdx: idx, openT: ps.openT, closeT: this.k[idx].t, bars: idx - ps.openIdx,
        reason, ambiguous: !!ambiguous, note: ps.note
      });
      this.pos = null;
      return this.trades[this.trades.length - 1];
    }

    step() {
      this._active();
      if (this.cursor >= this.k.length) return null;
      const k = this.k[this.cursor];
      this.cursor++;
      let worst = null, closed = null;
      if (this.pos) {
        const ex = this._exitIn(k);
        const adverse = this.pos.side === 'long' ? k.l : k.h;
        if (ex) {
          const pre = ex.reason === 'SL' ? null : this.equityAt(adverse);
          closed = this._close(ex.price, ex.reason, this.cursor - 1, ex.ambiguous);
          worst = pre == null ? this.balance : Math.min(pre, this.balance);
        } else worst = this.equityAt(adverse);
      }
      this.log.push({ a: 'step' });
      this._mark(worst);
      return { candle: k, closed };
    }

    close(reason) {
      this._active();
      if (!this.pos) throw fail('Açık pozisyon yok.');
      const p = this.last().c, hs = this.c.spread / 2, sp = this.c.slippage;
      const price = this.pos.side === 'long' ? p * (1 - hs - sp) : p * (1 + hs + sp);
      const t = this._close(price, reason || 'Manuel', this.cursor - 1);
      this.log.push({ a: 'close', reason: reason || 'Manuel' });
      this._mark();
      return t;
    }

    finish() {
      if (this.done) return this.report();
      if (this.pos) this.close('Oturum sonu');
      this.done = true;
      this.log.push({ a: 'finish' });
      return this.report();
    }

    report() { return computeReport(this.trades, this.points, this.initial); }

    static replay(candles, start, cond, log) {
      const s = new LabSession(candles, start, cond);
      for (const x of log || []) {
        try {
          if (x.a === 'step') s.step();
          else if (x.a === 'open') s.open(x);
          else if (x.a === 'close') s.close(x.reason);
          else if (x.a === 'levels') s.setLevels(x);
          else if (x.a === 'finish') s.finish();
        } catch (e) { /* geçersiz kayıt atlanır */ }
      }
      return s;
    }
  }

  const sum = a => a.reduce((s, x) => s + x, 0);
  const mean = a => (a.length ? sum(a) / a.length : null);

  function computeReport(trades, points, initial) {
    const n = trades.length;
    const wins = trades.filter(t => t.net > 0), losses = trades.filter(t => t.net < 0);
    const net = sum(trades.map(t => t.net));
    const grossWin = sum(wins.map(t => t.net)), grossLoss = sum(losses.map(t => t.net));
    let peak = initial, maxDD = 0, maxDDPct = 0, worstDD = 0, worstDDPct = 0;
    for (const p of points) {
      const wdd = peak - p.worst;
      if (wdd > worstDD) { worstDD = wdd; worstDDPct = peak > 0 ? wdd / peak : 0; }
      if (p.close > peak) peak = p.close;
      const dd = peak - p.close;
      if (dd > maxDD) { maxDD = dd; maxDDPct = peak > 0 ? dd / peak : 0; }
    }
    let streak = 0, maxStreak = 0;
    for (const t of trades) { if (t.net < 0) { streak++; if (streak > maxStreak) maxStreak = streak; } else streak = 0; }
    const rs = trades.filter(t => t.r != null).map(t => t.r);
    const planned = trades.filter(t => t.sl != null && t.tp != null && t.entry !== t.sl)
      .map(t => Math.abs(t.tp - t.entry) / Math.abs(t.entry - t.sl));
    const avgWin = wins.length ? grossWin / wins.length : null;
    const avgLoss = losses.length ? grossLoss / losses.length : null;
    return {
      trades: n, wins: wins.length, losses: losses.length,
      winRate: n ? wins.length / n : null,
      net, netPct: net / initial, final: initial + net,
      grossWin, grossLoss,
      profitFactor: grossLoss < 0 ? grossWin / -grossLoss : (grossWin > 0 ? Infinity : null),
      largestWin: wins.length ? Math.max.apply(null, wins.map(t => t.net)) : null,
      largestLoss: losses.length ? Math.min.apply(null, losses.map(t => t.net)) : null,
      avgWin, avgLoss,
      payoff: avgWin != null && avgLoss != null ? avgWin / -avgLoss : null,
      avgR: mean(rs), plannedRR: mean(planned),
      expectancy: n ? net / n : null,
      maxDD, maxDDPct, worstDD, worstDDPct,
      maxLosingStreak: maxStreak,
      avgBars: mean(trades.map(t => t.bars)),
      fees: sum(trades.map(t => t.fees)),
      ambiguous: trades.filter(t => t.ambiguous).length,
      noSL: trades.filter(t => t.noSL).length
    };
  }

  /* Koşulların sade dille listesi (Lab ve Hakkında sayfası aynı metni kullanır) */
  function describe() {
    const c = CONDITIONS;
    const p = v => '%' + String(+(v * 100).toFixed(3)).replace('.', ',');
    return [
      'Başlangıç bakiyesi: ' + c.balance.toLocaleString('tr-TR') + ' USDT (sanal).',
      'Komisyon: her işlem yönünde ' + p(c.commission) + '.',
      'Spread: ' + p(c.spread) + '; yarısı alışta, yarısı satışta ödenir.',
      'Kayma: piyasa ve stop emirlerinde ' + p(c.slippage) + '.',
      'Kaldıraç sınırı: pozisyon en fazla hesap değerinin ' + c.maxLeverage + ' katı; aynı anda tek pozisyon.',
      'İşlem açma ve elle kapatma: görünen son mumun kapanış fiyatından, spread ve kayma eklenerek.',
      'Stop-loss: fiyat seviyeye değince çalışır; fiyat seviyenin ötesinden açılırsa açılış fiyatından kapanır.',
      'Take-profit: fiyat seviyeyi spread kadar geçince tam seviyeden kapanır.',
      'Aynı mum içinde hem stop hem hedef görülürse kötü senaryo (önce stop) varsayılır.',
      'Kural kontrollerinde mumun en kötü anı (fitili) dikkate alınır.',
      'Gün sınırları UTC saatine göredir.'
    ];
  }

  const api = { CONDITIONS, PRESETS, LabSession, computeReport, dayKey, describe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ADSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
