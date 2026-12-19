const fs = require('fs');
const path = require('path');

const TOOLS_MODULES = '/Users/namdepchai/.gemini/antigravity/brain/fdc9abf4-8c74-49c0-af8c-298df3d3d0fb/scratch/tools/node_modules';
const { NodeIO } = require(path.join(TOOLS_MODULES, '@gltf-transform/core'));
const { ALL_EXTENSIONS } = require(path.join(TOOLS_MODULES, '@gltf-transform/extensions'));
const draco3d = require(path.join(TOOLS_MODULES, 'draco3dgltf'));

const MO_HINH_DIR = path.resolve(__dirname, '..', 'mo-hinh');

// Expected dimensions in mm: [width_X, height_Y_up, depth_Z]
const EXPECTED_MM = {
  'sp01-gentadox.glb': [120, 166, 114],
  'sp05-oxytetra-50-hop.glb': [118, 168, 113],
  'sp05-oxytetra-50-goi.glb': [114, 150, 16],
  'sp07-bogaru.glb': [88, 240, 88],
  'sp08-detox-power.glb': [204, 276, 58],
  'sp10-nutrimax.glb': [162, 241, 52],
  'sp12-bo-dam-dac.glb': [200, 278, 58],
  'sp14-gluco-k-c.glb': [204, 274, 58],
  'sp15-canxi-khoang.glb': [200, 277, 58],
  'sp17-allzyme.glb': [204, 274, 58],
  'sp18-bencid-100.glb': [86, 245, 86],
  'sp20-good-kill.glb': [80, 224, 80],
};

function multiplyMat4(a, b) {
  const out = new Array(16).fill(0);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
  }
  return out;
}

function transformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

async function main() {
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const files = fs.readdirSync(MO_HINH_DIR).filter((f) => f.endsWith('.glb')).sort();
  if (files.length === 0) {
    throw new Error('No .glb files found in mo-hinh/');
  }

  let hasFailure = false;
  console.log('=== KIEM DINH MO HINH .GLB ===');

  for (const f of files) {
    const full = path.join(MO_HINH_DIR, f);
    const stat = fs.statSync(full);
    const sizeMB = stat.size / (1024 * 1024);
    const doc = await io.read(full);
    const root = doc.getRoot();

    let tris = 0;
    let verts = 0;
    for (const mesh of root.listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const idx = prim.getIndices();
        const pos = prim.getAttribute('POSITION');
        if (idx) tris += idx.getCount() / 3;
        else if (pos) tris += pos.getCount() / 3;
        if (pos) verts += pos.getCount();
      }
    }

    // World bounding box across scene nodes
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    function visitNode(node, parentMat) {
      const localMat = node.getMatrix();
      const worldMat = multiplyMat4(parentMat, localMat);
      const mesh = node.getMesh();
      if (mesh) {
        for (const prim of mesh.listPrimitives()) {
          const pos = prim.getAttribute('POSITION');
          if (!pos) continue;
          const el = [0, 0, 0];
          for (let i = 0; i < pos.getCount(); i++) {
            pos.getElement(i, el);
            const wp = transformPoint(worldMat, el);
            for (let k = 0; k < 3; k++) {
              if (wp[k] < min[k]) min[k] = wp[k];
              if (wp[k] > max[k]) max[k] = wp[k];
            }
          }
        }
      }
      for (const child of node.listChildren()) visitNode(child, worldMat);
    }
    const ident = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
    for (const scene of root.listScenes()) {
      for (const node of scene.listChildren()) visitNode(node, ident);
    }
    const bboxMM = [
      (max[0] - min[0]) * 1000,
      (max[1] - min[1]) * 1000,
      (max[2] - min[2]) * 1000,
    ];

    let maxTexDim = 0;
    for (const tex of root.listTextures()) {
      const sz = tex.getSize();
      if (sz) maxTexDim = Math.max(maxTexDim, sz[0], sz[1]);
    }

    let mipmapOk = true;
    let pbrSlots = 0;
    for (const mat of root.listMaterials()) {
      for (const getter of ['getBaseColorTextureInfo', 'getMetallicRoughnessTextureInfo', 'getOcclusionTextureInfo', 'getNormalTextureInfo']) {
        const info = typeof mat[getter] === 'function' ? mat[getter]() : null;
        if (info) {
          pbrSlots++;
          if (info.getMinFilter() !== 9987) mipmapOk = false;
        }
      }
    }

    let dimCheck = 'combo';
    let dimOk = true;
    if (EXPECTED_MM[f]) {
      const exp = EXPECTED_MM[f];
      const errs = exp.map((e, idx) => Math.abs(bboxMM[idx] - e) / e * 100);
      const maxErr = Math.max(...errs);
      dimCheck = `err_max=${maxErr.toFixed(2)}%`;
      if (maxErr > 2.0) dimOk = false;
    }

    const sizeOk = stat.size <= 2 * 1024 * 1024;
    const trisOk = tris < 20000;
    const texOk = maxTexDim <= 2048;
    const ok = sizeOk && trisOk && texOk && mipmapOk && dimOk;
    if (!ok) hasFailure = true;

    console.log(
      `[${ok ? 'PASS' : 'FAIL'}] ${f.padEnd(26)} | size=${sizeMB.toFixed(3)}MB (<=2MB:${sizeOk}) | tris=${String(tris).padStart(5)} (<20k:${trisOk}) | maxTex=${maxTexDim}px (<=2048:${texOk}) | mipmap=${mipmapOk} | pbrSlots=${pbrSlots} | bbox=${bboxMM.map((v) => v.toFixed(1)).join('x')}mm (${dimCheck})`
    );
  }

  if (hasFailure) {
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
