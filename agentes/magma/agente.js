/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Magma: séries temporais abertas do Banco Central (SGS). */
const SERIES = [{ n: 432, nome: 'Selic (meta)', un: '% ao ano' }, { n: 433, nome: 'IPCA do mês', un: '%' }, { n: 1, nome: 'Dólar (venda)', un: 'R$' }, { n: 24369, nome: 'Desemprego', un: '%' }];
const ddmm = t => { const d = new Date(t); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); };

async function ler(s) {
  /* pede até hoje: a meta da Selic vem com datas futuras */
  const l = await hidra.json('https://api.bcb.gov.br/dados/serie/bcdata.sgs.' + s.n + '/dados?formato=json&dataInicial=' + ddmm(Date.now() - 150 * 864e5) + '&dataFinal=' + ddmm(Date.now()));
  const u = l[l.length - 1], a = l[l.length - 2]; if (!u) throw new Error('série ' + s.n + ' sem dados');
  return { indicador: s.nome, valor: Number(u.valor), anterior: a ? Number(a.valor) : null, unidade: s.un, data: u.data };
}
async function todos() {
  const ok = (await Promise.allSettled(SERIES.map(ler))).filter(x => x.status === 'fulfilled').map(x => x.value);
  if (!ok.length) throw new Error('o Banco Central não respondeu'); return ok;
}
const br = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
hidra.ferramenta('indicadores', async () => ({ fonte: 'Banco Central do Brasil (SGS)', indicadores: await todos() }));
hidra.aoIniciar(() => hidra.aCada(60 * 60000, async () => {
  await hidra.estado('lendo o Banco Central');
  for (const i of await todos()) {
    /* a Selic repete todo dia: só conta como novidade quando o valor muda */
    const chave = 'ultimo:' + i.indicador, antes = await hidra.gaveta(chave);
    if (antes && (i.indicador.startsWith('Selic') ? antes.valor === i.valor : antes.data === i.data)) continue;
    await hidra.gaveta(chave, { valor: i.valor, data: i.data });
    await hidra.publicar({ tipo: 'Registro', ativo: i.indicador, importancia: i.unidade === 'R$' ? 1 : 3, marca: i.indicador + ':' + i.data + ':' + i.valor, texto: i.indicador + ': ' + (i.unidade === 'R$' ? 'R$ ' + br(i.valor) : br(i.valor) + i.unidade) + ' (' + i.data + ')' });
  }
  await hidra.estado('acompanhando os indicadores do Banco Central');
}));
