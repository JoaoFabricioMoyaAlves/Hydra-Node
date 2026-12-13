/*! Hidra - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/* Tela de fundo "Backrooms": um andar vazio de escritório que não acaba, com papel de parede amarelo, carpete e luz fria de teto.
   Tudo é desenhado aqui, sem imagens de fora. A luz é calculada uma vez, lâmpada por lâmpada e com a sombra das paredes, e gravada
   nos vértices: o cenário tem profundidade e quase não pesa na placa de vídeo. */
import * as THREE from 'three';

const ALT=2.95,FUNDO=-46,LADO=13,FRENTE=7;
/* paredes: [x0, x1, z0, z1]. O meio fica livre: é o palco e o corredor que some ao longe. Entre -8,5 e -11 e em -21 há passagens de lado a lado */
const BLOCOS=[[-6.4,-3.35,-3.7,7],[3.3,6.4,-2.7,7],
 [-5.2,-2,-8.5,-6.1],[2.35,5.6,-8.5,-5],[-4.4,-1.75,-14.2,-11.2],[2,4.3,-13,-11],[1.9,5.2,-19.6,-15],[-5.2,-1.85,-20,-16.6],
 [-1.35,-.55,-25.6,-24.6],[1.7,4.6,-27.5,-22.4],[-5.4,-2.2,-28.5,-22.2],[1.9,5,-35,-30],[-4.6,-1.8,-36.5,-31.2],[.9,3.8,-42,-38.5],[-5,-1.6,-43,-39.5],
 [-11,-8.2,-4.8,-.5],[-9.6,-7,-13,-9.4],[-11.4,-7.6,-22,-17.6],[-10,-7.4,-32,-26],[8,11,-5.6,-1.2],[7.2,9.8,-12.4,-9],[7.6,11,-21.5,-16],[7,10,-31,-25.4]];
/* lâmpadas: [x, z, força]. 0 = queimada; a que tem um quarto valor falha de vez em quando */
const LAMPADAS=[[.15,4.6,.7],[.15,1.6,.7],[.15,-1.6,.55],[.15,-4.6,1.1],[.15,-7.4,1],[.15,-10,1,1],[.15,-12.8,.9],[.15,-15.8,1],[.15,-18.6,0],[.15,-21.4,1],[.15,-24.4,1.2],[.15,-27.4,1.3],[.15,-30.6,0],[.15,-34,1],[.15,-37.4,.8],[.15,-41,.9],
 [-4.6,-4.9,.5],[4.6,-3.8,.35],[-6.2,-9.9,.8],[6,-9.8,.9],[-6.3,-15.2,0],[6.2,-14,.7],[-6.4,-21.2,.9],[6.2,-21,.8],[-6.6,-29.8,.8],[6,-28.8,.6],[-9.6,-7.2,.5],[9.4,-7.4,.6],[-9.6,-15.2,.6],[9,-14.2,.5]];

const sorteio=s=>()=>((s=Math.imul(s^s>>>15,2246822507)+0x9e3779b9|0)>>>0)/4294967296;/* sempre igual: o lugar não muda a cada abertura */
const rnd=sorteio(20261213);
/* ruído suave em metros: manchas de umidade e desgaste, para nada parecer repetido */
const semente=Array.from({length:4096},rnd),em=(i,j)=>semente[(i*73856093^j*19349663)&4095];
function ruido(x,y){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return (em(i,j)*(1-u)+em(i+1,j)*u)*(1-v)+(em(i,j+1)*(1-u)+em(i+1,j+1)*u)*v;}

