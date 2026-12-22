// Dán các mặt nhãn còn thiếu vào .glb: hộp đủ 6 mặt, gói/túi đủ 2 mặt, chai đủ vòng 360 độ. Mặt có ảnh chụp thật giữ nguyên.
import { NodeIO, Primitive } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { draco, prune, dedup } from '@gltf-transform/functions'; import draco3d from 'draco3dgltf'; import sharp from 'sharp'; import fs from 'fs';
const N=(process.env.GOC_3D||'dao-tao/3d')+'/nhan-phang/', M=process.env.VAO||(process.env.GOC_3D||'dao-tao/3d')+'/mo-hinh/', RA=process.env.RA||'/tmp/nhan/glb/'; fs.mkdirSync(RA,{recursive:true});
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco3d.createDecoderModule(),'draco3d.encoder':await draco3d.createEncoderModule()});
const hop=(sp,o)=>({hop:Object.fromEntries(['sau','phai','tren','duoi'].map(k=>[k,`${sp}/${k}.png`])),...o});
const viec={
 'sp01-gentadox':hop('sp01-gentadox',{bo:['phai','tren']}), 'sp03-flodoxy':hop('sp03-flodoxy',{lung:'sp03-flodoxy/goi-sau.png'}),
 'sp05-oxytetra-50':hop('sp05-oxytetra-50',{trai:'sp05-oxytetra-50/trai.png',bo:['tren'],lung:'sp05-oxytetra-50/goi-sau.png'}), 'sp05-oxytetra-50-hop':hop('sp05-oxytetra-50',{trai:'sp05-oxytetra-50/trai.png',bo:['tren']}), 'sp05-oxytetra-50-goi':{lung:'sp05-oxytetra-50/goi-sau.png'},
 'sp08-detox-power':{lung:'sp08-detox-power/sau.png'}, 'sp10-nutrimax':{lung:'sp10-nutrimax/sau.png'}, 'sp14-gluco-k-c':{lung:'sp14-gluco-k-c/sau.png'}, 'sp17-allzyme':{lung:'sp17-allzyme/sau.png'},
 'sp07-bogaru':{vong:'sp07-bogaru/vong-360.png'}, 'sp18-bencid-100':{vong:'sp18-bencid-100/vong-360.png'} };
const anh=async p=>new Uint8Array(await sharp(N+p).webp({quality:88,effort:6}).toBuffer());
for (const [sp,v] of Object.entries(viec)) { if(process.argv[2]&&!sp.includes(process.argv[2])) continue;
 const d=await io.read(M+sp+'.glb'); const nho=new Map(); const loi=[];
 const vat=async(goc,p)=>{ if(nho.has(p)) return nho.get(p); const t=d.createTexture(p).setImage(await anh(p)).setMimeType('image/webp'); const m=goc.clone().setName(p.replace(/[/.]/g,'_')).setBaseColorTexture(t).setBaseColorFactor([1,1,1,1]); m.getBaseColorTextureInfo().setMagFilter(9729).setMinFilter(9987).setTexCoord(0); nho.set(p,m); return m; };
 for (const mesh of d.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { const m=p.getMaterial(), ten=m.getName(), P=p.getAttribute('POSITION');
  if (v.hop && /_Plain$/.test(ten)) { const a=P.getMin([]),b=P.getMax([]); const k=b[2]-a[2]<.004?(a[2]<0?'sau':'?'):b[0]-a[0]<.004?(a[0]>0?'phai':'?'):b[1]-a[1]<.004?(a[1]<.01?'duoi':'tren'):'?';
    if(k==='?'||v.bo?.includes(k)) { loi.push(ten+':'+k); continue; } if(k==='sau') p.setMaterial(mesh.listPrimitives().find(q=>/_Truoc$/.test(q.getMaterial().getName())).getMaterial()); else p.setMaterial(await vat(m,v.hop[k])); loi.push('✓'+k); }
  else if (v.trai && /_Trai$/.test(ten)) { p.setMaterial(await vat(m,v.trai)); loi.push('✓trai'); }
  else if (v.lung && /_Sau$/.test(ten)) { p.setMaterial(await vat(m,v.lung)); loi.push('✓lưng'); }
  else if (v.vong && /_Label$/.test(ten)) { let y0=9,y1=-9,r=0; for(let i=0;i<P.getCount();i++){const [x,y,z]=P.getElement(i,[]);y0=Math.min(y0,y);y1=Math.max(y1,y);r=Math.max(r,Math.hypot(x,z));}
    const A=180,B=2,pos=[],nor=[],uv=[],tan=[],idx=[]; for(let j=0;j<=B;j++)for(let i=0;i<=A;i++){const t=(i/A-.5)*2*Math.PI,s=Math.sin(t),c=Math.cos(t);pos.push(r*s,y0+(y1-y0)*j/B,r*c);nor.push(s,0,c);uv.push(i/A,1-j/B);tan.push(c,0,-s,1);}
    for(let j=0;j<B;j++)for(let i=0;i<A;i++){const a=j*(A+1)+i,b=a+1,e=a+A+1,f=e+1;idx.push(a,b,f,a,f,e);}
    const buf=d.getRoot().listBuffers()[0]||d.createBuffer(); const at=(arr,ty)=>d.createAccessor().setType(ty).setArray(arr).setBuffer(buf);
    p.setAttribute('POSITION',at(new Float32Array(pos),'VEC3')).setAttribute('NORMAL',at(new Float32Array(nor),'VEC3')).setAttribute('TEXCOORD_0',at(new Float32Array(uv),'VEC2')).setAttribute('TANGENT',at(new Float32Array(tan),'VEC4')).setIndices(at(new Uint32Array(idx),'SCALAR'));
    p.setMaterial(await vat(m,v.vong)); loi.push('✓vòng r='+r.toFixed(4)); } }
 if(['sp03-flodoxy','sp05-oxytetra-50'].includes(sp)) for(const n of d.getRoot().listNodes()) if(/_goi$/.test(n.getName())){const t=n.getTranslation();n.setTranslation([t[0],t[1],.078]);loi.push('gói ra trước')}
 await d.transform(dedup({propertyTypes:['Texture','Accessor']}),prune({keepAttributes:true}),draco({method:'edgebreaker',quantizePosition:14,quantizeNormal:10,quantizeTexcoord:12}));
 await io.write(RA+sp+'.glb',d); console.log(sp,(fs.statSync(RA+sp+'.glb').size/1024|0)+'KB',loi.join(' ')); }
