// Export the same vertex-coloured meshes used by WebGL as glTF 2.0 binary files.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const models = require('node:vm').runInNewContext(
  fs.readFileSync(path.join(root, 'static/assets/device-models.js'), 'utf8') + ';deviceModels',
);
const products = require('../core/catalog.json').map(row => row.product);
const dest = path.join(root, 'build/models');
fs.mkdirSync(dest, { recursive: true });
function exportModel(product) {
  const faces = models.geometry(product);
  const bytes = Buffer.alloc(faces.length * 3 * 28);
  const min = [Infinity, Infinity, Infinity],
    max = min.map(n => -n);
  const vertices = [];
  let offset = 0;
  for (const [a, b, c, n, color] of faces) {
    for (const p of [a, b, c]) {
      p.forEach((value, i) => {
        assert(Number.isFinite(value));
        max[i] = Math.max(max[i], value);
        min[i] = Math.min(min[i], value);
        bytes.writeFloatLE(value, offset + i * 4);
        bytes.writeFloatLE(n[i], offset + 12 + i * 4);
        bytes.writeUInt8(Math.round(Math.pow(color[i], 2.2) * 255), offset + 24 + i);
      });
      bytes[offset + 27] = 255;
      offset += 28;
    }
    // Compact native vertex stream: 3 positions (0.1 mm, signed) + sRGB per triangle.
    vertices.push(
      ...[a, b, c].flat().map(v => Math.round(v * 10000)),
      ...color.map(v => Math.round(v * 255)),
    );
  }
  for (const [i, mm] of [product.mm[0], product.mm[2], product.mm[1]].entries())
    assert(Math.abs((max[i] - min[i]) * 1000 - mm) < 0.001);
  const accessor = { bufferView: 0, componentType: 5126, count: faces.length * 3, type: 'VEC3' };
  const json = {
    asset: { version: '2.0', generator: 'AllLink' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: product.brand + ' ' + product.model, mesh: 0, extras: product }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 } }] }],
    buffers: [{ byteLength: bytes.length }],
    bufferViews: [{ buffer: 0, byteLength: bytes.length, byteStride: 28, target: 34962 }],
    accessors: [
      { ...accessor, min, max },
      { ...accessor, byteOffset: 12 },
      { ...accessor, byteOffset: 24, type: 'VEC4', componentType: 5121, normalized: true },
    ],
  };
  const metadata = Buffer.from(JSON.stringify(json));
  const padded = Buffer.alloc(Math.ceil(metadata.length / 4) * 4, 32);
  metadata.copy(padded);
  function words(...values) {
    const out = Buffer.alloc(values.length * 4);
    values.forEach((n, i) => out.writeUInt32LE(n, i * 4));
    return out;
  }
  const glb = Buffer.concat([
    words(0x46546c67, 2, 28 + padded.length + bytes.length, padded.length, 0x4e4f534a),
    padded,
    words(bytes.length, 0x004e4942),
    bytes,
  ]);
  fs.writeFileSync(path.join(dest, product.key + '.glb'), glb);
  const pack = Buffer.alloc(vertices.length * 2);
  vertices.forEach((v, i) => pack.writeInt16LE(v, i * 2));
  return pack.toString('base64');
}
const packed = Object.fromEntries(products.map(p => [p.key, exportModel(p)]));
const output = JSON.stringify(packed, null, 2) + '\n';
const file = path.join(root, 'clients/shared/meshes.json');
if (process.argv.includes('--check')) assert.equal(fs.readFileSync(file, 'utf8'), output);
else fs.writeFileSync(file, output);
fs.copyFileSync(path.join(root, 'core/catalog.json'), path.join(dest, 'catalog.json'));
console.log(products.length, 'models, validated metric bounds,', output.length, 'bytes in native package');
const catalog = require('../core/catalog.json');
const rows = [
  [
    '品牌',
    '型号',
    '类型',
    '宽 mm',
    '深 mm',
    '高 mm',
    '参数与地区说明',
    '模拟实体',
    '模拟房间',
    '模拟状态',
    '模型文件',
    '厂商资料',
  ],
];
for (const { product: p, entity_id, demo } of catalog) {
  rows.push([
    p.brand,
    p.model,
    p.category,
    ...p.mm,
    p.spec,
    entity_id,
    demo.room,
    demo.state,
    p.key + '.glb',
    p.source,
  ]);
}
const csv = rows
  .map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(','))
  .join('\r\n');
fs.writeFileSync(path.join(dest, 'devices.csv'), '\ufeff' + csv + '\r\n');
