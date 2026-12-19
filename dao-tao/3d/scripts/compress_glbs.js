import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const fs = require('fs');
const path = require('path');

const TOOLS_MODULES = '/Users/namdepchai/.gemini/antigravity/brain/fdc9abf4-8c74-49c0-af8c-298df3d3d0fb/scratch/tools/node_modules';
const { NodeIO } = require(path.join(TOOLS_MODULES, '@gltf-transform/core'));
const { ALL_EXTENSIONS } = require(path.join(TOOLS_MODULES, '@gltf-transform/extensions'));
const { dedup, prune, draco, textureCompress } = require(path.join(TOOLS_MODULES, '@gltf-transform/functions'));
const draco3d = require(path.join(TOOLS_MODULES, 'draco3dgltf'));
const sharp = require(path.join(TOOLS_MODULES, 'sharp'));

const RAW_DIR = process.env.RAW_GLB_DIR || '/Users/namdepchai/.gemini/antigravity/brain/e778e39c-919d-47f2-b545-f9422821b35c/scratch/raw_glbs';
const OUT_DIR = '/Users/namdepchai/Downloads/tong-hop-pos-dao-tao/dao-tao/3d/mo-hinh';

async function main() {
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const defaultFiles = [
    'sp01-gentadox.glb',
    'sp05-oxytetra-50.glb',
    'sp05-oxytetra-50-hop.glb',
    'sp05-oxytetra-50-goi.glb',
    'sp12-bo-dam-dac.glb',
  ];
  const files = process.env.ONLY_GLBS
    ? process.env.ONLY_GLBS.split(',').map((s) => s.trim()).filter(Boolean)
    : defaultFiles;

  for (const f of files) {
    const inPath = path.join(RAW_DIR, f);
    const outPath = path.join(OUT_DIR, f);
    const doc = await io.read(inPath);

    // Ensure trilinear mipmapping on all material texture infos (Bước 2A.3)
    for (const mat of doc.getRoot().listMaterials()) {
      for (const getter of ['getBaseColorTextureInfo', 'getMetallicRoughnessTextureInfo', 'getOcclusionTextureInfo', 'getNormalTextureInfo']) {
        const info = typeof mat[getter] === 'function' ? mat[getter]() : null;
        if (info) {
          info.setMagFilter(9729); // LINEAR
          info.setMinFilter(9987); // LINEAR_MIPMAP_LINEAR
        }
      }
    }

    // Compress BaseColor at high WebP quality (88) for ultra-sharp dosage typography (K5)
    // and ORM/Normal maps at WebP quality (80)
    await doc.transform(
      dedup(),
      prune(),
      textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        resize: [2048, 2048],
        slots: /^(baseColorTexture|emissiveTexture)$/,
        quality: 88,
      }),
      textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        resize: [1024, 1024],
        slots: /^(metallicRoughnessTexture|occlusionTexture|normalTexture)$/,
        quality: 80,
      }),
      draco({
        method: 'edgebreaker',
        quantizePosition: 14,
        quantizeNormal: 10,
        quantizeTexcoord: 12,
      })
    );

    await io.write(outPath, doc);

    // Compute exact triangle count, bounding box, texture dimensions, and compressed size
    let tris = 0;
    let verts = 0;
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const idx = prim.getIndices();
        const pos = prim.getAttribute('POSITION');
        if (idx) tris += idx.getCount() / 3;
        else if (pos) tris += pos.getCount() / 3;
        if (pos) verts += pos.getCount();
      }
    }
    const texSummary = doc.getRoot().listTextures().map((t) => {
      const sz = t.getSize();
      return `${sz ? sz.join('x') : '?'} (${t.getMimeType()}, ${(t.getImage().byteLength / 1024).toFixed(1)}KB)`;
    });
    const stat = fs.statSync(outPath);
    const mb = (stat.size / 1024 / 1024).toFixed(3);
    const kb = (stat.size / 1024).toFixed(1);
    console.log(`[OK] ${f}: ${kb} KB (${mb} MB) | tris=${tris} | verts=${verts} | textures=[${texSummary.join(', ')}]`);
    if (stat.size > 2 * 1024 * 1024) {
      throw new Error(`${f} exceeded 2 MB limit!`);
    }
    if (tris >= 20000) {
      throw new Error(`${f} exceeded 20,000 triangles limit!`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
