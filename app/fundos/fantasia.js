/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/* Tela de fundo "Dark Fantasy", em dois modos. Claro: noite azul de lua crescente, pinheiros e um castelo de torres finas na pedra.
   Escuro: céu preto com nebulosas, uma torre no alto do morro, o caminho rosa e o mato vermelho. Tudo é desenhado aqui, sem imagens de fora. */
import * as THREE from 'three';
import {sorteio,rnd,ruido,tela,graos,corte,foraDe,soltar} from './comum.js';

const MODOS={
 claro:{ceu:['#070d30','#173a96','#86aef5'],nevoa:0x3a5fae,relva:[0x16301f,0x2c5238],terra:0x6d5a44,pedra:0x5c5870,muro:0x34375a,telha:0x161c3c,janela:0xffb35a,luz:[-.55,.6,.55],luzCor:0xa8c4ff,sombra:0x1c2c66,
  mato:['#0d2415','#1c4a2a','#39774a','#8fd0a8'],pinho:['#02060a','#06130f','#0d241d','#2d5560'],arvore:[0x123528,0x1b4a38,0x0e2a30],copa:0x2a6a46,brilho:0xffe39a,
  luzes:{ceu:1.5,ceuCor:0x7f9fe8,frente:['#dfe8ff',1.05],spot:['#cfe0ff',6],sol:['#c4d6ff',1],rimA:6,rimB:4},mundo:{ceu:[0x8fadf0,0x16261f,1.5],lua:[0xd2e0ff,1.7]}},
 escuro:{ceu:['#020106','#07030f','#101a66'],nevoa:0x0a0822,relva:[0x07130f,0x143a34],terra:0xc24fa0,pedra:0x3a2a4a,muro:0x7a4a78,telha:0x2a1636,janela:0xff2a3c,luz:[.5,.55,.65],luzCor:0xff9ad8,sombra:0x1a0f3c,
  mato:['#2a0208','#7a0a16','#c81e28','#ff5a48'],pinho:['#010103','#050410','#0d0a22','#3a1c58'],arvore:[0x0c1526,0x161034,0x0a1a22],copa:0xa8141f,brilho:0xff6ad0,
  luzes:{ceu:1.15,ceuCor:0x7a4ac8,frente:['#ffd6f0',.95],spot:['#ff9ae0',5],sol:['#e6b8ff',.9],rimA:8,rimB:7},mundo:{ceu:[0x9a6ae8,0x1a1638,2.3],lua:[0xffb0e6,1.9]}}};
const suave=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const nuvem=(x,y)=>ruido(x,y)*.5+ruido(x*2.1+9,y*2.1)*.26+ruido(x*4.3,y*4.3+5)*.15+ruido(x*8.9+3,y*8.9)*.09;

/* ---- texturas ---- */
/* um valor que se repete sem emenda quando u vai de 0 a 1 */
const laco=(f,u,v)=>{const a=f(u,v),k=suave(.86,1,u);return k?a*(1-k)+f(u-1,v)*k:a;};
const N1=(u,v)=>nuvem(u*9+20,v*3.4+4),N2=(u,v)=>nuvem(u*7+70,v*5+30),N3=(u,v)=>nuvem(u*14+120,v*9+60);
/* o céu. O horizonte fica a 20% da altura, com montanhas ao longe já na cor da névoa */
const pintarCeu=(m,escuro)=>(x,w,h)=>{
 const c=document.createElement('canvas'),W=c.width=1024,H=c.height=256,y2=c.getContext('2d'),im=y2.createImageData(W,H),d=im.data,[c0,c1,c2]=m.ceu.map(k=>{const q=parseInt(k.slice(1),16);return [q>>16,q>>8&255,q&255];});
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){const u=i/W,v=1-j/H,e=Math.max(0,(v-.2)/.8),p=(j*W+i)*4,n1=laco(N1,u,v),n2=laco(N2,u,v),k=suave(0,.42,e),q=suave(.35,1,e);let r,g,b;
  if(escuro){/* nebulosa vermelha e violeta em cima, nuvens azuis perto do chão */
   const fo=.35+laco(N3,u,v)*1.3,neb=suave(.46,.74,n1)*suave(.08,.4,e),az=suave(.5,.75,n2)*suave(.02,.2,e)*(1-suave(.55,.95,e)*.5),nv=suave(.42,.62,n2)*(1-suave(.12,.34,e));
   r=neb*(fo*235*suave(.38,.62,n2)+60)+az*fo*36+nv*14;g=neb*fo*26+az*fo*30+nv*26;b=neb*fo*(60+190*suave(.62,.4,n2))+az*fo*210+nv*130;}
  else{const nv=suave(.46,.72,n1)*(1-suave(.6,1,e)*.6),s=suave(.5,.75,n2)*suave(.12,.4,e);r=nv*52-s*26;g=nv*58-s*30;b=nv*56-s*52;}
  [r,g,b].forEach((z,l)=>{const a=c2[l]+(c1[l]-c2[l])*k;d[p+l]=a+(c0[l]-a)*q+z;});d[p+3]=255;}
 y2.putImageData(im,0,0);x.imageSmoothingQuality='high';x.drawImage(c,0,0,w,h);
 for(let i=0;i<(escuro?2600:1500);i++){const a=rnd(),s=rnd(),y=(.76-rnd()*.76)*h,r=a>.97?1.7:a>.8?1.15:.7;x.globalAlpha=(.25+a*.75)*(escuro?1:suave(.75,.35,y/h));x.fillStyle=s<.12?(escuro?'#ffb0d8':'#bcd4ff'):s<.2?'#ffe9c8':'#fff';x.beginPath();x.arc(rnd()*w,y,r,0,7);x.fill();}
 /* estrelas grandes, com raios */
 const G=escuro?7:5;x.globalAlpha=.9;x.lineWidth=1.3;for(let i=0;i<G;i++){const a=(i+.2+rnd()*.6)/G*w,y=h*(.3+rnd()*.28),z=9+rnd()*13;
  for(const [dx,dy] of [[1,0],[0,1],[.45,.45],[.45,-.45]]){const l=x.createLinearGradient(a-dx*z,y-dy*z,a+dx*z,y+dy*z);l.addColorStop(0,'rgba(180,210,255,0)');l.addColorStop(.5,'#fff');l.addColorStop(1,'rgba(180,210,255,0)');x.strokeStyle=l;x.beginPath();x.moveTo(a-dx*z,y-dy*z);x.lineTo(a+dx*z,y+dy*z);x.stroke();}}
 x.globalAlpha=1;for(let k=0;k<3;k++){const f=a=>ruido(a*(7+k*5)+k*40+50,3)*.6+ruido(a*(26+k*9)+k*40+90,8)*.3+ruido(a*90+200,k)*.1;x.fillStyle='#'+new THREE.Color(m.nevoa).multiplyScalar([.9,.6,.4][k]).getHexString();
  x.beginPath();x.moveTo(0,h);for(let i=0;i<=w;i+=4)x.lineTo(i,h*(.82-(.15-k*.04)*laco(f,i/w,0)));x.lineTo(w,h);x.fill();}};
