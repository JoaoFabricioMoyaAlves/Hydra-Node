/*! Hidra · contrato do gráfico e das operações · v1.0.0 · licença MIT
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
  const VERSAO = '1.0.0';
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
  function definirAtivo(a) {
    if (!a || typeof a.simbolo !== 'string' || !a.simbolo.trim()) throw erro('ativo_simbolo', 'O ativo precisa de "simbolo" (texto).');
    const tick = numero(a.tick), valorTick = numero(a.valorTick);
    if (!(tick > 0)) throw erro('ativo_tick', 'O ativo ' + a.simbolo + ' precisa de "tick" maior que zero.');
    if (!(valorTick > 0)) throw erro('ativo_valor_tick', 'O ativo ' + a.simbolo + ' precisa de "valorTick" maior que zero.');
    const casas = finito(a.casas) ? a.casas : Math.max(0, Math.min(8, (String(tick).split('.')[1] || '').length));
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
        if (r.erros.length && typeof console !== 'undefined') console.warn('[Hidra] fonte ' + f.id + ' · ' + simbolo + ' ' + tf + ': ' + r.erros.length + ' candle(s) descartado(s)', r.erros.slice(0, 5));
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

  /* --------------------------------------------- 4. posições e resultado */
  const LADOS = { compra: 1, venda: -1 };
  let seq = 0;
  /** Valor em moeda de um movimento de preço, para a quantidade da posição. Arredondado a centavos. */
  function valorDe(ativo, pontos, qtd) { return Math.round(pontos / ativo.tick * ativo.valorTick * qtd * 100) / 100; }

  /**
   * Abre uma posição (marca a entrada). Não envia ordem a corretora nenhuma: isto é a representação
   * que a base desenha e acompanha. O agente que envia ordens de verdade publica aqui o que fez.
   * @param {{agente:{k,nome,cor?,retrato?}, ativo:Object, lado:'compra'|'venda', qtd:number,
   *          entrada:{preco:number,t:number}, stopLoss?:number, stopGain?:number, id?:string, simulada?:boolean}} o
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
    const ouvintes = new Set();
    const p = {
      id: o.id || ('pos-' + Date.now().toString(36) + '-' + (++seq)),
      agente: { k: o.agente.k, nome: o.agente.nome || o.agente.k, cor: o.agente.cor || '#5fd6ff', retrato: o.agente.retrato || null },
      ativo, lado: o.lado, dir, qtd, simulada: o.simulada !== false,
      entrada: { preco: noTick(numero(o.entrada.preco), ativo), t: tempo(o.entrada.t) },
      stopLoss: null, stopGain: null, estado: 'aberta', saida: null, ultimo: null, eventos: []
    };
    const avisar = tipo => { ouvintes.forEach(fn => { try { fn(p, tipo); } catch (e) { if (typeof console !== 'undefined') console.error(e); } }); };
    const reg = (tipo, d) => { p.eventos.push(Object.assign({ tipo, em: Date.now() }, d)); avisar(tipo); };
    const referencia = () => (p.ultimo != null ? p.ultimo : p.entrada.preco);
    const exigeAberta = () => { if (p.estado !== 'aberta') throw erro('posicao_encerrada', 'A posição ' + p.id + ' já foi encerrada.'); };

    /** Stop loss: compra exige preço ABAIXO do preço atual; venda, ACIMA. null remove o stop. */
    p.definirStopLoss = function (preco) {
      exigeAberta();
      if (preco == null) { p.stopLoss = null; reg('stop_loss', { preco: null }); return p; }
      const v = noTick(numero(preco), ativo), ref = referencia();
      if (!finito(v)) throw erro('stop_invalido', 'Stop loss precisa ser um número.');
      if ((v - ref) * dir >= 0) throw erro('stop_lado', 'Numa ' + p.lado + ', o stop loss fica ' + (dir > 0 ? 'abaixo' : 'acima') + ' do preço atual (' + ref + ').', { preco: v, referencia: ref });
      p.stopLoss = v; reg('stop_loss', { preco: v }); return p;
    };
    /** Stop gain (alvo): compra exige preço ACIMA do preço atual; venda, ABAIXO. null remove. */
    p.definirStopGain = function (preco) {
      exigeAberta();
      if (preco == null) { p.stopGain = null; reg('stop_gain', { preco: null }); return p; }
      const v = noTick(numero(preco), ativo), ref = referencia();
      if (!finito(v)) throw erro('stop_invalido', 'Stop gain precisa ser um número.');
      if ((v - ref) * dir <= 0) throw erro('stop_lado', 'Numa ' + p.lado + ', o stop gain fica ' + (dir > 0 ? 'acima' : 'abaixo') + ' do preço atual (' + ref + ').', { preco: v, referencia: ref });
      p.stopGain = v; reg('stop_gain', { preco: v }); return p;
    };
    /** Resultado se a posição saísse no preço dado. */
    p.resultadoEm = function (preco) { const pontos = (numero(preco) - p.entrada.preco) * dir; return { pontos: Number(pontos.toFixed(ativo.casas)), ticks: Math.round(pontos / ativo.tick), valor: valorDe(ativo, pontos, qtd) }; };
    /** Quanto perde no stop loss e quanto ganha no stop gain (null se o stop não existe). */
    p.risco = function () {
      const perda = p.stopLoss == null ? null : p.resultadoEm(p.stopLoss).valor, ganho = p.stopGain == null ? null : p.resultadoEm(p.stopGain).valor;
      return { perda, ganho, retornoPorRisco: perda && ganho != null ? Math.round(ganho / Math.abs(perda) * 100) / 100 : null };
    };
    /** Resultado agora: na saída, se encerrada; senão no último preço conhecido. */
    p.resultadoAtual = function () { return p.resultadoEm(p.saida ? p.saida.preco : referencia()); };
    p.encerrar = function (preco, t, motivo) {
      exigeAberta();
      const v = noTick(numero(preco), ativo);
      if (!finito(v)) throw erro('saida_invalida', 'Preço de saída inválido.');
      p.estado = 'encerrada'; p.ultimo = v;
      p.saida = { preco: v, t: finito(tempo(t)) ? tempo(t) : Date.now(), motivo: motivo || 'manual', resultado: p.resultadoEm(v) };
      reg('saida', p.saida); return p;
    };
    /**
     * Passa um candle pela posição: atualiza o preço e executa stop loss / stop gain se forem tocados.
     * O candle onde a entrada aconteceu é ignorado para stops (não dá para saber a ordem dentro dele).
     * Se stop loss e stop gain forem tocados no mesmo candle, vale o stop loss (hipótese conservadora).
     * Com gap (abertura além do stop), a saída é na abertura do candle.
     */
    p.atualizar = function (bruto) {
      if (p.estado !== 'aberta' || !bruto) return p;
      const c = normalizarCandles([bruto]).candles[0]; /* aceita qualquer formato do contrato (t em s ou ms, arrays…) */
      if (!c) return p;
      if (c.t > p.entrada.t) {
        const tocouSL = p.stopLoss != null && (dir > 0 ? c.l <= p.stopLoss : c.h >= p.stopLoss);
        const tocouSG = p.stopGain != null && (dir > 0 ? c.h >= p.stopGain : c.l <= p.stopGain);
        if (tocouSL) { const gap = (c.o - p.stopLoss) * dir < 0; return p.encerrar(gap ? c.o : p.stopLoss, c.t, tocouSG ? 'stop_loss (stop gain no mesmo candle)' : 'stop_loss'); }
        if (tocouSG) { const gap = (c.o - p.stopGain) * dir > 0; return p.encerrar(gap ? c.o : p.stopGain, c.t, 'stop_gain'); }
      }
      if (c.t >= p.entrada.t) { p.ultimo = c.c; avisar('preco'); }
      return p;
    };
    p.aoMudar = function (fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); };
    p.paraJSON = function () { const { agente, ativo: a, lado, qtd: q, simulada, entrada, stopLoss, stopGain, estado, saida, ultimo, id } = p; return { v: PROTOCOLO, id, agente: { k: agente.k, nome: agente.nome, cor: agente.cor }, ativo: Object.assign({}, a), lado, qtd: q, simulada, entrada, stopLoss, stopGain, estado, saida, ultimo }; };

    if (o.stopLoss != null) p.definirStopLoss(o.stopLoss);
    if (o.stopGain != null) p.definirStopGain(o.stopGain);
    p.eventos.unshift({ tipo: 'entrada', em: Date.now(), preco: p.entrada.preco, t: p.entrada.t });
    return p;
  }

  /* ---------------------------------------------------- 5. mesa (protocolo) */
  /*
   * A mesa guarda as posições de todos os agentes e entende as MENSAGENS do protocolo (v = 1):
   *   {v:1, tipo:'abrir',     agente:'trade', simbolo:'WIN$', lado:'compra', qtd:5, preco:124145, t:..., stopLoss?:..., stopGain?:..., id?:...}
   *   {v:1, tipo:'stop_loss', id:'...', preco:123800}      (preco null remove)
   *   {v:1, tipo:'stop_gain', id:'...', preco:128500}
   *   {v:1, tipo:'encerrar',  id:'...', preco:127000, t?:...}
   * Qualquer agente, em qualquer linguagem, só precisa produzir esses JSON.
   * @param {{ativo:(simbolo)=>Ativo, agente:(k)=>{k,nome,cor,retrato?}}} ctx  como a base resolve símbolos e agentes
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
            const ag = ctx.agente(msg.agente); if (!ag) throw erro('agente_desconhecido', 'Agente "' + msg.agente + '" não está instalado.');
            const at = ctx.ativo(msg.simbolo); if (!at) throw erro('ativo_desconhecido', 'Símbolo "' + msg.simbolo + '" sem especificação de ativo.');
            const p = abrirPosicao({ id: msg.id, agente: ag, ativo: at, lado: msg.lado, qtd: msg.qtd, entrada: { preco: msg.preco, t: msg.t != null ? msg.t : Date.now() }, stopLoss: msg.stopLoss, stopGain: msg.stopGain, simulada: msg.simulada });
            pos.set(p.id, p); p.aoMudar(avisar); avisar(p, 'entrada'); return p;
          }
          case 'stop_loss': return pega(msg.id).definirStopLoss(msg.preco);
          case 'stop_gain': return pega(msg.id).definirStopGain(msg.preco);
          case 'encerrar': return pega(msg.id).encerrar(msg.preco, msg.t, msg.motivo || 'manual');
          default: throw erro('mensagem_tipo', 'Tipo de mensagem desconhecido: "' + msg.tipo + '".');
        }
      },
      /** Leva um candle novo/atualizado a todas as posições abertas daquele símbolo. */
      candle(simbolo, c) { pos.forEach(p => { if (p.ativo.simbolo === simbolo) p.atualizar(c); }); },
      posicao: id => pos.get(id) || null,
      posicoes: filtro => [...pos.values()].filter(p => !filtro || ((!filtro.simbolo || p.ativo.simbolo === filtro.simbolo) && (!filtro.agente || p.agente.k === filtro.agente) && (!filtro.estado || p.estado === filtro.estado))),
      aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
    };
    return mesa;
  }

  /* ------------------------------------------------------------ formatos */
  const SIMBOLO_MOEDA = { BRL: 'R$', USD: 'US$', EUR: '€', USDT: 'USDT', USDC: 'USDC', BTC: '₿' };
  function formatarValor(v, moeda, opc) {
    const s = SIMBOLO_MOEDA[moeda] || moeda || '', abs = Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const sinal = opc && opc.semSinal ? '' : v > 0 ? '+' : v < 0 ? '−' : '';
    return sinal + s + ' ' + abs;
  }
  function formatarPreco(p, ativo) { return Number(p).toLocaleString('pt-BR', { minimumFractionDigits: ativo.casas, maximumFractionDigits: ativo.casas }); }

  /* ---------------------------------------------------- 6. desenho padrão */
  /*
   * desenharPosicao(ctx, posicao, eixo, opc) desenha sobre um gráfico já desenhado:
   *   - linha tracejada branca da entrada até a borda direita, com o RESULTADO ATUAL na ponta;
   *   - linha tracejada verde do stop gain e vermelha do stop loss, com o VALOR que se ganha/perde na ponta;
   *   - o retrato do agente (foto do rosto do avatar) em cima do candle da entrada;
   *   - os preços das três linhas no eixo de preços.
   * eixo: { x(t)->px | -Infinity (antes da tela) | Infinity (depois), y(preco)->px,
   *         esquerda, direita, topo, base, eixoX, eixoLarg }      (px CSS)
   * opc:  { retrato: imagem já carregada ou null, fonte?: 'Manrope,sans-serif' }
   */
  const COR = { gain: '#38e05a', loss: '#ff3448', entrada: '#f4f7fb', textoEscuro: '#071018' };
  function desenharPosicao(ctx, p, eixo, opc) {
    opc = opc || {};
    const fam = opc.fonte || 'Manrope,sans-serif', a = p.ativo;
    let xe = eixo.x(p.entrada.t);
    if (xe === Infinity || xe > eixo.direita) return; /* a entrada está depois do trecho visível */
    const presa = !(xe >= eixo.esquerda); if (presa) xe = eixo.esquerda;
    let xf = eixo.direita;
    if (p.saida) { const xs = eixo.x(p.saida.t); if (xs === -Infinity || xs < eixo.esquerda) return; if (finito(xs)) xf = Math.min(eixo.direita, xs); }
    const Y = v => Math.round(eixo.y(v)) + 0.5, dentro = y => y >= eixo.topo - 1 && y <= eixo.base + 1;
    ctx.save();
    const linha = (preco, cor, larg, traco) => { const y = Y(preco); if (!dentro(y)) return null; ctx.strokeStyle = cor; ctx.lineWidth = larg; ctx.setLineDash(traco || []); ctx.beginPath(); ctx.moveTo(xe, y); ctx.lineTo(xf, y); ctx.stroke(); ctx.setLineDash([]); return y; };
    const r = p.risco(), atual = p.resultadoAtual();
    const etiquetas = [];
    const ySG = p.stopGain != null ? linha(p.stopGain, COR.gain, 1.6, [7, 5]) : null;
    const ySL = p.stopLoss != null ? linha(p.stopLoss, COR.loss, 1.6, [7, 5]) : null;
    const yE = linha(p.entrada.preco, 'rgba(244,247,251,.75)', 1.2, [6, 5]);
    if (ySG != null) etiquetas.push({ y: ySG, txt: formatarValor(r.ganho, a.moeda), fundo: COR.gain, cor: COR.textoEscuro, preco: p.stopGain });
    if (yE != null) etiquetas.push({ y: yE, txt: formatarValor(atual.valor, a.moeda), fundo: COR.entrada, cor: atual.valor > 0 ? '#0b7a2c' : atual.valor < 0 ? '#b3122a' : COR.textoEscuro, preco: p.entrada.preco, entrada: true });
    if (ySL != null) etiquetas.push({ y: ySL, txt: formatarValor(r.perda, a.moeda), fundo: COR.loss, cor: '#fff', preco: p.stopLoss });
    /* etiquetas na ponta direita das linhas, empurradas para não se sobreporem */
    ctx.font = '800 13px ' + fam;
    const alt = 22, gap = 3;
    const ord = etiquetas.slice().sort((m, n) => m.y - n.y);
    ord.forEach((e, i) => { e.yy = e.y; if (i && e.yy - ord[i - 1].yy < alt + gap) e.yy = ord[i - 1].yy + alt + gap; });
    for (let i = ord.length - 2; i >= 0; i--) if (ord[i + 1].yy > eixo.base - alt / 2 && ord[i + 1].yy - ord[i].yy < alt + gap) ord[i].yy = ord[i + 1].yy - alt - gap;
    ord.forEach(e => {
      const w = Math.ceil(ctx.measureText(e.txt).width) + 18, x0 = xf - w - 6, y0 = Math.round(e.yy - alt / 2);
      ctx.fillStyle = e.fundo; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, w, alt, 3) : ctx.rect(x0, y0, w, alt); ctx.fill();
      if (e.yy !== e.y) { ctx.strokeStyle = e.fundo; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0 + w, e.y); ctx.lineTo(x0 + w, e.yy); ctx.stroke(); }
      ctx.fillStyle = e.cor; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(e.txt, x0 + 9, y0 + alt / 2 + 0.5);
      /* preço no eixo */
      if (eixo.eixoLarg) { ctx.font = '800 11px ' + fam; ctx.fillStyle = e.entrada ? 'rgba(244,247,251,.92)' : e.fundo; ctx.fillRect(eixo.eixoX + 2, e.y - 10, eixo.eixoLarg - 4, 20); ctx.fillStyle = e.entrada || e.fundo === COR.gain ? COR.textoEscuro : '#fff'; ctx.fillText(formatarPreco(e.preco, a), eixo.eixoX + 8, e.y + 0.5); ctx.font = '800 13px ' + fam; }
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
    }
    ctx.restore();
  }

  return Object.freeze({
    VERSAO, PROTOCOLO, TEMPOS, msDoTempo,
    normalizarCandles, lerCSV,
    definirAtivo, noTick,
    definirFonte, registrarFonte, fonte, fontes, fonteDeLista,
    abrirPosicao, criarMesa,
    formatarValor, formatarPreco, desenharPosicao
  });
});
