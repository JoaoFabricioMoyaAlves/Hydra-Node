/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/* Playlists de cada fundo. Todas as faixas são composições originais do Hydra Node: cada uma é uma receita de clima
   (andamento, escala, acordes, instrumentos), e a melodia sai de uma semente própria. Nenhuma copia música existente.
   Campos de uma faixa:
     tom: nota base em MIDI (48 = Dó 3) · escala: intervalos · acordes: graus da escala, um por compasso · sete: acordes com sétima · quintas: acordes de quinta (power chord)
     compasso: 4 ou 3 tempos · ganho: volume da faixa, para todas soarem parecidas · barras: compassos até a próxima faixa · swing: 0 a 1 · filtro: brilho (Hz)
     arquivo: faixa gravada (só com licença), tocada como remix: velocidade, filtro, eco, fita (oscilação), voltas
     camadas: {inst, parte: acordes|batida|arpejo|baixo|melodia|bateria, oit, vol, rev, entra, sai, ...}
   O ambiente (chuva = gotas, cosmos, zumbido) vai de 0 a 1. Sem ruído de fundo: nada de chiado. */
(function(){
  var MENOR=[0,2,3,5,7,8,10],DORICO=[0,2,3,5,7,9,10],MAIOR=[0,2,4,5,7,9,11],HARM=[0,2,3,5,7,8,11],LIDIO=[0,2,4,6,7,9,11],FRIGIO=[0,1,3,5,7,8,10];
  /* bateria lo-fi: bumbo, caixa e chimbal, com espaço para respirar */
  var LOFI={parte:'bateria',k:'x.....x...x.....',s:'....x.......x...',h:'x.o.x.o.x.o.x.oo',v:.8},
      LOFI2={parte:'bateria',k:'x.......x.x.....',s:'....x.......x..o',h:'o.o.o.o.o.o.o.o.',r:'..........o.....',v:.75},
      /* indie rock lento ("slowed + reverb"): batida reta, sem balanço, com eco */
      ROCK={parte:'bateria',k:'x.......x.x.....',s:'....x.......x...',h:'o.o.o.o.o.o.o.o.',v:.75,rev:.45},
      MEIO={parte:'bateria',k:'x.........x.....',s:'........x.......',h:'o...o...o...o...',v:.7,rev:.5},
      LEVE={parte:'bateria',k:'x.......x.......',r:'....x.......x...',h:'..o...o...o...o.',v:.6};
  window.HIDRA_FAIXAS={
    /* Salão do Hydra Node: lo-fi sombrio e calmo, com gotas de chuva e sons cósmicos */
    salao:{ambiente:{chuva:.5,cosmos:.35},faixas:[
      {id:'salao-chuva',ganho:0.8,nome:'Chuva no Núcleo',bpm:72,tom:50,escala:MENOR,acordes:[0,5,2,6],sete:true,compasso:4,swing:.55,filtro:1700,barras:48,camadas:[
        {inst:'pad',parte:'acordes',vol:.9,rev:.4},
        {inst:'keys',parte:'arpejo',div:2,padrao:[0,1,2,3,2,1,null,1],oit:0,vol:.8,rev:.3,entra:2},
        {inst:'baixo',parte:'baixo',padrao:'x.......x..q....',entra:4},
        Object.assign({entra:4,sai:44},LOFI),
        {inst:'keys',parte:'melodia',oit:1,vol:.7,rev:.5,entra:8,sai:44,melodia:{densidade:.55,ritmos:[4,4,6,8,2]}}]},
      {id:'salao-orbita',ganho:1.85,nome:'Órbita Lenta',bpm:62,tom:45,escala:DORICO,acordes:[0,0,3,3,6,6,4,4],compasso:4,swing:.3,filtro:1500,barras:40,camadas:[
        {inst:'pad',parte:'acordes',vol:1,rev:.6},
        {inst:'sino',parte:'melodia',oit:1,vol:.8,rev:.8,entra:4,melodia:{densidade:.35,ritmos:[4,8,8,12]}},
        {inst:'baixo',parte:'baixo',padrao:'x...............',entra:8,dur:12},
        Object.assign({entra:16,sai:36},LEVE)]},
      {id:'salao-madrugada',ganho:0.8,nome:'Madrugada do Mercado',bpm:78,tom:53,escala:MENOR,acordes:[0,3,6,2],sete:true,compasso:4,swing:.6,filtro:1900,barras:48,camadas:[
        {inst:'keys',parte:'acordes',vol:.7,rev:.3},
        {inst:'guitarra',parte:'arpejo',div:2,padrao:[0,2,1,3,null,2,1,null],oit:0,vol:.6,rev:.4,entra:4},
        {inst:'baixo',parte:'baixo',padrao:'x.....x...q.....',entra:4},
        Object.assign({entra:4,sai:44},LOFI2),
        {inst:'piano',parte:'melodia',oit:1,vol:.6,rev:.5,entra:12,sai:40,melodia:{densidade:.5}}]}
    ]},
    /* Backrooms: indie rock lento e cheio de eco, como as edições "slowed + reverb", sem ruído de fundo */
    backrooms:{ambiente:{},inicio:0,faixas:[
      /* gravada, com permissão do autor (som/licenciadas/CREDITOS.md). Remix do app: mais lenta, abafada e com eco de corredor */
      {id:'br-black-moon',ganho:1,nome:'Black Moon · Teuzeedy (remix)',arquivo:'som/licenciadas/black-moon-teuzeedy.mp3',velocidade:.75,filtro:2100,eco:.55,fita:2,voltas:2},
      {id:'br-corredor-v2',ganho:.95,nome:'Corredor Amarelo',bpm:70,tom:50,escala:MENOR,acordes:[0,5,2,6],quintas:true,compasso:4,filtro:2600,barras:48,camadas:[
        {inst:'guitarra',parte:'arpejo',div:2,padrao:[0,1,2,1,0,1,2,1],oit:0,vol:.7,rev:.7},
        {inst:'suja',parte:'batida',padrao:'x.x.x.x.x.x.x.x.',dur:2,vol:.8,rev:.5,entra:8,sai:40},
        {inst:'baixo',parte:'baixo',padrao:'x.x.x.x.x.x.x.x.',dur:2,entra:8,sai:44},
        Object.assign({entra:8,sai:44},ROCK),
        {inst:'guitarra',parte:'melodia',oit:1,vol:.7,rev:.8,entra:16,sai:40,melodia:{densidade:.5,ritmos:[2,4,4,6,8]}}]},
      {id:'br-caixinha',ganho:2.3,nome:'Caixinha Perdida',bpm:58,tom:48,escala:MENOR,acordes:[0,5,3,4],compasso:4,filtro:3200,barras:32,camadas:[
        {inst:'pad',parte:'acordes',vol:.6,rev:.7},
        {inst:'caixa',parte:'melodia',oit:1,vol:.9,rev:.7,melodia:{densidade:.75,ritmos:[2,4,4,4,6]}},
        {inst:'caixa',parte:'arpejo',div:1,padrao:[0,2,1,2],oit:0,vol:.4,rev:.6,entra:8}]},
      {id:'br-terceiro-v2',ganho:1.05,nome:'Terceiro Dia',bpm:66,tom:47,escala:MAIOR,acordes:[0,4,5,3],compasso:4,filtro:2500,barras:48,camadas:[
        {inst:'guitarra',parte:'arpejo',div:2,padrao:[0,2,1,2,0,2,1,2],oit:0,vol:.75,rev:.8},
        {inst:'baixo',parte:'baixo',padrao:'x.......x.......',dur:6,entra:4},
        Object.assign({entra:8,sai:44},MEIO),
        {inst:'suja',parte:'batida',padrao:'x.......x...x...',dur:4,vol:.8,rev:.6,entra:16,sai:40},
        {inst:'guitarra',parte:'melodia',oit:1,vol:.65,rev:.85,entra:12,sai:40,melodia:{densidade:.45,ritmos:[4,4,6,8]}}]},
      {id:'br-contagem-v2',ganho:.77,nome:'Contagem',bpm:76,tom:52,escala:MENOR,acordes:[0,3,5,4],quintas:true,compasso:4,filtro:2700,barras:48,camadas:[
        {inst:'suja',parte:'batida',padrao:'x.xox.xox.xox.xo',dur:2,vol:.85,rev:.5,entra:4,sai:44},
        {inst:'baixo',parte:'baixo',padrao:'x.x.x.x.x.x.q.x.',dur:2,entra:4,sai:44},
        Object.assign({entra:4,sai:44},ROCK),
        {inst:'guitarra',parte:'melodia',oit:1,vol:.7,rev:.7,entra:12,sai:40,melodia:{densidade:.55,ritmos:[2,2,4,4,6]}}]},
      {id:'br-fita-v2',ganho:.95,nome:'Fita Gasta',bpm:64,tom:45,escala:MAIOR,acordes:[0,3,0,4],compasso:4,filtro:2200,barras:40,camadas:[
        {inst:'guitarra',parte:'batida',padrao:'x.....x...x.....',dur:6,dedilhar:.03,vol:.6,rev:.7},
        {inst:'guitarra',parte:'melodia',oit:1,vol:.75,rev:.8,entra:4,melodia:{densidade:.5,ritmos:[2,4,4,6,8]}},
        {inst:'baixo',parte:'baixo',padrao:'x.......q.......',dur:6,entra:4},
        Object.assign({entra:8,sai:36},MEIO)]}
    ]},
    /* Dark Fantasy: castelo, coro e cravo. O modo escuro tem mais chuva e mais céu */
    fantasia:{ambiente:{claro:{chuva:.1,cosmos:.12},escuro:{chuva:.2,cosmos:.3}},faixas:[
      {id:'df-torre',ganho:3.2,nome:'Sob a Torre',bpm:64,tom:50,escala:HARM,acordes:[0,0,5,4],compasso:4,filtro:2000,barras:40,camadas:[
        {inst:'coro',parte:'acordes',vol:.9,rev:.7},
        {inst:'cordas',parte:'acordes',oit:-1,vol:.7,rev:.5,entra:4},
        {parte:'bateria',t:'x.......x.....x.',v:.8,entra:8,sai:36},
        {inst:'piano',parte:'melodia',oit:1,vol:.6,rev:.6,entra:12,sai:36,melodia:{densidade:.45,ritmos:[4,4,8,8]}}]},
      {id:'df-cravo',ganho:0.8,nome:'Cravo de Âmbar',bpm:120,tom:52,escala:MENOR,acordes:[0,0,6,6,5,5,4,4],compasso:3,filtro:3600,barras:64,camadas:[
        {inst:'cravo',parte:'arpejo',div:2,padrao:[0,1,2,3,2,1],oit:0,vol:.9,rev:.3},
        {inst:'baixo',parte:'baixo',padrao:'x.......q...',entra:4,dur:6},
        {inst:'cordas',parte:'acordes',vol:.5,rev:.5,entra:16,sai:56},
        {inst:'cravo',parte:'melodia',oit:1,vol:.7,rev:.4,entra:24,sai:56,melodia:{densidade:.6,ritmos:[2,2,4,4]}}]},
      {id:'df-lamento',ganho:1.85,nome:'Lamento',bpm:66,tom:45,escala:MENOR,acordes:[0,3,5,4],compasso:4,filtro:2600,barras:40,camadas:[
        {inst:'piano',parte:'arpejo',div:2,padrao:[0,2,1,3,2,1,null,null],oit:0,vol:.8,rev:.5},
        {inst:'cordas',parte:'acordes',vol:.8,rev:.6,entra:4},
        {inst:'baixo',parte:'baixo',padrao:'x...............',entra:8,dur:14},
        {inst:'cordas',parte:'melodia',oit:1,vol:.8,rev:.6,entra:12,sai:36,melodia:{densidade:.4,ritmos:[4,8,8,12]}}]},
      {id:'df-corrente',ganho:1,nome:'Corrente Morna',bpm:76,tom:47,escala:DORICO,acordes:[0,3,0,3,6,5],sete:true,compasso:4,swing:.5,filtro:1800,barras:48,camadas:[
        {inst:'pad',parte:'acordes',vol:.7,rev:.5},
        {inst:'guitarra',parte:'arpejo',div:2,padrao:[0,2,3,2,1,2,null,2],oit:0,vol:.65,rev:.5,entra:2},
        {inst:'baixo',parte:'baixo',padrao:'x.....x.........',entra:4},
        Object.assign({entra:8,sai:44},LOFI),
        {inst:'keys',parte:'melodia',oit:1,vol:.6,rev:.6,entra:12,sai:40,melodia:{densidade:.5}}]},
      {id:'df-valsa',ganho:1.9,nome:'Valsa do Castelo',bpm:88,tom:50,escala:HARM,acordes:[0,3,4,0,5,3,4,4],compasso:3,filtro:2800,barras:48,camadas:[
        {inst:'piano',parte:'baixo',padrao:'x...........',oit:-1,dur:4},
        {inst:'piano',parte:'arpejo',div:1,padrao:[null,1,2],oit:0,vol:.7,rev:.4},
        {inst:'cordas',parte:'acordes',vol:.7,rev:.6,entra:8},
        {inst:'piano',parte:'melodia',oit:1,vol:.8,rev:.5,entra:4,sai:44,melodia:{densidade:.6,ritmos:[2,4,4,6]}},
        {inst:'coro',parte:'acordes',vol:.5,rev:.7,entra:24,sai:44}]},
      {id:'df-vela',ganho:1.1,nome:'Última Vela',bpm:70,tom:49,escala:FRIGIO,acordes:[0,1,0,6],compasso:4,swing:.4,filtro:1700,barras:40,camadas:[
        {inst:'keys',parte:'acordes',vol:.7,rev:.5},
        {inst:'sino',parte:'melodia',oit:1,vol:.7,rev:.7,entra:4,melodia:{densidade:.4,ritmos:[4,6,8]}},
        {inst:'baixo',parte:'baixo',padrao:'x.......x.......',entra:4},
        Object.assign({entra:8,sai:36},LOFI2)]}
    ]}
  };
})();