const lua=(x,n)=>{const g=x.createRadialGradient(n/2,n/2,n*.1,n/2,n/2,n/2);g.addColorStop(0,'rgba(120,165,255,.3)');g.addColorStop(.35,'rgba(80,130,255,.09)');g.addColorStop(1,'rgba(90,130,255,0)');x.fillStyle=g;x.fillRect(0,0,n,n);
 const c=document.createElement('canvas');c.width=c.height=n;const y=c.getContext('2d');y.fillStyle='#fff';y.beginPath();y.arc(n/2,n/2,n*.2,0,7);y.fill();y.globalCompositeOperation='destination-out';y.beginPath();y.arc(n*.44,n*.46,n*.185,0,7);y.fill();x.shadowColor='#bcd4ff';x.shadowBlur=n*.04;x.drawImage(c,0,0);};
/* um pinheiro de frente: galhos caídos, cheios de agulhas, com a ponta pegando a luz */
const pinheiro=cores=>(x,w,h)=>{x.lineCap='round';x.strokeStyle=cores[0];x.lineWidth=w*.03;x.beginPath();x.moveTo(w/2,h);x.lineTo(w/2,h*.04);x.stroke();
 for(let i=0;i<150;i++){const t=i/150,y=h*(.03+t*.9),l=w*(.03+.45*Math.pow(t,.8))*(.65+rnd()*.4),s=i%2?1:-1,cai=l*(.28+rnd()*.3),n=14+l*.26|0;
  for(let k=0;k<n;k++){const f=k/n,px=w/2+s*l*f,py=y+cai*f*f+(rnd()-.5)*3,a=(1-f*.6)*w*.035;x.strokeStyle=cores[f>.72&&rnd()<.35?3:f>.35?2:1];x.globalAlpha=.75+rnd()*.25;x.lineWidth=1+rnd()*1.6;
   x.beginPath();x.moveTo(px+s*a*(.3+rnd()),py+a*(.5+rnd()*1.3));x.lineTo(px,py);x.lineTo(px+s*a*(.6+rnd()*.6),py-a*rnd()*.5);x.stroke();}}x.globalAlpha=1;};
const moita=cores=>(x,w,h)=>{for(let r=0;r<4;r++)for(let i=0;i<520;i++){const a=rnd()*Math.PI,q=Math.sqrt(rnd())*(1-r*.1),px=w/2+Math.cos(a)*q*w*.46,py=h*.98-Math.sin(a)*q*h*(.86-.3*Math.abs(Math.cos(a)));if(rnd()<r*.18)continue;
 x.fillStyle=cores[r];x.globalAlpha=r===3?.5+rnd()*.4:.95;x.beginPath();x.ellipse(px,py,w*(.011+rnd()*.012),w*.007,rnd()*3,0,7);x.fill();}x.globalAlpha=1;};
