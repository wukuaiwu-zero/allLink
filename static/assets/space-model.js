// A small furnished AllLinkScan scene for trying the viewer before capturing a home.
const spaceModel = (() => {
  const { parseScan, buildScanPlan, MeshBatch, buildItemMesh } = studioGeometry;
  function example() {
    let next = 0;
    const el = (kind, x, z, w, d, h, yaw = 0, base = 0) => ({
      id: String(++next),
      kind,
      x,
      z,
      y: base + h / 2,
      w,
      h,
      d,
      yaw,
    });
    const turn = Math.PI / 2;
    const windowPane = (x, z, w, a = 0) => el('window', x, z, w, 0, 1.5, a, 0.72);
    const door = (x, z, a = turn) => el('door', x, z, 0.94, 0, 2.1, a);
    function room(name, x, z, w, d, openings, objects) {
      const outline = [
        [x, z],
        [x + w, z],
        [x + w, z + d],
        [x, z + d],
      ];
      const walls = outline.map(([a, b], i) => {
        const [c, e] = outline[(i + 1) % 4];
        return el(
          'wall',
          (a + c) / 2,
          (b + e) / 2,
          Math.hypot(c - a, e - b),
          0,
          2.75,
          -Math.atan2(e - b, c - a),
        );
      });
      return { id: name, name, walls, floors: [outline], openings, objects, photos: [] };
    }
    return {
      format: 'AllLinkScan',
      version: 1,
      id: 'example',
      unit: 'm',
      rooms: [
        room(
          '客厅',
          0,
          0,
          4.5,
          6,
          [windowPane(2.3, 0, 2.8), door(4.5, 2.55), door(4.5, 4.45), door(1, 6, 0)],
          [
            el('sofa', 0.73, 2.24, 2.9, 1, 0.89, turn),
            el('table', 2.03, 2.22, 0.76, 1.4, 0.36),
            el('television', 4.3, 1.12, 1.52, 0.14, 0.92, -turn, 0.41),
            el('storage', 4.12, 1.13, 1.8, 0.38, 0.38, -turn),
            el('table', 2.58, 4.94, 1.54, 0.86, 0.76),
            ...[2.19, 2.97].flatMap(x => [4.31, 5.56].map(z => el('chair', x, z, 0.45, 0.42, 0.52))),
          ],
        ),
        room(
          '卧室',
          4.5,
          0,
          3.65,
          3.4,
          [windowPane(6.4, 0, 2), door(4.5, 2.55)],
          [
            el('bed', 6.85, 1.42, 1.8, 2.18, 0.95, -turn),
            el('storage', 6.8, 3.03, 2.28, 0.52, 2.2, Math.PI),
            el('storage', 7.68, 0.33, 0.6, 0.4, 0.48),
          ],
        ),
        room(
          '书房',
          4.5,
          3.4,
          3.65,
          2.6,
          [windowPane(8.15, 4.55, 1.5, turn), door(4.5, 4.45)],
          [
            el('table', 7.62, 4.64, 1.9, 0.74, 0.76, turn),
            el('chair', 6.9, 4.72, 0.55, 0.52, 0.63),
            el('storage', 5.72, 5.65, 1.94, 0.44, 1.5, Math.PI),
          ],
        ),
      ],
    };
  }

  function load(input) {
    const raw = input || example();
    const survey = parseScan(raw);
    // Keep source identifiers for later device bindings. Never persist image metadata.
    for (const room of survey.rooms) room.photos = [];
    const view = buildScanPlan(survey);
    return { survey, view, sample: !input };
  }

  function focus(model, id) {
    if (!id) return model.view;
    const room = model.survey.rooms.find(r => r.id === id);
    return room ? buildScanPlan({ id: model.survey.id, rooms: [room] }) : model.view;
  }

  // Reuse Studio's triangulation, shared wall cuts and parametric furniture.
  // The mobile cutaway shows a low wall; the original measurements stay intact.
  function mesh(plan) {
    const batch = new MeshBatch();
    const top = [0, 1, 0];
    for (const [index, floor] of plan.floors.entries()) {
      const colors = [
        [0.94, 0.86, 0.74],
        [0.86, 0.74, 0.61],
        [0.85, 0.86, 0.77],
      ];
      const points = floor.points.map(([x, z]) => [x, 0, z]);
      for (let i = 0; i < floor.indices.length; i += 3) {
        const tri = floor.indices.slice(i, i + 3).map(n => points[n]);
        batch.pushTri(...tri, top, colors[index % colors.length], 9);
      }
    }
    const plaster = [0.96, 0.94, 0.88],
      oak = [0.61, 0.45, 0.31],
      glass = [0.46, 0.77, 0.83];
    for (const wall of plan.walls) {
      const { x, z, w, rot } = wall;
      const height = Math.min(1.02, wall.height);
      batch.addBox(x, (height - 0.15) / 2, z, w + 0.018, height + 0.15, 0.128, rot, plaster);
      batch.addBox(x, height + 0.012, z, w + 0.022, 0.024, 0.14, rot, [0.99, 0.99, 0.96]);
      batch.addBox(x, 0.048, z, w, 0.095, 0.145, rot, [0.72, 0.65, 0.55]);
    }
    for (const a of plan.apertures) {
      const box = (t, y, w, h, d, c) =>
        batch.addBox(a.x + Math.cos(a.rot) * t, y, a.z - Math.sin(a.rot) * t, w, h, d, a.rot, c);
      const win = a.kind === 'window';
      box(0, -0.065, a.w, 0.13, 0.13, oak);
      if (win) {
        const sill = Math.min(0.62, a.bottom);
        box(0, sill / 2, a.w, sill, 0.126, plaster);
        box(0, sill + 0.018, a.w, 0.036, 0.19, oak);
        box(0, (1.03 + sill) / 2, a.w, 1.03 - sill, 0.046, glass);
        box(0, 1.03, a.w, 0.046, 0.1, plaster);
        box(0, (1.03 + sill) / 2, 0.044, 1.03 - sill, 0.09, plaster);
      }
      if (win || a.kind === 'door') {
        for (const k of [-1, 1]) box((k * a.w) / 2, 0.514, 0.046, 1.03, 0.149, win ? plaster : oak);
      }
    }
    // Avoid unlimited high-detail geometry on devices with a small GPU heap.
    let detail = 0;
    for (const spec of plan.items) {
      if (
        spec.type === 'tv' &&
        plan.devices?.some(b => b.model === 'tv' && Math.hypot(b.x - spec.x, b.z - spec.z) < 0.4)
      )
        continue;
      const item = { ...spec, ...spec.overrides, scanned: true };
      const { x, z, w, d, h, mountY, rot } = item;
      if (++detail > 100 || batch.data.length > 900000) {
        batch.addBox(x, mountY + h / 2, z, w, h, d, rot, [0.76, 0.71, 0.64]);
      } else {
        buildItemMesh(item, batch, batch, batch, [], false, 0);
      }
    }
    for (const b of plan.devices || []) {
      if (batch.data.length > 2400000) break;
      deviceModels.append(batch, catalogue.products.get(b.model), b.x, b.base, b.z, b.yaw);
    }
    return new Float32Array(batch.data);
  }
  function inside(points, x, z) {
    let hit = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [u, v] = points[i],
        [a, b] = points[j];
      if (v > z !== b > z && x < ((a - u) * (z - v)) / (b - v) + u) hit = !hit;
    }
    return hit;
  }
  function regions(plan) {
    let index = 0;
    return plan.survey.rooms.map((room, i) => {
      const floors = plan.floors.slice(index, (index += room.floors.length || 1));
      const { cx, cz, areaText } = plan.rooms[i];
      const points = floors.reduce((a, b) => (a.area > b.area ? a : b)).points;
      const center = [0, 1].map(k => points.reduce((v, p) => v + p[k], 0) / points.length);
      const label = inside(points, ...center) ? center : [cx, cz];
      return { id: room.id, name: room.name, label, areaText, floors };
    });
  }
  return { load, focus, mesh, regions, inside };
})();
