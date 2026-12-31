// Optional: refresh the offline geometry snapshot from a sibling Studio checkout.
// Native, server and CI builds use the checked-in snapshot without Node or pnpm.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..', 'smart-home-3d-studio');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const ts = require(path.join(root, 'node_modules/typescript'));
function part(file, start = '', end = '') {
  const body = read('src/' + file + '.ts');
  if (!body.includes(start) || !body.includes(end)) throw new Error('Check upstream ' + file);
  const src = body
    .slice(body.indexOf(start), end ? body.indexOf(end) : undefined)
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '');
  return (
    '// ' +
    file +
    '.ts\n' +
    ts
      .transpileModule(src, {
        compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None },
      })
      .outputText.trim()
  );
}
const ear = 'node_modules/earcut/';
const js = [
  '// Smart Home 3D Studio ' +
    JSON.parse(read('package.json')).version +
    ' · refreshed by scripts/sync-studio.cjs',
  '/* earcut ' +
    JSON.parse(read(ear + 'package.json')).version +
    '\n' +
    read(ear + 'LICENSE').trim() +
    '\n*/',
  "const studioGeometry = (() => {\n'use strict';",
  'const exports = {}, module = { exports };',
  read(ear + 'dist/earcut.min.js').trim(),
  'const earcut = exports.default;',
  part('core/scanFile', 'function requireValid', 'export async function readScan'),
  part('core/scanGeometry'),
  part('data/catalog', 'export const PROP_COLORS:', 'export const CUSTOM_QUICK_TEMPLATES:'),
  part('engine/math', 'export function normalize', 'export function perspective'),
  part('engine/meshBatch'),
  part('engine/itemMeshBuilder'),
  'return { parseScan, buildScanPlan, MeshBatch, buildItemMesh };\n})();\n',
].join('\n');
fs.writeFileSync(path.join(__dirname, '../static/assets/studio.js'), js);