const grama=(x,w,h)=>{x.fillStyle='#7c7c7c';x.fillRect(0,0,w,h);for(let i=0;i<9000;i++){const a=rnd()*w,b=rnd()*h,v=70+rnd()*165|0;x.strokeStyle='rgba('+v+','+v+','+v+',.5)';x.lineWidth=.8+rnd();x.beginPath();x.moveTo(a,b);x.lineTo(a+(rnd()-.5)*7,b-4-rnd()*9);x.stroke();}};
const lajes=(x,w,h)=>{x.fillStyle='#3c3c3c';x.fillRect(0,0,w,h);for(let j=0;j<8;j++)for(let i=-1;i<4;i++){const v=150+rnd()*95|0;x.fillStyle='rgb('+v+','+v+','+v+')';x.beginPath();x.roundRect(i*w/3+(j%2?w/6:0)+3,j*h/8+3,w/3-6,h/8-6,6);x.fill();}graos(x,w,h,2400,['#222','#fff'],1,3,.04,.16);};
const bruma=(x,w,h)=>{for(let i=0;i<46;i++){const a=w*(.2+rnd()*.6),b=h*(.4+rnd()*.2),r=h*(.14+rnd()*.24),g=x.createRadialGradient(a,b,0,a,b,r);g.addColorStop(0,'rgba(255,255,255,.12)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,w,h);}};
const ponto=(x,n)=>{const g=x.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);g.addColorStop(0,'#fff');g.addColorStop(.25,'rgba(255,255,255,.7)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,n,n);};
/* cada textura é desenhada uma vez por modo e serve ao palco e ao mundo. As do palco só quando ele pede */
const GUARDADAS={};
function texturas(modo,aniso){if(GUARDADAS[modo])return GUARDADAS[modo];const m=MODOS[modo],o={},FEITO={ceu:[2048,512,pintarCeu(m,modo==='escuro')],lua:[512,512,lua],pinho:[512,1024,pinheiro(m.pinho)],mato:[512,384,moita(m.mato)],grama:[512,512,grama],lajes:[256,512,lajes],bruma:[512,256,bruma],ponto:[64,64,ponto]};
 for(const k in FEITO){let t=null;Object.defineProperty(o,k,{get:()=>t||(t=tela(...FEITO[k],aniso))});}return GUARDADAS[modo]=o;}

/* ---- peças ---- */
/** Junta formas numa malha só, com a luz da noite já gravada em cada face. */
function pedreira(m){const pos=[],cor=[],L=new THREE.Vector3(...m.luz).normalize(),lc=new THREE.Color(m.luzCor),sb=new THREE.Color(m.sombra),n=new THREE.Vector3(),o=new THREE.Object3D();
 return {por(g,x,y,z,base,{s=[1,1,1],r=[0,0,0],jit=0}={}){o.position.set(x,y,z);o.scale.set(...s);o.rotation.set(...r);o.updateMatrix();const q=g.index?g.toNonIndexed():g.clone(),p=q.attributes.position,b=new THREE.Color(base);
   if(jit)for(let i=0;i<p.count;i++){const a=p.getX(i),c=p.getY(i),d=p.getZ(i),k=1+(ruido(a*3+x*7+90,c*3+d*2+z+90)-.5)*jit;p.setXYZ(i,a*k,c*k,d*k);}
   q.applyMatrix4(o.matrix);q.computeVertexNormals();const N=q.attributes.normal;
   for(let i=0;i<p.count;i++){n.fromBufferAttribute(N,i);const l=Math.max(0,n.dot(L))*1.25,a=2.2*(.55+.225*(n.y+1));pos.push(p.getX(i),p.getY(i),p.getZ(i));for(const k of ['r','g','b'])cor.push(b[k]*(sb[k]*a+lc[k]*l));}q.dispose();},
  pronta(mat){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(cor,3));return new THREE.Mesh(g,mat);}};}
/** O castelo, com a base em y=0 e cerca de 7 m de altura. As janelas são uma malha à parte, para brilharem. */
function castelo(m,escuro,mat,matJanela){const p=pedreira(m),jan=[],cil=(a,b,h,n=10)=>new THREE.CylinderGeometry(a,b,h,n),cx=(w,h,d)=>new THREE.BoxGeometry(w,h,d),sorte=sorteio(9),S=m.muro,T=m.telha;
 if(escuro){const ameias=(x,z,r,y,n)=>{p.por(cil(r*1.14,r*1.02,.3,18),x,y,z,S);for(let i=0;i<n;i++){const a=i/n*Math.PI*2;p.por(cx(r*.3,.3,.16),x+Math.sin(a)*r*1.06,y+.3,z+Math.cos(a)*r*1.06,S,{r:[0,a,0]});}};
  p.por(cil(.98,1.18,4.8,18),0,2.4,0,S,{jit:.05});ameias(0,0,1,4.9,12);p.por(cil(.42,.5,3,14),2.3,1.5,.2,S,{jit:.06});ameias(2.3,.2,.44,3.05,8);
  p.por(cx(1.8,1.6,.4),1.4,.8,.3,S);p.por(cx(1.7,1,.4),-1.6,.5,.2,S,{r:[0,.25,0]});p.por(cx(.8,.6,.4),-2.7,.3,.45,S,{r:[0,.3,.1]});for(let i=0;i<4;i++)p.por(cx(.24,.24,.4),.85+i*.42,1.7,.3,S);
  for(const [y,a] of [[3.9,-.35],[3.9,.3],[3,-.5],[3,.1],[2.1,-.25],[2.1,.45],[1.2,-.4]])jan.push([Math.sin(a)*1.11,y,Math.cos(a)*1.11,a,.13,.36]);jan.push([2.3,2.2,.69,0,.1,.26],[1.4,.5,.52,0,.42,.72]);}
 else{const torre=(x,z,r,h,t)=>{p.por(cil(r*.94,r*1.08,h),x,h/2,z,S);p.por(cil(r*1.22,r*.94,.22),x,h,z,S);p.por(new THREE.ConeGeometry(r*1.25,t,10),x,h+.1+t/2,z,T);p.por(cil(.008,.02,.4,5),x,h+t+.2,z,T);
    for(let i=0;i<h*2.2;i++)if(sorte()<.62){const a=(sorte()-.5)*1.7;jan.push([x+Math.sin(a)*(r*1.06+.01),.4+sorte()*(h-.6),z+Math.cos(a)*(r*1.06+.01),a,.07,.17]);}
    if(r>.36)for(const s of [-1,1]){p.por(cil(r*.3,r*.2,.9,7),x+s*r*1.05,h-.35,z+.1,S);p.por(new THREE.ConeGeometry(r*.36,1.1,7),x+s*r*1.05,h+.62,z+.1,T);}};
  for(const t of [[0,0,.56,4.1,2.9],[-.95,.35,.36,3,2.4],[.95,.1,.42,3.5,2.6],[1.75,.5,.3,2.4,2.2],[-1.9,.3,.36,2.5,2.5],[2.75,.2,.3,1.6,1.9],[.35,.85,.28,2.5,1.7],[-2.9,.1,.28,1.4,1.8],[-.35,.8,.24,1.9,1.5]])torre(...t);
  for(const [x,w,h,z] of [[0,3.6,1.7,.25],[1.9,2,1,.35],[-2,2,1.1,.3],[.3,1.4,2.4,.1]]){p.por(cx(w,h,.7),x,h/2,z,S);for(let i=0;i<w*1.6;i++)jan.push([x+(sorte()-.5)*(w-.3),.35+sorte()*(h-.5),z+.37,0,.08,.16]);}}
 const im=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),matJanela,jan.length),o=new THREE.Object3D();jan.forEach(([x,y,z,a,w,h],i)=>{o.position.set(x,y,z);o.rotation.set(0,a,0);o.scale.set(w,h,1);o.updateMatrix();im.setMatrixAt(i,o.matrix);});im.frustumCulled=false;
 const g=new THREE.Group();g.add(p.pronta(mat),im);return g;}
/** Um dragão visto de longe: só a sombra, com as asas batendo. Olha para +x. */
function dragao(cor){const mat=new THREE.MeshBasicMaterial({color:cor,side:THREE.DoubleSide,fog:false}),g=new THREE.Group(),forma=p=>{const b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.Float32BufferAttribute(p.flat(),3));const o=new THREE.Mesh(b,mat);g.add(o);return o;};
 forma([[1.5,.1,0],[.4,.14,0],[.4,-.12,0],[.4,.14,0],[-.6,.06,0],[.4,-.12,0],[-.6,.06,0],[-1.9,-.12,0],[.4,-.12,0],[1.5,.1,0],[1.85,.02,0],[1.45,-.04,0],[-1.9,-.12,0],[-2.2,.08,0],[-2.15,-.22,0]]);
 const asas=[1,-1].map(s=>forma([[.45,0,0],[.35,0,1.5*s],[-.1,0,.9*s],[.45,0,0],[-.1,0,.9*s],[-.45,0,0],[.35,0,1.5*s],[-.55,0,2.5*s],[-.1,0,.9*s],[.35,0,1.5*s],[-.2,0,2.6*s],[-.55,0,2.5*s]]));
 return {g,bater(t){const a=Math.sin(t*4.6)*.62+.12;asas[0].rotation.x=-a;asas[1].rotation.x=a;}};}
