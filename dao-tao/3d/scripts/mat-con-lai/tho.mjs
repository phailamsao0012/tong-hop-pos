import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import draco3d from 'draco3dgltf'; import sharp from 'sharp'; import fs from 'fs';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco3d.createDecoderModule()});
fs.mkdirSync('/tmp/nhan/glb-tho',{recursive:true});
await Promise.all(fs.readdirSync('/tmp/nhan/glb').map(async f=>{const d=await io.read('/tmp/nhan/glb/'+f); for(const e of d.getRoot().listExtensionsUsed()) if(/draco|webp/.test(e.extensionName)) e.dispose(); for(const t of d.getRoot().listTextures()) t.setImage(new Uint8Array(await sharp(t.getImage()).png({compressionLevel:1}).toBuffer())).setMimeType('image/png'); await io.write('/tmp/nhan/glb-tho/'+f,d);}));
