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
  const photo = document.getElementById('interior-photo');
  const paneSelector = '#rail, #nav .lens, .hero .ask, .landing #tools .round';
  photo.addEventListener('load', request);

  // Match the centered object-fit: cover used for the offline photograph.
  // Moving a lens or scrolling only changes the sampling window.
  function photoRect() {
    if (!photo.isConnected || !photo.naturalWidth || photo.hidden) return null;
    const { x, y, width, height } = photo.getBoundingClientRect();
    const scale = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
    const w = photo.naturalWidth * scale,
      h = photo.naturalHeight * scale;
    return [x + (width - w) / 2, y + (height - h) / 2, w, h];
  }

  // Only the floating navigation uses this texture. Device labels and
  // household data never enter the WebGL or native tab bar sampler.
  function paintWall() {
    const ctx = wall.getContext('2d', { alpha: false });
    const w = wall.width,
      h = wall.height;
    const paper = dark ? '#191a19' : '#f6f5f1';
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    // Pearl highlights are confined to the strip behind the tab bar.
    const strip = Math.min(h, Math.ceil((h / wall.clientHeight) * 112));
    ctx.save();
    if (wall.clientWidth <= 760) {
      ctx.translate(0, h);
      ctx.scale(1, -1);
    }
    const light = ctx.createLinearGradient(0, 0, w, strip);
    const palette = dark
      ? ['#272623', '#4b4336', '#222322', '#363735', '#23221f']
      : ['#f7f6f1', '#e7dcca', '#fdfbf8', '#e2e4e1', '#f6f5f1'];
    palette.forEach((color, i) => light.addColorStop(i / (palette.length - 1), color));
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, strip);
    const fade = ctx.createLinearGradient(0, 0, 0, strip);
    fade.addColorStop(0, paper + '32');
    fade.addColorStop(1, paper);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, strip);
    ctx.restore();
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
    uniform vec4 pane, sourceRect;
    uniform float gain;
    uniform float radius, dark, pixel, fadeEnd;
    vec3 atPoint(vec2 p){return texture2D(wall,(p-sourceRect.xy)/sourceRect.zw).rgb*gain;}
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
    for (const name of ['size', 'light', 'dark', 'pane', 'radius', 'pixel', 'fadeEnd', 'gain', 'sourceRect'])
      u[name] = gl.getUniformLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    function texture() {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return tex;
    }
    const backdrop = texture();
    let interior;
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return {
      kind: 'webgl',
      upload() {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.bindTexture(gl.TEXTURE_2D, backdrop);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, wall);
      },
      draw(rects, w, h) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(u.size, w, h);
        gl.uniform2f(u.light, ...light);
        gl.uniform1f(u.dark, dark ? 1 : 0);
        gl.uniform1f(u.pixel, w / canvas.width);
        for (const [x, y, a, b, r, fade, room] of rects) {
          if (room && !interior) {
            interior = texture();
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
          }
          gl.bindTexture(gl.TEXTURE_2D, room ? interior : backdrop);
          gl.uniform4f(u.sourceRect, ...(room || [0, 0, w, h]));
          gl.uniform1f(u.gain, room ? (dark ? 0.61 : 0.85) : 1);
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
        for (const [x, y, a, b, r, fade, room] of rects) {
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
            const [left, top, width, height] = room || [0, 0, w, h];
            ctx.drawImage(
              room ? photo : wall,
              x + (left - x) * zoomX,
              y + (top - y) * zoomY,
              width * zoomX,
              height * zoomY,
            );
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
    // The image may finish decoding before the deferred home scripts configure the surface.
    if (!liquid() || !gpu) return;
    const room = photoRect();
    for (const el of nodes) {
      const nav = rail.contains(el);
      if (!nav && (!room || (w > 760 && !el.matches('.ask')))) continue;
      const { x, y, width, height } = el.getBoundingClientRect();
      if (!width || !height || y > h || y + height < 0 || x > w || x + width < 0) continue;
      const a = width * 0.5,
        b = height * 0.5;
      const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, a, b);
      rects.push([x + a, y + b, a, b, radius, nav ? h + 30 : cut, nav ? null : room]);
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