/** Uma fita de chão (o caminho) que segue o relevo. */
function fita(pts,larg,relevo,sobe){const pos=[],uv=[],idx=[];let comp=0;
 pts.forEach(([x,z],i)=>{const [ax,az]=pts[Math.max(0,i-1)],[bx,bz]=pts[Math.min(pts.length-1,i+1)],d=Math.hypot(bx-ax,bz-az)||1,nx=-(bz-az)/d*larg,nz=(bx-ax)/d*larg;if(i)comp+=Math.hypot(x-ax,z-az);
  for(const s of [-1,1]){const px=x+nx*s,pz=z+nz*s;pos.push(px,relevo(px,pz)+sobe+Math.min(.12,comp*.005),pz);uv.push((s+1)/2,comp/2.4);}if(i){const k=i*2;idx.push(k-2,k-1,k,k-1,k+1,k);}});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;}
/** Pontinhos de luz que flutuam: vaga-lumes no claro, brasas de magia no escuro. */
function vagalumes(m,t,qt,area,tam){const p=new Float32Array(qt*3),f=[];for(let i=0;i<qt;i++){p[i*3]=area[0]+rnd()*(area[1]-area[0]);p[i*3+1]=.2+rnd()*2.4;p[i*3+2]=area[2]+rnd()*(area[3]-area[2]);f.push(rnd()*9);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));const o=new THREE.Points(g,new THREE.PointsMaterial({size:tam,map:t.ponto,color:m.brilho,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));o.frustumCulled=false;
 return {o,quadro(T,dt){for(let i=0;i<qt;i++){p[i*3]+=Math.sin(T*.5+f[i])*dt*.16;p[i*3+1]+=Math.cos(T*.7+f[i]*2)*dt*.12;p[i*3+2]+=Math.cos(T*.4+f[i])*dt*.12;}g.attributes.position.needsUpdate=true;o.material.opacity=.65+Math.sin(T*1.7)*.25;}};}
