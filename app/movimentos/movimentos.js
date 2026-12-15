/* Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026.
   Movimentos que vêm com o Hydra Node: lê a lista, abre cada .vrma e prepara o clipe para o personagem.
   Usado pelo palco (index.html) e pelos Habitats (mundo.html). As fontes e licenças estão em LEIA-ME.md. */
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {VRMAnimationLoaderPlugin,VRMLookAtQuaternionProxy,createVRMAnimationClip} from '@pixiv/three-vrm-animation';

const Y=new THREE.Vector3(0,1,0);
let leitor=null;
/* abre um .vrma e devolve a animação (ainda sem personagem), ou null */
export async function abrirVrma(buf){
 if(!leitor){leitor=new GLTFLoader();leitor.register(p=>new VRMAnimationLoaderPlugin(p));}
 return (await leitor.parseAsync(buf,'')).userData.vrmAnimations?.[0]||null;}

/* Lê o pacote do Hydra Node. Cada item de lista.json: {arq, tipo, laco, ini, fim, frente}
   tipo: parado | fala | andar | gesto; laco = o fim encontra o começo; ini/fim = trecho em segundos;
   frente = gravação virada para outro lado, que precisa ser girada para a frente. Um arquivo com problema é pulado. */
export async function lerPacote(){
 const base=new URL('./',import.meta.url),r=await fetch(new URL('lista.json',base));if(!r.ok)return [];
 return (await Promise.all((await r.json()).map(async d=>{try{
  const a=await fetch(new URL(d.arq,base));if(!a.ok)throw new Error(a.status);const vrma=await abrirVrma(await a.arrayBuffer());if(!vrma)throw new Error('sem animação');
  return {...d,nome:d.arq,id:'pac:'+d.arq+'@'+(d.ini||0),pacote:true,vrma,dur:(d.fim??vrma.duration)-(d.ini||0)};}
 catch(e){console.warn('movimento ignorado',d.arq,e.message);return null;}}))).filter(Boolean);}

/* monta o clipe para um personagem: corta o trecho, vira para a frente, tira o deslocamento e relaxa os dedos que a gravação não tem */
export function montarClipe(d,vrm){
 if(vrm.lookAt&&!vrm.scene.children.some(o=>o instanceof VRMLookAtQuaternionProxy)){const p=new VRMLookAtQuaternionProxy(vrm.lookAt);p.name='olhar';vrm.scene.add(p);}/* a biblioteca pede este nó */
 const H=vrm.humanoid,no=n=>H.getNormalizedBoneNode(n),c=createVRMAnimationClip(d.vrma,vrm),ini=d.ini||0,fim=d.fim??c.duration;
 c.tracks=c.tracks.filter(t=>!/LookAt/i.test(t.name));/* o olhar continua com o app */
 if(ini>0||fim<c.duration)c.tracks.forEach(t=>t.trim(ini,fim).shift(-ini));
 c.duration=fim-ini;
 const qd=no('hips'),tq=c.tracks.find(t=>t.name===qd.name+'.quaternion'),tp=c.tracks.find(t=>t.name===qd.name+'.position');
 let giro=0;
 if(d.frente&&tq){let s=0,k=0;for(let i=0;i<tq.values.length;i+=4){const a=2*Math.atan2(tq.values[i+1],tq.values[i+3]);s+=Math.sin(a);k+=Math.cos(a);}giro=-Math.atan2(s,k);
  const g=new THREE.Quaternion().setFromAxisAngle(Y,giro),q=new THREE.Quaternion();
  for(let i=0;i<tq.values.length;i+=4)q.fromArray(tq.values,i).premultiply(g).toArray(tq.values,i);}
 if(tp){const v=tp.values,n=v.length/3,p=new THREE.Vector3(),r=H.normalizedRestPose?.hips?.position||[0,0,0];
  if(giro)for(let i=0;i<n;i++)p.fromArray(v,i*3).applyAxisAngle(Y,giro).toArray(v,i*3);
  /* quem anda é o app: sai a tendência em x/z e fica só o balanço do corpo, centrado no personagem */
  const T=tp.times,t0=T[0],dt=(T[n-1]-t0)||1,x0=v[0],z0=v[2],dx=v[n*3-3]-x0,dz=v[n*3-1]-z0;let mx=0,mz=0;
  for(let i=0;i<n;i++){const f=(T[i]-t0)/dt;v[i*3]-=x0+dx*f;v[i*3+2]-=z0+dz*f;mx+=v[i*3]/n;mz+=v[i*3+2]/n;}
  for(let i=0;i<n;i++){v[i*3]+=r[0]-mx;v[i*3+2]+=r[2]-mz;}}
 const tem=new Set(c.tracks.map(t=>t.name)),k=vrm.meta?.metaVersion==='0'?-1:1,e=new THREE.Euler(),q=new THREE.Quaternion();
 const fixo=(n,y,z)=>{const o=no(n);if(o&&!tem.has(o.name+'.quaternion'))c.tracks.push(new THREE.QuaternionKeyframeTrack(o.name+'.quaternion',[0],q.setFromEuler(e.set(0,y,z*k)).toArray()));};
 for(const l of ['left','right']){const s=l==='left'?-1:1;['Index','Middle','Ring','Little'].forEach((n,i)=>{const a=s*(.3+i*.07);fixo(l+n+'Proximal',0,a);fixo(l+n+'Intermediate',0,a*1.2);fixo(l+n+'Distal',0,a*.8);});
  fixo(l+'ThumbMetacarpal',s*-.2,s*.1);fixo(l+'ThumbProximal',s*-.25,0);fixo(l+'ThumbDistal',s*-.2,0);}
 return c;}

