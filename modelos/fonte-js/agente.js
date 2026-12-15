/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Modelo de agente que fornece cotações. Guia: docs/criar-agente.md */
const DIA = 864e5, SERIES = { USDBRL: 1, EURBRL: 21619 }; /* número de cada série no Banco Central */
const EURO = { simbolo: 'EURBRL', nome: 'Euro (venda)', tick: 0.0001, valorTick: 0.0001, moeda: 'BRL', unidade: 'euros', passoQtd: 1 };

/* dd/mm/aaaa, como o site pede e responde */
const escrever = t => new Date(t).toISOString().slice(0, 10).split('-').reverse().join('/');
const ler = s => { const [d, m, a] = s.split('/').map(Number); return Date.UTC(a, m - 1, d); };

/* A base chama isto quando precisa de preço. Devolva os últimos n candles, do mais antigo para o mais novo, com t no INÍCIO
   do candle, em milissegundos UTC. Sem dado, lance um erro: nunca invente preço. */
hidra.fonte(async ({ simbolo, tf, n }) => {
  if (!SERIES[simbolo] || tf !== '1D') throw new Error('O Banco Central só tem ' + Object.keys(SERIES).join(' e ') + ', no tempo 1D.');
  const agora = Date.now(), de = agora - Math.min(3600, n * 1.6 + 10) * DIA; /* folga para fins de semana e feriados; o site aceita até 10 anos */
  const l = await hidra.json('https://api.bcb.gov.br/dados/serie/bcdata.sgs.' + SERIES[simbolo] + '/dados?formato=json&dataInicial=' + escrever(de) + '&dataFinal=' + escrever(agora));
  /* o site dá um preço por dia: a abertura de cada candle é o fechamento do dia anterior */
  return l.map((x, i) => { const c = Number(x.valor), o = i ? Number(l[i - 1].valor) : c; return { t: ler(x.data), o, h: Math.max(o, c), l: Math.min(o, c), c, v: 0 }; }).slice(-n);
});

/* "busca": "codigo" em grafico/conexao.json. Devolve ativos que não estão declarados lá, com a especificação completa. */
hidra.procurarAtivos(({ texto }) => [EURO].filter(a => (a.simbolo + ' ' + a.nome).toLowerCase().includes(texto.toLowerCase())));

hidra.aoIniciar(() => hidra.estado('fornecendo cotações do Banco Central'));