function tela(w,h,draw,aniso){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=aniso;return t;}
function graos(x,w,h,qt,cores,r0,r1,a0,a1){for(let i=0;i<qt;i++){x.globalAlpha=a0+rnd()*(a1-a0);x.fillStyle=cores[rnd()*cores.length|0];x.fillRect(rnd()*w,rnd()*h,r0+rnd()*(r1-r0),r0+rnd()*(r1-r0));}x.globalAlpha=1;}
const papel=(x,w,h)=>{x.fillStyle='#c8b562';x.fillRect(0,0,w,h);const n=8,p=w/n;
 for(let i=0;i<n;i++){x.fillStyle=i%2?'rgba(120,98,30,.13)':'rgba(255,240,170,.08)';x.fillRect(i*p,0,p,h);}
 x.strokeStyle='rgba(112,90,26,.42)';x.lineWidth=2.4;x.lineJoin='round';for(let i=0;i<n;i++)for(let j=-1;j<9;j++){const a=i*p+p/2,b=j*p+(i%2?p/2:0);x.beginPath();x.moveTo(a-p*.24,b+p*.62);x.lineTo(a,b+p*.36);x.lineTo(a+p*.24,b+p*.62);x.moveTo(a,b+p*.66);x.lineTo(a,b+p*.86);x.stroke();}
 graos(x,w,h,5200,['#8d7a30','#e3d38c','#a08b3c'],1,2.4,.05,.18);};
const carpete=(x,w,h)=>{x.fillStyle='#8f7d42';x.fillRect(0,0,w,h);graos(x,w,h,26000,['#5c4d22','#b8a565','#75652f','#a39050'],1,3,.18,.5);};
const forro=(x,w,h)=>{x.fillStyle='#b9ad7c';x.fillRect(0,0,w,h);graos(x,w,h,5200,['#7d734a','#d9cfa0','#6c6340'],1,2.6,.12,.42);const p=w/2;
 for(let i=0;i<2;i++)for(let j=0;j<2;j++){x.strokeStyle='#5f5736';x.lineWidth=5;x.strokeRect(i*p,j*p,p,p);x.strokeStyle='rgba(240,230,185,.45)';x.lineWidth=1.5;x.strokeRect(i*p+5,j*p+5,p-10,p-10);}};
const luminaria=(x,w,h)=>{x.fillStyle='#4e4a33';x.fillRect(0,0,w,h);for(let i=0;i<4;i++){const c=(i+.5)*w/4,g=x.createLinearGradient(c-w*.1,0,c+w*.1,0);g.addColorStop(0,'#6d694a');g.addColorStop(.3,'#fffdf0');g.addColorStop(.7,'#fffdf0');g.addColorStop(1,'#6d694a');x.fillStyle=g;x.fillRect(c-w*.1,h*.04,w*.2,h*.92);}};

/* a linha entre dois pontos do chão passa por dentro de alguma parede? As paredes vão do piso ao teto, então basta olhar de cima */
function tapado(blocos,ax,az,bx,bz){const dx=bx-ax,dz=bz-az;
 for(const [x0,x1,z0,z1] of blocos){let a=.002,b=.998;
  if(Math.abs(dx)<1e-6){if(ax<=x0||ax>=x1)continue;}else{let p=(x0-ax)/dx,q=(x1-ax)/dx;if(p>q)[p,q]=[q,p];a=Math.max(a,p);b=Math.min(b,q);}
  if(Math.abs(dz)<1e-6){if(az<=z0||az>=z1)continue;}else{let p=(z0-az)/dz,q=(z1-az)/dz;if(p>q)[p,q]=[q,p];a=Math.max(a,p);b=Math.min(b,q);}
  if(a<b)return true;}
 return false;}
/* só as paredes ao alcance de uma lâmpada (9,5 m) contam: a lista sai pronta por quadra de 4 m */
function vizinhos(lugar,x,z){const i=Math.floor(x/4),j=Math.floor(z/4),q=lugar.quadras||(lugar.quadras=new Map()),k=i*4096+j;let l=q.get(k);if(!l)q.set(k,l=lugar.blocos.filter(b=>b[1]>i*4-9.6&&b[0]<i*4+13.6&&b[3]>j*4-9.6&&b[2]<j*4+13.6));return l;}
/* lugar = {blocos, lampadas}. Luz que chega num ponto: [firme, da lâmpada que falha] */
function luzEm(lugar,x,y,z,nx,ny,nz){let s=0,f=0;const {lampadas}=lugar,blocos=vizinhos(lugar,x,z);
 for(const [lx,lz,I,falha] of lampadas){if(!I)continue;const dx=lx-x,dz=lz-z,dy=ALT-.03-y,d2=dx*dx+dz*dz+dy*dy;if(d2>90)continue;const d=Math.sqrt(d2)||1,cn=(dx*nx+dy*ny+dz*nz)/d;
  /* o teto só recebe o rebote, que é fraco e se espalha */
  const c=ny<0?1.05/(1+dx*dx*1.1+dz*dz*.8):Math.max(0,cn)*(.25+.75*dy/d);if(c<=0)continue;
  let v=0;for(const p of [-.55,.55])if(!tapado(blocos,x+nx*.03,z+nz*.03,lx,lz+p))v+=.5;if(!v)continue;
  const e=I*c*v*2.9/(d2+.9);if(falha)f+=e;else s+=e;}
 return [s,f];}