/* velocidade natural da passada (m/s, na escala do próprio personagem): o quanto o pé de apoio recua em relação ao quadril.
   Com ela o app ajusta o ritmo do passo à velocidade real e o pé não escorrega. */
export function velocidadeDoPasso(clipe,vrm){
 const o=vrm.humanoid.getNormalizedBoneNode('hips'),pes=['leftFoot','rightFoot'].map(n=>vrm.humanoid.getNormalizedBoneNode(n));if(!o||!pes[0]||!pes[1])return 1.2;
 const m=new THREE.AnimationMixer(vrm.scene),guarda=[];vrm.scene.traverse(x=>{if(x.isBone||x.parent===o.parent||x===o)guarda.push([x,x.position.clone(),x.quaternion.clone()]);});
 for(const n of Object.keys(vrm.humanoid.humanBones)){const x=vrm.humanoid.getNormalizedBoneNode(n);if(x)guarda.push([x,x.position.clone(),x.quaternion.clone()]);}
 m.clipAction(clipe).play();const N=32,h=clipe.duration/N,P=[[],[]],inv=new THREE.Matrix4();
 for(let i=0;i<=N;i++){m.setTime(Math.min(i*h,clipe.duration-1e-4));vrm.scene.updateMatrixWorld(true);inv.copy(vrm.scene.matrixWorld).invert();pes.forEach((p,j)=>P[j].push(p.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv)));}
 m.stopAllAction();m.uncacheRoot(vrm.scene);guarda.forEach(([x,p,q])=>{x.position.copy(p);x.quaternion.copy(q);});
 /* só conta o recuo do pé que está embaixo, e usa a mediana: o calcanhar subindo no fim do passo não atrapalha */
 const L=[],s=vrm.meta?.metaVersion==='0'?-1:1;for(let i=1;i<=N;i++){const j=P[0][i].y+P[0][i-1].y<P[1][i].y+P[1][i-1].y?0:1;L.push(s*(P[j][i-1].z-P[j][i].z)/h);}
 const r=L.filter(v=>v>0).sort((a,b)=>a-b);return Math.max(.3,r[r.length>>1]||1.2);}