/** Duas placas cruzadas, de pé, com a base no chão. */
function cruz(){const a=new THREE.PlaneGeometry(1,1).translate(0,.5,0),b=a.clone().rotateY(Math.PI/2),g=new THREE.BufferGeometry();for(const k of ['position','uv'])g.setAttribute(k,new THREE.Float32BufferAttribute([...a.attributes[k].array,...b.attributes[k].array],a.attributes[k].itemSize));g.setIndex([0,2,1,2,3,1,4,6,5,6,7,5]);return g;}

/** Monta o cenário do palco. Devolve {grupo, nevoa, luzes, quadro(T, dt, luz)}; luz (0 a 1) escurece o lugar quando há texto ou gráfico na frente. */
export function criar({aniso=4,calmo=false,modo='claro'}={}){
 if(!MODOS[modo])modo='claro';const escuro=modo==='escuro',m=MODOS[modo],t=texturas(modo,aniso),grupo=new THREE.Group(),uLuz={value:1},s=sorteio(escuro?31:17),o=new THREE.Object3D(),cor=new THREE.Color();
 const tinta=p=>{const x=new THREE.MeshBasicMaterial(p);x.onBeforeCompile=q=>{q.uniforms.uLuz=uLuz;q.fragmentShader=q.fragmentShader.replace('#include <common>','#include <common>\nuniform float uLuz;').replace('#include <opaque_fragment>','outgoingLight*=uLuz;\n#include <opaque_fragment>');};x.customProgramCacheKey=()=>'fantasia';return x;};
 const por=(g,mat,x=0,y=0,z=0)=>{const e=new THREE.Mesh(g,mat);e.position.set(x,y,z);grupo.add(e);return e;};
 const CX=escuro?6.4:8.2,CZ=-38,alto=escuro?4.3:3.7;
 /* relevo: clareira plana na frente, ondas no meio e o morro do castelo */
 const relevo=(x,z)=>{const d=Math.hypot((x-CX)*(escuro?.8:1),(z-CZ)*.8),longe=suave(3.4,10,Math.hypot(x*.8,Math.min(0,z+1)))*suave(60,20,-z);
  return (nuvem(x*.16+30,z*.16+60)-.5)*2.2*longe-longe*.35+(escuro?alto*Math.exp(-d*d/150):alto*suave(10,3.4,d+nuvem(x*.7+90,z*.7+90)*3));};
 const trilha=z=>{const k=Math.max(0,-z)/-CZ;return Math.sin(k*(escuro?4.4:7.5))*(escuro?-3.4:2.6)*(1-k)*Math.min(1,k*3)+CX*k*k;};
 por(new THREE.PlaneGeometry(112,28),tinta({map:t.ceu,fog:false,depthWrite:false}),0,8.4,-62).renderOrder=-2;
 if(!escuro)por(new THREE.PlaneGeometry(10,10),tinta({map:t.lua,color:new THREE.Color(1.5,1.5,1.5),fog:false,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}),-10.5,10.6,-61).renderOrder=-1;
 /* chão: relva, com pedra onde é íngreme */
 {const g=new THREE.PlaneGeometry(100,70,150,120).rotateX(-Math.PI/2).translate(0,0,-28),p=g.attributes.position,uv=g.attributes.uv,cores=[],a=new THREE.Color(m.relva[0]),b=new THREE.Color(m.relva[1]),r=new THREE.Color(m.pedra).multiplyScalar(.35),L=new THREE.Vector3(...m.luz).normalize();
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,relevo(x,z));uv.setXY(i,x/2.6,z/2.6);}g.computeVertexNormals();const n=g.attributes.normal;
  for(let i=0;i<p.count;i++){const l=Math.max(0,n.getX(i)*L.x+n.getY(i)*L.y+n.getZ(i)*L.z);cor.copy(a).lerp(b,suave(.3,.75,nuvem(p.getX(i)*.35+90,p.getZ(i)*.35+90))*.7+l*.3).lerp(r,escuro?0:suave(.86,.6,n.getY(i))).multiplyScalar(1.15+l*1.7);cores.push(cor.r,cor.g,cor.b);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(cores,3));por(g,tinta({map:t.grama,vertexColors:true}));}
 {const pts=[];for(let z=7;z>CZ+3;z-=.45)pts.push([trilha(z),z]);por(fita(pts,.65,relevo,.02),tinta({map:t.lajes,color:new THREE.Color(m.terra).multiplyScalar(escuro?.95:.42),side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-8}));}
 /* o castelo, na pedra */
 const matJ=tinta({color:new THREE.Color(m.janela).multiplyScalar(2.4)}),c=castelo(m,escuro,tinta({vertexColors:true}),matJ);c.position.set(CX,alto-.25,CZ);c.scale.setScalar(escuro?.8:.76);grupo.add(c);
 if(!escuro){const p=pedreira(m),q=sorteio(5),g=new THREE.DodecahedronGeometry(1,1);for(let i=0;i<34;i++){const a=q()*Math.PI*2,r=2.9+q()*2.6,x=CX+Math.cos(a)*r*1.15,z=CZ+Math.sin(a)*r;p.por(g,x,relevo(x,z)*.75,z,m.pedra,{s:[.5+q()*.7,1+q()*1.6,.5+q()*.7],r:[q()*.4,q()*3,q()*.4],jit:.7});}grupo.add(p.pronta(tinta({vertexColors:true})));}
 /* floresta: as árvores da frente emolduram a cena */
 const plantar=(map,l)=>{const im=new THREE.InstancedMesh(cruz(),tinta({map,alphaTest:.42,side:THREE.DoubleSide}),l.length);l.forEach(([x,z,w,h,k],i)=>{o.position.set(x,relevo(x,z)-.08,z);o.rotation.set(0,(s()-.5)*.9,0);o.scale.set(w,h,w);o.updateMatrix();im.setMatrixAt(i,o.matrix);im.setColorAt(i,cor.setScalar(k));});im.frustumCulled=false;grupo.add(im);};
 const pinhos=(escuro?[[-4.4,-1.6,6],[-6.6,-4,7],[5.4,-3,6.4],[8.2,-6,7]]:[[-3.5,-1.1,6.6],[-4.9,-3,7.4],[-3.9,.9,5.4],[3.7,-1.3,6.8],[5.2,-3.2,7.6],[4.1,.8,5.6],[-7.4,-5.5,8],[7.8,-5.8,8]]).map(([x,z,h])=>[x,z,h*.5,h,.5]),matos=[];
 for(let i=0;i<(escuro?60:330);i++){const z=-7-s()*27,x=(s()-.5)*62,h=(2+s()*2.6)*(x<-2&&x/z>.08&&x/z<.3?.72:1),k=1.1+s()*.8;if(Math.abs(x-trilha(z))<1.6-z*.05||Math.hypot(x-CX,z-CZ)<6||(escuro&&Math.abs(x)<14&&z<-12))continue;pinhos.push([x,z,h*.5,h,k]);}
 for(let i=0;i<140;i++){const z=1.2-s()*15,x=(s()<.5?-1:1)*(2.5-Math.min(0,z)*.28+s()*6),h=.45+s()*(escuro?1.1:.75),k=.7+s()*.6;if(Math.abs(x-trilha(z))>1.2)matos.push([x,z,h*1.35,h,k]);}
 plantar(t.pinho,pinhos);plantar(t.mato,matos);
 /* tufos de capim, baixos na área em que o personagem anda */
 {const g=new THREE.BufferGeometry(),p=[],l=[],b=new THREE.Color(m.relva[1]);for(let k=0;k<5;k++){const x=Math.cos(k*1.25)*.05,z=Math.sin(k*1.25)*.05;p.push(x-.012,0,z,x+.012,0,z,x*2.2+.02,.16+k%3*.05,z*2.2);}g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  for(let i=0;i<2600;i++){const z=3-s()*13,x=(s()-.5)*(9-z*1.2);if(Math.abs(x-trilha(z))>.75)l.push([x,z]);}
  const im=new THREE.InstancedMesh(g,tinta({side:THREE.DoubleSide}),l.length);l.forEach(([x,z],i)=>{const e=(.5+s()*.9)*(Math.abs(x)<2.6&&z>-3?.55:.8);o.position.set(x,relevo(x,z)-.01,z);o.rotation.set((s()-.5)*.5,s()*6,0);o.scale.set(e,e*1.1,e);o.updateMatrix();im.setMatrixAt(i,o.matrix);im.setColorAt(i,cor.copy(b).multiplyScalar(.8+s()*1.5));});im.frustumCulled=false;grupo.add(im);}
 /* névoa baixa, em camadas que deslizam */
 const nev=[[-6,.5,-14,26,3.4,.34],[9,.7,-20,30,4,.4],[-3,1.1,-28,42,5,.5],[4,1.6,-35,50,5,.42]].map(([x,y,z,w,h,a])=>[por(new THREE.PlaneGeometry(w,h),tinta({map:t.bruma,color:new THREE.Color(m.nevoa).multiplyScalar(escuro?2.6:1.5),transparent:true,opacity:a,depthWrite:false,fog:false}),x,y,z),x]);
 const sombra=por(new THREE.PlaneGeometry(9,9),new THREE.ShadowMaterial({color:0x010208,opacity:.5}),0,.03,0);sombra.rotation.x=-Math.PI/2;sombra.receiveShadow=true;sombra.renderOrder=1;
 const vag=vagalumes(m,t,60,[-6,6,-9,1],.05);grupo.add(vag.o);
 /* de vez em quando um dragão cruza o céu */
 const dr=dragao(escuro?0x000000:0x060a20);dr.g.visible=false;dr.g.scale.setScalar(1.5);grupo.add(dr.g);let prox=18+Math.random()*30,voo=null;
 return {grupo,nevoa:{cor:m.nevoa,densidade:.015},luzes:m.luzes,vulto:true,
  quadro(T,dt,luz){uLuz.value+=(luz-uLuz.value)*Math.min(1,dt*2.5);if(calmo)return;vag.quadro(T,dt);nev.forEach(([e,x],i)=>{e.position.x=x+Math.sin(T*.05+i*2)*4;});matJ.color.set(m.janela).multiplyScalar(2.3+Math.sin(T*3.1)*.12+Math.sin(T*7.7)*.1);
   if(this.vulto&&!voo&&T>prox){const l=Math.random()<.5?-1:1;voo={l,y:8+Math.random()*3};dr.g.position.set(-38*l,voo.y,-56);dr.g.rotation.set(.35,l>0?.25:Math.PI-.25,0);dr.g.visible=true;}
   if(voo){const p=dr.g.position;p.x+=voo.l*dt*3.4;p.y=voo.y+Math.sin(T*.8)*.5;dr.bater(T);if(Math.abs(p.x)>39||!this.vulto){voo=null;dr.g.visible=false;prox=T+50+Math.random()*80;}}}};
}