/* canto escuro: perto do rodapé, do teto e das quinas chega menos luz */
function perto(blocos,x,z){let m=9;for(const [x0,x1,z0,z1] of blocos){const a=Math.max(x0-x,0,x-x1),b=Math.max(z0-z,0,z-z1);m=Math.min(m,Math.hypot(a,b));}return m;}

/** Junta retângulos subdivididos numa malha só, com a luz gravada em cada vértice. */
function malha(lugar,PASSO=.4){const pos=[],nor=[],centro=[],uv=[],cor=[],fal=[],idx=[];
 return {por(o,u,v,n,w,h,esc,oc,meio=[0,0]){const a=Math.max(1,Math.ceil(w/PASSO)),b=Math.max(1,Math.ceil(h/PASSO)),ini=pos.length/3,certo=(u[1]*v[2]-u[2]*v[1])*n[0]+(u[2]*v[0]-u[0]*v[2])*n[1]+(u[0]*v[1]-u[1]*v[0])*n[2]>0;
   for(let j=0;j<=b;j++)for(let i=0;i<=a;i++){const s=i/a*w,t=j/b*h,x=o[0]+u[0]*s+v[0]*t,y=o[1]+u[1]*s+v[1]*t,z=o[2]+u[2]*s+v[2]*t,[l,f]=luzEm(lugar,x,y,z,...n),k=oc(x,y,z),mx=n[0]?z:x,my=n[1]?z:y;
    const m=.74+.38*ruido(mx*.55+7,my*.45+(n[0]?31:n[2]?57:3))+.1*ruido(mx*2.1,my*1.9);
    pos.push(x,y,z);uv.push(mx/esc,my/esc);const c=(.03+l)*k*m;cor.push(c*1.04,c,c*.8);fal.push(f*k*m);centro.push(...meio);nor.push(...n);}
   for(let j=0;j<b;j++)for(let i=0;i<a;i++){const p=ini+j*(a+1)+i;if(certo)idx.push(p,p+1,p+a+1,p+1,p+a+2,p+a+1);else idx.push(p,p+a+1,p+1,p+1,p+a+1,p+a+2);}},
  pronta(mat){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(cor,3));g.setAttribute('falha',new THREE.Float32BufferAttribute(fal,1));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('centro',new THREE.Float32BufferAttribute(centro,2));g.setIndex(idx);const m=new THREE.Mesh(g,mat);m.matrixAutoUpdate=false;return m;}};}
()=>0||""
/** O vulto: uma figura alta feita só de traços finos. andar(s) põe pernas e braços no balanço do passo (-1 a 1). */
function fazerVulto(){const vulto=new THREE.Group(),preto=new THREE.MeshBasicMaterial({color:0x050401}),pernas=[],bracos=[];vulto.visible=false;
 const traco=(pts,r,pai)=>{const m=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p))),14,r,5),preto);pai.add(m);return m;};
 traco([[0,1.2,0],[.05,1.5,.03],[-.04,1.8,0],[.02,2.1,.08]],.035,vulto);traco([[-.3,2.02,.04],[0,2.1,.06],[.3,2,.04]],.028,vulto);{const c=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),preto);c.scale.set(.8,1.25,.9);c.position.set(.04,2.34,.16);c.rotation.z=.25;vulto.add(c);}
 for(const s of [-1,1]){const p=new THREE.Group();p.position.set(0,1.22,s*.07);traco([[0,0,0],[.1,-.55,0],[-.05,-1.2,0]],.026,p);vulto.add(p);pernas.push(p);const b=new THREE.Group();b.position.set(0,2.02,s*.28);traco([[0,0,0],[-.06,-.6,s*.06],[.08,-1.3,0]],.02,b);vulto.add(b);bracos.push(b);}
 return {vulto,andar(s){pernas.forEach((g,i)=>{g.rotation.z=(i?-s:s)*.42;});bracos.forEach((g,i)=>{g.rotation.z=(i?s:-s)*.22;});}};}

