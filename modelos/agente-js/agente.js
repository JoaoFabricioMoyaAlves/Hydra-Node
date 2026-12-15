/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/* Modelo de agente em JavaScript. Guia: docs/criar-agente.md */
async function dolar() {
  const l = await hidra.json('https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados/ultimos/1?formato=json');
  return { valor: Number(l[0].valor), data: l[0].data, fonte: 'Banco Central do Brasil' };
}

/* o que a LLM pode chamar quando alguém conversa com o agente */
hidra.ferramenta('dolar', dolar);

/* o que ele faz sozinho */
hidra.aoIniciar(() => {
  hidra.aCada(30 * 60000, async () => {
    await hidra.estado('lendo o Banco Central');
    const d = await dolar();
    await hidra.publicar({ tipo: 'Registro', ativo: 'USDBRL', importancia: 1, marca: 'dolar:' + d.data, texto: 'Dólar a R$ ' + d.valor.toLocaleString('pt-BR', { minimumFractionDigits: 4 }) + ' em ' + d.data });
    await hidra.estado('esperando a próxima cotação');
  });
});
