// Converts the Z-Anatomy FBX files (CC BY-SA 4.0) into three compact GLBs + manifest.
// Usage: node build-models.mjs <muscles.fbx> <skeleton.fbx> <outDir>   (needs three, @gltf-transform/*, meshoptimizer)
import fs from 'fs'; import * as T from 'three'; import {FBXLoader} from 'three/examples/jsm/loaders/FBXLoader.js';
import {Document,NodeIO} from '@gltf-transform/core'; import {EXTMeshoptCompression,KHRMeshQuantization} from '@gltf-transform/extensions';
import {meshopt} from '@gltf-transform/functions'; import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier as S} from 'meshoptimizer';
import {canon,side} from './canon.mjs';
globalThis.window=globalThis; globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){}})};
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,S.ready]);
const [mf,sf,out]=process.argv.slice(2);
const load=f=>{const b=fs.readFileSync(f);const g=new FBXLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');g.updateMatrixWorld(true);const r=[];g.traverse(o=>o.isMesh&&o.geometry.attributes.position?.count>2&&r.push(o));return r};
const merge=k=>k.replace(/^(iliocostalis|longissimus|spinalis|semispinalis|multifidus|interspinales)-.*$/,'$1').replace(/^levatores-.*$/,'levatores-costarum');
const ids=new Set(fs.readFileSync(new URL('../data/muscles.txt',import.meta.url),'utf8').split('\n').filter(l=>l&&l[0]!=='#').map(l=>l.split('|')[0]));

// weld by position (and tendon flag), simplify, compute smooth normals, fibre axis + parameter
function piece(o,ratio,minT,maxT){
  const g=o.geometry,p=g.attributes.position,idx=g.index,n=idx?idx.count:p.count,mats=[].concat(o.material);
  const v=new T.Vector3(),map=new Map(),pos=[],ten=[],ind=[];
  const groups=g.groups.length?g.groups:[{start:0,count:n,materialIndex:0}];
  for(const gr of groups){const isT=/^Tendon$/.test(mats[gr.materialIndex]?.name||'')?1:0;
    for(let i=gr.start;i<Math.min(gr.start+gr.count,n);i++){const a=idx?idx.getX(i):i;v.fromBufferAttribute(p,a).applyMatrix4(o.matrixWorld).multiplyScalar(.01);
      const k=Math.round(v.x*2e4)+','+Math.round(v.y*2e4)+','+Math.round(v.z*2e4);let q=map.get(k);
      if(q===undefined){q=pos.length/3;map.set(k,q);pos.push(v.x,v.y,v.z);ten.push(isT)}else ten[q]=Math.max(ten[q],isT);ind.push(q)}}
  let I=[];for(let i=0;i<ind.length;i+=3)if(ind[i]!==ind[i+1]&&ind[i+1]!==ind[i+2]&&ind[i]!==ind[i+2])I.push(ind[i],ind[i+1],ind[i+2]);
  if(!I.length)return null; if(o.matrixWorld.determinant()<0)for(let i=0;i<I.length;i+=3)[I[i],I[i+1]]=[I[i+1],I[i]];
  let P=new Float32Array(pos),X=new Uint32Array(I); const t=I.length/3,target=Math.round(Math.min(maxT,Math.max(Math.min(t,minT),t*ratio)))*3;
  if(target<X.length)[X]=S.simplifyWithAttributes(X,P,3,new Float32Array(ten),1,[.4],null,target,.02,[]);
  const re=new Map(),NP=[],NT=[];X=X.map(i=>{let q=re.get(i);if(q===undefined){q=NP.length/3;re.set(i,q);NP.push(P[i*3],P[i*3+1],P[i*3+2]);NT.push(ten[i])}return q});
  const bg=new T.BufferGeometry();bg.setAttribute('position',new T.Float32BufferAttribute(NP,3));bg.setIndex([...X]);bg.computeVertexNormals();
  // principal axis by power iteration
  const N=NP.length/3,c=[0,0,0];for(let i=0;i<N*3;i++)c[i%3]+=NP[i]/N;const M=[0,0,0,0,0,0];
  for(let i=0;i<N;i++){const x=NP[i*3]-c[0],y=NP[i*3+1]-c[1],z=NP[i*3+2]-c[2];M[0]+=x*x;M[1]+=x*y;M[2]+=x*z;M[3]+=y*y;M[4]+=y*z;M[5]+=z*z}
  let a=[.3,.8,.2];for(let k=0;k<60;k++){a=[M[0]*a[0]+M[1]*a[1]+M[2]*a[2],M[1]*a[0]+M[3]*a[1]+M[4]*a[2],M[2]*a[0]+M[4]*a[1]+M[5]*a[2]];const l=Math.hypot(...a)||1;a=a.map(x=>x/l)}
  let lo=1e9,hi=-1e9;const pr=[];for(let i=0;i<N;i++){const d=NP[i*3]*a[0]+NP[i*3+1]*a[1]+NP[i*3+2]*a[2];pr.push(d);lo=Math.min(lo,d);hi=Math.max(hi,d)}
  const F=[],A=[];for(let i=0;i<N;i++){F.push(NT[i]*255,Math.round((pr[i]-lo)/(hi-lo||1)*255));A.push(...a.map(x=>Math.round(x*127)))}
  return{P:NP,N:[...bg.attributes.normal.array],F,A,X:[...X]};
}
function join(ps){const r={P:[],N:[],F:[],A:[],X:[]};for(const p of ps)if(p){const b=r.P.length/3;for(const k of 'PNFA')for(const x of p[k])r[k].push(x);for(const x of p.X)r.X.push(x+b)}return r}
const io=new NodeIO().registerExtensions([EXTMeshoptCompression,KHRMeshQuantization]).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
async function write(name,groups,fibre){const d=new Document(),b=d.createBuffer(),sc=d.createScene();const info={};
  for(const[k,ps]of[...groups].sort()){const j=join(ps);if(!j.X.length)continue;const pr=d.createPrimitive();const ac=(t,a)=>d.createAccessor().setType(t).setArray(a).setBuffer(b);
    pr.setAttribute('POSITION',ac('VEC3',new Float32Array(j.P))).setAttribute('NORMAL',ac('VEC3',new Float32Array(j.N))).setIndices(ac('SCALAR',new Uint32Array(j.X)));
    if(fibre)pr.setAttribute('_FIBER',ac('VEC2',new Uint8Array(j.F)).setNormalized(true)).setAttribute('_AXIS',ac('VEC3',new Int8Array(j.A)).setNormalized(true));
    sc.addChild(d.createNode(k).setMesh(d.createMesh(k).addPrimitive(pr)));
    // bounds of the body's right side (negative x), or everything when the part is unpaired
    const mid=!j.P.some((x,i)=>i%3===0&&x>.02)||!j.P.some((x,i)=>i%3===0&&x<-.02);const lo=[9,9,9],hi=[-9,-9,-9];
    for(let i=0;i<j.P.length;i+=3)if(mid||j.P[i]<=0)for(let q=0;q<3;q++){lo[q]=Math.min(lo[q],j.P[i+q]);hi[q]=Math.max(hi[q],j.P[i+q])}
    info[k]={c:lo.map((x,i)=>+((x+hi[i])/2).toFixed(4)),s:lo.map((x,i)=>+(hi[i]-x).toFixed(4)),t:j.X.length/3}}
  await d.transform(meshopt({encoder:MeshoptEncoder,level:'high',quantizationVolume:'scene',quantizePosition:14,quantizeNormal:8}));
  await io.write(`${out}/${name}.glb`,d);console.log(name,Object.keys(info).length,Object.values(info).reduce((a,x)=>a+x.t,0),(fs.statSync(`${out}/${name}.glb`).size/1e6).toFixed(2)+'MB');return info}
const add=(m,k,p)=>{if(!p)return;m.has(k)?m.get(k).push(p):m.set(k,[p])};
const M=new Map(),C=new Map(),un=new Set();
for(const o of load(mf)){const mn=[].concat(o.material).map(m=>m.name).join('+');if(/^Bursa|^Fascia|^Articular/.test(mn))continue;const k=merge(canon(/_muscle$/.test(o.name)&&!/Transverse_ary/.test(o.name)?o.name+'l':o.name));
  if(ids.has(k))add(M,k,piece(o,.24,500,5200));else if(/calcaneal-tendon|iliotibial|epicranial|retinaculum|plantar-apon|inguinal|linea-alba/.test(k))add(C,'connective',piece(o,.15,300,2200));else un.add(k)}
console.log('skipped',[...un].join(' '),'| missing',[...ids].filter(i=>!M.has(i)).join(' '));
const alias={'quadriceps-femoris':['rectus-femoris','vastus-lateralis','vastus-medialis','vastus-intermedius'],'triceps-surae':['gastrocnemius','soleus'],iliopsoas:['psoas-major','iliacus'],'levator-ani':['pubo-analis','pubococcygeus','iliococcygeus'],'erector-spinae':['iliocostalis','longissimus'],'trochanteric-insertion':['obturator-internus','superior-gemellus','inferior-gemellus'],
 'common-flexor-tendon':['flexor-carpi-radialis','palmaris-longus','flexor-digitorum-superficialis','pronator-teres','flexor-carpi-ulnaris'],'common-extensor-tendon':['extensor-carpi-radialis-brevis','extensor-digitorum','extensor-digiti-minimi','extensor-carpi-ulnaris']};
const B=new Map(),AT=new Map();const bone=n=>{const k=(side(n)&&n!=='Vomer'?n.slice(0,-1):n).replace(/_bone$/,'').replace(/[()]/g,'').toLowerCase().replace(/_/g,'-');
  if(/sinus|cells|malleus|incus|stapes/.test(k))return null;if(/canine|molar|incisor/.test(k))return'teeth';if(/costal-cartilage/.test(k))return'costal-cartilages';if(/-rib$/.test(k))return'ribs';
  if(/vertebra-c|^atlas|^axis/.test(k))return'cervical-vertebrae';if(/vertebra-t/.test(k))return'thoracic-vertebrae';if(/vertebra-l/.test(k))return'lumbar-vertebrae';
  if(/phalanx.*hand/.test(k))return'phalanges-of-hand';if(/phalanx.*foot|sesamoid/.test(k))return'phalanges-of-foot';if(/metacarpal/.test(k))return'metacarpals';if(/metatarsal/.test(k))return'metatarsals';
  if(/cuneiform/.test(k))return'cuneiforms';if(/sternum|xiphoid/.test(k))return'sternum';if(/cricoid|thyroid|arytenoid|corniculate/.test(k))return'laryngeal-cartilages';if(/nasal-sept|alar-cart/.test(k))return'nasal-cartilages';return k};
for(const o of load(sf)){const mn=[].concat(o.material).map(m=>m.name).join('+');if(/^__DEFAULT$/.test(mn))continue;
  const m=/(^|\+)(Origin|End|Muscular)/.test(mn)&&o.name.match(/^(.*?)(o|e)(\d*)(r|l)$/);
  if(m){const k=merge(canon(m[1]+'r')),kind=m[2]==='o'||/(^|\+)(Origin|Musc)/.test(mn)?'o':'i';for(const id of alias[k]||[k])if(ids.has(id))add(AT,id+'__'+kind,piece(o,.5,60,900));continue}
  if(/Origin|End-/.test(mn))continue;const k=bone(o.name);if(k)add(B,k,piece(o,.3,260,3800))}
const mi=await write('muscles',M,true),bi=await write('skeleton',B,false),ai=await write('attachments',AT,false);await write('connective',C,false);
const man={muscles:{},bones:{}};for(const k in mi)man.muscles[k]={c:mi[k].c,s:mi[k].s,o:!!ai[k+'__o'],i:!!ai[k+'__i']};for(const k in bi)man.bones[k]={c:bi[k].c,s:bi[k].s};
fs.writeFileSync('data/manifest.json',JSON.stringify(man));console.log(Object.keys(bi).join(' '));
