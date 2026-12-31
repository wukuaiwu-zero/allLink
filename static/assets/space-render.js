// Render only when the model, gesture or viewport changes. No persistent animation loop.
const spaceRender = (() => {
  function createGPU(canvas) {
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      depth: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) return null;
    const program = gl.createProgram();
    function shader(type, source) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(program, s);
      gl.deleteShader(s);
    }
    shader(
      gl.VERTEX_SHADER,
      `
      attribute vec3 point, normal, color;
      attribute float material;
      uniform vec4 camera, frame;
      varying vec3 tint;
      varying vec2 floorXZ;
      varying float surface;
      void main() {
        float x = point.x*camera.x - point.z*camera.y;
        float z = point.x*camera.y + point.z*camera.x;
        float y = point.y*camera.z - z*camera.w;
        float depth = point.y*camera.w + z*camera.z;
        gl_Position = vec4(vec2(x,y)*frame.xy+frame.zw, -depth/256., 1.);
        float light = .78 + .21*normal.y + .12*normal.z - .11*normal.x;
        tint = color * light;
        floorXZ = point.xz;
        surface = material;
      }`,
    );
    shader(
      gl.FRAGMENT_SHADER,
      `
      precision mediump float;
      varying vec3 tint;
      varying vec2 floorXZ;
      varying float surface;
      void main() {
        vec3 rgb = tint;
        if (surface > 8.5) {
          float row = floor(floorXZ.y*4.);
          float joint = fract(floorXZ.y*4.) * fract(floorXZ.x*.59 + row*.3);
          rgb *= .99 + .018*sin(row*17.) - .035*(1.-smoothstep(0.,.023,joint));
        } else if (abs(surface - 5.) < .1) {
          rgb = vec3(.58,.5,.42);
        }
        gl_FragColor = vec4(rgb,1.);
      }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const frame = gl.getUniformLocation(program, 'frame');
    const camera = gl.getUniformLocation(program, 'camera');
    ['point', 'normal', 'color', 'material'].forEach((name, i) => {
      const a = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, i === 3 ? 1 : 3, gl.FLOAT, false, 44, i * 12);
    });
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    let current, count;
    return (plan, v) => {
      if (plan !== current) {
        let vertices;
        if (plan.mm) {
          const batch = new studioGeometry.MeshBatch();
          deviceModels.append(batch, plan, 0, 0, 0, 0);
          vertices = new Float32Array(batch.data);
        } else vertices = spaceModel.mesh(plan);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        count = vertices.length / 11;
        current = plan;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(camera, v.c, v.s, v.cp, v.sp);
      gl.uniform4f(frame, (2 * v.scale) / v.w, (2 * v.scale) / v.h, (2 * v.x) / v.w - 1, 1 - (2 * v.y) / v.h);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    };
  }

  function flat(canvas, plan, v) {
    const ctx = canvas.getContext('2d');
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pixel = canvas.width / v.w;
    ctx.setTransform(pixel * v.scale, 0, 0, pixel * v.scale, pixel * v.x, pixel * v.y);
    const fill = ['#f8ead4', '#dfede5', '#e1e8f1', '#f1decc'];
    for (const [i, shape] of plan.floors.entries()) {
      ctx.beginPath();
      shape.points.forEach(([x, z]) => ctx.lineTo(x, z));
      ctx.closePath();
      ctx.fillStyle = fill[i % fill.length];
      ctx.fill();
    }
    function rect({ x, z, rot, w, d }, color, edge) {
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(-rot);
      ctx.fillStyle = color;
      ctx.fillRect(-w / 2, -d / 2, w, d);
      if (edge) {
        ctx.strokeStyle = edge;
        ctx.lineWidth = 0.025;
        ctx.strokeRect(-w / 2, -d / 2, w, d);
      }
      ctx.restore();
    }
    for (const item of plan.items) {
      const o = { ...item, ...item.overrides };
      rect(o, '#fffaf1', '#ac9c89');
      if (item.type === 'bed' || item.type === 'sofa') {
        const t = o.d * 0.32;
        rect(
          {
            ...o,
            x: o.x - t * Math.sin(o.rot),
            z: o.z - t * Math.cos(o.rot),
            w: o.w * 0.92,
            d: o.d * 0.25,
          },
          '#dfc5a9',
        );
      }
    }
    for (const wall of plan.walls) rect({ ...wall, w: wall.w + 0.06 }, '#594d44');
    for (const a of plan.apertures) {
      const win = a.kind === 'window';
      rect({ ...a, d: 0.12 }, win ? '#73c4d7' : '#ffeace');
      rect({ ...a, d: 0.035 }, win ? '#1b788f' : '#c98750');
    }
  }

  function camera(plan, w, h, state) {
    const { yaw, pitch, zoom, dx, dy } = state;
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const points = plan.floors.flatMap(f => f.points);
    const u = points.map(([x, z]) => x * c - z * s);
    const v = points.map(([x, z]) => (x * s + z * c) * sp);
    const left = Math.min(...u),
      right = Math.max(...u);
    const near = Math.max(...v),
      far = Math.min(
        Math.min(...v) - 1.18 * cp,
        ...(plan.devices || []).map(
          b => (b.x * s + b.z * c) * sp - (b.base + catalogue.products.get(b.model).mm[2] / 1000) * cp,
        ),
      );
    const scale =
      zoom * Math.min((w - 34) / Math.max(0.5, right - left), (h - 28) / Math.max(0.5, near - far));
    const x = (w - (left + right) * scale) / 2 + dx,
      y = (h - (near + far) * scale) / 2 + dy;
    return {
      c,
      s,
      cp,
      sp,
      w,
      h,
      x,
      y,
      scale,
      project: ([a, b]) => [x + scale * (a * c - b * s), y + scale * (a * s + b * c) * sp],
      floor: (a, b) => {
        const i = (a - x) / scale,
          j = (b - y) / (scale * sp);
        return [i * c + j * s, j * c - i * s];
      },
    };
  }
  return { createGPU, flat, camera };
})();
