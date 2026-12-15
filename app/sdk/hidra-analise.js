/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/*
 * Hydra Node · contas prontas de análise, usadas pelos agentes de mercado. Tudo calculado em código sobre candles
 * {t,o,h,l,c,v}; nenhuma conta é feita pela IA.
 */
(function (raiz) {
  'use strict';
  const U = raiz.HidraIndicadores.util, ult = v => v[v.length - 1], col = (cs, k) => cs.map(c => c[k]);
  function atr(cs, n) { n = n || 14; const v = []; for (let i = 1; i < cs.length; i++) v.push(Math.max(cs[i].h - cs[i].l, Math.abs(cs[i].h - cs[i - 1].c), Math.abs(cs[i].l - cs[i - 1].c))); const u = v.slice(-n); return u.length ? u.reduce((a, b) => a + b, 0) / u.length : 0; }
  /** Suporte e resistência: regiões onde o preço virou mais vezes, uma abaixo e uma acima do preço atual. */
  function zonas(cs) {
    const k = 3, a = atr(cs), p = ult(cs).c, pts = [];
    for (let i = k; i < cs.length - k; i++) { const j = cs.slice(i - k, i + k + 1); if (j.every(c => c.h <= cs[i].h)) pts.push(cs[i].h); if (j.every(c => c.l >= cs[i].l)) pts.push(cs[i].l); }
    pts.sort((x, y) => x - y); const grupos = [];
    pts.forEach(v => { const g = ult(grupos); if (g && v - g[0] <= a) g.push(v); else grupos.push([v]); });
    const fazer = (g, rotulo, tom) => g && { de: Math.min(...g) - a * .15, ate: Math.max(...g) + a * .15, toques: g.length, rotulo, tom };
    const nota = g => g.length * 2 - Math.abs(p - g[0]) / (a * 6 || 1);
    const escolhe = l => l.filter(g => g.length > 1).sort((x, y) => nota(y) - nota(x))[0];
    return [fazer(escolhe(grupos.filter(g => Math.max(...g) < p)), 'suporte', 'alta'), fazer(escolhe(grupos.filter(g => Math.min(...g) > p)), 'resistência', 'baixa')].filter(Boolean);
  }
  /** Cruzamento de duas médias exponenciais. Só olha candles FECHADOS: o último da lista ainda está se formando. */
  function sinaisMedias(cs, curta, longa, multLoss, multGain) {
    const c = col(cs, 'c'), a = U.ema(c, curta || 9), b = U.ema(c, longa || 21), out = [];
    for (let i = 1; i < cs.length - 1; i++) {
      if (a[i - 1] == null || b[i - 1] == null) continue;
      const antes = a[i - 1] - b[i - 1], agora = a[i] - b[i]; if (!(antes <= 0 && agora > 0) && !(antes >= 0 && agora < 0)) continue;
      const d = agora > 0 ? 1 : -1, v = atr(cs.slice(Math.max(0, i - 15), i + 1));
      out.push({ t: cs[i].t, lado: d > 0 ? 'compra' : 'venda', stopLoss: cs[i].c - d * v * (multLoss || 2), stopGain: cs[i].c + d * v * (multGain || 3) });
    }
    return out;
  }
  /** Rompimento do canal de n candles (Donchian). */
  function sinaisRompimento(cs, n) {
    n = n || 20; const out = []; let lado = 0;
    for (let i = n; i < cs.length - 1; i++) { const j = cs.slice(i - n, i), mx = Math.max(...col(j, 'h')), mn = Math.min(...col(j, 'l')), d = cs[i].c > mx ? 1 : cs[i].c < mn ? -1 : 0; if (!d || d === lado) continue; lado = d; const v = atr(cs.slice(Math.max(0, i - 15), i + 1)); out.push({ t: cs[i].t, lado: d > 0 ? 'compra' : 'venda', stopLoss: cs[i].c - d * v * 2 }); }
    return out;
  }
  function resumo(cs) {
    const c = col(cs, 'c'), a = ult(U.ema(c, 9)), b = ult(U.ema(c, 21)), r = ult(U.rsi(c, 14)), p = ult(c), v = atr(cs), q = x => (x == null ? null : Number(x.toPrecision(8)));
    return { preco: p, quando: new Date(ult(cs).t).toISOString(), tendencia: a == null || b == null ? 'sem dados' : Math.abs(a - b) < v * .15 ? 'lateral' : a > b ? 'alta' : 'baixa', media9: q(a), media21: q(b), ifr14: r == null ? null : Math.round(r * 10) / 10, atr14: q(v), maxima: Math.max(...col(cs, 'h')), minima: Math.min(...col(cs, 'l')), candles: cs.length, zonas: zonas(cs).map(z => ({ tipo: z.rotulo, de: q(z.de), ate: q(z.ate), toques: z.toques })) };
  }
  raiz.HidraAnalise = Object.freeze({ atr, zonas, sinaisMedias, sinaisRompimento, resumo });
})(typeof window !== 'undefined' ? window : globalThis);
