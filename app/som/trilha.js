/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/* Trilha sonora do Hydra Node: música original gerada na hora, sem nenhum arquivo de áudio.
   Cada fundo tem uma playlist (som/faixas.js). Uma faixa é só uma receita: andamento, escala, acordes e camadas
   (teclado, baixo, bateria, cordas...). A melodia nasce de uma semente própria da faixa, então é sempre original.
   Embaixo da música corre o ambiente do fundo: gotas de chuva, sons cósmicos, zumbido de lâmpada. Nada de ruído de fundo. */
(function(){
  'use strict';
  var KV='hidra-som-volume',KM='hidra-som-mudo';
  var F=function(m){return 440*Math.pow(2,(m-69)/12);};
  function semente(n){return function(){n|=0;n=n+0x6D2B79F5|0;var t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  function hash(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}

  /* arquivos de áudio já decodificados, divididos entre o motor do app e o dos testes */
  var AUDIOS={};
  function carregar(url){var a=AUDIOS[url];if(a)return a.promessa;a=AUDIOS[url]={};
    a.promessa=fetch(url).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer();}).then(function(b){return new Promise(function(ok,no){new OfflineAudioContext(2,1,44100).decodeAudioData(b,ok,no);});}).then(function(b){a.buffer=b;return b;},function(e){delete AUDIOS[url];throw e;});return a.promessa;}

  /* ---------- O motor: tudo que toca, preso a um AudioContext (o real ou um offline, para os testes) ---------- */
  function criarMotor(c,saida){
    function filtro0(tipo,f,q){var x=c.createBiquadFilter();x.type=tipo;x.frequency.value=f;x.Q.value=q;return x;}
    var R=Math.random,mix=c.createGain(),bus=c.createGain(),ambBus=c.createGain(),revIn=c.createGain(),rev=c.createConvolver(),revOut=c.createGain();
    /* o eco passa por filtros: sem eles o agudo da sala vira um chiado em volta das notas longas */
    var revLp=filtro0('lowpass',2400,.5),revHp=filtro0('highpass',180,.5);
    bus.connect(mix);ambBus.connect(mix);revIn.connect(revHp);revHp.connect(rev);rev.connect(revLp);revLp.connect(revOut);revOut.connect(mix);mix.connect(saida);
    revOut.gain.value=.8;
    /* sala de reverberação: ruído que morre devagar, um pouco diferente em cada ouvido */
    (function(){var n=Math.floor(c.sampleRate*3.4),b=c.createBuffer(2,n,c.sampleRate);for(var k=0;k<2;k++){var d=b.getChannelData(k);var y=0;for(var i=0;i<n;i++){y=y*.6+(R()*2-1)*.4;d[i]=y*Math.pow(1-i/n,3.2);}}rev.buffer=b;})();
    var RUIDO=(function(){var n=c.sampleRate*2,b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);for(var i=0;i<n;i++)d[i]=R()*2-1;return b;})();
    /* oscilação lenta de fita: entorta de leve a afinação do teclado e da guitarra */
    var wow=c.createOscillator(),wowG=c.createGain();wow.frequency.value=.55;wowG.gain.value=5;wow.connect(wowG);wow.start();

    function ruido(t,dur){var s=c.createBufferSource();s.buffer=RUIDO;s.loop=true;s.start(t,R()*1.5);s.stop(t+dur);return s;}
    function filtro(tipo,f,q){var x=c.createBiquadFilter();x.type=tipo;x.frequency.value=f;if(q!=null)x.Q.value=q;return x;}

    var CURVAS={};function curva(k){if(CURVAS[k])return CURVAS[k];var n=1024,a=new Float32Array(n);for(var i=0;i<n;i++){var x=i/(n-1)*2-1;a[i]=Math.tanh(k*x)/Math.tanh(k);}return CURVAS[k]=a;}
    /* uma voz: osciladores somados, filtros e envelope (ataque, queda, sustentação, soltura) */
    function voz(o){
      var t=o.t,fim=t+o.dur+o.r+.1,soma=c.createGain(),g=c.createGain(),ponta=soma,oscs=[];
      o.ondas.forEach(function(w){var x=c.createOscillator(),gg=c.createGain();x.type=w.tipo;x.frequency.value=w.f;if(w.det)x.detune.value=w.det;gg.gain.value=w.g==null?1:w.g;
        if(o.wow){var k=c.createGain();k.gain.value=o.wow;wowG.connect(k);k.connect(x.detune);}
        if(o.vib){var l=c.createOscillator(),lg=c.createGain();l.frequency.value=5.2;lg.gain.value=o.vib;l.connect(lg);lg.connect(x.detune);l.start(t);l.stop(fim);}
        x.connect(gg);gg.connect(soma);x.start(t);x.stop(fim);oscs.push(x);});
      if(o.drive){var ws=c.createWaveShaper();ws.curve=curva(o.drive);ws.oversample='2x';ponta.connect(ws);ponta=ws;}
      if(o.hp){var h=filtro('highpass',o.hp);ponta.connect(h);ponta=h;}
      if(o.lp){var lp=filtro('lowpass',o.lp,o.lpQ==null?.7:o.lpQ);if(o.lpEnv){lp.frequency.setValueAtTime(o.lp*o.lpEnv,t);lp.frequency.setTargetAtTime(o.lp,t,o.d/2);}ponta.connect(lp);ponta=lp;}
      if(o.formantes)o.formantes.forEach(function(f){var b=filtro('bandpass',f[0],f[1]),bg=c.createGain();bg.gain.value=f[2];ponta.connect(b);b.connect(bg);bg.connect(g);});
      else ponta.connect(g);
      var p=o.pico,a=Math.min(o.a,o.dur*.9+.002);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(p,t+a);g.gain.setTargetAtTime(p*o.s,t+a,Math.max(.01,o.d/3));g.gain.setTargetAtTime(0,t+Math.max(o.dur,a),Math.max(.01,o.r/3));
      g.connect(o.out);
      oscs[0].onended=function(){try{g.disconnect();}catch(e){}};
    }

    var INST={
      keys:function(t,m,d,v,out){voz({t:t,dur:d,a:.006,d:1.3,s:.28,r:.7,pico:.2*v,ondas:[{tipo:'sine',f:F(m)},{tipo:'sine',f:F(m)*2.002,g:.22},{tipo:'triangle',f:F(m),g:.12}],lp:2400,wow:1,out:out});},
      piano:function(t,m,d,v,out){voz({t:t,dur:d,a:.003,d:1,s:.12,r:.6,pico:.22*v,ondas:[{tipo:'triangle',f:F(m)},{tipo:'sine',f:F(m)*2,g:.3},{tipo:'sine',f:F(m)*3.01,g:.08}],lp:3000,lpEnv:1.6,out:out});},
      caixa:function(t,m,d,v,out){voz({t:t,dur:d,a:.002,d:1.5,s:0,r:.9,pico:.16*v,ondas:[{tipo:'sine',f:F(m+12)},{tipo:'sine',f:F(m+24)*1.003,g:.28},{tipo:'sine',f:F(m+12)*4.2,g:.05}],out:out});},
      cravo:function(t,m,d,v,out){voz({t:t,dur:d,a:.002,d:.5,s:.05,r:.25,pico:.075*v,ondas:[{tipo:'sawtooth',f:F(m)},{tipo:'square',f:F(m)*1.004,g:.35},{tipo:'sawtooth',f:F(m+12),g:.25}],hp:420,lp:4000,lpEnv:1.7,out:out});},
      guitarra:function(t,m,d,v,out){voz({t:t,dur:d,a:.004,d:1.2,s:.25,r:.5,pico:.15*v,ondas:[{tipo:'triangle',f:F(m),det:-9},{tipo:'triangle',f:F(m),det:9},{tipo:'sawtooth',f:F(m),g:.2}],lp:1900,lpEnv:1.9,wow:2.4,out:out});},
      suja:function(t,m,d,v,out){voz({t:t,dur:d,a:.004,d:.9,s:.45,r:.35,pico:.07*v,ondas:[{tipo:'sawtooth',f:F(m),det:-6},{tipo:'sawtooth',f:F(m),det:6},{tipo:'square',f:F(m-12),g:.25}],drive:3,hp:110,lp:2300,lpEnv:1.5,wow:1.5,out:out});},
      pad:function(t,m,d,v,out){voz({t:t,dur:d,a:1.8,d:1,s:.85,r:2.6,pico:.055*v,ondas:[{tipo:'sawtooth',f:F(m),det:-12},{tipo:'triangle',f:F(m)},{tipo:'sawtooth',f:F(m),det:12}],lp:700,out:out});},
      cordas:function(t,m,d,v,out){voz({t:t,dur:d,a:.8,d:.6,s:.9,r:1.5,pico:.05*v,ondas:[{tipo:'sawtooth',f:F(m),det:-7},{tipo:'sawtooth',f:F(m),det:7},{tipo:'sawtooth',f:F(m+12),g:.3}],lp:2200,vib:7,out:out});},
      coro:function(t,m,d,v,out){voz({t:t,dur:d,a:1.3,d:.8,s:.9,r:2.2,pico:.11*v,ondas:[{tipo:'sawtooth',f:F(m),det:-6},{tipo:'sawtooth',f:F(m),det:6},{tipo:'sawtooth',f:F(m),det:0,g:.6}],vib:5,formantes:[[650,7,1],[1080,8,.7],[2650,10,.25]],out:out});},
      baixo:function(t,m,d,v,out){voz({t:t,dur:d,a:.012,d:.5,s:.55,r:.25,pico:.3*v,ondas:[{tipo:'sine',f:F(m)},{tipo:'triangle',f:F(m),g:.3}],lp:480,out:out});},
      orgao:function(t,m,d,v,out){voz({t:t,dur:d,a:.06,d:.3,s:1,r:.35,pico:.06*v,ondas:[{tipo:'sine',f:F(m)},{tipo:'sine',f:F(m)*2,g:.5},{tipo:'sine',f:F(m)*3,g:.22}],out:out});},
      /* sino: síntese FM, um oscilador entortando o outro */
      sino:function(t,m,d,v,out){var f=F(m),car=c.createOscillator(),mod=c.createOscillator(),mg=c.createGain(),g=c.createGain(),fim=t+3.5;
        car.frequency.value=f;mod.frequency.value=f*3.5;mg.gain.setValueAtTime(f*1.6,t);mg.gain.setTargetAtTime(0,t,.6);mod.connect(mg);mg.connect(car.frequency);
        g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.12*v,t+.003);g.gain.setTargetAtTime(0,t+.003,.8);car.connect(g);g.connect(out);
        car.start(t);mod.start(t);car.stop(fim);mod.stop(fim);car.onended=function(){try{g.disconnect();}catch(e){}};}
    };
    var BAT={
      k:function(t,v,out){var o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(140,t);o.frequency.exponentialRampToValueAtTime(42,t+.12);
        g.gain.setValueAtTime(.8*v,t);g.gain.exponentialRampToValueAtTime(.001,t+.42);o.connect(g);g.connect(out);o.start(t);o.stop(t+.45);},
      s:function(t,v,out){var n=ruido(t,.25),b=filtro('bandpass',1800,.8),g=c.createGain();g.gain.setValueAtTime(.32*v,t);g.gain.exponentialRampToValueAtTime(.001,t+.2);n.connect(b);b.connect(g);g.connect(out);
        var o=c.createOscillator(),og=c.createGain();o.type='triangle';o.frequency.value=185;og.gain.setValueAtTime(.18*v,t);og.gain.exponentialRampToValueAtTime(.001,t+.08);o.connect(og);og.connect(out);o.start(t);o.stop(t+.1);},
      h:function(t,v,out){var n=ruido(t,.08),b=filtro('highpass',7200),g=c.createGain();g.gain.setValueAtTime(.09*v,t);g.gain.exponentialRampToValueAtTime(.001,t+.045);n.connect(b);b.connect(g);g.connect(out);},
      r:function(t,v,out){var n=ruido(t,.06),b=filtro('bandpass',2700,6),g=c.createGain();g.gain.setValueAtTime(.5*v,t);g.gain.exponentialRampToValueAtTime(.001,t+.035);n.connect(b);b.connect(g);g.connect(out);},
      /* tambor grave, de clima épico */
      t:function(t,v,out){var o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(95,t);o.frequency.exponentialRampToValueAtTime(62,t+.3);
        g.gain.setValueAtTime(.55*v,t);g.gain.exponentialRampToValueAtTime(.001,t+.9);o.connect(g);g.connect(out);o.start(t);o.stop(t+1);
        var n=ruido(t,.2),b=filtro('lowpass',500),ng=c.createGain();ng.gain.setValueAtTime(.25*v,t);ng.gain.exponentialRampToValueAtTime(.001,t+.15);n.connect(b);b.connect(ng);ng.connect(out);}
    };

    /* ---------- Ambiente: camadas contínuas, cada uma com o seu volume ---------- */
    var AMB={},drones=[];
    function camadaAmb(nome){var g=c.createGain();g.gain.value=0;g.connect(ambBus);AMB[nome]=g;return g;}
    function lfo(f,prof,alvo,tipo){var o=c.createOscillator(),g=c.createGain();o.type=tipo||'sine';o.frequency.value=f;g.gain.value=prof;o.connect(g);g.connect(alvo);o.start();}
    (function(){
      /* chuva: só as gotas (pingos), notas curtas e suaves; nenhum ruído de fundo */
      camadaAmb('chuva');
      var co=camadaAmb('cosmos'),clp=filtro('lowpass',1300),trem=c.createGain();trem.gain.value=.05;lfo(.09,.02,trem.gain);clp.connect(trem);trem.connect(co);
      var cs=c.createGain();cs.gain.value=.6;trem.connect(cs);cs.connect(revIn);
      [[0,'sine',0],[7,'sine',4],[12,'sine',-5],[19,'sine',3]].forEach(function(x){var o=c.createOscillator();o.type=x[1];o.detune.value=x[2];o.frequency.value=F(33+x[0]);var g=c.createGain();g.gain.value=x[0]>12?.35:.8;lfo(.05+R()*.05,6,o.detune);o.connect(g);g.connect(clp);o.start();drones.push({o:o,i:x[0]});});
      var zu=camadaAmb('zumbido'),zo=c.createOscillator();zo.type='sawtooth';zo.frequency.value=120;var zb=filtro('bandpass',240,3),zg=c.createGain();zg.gain.value=.5;
      var zo2=c.createOscillator();zo2.type='square';zo2.frequency.value=120;var zb2=filtro('bandpass',3200,12),zg2=c.createGain();zg2.gain.value=.12;
      lfo(7.3,.08,zg.gain);lfo(.31,.06,zg.gain,'square');zo.connect(zb);zb.connect(zg);zg.connect(zu);zo2.connect(zb2);zb2.connect(zg2);zg2.connect(zu);zo.start();zo2.start();
    })();
    var nivel={chuva:0,cosmos:0,zumbido:0};
    function ambiente(n,rampa){for(var k in AMB){var v=n&&n[k]||0;nivel[k]=v;AMB[k].gain.cancelScheduledValues(c.currentTime);AMB[k].gain.setTargetAtTime(v,c.currentTime,(rampa||3)/3);}}
    /* gotas soltas e brilhos cósmicos: sorteados a cada passo da música */
    function pingos(t,dp){
      /* gota: um "plip" curto que cai de tom, como pingo na janela */
      var q=nivel.chuva*dp*6;while(q>0){if(R()<q){var tt=t+R()*dp,o=c.createOscillator(),g=c.createGain(),f0=700+R()*1100;o.frequency.setValueAtTime(f0,tt);o.frequency.exponentialRampToValueAtTime(f0*.55,tt+.04);
        g.gain.setValueAtTime(0,tt);g.gain.linearRampToValueAtTime(.05*nivel.chuva*(.3+R()),tt+.003);g.gain.exponentialRampToValueAtTime(.0005,tt+.06);o.connect(g);g.connect(ambBus);o.start(tt);o.stop(tt+.08);}q-=1;}
      if(nivel.cosmos>0&&faixa&&!faixa.tr.arquivo&&R()<dp*.11*nivel.cosmos/.3){var tr=faixa.tr,g2=c.createGain();g2.gain.value=nivel.cosmos*1.4;g2.connect(revIn);g2.connect(ambBus);
        INST.sino(t+R()*dp,grau(tr,(R()*7|0)+7,1),2,.35,g2);setTimeout(function(){try{g2.disconnect();}catch(e){}},8000);}
    }

    /* ---------- Sequenciador ---------- */
    function grau(tr,g,oit){var L=tr.escala.length,o=Math.floor(g/L);return tr.tom+tr.escala[((g%L)+L)%L]+12*(o+(oit||0));}
    function motivo(tr,Rm){
      var m=tr.melodia||{},ppb=tr.compasso*4,ev=[],g=m.inicio==null?4:m.inicio,ritmos=m.ritmos||[2,2,4,4,4,6,8],dens=m.densidade==null?.7:m.densidade,lo=m.min==null?0:m.min,hi=m.max==null?11:m.max;
      for(var b=0;b<4;b++){var s=0;while(s<ppb){var d=ritmos[Rm()*ritmos.length|0];if(s+d>ppb)d=ppb-s;
        var ultimo=b===3&&s>=ppb/2;if(Rm()<dens&&!(ultimo&&Rm()<.6)){ev.push({b:b,s:s,d:d,g:g});var r=Rm();g+=r<.34?1:r<.68?-1:r<.8?2:r<.92?-2:r<.96?4:0;if(g>hi)g-=3;if(g<lo)g+=3;}s+=d;}}
      return ev;
    }
    /* ---------- Faixas gravadas (com licença do autor, em som/licenciadas) ----------
       O app toca o arquivo como um remix: mais lento e mais grave (velocidade), abafado (filtro),
       com eco de corredor (eco) e a oscilação de fita. */
    function montarArquivo(tr,t){
      var hp=filtro('highpass',70),lp=filtro('lowpass',tr.filtro||2400,.5),g=c.createGain(),s=c.createGain(),src=c.createBufferSource(),w=c.createGain(),no={tr:tr,g:g,cam:[],src:src,fim:Infinity};
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(tr.ganho||1,t+3);s.gain.value=tr.eco==null?.5:tr.eco;
      src.connect(hp);hp.connect(lp);lp.connect(g);g.connect(bus);lp.connect(s);s.connect(revIn);w.gain.value=tr.fita==null?2:tr.fita;wowG.connect(w);w.connect(src.detune);
      var tocar=function(b){if(faixa!==no)return;var v=tr.velocidade||1,ini=Math.max(t,c.currentTime+.05);src.buffer=b;src.loop=true;src.loopStart=Math.min(.05,b.duration/4);src.loopEnd=Math.max(src.loopStart+.1,b.duration-.05);
        src.playbackRate.value=v;src.start(ini,src.loopStart);no.fim=ini+(src.loopEnd-src.loopStart)/v*(tr.voltas||2)-2;};
      no.iniciar=function(){var pronto=AUDIOS[tr.arquivo];if(pronto&&pronto.buffer)tocar(pronto.buffer);else carregar(tr.arquivo).then(tocar,function(e){console.warn('[Hydra Node] trilha:',tr.arquivo,e&&e.message);no.fim=0;});};
      return no;
    }
    var faixa=null,prox=0,passo=0,aoTrocar=null,lista=null,pos=0;
    function montarFaixa(tr,t){
      var lp=filtro('lowpass',tr.filtro||2200,.5),g=c.createGain(),Rs=semente(hash(tr.id));
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(tr.ganho||1,t+3);lp.connect(g);g.connect(bus);
      var cam=tr.camadas.map(function(k){var o=c.createGain();o.gain.value=k.vol==null?1:k.vol;o.connect(lp);if(k.rev){var s=c.createGain();s.gain.value=k.rev;o.connect(s);s.connect(revIn);}return {k:k,out:o,arp:0};});
      if(tr.tom!=null)drones.forEach(function(x){x.o.frequency.setTargetAtTime(F(tr.tom-12+x.i),t,2);});
      return {tr:tr,lp:lp,g:g,cam:cam,A:motivo(tr,Rs),B:motivo(tr,Rs)};
    }
    function tocar(tr,t){
      if(faixa){var velho=faixa;if(velho.src)try{velho.src.stop(t+4.5);}catch(e){}velho.g.gain.cancelScheduledValues(t);velho.g.gain.setValueAtTime(velho.g.gain.value,t);velho.g.gain.linearRampToValueAtTime(0,t+4);setTimeout(function(){try{velho.g.disconnect();}catch(e){}},9000);}
      faixa=tr.arquivo?montarArquivo(tr,t):montarFaixa(tr,t);if(faixa.iniciar)faixa.iniciar();passo=0;prox=t;if(aoTrocar)aoTrocar(tr);
    }
    function acorde(tr,b){return tr.acordes[b%tr.acordes.length];}
    function tons(tr,ac,sete){return tr.quintas?[ac,ac+4,ac+7]:sete?[ac,ac+2,ac+4,ac+6]:[ac,ac+2,ac+4];}
    function perto(tr,g,ac){/* a nota de tempo forte encosta na nota do acorde mais próxima */
      var L=tr.escala.length,best=g,dist=99;for(var x=g-3;x<=g+3;x++){var r=((x-ac)%L+L)%L;if((r===0||r===2||r===4)&&Math.abs(x-g)<dist){dist=Math.abs(x-g);best=x;}}return best;}
    function passoMusica(t){
      if(faixa.tr.arquivo){if(t>=faixa.fim&&lista){pos=(pos+1)%lista.length;tocar(lista[pos],t);}if(faixa.tr.arquivo){pingos(t,.25);return .25;}}
      var f=faixa,tr=f.tr,ppb=tr.compasso*4,s=passo%ppb,b=Math.floor(passo/ppb),dp=60/tr.bpm/4;
      if(s===0&&b>=tr.barras&&lista){pos=(pos+1)%lista.length;tocar(lista[pos],t);f=faixa;tr=f.tr;ppb=tr.compasso*4;s=0;b=0;dp=60/tr.bpm/4;}
      var tt=t+(s%2===1?(tr.swing||0)*dp*.66:0),ac=acorde(tr,b),hum=function(){return .82+R()*.3;};
      f.cam.forEach(function(L){var k=L.k;if(b<(k.entra||0)||(k.sai!=null&&b>=k.sai))return;if(k.cada&&Math.floor(b/k.cada)%2===1&&k.alterna)return;
        var j=Math.max(0,tt+(R()-.5)*.012),inst=INST[k.inst];
        if(k.parte==='acordes'){var cada=(k.batidas||tr.compasso)*4;if(s%cada===0)tons(tr,ac,tr.sete).forEach(function(g,i){inst(j+i*(k.dedilhar||0),grau(tr,g,k.oit),cada*dp*(k.legato||1),(k.v||1)*hum(),L.out);});}
        else if(k.parte==='batida'){var cb=k.padrao.charAt(s);if(cb==='x'||cb==='o'){var vb=(cb==='x'?1:.6)*(k.v||1)*hum(),db=(k.dur||2)*dp;tons(tr,ac,tr.sete).forEach(function(g,i){inst(j+i*(k.dedilhar||.012),grau(tr,g,k.oit),db,vb,L.out);});}}
        else if(k.parte==='arpejo'){var a=4/k.div;if(s%a===0){var i=L.arp++,p=k.padrao[i%k.padrao.length];if(p!=null){var tn=tons(tr,ac,tr.sete),g=tn[p%tn.length]+Math.floor(p/tn.length)*tr.escala.length;inst(j,grau(tr,g,k.oit),a*dp*(k.legato||1.5),(k.v||1)*hum()*(i%k.padrao.length===0?1.1:.9),L.out);}}}
        else if(k.parte==='baixo'){var ch=k.padrao.charAt(s);if(ch&&ch!=='.'){var gb=ch==='q'?ac+4:ch==='t'?ac+2:ac,ob=ch==='o'?1:0;inst(j,grau(tr,gb,(k.oit==null?-1:k.oit)+ob),(k.dur||4)*dp,(k.v||1)*hum(),L.out);}}
        else if(k.parte==='melodia'){var fr=Math.floor(b/4),mot=fr%4===2?f.B:f.A,Rv=semente(hash(tr.id)+fr*7919+s);mot.forEach(function(e){if(e.b!==b%4||e.s!==s)return;if(fr%4!==0&&Rv()<(k.solta==null?.12:k.solta))return;
          var g=e.g+(fr%4===3&&Rv()<.3?(Rv()<.5?1:-1):0);if(s%4===0)g=perto(tr,g,ac);inst(j,grau(tr,g,k.oit==null?1:k.oit),e.d*dp*(k.legato||1.1),(k.v||1)*hum(),L.out);});}
        else if(k.parte==='bateria'){['k','s','h','r','t'].forEach(function(n){var ch=(k[n]||'').charAt(s);if(ch==='x'||ch==='o')BAT[n](j,(ch==='x'?1:.5)*(k.v||1)*hum(),L.out);});}
      });
      pingos(t,dp);
      passo++;return dp;
    }
    return {
      ambiente:ambiente,
      playlist:function(fs,inicio,t){lista=fs;pos=inicio%fs.length;tocar(fs[pos],t==null?c.currentTime+.1:t);},
      /* agenda tudo que cai antes do limite e devolve até onde chegou */
      agendar:function(ate){if(!faixa)return;if(prox<c.currentTime)prox=c.currentTime+.05;while(prox<ate)prox+=passoMusica(prox);},
      aoTrocar:function(fn){aoTrocar=fn;},
      faixa:function(){return faixa&&faixa.tr;}
    };
  }

  /* ---------- A trilha do programa ---------- */
  var vol=.4,mudo=false;
  try{var v=parseFloat(localStorage.getItem(KV));if(v>=0&&v<=1)vol=v;mudo=localStorage.getItem(KM)==='1';}catch(e){}
  var ctx=null,mestre=null,motor=null,fundoAtual=null,modoAtual=null,timer=0,atual=null;
  var duck=1,ganho=function(){return mudo?0:vol*vol*1.6*duck;};
  /* compressor no fim: segura os picos quando o volume está alto */
  function saidaDe(c){var comp=c.createDynamicsCompressor();comp.threshold.value=-14;comp.knee.value=6;comp.ratio.value=8;comp.attack.value=.005;comp.release.value=.25;comp.connect(c.destination);var g=c.createGain();g.connect(comp);return g;}
  function avisar(){dispatchEvent(new CustomEvent('hidra:som',{detail:{volume:vol,mudo:mudo,faixa:atual&&atual.nome}}));}
  function playlistDe(id){var P=window.HIDRA_FAIXAS||{};return P[id]||P.salao;}
  function ambienteDe(p,modo){var a=p.ambiente||{};return a.claro||a.escuro?(a[modo]||a.claro||a.escuro):a;}
  function trocarFundo(id,modo){
    if(!motor)return;var p=playlistDe(id);if(!p)return;
    motor.ambiente(ambienteDe(p,modo),4);
    if(id!==fundoAtual)motor.playlist(p.faixas,p.inicio!=null?p.inicio:Math.random()*p.faixas.length|0);
    fundoAtual=id;modoAtual=modo;
  }
  function laco(){if(!motor||ctx.state!=='running')return;motor.agendar(ctx.currentTime+(document.hidden?3.5:.4));}
  function iniciar(){
    if(ctx)return;
    try{ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'playback'});}catch(e){return;}
    mestre=saidaDe(ctx);mestre.gain.value=ganho();
    motor=criarMotor(ctx,mestre);motor.aoTrocar(function(tr){atual=tr;avisar();});
    var F0=window.HidraFundo;trocarFundo(F0?F0.atual():'salao',F0?F0.modo():'claro');
    if(mudo)ctx.suspend();
    timer=setInterval(laco,60);
    /* sem permissão para tocar sozinho, a música começa no primeiro clique */
    var destravar=function(){if(!mudo&&ctx.state==='suspended')ctx.resume();removeEventListener('pointerdown',destravar,true);removeEventListener('keydown',destravar,true);};
    addEventListener('pointerdown',destravar,true);addEventListener('keydown',destravar,true);
    if(!mudo&&ctx.state==='suspended')ctx.resume().catch(function(){});
    addEventListener('hidra:fundo',function(e){var d=e.detail||{};trocarFundo(d.id,d.modo);});
    avisar();
  }
  function aplicarGanho(){if(!ctx)return;var t=ctx.currentTime;mestre.gain.cancelScheduledValues(t);mestre.gain.setValueAtTime(mestre.gain.value,t);mestre.gain.linearRampToValueAtTime(ganho(),t+.25);}
  window.HidraSom={
    iniciar:iniciar,
    volume:function(){return vol;},
    mudo:function(){return mudo;},
    faixa:function(){return atual&&atual.nome;},
    estado:function(){return ctx?ctx.state:'desligado';},
    definirVolume:function(v){vol=Math.max(0,Math.min(1,+v||0));try{localStorage.setItem(KV,String(vol));}catch(e){}aplicarGanho();avisar();},
    definirMudo:function(m){mudo=!!m;try{localStorage.setItem(KM,mudo?'1':'0');}catch(e){}
      if(ctx){if(mudo){aplicarGanho();setTimeout(function(){if(mudo)ctx.suspend();},300);}else{ctx.resume().then(aplicarGanho);}}avisar();},
    alternar:function(){this.definirMudo(!mudo);},
    /* a música abaixa enquanto o Diretor fala */
    abaixar:function(s){duck=s?.4:1;if(!ctx)return;var t=ctx.currentTime;mestre.gain.cancelScheduledValues(t);mestre.gain.setValueAtTime(mestre.gain.value,t);mestre.gain.linearRampToValueAtTime(ganho(),t+(s?.3:1.2));},
    /* para os testes: toca uma faixa num AudioContext offline e devolve o áudio */
    renderizar:function(fundo,i,seg,sem){var p=playlistDe(fundo),tr0=p.faixas[i];if(tr0.arquivo&&!(AUDIOS[tr0.arquivo]&&AUDIOS[tr0.arquivo].buffer)){var self=this;return carregar(tr0.arquivo).then(function(){return self.renderizar(fundo,i,seg,sem);});}
      var oc=new OfflineAudioContext(2,Math.ceil(44100*seg),44100),g=saidaDe(oc);g.gain.value=.4*.4*1.6;
      var m=criarMotor(oc,g);m.ambiente(sem?{}:ambienteDe(p,'escuro'),.01);m.playlist([p.faixas[i]],0,0);m.agendar(seg);return oc.startRendering();},
    _criarMotor:criarMotor
  };
})();
