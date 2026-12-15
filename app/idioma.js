/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/* Idioma da interface. O código é escrito em português e esta camada traduz o que aparece: textos, dicas e o que é desenhado
   nos gráficos. O dicionário de cada idioma fica em idiomas/<id>.js, com o texto em português como chave e {} no lugar do que
   muda ("Abrir gráfico {}"). O que não está no dicionário aparece em português. Nomes, conversas e notícias não passam por
   aqui: o elemento leva translate="no". Serve também ao Electron (menus), por require. */
(function(raiz){
  var KEY='hidra-idioma',PADRAO='pt';
  var LISTA=[{id:'pt',nome:'Português',loc:'pt-BR'},{id:'en',nome:'English',loc:'en-US'},{id:'de',nome:'Deutsch',loc:'de-DE'},{id:'ru',nome:'Русский',loc:'ru-RU'},{id:'ja',nome:'日本語',loc:'ja-JP'}];
  var existe=function(id){return LISTA.some(function(l){return l.id===id;});};
  var DIC={},atual=PADRAO,cache=new Map(),LETRAS=/[A-Za-zÀ-ú]{2}/;

  function registrar(id,textos){
    var modelos=Object.keys(textos).filter(function(k){return k.indexOf('{}')>=0;}).map(function(k){
      return {tam:k.replace(/\{\}/g,'').length,item:/(^|\s)·(\s|$)/.test(k),re:new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'([\\s\\S]+?)')+'$'),para:textos[k]};
    }).sort(function(a,b){return b.tam-a.tam;});/* o mais específico primeiro */
    DIC[id]={textos:textos,modelos:modelos};
  }
  function junta(partes,n){var mudou=false,r=partes.map(function(p,i){if(i%2)return p;var t=um(p,n);if(t!==p)mudou=true;return t;});return mudou?r.join(''):null;}
  function modelo(c,n,item){
    var l=DIC[atual].modelos;for(var i=0;i<l.length;i++){if(item&&!l[i].item)continue;var x=l[i].re.exec(c);if(x){var k=0;return l[i].para.replace(/\{(\d*)\}/g,function(_,q){return um(x[q?+q:++k],n+1);});}}return null;
  }
  /* frase a frase, preferindo o maior trecho seguido que exista no dicionário */
  function frases(p,n){
    var t=DIC[atual].textos,out='',mudou=false;
    for(var i=0;i<p.length;){
      var r=null,j=p.length;if(i%2===0)for(;j>i;j-=2){if(i===0&&j===p.length)continue;var c=p.slice(i,j).join('');r=tem(t,c)?t[c]:modelo(c,n);if(r!=null)break;}
      if(r==null){out+=p[i];i++;}else{out+=r;i=j;mudou=true;}
    }
    return mudou?out:null;
  }
  var tem=function(t,c){return Object.prototype.hasOwnProperty.call(t,c);};
  /* texto inteiro; depois linha a linha, item a item (·), como modelo com {} e, por fim, frase a frase */
  function um(s,n){
    var m=/^(\s*(?:— )?)([\s\S]*?)(\s*▾?\s*)$/.exec(s),c=m[2],d=DIC[atual],r=null;if(!c||n>4||!LETRAS.test(c))return s;
    if(tem(d.textos,c))r=d.textos[c];
    else if(/\n/.test(c))r=junta(c.split(/(\n+)/),n+1);
    else if(/(^|\s)·(\s|$)/.test(c)){r=modelo(c,n,true);if(r==null)r=junta(c.split(/(\s*·\s*)/),n+1);}
    else{var q=/^([^:.]{2,40}): ([\s\S]+)$/.exec(c);r=q&&tem(d.textos,q[1])?d.textos[q[1]]+': '+um(q[2],n+1):modelo(c,n);/* "Rótulo: valor" ou modelo */
      if(r==null){var f=c.split(/((?<=[.!?…])\s+)/);if(f.length>1)r=frases(f,n+1);}}
    return r==null?s:m[1]+r+m[3];
  }
  function T(s){
    if(atual===PADRAO||s==null||!DIC[atual]||!LETRAS.test(s))return s;s=String(s);var r=cache.get(s);
    if(r===undefined){r=um(s,0);if(cache.size>4000)cache.clear();cache.set(s,r);}return r;
  }
  function usar(id){atual=existe(id)?id:PADRAO;cache.clear();}
  var locale=function(){return LISTA.filter(function(l){return l.id===atual;})[0].loc;};
  var api={LISTA:LISTA,registrar:registrar,T:T,atual:function(){return atual;},locale:locale};
  if(typeof module==='object'&&module.exports){/* Electron e testes */
    api.usar=function(id){if(existe(id)&&id!==PADRAO&&!DIC[id])registrar(id,require('./idiomas/'+id+'.js'));usar(id);};module.exports=api;return;
  }

  /* ---------- página ---------- */
  raiz.HidraIdioma=api;
  var doc=document,ATRS=['title','aria-label','placeholder','alt','label'],feitos=new WeakMap(),atrs=new WeakMap();
  function salvo(){try{var v=localStorage.getItem(KEY);if(existe(v))return v;}catch(e){}var n=String(navigator.language||'').slice(0,2).toLowerCase();return existe(n)?n:PADRAO;}
  var fora=function(e){return !e||!!e.closest('[translate=no],script,style,textarea');};
  /* guarda o original de cada texto: assim dá para trocar de idioma sem recarregar */
  function texto(no){
    var a=feitos.get(no),v=no.data;if(a&&a.saida===v&&a.em===atual)return;if(!a&&(atual===PADRAO||!LETRAS.test(v)))return;if(fora(no.parentElement))return;
    var orig=a&&a.saida===v?a.orig:v,s=T(orig);feitos.set(no,{orig:orig,saida:s,em:atual});if(s!==v)no.data=s;
  }
  /* o texto em português que está por trás do que aparece: é ele que o código compara e altera */
  api.original=function(e){var w=doc.createTreeWalker(e,4),s='',n;while((n=w.nextNode())){var a=feitos.get(n);s+=a&&a.saida===n.data?a.orig:n.data;}return s;};
  function atributo(e,n){
    var v=e.getAttribute(n);if(v==null)return;var g=atrs.get(e),a=g&&g[n];if(a&&a.saida===v&&a.em===atual)return;if(!a&&atual===PADRAO)return;if(fora(e))return;
    var orig=a&&a.saida===v?a.orig:v,s=T(orig);if(!g)atrs.set(e,g={});g[n]={orig:orig,saida:s,em:atual};if(s!==v)e.setAttribute(n,s);
  }
  function tudo(r){
    if(r.nodeType===3){texto(r);return;}if(r.nodeType!==1&&r.nodeType!==9)return;
    var w=doc.createTreeWalker(r,5),n=r;do{if(n.nodeType===3)texto(n);else if(n.nodeType===1)for(var i=0;i<ATRS.length;i++)if(n.hasAttribute(ATRS[i]))atributo(n,ATRS[i]);}while((n=w.nextNode()));
  }
  new MutationObserver(function(l){l.forEach(function(m){
    if(m.type==='characterData')texto(m.target);else if(m.type==='attributes')atributo(m.target,m.attributeName);else m.addedNodes.forEach(tudo);
  });}).observe(doc,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATRS});
  /* o que os gráficos e as placas escrevem no canvas */
  var P=CanvasRenderingContext2D.prototype;['fillText','strokeText','measureText'].forEach(function(f){var o=P[f];P[f]=function(t){if(atual!==PADRAO)arguments[0]=T(t);return o.apply(this,arguments);};});

  function aplicar(id){usar(id);doc.documentElement.lang=locale();tudo(doc);dispatchEvent(new CustomEvent('hidra:idioma',{detail:{id:atual}}));}
  function carregar(id,fn){if(id===PADRAO||DIC[id]){fn();return;}var s=doc.createElement('script');s.src='idiomas/'+id+'.js';s.onload=fn;doc.head.append(s);}
  api.escolher=function(id){if(!existe(id))return;try{localStorage.setItem(KEY,id);}catch(e){}carregar(id,function(){aplicar(id);});};
  addEventListener('storage',function(e){if(e.key===KEY){var id=salvo();carregar(id,function(){aplicar(id);});}});
  var ini=salvo();usar(ini);doc.documentElement.lang=locale();
  if(ini!==PADRAO)doc.write('<script src="idiomas/'+ini+'.js"><\/script>');/* antes do primeiro desenho da tela */
})(typeof window==='object'?window:null);
