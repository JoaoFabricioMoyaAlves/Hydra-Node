/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/*
 * Hydra Node · ferramentas de desenho do gráfico (SDK 1.2)
 * ---------------------------------------------------------------------------
 * As ferramentas do menu "caixa de ferramentas": linhas, Fibonacci e Gann, formas,
 * padrões, previsão e medição, anotações. Seguem o modelo das plataformas de mercado
 * (TradingView, MetaTrader): escolhe a ferramenta, clica os pontos no gráfico, e depois
 * dá para selecionar, arrastar os pontos, mover o desenho inteiro e apagar (Delete).
 *
 * Um desenho é JSON simples, guardado por ativo e válido em qualquer tempo gráfico:
 *   { id, tipo: 'tendencia', pts: [{ t, p }, { t, p }], txt?: 'texto' }
 *
 * O gráfico entrega um "eixo" para converter tempo/preço em pixels:
 *   { x(i), y(p), i(px), p(py), idx(t), t(i), esquerda, direita, topo, base, fmt(p), fmtT(t), cs }
 * onde i é o índice (fracionário) do candle; idx/t convertem entre tempo e índice, inclusive
 * à direita do último candle.
 */
(function (raiz) {
  'use strict';
  const COR = { linha: '#5fd6ff', fib: ['#9aa6b6', '#ff5a6a', '#ffb547', '#3ddc84', '#5fd6ff', '#b48cff', '#9aa6b6', '#ff7ac6', '#ffe066'], ganho: '#3ddc84', perda: '#ff5a6a', texto: '#e8ecf2' };
  const FIB_RET = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618];
  const FIB_EXT = [0, 0.618, 1, 1.272, 1.618, 2, 2.618];
  const FIB_TEMPO = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55];
  const FIB_LEQUE = [0.236, 0.382, 0.5, 0.618, 0.786, 1];
  const GANN = [[1, 8], [1, 4], [1, 3], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [8, 1]];

  /* ---------- catálogo (pontos = cliques; 0 = traço livre) ---------- */
  const T = (id, nome, grupo, pontos, ic, extra) => Object.assign({ id, nome, grupo, pontos, ic }, extra || {});
  const FERRAMENTAS = [
    T('tendencia', 'Linha de tendência', 'Linhas', 2, 'M4 18 20 6'),
    T('raio', 'Raio', 'Linhas', 2, 'M4 18 13 11M13 11l7-5'),
    T('estendida', 'Linha estendida', 'Linhas', 2, 'M2 20 22 4'),
    T('info', 'Linha de informação', 'Linhas', 2, 'M4 18 18 8M14 4h7v5'),
    T('angulo', 'Ângulo de tendência', 'Linhas', 2, 'M4 18 18 6M4 18h16M12 18a8 8 0 0 0-2-5'),
    T('horizontal', 'Linha horizontal', 'Linhas', 1, 'M2 12h20'),
    T('raioH', 'Raio horizontal', 'Linhas', 1, 'M6 12h16M6 10v4'),
    T('vertical', 'Linha vertical', 'Linhas', 1, 'M12 2v20'),
    T('cruzada', 'Linha cruzada', 'Linhas', 1, 'M2 12h20M12 2v20'),
    T('canal', 'Canal paralelo', 'Linhas', 3, 'M3 15 15 5M9 21 21 11'),
    T('regressao', 'Canal de regressão', 'Linhas', 2, 'M3 14 21 8M3 19 21 13M3 9 21 3'),
    T('pitchfork', 'Garfo de Andrews (pitchfork)', 'Linhas', 3, 'M3 12h4M7 12l14-6M7 12l14 0M7 12l14 6'),
    T('fibRet', 'Retração de Fibonacci', 'Fibonacci e Gann', 2, 'M3 4h18M3 9h18M3 14h18M3 20h18'),
    T('fibExt', 'Extensão de Fibonacci', 'Fibonacci e Gann', 3, 'M3 20 9 8l5 7M14 6h8M14 10h8M14 14h8'),
    T('fibTempo', 'Zonas de tempo de Fibonacci', 'Fibonacci e Gann', 2, 'M3 3v18M6 3v18M9 3v18M14 3v18M21 3v18'),
    T('fibLeque', 'Leque de Fibonacci', 'Fibonacci e Gann', 2, 'M3 21 21 3M3 21 21 9M3 21 21 15'),
    T('gannLeque', 'Leque de Gann', 'Fibonacci e Gann', 2, 'M3 21 9 3M3 21 21 3M3 21 21 15M3 21 15 3'),
    T('retangulo', 'Retângulo', 'Formas', 2, 'M4 6h16v12H4z'),
    T('elipse', 'Elipse', 'Formas', 2, 'M3 12a9 6 0 1 0 18 0a9 6 0 1 0-18 0'),
    T('triangulo', 'Triângulo', 'Formas', 3, 'M12 4 21 20H3z'),
    T('seta', 'Seta', 'Formas', 2, 'M4 20 19 5M11 5h8v8'),
    T('pincel', 'Pincel', 'Formas', 0, 'M4 18c3-6 6 2 9-4s5-6 7-8'),
    T('xabcd', 'Padrão harmônico XABCD', 'Padrões', 5, 'M2 18 7 6l5 9 4-7 6 12', { rotulos: ['X', 'A', 'B', 'C', 'D'] }),
    T('cabecaOmbros', 'Ombro-cabeça-ombro', 'Padrões', 7, 'M2 18l3-7 3 5 4-11 4 11 3-5 3 7', { rotulos: ['', 'Ombro', '', 'Cabeça', '', 'Ombro', ''] }),
    T('elliott', 'Onda de impulso de Elliott', 'Padrões', 6, 'M2 20 6 12l3 4 5-12 3 6 5-7', { rotulos: ['0', '1', '2', '3', '4', '5'] }),
    T('abc', 'Correção ABC', 'Padrões', 4, 'M3 5 10 17l4-6 7 9', { rotulos: ['0', 'A', 'B', 'C'] }),
    T('compra', 'Posição comprada (simulação)', 'Previsão e medição', 3, 'M3 4h18v8H3zM3 12h18v8H3z', { dica: 'clique a entrada, o alvo e o stop' }),
    T('venda', 'Posição vendida (simulação)', 'Previsão e medição', 3, 'M3 4h18v8H3zM3 12h18v8H3z', { dica: 'clique a entrada, o alvo e o stop' }),
    T('faixaPreco', 'Faixa de preço', 'Previsão e medição', 2, 'M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4'),
    T('faixaData', 'Faixa de datas', 'Previsão e medição', 2, 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4'),
    T('faixaDataPreco', 'Faixa de datas e preço', 'Previsão e medição', 2, 'M4 4h16v16H4zM4 20 20 4'),
    T('texto', 'Texto', 'Anotações', 1, 'M5 5h14M12 5v14'),
    T('rotuloPreco', 'Rótulo de preço', 'Anotações', 1, 'M3 8h13l5 4-5 4H3z'),
    T('setaCima', 'Marcador de alta', 'Anotações', 1, 'M12 4 19 14h-4v6H9v-6H5z'),
    T('setaBaixo', 'Marcador de baixa', 'Anotações', 1, 'M12 20 5 10h4V4h6v6h4z')
  ];
  const POR_ID = Object.fromEntries(FERRAMENTAS.map(f => [f.id, f]));
  const GRUPOS = ['Linhas', 'Fibonacci e Gann', 'Formas', 'Padrões', 'Previsão e medição', 'Anotações'];

  /* ---------- geometria ---------- */
  function estender(a, b, e, nosDois) { /* prolonga a→b até a borda (e = {esquerda,direita,topo,base}) */
    const dx = b.x - a.x, dy = b.y - a.y; if (!dx && !dy) return [a, b];
    const ts = []; if (dx) { ts.push((e.esquerda - a.x) / dx, (e.direita - a.x) / dx); } if (dy) { ts.push((e.topo - a.y) / dy, (e.base - a.y) / dy); }
    const dentro = t => { const x = a.x + dx * t, y = a.y + dy * t; return x >= e.esquerda - 1 && x <= e.direita + 1 && y >= e.topo - 1 && y <= e.base + 1; };
    const pos = ts.filter(t => t > 1 && dentro(t)), neg = ts.filter(t => t < 0 && dentro(t));
    const t1 = pos.length ? Math.max(...pos) : 1, t0 = nosDois && neg.length ? Math.min(...neg) : 0;
    return [{ x: a.x + dx * t0, y: a.y + dy * t0 }, { x: a.x + dx * t1, y: a.y + dy * t1 }]; }
  function distSeg(px, py, s) { const [x1, y1, x2, y2] = s, dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l)) : 0; return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)); }
  const pct = (a, b) => (a ? (b / a - 1) * 100 : 0);
  const fmtPct = v => (v >= 0 ? '+' : '') + v.toFixed(2).replace('.', ',') + '%';
  const sinal = (v, f) => (v >= 0 ? '+' : '−') + f(Math.abs(v));

  /* ---------- desenho ---------- */
  function caixaTexto(ctx, txt, x, y, cor, fundo, alinhar) {
    ctx.font = '700 11px Manrope,sans-serif'; const w = Math.ceil(ctx.measureText(txt).width) + 10, h = 18;
    let x0 = alinhar === 'centro' ? x - w / 2 : alinhar === 'direita' ? x - w : x; const y0 = y - h / 2;
    ctx.fillStyle = fundo || 'rgba(6,10,16,.85)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, w, h, 5) : ctx.rect(x0, y0, w, h); ctx.fill();
    ctx.fillStyle = cor || COR.texto; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x0 + 5, y0 + h / 2 + .5);
    return [x0, y0, x0 + w, y0 + h]; }
  const ret = (r) => [[r[0], r[1], r[2], r[1]], [r[2], r[1], r[2], r[3]], [r[2], r[3], r[0], r[3]], [r[0], r[3], r[0], r[1]]];
  /* marcadores de alta e baixa têm um ponto só (o preço); o tamanho fica em d.tam (1 = normal, de 0,6 a 10)
     e o giro em d.ang (radianos, em volta do ponto; 0 = de pé) */
  const MARCADORES = { setaCima: 1, setaBaixo: -1 };
  const tamMarcador = d => Math.max(.6, Math.min(10, +d.tam || 1));
  /** Ponto (x, y) do desenho do marcador, em px relativos ao ponto a, já girado por d.ang. */
  const giroPt = (d, a, x, y) => { const th = +d.ang || 0, c = Math.cos(th), s = Math.sin(th); return { x: a.x + x * c - y * s, y: a.y + x * s + y * c }; };
  /** Canto da diagonal do marcador, onde fica a alça de tamanho. a = ponto do marcador em px. */
  const alcaTam = (d, a) => { const k = tamMarcador(d); return giroPt(d, a, 8 * k, MARCADORES[d.tipo] * 28 * k); };
  /** Alça redonda de girar, um pouco além do fim da seta. */
  const alcaGiro = (d, a) => { const k = tamMarcador(d); return giroPt(d, a, 0, MARCADORES[d.tipo] * (28 * k + 20)); };
  /** Cursor de redimensionar que acompanha a direção da alça (o marcador pode estar girado). */
  const cursorDir = (vx, vy) => { const g = ((Math.atan2(vy, vx) * 180 / Math.PI) % 180 + 180) % 180; return g < 22.5 || g >= 157.5 ? 'ew-resize' : g < 67.5 ? 'nwse-resize' : g < 112.5 ? 'ns-resize' : 'nesw-resize'; };

  /** Desenha um desenho; devolve os segmentos (px) usados para saber se o mouse está sobre ele. */
  function desenharUm(ctx, d, eixo, opc) {
    opc = opc || {}; const f = POR_ID[d.tipo]; if (!f) return [];
    const P = d.pts.map(pt => { const i = eixo.idx(pt.t); return { x: eixo.x(i), y: eixo.y(pt.p), i, p: pt.p, t: pt.t }; });
    const seg = [], L = (a, b, cor, larg, tracejado) => { ctx.strokeStyle = cor || d.cor || COR.linha; ctx.lineWidth = larg || 1.5; ctx.setLineDash(tracejado ? [5, 4] : []);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); seg.push([a.x, a.y, b.x, b.y]); };
    const cor = d.cor || COR.linha, [a, b, c] = P, e = eixo;
    ctx.save(); ctx.beginPath(); ctx.rect(e.esquerda, e.topo, e.direita - e.esquerda, e.base - e.topo); ctx.clip();
    switch (d.tipo) {
      case 'tendencia': if (b) L(a, b); break;
      case 'raio': if (b) { const [p0, p1] = estender(a, b, e, false); L(p0, p1); } break;
      case 'estendida': if (b) { const [p0, p1] = estender(a, b, e, true); L(p0, p1); } break;
      case 'info': if (b) { L(a, b); const dp = b.p - a.p, n = Math.round(b.i - a.i);
        caixaTexto(ctx, sinal(dp, e.fmt) + ' (' + fmtPct(pct(a.p, b.p)) + ') · ' + Math.abs(n) + ' barras', b.x + 8, b.y, dp >= 0 ? COR.ganho : COR.perda); } break;
      case 'angulo': if (b) { L(a, b); L(a, { x: a.x + Math.max(40, Math.abs(b.x - a.x)), y: a.y }, 'rgba(95,214,255,.5)', 1, true);
        const ang = Math.atan2(a.y - b.y, b.x - a.x); ctx.strokeStyle = cor; ctx.beginPath(); ctx.arc(a.x, a.y, 28, -ang, 0, ang < 0); ctx.stroke();
        caixaTexto(ctx, (ang * 180 / Math.PI).toFixed(1).replace('.', ',') + '°', a.x + 34, a.y - 12 * Math.sign(ang || 1)); } break;
      case 'horizontal': L({ x: e.esquerda, y: a.y }, { x: e.direita, y: a.y }); caixaTexto(ctx, e.fmt(a.p), e.direita - 4, a.y - 11, cor, null, 'direita'); break;
      case 'raioH': L(a, { x: e.direita, y: a.y }); caixaTexto(ctx, e.fmt(a.p), e.direita - 4, a.y - 11, cor, null, 'direita'); break;
      case 'vertical': L({ x: a.x, y: e.topo }, { x: a.x, y: e.base }); caixaTexto(ctx, e.fmtT(a.t), a.x, e.base - 12, cor, null, 'centro'); break;
      case 'cruzada': L({ x: e.esquerda, y: a.y }, { x: e.direita, y: a.y }); L({ x: a.x, y: e.topo }, { x: a.x, y: e.base }); caixaTexto(ctx, e.fmt(a.p), e.direita - 4, a.y - 11, cor, null, 'direita'); break;
      case 'canal': if (b) { L(a, b); if (c) { const m = b.x !== a.x ? (b.y - a.y) / (b.x - a.x) : 0, off = c.y - (a.y + m * (c.x - a.x));
          const a2 = { x: a.x, y: a.y + off }, b2 = { x: b.x, y: b.y + off }; L(a2, b2); L({ x: a.x, y: a.y + off / 2 }, { x: b.x, y: b.y + off / 2 }, 'rgba(95,214,255,.5)', 1, true);
          ctx.fillStyle = 'rgba(95,214,255,.07)'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(b2.x, b2.y); ctx.lineTo(a2.x, a2.y); ctx.closePath(); ctx.fill(); } } break;
      case 'regressao': if (b) { const i0 = Math.max(0, Math.round(Math.min(a.i, b.i))), i1 = Math.min(e.cs.length - 1, Math.round(Math.max(a.i, b.i))); const n = i1 - i0 + 1;
        if (n >= 2) { let sx = 0, sy = 0, sxy = 0, sxx = 0; for (let i = i0; i <= i1; i++) { const x = i - i0, y = e.cs[i].c; sx += x; sy += y; sxy += x * y; sxx += x * x; }
          const k = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), q = (sy - k * sx) / n; let dv = 0; for (let i = i0; i <= i1; i++) dv += (e.cs[i].c - (q + k * (i - i0))) ** 2; dv = Math.sqrt(dv / n);
          const pt = (i, o) => ({ x: e.x(i), y: e.y(q + k * (i - i0) + o) });
          L(pt(i0, 0), pt(i1, 0), null, 1.5, true); L(pt(i0, 2 * dv), pt(i1, 2 * dv)); L(pt(i0, -2 * dv), pt(i1, -2 * dv));
          ctx.fillStyle = 'rgba(95,214,255,.06)'; const A = pt(i0, 2 * dv), B = pt(i1, 2 * dv), C = pt(i1, -2 * dv), D = pt(i0, -2 * dv); ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.lineTo(D.x, D.y); ctx.fill(); } } break;
      case 'pitchfork': if (b) { L(a, b, null, 1, true); if (c) { L(b, c); const m = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 }, dir = { x: m.x - a.x, y: m.y - a.y };
          const raio = (p0) => estender(p0, { x: p0.x + dir.x, y: p0.y + dir.y }, e, false); L(...raio(a)); L(...raio(b), 'rgba(95,214,255,.7)'); L(...raio(c), 'rgba(95,214,255,.7)'); } } break;
      case 'fibRet': if (b) { const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x, x0 + 40);
        FIB_RET.forEach((l, k) => { const p = b.p + (a.p - b.p) * l, y = e.y(p), cl = COR.fib[k % COR.fib.length];
          if (k) { const yp = e.y(b.p + (a.p - b.p) * FIB_RET[k - 1]); ctx.fillStyle = cl.length === 7 ? cl + '14' : cl; ctx.fillRect(x0, Math.min(y, yp), x1 - x0, Math.abs(y - yp)); }
          L({ x: x0, y }, { x: x1, y }, cl, 1); ctx.fillStyle = cl; ctx.font = '600 10.5px Manrope,sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText(String(l).replace('.', ',') + ' (' + e.fmt(p) + ')', x0 - 4, y + 5); });
        L(a, b, 'rgba(154,166,182,.6)', 1, true); } break;
      case 'fibExt': if (b) { L(a, b, 'rgba(154,166,182,.7)', 1, true); if (c) { L(b, c, 'rgba(154,166,182,.7)', 1, true); const x0 = c.x, x1 = Math.max(c.x + 60, b.x, c.x + (c.x - a.x) * .6);
          FIB_EXT.forEach((l, k) => { const p = c.p + (b.p - a.p) * l, y = e.y(p), cl = COR.fib[k % COR.fib.length]; L({ x: x0, y }, { x: x1, y }, cl, 1);
            ctx.fillStyle = cl; ctx.font = '600 10.5px Manrope,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(String(l).replace('.', ',') + ' (' + e.fmt(p) + ')', x1 + 4, y + 5); }); } } break;
      case 'fibTempo': if (b) { const di = (b.i - a.i) || 1; FIB_TEMPO.forEach((n, k) => { const x = e.x(a.i + di * n); if (x < e.esquerda - 2 || x > e.direita + 2) return; const cl = COR.fib[k % COR.fib.length];
          L({ x, y: e.topo }, { x, y: e.base }, cl, 1); ctx.fillStyle = cl; ctx.font = '600 10.5px Manrope,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(String(n), x + 3, e.topo + 4); }); L(a, b, 'rgba(154,166,182,.6)', 1, true); } break;
      case 'fibLeque': if (b) { FIB_LEQUE.forEach((l, k) => { const q = { x: b.x, y: a.y + (b.y - a.y) * l }, [, p1] = estender(a, q, e, false); L(a, p1, COR.fib[(k + 1) % COR.fib.length], 1);
          ctx.fillStyle = COR.fib[(k + 1) % COR.fib.length]; ctx.font = '600 10.5px Manrope,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(String(l).replace('.', ','), b.x + 4, q.y - 2); }); } break;
      case 'gannLeque': if (b) { GANN.forEach(([r1, r2], k) => { /* b marca o ângulo 1x1; r1 x r2 = tempo x preço */
          const alvo = r1 >= r2 ? { x: b.x, y: a.y + (b.y - a.y) * r2 / r1 } : { x: a.x + (b.x - a.x) * r1 / r2, y: b.y };
          const [, p1] = estender(a, alvo, e, false); L(a, p1, r1 === r2 ? cor : COR.fib[k % COR.fib.length], r1 === r2 ? 1.5 : 1);
          ctx.fillStyle = COR.fib[k % COR.fib.length]; ctx.font = '600 10px Manrope,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(r1 + 'x' + r2, alvo.x + 3, alvo.y); }); } break;
      case 'retangulo': if (b) { const r = [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)]; ctx.fillStyle = 'rgba(95,214,255,.09)'; ctx.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
        ret(r).forEach(s => L({ x: s[0], y: s[1] }, { x: s[2], y: s[3] })); } break;
      case 'elipse': if (b) { const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2;
        ctx.fillStyle = 'rgba(180,140,255,.1)'; ctx.strokeStyle = d.cor || '#b48cff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, 7); ctx.fill(); ctx.stroke();
        for (let k = 0; k < 24; k++) { const t0 = k / 24 * 2 * Math.PI, t1 = (k + 1) / 24 * 2 * Math.PI; seg.push([cx + rx * Math.cos(t0), cy + ry * Math.sin(t0), cx + rx * Math.cos(t1), cy + ry * Math.sin(t1)]); } } break;
      case 'triangulo': if (b) { const q = c || b; ctx.fillStyle = 'rgba(255,181,71,.1)'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(q.x, q.y); ctx.closePath(); ctx.fill();
        L(a, b, '#ffb547'); L(b, q, '#ffb547'); L(q, a, '#ffb547'); } break;
      case 'seta': if (b) { L(a, b, null, 2); const ang = Math.atan2(b.y - a.y, b.x - a.x); ctx.fillStyle = cor; ctx.beginPath(); ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - 12 * Math.cos(ang - .45), b.y - 12 * Math.sin(ang - .45)); ctx.lineTo(b.x - 12 * Math.cos(ang + .45), b.y - 12 * Math.sin(ang + .45)); ctx.closePath(); ctx.fill(); } break;
      case 'pincel': for (let k = 1; k < P.length; k++) L(P[k - 1], P[k], d.cor || '#ffe066', 2); break;
      case 'xabcd': case 'cabecaOmbros': case 'elliott': case 'abc': {
        if (d.tipo === 'xabcd' && P.length >= 3) { ctx.fillStyle = 'rgba(95,214,255,.08)'; ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y); ctx.lineTo(P[1].x, P[1].y); ctx.lineTo(P[2].x, P[2].y); ctx.closePath(); ctx.fill();
          if (P.length >= 5) { ctx.beginPath(); ctx.moveTo(P[2].x, P[2].y); ctx.lineTo(P[3].x, P[3].y); ctx.lineTo(P[4].x, P[4].y); ctx.closePath(); ctx.fill(); } }
        if (d.tipo === 'cabecaOmbros' && P.length >= 5) L(P[2], P[P.length >= 7 ? 4 : 4], 'rgba(255,181,71,.8)', 1, true);
        for (let k = 1; k < P.length; k++) L(P[k - 1], P[k]);
        P.forEach((q, k) => { const r = f.rotulos[k]; if (!r) return; const acima = k ? q.y <= P[k - 1].y : (P[1] ? q.y <= P[1].y : true); caixaTexto(ctx, r, q.x, q.y + (acima ? -14 : 14), cor, null, 'centro'); }); break; }
      case 'compra': case 'venda': if (b) { const x0 = a.x, x1 = Math.max(a.x + 80, b.x, c ? c.x : 0), alvo = b, stop = c || { x: b.x, y: a.y + (a.y - b.y) / 2, p: a.p - (b.p - a.p) / 2 };
        ctx.fillStyle = 'rgba(61,220,132,.16)'; ctx.fillRect(x0, Math.min(a.y, alvo.y), x1 - x0, Math.abs(alvo.y - a.y)); ctx.fillStyle = 'rgba(255,90,106,.16)'; ctx.fillRect(x0, Math.min(a.y, stop.y), x1 - x0, Math.abs(stop.y - a.y));
        L({ x: x0, y: a.y }, { x: x1, y: a.y }, '#e8ecf2', 1); L({ x: x0, y: alvo.y }, { x: x1, y: alvo.y }, COR.ganho, 1); L({ x: x0, y: stop.y }, { x: x1, y: stop.y }, COR.perda, 1);
        const g = Math.abs(alvo.p - a.p), r = Math.abs(stop.p - a.p);
        caixaTexto(ctx, 'Alvo ' + e.fmt(alvo.p) + ' (' + fmtPct(pct(a.p, alvo.p)) + ')', (x0 + x1) / 2, alvo.y + (alvo.y < a.y ? -11 : 11), '#04130a', COR.ganho, 'centro');
        caixaTexto(ctx, 'Stop ' + e.fmt(stop.p) + ' (' + fmtPct(pct(a.p, stop.p)) + ')', (x0 + x1) / 2, stop.y + (stop.y < a.y ? -11 : 11), '#1a0306', COR.perda, 'centro');
        caixaTexto(ctx, (d.tipo === 'compra' ? 'Compra' : 'Venda') + ' ' + e.fmt(a.p) + (r ? ' · R:R 1:' + (g / r).toFixed(2).replace('.', ',') : ''), (x0 + x1) / 2, a.y, '#e8ecf2', 'rgba(6,10,16,.9)', 'centro'); } break;
      case 'faixaPreco': case 'faixaData': case 'faixaDataPreco': if (b) { const up = b.p >= a.p, cl = up ? 'rgba(95,214,255,' : 'rgba(255,90,106,';
        const r = [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)]; ctx.fillStyle = cl + '.12)'; ctx.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, partes = [];
        if (d.tipo !== 'faixaData') { L({ x: mx, y: a.y }, { x: mx, y: b.y }, cl + '1)', 1.5); partes.push(sinal(b.p - a.p, e.fmt) + ' (' + fmtPct(pct(a.p, b.p)) + ')'); }
        if (d.tipo !== 'faixaPreco') { L({ x: a.x, y: my }, { x: b.x, y: my }, cl + '1)', 1.5); const n = Math.round(b.i - a.i); partes.push(n + ' barras'); }
        ret(r).forEach(s => seg.push(s)); caixaTexto(ctx, partes.join(' · '), mx, (up ? r[1] : r[3]) + (up ? -12 : 12), '#e8ecf2', 'rgba(6,10,16,.9)', 'centro'); } break;
      case 'texto': { const r = caixaTexto(ctx, d.txt || 'Texto', a.x, a.y, d.cor || COR.texto, 'rgba(6,10,16,.6)'); ret(r).forEach(s => seg.push(s)); seg.push([r[0], (r[1] + r[3]) / 2, r[2], (r[1] + r[3]) / 2]); break; }
      case 'rotuloPreco': { L(a, { x: a.x + 10, y: a.y - 14 }, cor, 1); const r = caixaTexto(ctx, e.fmt(a.p), a.x + 10, a.y - 14, '#00131c', cor); ret(r).forEach(s => seg.push(s)); break; }
      case 'setaCima': case 'setaBaixo': { const s = MARCADORES[d.tipo], k = tamMarcador(d), cl = s > 0 ? COR.ganho : COR.perda, R = (x, y) => giroPt(d, a, x * k, s * y * k);
        ctx.fillStyle = cl; ctx.beginPath(); [[0, 6], [-8, 18], [-3, 18], [-3, 28], [3, 28], [3, 18], [8, 18]].forEach(([x, y], i) => { const p = R(x, y); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); ctx.closePath(); ctx.fill();
        const bb = [R(-8, 6), R(8, 6), R(8, 28), R(-8, 28)], t0 = R(0, 6), t1 = R(0, 28); bb.forEach((p, i) => { const q = bb[(i + 1) % 4]; seg.push([p.x, p.y, q.x, q.y]); }); seg.push([t0.x, t0.y, t1.x, t1.y]);
        /* selecionado: alça quadrada no canto da diagonal (tamanho) e alça redonda depois do fim da seta (girar) */
        if (opc.selecionado) { const h = alcaTam(d, a), g = alcaGiro(d, a); ctx.strokeStyle = COR.linha; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(t1.x, t1.y); ctx.lineTo(g.x, g.y); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = '#04070b'; ctx.lineWidth = 1.5; ctx.fillRect(h.x - 4, h.y - 4, 8, 8); ctx.strokeRect(h.x - 4, h.y - 4, 8, 8);
          ctx.fillStyle = COR.linha; ctx.beginPath(); ctx.arc(g.x, g.y, 6, 0, 7); ctx.fill(); ctx.strokeStyle = '#04070b'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(g.x, g.y, 2.8, .5, 5.3); ctx.stroke(); } break; }
    }
    if (opc.selecionado) P.forEach(q => { ctx.fillStyle = '#04070b'; ctx.strokeStyle = COR.linha; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(q.x, q.y, 4.5, 0, 7); ctx.fill(); ctx.stroke(); });
    ctx.restore();
    return seg;
  }

  /**
   * Controle do mouse e do teclado para criar e editar desenhos sobre um canvas.
   * o = { eixo: () => eixo | null, lista: () => desenhos[], salvar: desenhos[] => void, redesenhar, ima: () => bool,
   *       travado: () => bool, oculto: () => bool, imantar: (i, p) => { i, p }, pedirTexto: (x, y, atual, cb) => void, aoMudarFerramenta }
   */
  function controlar(canvas, o) {
    let ferramenta = null, novo = null, sel = null, arr = null, segs = new Map(), seq = 0;
    const pos = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const ptEm = (q, exato) => { const e = o.eixo(); let i = e.i(q.x), p = e.p(q.y); if (!exato) { i = Math.round(i); if (o.ima && o.ima()) { const m = o.imantar(i, p, q.y); i = m.i; p = m.p; } } return { t: e.t(i), p }; };
    const dentro = q => { const e = o.eixo(); return e && q.x >= e.esquerda && q.x <= e.direita && q.y >= e.topo && q.y <= e.base; };
    function sobre(q) { if (o.oculto && o.oculto()) return null; const ls = o.lista();
      if (sel) { const d = ls.find(x => x.id === sel), e = o.eixo();
        if (d && e && MARCADORES[d.tipo] && !(o.oculto && o.oculto())) { const a = { x: e.x(e.idx(d.pts[0].t)), y: e.y(d.pts[0].p) }, h = alcaTam(d, a), g = alcaGiro(d, a);
          if (Math.hypot(q.x - g.x, q.y - g.y) <= 8) return { d, ponto: 'giro' }; if (Math.abs(q.x - h.x) <= 7 && Math.abs(q.y - h.y) <= 7) return { d, ponto: 'tam', a }; }
        if (d && e) for (let k = 0; k < d.pts.length; k++) { const x = e.x(e.idx(d.pts[k].t)), y = e.y(d.pts[k].p); if (Math.hypot(q.x - x, q.y - y) <= 7) return { d, ponto: k }; } }
      for (let k = ls.length - 1; k >= 0; k--) { const s = segs.get(ls[k].id) || []; if (s.some(sg => distSeg(q.x, q.y, sg) <= 6)) return { d: ls[k], ponto: -1 }; } return null; }
    function escolher(id) { ferramenta = id && POR_ID[id] ? id : null; novo = null; canvas.style.cursor = ferramenta ? 'crosshair' : ''; if (o.aoMudarFerramenta) o.aoMudarFerramenta(ferramenta); o.redesenhar(); }
    function terminar() { const d = novo; novo = null; const ls = o.lista().slice(); ls.push(d); o.salvar(ls); sel = d.id;
      if (d.tipo === 'texto') o.pedirTexto(d, () => o.redesenhar()); escolher(null); }
    const apertar = e => { if (e.button !== 0) return; const q = pos(e); if (!o.eixo() || !dentro(q)) return;
      if (ferramenta) { e.stopImmediatePropagation(); e.preventDefault(); const f = POR_ID[ferramenta], pt = ptEm(q, f.pontos === 0);
        if (f.pontos === 0) { novo = { id: 'd' + Date.now().toString(36) + (++seq), tipo: ferramenta, pts: [pt] }; arr = { pincel: true }; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} return; }
        if (!novo) { novo = { id: 'd' + Date.now().toString(36) + (++seq), tipo: ferramenta, pts: [pt, pt] }; if (f.pontos === 1) { novo.pts = [pt]; terminar(); } }
        else { novo.pts[novo.pts.length - 1] = pt; if (novo.pts.length >= f.pontos) terminar(); else novo.pts.push(pt); }
        o.redesenhar(); return; }
      const s = sobre(q); if (!s) { if (sel) { sel = null; o.redesenhar(); } return; }
      e.stopImmediatePropagation(); e.preventDefault(); sel = s.d.id;
      if (!(o.travado && o.travado())) { arr = { d: s.d, ponto: s.ponto, de: ptEm(q, true), orig: s.d.pts.map(p => ({ ...p })) }; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} }
      o.redesenhar(); };
    const mover = e => { const q = pos(e);
      if (arr && arr.pincel && novo) { novo.pts.push(ptEm(q, true)); o.redesenhar(); return; }
      if (novo) { novo.pts[novo.pts.length - 1] = ptEm(q, false); o.redesenhar(); return; }
      if (arr && arr.d) { const e2 = o.eixo(); if (!e2) return;
        if (arr.ponto === 'giro') { const a = { x: e2.x(e2.idx(arr.d.pts[0].t)), y: e2.y(arr.d.pts[0].p) }; let ang = Math.atan2(q.y - a.y, q.x - a.x) - MARCADORES[arr.d.tipo] * Math.PI / 2;
          if (e.shiftKey) ang = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12);/* Shift: de 15 em 15 graus */
          ang = Math.atan2(Math.sin(ang), Math.cos(ang)); arr.d.ang = Math.abs(ang) < 1e-3 ? 0 : Math.round(ang * 1000) / 1000; }
        else if (arr.ponto === 'tam') { const a = { x: e2.x(e2.idx(arr.d.pts[0].t)), y: e2.y(arr.d.pts[0].p) }; arr.d.tam = Math.round(Math.max(.6, Math.min(10, Math.hypot(q.x - a.x, q.y - a.y) / Math.hypot(8, 28))) * 100) / 100; }
        else if (arr.ponto >= 0) { arr.d.pts[arr.ponto] = ptEm(q, false); }
        else { const ag = ptEm(q, true), di = e2.idx(ag.t) - e2.idx(arr.de.t), dp = ag.p - arr.de.p, inteiro = Math.round(di);
          arr.d.pts = arr.orig.map(p => ({ t: e2.t(e2.idx(p.t) + inteiro), p: p.p + dp })); }
        o.redesenhar(); return; }
      if (ferramenta) { canvas.style.cursor = 'crosshair'; return; }
      const s = dentro(q) ? sobre(q) : null; if (s) canvas.style.cursor = s.ponto === 'giro' ? 'grab' : s.ponto === 'tam' ? (() => { const h = alcaTam(s.d, s.a); return cursorDir(h.x - s.a.x, h.y - s.a.y); })() : s.ponto >= 0 ? 'grab' : 'move'; };
    const soltar = () => { if (arr && arr.pincel && novo) { arr = null; if (novo.pts.length > 1) terminar(); else { novo = null; escolher(null); } return; }
      if (arr && arr.d) { arr = null; o.salvar(o.lista().slice()); } arr = null; };
    const duplo = e => { const q = pos(e), s = sobre(q); if (s && s.d.tipo === 'texto' && !(o.travado && o.travado())) { e.stopImmediatePropagation(); o.pedirTexto(s.d, () => { o.salvar(o.lista().slice()); }); } };
    const tecla = e => { const alvo = e.target, digitando = alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.isContentEditable); if (digitando) return;
      if (e.key === 'Escape' && (ferramenta || novo || sel)) { sel = null; escolher(null); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !(o.travado && o.travado())) { e.preventDefault(); o.salvar(o.lista().filter(d => d.id !== sel)); sel = null; o.redesenhar(); } };
    canvas.addEventListener('pointerdown', apertar, true); canvas.addEventListener('pointermove', mover, true); canvas.addEventListener('pointerup', soltar, true);
    canvas.addEventListener('dblclick', duplo, true); const jan = canvas.ownerDocument.defaultView; jan.addEventListener('keydown', tecla);
    return {
      escolher, ferramenta: () => ferramenta, ativo: () => !!(ferramenta || novo || arr), selecionado: () => sel,
      apagarSelecionado() { if (sel) { o.salvar(o.lista().filter(d => d.id !== sel)); sel = null; o.redesenhar(); } },
      desenhar(ctx, eixo) { segs = new Map(); if (!eixo) return; if (!(o.oculto && o.oculto())) o.lista().forEach(d => segs.set(d.id, desenharUm(ctx, d, eixo, { selecionado: d.id === sel })));
        if (novo) desenharUm(ctx, novo, eixo, { selecionado: true }); },
      desligar() { canvas.removeEventListener('pointerdown', apertar, true); canvas.removeEventListener('pointermove', mover, true); canvas.removeEventListener('pointerup', soltar, true); canvas.removeEventListener('dblclick', duplo, true); jan.removeEventListener('keydown', tecla); }
    };
  }

  raiz.HidraDesenhos = Object.freeze({ versao: '1.2.0', FERRAMENTAS, GRUPOS, porId: id => POR_ID[id] || null, desenharUm, controlar,
    niveis: Object.freeze({ FIB_RET, FIB_EXT, FIB_TEMPO, FIB_LEQUE, GANN }) });
})(typeof window !== 'undefined' ? window : globalThis);
