/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/* Voz do Diretor: falas curtas em inglês, com legenda no idioma do usuário, como personagem de jogo.
   Duas vozes para escolher nas Configurações: nicole (feminina) e michael (masculina).
   Dá as boas-vindas ao abrir o programa e solta frases enquanto prepara a resposta do chat.
   Enquanto fala, a música abaixa. O botão de som do canto silencia música e voz juntas.
   No programa instalado, também lê as respostas em voz alta (Kokoro) e ouve pelo microfone (Whisper): os dois rodam neste
   computador, num processo à parte (electron/ia-local.js), e só baixam o modelo quando o usuário liga a opção. */
(function(){
  'use strict';
  var KV='hidra-voz-volume',KL='hidra-voz-ligada',KQ='hidra-voz-qual',VOZES=['nicole','michael'];
  var vol=.85,ligada=true,qual='nicole';
  try{var v=parseFloat(localStorage.getItem(KV));if(v>=0&&v<=1)vol=v;ligada=localStorage.getItem(KL)!=='0';var q=localStorage.getItem(KQ);if(VOZES.indexOf(q)>=0)qual=q;}catch(e){}
  var tocando=null,ultima=0,anterior={},estadoAtual='pronto',repete=0,some=0;
  var som=function(){return window.HidraSom;};
  function sortear(grupo){var L=(window.HIDRA_FALAS||{})[grupo]||[];if(!L.length)return null;var f;do{f=L[Math.random()*L.length|0];}while(L.length>1&&f.id===anterior[grupo]);anterior[grupo]=f.id;return f;}
  function legenda(f){
    var el=document.getElementById('legenda');if(!el)return;clearTimeout(some);
    if(!f){el.classList.remove('vis');some=setTimeout(function(){el.hidden=true;},300);return;}
    el.querySelector('.fala').textContent=f.en;el.querySelector('.tr').textContent=f.pt;el.hidden=false;
    requestAnimationFrame(function(){el.classList.add('vis');});
  }
  function acabou(a){if(tocando!==a)return;tocando=null;if(som()&&som().abaixar)som().abaixar(false);some=setTimeout(function(){legenda(null);},1400);}
  function falar(grupo,forcar){
    if(!ligada||(som()&&som().mudo()))return false;
    if(tocando&&!forcar)return false;
    if(!forcar&&Date.now()-ultima<5000)return false;
    var f=sortear(grupo);if(!f)return false;
    if(tocando){try{tocando.pause();}catch(e){}}
    var a=new Audio('som/voz/'+qual+'/'+f.id+'.wav');a.volume=vol;tocando=a;ultima=Date.now();
    legenda(f);if(som()&&som().abaixar)som().abaixar(true);
    a.onended=function(){acabou(a);};
    /* sem o áudio (ainda não gerado), a legenda fica um pouco na tela e some */
    a.onerror=function(){if(tocando!==a)return;setTimeout(function(){acabou(a);},2600);};
    var p=a.play();if(p&&p.catch)p.catch(function(){a.onerror();});
    return true;
  }
  /* o chat avisa cada mudança de estado do Diretor */
  addEventListener('hidra:estado',function(e){
    var d=e.detail||{},v=d.v,antes=estadoAtual;estadoAtual=v;
    if(d.quem&&d.quem!=='ceo')return;
    clearTimeout(repete);
    if(v==='pensando'&&antes!=='pensando'){
      falar('pensando');
      /* resposta demorada: outra frase a cada 9 segundos */
      repete=setTimeout(function de(){if(estadoAtual!=='pensando')return;falar('pensando');repete=setTimeout(de,9000);},9000);
    }else if(v==='falando'&&antes==='pensando'){if(!lendo()&&Math.random()<.6)falar('pronto',false);}
    if(v==='pensando')calarLeitura();
  });

  /* ---------- ler as respostas em voz alta e ouvir pelo microfone ---------- */
  var N=window.hidra&&window.hidra.vozEstado?window.hidra:null;
  var KLER='hidra-voz-ler',KMIC='hidra-voz-mic',ler=false,mic=false;
  try{ler=localStorage.getItem(KLER)==='1';mic=localStorage.getItem(KMIC)==='1';}catch(e){}
  var ia={fala:{pronto:false,pct:null,mb:0,erro:''},ouvido:{pronto:false,pct:null,mb:0,erro:''}},esperas={};
  /* a Kokoro gera a fala um pouco rápida e aguda: a Nicole sai um semitom mais grave, como nas falas gravadas */
  var VOZ_IA={nicole:{voz:'af_nicole',vel:.975,taxa:Math.pow(2,-1/12)},michael:{voz:'am_michael',vel:.95,taxa:1}};
  var vez=1,buf='',filaFala=[],lendoAgora=false,ctxL=null,fonteL=null,gravando=null,estadoMic='';
  function avisar(){dispatchEvent(new CustomEvent('hidra:voz-ia'));}
  var emIngles=function(){return /^en/i.test(document.documentElement.lang||'');};
  function lendo(){return ler&&ia.fala.pronto&&emIngles();}
  function preparar(q){
    if(!N)return Promise.reject(new Error('Só no programa instalado.'));if(ia[q].pronto)return Promise.resolve();if(esperas[q])return esperas[q];
    ia[q].erro='';ia[q].pct=0;avisar();
    esperas[q]=N.vozPreparar(q).then(function(){ia[q].pronto=true;ia[q].pct=null;delete esperas[q];avisar();},function(e){ia[q].pct=null;ia[q].erro=e.message;delete esperas[q];avisar();throw e;});
    return esperas[q];
  }
  if(N&&N.aoEvento)N.aoEvento(function(e){if(!e||e.canal!=='voz'||!ia[e.qual]||ia[e.qual].pronto)return;ia[e.qual].pct=e.pct;ia[e.qual].mb=e.mb;avisar();});
  function desligarSeSobrou(){if(!ler&&!mic&&N){N.vozDesligar();ia.fala.pronto=ia.ouvido.pronto=false;}}
  /* o que não se lê: endereços, {{SEGREDOS}} e sinais de formatação */
  function limparFala(t){return String(t).replace(/https?:\/\/\S+/g,'').replace(/\{\{[^}]*\}\}/g,'').replace(/[*_#`>|~]/g,'').replace(/\s+/g,' ').trim();}
  function cortar(fim){var r=[],m;while((m=/[.!?…]+(?=\s)|\n/.exec(buf))){var p=buf.slice(0,m.index+m[0].length);buf=buf.slice(m.index+m[0].length);if(limparFala(p).length>1)r.push(p);}
    if(fim){if(limparFala(buf).length>1)r.push(buf);buf='';}return r;}
  function partir(t){t=limparFala(t);var r=[];while(t.length>300){var i=t.lastIndexOf(', ',300);if(i<120)i=t.lastIndexOf(' ',300);if(i<1)i=300;r.push(t.slice(0,i+1).trim());t=t.slice(i+1).trim();}if(t)r.push(t);return r;}
  function dizer(t){var q=VOZ_IA[qual]||VOZ_IA.nicole;partir(t).forEach(function(p){var v=vez;filaFala.push({v:v,q:q,pr:N.vozFalar(p,q.voz,q.vel,v).catch(function(){return null;})});});tocarProxima();}
  function tocarProxima(){
    if(lendoAgora||!filaFala.length)return;var it=filaFala.shift();lendoAgora=true;
    it.pr.then(function(r){
      if(it.v!==vez||!r||!r.audio||!r.audio.length){lendoAgora=false;return tocarProxima();}
      ctxL=ctxL||new AudioContext();var b=ctxL.createBuffer(1,r.audio.length,r.taxa);b.copyToChannel(r.audio,0);
      var s=ctxL.createBufferSource(),g=ctxL.createGain();s.buffer=b;s.playbackRate.value=it.q.taxa;g.gain.value=vol;s.connect(g).connect(ctxL.destination);fonteL=s;
      if(tocando)HidraVoz.calar();if(som()&&som().abaixar)som().abaixar(true);ctxL.resume();
      s.onended=function(){fonteL=null;lendoAgora=false;if(!filaFala.length&&som()&&som().abaixar)som().abaixar(false);tocarProxima();};s.start();
    });
  }
  function calarLeitura(){
    if(!fonteL&&!filaFala.length&&!buf)return;vez++;filaFala=[];buf='';
    if(fonteL){try{fonteL.onended=null;fonteL.stop();}catch(e){}fonteL=null;}lendoAgora=false;
    if(N)N.vozCalar(vez-1);if(som()&&som().abaixar)som().abaixar(false);
  }
  /* o chat manda o texto da resposta do Diretor conforme chega: cada frase completa já vai para a fila */
  addEventListener('hidra:resposta',function(e){
    var d=e.detail||{};if(d.conversa!=='ceo'||!lendo()||(som()&&som().mudo()))return;
    if(d.texto){buf+=d.texto;cortar(false).forEach(dizer);}
    if(d.fim)cortar(true).forEach(dizer);
  });

  /* microfone: grava, transforma em texto neste computador e manda para o chat (evento hidra:ouvido) */
  function mudarMic(v,msg){estadoMic=v;dispatchEvent(new CustomEvent('hidra:mic',{detail:{estado:v,msg:msg||''}}));}
  function comecarGravar(){
    if(gravando||estadoMic==='ouvindo')return;
    if(!ia.ouvido.pronto){preparar('ouvido').catch(function(){});mudarMic('',ia.ouvido.pct!=null?'O ouvido ainda está carregando. Tente de novo em instantes.':'');return;}
    if(!navigator.mediaDevices||!window.MediaRecorder){mudarMic('erro','Não encontrei um microfone.');return;}
    gravando={partes:[]};
    navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}}).then(function(st){
      if(!gravando){st.getTracks().forEach(function(t){t.stop();});return;}
      var rec=new MediaRecorder(st);gravando.st=st;gravando.rec=rec;rec.ondataavailable=function(e){if(e.data&&e.data.size)gravando&&gravando.partes.push(e.data);};
      rec.start(250);calarLeitura();HidraVoz.calar();if(som()&&som().abaixar)som().abaixar(true);mudarMic('gravando');
      gravando.limite=setTimeout(pararGravar,60000);
    },function(){gravando=null;mudarMic('erro','Não consegui usar o microfone. Confira se ele está ligado e se o Windows deixa o programa usar.');});
  }
  function pararGravar(){
    var g=gravando;if(!g||!g.rec)return;gravando=null;clearTimeout(g.limite);mudarMic('ouvindo');
    g.rec.onstop=function(){
      g.st.getTracks().forEach(function(t){t.stop();});if(som()&&som().abaixar)som().abaixar(false);
      new Blob(g.partes,{type:g.rec.mimeType}).arrayBuffer().then(function(ab){return new OfflineAudioContext(1,1,16000).decodeAudioData(ab);})
        .then(function(b){var a=b.getChannelData(0);if(a.length<16000*.4)throw new Error('');return N.vozOuvir(new Float32Array(a),document.documentElement.lang||'pt');})
        .then(function(t){mudarMic('');t=String(t||'').trim();if(t&&!/^[\s.…]*$/.test(t))dispatchEvent(new CustomEvent('hidra:ouvido',{detail:{texto:t}}));})
        .catch(function(e){mudarMic(e&&e.message?'erro':'',e&&e.message?e.message:'');});
    };
    g.rec.stop();
  }
  window.HidraVoz={
    falar:falar,
    boasVindas:function(){return falar('boasVindas',true);},
    volume:function(){return vol;},
    ligada:function(){return ligada;},
    qual:function(){return qual;},
    VOZES:VOZES,
    definirQual:function(q){if(VOZES.indexOf(q)<0)return;qual=q;try{localStorage.setItem(KQ,q);}catch(e){}},
    definirVolume:function(v){vol=Math.max(0,Math.min(1,+v||0));try{localStorage.setItem(KV,String(vol));}catch(e){}if(tocando)tocando.volume=vol;},
    definirLigada:function(l){ligada=!!l;try{localStorage.setItem(KL,ligada?'1':'0');}catch(e){}if(!ligada&&tocando){try{tocando.pause();}catch(e){}acabou(tocando);}},
    calar:function(){if(tocando){try{tocando.pause();}catch(e){}acabou(tocando);}},
    calarTudo:function(){HidraVoz.calar();calarLeitura();},
    /* leitura das respostas e microfone (só no programa instalado) */
    temIa:!!N,
    ia:function(){return ia;},
    emIngles:emIngles,
    ler:function(){return ler;},
    mic:function(){return mic;},
    estadoMic:function(){return estadoMic;},
    definirLer:function(l){ler=!!l;try{localStorage.setItem(KLER,ler?'1':'0');}catch(e){}if(ler)preparar('fala').catch(function(){});else{calarLeitura();desligarSeSobrou();}avisar();},
    definirMic:function(l){mic=!!l;try{localStorage.setItem(KMIC,mic?'1':'0');}catch(e){}if(mic)preparar('ouvido').catch(function(){});else{if(gravando&&gravando.rec)pararGravar();desligarSeSobrou();}avisar();},
    gravar:function(){if(gravando)pararGravar();else comecarGravar();},
    lerTexto:function(t){if(!lendo())return false;calarLeitura();buf=String(t||'');cortar(true).forEach(dizer);return true;}
  };
  /* opções já ligadas: carrega os modelos (do disco, se já baixou) um pouco depois de abrir */
  if(N)setTimeout(function(){if(ler)preparar('fala').catch(function(){});if(mic)preparar('ouvido').catch(function(){});},4000);
  /* boas-vindas, um pouco depois de a tela abrir */
  addEventListener('load',function(){setTimeout(function(){HidraVoz.boasVindas();},2500);});
})();