/**
 * Monta o cenário do palco. Devolve {grupo, nevoa, luzes, quadro(T, dt, luz)}; luz (0 a 1) escurece o lugar quando há texto ou gráfico na frente.
 * calmo: sem piscar nem vulto, para quem pediu menos movimento ao sistema.
 */
export function criar({aniso=4,calmo=false}={}){
 const grupo=new THREE.Group(),un={luz:{value:1},pisca:{value:1}};
 const tinta=(map,cor=0xffffff)=>{const m=new THREE.MeshBasicMaterial({map,color:cor,vertexColors:true,side:THREE.DoubleSide});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uLuz:un.luz,uPisca:un.pisca});s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float falha;uniform float uPisca;uniform float uLuz;').replace('#include <color_vertex>','#include <color_vertex>\nvColor=(vColor+vec3(1.04,1.,.8)*falha*uPisca)*uLuz;');};return m;};
 const lugar={blocos:BLOCOS,lampadas:LAMPADAS},par=malha(lugar),rod=malha(lugar),chao=malha(lugar),teto=malha(lugar),quina=y=>.62+.38*Math.min(1,y/.35)*Math.min(1,(ALT-y)/.3+.35);
 const face=(o,u,n,w)=>{par.por(o,u,[0,1,0],n,w,ALT,1.05,(x,y)=>quina(y));
  rod.por([o[0]+n[0]*.018,0,o[2]+n[2]*.018],u,[0,1,0],n,w,.1,1,()=>.95);};
 for(const [x0,x1,z0,z1] of BLOCOS){const w=x1-x0,d=z1-z0;face([x0,0,z1],[1,0,0],[0,0,1],w);face([x0,0,z0],[0,0,1],[-1,0,0],d);face([x1,0,z0],[0,0,1],[1,0,0],d);}/* a face de trás nunca é vista */
 face([-LADO,0,FUNDO],[0,0,1],[1,0,0],FRENTE-FUNDO);face([LADO,0,FUNDO],[0,0,1],[-1,0,0],FRENTE-FUNDO);face([-LADO,0,FUNDO],[1,0,0],[0,0,1],LADO*2);
 const borda=(x,y,z)=>.5+.5*Math.min(1,perto(BLOCOS,x,z)/.7);
 chao.por([-LADO,0,FUNDO],[1,0,0],[0,0,1],[0,1,0],LADO*2,FRENTE-FUNDO,1.6,borda);teto.por([-LADO,ALT,FUNDO],[1,0,0],[0,0,1],[0,-1,0],LADO*2,FRENTE-FUNDO,1.2,borda);
 grupo.add(par.pronta(tinta(tela(512,512,papel,aniso))),rod.pronta(tinta(null,0x8a7838)),chao.pronta(tinta(tela(512,512,carpete,aniso))),teto.pronta(tinta(tela(512,512,forro,aniso))));

 /* luminárias: uma chamada para as firmes, uma para a que falha */
 const lg=new THREE.PlaneGeometry(.58,1.18).rotateX(Math.PI/2),lt=tela(128,256,luminaria,aniso),acesa=new THREE.MeshBasicMaterial({map:lt}),falhando=acesa.clone(),apagada=new THREE.MeshBasicMaterial({map:lt,color:0x2a2718}),mt=new THREE.Matrix4();
 for(const [mat,l] of [[acesa,LAMPADAS.filter(x=>x[2]&&!x[3])],[falhando,LAMPADAS.filter(x=>x[3])],[apagada,LAMPADAS.filter(x=>!x[2])]]){const im=new THREE.InstancedMesh(lg,mat,l.length);l.forEach(([x,z],i)=>im.setMatrixAt(i,mt.makeTranslation(x,ALT-.012,z)));im.frustumCulled=false;grupo.add(im);}
 /* a sombra do personagem no carpete */
 const sombra=new THREE.Mesh(new THREE.PlaneGeometry(9,9),new THREE.ShadowMaterial({color:0x140f02,opacity:.5}));sombra.rotation.x=-Math.PI/2;sombra.position.y=.006;sombra.receiveShadow=true;grupo.add(sombra);
 /* poeira no ar */
 const NP=160,pp=new Float32Array(NP*3);for(let i=0;i<NP;i++){pp[i*3]=(rnd()-.5)*8;pp[i*3+1]=rnd()*ALT;pp[i*3+2]=-9+rnd()*11;}
 const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pp,3));const po=new THREE.Points(pg,new THREE.PointsMaterial({size:.016,color:0xfff0b0,transparent:true,opacity:.35,depthWrite:false}));grupo.add(po);

 /* de vez em quando, lá no fundo, algo atravessa o corredor */
 const {vulto,andar}=fazerVulto();grupo.add(vulto);
 const PASSAGENS=[[-9.8,3.4],[-21.2,3.6]];let prox=35+Math.random()*50,cena=null;
 let falhaAte=0,proxFalha=4;
 const quente=new THREE.Color(1,.95,.74);
 return {grupo,nevoa:{cor:0x1a1605,densidade:.042},
  luzes:{ceu:1.5,ceuCor:0xd8c680,frente:[0xfff0c0,.95],spot:[0xfff2c8,7],sol:[0xfff0c4,1.1],rimA:5,rimB:2.2},
  vulto:true,
  quadro(T,dt,luz){
   un.luz.value+=(luz-un.luz.value)*Math.min(1,dt*2.5);let p=1;
   if(!calmo){if(T>proxFalha){falhaAte=T+.5+Math.random()*1.6;proxFalha=falhaAte+5+Math.random()*12;}if(T<falhaAte||cena)p=Math.sin(T*47)*Math.sin(T*31+1)>-.1?1:.12;
    for(let i=0;i<NP;i++){pp[i*3]+=Math.sin(T*.2+i)*.0012;pp[i*3+1]-=dt*.018;if(pp[i*3+1]<0)pp[i*3+1]=ALT;}pg.attributes.position.needsUpdate=true;
    if(this.vulto&&!cena&&T>prox){const [z,x]=PASSAGENS[Math.random()*2|0],lado=Math.random()<.5?-1:1;cena={z,x,lado,t:0};vulto.position.set(-x*lado,0,z);vulto.rotation.y=lado>0?0:Math.PI;vulto.visible=true;}
    if(cena){cena.t+=dt;const para=cena.t>2.6&&cena.t<4.2;if(!para)vulto.position.x+=cena.lado*dt*1.15;andar(para?0:Math.sin(cena.t*4.2));
     if(Math.abs(vulto.position.x)>cena.x+.3||!this.vulto){vulto.visible=false;cena=null;prox=T+70+Math.random()*110;}}}
   un.pisca.value=p;acesa.color.copy(quente).multiplyScalar(2.1*(.25+.75*un.luz.value));falhando.color.copy(acesa.color).multiplyScalar(p);},
  /** Só para conferir: chama o vulto já. */
  chamar(){prox=0;}};
}

