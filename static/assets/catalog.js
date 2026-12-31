// The offline reference catalogue is independent of real entity capabilities.
const catalogue = (() => {
  const products = new Map(sampleHome.devices.map(d => [d.product.key, d.product]));
  const surface = document.createElement('canvas');
  let gpu;
  function paint(canvas, product, yaw = 0.53, pitch = 0.38) {
    const { width: w, height: h } = canvas;
    const [width, depth, height] = product.mm.map(v => v / 1000);
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      sp = Math.sin(pitch),
      cp = Math.cos(pitch);
    const scale = 0.8 * Math.min(w / Math.hypot(width, depth), h / Math.hypot(width, depth, height));
    const view = { w, h, c, s, sp, cp, scale, x: w / 2, y: h / 2 + (height * scale * cp) / 2 };
    const ctx = canvas.getContext('2d');
    if (!gpu) gpu = spaceRender.createGPU(surface);
    ctx.clearRect(0, 0, w, h);
    if (gpu) {
      surface.width = w;
      surface.height = h;
      gpu(product, view);
      ctx.drawImage(surface, 0, 0);
      return;
    }
    // Software orthographic preview on devices without WebGL.
    const rotate = ([x, y, z]) => [
      x * c - z * s,
      (s * x + z * c) * sp - y * cp,
      (s * x + z * c) * cp + y * sp,
    ];
    const triangles = [];
    for (const [a, b, d, n, rgb] of deviceModels.geometry(product)) {
      if (rotate(n)[2] <= 0) continue;
      const pts = [a, b, d].map(rotate);
      triangles.push({ pts, depth: pts.reduce((v, p) => v + p[2], 0), n, rgb });
    }
    for (const { pts, n, rgb } of triangles.sort((a, b) => a.depth - b.depth)) {
      const light = 0.78 + 0.21 * n[1] + 0.12 * n[2] - 0.11 * n[0];
      ctx.beginPath();
      for (const [x, y] of pts) ctx.lineTo(view.x + scale * x, view.y + scale * y);
      ctx.closePath();
      ctx.strokeStyle = ctx.fillStyle = 'rgb(' + rgb.map(v => Math.round(v * 255 * light)).join(',') + ')';
      ctx.lineWidth = 0.7;
      ctx.fill();
      ctx.stroke();
    }
  }
  function render(root = document) {
    for (const canvas of root.querySelectorAll('canvas[data-model]')) {
      const p = products.get(canvas.dataset.model);
      if (!p) continue;
      let yaw = 0.52,
        pitch = p.key === 'cassette' ? -0.7 : 0.4;
      paint(canvas, p, yaw, pitch);
      if (!canvas.classList.contains('turntable')) continue;
      let point;
      canvas.onpointerdown = e => {
        canvas.setPointerCapture(e.pointerId);
        point = [e.clientX, e.clientY];
      };
      canvas.onpointermove = e => {
        if (!point || !canvas.hasPointerCapture(e.pointerId)) return;
        yaw -= (e.clientX - point[0]) * 0.018;
        pitch = Math.min(1.55, Math.max(-1.55, pitch + (e.clientY - point[1]) * 0.015));
        point = [e.clientX, e.clientY];
        paint(canvas, p, yaw, pitch);
      };
    }
  }
  function grid(button, escape) {
    return (
      '<div class="modelGrid">' +
      [...products.values()]
        .map(p =>
          button(
            `<canvas width="314" height="240" data-model="${p.key}"></canvas><span>${escape(p.category)}</span><small>${escape(p.brand)}</small>`,
            'model:' + p.key,
            'modelCard',
          ),
        )
        .join('') +
      '</div>'
    );
  }
  function detail(p, escape) {
    return `<div class="stack">
      <div class="modelStudio"><canvas class="turntable" width="740" height="470" data-model="${p.key}" aria-label="拖动旋转${escape(p.category)}"></canvas><small>拖动旋转 · 示意模型</small></div>
      <div><h3>${escape(p.brand + ' · ' + p.model)}</h3><p class="sub">${escape(p.spec)}</p></div>
      <div class="between"><small>宽 × 深 × 高</small><strong>${p.mm.join(' × ')} mm</strong></div>
      <a class="link" href="${escape(p.source)}" target="_blank" rel="noopener noreferrer">查看厂商资料 ↗</a>
    </div>`;
  }
  return { products, render, grid, detail };
})();
