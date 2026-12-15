/*! Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md). */
/* O que os cenários de app/fundos/ têm em comum: sorteio fixo, ruído, texturas desenhadas na hora e o corte do que tapa a vista. */
import * as THREE from 'three';

export const sorteio=s=>()=>((s=Math.imul(s^s>>>15,2246822507)+0x9e3779b9|0)>>>0)/4294967296;/* sempre igual: o lugar não muda a cada abertura */
export const rnd=sorteio(20261213);
/* ruído suave: manchas, nuvens e relevo, para nada parecer repetido */
const semente=Array.from({length:4096},rnd),em=(i,j)=>semente[(i*73856093^j*19349663)&4095];
export function ruido(x,y){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return (em(i,j)*(1-u)+em(i+1,j)*u)*(1-v)+(em(i,j+1)*(1-u)+em(i+1,j+1)*u)*v;}

export function tela(w,h,draw,aniso){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=aniso;return t;}
export function graos(x,w,h,qt,cores,r0,r1,a0,a1){for(let i=0;i<qt;i++){x.globalAlpha=a0+rnd()*(a1-a0);x.fillStyle=cores[rnd()*cores.length|0];x.fillRect(rnd()*w,rnd()*h,r0+rnd()*(r1-r0),r0+rnd()*(r1-r0));}x.globalAlpha=1;}

/** No mundo dos habitats, some com o que fica entre a câmera e a vila, com o que está colado na câmera ou, com o mapa aberto, com tudo.
 *  GLSL dá a função abaixa(ponto no chão), de 0 (de pé) a 1 (abaixado). */
export function corte(){const u={uOlho:{value:new THREE.Vector2(0,1)},uAlvo:{value:new THREE.Vector2()},uCam:{value:new THREE.Vector2()},uAberto:{value:0}};
 return {uniforms:u,GLSL:'uniform vec2 uOlho;uniform vec2 uAlvo;uniform vec2 uCam;uniform float uAberto;float abaixa(vec2 c){return max(uAberto,max(smoothstep(-1.,3.,dot(c-uAlvo,uOlho)),1.-smoothstep(3.5,6.,distance(c,uCam))));}',
  quadro(dt,camera,alvo,aberto){const dx=camera.position.x-alvo.x,dz=camera.position.z-alvo.z,d=Math.hypot(dx,dz)||1;
   u.uOlho.value.set(dx/d,dz/d);u.uAlvo.value.set(alvo.x,alvo.z);u.uCam.value.set(camera.position.x,camera.position.z);u.uAberto.value+=((aberto?1:0)-u.uAberto.value)*Math.min(1,dt*5);}};}
/** livre = [x0, x1, z0, z1]; a função devolvida diz se um retângulo está a mais de m metros dele. */
export const foraDe=([X0,X1,Z0,Z1])=>(x0,x1,z0,z1,m)=>x0>X1+m||x1<X0-m||z0>Z1+m||z1<Z0-m;
export const soltar=grupo=>grupo.traverse(o=>{if(o.geometry){o.geometry.dispose();o.material.dispose();}});