/**
 * O mesmo lugar para o mundo dos habitats: uma clareira cercada de floresta, com o castelo no horizonte.
 * livre = [x0, x1, z0, z1], o retângulo da vila; quando muda, o mundo chama de novo. As árvores entre a câmera e a vila se encolhem.
 * Devolve {grupo, nevoa, luzes, quadro(T, dt, camera, alvo, aberto), soltar()}.
 */
export function criarMundo({aniso=4,calmo=false,modo='claro',livre=[-6,6,-6,6]}={}){
 if(!MODOS[modo])modo='claro';const escuro=modo==='escuro',m=MODOS[modo],t=texturas(modo,aniso),grupo=new THREE.Group(),vista=corte(),fora=foraDe(livre),s=sorteio(escuro?71:43),o=new THREE.Object3D(),cor=new THREE.Color();
 const CX=-46,CZ=-46,alto=escuro?11:8,trilho=[];/* o castelo fica no fundo da vista inicial da câmera */
 const relevo=(x,z)=>{const d=Math.hypot(x-CX,z-CZ);return suave(22,34,Math.max(Math.abs(x),Math.abs(z)))*((nuvem(x*.07+30,z*.07+60)-.35)*9+(escuro?alto*Math.exp(-d*d/210):alto*suave(16,7,d+nuvem(x*.4+90,z*.4+90)*4)));};
 const x0=livre[0]-.5,z0=livre[2]-.5;for(let i=0;i<=44;i++){const k=i/44,v=Math.sin(k*8)*2.4*(1-k);trilho.push([x0+(CX+4-x0)*k+v,z0+(CZ+4-z0)*k-v]);}
 const noTrilho=(x,z,r)=>trilho.some(p=>Math.abs(p[0]-x)<r&&Math.abs(p[1]-z)<r),longe=p=>new THREE.MeshBasicMaterial({fog:false,...p});
 /* o céu e a lua acompanham a câmera */
 const tc=t.ceu.clone();tc.repeat.set(2,1);tc.needsUpdate=true;const ceu=new THREE.Mesh(new THREE.CylinderGeometry(150,150,86,48,1,true),longe({map:tc,side:THREE.BackSide,depthWrite:false}));ceu.renderOrder=-2;ceu.frustumCulled=false;grupo.add(ceu);
 let lu=null;if(!escuro){lu=new THREE.Mesh(new THREE.PlaneGeometry(46,46),longe({map:t.lua,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));lu.renderOrder=-1;grupo.add(lu);}
 {const g=new THREE.PlaneGeometry(260,260,104,104).rotateX(-Math.PI/2),p=g.attributes.position,uv=g.attributes.uv,cores=[],a=new THREE.Color(m.relva[0]),b=new THREE.Color(m.relva[1]);
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,relevo(x,z));uv.setXY(i,x/3.4,z/3.4);cor.copy(a).lerp(b,suave(.3,.75,nuvem(x*.2+90,z*.2+90))).multiplyScalar(escuro?7:4.2);cores.push(cor.r,cor.g,cor.b);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(cores,3));g.computeVertexNormals();const e=new THREE.Mesh(g,new THREE.MeshLambertMaterial({map:t.grama,vertexColors:true}));e.receiveShadow=true;grupo.add(e);}
 {const e=new THREE.Mesh(fita(trilho,.8,relevo,.03),new THREE.MeshLambertMaterial({map:t.lajes,color:m.terra,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-8,emissive:escuro?m.terra:0,emissiveMap:t.lajes,emissiveIntensity:.32}));e.receiveShadow=true;grupo.add(e);}
 const c=castelo(m,escuro,new THREE.MeshBasicMaterial({vertexColors:true}),new THREE.MeshBasicMaterial({color:new THREE.Color(m.janela).multiplyScalar(2.2)}));c.position.set(CX,relevo(CX,CZ)-.6,CZ);c.scale.setScalar(2.6);c.rotation.y=Math.PI/4;grupo.add(c);
 /* árvores com volume, porque aqui são vistas de cima: pinheiros em três saias e copas redondas */
 const junta=l=>{const pos=[],nor=[],luz=[];for(const [g,k] of l){const q=g.index?g.toNonIndexed():g;q.computeVertexNormals();pos.push(...q.attributes.position.array);nor.push(...q.attributes.normal.array);for(let i=0;i<q.attributes.position.count;i++)luz.push(...k);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(luz,3));return g;};
 const tronco=()=>[new THREE.CylinderGeometry(.09,.14,.9,6).translate(0,.45,0),[.5,.35,.28]],saia=(r,h,y,k,g)=>[new THREE.ConeGeometry(r,h,8).rotateY(g).translate(0,y,0),[k,k,k]],bola=(r,x,y,z,k)=>[new THREE.IcosahedronGeometry(r,1).translate(x,y,z),[k,k,k]];
 const pinho=junta([tronco(),saia(1.05,1.7,1.4,.75,0),saia(.82,1.5,2.2,1,.4),saia(.55,1.4,3.05,1.3,.9)]),copa=junta([tronco(),bola(.75,0,1.35,0,1),bola(.5,.45,1.8,.15,1.2),bola(.42,-.4,1.75,-.2,1.1)]);
 const matA=new THREE.MeshLambertMaterial({vertexColors:true});matA.onBeforeCompile=q=>{Object.assign(q.uniforms,vista.uniforms);q.vertexShader=q.vertexShader.replace('#include <common>','#include <common>\n'+vista.GLSL).replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed*=1.-.94*abaixa(instanceMatrix[3].xz);');};matA.customProgramCacheKey=()=>'fantasia-arvore';
 const A=[],B=[];for(let i=-62;i<62;i+=2.5)for(let j=-62;j<62;j+=2.5){const x=i+s()*2.2,z=j+s()*2.2,u=s(),e=s(),k=s(),perto=!fora(x,x,z,z,6.5);if(!fora(x,x,z,z,3.2)||noTrilho(x,z,1.8)||Math.hypot(x-CX,z-CZ)<13||u<(perto?.45:.2))continue;(e<(perto?.4:escuro?.24:.13)?B:A).push([x,z,(perto?.8:1.05)+k*.75,k]);}
 for(const [g,l,cores] of [[pinho,A,m.arvore],[copa,B,[m.copa]]]){const im=new THREE.InstancedMesh(g,matA,l.length);l.forEach(([x,z,e,q],i)=>{o.position.set(x,relevo(x,z)-.05,z);o.rotation.y=q*40;o.scale.set(e,e*(1+q*.3),e);o.updateMatrix();im.setMatrixAt(i,o.matrix);im.setColorAt(i,cor.set(cores[i%cores.length]).multiplyScalar(1.3+q*.7));});im.frustumCulled=false;grupo.add(im);}
 const vag=vagalumes(m,t,90,[livre[0]-5,livre[1]+5,livre[2]-5,livre[3]+5],.17);grupo.add(vag.o);
 const dr=dragao(escuro?0x000000:0x060a20);dr.g.scale.setScalar(2);grupo.add(dr.g);
 return {grupo,nevoa:{cor:m.nevoa,perto:30,longe:130},luzes:m.mundo,soltar(){tc.dispose();soltar(grupo);},
  quadro(T,dt,camera,alvo,aberto){vista.quadro(dt,camera,alvo,aberto);const p=camera.position;ceu.position.set(p.x,25.8,p.z);if(lu){lu.position.set(p.x-128,42,p.z-62);lu.lookAt(p);}if(calmo){dr.g.visible=false;return;}vag.quadro(T,dt);
   /* o dragão ronda o castelo */const a=T*.16;dr.g.position.set(CX+Math.cos(a)*17,alto+17+Math.sin(T*.3)*2,CZ+Math.sin(a)*17);dr.g.rotation.y=-a-Math.PI/2;dr.bater(T);}};
}
