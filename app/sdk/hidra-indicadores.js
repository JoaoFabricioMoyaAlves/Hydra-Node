/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/*
 * Hydra Node · indicadores técnicos (SDK 1.2)
 * ---------------------------------------------------------------------------
 * Cálculo e desenho dos indicadores do menu π do gráfico. Não depende do app:
 * recebe candles ({t,o,h,l,c,v}) e devolve séries alinhadas aos candles.
 *
 *   const r = HidraIndicadores.calcular('rsi', candles, { n: 14 });
 *   // r.linhas = [{ nome, cor, dados: [..., número | null], tipo: 'linha' | 'hist' | 'pontos', desloc? }]
 *   // r.niveis = [70, 30], r.escala = { min: 0, max: 100 }, r.nuvens = [[0, 1]]
 *
 * "onde" diz se o indicador fica sobre os preços ('preco') ou num painel abaixo ('painel').
 * "desloc" desloca a linha em candles (Ichimoku projeta a nuvem 26 candles à frente).
 * Valores null são lacunas (início do cálculo, por exemplo).
 */
(function (raiz) {
  'use strict';

  /* ---------- 1. blocos básicos ---------- */
  const N = x => (x == null || !isFinite(x) ? null : x);
  function sma(v, n) { const o = new Array(v.length).fill(null); let s = 0, q = 0;
    for (let i = 0; i < v.length; i++) { const x = v[i]; if (x == null) { s = 0; q = 0; continue; } s += x; q++;
      if (q > n) { s -= v[i - n]; q = n; } if (q === n) o[i] = s / n; } return o; }
  function ema(v, n) { const o = new Array(v.length).fill(null), k = 2 / (n + 1); let e = null, q = 0, s = 0;
    for (let i = 0; i < v.length; i++) { const x = v[i]; if (x == null) continue;
      if (e == null) { s += x; q++; if (q === n) { e = s / n; o[i] = e; } continue; } e = x * k + e * (1 - k); o[i] = e; } return o; }
  function rma(v, n) { const o = new Array(v.length).fill(null); let e = null, q = 0, s = 0;
    for (let i = 0; i < v.length; i++) { const x = v[i]; if (x == null) continue;
      if (e == null) { s += x; q++; if (q === n) { e = s / n; o[i] = e; } continue; } e = (e * (n - 1) + x) / n; o[i] = e; } return o; }
  function wma(v, n) { const o = new Array(v.length).fill(null), d = n * (n + 1) / 2;
    for (let i = n - 1; i < v.length; i++) { let s = 0, ok = true; for (let j = 0; j < n; j++) { const x = v[i - j]; if (x == null) { ok = false; break; } s += x * (n - j); } if (ok) o[i] = s / d; } return o; }
  function desvio(v, n) { const m = sma(v, n), o = new Array(v.length).fill(null);
    for (let i = n - 1; i < v.length; i++) { if (m[i] == null) continue; let s = 0; for (let j = 0; j < n; j++) s += (v[i - j] - m[i]) ** 2; o[i] = Math.sqrt(s / n); } return o; }
  function maior(v, n) { const o = new Array(v.length).fill(null); for (let i = n - 1; i < v.length; i++) { let m = -Infinity; for (let j = 0; j < n; j++) m = Math.max(m, v[i - j]); o[i] = m; } return o; }
  function menor(v, n) { const o = new Array(v.length).fill(null); for (let i = n - 1; i < v.length; i++) { let m = Infinity; for (let j = 0; j < n; j++) m = Math.min(m, v[i - j]); o[i] = m; } return o; }
  const op = (a, b, f) => a.map((x, i) => (x == null || b[i] == null ? null : N(f(x, b[i]))));
  const col = (cs, k) => cs.map(c => c[k]);
  const tr = cs => cs.map((c, i) => (i ? Math.max(c.h - c.l, Math.abs(c.h - cs[i - 1].c), Math.abs(c.l - cs[i - 1].c)) : c.h - c.l));
  function rsiDe(v, n) { const g = v.map((x, i) => (i ? Math.max(0, x - v[i - 1]) : null)), p = v.map((x, i) => (i ? Math.max(0, v[i - 1] - x) : null));
    const ag = rma(g, n), ap = rma(p, n); return ag.map((a, i) => (a == null || ap[i] == null ? null : ap[i] === 0 ? 100 : 100 - 100 / (1 + a / ap[i]))); }
  function estoc(fonteH, fonteL, fonteC, n) { const hh = maior(fonteH, n), ll = menor(fonteL, n);
    return fonteC.map((c, i) => (hh[i] == null || ll[i] == null || c == null ? null : hh[i] === ll[i] ? 50 : 100 * (c - ll[i]) / (hh[i] - ll[i]))); }

  /* ---------- 2. cores ---------- */
  const C = { azul: '#5fd6ff', laranja: '#ffb547', roxo: '#b48cff', verde: '#3ddc84', vermelho: '#ff5a6a', amarelo: '#ffe066', cinza: '#9aa6b6', rosa: '#ff7ac6', branco: '#e8ecf2' };
  const L = (nome, cor, dados, extra) => Object.assign({ nome, cor, dados, tipo: 'linha' }, extra || {});
  const P = (k, nome, v, min, max, passo) => ({ k, nome, v, min: min == null ? 1 : min, max: max == null ? 500 : max, passo: passo || 1 });

  /* ---------- 3. catálogo ---------- */
  const CATALOGO = [
    /* Tendência · sobre o preço */
    { id: 'sma', sigla: 'MMS', nome: 'Média móvel simples', grupo: 'Tendência', onde: 'preco', params: [P('n', 'Período', 20)],
      desc: 'Média dos fechamentos dos últimos N candles.',
      calcular: (cs, p) => ({ linhas: [L('MMS', C.amarelo, sma(col(cs, 'c'), p.n))] }) },
    { id: 'ema', sigla: 'MME', nome: 'Média móvel exponencial', grupo: 'Tendência', onde: 'preco', params: [P('n', 'Período', 20)],
      desc: 'Média que dá mais peso aos candles recentes.',
      calcular: (cs, p) => ({ linhas: [L('MME', C.azul, ema(col(cs, 'c'), p.n))] }) },
    { id: 'wma', sigla: 'MMP', nome: 'Média móvel ponderada', grupo: 'Tendência', onde: 'preco', params: [P('n', 'Período', 20)],
      desc: 'Pesos lineares: o candle mais recente pesa N, o mais antigo 1.',
      calcular: (cs, p) => ({ linhas: [L('MMP', C.rosa, wma(col(cs, 'c'), p.n))] }) },
    { id: 'hma', sigla: 'HMA', nome: 'Média móvel de Hull', grupo: 'Tendência', onde: 'preco', params: [P('n', 'Período', 21, 2)],
      desc: 'Média rápida e suave: WMA(2·WMA(N/2) − WMA(N), √N).',
      calcular: (cs, p) => { const c = col(cs, 'c'), a = wma(c, Math.max(1, Math.round(p.n / 2))), b = wma(c, p.n);
        return { linhas: [L('HMA', C.laranja, wma(op(a, b, (x, y) => 2 * x - y), Math.max(1, Math.round(Math.sqrt(p.n)))))] }; } },
    { id: 'vwap', sigla: 'VWAP', nome: 'Preço médio ponderado por volume', grupo: 'Tendência', onde: 'preco', params: [],
      desc: 'Preço médio do dia ponderado pelo volume; recomeça a cada pregão.',
      calcular: cs => { const o = []; let pv = 0, vv = 0, dia = null;
        cs.forEach(c => { const d = new Date(c.t).toDateString(); if (d !== dia) { dia = d; pv = 0; vv = 0; } const v = c.v > 0 ? c.v : 1; pv += (c.h + c.l + c.c) / 3 * v; vv += v; o.push(pv / vv); });
        return { linhas: [L('VWAP', C.roxo, o)] }; } },
    { id: 'envelope', sigla: 'ENV', nome: 'Envelope de médias', grupo: 'Tendência', onde: 'preco', params: [P('n', 'Período', 20), P('pct', 'Distância %', 2.5, 0.1, 50, 0.1)],
      desc: 'Média simples com bandas a uma distância fixa em %.',
      calcular: (cs, p) => { const m = sma(col(cs, 'c'), p.n), k = p.pct / 100;
        return { linhas: [L('Superior', C.azul, m.map(x => x == null ? null : x * (1 + k))), L('Média', C.laranja, m), L('Inferior', C.azul, m.map(x => x == null ? null : x * (1 - k)))], nuvens: [[0, 2]] }; } },
    { id: 'ichimoku', sigla: 'Ichimoku', nome: 'Nuvem de Ichimoku', grupo: 'Tendência', onde: 'preco', params: [P('a', 'Tenkan', 9), P('b', 'Kijun', 26), P('c', 'Senkou B', 52)],
      desc: 'Tenkan, Kijun, Chikou e a nuvem (Senkou A/B) projetada à frente.',
      calcular: (cs, p) => { const h = col(cs, 'h'), l = col(cs, 'l'), meio = n => op(maior(h, n), menor(l, n), (a, b) => (a + b) / 2);
        const tk = meio(p.a), kj = meio(p.b), sa = op(tk, kj, (a, b) => (a + b) / 2), sb = meio(p.c);
        return { linhas: [L('Tenkan', C.azul, tk), L('Kijun', C.vermelho, kj), L('Chikou', C.verde, col(cs, 'c'), { desloc: -p.b, alfa: .7 }),
          L('Senkou A', 'rgba(61,220,132,.8)', sa, { desloc: p.b }), L('Senkou B', 'rgba(255,90,106,.8)', sb, { desloc: p.b })], nuvens: [[3, 4, 'bicolor']] }; } },
    { id: 'psar', sigla: 'SAR', nome: 'SAR parabólico', grupo: 'Tendência', onde: 'preco', params: [P('ini', 'Aceleração', 0.02, 0.001, 1, 0.001), P('max', 'Máximo', 0.2, 0.01, 1, 0.01)],
      desc: 'Pontos que seguem a tendência e viram de lado na reversão.',
      calcular: (cs, p) => { const o = new Array(cs.length).fill(null); if (cs.length < 3) return { linhas: [] };
        let alta = cs[1].c >= cs[0].c, af = p.ini, ep = alta ? cs[0].h : cs[0].l, sar = alta ? cs[0].l : cs[0].h;
        for (let i = 1; i < cs.length; i++) { const c = cs[i]; sar = sar + af * (ep - sar);
          if (alta) { sar = Math.min(sar, cs[i - 1].l, cs[Math.max(0, i - 2)].l); if (c.l < sar) { alta = false; sar = ep; ep = c.l; af = p.ini; } else if (c.h > ep) { ep = c.h; af = Math.min(p.max, af + p.ini); } }
          else { sar = Math.max(sar, cs[i - 1].h, cs[Math.max(0, i - 2)].h); if (c.h > sar) { alta = true; sar = ep; ep = c.h; af = p.ini; } else if (c.l < ep) { ep = c.l; af = Math.min(p.max, af + p.ini); } }
          o[i] = sar; }
        return { linhas: [L('SAR', C.branco, o, { tipo: 'pontos' })] }; } },
    { id: 'supertrend', sigla: 'SuperTrend', nome: 'SuperTrend', grupo: 'Tendência', onde: 'preco', params: [P('n', 'Período ATR', 10), P('m', 'Multiplicador', 3, 0.1, 20, 0.1)],
      desc: 'Linha de tendência por ATR: verde em alta, vermelha em baixa.',
      calcular: (cs, p) => { const a = rma(tr(cs), p.n), up = [], dn = [], sobe = new Array(cs.length).fill(null), desce = new Array(cs.length).fill(null); let dir = 1;
        cs.forEach((c, i) => { if (a[i] == null) { up.push(null); dn.push(null); return; } const m = (c.h + c.l) / 2; let u = m - p.m * a[i], d = m + p.m * a[i];
          const pu = up[i - 1], pd = dn[i - 1], pc = i ? cs[i - 1].c : c.c;
          if (pu != null && pc > pu) u = Math.max(u, pu); if (pd != null && pc < pd) d = Math.min(d, pd);
          if (pd != null && c.c > pd) dir = 1; else if (pu != null && c.c < pu) dir = -1;
          up.push(u); dn.push(d); if (dir > 0) sobe[i] = u; else desce[i] = d; });
        return { linhas: [L('Alta', C.verde, sobe, { grossa: true }), L('Baixa', C.vermelho, desce, { grossa: true })] }; } },

    /* Volatilidade */
    { id: 'bollinger', sigla: 'BB', nome: 'Bandas de Bollinger', grupo: 'Volatilidade', onde: 'preco', params: [P('n', 'Período', 20), P('k', 'Desvios', 2, 0.1, 10, 0.1)],
      desc: 'Média ± K desvios padrão: as bandas abrem com volatilidade alta.',
      calcular: (cs, p) => { const c = col(cs, 'c'), m = sma(c, p.n), d = desvio(c, p.n);
        return { linhas: [L('Superior', C.azul, op(m, d, (a, b) => a + p.k * b)), L('Base', C.laranja, m), L('Inferior', C.azul, op(m, d, (a, b) => a - p.k * b))], nuvens: [[0, 2]] }; } },
    { id: 'keltner', sigla: 'KC', nome: 'Canais de Keltner', grupo: 'Volatilidade', onde: 'preco', params: [P('n', 'Período', 20), P('m', 'Multiplicador ATR', 2, 0.1, 10, 0.1)],
      desc: 'Média exponencial ± múltiplos do ATR.',
      calcular: (cs, p) => { const m = ema(col(cs, 'c'), p.n), a = rma(tr(cs), p.n);
        return { linhas: [L('Superior', C.roxo, op(m, a, (x, y) => x + p.m * y)), L('Base', C.roxo, m, { alfa: .6 }), L('Inferior', C.roxo, op(m, a, (x, y) => x - p.m * y))], nuvens: [[0, 2]] }; } },
    { id: 'donchian', sigla: 'DC', nome: 'Canais de Donchian', grupo: 'Volatilidade', onde: 'preco', params: [P('n', 'Período', 20)],
      desc: 'Máxima e mínima dos últimos N candles, com a linha do meio.',
      calcular: (cs, p) => { const h = maior(col(cs, 'h'), p.n), l = menor(col(cs, 'l'), p.n);
        return { linhas: [L('Superior', C.azul, h), L('Meio', C.laranja, op(h, l, (a, b) => (a + b) / 2), { alfa: .6 }), L('Inferior', C.azul, l)], nuvens: [[0, 2]] }; } },
    { id: 'atr', sigla: 'ATR', nome: 'Average True Range', grupo: 'Volatilidade', onde: 'painel', params: [P('n', 'Período', 14)],
      desc: 'Amplitude média dos candles, contando os gaps.',
      calcular: (cs, p) => ({ linhas: [L('ATR', C.vermelho, rma(tr(cs), p.n))] }) },
    { id: 'desvio', sigla: 'DP', nome: 'Desvio padrão', grupo: 'Volatilidade', onde: 'painel', params: [P('n', 'Período', 20)],
      desc: 'Desvio padrão dos fechamentos.',
      calcular: (cs, p) => ({ linhas: [L('DP', C.amarelo, desvio(col(cs, 'c'), p.n))] }) },

    /* Momento · painel */
    { id: 'rsi', sigla: 'IFR', nome: 'Índice de força relativa (RSI)', grupo: 'Momento', onde: 'painel', params: [P('n', 'Período', 14)],
      desc: 'Acima de 70: sobrecomprado. Abaixo de 30: sobrevendido.',
      calcular: (cs, p) => ({ linhas: [L('IFR', C.roxo, rsiDe(col(cs, 'c'), p.n))], niveis: [70, 30], escala: { min: 0, max: 100 } }) },
    { id: 'macd', sigla: 'MACD', nome: 'MACD', grupo: 'Momento', onde: 'painel', params: [P('r', 'Rápida', 12), P('l', 'Lenta', 26), P('s', 'Sinal', 9)],
      desc: 'Diferença entre duas médias exponenciais, com linha de sinal e histograma.',
      calcular: (cs, p) => { const c = col(cs, 'c'), m = op(ema(c, p.r), ema(c, p.l), (a, b) => a - b), s = ema(m, p.s);
        return { linhas: [L('Histograma', C.cinza, op(m, s, (a, b) => a - b), { tipo: 'hist' }), L('MACD', C.azul, m), L('Sinal', C.laranja, s)], niveis: [0] }; } },
    { id: 'estocastico', sigla: 'Estoc', nome: 'Estocástico', grupo: 'Momento', onde: 'painel', params: [P('n', '%K', 14), P('k', 'Suavização %K', 3), P('d', '%D', 3)],
      desc: 'Onde o fechamento está dentro da faixa recente. 80/20 como limites.',
      calcular: (cs, p) => { const k = sma(estoc(col(cs, 'h'), col(cs, 'l'), col(cs, 'c'), p.n), p.k);
        return { linhas: [L('%K', C.azul, k), L('%D', C.laranja, sma(k, p.d))], niveis: [80, 20], escala: { min: 0, max: 100 } }; } },
    { id: 'stochrsi', sigla: 'Estoc IFR', nome: 'Estocástico do IFR (Stoch RSI)', grupo: 'Momento', onde: 'painel', params: [P('r', 'IFR', 14), P('n', 'Estocástico', 14), P('k', '%K', 3), P('d', '%D', 3)],
      desc: 'Estocástico aplicado ao IFR: mais sensível.',
      calcular: (cs, p) => { const r = rsiDe(col(cs, 'c'), p.r), k = sma(estoc(r, r, r, p.n), p.k);
        return { linhas: [L('%K', C.azul, k), L('%D', C.laranja, sma(k, p.d))], niveis: [80, 20], escala: { min: 0, max: 100 } }; } },
    { id: 'cci', sigla: 'CCI', nome: 'Commodity Channel Index', grupo: 'Momento', onde: 'painel', params: [P('n', 'Período', 20)],
      desc: 'Distância do preço típico à média, em desvios médios.',
      calcular: (cs, p) => { const tp = cs.map(c => (c.h + c.l + c.c) / 3), m = sma(tp, p.n), o = new Array(cs.length).fill(null);
        for (let i = p.n - 1; i < cs.length; i++) { let d = 0; for (let j = 0; j < p.n; j++) d += Math.abs(tp[i - j] - m[i]); d /= p.n; o[i] = d ? (tp[i] - m[i]) / (0.015 * d) : 0; }
        return { linhas: [L('CCI', C.azul, o)], niveis: [100, -100] }; } },
    { id: 'williams', sigla: '%R', nome: 'Williams %R', grupo: 'Momento', onde: 'painel', params: [P('n', 'Período', 14)],
      desc: 'Como o estocástico, de 0 a −100. −20/−80 como limites.',
      calcular: (cs, p) => ({ linhas: [L('%R', C.roxo, estoc(col(cs, 'h'), col(cs, 'l'), col(cs, 'c'), p.n).map(x => x == null ? null : x - 100))], niveis: [-20, -80], escala: { min: -100, max: 0 } }) },
    { id: 'momentum', sigla: 'MOM', nome: 'Momentum', grupo: 'Momento', onde: 'painel', params: [P('n', 'Período', 10)],
      desc: 'Fechamento de hoje menos o de N candles atrás.',
      calcular: (cs, p) => ({ linhas: [L('MOM', C.azul, cs.map((c, i) => i >= p.n ? c.c - cs[i - p.n].c : null))], niveis: [0] }) },
    { id: 'roc', sigla: 'ROC', nome: 'Taxa de variação (ROC)', grupo: 'Momento', onde: 'painel', params: [P('n', 'Período', 9)],
      desc: 'Variação % em relação a N candles atrás.',
      calcular: (cs, p) => ({ linhas: [L('ROC', C.azul, cs.map((c, i) => i >= p.n && cs[i - p.n].c ? 100 * (c.c / cs[i - p.n].c - 1) : null))], niveis: [0] }) },
    { id: 'adx', sigla: 'ADX', nome: 'ADX / DMI', grupo: 'Momento', onde: 'painel', params: [P('n', 'Período', 14)],
      desc: 'Força da tendência (ADX) e direção (+DI / −DI). ADX acima de 25: tendência forte.',
      calcular: (cs, p) => { const mais = cs.map((c, i) => { if (!i) return null; const u = c.h - cs[i - 1].h, d = cs[i - 1].l - c.l; return u > d && u > 0 ? u : 0; });
        const menos = cs.map((c, i) => { if (!i) return null; const u = c.h - cs[i - 1].h, d = cs[i - 1].l - c.l; return d > u && d > 0 ? d : 0; });
        const t = rma(tr(cs).map((x, i) => i ? x : null), p.n), pdi = op(rma(mais, p.n), t, (a, b) => b ? 100 * a / b : 0), mdi = op(rma(menos, p.n), t, (a, b) => b ? 100 * a / b : 0);
        const dx = op(pdi, mdi, (a, b) => a + b ? 100 * Math.abs(a - b) / (a + b) : 0);
        return { linhas: [L('ADX', C.branco, rma(dx, p.n)), L('+DI', C.verde, pdi), L('−DI', C.vermelho, mdi)], niveis: [25], escala: { min: 0, max: 100 } }; } },
    { id: 'aroon', sigla: 'Aroon', nome: 'Aroon', grupo: 'Momento', onde: 'painel', params: [P('n', 'Período', 14)],
      desc: 'Há quanto tempo saiu a máxima e a mínima do período.',
      calcular: (cs, p) => { const up = new Array(cs.length).fill(null), dn = up.slice();
        for (let i = p.n; i < cs.length; i++) { let ih = i, il = i; for (let j = i - p.n; j <= i; j++) { if (cs[j].h >= cs[ih].h) ih = j; if (cs[j].l <= cs[il].l) il = j; }
          up[i] = 100 * (p.n - (i - ih)) / p.n; dn[i] = 100 * (p.n - (i - il)) / p.n; }
        return { linhas: [L('Aroon alta', C.verde, up), L('Aroon baixa', C.vermelho, dn)], niveis: [70, 30], escala: { min: 0, max: 100 } }; } },

    /* Volume */
    { id: 'volume', sigla: 'Vol', nome: 'Volume', grupo: 'Volume', onde: 'painel', params: [P('n', 'Média', 20)],
      desc: 'Volume de cada candle (verde se fechou em alta) e a média.',
      calcular: (cs, p) => { const v = col(cs, 'v');
        return { linhas: [L('Volume', null, v, { tipo: 'hist', cores: cs.map(c => c.c >= c.o ? 'rgba(61,220,132,.55)' : 'rgba(255,90,106,.55)') }), L('Média', C.laranja, sma(v, p.n))], escala: { min: 0 } }; } },
    { id: 'obv', sigla: 'OBV', nome: 'On Balance Volume', grupo: 'Volume', onde: 'painel', params: [],
      desc: 'Soma o volume nos dias de alta e subtrai nos de baixa.',
      calcular: cs => { let s = 0; return { linhas: [L('OBV', C.azul, cs.map((c, i) => (s += i ? Math.sign(c.c - cs[i - 1].c) * (c.v || 0) : 0)))] }; } },
    { id: 'mfi', sigla: 'MFI', nome: 'Money Flow Index', grupo: 'Volume', onde: 'painel', params: [P('n', 'Período', 14)],
      desc: 'IFR ponderado por volume. 80/20 como limites.',
      calcular: (cs, p) => { const tp = cs.map(c => (c.h + c.l + c.c) / 3), o = new Array(cs.length).fill(null);
        for (let i = p.n; i < cs.length; i++) { let pos = 0, neg = 0; for (let j = i - p.n + 1; j <= i; j++) { const f = tp[j] * (cs[j].v || 1); if (tp[j] > tp[j - 1]) pos += f; else if (tp[j] < tp[j - 1]) neg += f; } o[i] = neg ? 100 - 100 / (1 + pos / neg) : 100; }
        return { linhas: [L('MFI', C.amarelo, o)], niveis: [80, 20], escala: { min: 0, max: 100 } }; } },
    { id: 'ad', sigla: 'A/D', nome: 'Acumulação / Distribuição', grupo: 'Volume', onde: 'painel', params: [],
      desc: 'Volume acumulado ponderado por onde o candle fechou na sua faixa.',
      calcular: cs => { let s = 0; return { linhas: [L('A/D', C.roxo, cs.map(c => (s += c.h > c.l ? ((c.c - c.l) - (c.h - c.c)) / (c.h - c.l) * (c.v || 0) : 0)))] }; } },
    { id: 'cmf', sigla: 'CMF', nome: 'Chaikin Money Flow', grupo: 'Volume', onde: 'painel', params: [P('n', 'Período', 20)],
      desc: 'Pressão de compra (acima de 0) ou venda (abaixo de 0) no período.',
      calcular: (cs, p) => { const mf = cs.map(c => c.h > c.l ? ((c.c - c.l) - (c.h - c.c)) / (c.h - c.l) * (c.v || 0) : 0), o = new Array(cs.length).fill(null);
        for (let i = p.n - 1; i < cs.length; i++) { let a = 0, b = 0; for (let j = 0; j < p.n; j++) { a += mf[i - j]; b += cs[i - j].v || 0; } o[i] = b ? a / b : 0; }
        return { linhas: [L('CMF', C.verde, o)], niveis: [0] }; } }
  ];
  const POR_ID = Object.fromEntries(CATALOGO.map(d => [d.id, d]));
  const GRUPOS = ['Tendência', 'Volatilidade', 'Momento', 'Volume'];

  function padrao(id) { const d = POR_ID[id]; return d ? Object.fromEntries(d.params.map(p => [p.k, p.v])) : {}; }
  /** Calcula o indicador sobre os candles. Parâmetros ausentes usam o padrão do catálogo. */
  function calcular(id, cs, params) { const d = POR_ID[id]; if (!d) throw new Error('Indicador desconhecido: ' + id);
    const p = Object.assign(padrao(id), params || {}); const r = d.calcular(cs, p); r.linhas = r.linhas || []; r.niveis = r.niveis || []; r.nuvens = r.nuvens || []; return r; }
  function rotulo(id, params) { const d = POR_ID[id]; if (!d) return id; const p = Object.assign(padrao(id), params || {});
    const v = d.params.map(x => String(p[x.k]).replace('.', ',')); return d.sigla + (v.length ? ' ' + v.join(' ') : ''); }

  /**
   * Desenha um resultado. area = { x: i => px (índice do candle), y: valor => px, ini, fim (índices visíveis), larg (px por candle) }.
   * Para painéis, use limites() para montar a escala.
   */
  function desenhar(ctx, r, area) {
    const vis = (i) => i >= area.ini - 1 && i <= area.fim + 1;
    ctx.save();
    r.nuvens.forEach(([a, b, modo]) => { const A = r.linhas[a], B = r.linhas[b]; if (!A || !B) return; const da = A.desloc || 0;
      for (let i = area.ini - 1 - da; i <= area.fim - da; i++) { const j = i + 1, a0 = A.dados[i], a1 = A.dados[j], b0 = B.dados[i], b1 = B.dados[j]; if ([a0, a1, b0, b1].some(v => v == null)) continue;
        ctx.fillStyle = modo === 'bicolor' ? (a0 >= b0 ? 'rgba(61,220,132,.12)' : 'rgba(255,90,106,.12)') : 'rgba(95,214,255,.06)';
        ctx.beginPath(); ctx.moveTo(area.x(i + da), area.y(a0)); ctx.lineTo(area.x(j + da), area.y(a1)); ctx.lineTo(area.x(j + da), area.y(b1)); ctx.lineTo(area.x(i + da), area.y(b0)); ctx.closePath(); ctx.fill(); } });
    r.linhas.forEach(Ln => { const d = Ln.desloc || 0; ctx.globalAlpha = Ln.alfa || 1;
      if (Ln.tipo === 'hist') { const y0 = area.y(Math.max(area.min != null ? area.min : 0, 0)), w = Math.max(1, area.larg * .66);
        for (let i = area.ini; i <= area.fim; i++) { const v = Ln.dados[i - d]; if (v == null) continue; ctx.fillStyle = Ln.cores ? Ln.cores[i - d] : (v >= 0 ? 'rgba(61,220,132,.55)' : 'rgba(255,90,106,.55)'); const y = area.y(v); ctx.fillRect(area.x(i) - w / 2, Math.min(y, y0), w, Math.max(1, Math.abs(y0 - y))); }
      } else if (Ln.tipo === 'pontos') { ctx.fillStyle = Ln.cor;
        for (let i = area.ini; i <= area.fim; i++) { const v = Ln.dados[i - d]; if (v == null) continue; ctx.beginPath(); ctx.arc(area.x(i), area.y(v), 1.8, 0, 7); ctx.fill(); }
      } else { ctx.strokeStyle = Ln.cor; ctx.lineWidth = Ln.grossa ? 2 : 1.3; ctx.beginPath(); let on = false;
        for (let i = area.ini - 1; i <= area.fim + 1; i++) { const v = Ln.dados[i - d]; if (v == null || !vis(i)) { on = false; continue; } const X = area.x(i), Y = area.y(v); if (on) ctx.lineTo(X, Y); else { ctx.moveTo(X, Y); on = true; } }
        ctx.stroke(); }
      ctx.globalAlpha = 1; });
    ctx.restore();
  }
  /** Menor e maior valor visível (para a escala de um painel), respeitando escala fixa e níveis. */
  function limites(r, ini, fim) { let lo = Infinity, hi = -Infinity;
    r.linhas.forEach(Ln => { const d = Ln.desloc || 0; for (let i = ini; i <= fim; i++) { const v = Ln.dados[i - d]; if (v == null) continue; if (v < lo) lo = v; if (v > hi) hi = v; } });
    r.niveis.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    const e = r.escala || {}; if (e.min != null) lo = e.min; if (e.max != null) hi = e.max; if (e.min != null && e.max == null && hi === -Infinity) hi = 1;
    if (!isFinite(lo) || !isFinite(hi)) { lo = 0; hi = 1; } if (lo === hi) { lo -= 1; hi += 1; }
    if (e.min == null || e.max == null) { const m = (hi - lo) * .08; if (e.min == null) lo -= m; if (e.max == null) hi += m; }
    return { lo, hi }; }
  /** Valor de cada linha num candle, para a legenda. */
  function valoresEm(r, i) { return r.linhas.map(Ln => ({ nome: Ln.nome, cor: Ln.cor || (Ln.cores && Ln.cores[i - (Ln.desloc || 0)]) || '#9aa6b6', v: Ln.dados[i - (Ln.desloc || 0)] })); }

  raiz.HidraIndicadores = Object.freeze({ versao: '1.2.0', CATALOGO, GRUPOS, porId: id => POR_ID[id] || null, padrao, calcular, rotulo, desenhar, limites, valoresEm,
    util: Object.freeze({ sma, ema, rma, wma, desvio, maior, menor, rsi: rsiDe, tr }) });
})(typeof window !== 'undefined' ? window : globalThis);
