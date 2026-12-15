/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/*! Hydra Node · contrato do gráfico e das operações · v1.3.0 · licença MIT
 *
 * Base comum que todo agente usa para:
 *   1. entregar candles ao gráfico (contrato mínimo de dados + adaptadores de fonte);
 *   2. marcar a entrada, definir stop loss / stop gain e acompanhar o resultado (a "mesa");
 *   3. desenhar a posição de um jeito padrão sobre qualquer gráfico de candles (canvas 2D).
 *
 * Não depende de nada: roda no navegador (window.HidraGrafico) e no Node (require).
 * Agentes em outras linguagens (ex.: Python + MetaTrader5) falam com a base pelas MENSAGENS JSON
 * descritas em LEIA-ME.md; este arquivo é a referência de como elas são validadas.
 */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.HidraGrafico = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSAO = '1.3.0';
  const PROTOCOLO = 1;

  /* ------------------------------------------------------------------ erros */
  /** Todos os erros têm .codigo (estável, para programas) e mensagem em português (para pessoas). */
  function erro(codigo, msg, extra) { const e = new Error(msg); e.name = 'HidraErro'; e.codigo = codigo; if (extra) Object.assign(e, extra); return e; }
  const finito = Number.isFinite;

  /* ------------------------------------------------------- tempos gráficos */
  /** Minutos de cada tempo gráfico aceito. Meses e anos são aproximados (30 e 365 dias) só para espaçar o eixo. */
  const TEMPOS = Object.freeze({ '1m': 1, '5m': 5, '10m': 10, '15m': 15, '30m': 30, '1h': 60, '5h': 300, '1D': 1440, '1S': 10080, '1M': 43200, '3M': 129600, '1A': 525600 });
  function msDoTempo(tf) {
    const m = TEMPOS[tf];
    if (!m) throw erro('tempo_invalido', 'Tempo gráfico desconhecido: "' + tf + '". Use um destes: ' + Object.keys(TEMPOS).join(', ') + '.');
    return m * 60000;
  }

  /* ------------------------------------------------- 1. contrato de candles */
  /*
   * Candle (entrada MÍNIMA que qualquer fonte precisa entregar):
   *   { t, o, h, l, c, v? }
   *   t  = início do candle em milissegundos desde 1970 (UTC). Segundos também são aceitos e convertidos.
   *   o/h/l/c = abertura, máxima, mínima, fechamento (números).  v = volume (opcional, padrão 0).
   *
   * Também aceitamos, para facilitar a vida de quem vem de outras plataformas:
   *   - arrays  [t, o, h, l, c, v]            (formato da Binance, do MT5 exportado, de CSV)
   *   - objetos {time, open, high, low, close, volume} ou {data, abertura, maxima, minima, fechamento}
   *   - t como texto ISO ("2026-12-09T13:00:00Z") ou número em texto.
   * normalizarCandles devolve SEMPRE o formato curto, ordenado por t, sem repetidos.
   */
  const SINONIMOS = {
    t: ['t', 'time', 'timestamp', 'ts', 'data', 'date', 'datetime', 'opentime', 'open_time', 'hora'],
    o: ['o', 'open', 'abertura', 'abe'],
    h: ['h', 'high', 'max', 'maxima', 'máxima', 'alta'],
    l: ['l', 'low', 'min', 'minima', 'mínima', 'baixa'],
    c: ['c', 'close', 'fechamento', 'fech', 'ultimo', 'último'],
    v: ['v', 'volume', 'vol', 'tick_volume', 'real_volume', 'quantidade']
  };
  function numero(x) {
    if (typeof x === 'number') return x;
    if (typeof x === 'string') {
      const s = x.trim(); if (!s) return NaN;
      let n = Number(s); if (finito(n)) return n;
      n = Number(s.replace(/\./g, '').replace(',', '.')); /* "1.234,50" (padrão brasileiro) */
      return n;
    }
    return NaN;
  }
  function tempo(x) {
    if (x instanceof Date) return x.getTime();
    let n = numero(x);
    if (!finito(n) && typeof x === 'string') n = Date.parse(x);
    if (!finito(n)) return NaN;
    return Math.abs(n) < 1e11 ? n * 1000 : n; /* menos de 1e11 = veio em segundos */
  }
  function campo(obj, nome) {
    for (const k of SINONIMOS[nome]) if (obj[k] !== undefined) return obj[k];
    const chaves = Object.keys(obj);
    for (const k of chaves) if (SINONIMOS[nome].includes(k.toLowerCase())) return obj[k];
    return undefined;
  }
  function paraCandle(x) {
    if (Array.isArray(x)) return { t: tempo(x[0]), o: numero(x[1]), h: numero(x[2]), l: numero(x[3]), c: numero(x[4]), v: x.length > 5 ? numero(x[5]) : 0 };
    if (x && typeof x === 'object') { const v = campo(x, 'v'); return { t: tempo(campo(x, 't')), o: numero(campo(x, 'o')), h: numero(campo(x, 'h')), l: numero(campo(x, 'l')), c: numero(campo(x, 'c')), v: v === undefined ? 0 : numero(v) }; }
    return null;
  }

  /**
   * Valida e normaliza uma lista de candles.
   * @param {Array} lista
   * @param {{tf?:string}} [opc]  com tf, avisa se as velas estiverem mais próximas que o tempo gráfico.
   * @returns {{candles:Array<{t,o,h,l,c,v}>, erros:Array<{i,motivo}>, avisos:Array<{i,motivo}>}}
   * Candles com erro são DESCARTADOS (e listados em erros); avisos são corrigidos automaticamente.
   */
  function normalizarCandles(lista, opc) {
    if (!Array.isArray(lista)) throw erro('formato', 'A lista de candles precisa ser um array.');
    const erros = [], avisos = [], porT = new Map();
    lista.forEach((x, i) => {
      const c = paraCandle(x);
      if (!c) { erros.push({ i, motivo: 'formato não reconhecido' }); return; }
      if (!finito(c.t)) { erros.push({ i, motivo: 'tempo (t) inválido' }); return; }
      if (![c.o, c.h, c.l, c.c].every(finito)) { erros.push({ i, motivo: 'preço (o/h/l/c) não numérico' }); return; }
      const h = Math.max(c.o, c.h, c.l, c.c), l = Math.min(c.o, c.h, c.l, c.c);
      if (h !== c.h || l !== c.l) avisos.push({ i, motivo: 'máxima/mínima incoerentes com abertura/fechamento: corrigidas' });
      if (porT.has(c.t)) avisos.push({ i, motivo: 'tempo repetido: vale o último candle' });
      porT.set(c.t, { t: c.t, o: c.o, h, l, c: c.c, v: finito(c.v) && c.v > 0 ? c.v : 0 });
    });
    const candles = [...porT.values()].sort((a, b) => a.t - b.t);
    if (opc && opc.tf) {
      const ms = msDoTempo(opc.tf);
      for (let i = 1; i < candles.length; i++) if (candles[i].t - candles[i - 1].t < ms * 0.5) { avisos.push({ i, motivo: 'velas mais próximas que o tempo gráfico ' + opc.tf + ': confira o tf da fonte' }); break; }
    }
    return { candles, erros, avisos };
  }

  /** Lê CSV com cabeçalho (separador , ; ou tab detectado). Colunas por nome, como em normalizarCandles. */
  function lerCSV(texto, opc) {
    const linhas = String(texto).replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
    if (linhas.length < 2) throw erro('csv_vazio', 'O CSV precisa de cabeçalho e pelo menos uma linha.');
    const cab = linhas[0], sep = cab.includes('\t') ? '\t' : (cab.split(';').length > cab.split(',').length ? ';' : ',');
    const nomes = cab.split(sep).map(s => s.trim().replace(/^"|"$/g, '').replace(/^<|>$/g, '').toLowerCase());
    const objs = linhas.slice(1).map(l => { const v = l.split(sep).map(s => s.trim().replace(/^"|"$/g, '')); const o = {}; nomes.forEach((n, i) => { o[n] = v[i]; }); return o; });
    /* MT5 exporta <DATE> e <TIME> em colunas separadas */
    if (nomes.includes('date') && nomes.includes('time')) objs.forEach(o => { o.t = String(o.date).replace(/\./g, '-') + 'T' + o.time + (opc && opc.fuso ? opc.fuso : 'Z'); delete o.date; delete o.time; });
    return normalizarCandles(objs, opc);
  }

  /* ----------------------------------------------------------- 2. ativos */
  /*
   * Ativo: o que a base precisa saber para transformar pontos em dinheiro.
   *   simbolo    "WIN$", "PETR4", "BTCUSDT"…
   *   tick       menor variação de preço (WIN = 5 pontos; PETR4 = 0,01; BTCUSDT = 0,01)
   *   valorTick  quanto 1 tick vale, em moeda, para 1 unidade de quantidade (WIN = R$ 1,00 por contrato)
   *   moeda      "BRL", "USD", "USDT"… (só para exibir)
   *   unidade    nome da quantidade: "contratos", "ações", "unidades"
   *   passoQtd   menor fração de quantidade (contratos = 1; cripto = 0,00001)
   */
  /** Casas decimais de um número, inclusive quando o JavaScript o escreve como 1e-8. */
  function casasDe(v) { const m = /^\d*(?:\.(\d+))?(?:e([-+]?\d+))?$/.exec(String(v)) || []; return (m[1] || '').length - Number(m[2] || 0); }
  function definirAtivo(a) {
    if (!a || typeof a.simbolo !== 'string' || !a.simbolo.trim()) throw erro('ativo_simbolo', 'O ativo precisa de "simbolo" (texto).');
    const tick = numero(a.tick), valorTick = numero(a.valorTick);
    if (!(tick > 0)) throw erro('ativo_tick', 'O ativo ' + a.simbolo + ' precisa de "tick" maior que zero.');
    if (!(valorTick > 0)) throw erro('ativo_valor_tick', 'O ativo ' + a.simbolo + ' precisa de "valorTick" maior que zero.');
    const casas = Math.max(0, Math.min(12, finito(a.casas) ? Math.round(a.casas) : casasDe(tick)));
    return Object.freeze({ simbolo: a.simbolo.trim(), tick, valorTick, moeda: a.moeda || 'BRL', unidade: a.unidade || 'unidades', passoQtd: numero(a.passoQtd) > 0 ? numero(a.passoQtd) : 1, casas, nome: a.nome || a.simbolo });
  }
  /** Arredonda um preço para o tick do ativo, sem resíduo de ponto flutuante. */
  function noTick(preco, ativo) { const v = Math.round(preco / ativo.tick) * ativo.tick; return Number(v.toFixed(ativo.casas)); }

  /* ------------------------------------------------- 3. fontes de candles */
  /*
   * Fonte (adaptador): qualquer origem de dados vira uma fonte com esta forma.
   *   id         texto único ("mt5", "binance", "csv:meuarquivo")
   *   nome       para exibir
   *   ativo(simbolo)                          -> Ativo (ou Promise)
   *   historico(simbolo, tf, {n, ate?})       -> Promise<candles>   n = quantos, ate = até este t (ms)
   *   assinar?(simbolo, tf, aoCandle)         -> função para cancelar
   *        aoCandle(candle): mesmo t do último = atualização do candle atual; t maior = candle novo.
   * definirFonte embrulha a fonte para que TUDO o que sair dela passe por normalizarCandles.
   */
  function definirFonte(f) {
    if (!f || typeof f.id !== 'string' || !f.id) throw erro('fonte_id', 'A fonte precisa de "id".');
    if (typeof f.historico !== 'function') throw erro('fonte_historico', 'A fonte "' + f.id + '" precisa da função historico(simbolo, tf, {n}).');
    if (typeof f.ativo !== 'function') throw erro('fonte_ativo', 'A fonte "' + f.id + '" precisa da função ativo(simbolo).');
    const fonte = {
      id: f.id, nome: f.nome || f.id,
      async ativo(simbolo) { return definirAtivo(await f.ativo(simbolo)); },
      async historico(simbolo, tf, opc) {
        msDoTempo(tf);
        const bruto = await f.historico(simbolo, tf, Object.assign({ n: 300 }, opc));
        const r = normalizarCandles(bruto || [], { tf });
        if (r.erros.length && typeof console !== 'undefined') console.warn('[Hydra Node] fonte ' + f.id + ' · ' + simbolo + ' ' + tf + ': ' + r.erros.length + ' candle(s) descartado(s)', r.erros.slice(0, 5));
        return r.candles;
      },
      assinar: typeof f.assinar === 'function' ? function (simbolo, tf, aoCandle) {
        msDoTempo(tf);
        const cancelar = f.assinar(simbolo, tf, x => { const r = normalizarCandles([x]); if (r.candles.length) aoCandle(r.candles[0]); });
        return typeof cancelar === 'function' ? cancelar : () => {};
      } : null
    };
    return Object.freeze(fonte);
  }
  const FONTES = new Map();
  function registrarFonte(f) { const x = definirFonte(f); FONTES.set(x.id, x); return x; }
  function fonte(id) { const f = FONTES.get(id); if (!f) throw erro('fonte_desconhecida', 'Nenhuma fonte registrada com id "' + id + '".'); return f; }
  function fontes() { return [...FONTES.values()]; }
  /** Fonte pronta para dados fixos (lista, JSON, CSV já lido). */
  function fonteDeLista(o) {
    const at = definirAtivo(o.ativo), porTf = o.candles && !Array.isArray(o.candles) ? o.candles : { [o.tf]: o.candles || [] };
    return definirFonte({ id: o.id || 'lista:' + at.simbolo, nome: o.nome || at.simbolo, ativo: () => at,
      historico: (s, tf, opc) => { const cs = normalizarCandles(porTf[tf] || []).candles.filter(c => !opc.ate || c.t <= opc.ate); return cs.slice(-opc.n); } });
  }

  /** Custo simulado, em % por lado (entrada e saída). É o mesmo na conta simulada e no backtest. */
  const CUSTO_PCT = 0.05;
  /** Valor em dinheiro de uma posição naquele preço, e o custo simulado de entrar e sair nela. */
  function nocional(preco, qtd, ativo) { return preco / ativo.tick * ativo.valorTick * qtd; }
  function custoDe(p, saida, pct) { return (nocional(p.entrada.preco, p.qtd, p.ativo) + nocional(saida, p.qtd, p.ativo)) * (pct == null ? CUSTO_PCT : pct) / 100; }

  /* --------------------------------------------- 4. posições e resultado */
  const LADOS = { compra: 1, venda: -1 };
  let seq = 0;
  /** Valor em moeda de um movimento de preço, para a quantidade da posição. Arredondado a centavos. */
  /** Dinheiro arredondado: centavos a partir de 1; abaixo disso, 8 casas, para não sumir em par cotado em BTC ou em preço minúsculo. */
  function dinheiro(v) { return Math.abs(v) >= 1 ? Math.round(v * 100) / 100 : Number(v.toFixed(8)); }
  function valorDe(ativo, pontos, qtd) { return dinheiro(pontos / ativo.tick * ativo.valorTick * qtd); }

  /**
   * Abre uma posição (marca a entrada). Não envia ordem a corretora nenhuma: isto é a representação
   * que a base desenha e acompanha. O agente que envia ordens de verdade publica aqui o que fez.
   * @param {{agente:{k,nome,cor?,retrato?}, ativo:Object, lado:'compra'|'venda', qtd:number,
   *          entrada:{preco:number,t:number}, stopLoss?:number, stopGain?:number, id?:string, simulada?:boolean, fonte?:string}} o
   */
  function abrirPosicao(o) {
    if (!o || !o.agente || !o.agente.k) throw erro('posicao_agente', 'Informe o agente dono da posição ({k, nome}).');
    const ativo = o.ativo && Object.isFrozen(o.ativo) ? o.ativo : definirAtivo(o.ativo);
    const dir = LADOS[o.lado];
    if (!dir) throw erro('posicao_lado', 'Lado deve ser "compra" ou "venda".');
    const qtd = numero(o.qtd);
    if (!(qtd > 0)) throw erro('posicao_qtd', 'Quantidade deve ser maior que zero.');
    const passos = qtd / ativo.passoQtd;
    if (Math.abs(passos - Math.round(passos)) > 1e-6) throw erro('posicao_qtd', 'Quantidade ' + qtd + ' não é múltipla de ' + ativo.passoQtd + ' ' + ativo.unidade + '.');
    if (!o.entrada || !finito(numero(o.entrada.preco)) || !finito(tempo(o.entrada.t))) throw erro('posicao_entrada', 'A entrada precisa de preco e t (ms).');
    if (noTick(numero(o.entrada.preco), ativo) === 0) throw erro('posicao_entrada', 'O preço de entrada de ' + ativo.simbolo + ' fica em zero com o tick ' + ativo.tick + '.');
    const ouvintes = new Set(); let visto = null; /* início do último candle recebido */
    const p = {
      id: o.id || ('pos-' + Date.now().toString(36) + '-' + (++seq)),
      agente: { k: o.agente.k, nome: o.agente.nome || o.agente.k, cor: o.agente.cor || '#5fd6ff', retrato: o.agente.retrato || null },
      ativo, fonte: o.fonte || null, lado: o.lado, dir, qtd, simulada: o.simulada !== false,
      entrada: { preco: noTick(numero(o.entrada.preco), ativo), t: tempo(o.entrada.t) },
      stopLoss: null, stopGain: null, stopDesde: { stop_loss: null, stop_gain: null }, estado: 'aberta', saida: null, ultimo: null, eventos: []
    };
    const avisar = tipo => { ouvintes.forEach(fn => { try { fn(p, tipo); } catch (e) { if (typeof console !== 'undefined') console.error(e); } }); };
    const reg = (tipo, d) => { p.eventos.push(Object.assign({ tipo, em: Date.now() }, d)); avisar(tipo); };
    const referencia = () => (p.ultimo != null ? p.ultimo : p.entrada.preco);
    const exigeAberta = () => { if (p.estado !== 'aberta') throw erro('posicao_encerrada', 'A posição ' + p.id + ' já foi encerrada.'); };

    /**
     * Confere um stop SEM aplicar (usado também enquanto a pessoa arrasta a linha).
     * Stop loss: compra exige preço ABAIXO do preço atual; venda, ACIMA. Stop gain: o contrário.
     * Pode passar da entrada (ex.: subir o stop loss para garantir lucro), desde que fique do lado certo do preço atual.
     * Devolve null se está certo, ou o erro (com .codigo) se não está.
     */
    p.validarStop = function (tipo, preco) {
      if (tipo !== 'stop_loss' && tipo !== 'stop_gain') return erro('stop_tipo', 'Tipo de stop deve ser "stop_loss" ou "stop_gain".');
      if (p.estado !== 'aberta') return erro('posicao_encerrada', 'A posição ' + p.id + ' já foi encerrada.');
      if (preco == null) return null;
      const v = noTick(numero(preco), ativo), ref = referencia(), nome = tipo === 'stop_loss' ? 'stop loss' : 'stop gain';
      if (!finito(v)) return erro('stop_invalido', 'O ' + nome + ' precisa ser um número.');
      if (v <= 0) return erro('stop_invalido', 'O ' + nome + ' precisa ser maior que zero.');
      const abaixo = (tipo === 'stop_loss') === (dir > 0);
      if (abaixo ? v >= ref : v <= ref) return erro('stop_lado', 'Numa ' + p.lado + ', o ' + nome + ' fica ' + (abaixo ? 'abaixo' : 'acima') + ' do preço atual (' + formatarPreco(ref, ativo) + ').', { preco: v, referencia: ref });
      return null;
    };
    /**
     * Define ou remove (null) um stop. origem: 'agente' (padrão) ou 'usuario'; fica registrada no evento, com o valor anterior.
     * t: hora da mudança (ms). Sem ela, vale o último candle recebido. O stop novo não olha preços anteriores a essa hora.
     */
    p.definirStop = function (tipo, preco, origem, t) {
      exigeAberta();
      const e = p.validarStop(tipo, preco); if (e) throw e;
      const v = preco == null ? null : noTick(numero(preco), ativo), campo = tipo === 'stop_loss' ? 'stopLoss' : 'stopGain', antes = p[campo];
      p[campo] = v; p.stopDesde[tipo] = finito(tempo(t)) ? tempo(t) : visto; reg(tipo, { preco: v, antes, origem: origem || 'agente' }); return p;
    };
    p.definirStopLoss = function (preco, origem, t) { return p.definirStop('stop_loss', preco, origem, t); };
    p.definirStopGain = function (preco, origem, t) { return p.definirStop('stop_gain', preco, origem, t); };
    /** Resultado se a posição saísse no preço dado. */
    p.resultadoEm = function (preco) { const pontos = (numero(preco) - p.entrada.preco) * dir; return { pontos: Number(pontos.toFixed(ativo.casas)), ticks: Math.round(pontos / ativo.tick), valor: valorDe(ativo, pontos, qtd) }; };
    /** Quanto perde no stop loss e quanto ganha no stop gain (null se o stop não existe). */
    p.risco = function () {
      const perda = p.stopLoss == null ? null : p.resultadoEm(p.stopLoss).valor, ganho = p.stopGain == null ? null : p.resultadoEm(p.stopGain).valor;
      return { perda, ganho, retornoPorRisco: perda && ganho != null ? Math.round(ganho / Math.abs(perda) * 100) / 100 : null };
    };
    /** Resultado agora: na saída, se encerrada; senão no último preço conhecido. */
    p.resultadoAtual = function () { return p.resultadoEm(p.saida ? p.saida.preco : referencia()); };
    p.encerrar = function (preco, t, motivo, origem) {
      exigeAberta();
      const v = noTick(numero(preco), ativo);
      if (!finito(v)) throw erro('saida_invalida', 'Preço de saída inválido.');
      p.estado = 'encerrada'; p.ultimo = v;
      p.saida = { preco: v, t: finito(tempo(t)) ? tempo(t) : Date.now(), motivo: motivo || 'manual', origem: origem || 'agente', resultado: p.resultadoEm(v) };
      reg('saida', p.saida); return p;
    };
    /**
     * Passa um candle pela posição: atualiza o preço e executa stop loss / stop gain se forem tocados.
     * No candle da entrada, a máxima e a mínima podem ser de antes dela: se "ms" for informado, conta só o preço atual; sem ele, o candle é ignorado.
     * Se stop loss e stop gain forem tocados no mesmo candle, vale o stop loss (hipótese conservadora).
     * Com gap (abertura além do stop), a saída é na abertura do candle.
     * No candle em que o stop foi mudado conta só o preço atual (fechamento): a máxima e a mínima podem ser de antes.
     * ms: duração do candle, se conhecida; com ela, candles que terminaram antes da mudança não disparam o stop novo.
     */
    p.atualizar = function (bruto, ms) {
      if (p.estado !== 'aberta' || !bruto) return p;
      const c = normalizarCandles([bruto]).candles[0]; /* aceita qualquer formato do contrato (t em s ou ms, arrays…) */
      if (!c) return p;
      if (c.t > p.entrada.t || (ms && c.t + ms > p.entrada.t)) {
        /* preço da saída se o stop foi tocado, ou null. d > 0: dispara quando o preço cai até ele */
        const toca = (stop, desde, d) => {
          if (stop == null) return null;
          const de = Math.max(p.entrada.t, desde == null ? 0 : desde);
          if (c.t <= de) return (ms && c.t + ms <= de) || (c.c - stop) * d > 0 ? null : { preco: c.c, t: ms ? Math.max(de, Math.min(Date.now(), c.t + ms)) : de };
          if (d > 0 ? c.l > stop : c.h < stop) return null;
          return { preco: (c.o - stop) * d < 0 ? c.o : stop, t: c.t };
        };
        const sl = toca(p.stopLoss, p.stopDesde.stop_loss, dir), sg = toca(p.stopGain, p.stopDesde.stop_gain, -dir);
        if (sl) return p.encerrar(sl.preco, sl.t, sg ? 'stop_loss (stop gain no mesmo candle)' : 'stop_loss');
        if (sg) return p.encerrar(sg.preco, sg.t, 'stop_gain');
      }
      visto = c.t;
      if (c.t + (ms || 1) > p.entrada.t) { p.ultimo = c.c; avisar('preco'); }
      return p;
    };
    p.aoMudar = function (fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); };
    p.paraJSON = function () { const { agente, ativo: a, fonte: f, lado, qtd: q, simulada, entrada, stopLoss, stopGain, estado, saida, ultimo, id } = p; return { v: PROTOCOLO, id, agente: { k: agente.k, nome: agente.nome, cor: agente.cor }, ativo: Object.assign({}, a), fonte: f, lado, qtd: q, simulada, entrada, stopLoss, stopGain, estado, saida, ultimo }; };

    if (o.stopLoss != null) p.definirStopLoss(o.stopLoss);
    if (o.stopGain != null) p.definirStopGain(o.stopGain);
    p.eventos.unshift({ tipo: 'entrada', em: Date.now(), preco: p.entrada.preco, t: p.entrada.t });
    return p;
  }

  /* ---------------------------------------------------- 5. mesa (protocolo) */
  /*
   * A mesa guarda as posições de todos os agentes e entende as MENSAGENS do protocolo (v = 1):
   *   {v:1, tipo:'abrir',     agente:'trade', simbolo:'WIN$', lado:'compra', qtd:5, preco:124145, t:..., stopLoss?:..., stopGain?:..., id?:...,
   *        fonte?:'mt5', espec?:{simbolo,tick,valorTick,...}, dono?:{nome,cor}}   a base grava os três: a posição se refaz sem depender de quem está instalado
   *   {v:1, tipo:'stop_loss', id:'...', preco:123800, t?:...}      (preco null remove; t = hora da mudança)
   *   {v:1, tipo:'stop_gain', id:'...', preco:128500}
   *   {v:1, tipo:'encerrar',  id:'...', preco:127000, t?:..., motivo?:'...'}
   * Em stop_loss, stop_gain e encerrar, origem:'usuario' marca que foi a pessoa (arrastando a linha no gráfico)
   * e não o agente; sem origem, vale 'agente'. O agente dono da posição recebe a mudança e deve respeitá-la.
   * Qualquer agente, em qualquer linguagem, só precisa produzir esses JSON.
   * @param {{ativo:(simbolo,msg)=>Ativo, agente:(k,msg)=>{k,nome,cor,retrato?}}} ctx  como a base resolve símbolos e agentes
   */
  function criarMesa(ctx) {
    const pos = new Map(), ouvintes = new Set();
    const avisar = (p, tipo) => ouvintes.forEach(fn => { try { fn(p, tipo); } catch (e) { if (typeof console !== 'undefined') console.error(e); } });
    const pega = id => { const p = pos.get(id); if (!p) throw erro('posicao_desconhecida', 'Nenhuma posição com id "' + id + '".'); return p; };
    const mesa = {
      processar(msg) {
        if (!msg || typeof msg !== 'object') throw erro('mensagem', 'Mensagem precisa ser um objeto JSON.');
        if (msg.v != null && msg.v !== PROTOCOLO) throw erro('protocolo', 'Versão de protocolo ' + msg.v + ' não suportada (esta base fala a ' + PROTOCOLO + ').');
        switch (msg.tipo) {
          case 'abrir': {
            if (msg.id && pos.has(msg.id)) throw erro('posicao_repetida', 'Já existe posição com id "' + msg.id + '".');
            const ag = ctx.agente(msg.agente, msg); if (!ag) throw erro('agente_desconhecido', 'Agente "' + msg.agente + '" não está instalado.');
            const at = ctx.ativo(msg.simbolo, msg); if (!at) throw erro('ativo_desconhecido', 'Símbolo "' + msg.simbolo + '" sem especificação de ativo.');
            const p = abrirPosicao({ id: msg.id, agente: ag, ativo: at, lado: msg.lado, qtd: msg.qtd, entrada: { preco: msg.preco, t: msg.t != null ? msg.t : Date.now() }, stopLoss: msg.stopLoss, stopGain: msg.stopGain, simulada: msg.simulada, fonte: msg.fonte });
            pos.set(p.id, p); p.aoMudar(avisar); avisar(p, 'entrada'); return p;
          }
          case 'stop_loss': return pega(msg.id).definirStopLoss(msg.preco, msg.origem, msg.t);
          case 'stop_gain': return pega(msg.id).definirStopGain(msg.preco, msg.origem, msg.t);
          case 'encerrar': return pega(msg.id).encerrar(msg.preco, msg.t, msg.motivo || 'manual', msg.origem);
          default: throw erro('mensagem_tipo', 'Tipo de mensagem desconhecido: "' + msg.tipo + '".');
        }
      },
      /** Leva um candle novo/atualizado a todas as posições abertas daquele símbolo. */
      candle(simbolo, c) { pos.forEach(p => { if (p.ativo.simbolo === simbolo) p.atualizar(c); }); },
      posicao: id => pos.get(id) || null,
      posicoes: filtro => [...pos.values()].filter(p => !filtro || ((!filtro.simbolo || p.ativo.simbolo === filtro.simbolo) && (!filtro.fonte || p.fonte === filtro.fonte) && (!filtro.agente || p.agente.k === filtro.agente) && (!filtro.estado || p.estado === filtro.estado))),
      aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
    };
    return mesa;
  }

  /* ------------------------------------------------------------ formatos */
  const SIMBOLO_MOEDA = { BRL: 'R$', USD: 'US$', EUR: '€', USDT: 'USDT', USDC: 'USDC', BTC: '₿' };
  function formatarValor(v, moeda, opc) {
    const s = SIMBOLO_MOEDA[moeda] || moeda || '', x = Math.abs(v), abs = x.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: x > 0 && x < 0.01 ? 8 : 2 });
    const sinal = opc && opc.semSinal ? '' : v > 0 ? '+' : v < 0 ? '−' : '';
    return sinal + s + ' ' + abs;
  }
  function formatarPreco(p, ativo) { return Number(p).toLocaleString('pt-BR', { minimumFractionDigits: ativo.casas, maximumFractionDigits: ativo.casas }); }

  /* ---------------------------------------------------- 6. desenho padrão */
  /*
   * desenharPosicao(ctx, posicao, eixo, opc) desenha sobre um gráfico já desenhado, no padrão das plataformas
   * de mercado (TradingView, MetaTrader 5, Profit), mais o diferencial do Hydra Node (o rosto do agente na entrada):
   *   - linha tracejada da entrada até a borda direita, com o RESULTADO ATUAL na etiqueta da ponta;
   *   - linhas tracejadas do stop gain (verde) e do stop loss (vermelha), com o VALOR que se ganha/perde na ponta;
   *   - faixas suaves de ganho e de perda entre a entrada e cada stop (como a ferramenta de posição do TradingView);
   *   - o retrato do agente (foto do rosto do avatar) em cima do candle da entrada;
   *   - os preços das linhas no eixo de preços e, se encerrada, a marca da saída.
   * Com a posição aberta, cada etiqueta tem um × (stop: remover; entrada: encerrar) e as linhas podem ser
   * arrastadas — veja controlarPosicao(), que usa o "mapa" que esta função devolve.
   * eixo: { x(t)->px | -Infinity (antes da tela) | Infinity (depois), y(preco)->px,
   *         esquerda, direita, topo, base, eixoX, eixoLarg }      (px CSS)
   * opc:  { retrato: imagem já carregada ou null, fonte?: 'Manrope,sans-serif',
   *         previa?: {id, tipo, preco, valida, msg}  (linha sendo arrastada; vem de controlarPosicao().previa()),
   *         foco?: {id, tipo, acao}  (o que está sob o mouse), faixas?: true, editavel?: true,
   *         encerrada?: 'historico' (padrão: só retrato pequeno, pontilhado até a saída e resultado) | 'completa' }
   * Devolve o mapa: { id, aberta, linhas: { entrada|stop_gain|stop_loss: {y, x0, x1, preco, etiqueta:{x,y,w,h}, fechar:{x,y,w,h}|null} } }
   */
  const COR = { gain: '#38e05a', loss: '#ff3448', entrada: '#f4f7fb', textoEscuro: '#071018', invalido: '#8b95a5' };
  /* posição encerrada: sem linhas horizontais, faixas ou etiquetas de stop. Fica só o retrato pequeno e apagado
     na entrada, uma linha pontilhada até a saída, o ponto da saída e o resultado final ao lado dele. */
  function desenharHistorico(ctx, p, eixo, opc, xe, xf, presa, fam) {
    const s = p.saida; if (!s) return;
    const ye = eixo.y(p.entrada.preco), ys = eixo.y(s.preco), dentro = y => y >= eixo.topo - 1 && y <= eixo.base + 1;
    const ok = s.resultado.valor >= 0, cor = ok ? COR.gain : COR.loss;
    ctx.save();
    if (dentro(ye) || dentro(ys)) {
      ctx.strokeStyle = ok ? 'rgba(56,224,90,.55)' : 'rgba(255,52,72,.55)'; ctx.lineWidth = 1.2; ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(xe, ye); ctx.lineTo(xf, ys); ctx.stroke(); ctx.setLineDash([]);
    }
    if (dentro(ys)) {
      ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(xf, ys, 4.5, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.font = '700 11.5px ' + fam; ctx.textBaseline = 'middle';
      const txt = formatarValor(s.resultado.valor, p.ativo.moeda), w = Math.ceil(ctx.measureText(txt).width) + 12, h = 18;
      let x0 = xf + 8; if (x0 + w > eixo.direita - 2) x0 = xf - 8 - w;
      const y0 = Math.max(eixo.topo, Math.min(eixo.base - h, Math.round(ys - h / 2)));
      ctx.fillStyle = 'rgba(6,10,16,.82)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, w, h, 9) : ctx.rect(x0, y0, w, h); ctx.fill();
      ctx.strokeStyle = cor; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = cor; ctx.textAlign = 'left'; ctx.fillText(txt, x0 + 6, y0 + h / 2 + 0.5);
    }
    if (dentro(ye)) {
      const R = 11, cx = presa ? eixo.esquerda + R + 6 : xe, cy = ye;
      ctx.globalAlpha = .8;
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.closePath(); ctx.clip(); ctx.fillStyle = '#0d1522'; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      const img = opc.retrato;
      if (img && (img.naturalWidth || img.width)) { const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.max(2 * R / iw, 2 * R / ih); ctx.drawImage(img, cx - iw * k / 2, cy - ih * k / 2, iw * k, ih * k); }
      else { ctx.fillStyle = p.agente.cor; ctx.font = '700 11px Cinzel,serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((p.agente.nome || '?')[0].toUpperCase(), cx, cy + 1); }
      ctx.restore();
      ctx.lineWidth = 1.5; ctx.strokeStyle = p.agente.cor; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  function desenharPosicao(ctx, p, eixo, opc) {
    opc = opc || {};
    const fam = opc.fonte || 'Manrope,sans-serif', a = p.ativo, aberta = p.estado === 'aberta', editavel = aberta && opc.editavel !== false;
    const mapa = { id: p.id, aberta: editavel, linhas: {} };
    let xe = eixo.x(p.entrada.t);
    if (xe === Infinity || xe > eixo.direita) return mapa; /* a entrada está depois do trecho visível */
    const presa = !(xe >= eixo.esquerda); if (presa) xe = eixo.esquerda;
    let xf = eixo.direita;
    if (p.saida) { const xs = eixo.x(p.saida.t); if (xs === -Infinity || xs < eixo.esquerda) return mapa; if (finito(xs)) xf = Math.min(eixo.direita, xs); }
    /* encerrada: vira histórico discreto (como as marcas de execução do TradingView); opc.encerrada:'completa' desenha tudo */
    if (!aberta && opc.encerrada !== 'completa') { desenharHistorico(ctx, p, eixo, opc, xe, xf, presa, fam); return mapa; }
    const Y = v => Math.round(eixo.y(v)) + 0.5, dentro = y => y >= eixo.topo - 1 && y <= eixo.base + 1, limita = y => Math.max(eixo.topo, Math.min(eixo.base, y));
    const pv =opc.previa && opc.previa.id === p.id && editavel ? opc.previa : null;
    const fo = opc.foco && opc.foco.id === p.id && editavel ? opc.foco : null;
    /* valores mostrados: durante o arrasto, o stop arrastado vale a prévia */
    const sg = pv && pv.tipo === 'stop_gain' ? pv.preco : p.stopGain, sl = pv && pv.tipo === 'stop_loss' ? pv.preco : p.stopLoss;
    const val = v => p.resultadoEm(v).valor, ganho = sg != null ? val(sg) : null, perda = sl != null ? val(sl) : null;
    const rr = ganho != null && perda != null && perda < 0 ? Math.round(ganho / -perda * 100) / 100 : null;
    ctx.save();
    /* faixas de ganho e perda entre a entrada e cada stop */
    if (opc.faixas !== false) {
      const ye = eixo.y(p.entrada.preco), faixa = (v, cor) => { if (v == null) return; const y1 = limita(Math.min(ye, eixo.y(v))), y2 = limita(Math.max(ye, eixo.y(v))); if (y2 - y1 < 1) return; ctx.fillStyle = cor; ctx.fillRect(xe, y1, xf - xe, y2 - y1); };
      faixa(sg, aberta ? 'rgba(56,224,90,.07)' : 'rgba(56,224,90,.04)'); faixa(sl, aberta ? 'rgba(255,52,72,.07)' : 'rgba(255,52,72,.04)');
    }
    const linha = (preco, cor, larg, traco) => { const y = Y(preco); if (!dentro(y)) return null; ctx.strokeStyle = cor; ctx.lineWidth = larg; ctx.setLineDash(traco || []); ctx.beginPath(); ctx.moveTo(xe, y); ctx.lineTo(xf, y); ctx.stroke(); ctx.setLineDash([]); return y; };
    /* durante o arrasto: onde o stop estava, bem apagado */
    if (pv) { const orig = pv.tipo === 'stop_gain' ? p.stopGain : p.stopLoss; if (orig != null) linha(orig, pv.tipo === 'stop_gain' ? 'rgba(56,224,90,.3)' : 'rgba(255,52,72,.3)', 1, [3, 5]); }
    const grosso = t => (fo && fo.tipo === t && fo.acao !== 'fechar') || (pv && pv.tipo === t) ? 2.4 : 1.6;
    const corStop = (t, cor) => pv && pv.tipo === t && !pv.valida ? COR.invalido : cor;
    const ySG = sg != null ? linha(sg, corStop('stop_gain', COR.gain), grosso('stop_gain'), [7, 5]) : null;
    const ySL = sl != null ? linha(sl, corStop('stop_loss', COR.loss), grosso('stop_loss'), [7, 5]) : null;
    const yE = linha(p.entrada.preco, fo && fo.tipo === 'entrada' && fo.acao !== 'fechar' ? 'rgba(244,247,251,.95)' : 'rgba(244,247,251,.75)', fo && fo.tipo === 'entrada' ? 1.8 : 1.2, [6, 5]);
    const atual = p.resultadoAtual(), etiquetas = [];
    const txtStop = (t, v) => { if (pv && pv.tipo === t) { if (!pv.valida) return pv.msgCurta || 'lado errado do preço'; return formatarValor(v, a.moeda) + (rr != null ? '  ·  1:' + rr.toLocaleString('pt-BR') : ''); } return formatarValor(v, a.moeda); };
    if (ySG != null) etiquetas.push({ tipo: 'stop_gain', y: ySG, txt: txtStop('stop_gain', ganho), fundo: corStop('stop_gain', COR.gain), cor: COR.textoEscuro, preco: sg });
    if (yE != null) etiquetas.push({ tipo: 'entrada', y: yE, txt: formatarValor(atual.valor, a.moeda), fundo: COR.entrada, cor: atual.valor > 0 ? '#0b7a2c' : atual.valor < 0 ? '#b3122a' : COR.textoEscuro, preco: p.entrada.preco, entrada: true });
    if (ySL != null) etiquetas.push({ tipo: 'stop_loss', y: ySL, txt: txtStop('stop_loss', perda), fundo: corStop('stop_loss', COR.loss), cor: pv && pv.tipo === 'stop_loss' && !pv.valida ? COR.textoEscuro : '#fff', preco: sl });
    /* etiquetas na ponta direita das linhas, empurradas para não se sobreporem */
    ctx.font = '800 13px ' + fam;
    const alt = 22, gap = 3, xLarg = editavel ? 20 : 0;
    const ord = etiquetas.slice().sort((m, n) => m.y - n.y);
    ord.forEach((e, i) => { e.yy = e.y; if (i && e.yy - ord[i - 1].yy < alt + gap) e.yy = ord[i - 1].yy + alt + gap; });
    for (let i = ord.length - 2; i >= 0; i--) if (ord[i + 1].yy > eixo.base - alt / 2 && ord[i + 1].yy - ord[i].yy < alt + gap) ord[i].yy = ord[i + 1].yy - alt - gap;
    ord.forEach(e => {
      const w = Math.ceil(ctx.measureText(e.txt).width) + 18 + xLarg, x0 = xf - w - 6, y0 = Math.round(e.yy - alt / 2);
      const realce = fo && fo.tipo === e.tipo;
      ctx.fillStyle = e.fundo; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, w, alt, 3) : ctx.rect(x0, y0, w, alt); ctx.fill();
      if (realce) { ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.5; ctx.stroke(); }
      if (e.yy !== e.y) { ctx.strokeStyle = e.fundo; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0 + w, e.y); ctx.lineTo(x0 + w, e.yy); ctx.stroke(); }
      ctx.fillStyle = e.cor; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(e.txt, x0 + 9, y0 + alt / 2 + 0.5);
      let fechar = null;
      if (xLarg) { /* × : remove o stop ou encerra a posição */
        const fx = x0 + w - xLarg, sobre = realce && fo.acao === 'fechar';
        ctx.fillStyle = sobre ? 'rgba(0,0,0,.28)' : 'rgba(0,0,0,.12)'; ctx.fillRect(fx, y0, xLarg, alt);
        ctx.strokeStyle = e.cor; ctx.lineWidth = sobre ? 2 : 1.5; const c = fx + xLarg / 2, m = y0 + alt / 2;
        ctx.beginPath(); ctx.moveTo(c - 3.5, m - 3.5); ctx.lineTo(c + 3.5, m + 3.5); ctx.moveTo(c + 3.5, m - 3.5); ctx.lineTo(c - 3.5, m + 3.5); ctx.stroke();
        fechar = { x: fx, y: y0, w: xLarg, h: alt };
      }
      mapa.linhas[e.tipo] = { y: e.y, x0: xe, x1: xf, preco: e.preco, etiqueta: { x: x0, y: y0, w, h: alt }, fechar };
      /* preço no eixo */
      if (eixo.eixoLarg) { ctx.font = '800 11px ' + fam; ctx.fillStyle = e.entrada ? 'rgba(244,247,251,.92)' : e.fundo; ctx.fillRect(eixo.eixoX + 2, e.y - 10, eixo.eixoLarg - 4, 20); ctx.fillStyle = e.entrada || e.fundo !== COR.loss ? COR.textoEscuro : '#fff'; ctx.fillText(formatarPreco(e.preco, a), eixo.eixoX + 8, e.y + 0.5); ctx.font = '800 13px ' + fam; }
    });
    /* saída (se encerrada): marca no fim da linha da entrada */
    if (p.saida && finito(eixo.x(p.saida.t))) { const ys = Y(p.saida.preco); if (dentro(ys)) { ctx.fillStyle = p.saida.resultado.valor >= 0 ? COR.gain : COR.loss; ctx.beginPath(); ctx.arc(xf, ys, 5, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); } }
    /* retrato do agente sobre o candle da entrada (preso à esquerda se a entrada saiu da tela) */
    if (yE != null) {
      const R = 19, cx = presa ? eixo.esquerda + R + 8 : xe, cy = yE;
      ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, 7); ctx.fillStyle = 'rgba(5,9,14,.55)'; ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.closePath(); ctx.clip();
      ctx.fillStyle = '#0d1522'; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      const img = opc.retrato;
      if (img && (img.naturalWidth || img.width)) { const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.max(2 * R / iw, 2 * R / ih); ctx.drawImage(img, cx - iw * k / 2, cy - ih * k / 2, iw * k, ih * k); }
      else { ctx.fillStyle = p.agente.cor; ctx.font = '700 17px Cinzel,serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((p.agente.nome || '?')[0].toUpperCase(), cx, cy + 1); }
      ctx.restore();
      ctx.lineWidth = 2.5; ctx.strokeStyle = p.agente.cor; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(cx, cy, R + 3, 0, 7); ctx.stroke();
      if (presa) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.moveTo(cx - R - 7, cy); ctx.lineTo(cx - R - 3, cy - 4); ctx.lineTo(cx - R - 3, cy + 4); ctx.fill(); }
      if (mapa.linhas.entrada) mapa.linhas.entrada.retrato = { x: cx - R, y: cy - R, w: 2 * R, h: 2 * R };
    }
    ctx.restore();
    return mapa;
  }

  /* --------------------------------------------- 7. mexer na posição pelo gráfico */
  /*
   * controlarPosicao(canvas, opc) liga o mouse/toque ao gráfico, como nas plataformas de mercado:
   *   - arrastar a linha (ou a etiqueta) do stop gain / stop loss move o stop, em passos de tick;
   *   - arrastar a linha da entrada para cima ou para baixo CRIA (ou move) o stop daquele lado:
   *     numa compra, para cima é stop gain e para baixo é stop loss; numa venda, o contrário (como no MetaTrader 5);
   *   - durante o arrasto a etiqueta mostra quanto se ganha/perde e o risco:retorno; se o preço estiver
   *     do lado errado do preço atual, a linha fica cinza e nada é aplicado ao soltar;
   *   - × na etiqueta do stop remove o stop; × na etiqueta da entrada pede para encerrar a posição;
   *   - Esc cancela o arrasto.
   * Os eventos são ouvidos na fase de captura: quando o clique é numa linha, o gráfico não faz pan.
   * opc: {
   *   mapa(): o último mapa devolvido por desenharPosicao (ou null),
   *   posicao(): a posição desenhada (ou null),
   *   precoEm(yCss): preço na altura y do canvas,
   *   aplicar(posicao, tipo, preco|null): muda o stop (ex.: mesa.processar({tipo, id, preco, origem:'usuario'})),
   *   encerrar?(posicao): encerrar a posição (pergunte antes à pessoa),
   *   redesenhar(): redesenha o gráfico,
   *   aoErro?(erro): mostra a mensagem do erro,
   *   aoArrastar?(ligado): avisa início/fim do arrasto (ex.: para travar a escala de preços)
   * }
   * Devolve { previa(), foco(), arrastando(), cancelar(), desligar() } — passe previa() e foco() a desenharPosicao.
   */
  function controlarPosicao(canvas, o) {
    let foco = null, arr = null, previa = null;
    const DICA = { stop_gain: 'Arraste para mover o stop gain', stop_loss: 'Arraste para mover o stop loss', entrada: 'Arraste para cima ou para baixo para criar um stop', fechar_entrada: 'Encerrar a posição', fechar_stop: 'Remover este stop' };
    const ponto = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const em = (q, b) => !!b && q.x >= b.x && q.x <= b.x + b.w && q.y >= b.y && q.y <= b.y + b.h;
    const curta = e => e.codigo === 'stop_lado' ? 'lado errado do preço atual' : e.message;
    function alvo(q) {
      const m = o.mapa(), p = o.posicao();
      if (!m || !m.aberta || !p || p.id !== m.id || p.estado !== 'aberta') return null;
      for (const t of ['stop_gain', 'stop_loss', 'entrada']) { const l = m.linhas[t]; if (l && em(q, l.fechar)) return { p, tipo: t, acao: 'fechar' }; }
      let melhor = null;
      for (const t of ['stop_gain', 'stop_loss', 'entrada']) {
        const l = m.linhas[t]; if (!l) continue;
        const naEtiqueta = em(q, l.etiqueta) || em(q, l.retrato), naLinha = q.x >= l.x0 - 6 && q.x <= l.x1 && Math.abs(q.y - l.y) <= 6;
        if (naEtiqueta || naLinha) { const d = naEtiqueta ? -1 : Math.abs(q.y - l.y); if (!melhor || d < melhor.d) melhor = { p, tipo: t, acao: 'arrastar', d }; }
      }
      return melhor;
    }
    function mudarFoco(a) {
      const nf = a ? { id: a.p.id, tipo: a.tipo, acao: a.acao } : null;
      canvas.style.cursor = a ? (a.acao === 'fechar' ? 'pointer' : 'ns-resize') : '';
      canvas.title = a ? (a.acao === 'fechar' ? DICA[a.tipo === 'entrada' ? 'fechar_entrada' : 'fechar_stop'] : DICA[a.tipo]) : '';
      if (JSON.stringify(nf) !== JSON.stringify(foco)) { foco = nf; o.redesenhar(); }
    }
    function mover(e) {
      const q = ponto(e);
      if (!arr) { mudarFoco(alvo(q)); return; }
      e.stopImmediatePropagation(); e.preventDefault();
      const p = arr.p, preco = noTick(o.precoEm(q.y), p.ativo);
      let tipo = arr.tipo;
      if (tipo === 'entrada') {
        if (Math.abs(q.y - arr.y0) < 4) { if (previa) { previa = null; o.redesenhar(); } return; }
        tipo = (preco > p.entrada.preco) === (p.dir > 0) ? 'stop_gain' : 'stop_loss';
      }
      const er = p.validarStop(tipo, preco);
      previa = { id: p.id, tipo, preco, valida: !er, msg: er ? er.message : '', msgCurta: er ? curta(er) : '' };
      o.redesenhar();
    }
    function apertar(e) {
      if (e.button !== 0) return;
      const a = alvo(ponto(e)); if (!a) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (a.acao === 'fechar') {
        try { if (a.tipo === 'entrada') { if (o.encerrar) o.encerrar(a.p); } else o.aplicar(a.p, a.tipo, null); } catch (x) { if (o.aoErro) o.aoErro(x); }
        foco = null; o.redesenhar(); return;
      }
      arr = { p: a.p, tipo: a.tipo, y0: ponto(e).y }; previa = null;
      try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* sem captura: segue funcionando dentro do canvas */ }
      if (o.aoArrastar) o.aoArrastar(true);
    }
    function terminar(aplicar) {
      if (!arr) return;
      const pv = previa, p = arr.p; arr = null; previa = null;
      if (o.aoArrastar) o.aoArrastar(false);
      if (aplicar && pv) {
        if (pv.valida) { try { o.aplicar(p, pv.tipo, pv.preco); } catch (x) { if (o.aoErro) o.aoErro(x); } }
        else if (o.aoErro) o.aoErro(erro('stop_lado', pv.msg));
      }
      o.redesenhar();
    }
    const soltar = e => { if (!arr) return; e.stopImmediatePropagation(); terminar(true); };
    const cancelarPorEvento = () => terminar(false);
    const tecla = e => { if (arr && e.key === 'Escape') { e.preventDefault(); terminar(false); } };
    const sair = () => { if (!arr && foco) mudarFoco(null); };
    canvas.addEventListener('pointerdown', apertar, true);
    canvas.addEventListener('pointermove', mover, true);
    canvas.addEventListener('pointerup', soltar, true);
    canvas.addEventListener('pointercancel', cancelarPorEvento, true);
    canvas.addEventListener('pointerleave', sair);
    const janela = canvas.ownerDocument && canvas.ownerDocument.defaultView; if (janela) janela.addEventListener('keydown', tecla);
    return {
      previa: () => previa, foco: () => foco, arrastando: () => !!arr,
      cancelar: () => terminar(false),
      desligar() {
        canvas.removeEventListener('pointerdown', apertar, true); canvas.removeEventListener('pointermove', mover, true);
        canvas.removeEventListener('pointerup', soltar, true); canvas.removeEventListener('pointercancel', cancelarPorEvento, true);
        canvas.removeEventListener('pointerleave', sair); if (janela) janela.removeEventListener('keydown', tecla);
      }
    };
  }

  return Object.freeze({
    VERSAO, PROTOCOLO, TEMPOS, msDoTempo,
    normalizarCandles, lerCSV,
    definirAtivo, noTick,
    definirFonte, registrarFonte, fonte, fontes, fonteDeLista,
    abrirPosicao, criarMesa, CUSTO_PCT, nocional, custoDe, dinheiro,
    formatarValor, formatarPreco, desenharPosicao, controlarPosicao
  });
});