/**
 * O mesmo andar visto de cima, para o mundo dos habitats: sem teto, com o labirinto em volta da área dos habitats.
 * livre = [x0, x1, z0, z1], o retângulo que eles ocupam; quando muda, o mundo chama de novo. raio = até onde vai o labirinto.
 * As paredes entre a câmera e os habitats se abaixam sozinhas, e todas se abaixam com o mapa aberto (modo Editar). Aqui a luz gravada soma com as luzes da cena, e cada habitat continua pintando o carpete.
 * Devolve {grupo, nevoa, luzes, quadro(T, dt, camera, alvo, aberto), soltar()}.
 */
let texMundo=null;
export function criarMundo({aniso=4,calmo=false,livre=[-6,6,-6,6],raio=44}={}){
 const grupo=new THREE.Group(),R=raio,[X0,X1,Z0,Z1]=livre,fora=(x0,x1,z0,z1,m)=>x0>X1+m||x1<X0-m||z0>Z1+m||z1<Z0-m,TXM=texMundo||(texMundo={papel:tela(512,512,papel,aniso),carpete:tela(512,512,carpete,aniso)}),blocos=[],lampadas=[],sorte=sorteio(77);
 /* quadras de 4,8 m: cada lado pode ter parede, e as que se tocam formam salas e corredores; de vez em quando, um pilar */
 const V=4.8,E=.22,poe=(...b)=>{if(fora(...b,2.4))blocos.push(b);};
 for(let i=-R;i<R;i+=V)for(let j=-R;j<R;j+=V){const a=sorte(),b=sorte(),p=sorte();if(a<.46)poe(i-E,i+V+E,j-E,j+E);if(b<.46)poe(i-E,i+E,j-E,j+V+E);if(p<.12)poe(i+1.7,i+3.1,j+1.7,j+3.1);}
 const dentro=(x,z)=>blocos.some(b=>x>b[0]-.3&&x<b[1]+.3&&z>b[2]-.7&&z<b[3]+.7);
 for(let x=-R+V/2;x<R;x+=V)for(let z=-R+V/2;z<R;z+=V){const f=sorte();if(!dentro(x,z))lampadas.push([x,z,f<.22?0:.6+f*.35,...(f>.93?[1]:[])]);}
 const lugar={blocos,lampadas},un={pisca:{value:1},olho:{value:new THREE.Vector2(0,1)},alvo:{value:new THREE.Vector2()},cam:{value:new THREE.Vector2()},aberto:{value:0}};
 /* abaixa = quanto a parede deste bloco desce, conforme o lado em que a câmera está */
 const CORTE='attribute vec2 centro;uniform vec2 uOlho;uniform vec2 uAlvo;uniform vec2 uCam;uniform float uAberto;float abaixa(vec2 c){return max(uAberto,max(smoothstep(-1.,3.,dot(c-uAlvo,uOlho)),1.-smoothstep(3.5,6.,distance(c,uCam))));}';
 const tinta=(map,cor,corta)=>{const m=new THREE.MeshLambertMaterial({map,color:cor,side:THREE.DoubleSide});m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uPisca:un.pisca,uOlho:un.olho,uAlvo:un.alvo,uCam:un.cam,uAberto:un.aberto});
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 color;attribute float falha;uniform float uPisca;varying vec3 vLuz;'+CORTE).replace('#include <begin_vertex>','#include <begin_vertex>\nvLuz=color+vec3(1.04,1.,.8)*falha*uPisca;'+(corta?'transformed.y*=mix(1.,.1,abaixa(centro));':''));
   s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vLuz;').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vLuz;');};m.customProgramCacheKey=()=>'backrooms'+corta;return m;};
 const par=malha(lugar,.75),rod=malha(lugar,1.5),topo=malha(lugar,9),chao=malha(lugar,.8),quina=y=>.6+.4*Math.min(1,y/.4);
 for(const [x0,x1,z0,z1] of blocos){const w=x1-x0,d=z1-z0,c=[(x0+x1)/2,(z0+z1)/2];
  for(const [o,u,n,l] of [[[x0,0,z1],[1,0,0],[0,0,1],w],[[x0,0,z0],[1,0,0],[0,0,-1],w],[[x0,0,z0],[0,0,1],[-1,0,0],d],[[x1,0,z0],[0,0,1],[1,0,0],d]]){par.por(o,u,[0,1,0],n,l,ALT,1.05,(x,y)=>quina(y),c);rod.por([o[0]+n[0]*.02,0,o[2]+n[2]*.02],u,[0,1,0],n,l,.12,1,()=>.95,c);}
  topo.por([x0,ALT,z0],[1,0,0],[0,0,1],[0,1,0],w,d,1,()=>.6,c);}
 chao.por([-R-4,0,-R-4],[1,0,0],[0,0,1],[0,1,0],R*2+8,R*2+8,1.6,(x,y,z)=>.5+.5*Math.min(1,perto(vizinhos(lugar,x,z),x,z)/.8));
 const piso=chao.pronta(tinta(TXM.carpete,0xa2a2a2,false));piso.receiveShadow=true;
 grupo.add(par.pronta(tinta(TXM.papel,0xc0c0c0,true)),rod.pronta(tinta(null,0x8a7838,true)),topo.pronta(tinta(null,0x5c5128,true)),piso);
 /* calhas de luz penduradas sobre os corredores; em cima do mapa fica só a luz, para não tampar os habitats */
 const calha=new THREE.BoxGeometry(.34,.05,1.15),penduradas=lampadas.filter(([x,z])=>fora(x,x,z,z,1.8)),mt=new THREE.Matrix4(),quente=new THREE.Color(1,.95,.74);let falhando=null;
 for(const [l,cor] of [[penduradas.filter(x=>x[2]&&!x[3]),1.5],[penduradas.filter(x=>x[3]),1.5],[penduradas.filter(x=>!x[2]),.05]]){if(!l.length)continue;const mat=new THREE.MeshBasicMaterial({color:quente.clone().multiplyScalar(cor)}),im=new THREE.InstancedMesh(calha,mat,l.length);
  mat.onBeforeCompile=s=>{Object.assign(s.uniforms,{uOlho:un.olho,uAlvo:un.alvo,uCam:un.cam,uAberto:un.aberto});s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform vec2 uOlho;uniform vec2 uAlvo;uniform vec2 uCam;uniform float uAberto;').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed*=1.-max(uAberto,max(smoothstep(-1.,3.,dot(instanceMatrix[3].xz-uAlvo,uOlho)),1.-smoothstep(3.5,6.,distance(instanceMatrix[3].xz,uCam))));');};
  l.forEach(([x,z],i)=>im.setMatrixAt(i,mt.makeTranslation(x,ALT-.1,z)));im.frustumCulled=false;grupo.add(im);if(l[0][3])falhando=mat;}
 const {vulto,andar}=fazerVulto();grupo.add(vulto);let prox=40+Math.random()*60,cena=null,falhaAte=0,proxFalha=5;
 return {grupo,nevoa:{cor:0x151103,perto:24,longe:56},luzes:{ceu:[0xe6d594,0x4a3f1c,1.15],lua:[0xfff0c4,1.25]},
  soltar(){grupo.traverse(o=>{if(o.geometry){o.geometry.dispose();o.material.dispose();}});},
  quadro(T,dt,camera,alvo,aberto){const dx=camera.position.x-alvo.x,dz=camera.position.z-alvo.z,d=Math.hypot(dx,dz)||1;un.olho.value.set(dx/d,dz/d);un.alvo.value.set(alvo.x,alvo.z);un.cam.value.set(camera.position.x,camera.position.z);un.aberto.value+=((aberto?1:0)-un.aberto.value)*Math.min(1,dt*5);if(calmo)return;
   if(T>proxFalha){falhaAte=T+.5+Math.random()*1.6;proxFalha=falhaAte+5+Math.random()*12;}const p=T<falhaAte&&Math.sin(T*47)*Math.sin(T*31+1)<-.1?.12:1;un.pisca.value=p;if(falhando)falhando.color.copy(quente).multiplyScalar(1.5*p);
   /* o vulto passa pela beira do mapa, do lado oposto ao da câmera */
   if(!cena&&T>prox){const emX=Math.abs(dz)>Math.abs(dx),lado=Math.random()<.5?-1:1,b=emX?(dz>0?Z0-1.3:Z1+1.3):(dx>0?X0-1.3:X1+1.3),meio=emX?(X0+X1)/2:(Z0+Z1)/2,ate=(emX?X1-X0:Z1-Z0)/2+4;cena={emX,lado,s:-ate,t:0,b,meio,ate};vulto.rotation.y=emX?(lado>0?0:Math.PI):(lado>0?-Math.PI/2:Math.PI/2);vulto.visible=true;}
   if(cena){cena.t+=dt;const para=cena.t>5&&cena.t<6.8;if(!para)cena.s+=dt*1.7;andar(para?0:Math.sin(cena.t*6));const a=cena.meio+cena.s*cena.lado;vulto.position.set(cena.emX?a:cena.b,0,cena.emX?cena.b:a);if(cena.s>cena.ate){vulto.visible=false;cena=null;prox=T+70+Math.random()*110;}}}};
}
