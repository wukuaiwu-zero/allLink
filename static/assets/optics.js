'use strict';
// Liquid Glass optics adapted from liquid-glass-android GlassShader.kt and
// liquid-glass-windows GlassLens.hlsl. Both MIT notices accompany glass.js.
const optics = (() => {
  const wall = document.getElementById('glass-wall');
  let layer = document.getElementById('glass-optics');
  const root = document.documentElement;
  const minimal = matchMedia('(prefers-reduced-transparency: reduce)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let finish = 'liquid',
    dark = false,
    frame = 0,
    wallKey = '',
    gpu,
    nodes = [];
  let light = [-2000, -2000];
  const motion = new Set();
  const liquid = () => finish === 'liquid' && !minimal.matches;
  const paneSelector =
    '#rail, #top .round, #top .chip, #view .hero, #view .card, #view .scene, #view .panel, #view .empty, #view .tabs, #nav .lens, #view .lens';

  // Draw one sharp, opaque backdrop. It is both the visible wallpaper and the
  // optical sampler. No screenshots, device names or DOM text enter the texture.
  function paintWall() {
    const ctx = wall.getContext('2d', { alpha: false });
    const w = wall.width,
      h = wall.height;
    const color = (a, b) => (dark ? b : a);
    const path = (points, fill, stroke, weight = 1) => {
      ctx.beginPath();
      ctx.moveTo(points[0] * w, points[1] * h);
      for (let i = 2; i < points.length; i += 6) {
        ctx.bezierCurveTo(
          points[i] * w,
          points[i + 1] * h,
          points[i + 2] * w,
          points[i + 3] * h,
          points[i + 4] * w,
          points[i + 5] * h,
        );
      }
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.lineWidth = weight;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
    };
    function gradient(x, y, X, Y, stops) {
      const g = ctx.createLinearGradient(x * w, y * h, X * w, Y * h);
      for (const [offset, day, night] of stops) g.addColorStop(offset, color(day, night));
      return g;
    }
    ctx.fillStyle = gradient(0.25, 0, 0.65, 1, [
      [0, '#9cd6ff', '#112f69'],
      [0.31, '#deedff', '#152443'],
      [0.55, '#9adaef', '#103e5c'],
      [0.84, '#a1aafa', '#342a6b'],
      [1, '#f4c9ed', '#412857'],
    ]);
    ctx.fillRect(0, 0, w, h);
    function pool(cx, cy, rx, ry, tint) {
      ctx.save();
      ctx.translate(cx * w, cy * h);
      ctx.scale(rx * w, ry * h);
      let g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, tint);
      g.addColorStop(1, tint + '00');
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    pool(0.89, 0.09, 0.55, 0.78, color('#c7a6ff', '#441e8c'));
    pool(0.05, 0.84, 0.65, 0.7, color('#8bf3e6', '#037376'));
    pool(0.86, 0.92, 0.47, 0.39, color('#ffd6b8', '#883f58'));
    const edge = color('#ffffffb8', '#aadfff7a'),
      fine = color('#ffffff91', '#b3deff47');
    const unit = Math.min(w / 500, h / 600);
    // Translucent folded ribbons provide sharp continuous contours that can be
    // followed from the exposed background through each lens and out again.
    path(
      [-0.08, 0.56, 0.22, 0.41, 0.14, -0.08, 0.72, -0.07, 0.28, 0.03, 0.38, 0.45, -0.08, 0.7],
      gradient(0.13, 0.13, 0.33, 0.34, [
        [0, '#529afa64', '#3077fe68'],
        [0.52, '#fcffff9e', '#75ccff4a'],
        [1, '#5480ea00', '#28368200'],
      ]),
      edge,
      1.1 * unit,
    );
    path([-0.08, 0.61, 0.29, 0.39, 0.13, -0.05, 0.74, -0.07], null, fine, 0.65 * unit);
    path(
      [
        -0.16, 0.84, 0.23, 0.81, 0.23, 0.22, 0.79, 0.42, 1.07, 0.52, 1.12, 0.18, 1.16, 0.1, 0.9, 1.18, 0.47,
        0.16, -0.16, 0.95,
      ],
      gradient(0.23, 0.49, 0.87, 0.8, [
        [0, '#2077f725', '#0a82c135'],
        [0.28, '#4385ffb8', '#1366e8be'],
        [0.52, '#c1e7ff9c', '#1faff180'],
        [0.76, '#855bed88', '#8731ddba'],
        [1, '#ffbdc166', '#f588582f'],
      ]),
      edge,
      1.25 * unit,
    );
    path(
      [-0.18, 0.94, 0.18, 0.89, 0.32, 0.34, 0.64, 0.44, 0.9, 0.52, 0.99, 0.4, 1.06, 0.18],
      null,
      fine,
      0.8 * unit,
    );
    path(
      [
        -0.1, 0.89, 0.32, 0.83, 0.34, 0.34, 0.73, 0.49, 0.95, 0.57, 1.05, 0.32, 1.12, 0.1, 1.04, 0.72, 0.82,
        0.58, 0.64, 0.54, 0.24, 0.44, 0.37, 0.88, -0.1, 0.99,
      ],
      gradient(0.15, 0.56, 0.82, 0.66, [
        [0, '#d0ffff63', '#42d9f91a'],
        [0.3, '#ffffff89', '#84def870'],
        [0.58, '#efffff51', '#a8dfff26'],
        [1, '#ecdbffb0', '#622efe54'],
      ]),
      fine,
      0.85 * unit,
    );
    path(
      [-0.1, 0.74, 0.33, 0.48, 0.65, 1.19, 1.13, 0.44, 1.01, 1.12, 0.2, 1.1, -0.1, 0.74],
      gradient(0.48, 0.69, 0.46, 0.985, [
        [0, '#fffcff85', '#4acaf294'],
        [0.12, '#c7ffff7d', '#36f5df30'],
        [0.52, '#7898ff70', '#113891c9'],
        [0.88, '#ffcede75', '#8374f558'],
        [1, '#fff9f56b', '#f6cda63d'],
      ]),
      edge,
      1.05 * unit,
    );
    path(
      [-0.1, 1.12, 0.15, 0.82, 0.65, 1.15, 1.1, 0.7, 0.71, 1.3, 0.22, 0.93, -0.1, 1.12],
      gradient(0.41, 0.87, 0.6, 1.09, [
        [0, '#398bec73', '#0780a646'],
        [0.5, '#ffffff72', '#419deb55'],
        [1, '#9b68ff55', '#4f41c25a'],
      ]),
      fine,
      1.5 * unit,
    );
    for (let i = 1; i <= 3; i++) {
      const s = i * i * 0.006;
      path(
        [-0.1, 0.74 + s, 0.33, 0.48 + s, 0.65, 1.19 + s, 1.13, 0.44 + s],
        null,
        fine,
        unit * (i === 1 ? 1 : 0.5),
      );
    }
  }

  // CSS pixels correspond to the library's dp. The LIQUID profile is
  // bevel=16, refraction=15, magnification=.08, dispersion=.12, frost=0.
  const vertex = `
    attribute vec2 corner;
    uniform vec4 pane;
    uniform vec2 size;
    varying vec2 local;
    void main(){
      local=corner*(pane.zw+1.);
      vec2 clip=2.*(pane.xy+local)/size-1.;
      gl_Position=vec4(clip.x,-clip.y,0.,1.);
    }`;
  const fragment = `
    precision highp float;
    varying vec2 local;
    uniform sampler2D wall;
    uniform vec2 size, light;
    uniform vec4 pane;
    uniform float radius, dark, pixel, fadeEnd;
    vec3 atPoint(vec2 p){return texture2D(wall,p/size).rgb;}
    float heightAt(float depth,float b){
      float inner=1.-pow(clamp(depth/b,0.0001,1.),.7142857);
      return sqrt(max(1.-inner*inner,0.));
    }
    void main(){
      vec2 halfSize=pane.zw;
      vec2 q=abs(local)-halfSize+radius;
      vec2 outer=max(q,vec2(0.));
      float depth=radius-min(max(q.x,q.y),0.)-length(outer);
      if(depth < -pixel) discard;
      vec2 n=length(outer)>0.0001?sign(local)*normalize(outer):
            (q.x>q.y?vec2(sign(local.x),0.):vec2(0.,sign(local.y)));
      float b=min(16.,min(halfSize.x,halfSize.y)*.68);
      float h=heightAt(depth,b);
      float edge=1.-smoothstep(0.,b*.35,depth);
      vec2 refr=-n*(15.*b/16.)*pow(edge,1.6);
      vec2 base=pane.xy+local/(1.+.08*h);
      vec3 seen=atPoint(base+refr);
      if(edge>.01){
        seen.r=atPoint(base+refr*(1.+.12*.35)).r;
        seen.b=atPoint(base+refr*(1.-.12*.35)).b;
      }
      vec2 uv=local/halfSize;
      vec2 touch=light-pane.xy;
      float reach=1.-smoothstep(12.,max(105.,length(halfSize)),length(touch-local));
      vec2 beam=normalize(mix(vec2(-.56,-.83),normalize(touch+vec2(.001)),.52*reach));
      float facing=dot(n,beam);
      float lit=pow(max(facing,0.),2.)+.76*pow(max(-facing,0.),2.);
      float upper=1.-smoothstep(-.45,.72,uv.y);
      float shade=(1.-smoothstep(.02,.22,depth/b))*.12;
      float ring=exp(-pow(abs(depth/b-.45)/.26,2.));
      seen*=1.-shade-.075*ring-.035*upper;
      // Tilted key light, opposing bounce and the bright contour where
      // the surface normal turns toward the viewer.
      float slope=heightAt(depth+.7,b)-heightAt(depth-.7,b);
      float fresnel=pow(1.-inversesqrt(1.+950.*slope*slope),3.);
      float rim=1.-smoothstep(.05,1.15,abs(depth-1.25));
      float caustic=exp(-pow(abs(depth/b-.21)/.14,2.));
      vec3 bounce=atPoint(pane.xy+local+n*(depth+25.));
      seen+=mix(vec3(1.),bounce,.35)*(.55*rim*lit+.13*fresnel*lit+.08*caustic*max(n.y,0.));
      seen+=vec3(.92,.98,1.)*(.055*upper+.09*reach);
      seen=mix(seen,vec3(.04,.08,.15),dark*.09);
      float a=smoothstep(-.65*pixel,.65*pixel,depth)*(1.-smoothstep(fadeEnd-23.,fadeEnd,pane.y+local.y));
      gl_FragColor=vec4(seen,a);
    }`;
  function webglRenderer(canvas) {
    const gl = canvas.getContext('webgl', { antialias: false, depth: false, stencil: false, alpha: true });
    if (!gl) return null;
    const program = gl.createProgram();
    function compile(kind, source) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    compile(gl.VERTEX_SHADER, vertex);
    compile(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const u = {};
    for (const name of ['size', 'light', 'dark', 'pane', 'radius', 'pixel', 'fadeEnd'])
      u[name] = gl.getUniformLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return {
      kind: 'webgl',
      upload() {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, wall);
      },
      draw(rects, w, h) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(u.size, w, h);
        gl.uniform2f(u.light, ...light);
        gl.uniform1f(u.dark, dark ? 1 : 0);
        gl.uniform1f(u.pixel, w / canvas.width);
        for (const [x, y, a, b, r, fade] of rects) {
          gl.uniform4f(u.pane, x, y, a, b);
          gl.uniform1f(u.radius, r);
          gl.uniform1f(u.fadeEnd, fade);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      },
    };
  }

  // Some embedded browsers disable WebGL. Draw concentric clipped samples
  // with the same dome zoom and progressive rim displacement on Canvas 2D.
  function simpleRenderer() {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.id = 'glass-optics';
    layer.replaceWith(canvas);
    layer = canvas;
    const ctx = canvas.getContext('2d');
    return {
      kind: 'canvas2d',
      upload() {},
      draw(rects, w, h) {
        ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
        ctx.clearRect(0, 0, w, h);
        for (const [x, y, a, b, r, fade] of rects) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, w, fade);
          ctx.clip();
          for (const depth of [0, 1, 2, 3, 5]) {
            const k = Math.max(0, r - depth),
              dx = a - depth,
              dy = b - depth;
            if (dx <= 0 || dy <= 0) break;
            ctx.beginPath();
            ctx.moveTo(x - dx + k, y - dy);
            ctx.arcTo(x + dx, y - dy, x + dx, y + dy, k);
            ctx.arcTo(x + dx, y + dy, x - dx, y + dy, k);
            ctx.arcTo(x - dx, y + dy, x - dx, y - dy, k);
            ctx.arcTo(x - dx, y - dy, x + dx, y - dy, k);
            ctx.closePath();
            ctx.clip();
            const pull = Math.min(14, Math.min(a, b) * 0.55) * Math.pow(1 - depth / 5, 2);
            const zoomX = 1.08 + pull / a,
              zoomY = 1.08 + pull / b;
            ctx.drawImage(wall, x * (1 - zoomX), y * (1 - zoomY), w * zoomX, h * zoomY);
          }
          ctx.restore();
        }
      },
    };
  }
  function renderer() {
    try {
      const result = webglRenderer(layer);
      if (result) return result;
    } catch (error) {
      console.warn('Liquid Glass', error.message);
    }
    return simpleRenderer();
  }
  // Android's software WebView snapshot omits GPU masks. Supply just the
  // wallpaper strip behind the 96dp native bar, never any page content.
  function nativeWallpaper(w, h) {
    if (!window.AllLinkChrome?.wallpaper || w > 760 || h < 96) return;
    const crop = document.createElement('canvas');
    crop.width = 768;
    crop.height = 192;
    const width = (wall.width * Math.min(w, 510)) / w,
      height = (wall.height * 96) / h;
    crop
      .getContext('2d')
      .drawImage(
        wall,
        (wall.width - width) / 2,
        wall.height - height,
        width,
        height,
        0,
        0,
        crop.width,
        crop.height,
      );
    window.AllLinkChrome.wallpaper(crop.toDataURL('image/png').split(',')[1]);
  }
  function draw() {
    frame = 0;
    if (minimal.matches || document.hidden) return;
    const w = wall.clientWidth,
      h = wall.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3600000 / (w * h)));
    const key = [w, h, scale, dark].join('/');
    if (key !== wallKey) {
      wall.width = Math.round(w * scale);
      wall.height = Math.round(h * scale);
      paintWall();
      nativeWallpaper(w, h);
      root.dataset.wall = 'ready';
      if (gpu) {
        layer.width = wall.width;
        layer.height = wall.height;
        gpu.upload();
      }
      wallKey = key;
    }
    if (!liquid()) return;
    const rects = [];
    const rail = document.getElementById('rail');
    const cut =
      w > 760
        ? h + 30
        : document.body.classList.contains('native-tabs')
          ? h - 78
          : rail.getBoundingClientRect().top + 1;
    // Fade only the scrolling content. The bar refracts a sharp wallpaper
    // without device labels appearing behind the navigation labels.
    const main = document.querySelector('main');
    if (w <= 760) main.style.setProperty('--cut', cut - main.getBoundingClientRect().top + 'px');
    for (const el of nodes) {
      const { x, y, width, height } = el.getBoundingClientRect();
      if (!width || !height || y > h || y + height < 0 || x > w || x + width < 0) continue;
      const a = width * 0.5,
        b = height * 0.5;
      const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, a, b);
      rects.push([x + a, y + b, a, b, radius, rail.contains(el) ? h + 30 : cut]);
    }
    gpu.draw(rects, w, h);
    if (motion.size) request();
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function layout() {
    nodes = Array.from(document.querySelectorAll(paneSelector));
    request();
  }
  function configure(next, night) {
    finish = next;
    dark = night;
    root.dataset.finish = minimal.matches ? 'solid' : finish;
    if (liquid() && !gpu) {
      gpu = renderer();
      root.dataset.renderer = gpu.kind;
      wallKey = '';
    }
    layout();
  }
  function track(animation) {
    if (!liquid()) return;
    motion.add(animation);
    const end = () => {
      motion.delete(animation);
      request();
    };
    animation.onfinish = animation.oncancel = end;
    request();
  }
  function aim(e) {
    if (!liquid() || still.matches || (e.type === 'pointermove' && e.pointerType !== 'mouse')) return;
    light = [e.clientX, e.clientY];
    request();
  }
  function release() {
    light = [-2000, -2000];
    request();
  }
  addEventListener('resize', layout);
  addEventListener('scroll', request, { passive: true, capture: true });
  document.addEventListener('visibilitychange', request);
  document.addEventListener('pointermove', aim, { passive: true });
  document.addEventListener('pointerdown', aim, { passive: true });
  document.addEventListener('pointerleave', release);
  document.addEventListener('pointercancel', release);
  document.addEventListener('pointerup', e => {
    if (e.pointerType !== 'mouse') release();
  });
  if (window.ResizeObserver) new ResizeObserver(layout).observe(document.querySelector('main'));
  layer.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    gpu = simpleRenderer();
    root.dataset.renderer = gpu.kind;
    wallKey = '';
    request();
  });
  minimal.addEventListener('change', () => {
    configure(finish, dark);
    window.syncAllLinkChrome?.();
  });
  return { configure, layout, track, liquid };
})();
