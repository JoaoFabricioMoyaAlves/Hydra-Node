/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
'use strict';
/*
 * O que só o Diretor pode fazer: montar agentes, ler páginas da internet e usar este computador. Quem decide é sempre o
 * usuário, num cartão da conversa com o pedido inteiro: nenhum agente roda sem a aprovação dele, e nenhum comando ou leitura
 * do computador acontece sem o "permitir". O texto que volta daqui é dado, nunca ordem.
 */
const path = require('node:path');
const { dentroDe } = require('./maquina.js');

const PEDACO = 10500; /* cabe no tamanho máximo de um resultado de ferramenta */
const curto = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const obj = (properties, required = []) => ({ type: 'object', properties, required }), txt = description => ({ type: 'string', description });
/* aspas e quebras de linha crescem dentro do JSON: o pedaço é medido já escrito, para nada ser cortado sem aviso */
const pedaco = (t, de) => { de = Math.max(0, Math.round(Number(de) || 0)); let n = PEDACO; while (n > 500 && JSON.stringify(t.slice(de, de + n)).length > PEDACO) n = Math.floor(n * 0.9); return { tamanho: t.length, ...(de + n < t.length ? { continuaEm: de + n } : {}), texto: t.slice(de, de + n) }; };

/** HTML → texto para o modelo ler. Os links ficam, porque é por eles que se acha a documentação de uma API. */
function textoDaPagina(h) {
  const ent = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'", apos: "'" };
  return h.replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<a\b[^>]*?href=["']?([^"'\s>]+)[^>]*>([\s\S]*?)<\/a\s*>/gi, (m, u, t) => (/^(?:https:|\/)/.test(u) ? t + ' (' + u + ') ' : t)).replace(/<\/?(?:p|div|li|tr|h[1-6]|br|pre|section|table)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&(#?\w+);/g, (m, e) => ent[e] || (/^#\d+$/.test(e) && +e.slice(1) < 0x110000 ? String.fromCodePoint(+e.slice(1)) : m)).replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

function criarPoderes({ agentes, instalador, funcoes, rede, maquina, banco, filtro, pedir, procurarAtivos, adicionarGrafico, diagnosticoDe, faltam, mudou }) {
  const pastasLiberadas = new Set(), sitesLiberados = new Set(); /* valem até o Hydra Node fechar */
  const soDados = t => filtro.limparDados(t);
  const resumo = a => { const f = agentes.ficha(a), d = diagnosticoDe(a.id).slice(-8); return { id: a.id, nome: f.nome, aprovado: f.aprovado, estado: f.pausado ? 'pausado' : f.estado, motivo: f.motivo || undefined, fazendo: f.tarefa || undefined, funcoes: f.funcoes, faltamCredenciais: faltam(a), problemas: d.map(x => x.tipo + ': ' + x.texto) }; };
  /** Espera o agente ligar e a primeira leitura dele terminar, para a resposta já dizer se funcionou. */
  async function assentar(a) {
    const fim = Date.now() + 25e3; while (a.estado === 'ligando' && Date.now() < fim) await new Promise(r => setTimeout(r, 200));
    let t; await Promise.race([Promise.resolve(funcoes.volta(a.id)).catch(() => {}), new Promise(r => { t = setTimeout(r, 20e3); })]); clearTimeout(t);
    return resumo(agentes.pega(a.id));
  }
  /* depois de ver algo deste computador ou de uma carteira, um site novo só abre com a licença do usuário: uma página
     maliciosa não consegue fazer o Diretor levar esses dados para fora num endereço */
  const viuPrivado = () => { if (!banco.ajuste('diretor:privado')) banco.ajuste('diretor:privado', true); };
  async function licenca(sinal, d) { const r = await pedir({ especie: 'maquina', ...d }, sinal); if (!r.sim) throw new Error('O usuário não permitiu.' + (r.comentario ? ' Ele respondeu: ' + r.comentario : ' Pergunte o que ele prefere, sem insistir.')); }
  async function daPasta(caminho, motivo, sinal, ehArquivo) {
    const r = maquina.real(caminho), pasta = ehArquivo ? path.dirname(r) : r;
    if (![...pastasLiberadas].some(p => dentroDe(p, r))) { await licenca(sinal, { titulo: 'Ler esta pasta do computador', detalhe: pasta, motivo: curto(motivo, 300), nota: 'Vale para tudo dentro dela, só leitura, até o Hydra Node fechar. O que for lido vai para o modelo de IA.' }); pastasLiberadas.add(pasta); }
    viuPrivado(); return r;
  }

  const ferramentas = [
    { nome: 'montar_agente', diz: a => 'escrevendo os arquivos de ' + curto(a.nome || a.id, 40), descricao: 'Cria um agente (mande "nome") ou muda um que existe ou está em rascunho (mande "id"). A base confere tudo: com erro, nada é gravado e você recebe o que corrigir; mande então só os arquivos corrigidos, com o "id" devolvido. Abra a skill criar-agentes antes.',
      parametros: obj({ nome: txt('nome do agente novo, até 24 letras'), id: txt('id de um agente que já existe ou do rascunho'), arquivos: { type: 'array', items: obj({ caminho: txt('como grafico/conexao.json'), conteudo: txt('o texto completo do arquivo') }, ['caminho', 'conteudo']) }, apagar: { type: 'array', items: { type: 'string' } } }),
      async fazer(a) { if (a.id && agentes.todos().find(x => x.id === a.id)) await agentes.pega(a.id).selando; const r = await instalador.montar(a); if (r.pronto) mudou(); return r.pronto ? { ...r, proximo: 'Use testar_agente e depois pedir_aprovacao.' } : r; } },
    { nome: 'testar_agente', diz: a => 'testando ' + curto(a.id, 40), descricao: 'Faz de verdade os pedidos dos documentos do agente (gráfico, notícias, carteira) e diz o que voltou. Use antes de pedir a aprovação.', parametros: obj({ id: txt('id do agente') }, ['id']), fazer: a => funcoes.testar(agentes.pega(String(a.id))) },
    { nome: 'pedir_aprovacao', diz: a => 'esperando a sua decisão sobre ' + curto(a.id, 40), descricao: 'Mostra ao usuário, na conversa, o agente pronto com as permissões dele e espera a decisão. Aprovado, ele já começa a trabalhar, e você recebe o estado e os problemas.', parametros: obj({ id: txt('id do agente'), resumo: txt('em uma ou duas frases, o que ele vai fazer') }, ['id', 'resumo']),
      async fazer(a, { sinal }) {
        const x = agentes.pega(String(a.id)); if (x.selando) await x.selando; if (agentes.aprovado(x.id)) return { ja: 'Este agente já está aprovado.', ...await assentar(x) };
        const r = await pedir({ especie: 'agente', agente: x.id, nome: x.manifesto.nome, resumo: curto(a.resumo, 400) }, sinal);
        return r.sim ? assentar(agentes.pega(x.id)) : { aprovado: false, comentario: r.comentario || 'O usuário não quis agora. O agente fica parado na tela de Agentes.' };
      } },
    { nome: 'pedir_credenciais', diz: () => 'esperando você preencher as credenciais', descricao: 'Mostra na conversa os campos das credenciais que faltam a um agente. Os valores vão direto para o cofre: você nunca os vê nem deve pedi-los por texto.', parametros: obj({ id: txt('id do agente') }, ['id']),
      async fazer(a, { sinal }) {
        const x = agentes.pega(String(a.id)); if (!faltam(x).length) return { pronto: 'Não falta nenhuma credencial.', ...await assentar(x) };
        const r = await pedir({ especie: 'credenciais', agente: x.id, nome: x.manifesto.nome }, sinal); return r.sim ? assentar(x) : { preenchidas: false, faltam: faltam(x), comentario: r.comentario };
      } },
    { nome: 'ver_agente', diz: a => 'olhando a pasta de ' + curto(a.id, 40), descricao: 'Estado, problemas, credenciais que faltam e arquivos de um agente. Com "arquivo", devolve o texto dele.', parametros: obj({ id: txt('id do agente'), arquivo: txt('opcional, como agente.js'), de: { type: 'integer', description: 'posição para continuar um arquivo longo' } }, ['id']),
      fazer(a) { const x = agentes.pega(String(a.id)); if (!a.arquivo) return { ...resumo(x), arquivos: [...x.arquivos.keys(), ...x.vrms.keys()] }; const b = x.arquivos.get(String(a.arquivo)); if (!b) throw new Error('Esse arquivo não existe.'); return pedaco(b.toString('utf8'), a.de); } },
    { nome: 'ver_exemplo', diz: () => 'consultando um exemplo', descricao: 'Pastas de exemplo que funcionam. Sem "exemplo", lista todas; com "exemplo" e "arquivo", devolve o texto.', parametros: obj({ exemplo: txt('id do exemplo'), arquivo: txt('caminho do arquivo'), de: { type: 'integer', description: 'posição para continuar um arquivo longo' } }),
      fazer(a) { const l = instalador.exemplos(), x = l.find(e => e.id === a.exemplo); if (!x) return l.map(e => ({ id: e.id, descricao: e.descricao, arquivos: [...e.arquivos.keys()] })); const b = x.arquivos.get(String(a.arquivo)); if (!b) return { arquivos: [...x.arquivos.keys()] }; return pedaco(b.toString('utf8'), a.de); } },
    { nome: 'instalar_pronto', diz: a => 'instalando ' + curto(a.id, 40), descricao: 'Instala um dos agentes prontos que vêm com o Hydra Node. Ele ainda precisa de pedir_aprovacao.', parametros: obj({ id: txt('id do agente pronto') }, ['id']), async fazer(a) { const id = await instalador.instalarPronto(String(a.id)); mudou(); return { instalado: id, proximo: 'Use pedir_aprovacao.' }; } },
    { nome: 'procurar_ativo', diz: a => 'procurando ' + curto(a.texto, 40), descricao: 'Procura um ativo pelo nome ou código nas fontes de cotação já aprovadas. Devolve fonte, símbolo e tempos para usar em adicionar_grafico.', parametros: obj({ texto: txt('nome ou código, como BTC ou PETR4') }, ['texto']),
      async fazer(a) { const r = await procurarAtivos({ texto: a.texto }); return { ativos: r.itens.slice(0, 20).map(i => ({ fonte: i.fonte, simbolo: i.ativo.simbolo, nome: i.ativo.nome, moeda: i.ativo.moeda, tempos: i.tempos })), erros: r.erros, ...(r.itens.length ? {} : { nota: 'Nenhuma fonte aprovada tem este ativo.' }) }; } },
    { nome: 'adicionar_grafico', diz: a => 'colocando o gráfico de ' + curto(a.simbolo, 40), descricao: 'Coloca um gráfico na tela, ligado a um agente de operação já aprovado, que passa a cuidar dele.', parametros: obj({ agente: txt('id do agente de operação'), fonte: txt('fonte, de procurar_ativo'), simbolo: txt('símbolo exato, de procurar_ativo'), tf: txt('tempo, um dos que a fonte oferece') }, ['agente', 'fonte', 'simbolo', 'tf']),
      async fazer(a) { const id = String(a.agente || ''), x = agentes.pega(id), g = await adicionarGrafico({ agente: id, fonte: a.fonte, simbolo: a.simbolo, tf: a.tf }); return { naTela: g.simbolo + ' ' + g.tf, agente: x.manifesto.nome, estado: agentes.ficha(x).pausado ? 'pausado: o gráfico só aparece quando ele voltar' : x.estado }; } },
    { nome: 'pausar_agente', diz: a => (a.pausar === false ? 'reativando ' : 'pausando ') + curto(a.id, 40), descricao: 'Pausa ou reativa um agente já aprovado, quando o usuário pedir.', parametros: obj({ id: txt('id do agente'), pausar: { type: 'boolean' } }, ['id', 'pausar']), async fazer(a) { await agentes.pausar(String(a.id), a.pausar !== false); return resumo(agentes.pega(String(a.id))); } },
    { nome: 'abrir_pagina', diz: a => 'lendo ' + curto(a.url, 80), descricao: 'Lê um endereço https público: documentação, RSS ou a resposta de uma API sem senha. Só leitura. Use para conferir de verdade o formato antes de escrever um documento.', parametros: obj({ url: txt('endereço https completo'), de: { type: 'integer', description: 'posição para continuar uma página longa' } }, ['url']),
      async fazer(a, { sinal }) {
        const u = new URL(String(a.url)); if (banco.ajuste('diretor:privado') && !sitesLiberados.has(u.hostname)) { await licenca(sinal, { titulo: 'Abrir este site', detalhe: u.href, nota: 'O Diretor já leu dados seus (arquivos, comandos ou carteira), então pergunta antes de abrir um site novo. Vale para este site até o Hydra Node fechar.' }); sitesLiberados.add(u.hostname); }
        const r = await rede.pedir('ceo', { permissoes: {} }, { url: u.href, cabecalhos: { 'user-agent': 'Hydra Node' } }, { livre: true });
        return { status: r.status, tipo: r.tipo, url: r.url, ...pedaco(/html/i.test(r.tipo) ? textoDaPagina(r.texto) : r.texto, a.de) };
      } },
    { nome: 'ver_pasta', diz: () => 'olhando uma pasta do computador', descricao: 'Lista uma pasta deste computador. O usuário precisa permitir.', parametros: obj({ caminho: txt('caminho completo'), motivo: txt('por que você precisa, em uma frase') }, ['caminho', 'motivo']), async fazer(a, { sinal }) { return maquina.verPasta(await daPasta(a.caminho, a.motivo, sinal, false)); } },
    { nome: 'ler_arquivo', diz: () => 'lendo um arquivo do computador', descricao: 'Lê um arquivo de texto deste computador. O usuário precisa permitir.', parametros: obj({ caminho: txt('caminho completo'), motivo: txt('por que você precisa, em uma frase'), de: { type: 'integer' } }, ['caminho', 'motivo']), async fazer(a, { sinal }) { return pedaco(soDados(maquina.lerArquivo(await daPasta(a.caminho, a.motivo, sinal, true))), a.de); } },
    { nome: 'rodar_comando', diz: () => 'esperando você decidir sobre um comando', descricao: 'Roda um comando neste computador (' + (process.platform === 'win32' ? 'PowerShell 5.1 do Windows' : 'sh') + '), como instalar o que um agente precisa. O usuário vê o comando inteiro e decide, uma vez para cada um. Sem janelas nem perguntas; até 2 minutos.', parametros: obj({ comando: txt('o comando completo'), motivo: txt('o que ele faz e por que é preciso, em linguagem simples') }, ['comando', 'motivo']),
      async fazer(a, { sinal }) {
        const c = String(a.comando || '').trim(); if (!c || c.length > 4000) throw new Error('O comando precisa ter de 1 a 4000 letras.'); if (/\{\{/.test(c)) throw new Error('Variáveis do cofre não entram em comandos.');
        if (/[\u0000-\u0008\u000b-\u001f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/.test(c.replace(/\r\n/g, '\n'))) throw new Error('O comando tem caracteres invisíveis. Escreva só com texto comum.'); /* o que o usuário lê é o que roda */
        await licenca(sinal, { titulo: 'Rodar este comando no computador', detalhe: c, motivo: curto(a.motivo, 300), nota: 'Ele roda com os seus poderes neste computador, sem isolamento. Na dúvida, não permita.', perigo: true });
        viuPrivado(); const r = await maquina.rodar(c, sinal), s = soDados(r.saida); return { codigo: r.codigo, motivo: r.motivo, saida: s.length > PEDACO ? s.slice(0, 3000) + '\n[...]\n' + s.slice(-(PEDACO - 3100)) : s };
      } },
  ];
  return { ferramentas, viuPrivado };
}
module.exports = { criarPoderes, textoDaPagina };
