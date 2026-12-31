// Compact, original illustrations. Local +Z is the front, Y up, origin at the foot.
// Shape coordinates are fractions of the manufacturer's W × D × H envelope.
const deviceModels = (() => {
  const white = 0xf7f7f3,
    edge = 0xbfcbd0,
    dark = 0x22313c,
    black = 0x101721,
    silver = 0x8496a1,
    lcd = 0x254860,
    cyan = 0x61e6db,
    ice = 0xceeeff,
    amber = 0xffde88;
  const { sin, cos, PI } = Math;
  const colors = new Map();
  function color(c) {
    if (!colors.has(c))
      colors.set(
        c,
        [16, 8, 0].map(k => ((c >> k) & 255) / 255),
      );
    return colors.get(c);
  }
  const cache = new Map();
  function geometry(product) {
    if (cache.has(product.key)) return cache.get(product.key);
    const [w, d, h] = product.mm.map(v => v / 1000);
    const faces = [];
    // Revolve a profile, or extrude a rounded rectangle. Front-facing parts rotate
    // the profile's axis to Z. Coordinates are converted to metres before normals.
    function loft(c, x, y, z, a, b, profile, front = false, radius = 0.5, roll = 0) {
      const ring = [];
      const circle = radius === 0.5;
      const segments = circle ? 6 : radius ? 3 : 0;
      for (let j = 0; j < 4; j++)
        for (let i = 0; i <= segments - (circle ? 1 : 0); i++) {
          const t = ((j + i / (segments || 1)) * PI) / 2;
          ring.push([
            (j === 0 || j === 3 ? 1 : -1) * (0.5 - radius) + cos(t) * radius,
            (j < 2 ? 1 : -1) * (0.5 - radius) + sin(t) * radius,
          ]);
        }
      function point(u, v, t) {
        const du = u * a,
          dv = v * b;
        const X = du * cos(roll) - (dv * sin(roll) * h) / w,
          Y = (du * sin(roll) * w) / h + dv * cos(roll);
        return [(x + X) * w, (y + (front ? -Y : t)) * h, (z + (front ? t : Y)) * d];
      }
      function triangle(A, B, C) {
        const [u, v, t] = B.map((n, i) => n - A[i]),
          [p, q, r] = C.map((n, i) => n - A[i]);
        const normal = [v * r - t * q, t * p - u * r, u * q - v * p];
        const length = Math.hypot(...normal);
        if (length > 1e-14) faces.push([A, B, C, normal.map(n => n / length), color(c)]);
      }
      let prev;
      for (const [t, scale] of profile) {
        const next = ring.map(([u, v]) => point(u * scale, v * scale, t));
        for (let i = 0; i < ring.length; i++) {
          const j = (i + 1) % ring.length;
          if (!prev) triangle(point(0, 0, t), next[i], next[j]);
          else {
            triangle(prev[i], next[i], next[j]);
            triangle(prev[i], next[j], prev[j]);
          }
          if (t === profile.at(-1)[0]) triangle(point(0, 0, t), next[j], next[i]);
        }
        prev = next;
      }
    }
    const box = (c, x, y, z, a, b, f, r = 0, roll = 0) =>
      loft(
        c,
        x,
        y,
        z,
        a,
        b,
        [
          [-f / 2, 1],
          [f / 2, 1],
        ],
        true,
        r,
        roll,
      );
    const disc = (c, x, y, z, a, b, f) => box(c, x, y, z, a, b, f, 0.5);
    const drum = (c, y, height, diameter = 1, x = 0, z = 0) =>
      loft(c, x, y, z, diameter, diameter, [
        [0, 0.97],
        [height * 0.08, 1],
        [height * 0.94, 1],
        [height, 0.97],
      ]);
    const band = (c, y, s) => drum(c, y, s, 0.995);
    const face = (c, y, a, b, z = 0.47) => box(c, 0, y, z, a, b, 0.04, 0.08);
    const vents = (count, start, end, x, width, z = 0.494) => {
      for (let i = 0; i < count; i++)
        box(dark, x, start + ((end - start) * i) / count, z, width, 0.011, 0.009);
    };
    const lens = (x, y, a, b, z = 0.47) => {
      disc(black, x, y, z, a, b, 0.026);
      disc(lcd, x, y, z + 0.014, a * 0.62, b * 0.62, 0.015);
      disc(ice, x - a * 0.1, y + b * 0.08, z + 0.023, a * 0.16, b * 0.16, 0.01);
    };
    const led = (x, y, z = 0.493) => disc(cyan, x, y, z, 0.044, 0.028, 0.01);
    switch (product.key) {
      case 'ceiling':
        drum(white, 0, 0.74);
        band(edge, 0.74, 0.05);
        drum(white, 0.79, 0.21, 0.89);
        drum(amber, 0.025, 0.05, 0.99);
        break;
      case 'curtain':
        box(white, 0, 0.29, 0, 1, 0.58, 0.96, 0.19);
        for (const k of [-1, 1]) {
          box(white, k * 0.37, 0.72, 0, 0.23, 0.48, 0.64, 0.11);
          disc(dark, k * 0.36, 0.93, 0, 0.28, 0.14, 0.72);
          disc(edge, k * 0.36, 0.93, 0.37, 0.13, 0.06, 0.05);
        }
        disc(dark, 0, 0.59, 0, 0.44, 0.17, 1);
        led(0, 0.24);
        break;
      case 'cassette':
        box(edge, 0, 0.58, 0, 0.91, 0.84, 0.91);
        box(white, 0, 0.08, 0, 1, 0.16, 1);
        for (const k of [-1, 1]) {
          box(dark, k * 0.416, 0.008, 0, 0.063, 0.02, 0.71);
          box(dark, 0, 0.008, k * 0.416, 0.71, 0.02, 0.063);
        }
        for (let i = -8; i <= 8; i++) box(silver, 0, 0, i * 0.036, 0.55, 0.005, 0.013);
        box(lcd, 0.414, 0, 0.418, 0.061, 0.015, 0.055);
        break;
      case 'tv':
        box(black, 0, 0.5, -0.16, 0.91, 0.72, 0.68, 0.05);
        box(dark, 0, 0.5, 0.26, 1, 1, 0.44, 0.012);
        face(lcd, 0.51, 0.978, 0.949);
        box(0x306881, 0, 0.38, 0.494, 0.976, 0.66, 0.006);
        box(0x528e9f, 0, 0.23, 0.498, 0.976, 0.36, 0.003);
        box(edge, 0, 0.022, 0.496, 0.056, 0.01, 0.006);
        break;
      case 'radar':
        disc(edge, 0, 0.5, -0.27, 0.87, 0.87, 0.46);
        disc(white, 0, 0.5, 0.14, 1, 1, 0.68);
        disc(0xeef2f3, 0, 0.5, 0.49, 0.91, 0.91, 0.02);
        led(0, 0.13, 0.5);
        break;
      case 'meter':
        box(white, 0, 0.5, -0.04, 1, 1, 0.92, 0.14);
        face(0xbdcbbd, 0.51, 0.82, 0.78, 0.43);
        for (const [x, n] of [
          [-0.2, 2],
          [0.08, 4],
        ]) {
          for (const t of n === 2 ? [0.39, 0.56, 0.73] : [0.56]) box(dark, x, t, 0.46, 0.19, 0.037, 0.02);
          for (const k of [1, -1]) box(dark, x + k * 0.084, 0.56 + k * 0.086, 0.46, 0.032, 0.16, 0.02);
        }
        box(dark, 0.164, 0.474, 0.46, 0.032, 0.16, 0.02);
        disc(dark, 0.28, 0.725, 0.47, 0.058, 0.058, 0.02);
        box(dark, 0, 0.245, 0.47, 0.35, 0.045, 0.02);
        break;
      case 'bulb':
        drum(silver, 0, 0.235, 0.445);
        for (let i = 0; i < 4; i++) drum(edge, 0.035 + i * 0.048, 0.021, 0.47);
        loft(white, 0, 0, 0, 1, 1, [
          [0.22, 0.44],
          [0.39, 0.56],
          [0.57, 0.93],
          [0.65, 1],
        ]);
        loft(0xffefc2, 0, 0, 0, 1, 1, [
          [0.65, 1],
          [0.77, 1],
          [0.86, 0.9],
          [0.94, 0.67],
          [0.984, 0.36],
          [1, 0.065],
        ]);
        break;
      case 'ac':
        box(white, 0, 0.5, -0.018, 1, 1, 0.964, 0.074);
        face(black, 0.166, 0.91, 0.132);
        face(edge, 0.132, 0.885, 0.058, 0.489);
        box(dark, 0.329, 0.52, 0.47, 0.108, 0.216, 0.06, 0.15);
        led(0.329, 0.52, 0.5);
        break;
      case 'lamp':
        loft(white, -0.33, 0, 0, 0.34, 1, [
          [0, 1],
          [0.044, 0.98],
        ]);
        box(white, -0.39, 0.512, 0, 0.037, 0.944, 0.096, 0.18);
        box(0xed7c45, -0.361, 0.886, 0, 0.012, 0.16, 0.062);
        box(white, 0.04, 0.977, 0, 0.92, 0.046, 0.15, 0.24);
        box(amber, 0.2, 0.95, 0, 0.514, 0.013, 0.105);
        drum(edge, 0.045, 0.034, 0.1, -0.25);
        break;
      case 'fan':
        drum(white, 0, 0.037, 0.93);
        box(white, 0, 0.441, -0.12, 0.072, 0.84, 0.072);
        disc(white, 0, 0.829, 0, 1, 0.342, 0.36);
        disc(silver, 0, 0.829, 0.185, 0.938, 0.321, 0.02);
        for (let i = 0; i < 28; i++) {
          const t = (i * PI) / 14;
          // radial ribs, with circular aspect in physical units
          const x = cos(t) * 0.276,
            y = sin(t) * 0.094;
          box(white, x, 0.829 + y, 0.203, 0.398, 0.004, 0.017, 0, -t);
        }
        disc(white, 0, 0.829, 0.216, 0.23, 0.079, 0.044);
        break;
      case 'humidifier':
        drum(white, 0, 0.25);
        band(edge, 0.25, 0.015);
        drum(white, 0.265, 0.69);
        band(edge, 0.955, 0.009);
        drum(white, 0.964, 0.029);
        drum(edge, 0.993, 0.007, 0.37, 0.19);
        box(ice, 0, 0.608, 0.495, 0.052, 0.59, 0.01, 0.13);
        led(0, 0.118);
        break;
      case 'camera':
        drum(white, 0, 0.27, 0.94);
        band(silver, 0.24, 0.015);
        loft(white, 0, 0, 0, 1, 1, [
          [0.25, 0.72],
          [0.39, 0.93],
          [0.58, 1],
          [0.75, 0.96],
          [0.88, 0.76],
          [0.964, 0.46],
          [1, 0.09],
        ]);
        disc(black, 0, 0.62, 0.425, 0.66, 0.62, 0.137);
        lens(0, 0.635, 0.415, 0.27, 0.495);
        led(0, 0.448, 0.5);
        break;
      case 'vacuum':
        drum(dark, 0, 0.1, 0.957);
        drum(white, 0.1, 0.47);
        band(dark, 0.57, 0.06);
        drum(white, 0.63, 0.165);
        drum(dark, 0.795, 0.075, 0.25, 0, -0.17);
        drum(white, 0.87, 0.13, 0.263, 0, -0.17);
        box(black, 0, 0.415, 0.485, 0.213, 0.25, 0.03, 0.13);
        drum(silver, 0.795, 0.015, 0.045, 0, 0.24);
        break;
      case 'lock':
        box(dark, 0, 0.5, -0.15, 1, 1, 0.7, 0.18);
        disc(silver, 0, 0.727, 0.28, 0.967, 0.395, 0.44);
        disc(black, 0, 0.727, 0.498, 0.797, 0.326, 0.013);
        box(silver, 0, 0.727, 0.52, 0.12, 0.234, 0.039, 0.21);
        box(black, 0, 0.26, 0.204, 0.9, 0.43, 0.022, 0.09);
        led(0, 0.124, 0.221);
        break;
      case 'contact':
        box(white, 0, 0.5, 0, 1, 1, 0.97, 0.19);
        box(silver, 0, 0.62, 0.49, 0.99, 0.009, 0.02);
        led(0, 0.216);
        break;
      case 'leak':
        drum(white, 0, 0.9);
        drum(edge, 0.89, 0.054, 0.46);
        drum(white, 0.944, 0.056, 0.395);
        drum(0x77b9dc, 0.998, 0.002, 0.147);
        break;
      case 'speaker':
        loft(dark, 0, 0, 0, 1, 1, [
          [0, 0.5],
          [0.09, 0.76],
          [0.26, 0.933],
          [0.48, 1],
          [0.68, 0.958],
          [0.85, 0.813],
          [0.971, 0.55],
        ]);
        drum(lcd, 0.971, 0.024, 0.555);
        drum(cyan, 0.995, 0.004, 0.363);
        for (let k of [-1, 1]) box(white, k * 0.193, 1, 0, 0.056, 0.006, 0.009);
        box(white, 0.193, 1, 0, 0.009, 0.006, 0.056);
        break;
      case 'plug':
        box(white, 0, 0.5, 0, 1, 1, 0.97, 0.144);
        for (const k of [-1, 1]) box(dark, k * 0.167, 0.596, 0.49, 0.075, 0.169, 0.018, 0.1);
        disc(dark, 0, 0.357, 0.49, 0.157, 0.092, 0.02);
        led(0, 0.166);
        break;
      case 'panel':
        box(dark, 0, 0.5, -0.153, 0.78, 0.78, 0.694, 0.04);
        box(black, 0, 0.5, 0.328, 1, 1, 0.314, 0.045);
        face(lcd, 0.5, 0.9, 0.9, 0.47);
        for (let k of [-1, 1])
          for (let j of [-1, 1])
            box(k * j > 0 ? 0x457d9e : 0x73b6be, k * 0.201, 0.5 + j * 0.199, 0.493, 0.361, 0.353, 0.012, 0.1);
        led(0.201, 0.688, 0.502);
        break;
      case 'tower':
        drum(silver, 0, 0.32, 0.98);
        drum(dark, 0.32, 0.091);
        for (let i = 1; i < 15; i++) band(0x667982, i * 0.021, 0.005);
        disc(lcd, 0, 0.367, 0.479, 0.24, 0.051, 0.044);
        for (const k of [-1, 1]) box(white, 0.397 * k, 0.705, 0, 0.164, 0.435, 0.54);
        for (let i = 0; i <= 12; i++)
          for (const k of [-1, 1]) {
            const a = (PI * i) / 12;
            box(white, 0.397 * cos(a), 0.705 + k * (0.211 + 0.066 * sin(a)), 0, 0.186, 0.038, 0.54, 0.22);
          }
        break;
      case 'fridge':
        box(black, 0, 0.5, -0.055, 1, 1, 0.89, 0.018);
        for (const k of [-1, 1])
          for (const [y, t] of [
            [0.213, 0.412],
            [0.717, 0.552],
          ])
            box(0x414850, k * 0.249, y, 0.432, 0.49, t, 0.125, 0.02);
        box(black, 0.253, 0.734, 0.495, 0.343, 0.41, 0.01, 0.036);
        box(lcd, 0.253, 0.734, 0.501, 0.312, 0.392, 0.005);
        box(cyan, 0.253, 0.791, 0.506, 0.235, 0.069, 0.005);
        break;
      case 'washer':
        box(0x737d86, 0, 0.5, -0.031, 1, 1, 0.938, 0.035);
        face(dark, 0.911, 0.964, 0.139, 0.449);
        disc(silver, 0, 0.911, 0.471, 0.172, 0.12, 0.052);
        disc(black, 0, 0.911, 0.493, 0.139, 0.096, 0.018);
        led(0.32, 0.912, 0.482);
        disc(dark, 0, 0.507, 0.452, 0.81, 0.569, 0.075);
        disc(black, 0, 0.507, 0.484, 0.67, 0.47, 0.03);
        disc(lcd, 0, 0.507, 0.499, 0.54, 0.38, 0.011);
        disc(edge, 0.346, 0.116, 0.44, 0.148, 0.105, 0.02);
        break;
      case 'router':
        box(white, 0, 0.085, 0, 1, 0.17, 1, 0.044);
        for (const x of [-0.433, -0.154, 0.154, 0.433]) box(white, x, 0.55, -0.429, 0.084, 0.9, 0.065, 0.11);
        for (let i = -9; i <= 9; i++) box(edge, i * 0.046, 0.17, 0, 0.01, 0.005, 0.75);
        led(0, 0.081, 0.502);
        break;
      case 'purifier':
        drum(white, 0, 0.97, 0.977);
        drum(dark, 0.97, 0.03, 0.956);
        for (let i = 1; i <= 5; i++) drum(i % 2 ? dark : silver, 0.999 + i * 0.001, 0.001, 0.966 - i * 0.118);
        for (let i = 0; i < 12; i++) band(edge, 0.066 + i * 0.038, 0.012);
        drum(black, 1.005, 0.001, 0.301);
        led(0, 0.78, 0.5);
        break;
      default:
        throw Error('未知设备模型');
    }
    // Keep the outer envelope exact even for protruding controls.
    const bounds = [0, 1, 2].map(i => {
      const values = faces.flatMap(f => f.slice(0, 3).map(p => p[i]));
      return [Math.min(...values), Math.max(...values)];
    });
    const scale = [w, h, d].map((size, i) => size / (bounds[i][1] - bounds[i][0]));
    for (const p of new Set(faces.flatMap(f => f.slice(0, 3))))
      for (let i = 0; i < 3; i++) p[i] = (p[i] - bounds[i][0]) * scale[i] - [w / 2, 0, d / 2][i];
    for (const face of faces) {
      const n = face[3].map((v, i) => v / scale[i]);
      face[3] = n.map(v => v / Math.hypot(...n));
    }
    cache.set(product.key, faces);
    return faces;
  }
  function append(batch, product, x, base, z, yaw) {
    const c = cos(yaw),
      s = sin(yaw);
    const turn = ([u, v, t], point) => [
      c * u + s * t + (point ? x : 0),
      v + (point ? base : 0),
      c * t - s * u + (point ? z : 0),
    ];
    for (const [a, b, d, n, rgb] of geometry(product))
      batch.pushTri(turn(a, true), turn(b, true), turn(d, true), turn(n, false), rgb);
  }
  return { geometry, append };
})();
