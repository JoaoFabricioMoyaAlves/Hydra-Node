/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/* Tema de cores do Hydra Node: duas cores (principal e destaque) que pintam a interface e o ambiente 3D.
   Carregado no <head> de cada tela para aplicar o tema salvo antes do primeiro desenho.
   Quem precisa reagir (palco 3D, habitats) ouve o evento 'hidra:tema' na própria janela. */
(function(){
  var KEY='hidra-tema';
  var LISTA=[
    {id:'hidra',nome:'Hydra Node',pri:'#12b97d',sec:'#e3241f'},
    {id:'ciano',nome:'Ciano',pri:'#5fd6ff',sec:'#8a7dff'},
    {id:'ouro',nome:'Ouro',pri:'#f5b942',sec:'#ff5a3c'},
    {id:'violeta',nome:'Violeta',pri:'#a98bff',sec:'#ff4fd8'},
    {id:'gelo',nome:'Gelo',pri:'#bfe6ff',sec:'#4f8dff'}
  ];
  var hexOk=function(c){return /^#[0-9a-f]{6}$/i.test(c||'');};
  var rgb=function(c){var n=parseInt(c.slice(1),16);return [(n>>16)&255,(n>>8)&255,n&255].join(',');};
  function ler(){
    try{var t=JSON.parse(localStorage.getItem(KEY)||'null');
      if(t&&hexOk(t.pri)&&hexOk(t.sec))return {id:String(t.id||'pers'),pri:t.pri.toLowerCase(),sec:t.sec.toLowerCase()};}catch(e){}
    return {id:LISTA[0].id,pri:LISTA[0].pri,sec:LISTA[0].sec};
  }
  function pintar(t){var s=document.documentElement.style;
    s.setProperty('--hid',t.pri);s.setProperty('--hid-rgb',rgb(t.pri));s.setProperty('--sec',t.sec);s.setProperty('--sec-rgb',rgb(t.sec));}
  var atual=ler();pintar(atual);
  function avisar(){dispatchEvent(new CustomEvent('hidra:tema',{detail:{id:atual.id,pri:atual.pri,sec:atual.sec,rgb:rgb(atual.pri)}}));}
  window.HidraTema={
    LISTA:LISTA,
    atual:function(){return {id:atual.id,pri:atual.pri,sec:atual.sec,rgb:rgb(atual.pri)};},
    /* aplica e salva; as outras telas abertas (o mundo no iframe) recebem pelo evento storage */
    escolher:function(t){if(!t||!hexOk(t.pri)||!hexOk(t.sec))return;atual={id:String(t.id||'pers'),pri:t.pri.toLowerCase(),sec:t.sec.toLowerCase()};pintar(atual);
      try{localStorage.setItem(KEY,JSON.stringify(atual));}catch(e){}avisar();},
    num:function(c){return parseInt(c.slice(1),16);}
  };
  addEventListener('storage',function(e){if(e.key!==KEY)return;atual=ler();pintar(atual);avisar();});
})();
/* Tela de fundo do palco: o salão do Hydra Node ou um cenário de app/fundos/. Para somar um, basta o arquivo e uma linha aqui.
   Um cenário pode ter modos (claro, escuro): a escolha fica guardada e chega a ele em criar({modo}). */
(function(){
  var KEY='hidra-fundo',KEYM='hidra-fundo-modo';
  var LISTA=[
    {id:'salao',nome:'Salão do Hydra Node',foto:'fundos/salao.webp'},
    {id:'backrooms',nome:'Backrooms',foto:'fundos/backrooms.webp',arquivo:'./fundos/backrooms.js'},
    {id:'fantasia',nome:'Dark Fantasy',arquivo:'./fundos/fantasia.js',modos:[{id:'claro',nome:'Claro',foto:'fundos/fantasia-claro.webp'},{id:'escuro',nome:'Escuro',foto:'fundos/fantasia-escuro.webp'}]}
  ];
  var existe=function(id){return LISTA.some(function(f){return f.id===id;});},atual=LISTA[0].id,modo='claro';
  var MODOS=['claro','escuro'];
  try{var s=localStorage.getItem(KEY);if(existe(s))atual=s;var k=localStorage.getItem(KEYM);if(MODOS.indexOf(k)>=0)modo=k;}catch(e){}
  function avisar(){dispatchEvent(new CustomEvent('hidra:fundo',{detail:{id:atual,modo:modo}}));}
  window.HidraFundo={
    LISTA:LISTA,
    atual:function(){return atual;},
    modo:function(){return modo;},
    escolherModo:function(k){if(MODOS.indexOf(k)<0||k===modo)return;modo=k;try{localStorage.setItem(KEYM,k);}catch(e){}avisar();},
    escolher:function(id){if(!existe(id)||id===atual)return;atual=id;try{localStorage.setItem(KEY,id);}catch(e){}
      avisar();}
  };
  /* o mundo dos habitats, no iframe, acompanha a escolha feita nas Configurações */
  addEventListener('storage',function(e){if(e.key===KEY&&existe(e.newValue)&&e.newValue!==atual){atual=e.newValue;avisar();}
    else if(e.key===KEYM&&MODOS.indexOf(e.newValue)>=0&&e.newValue!==modo){modo=e.newValue;avisar();}});
})();
