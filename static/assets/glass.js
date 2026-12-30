/*!
MIT License

Copyright (c) 2026 Liquid Glass Android contributors
Copyright (c) 2026 bilalgursen (https://github.com/bilalgursen/liquid-glass)
Copyright (c) 2026 Glass HQ
Copyright (c) 2026 unzoid (https://github.com/unzoid/liquid-glass)
Copyright (c) 2026 ktiays (UiUi)
Copyright (c) 2025-2026 ktiays (IPR)
Copyright (c) 2024-Present ktiays (Respring)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
MIT License

Copyright (c) 2026 Liquid Glass Windows contributors
Copyright (c) 2026 Liquid Glass Android contributors
Copyright (c) 2026 bilalgursen (https://github.com/bilalgursen/liquid-glass)
Copyright (c) 2026 Glass HQ
Copyright (c) 2026 unzoid (https://github.com/unzoid/liquid-glass)
Copyright (c) 2026 ktiays (UiUi)
Copyright (c) 2025-2026 ktiays (IPR)
Copyright (c) 2024-Present ktiays (Respring)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
'use strict';
// LiquidGlass.WinUI/Core/GlassSpring.cs, underdamped solution from rest.
// On Windows the native library supplies the same curves to WebView2.
const glassUI = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const desktopPointer = matchMedia('(hover: hover) and (pointer: fine)');
  const narrow = matchMedia('(max-width: 760px)');
  const $ = s => document.querySelector(s);
  const groups = ['#nav', '.rooms', '.themes', '.finishes'];
  function sample(w, z) {
    const damped = w * Math.sqrt(1 - z * z);
    const curve = [0];
    for (let i = 1; i <= 75; i++) {
      const t = i / 60,
        phase = damped * t,
        e = Math.exp(-z * w * t);
      const pos = 1 - e * (Math.cos(phase) + ((z * w) / damped) * Math.sin(phase));
      const velocity = (e * w * w * Math.sin(phase)) / damped;
      curve.push(pos);
      if (Math.abs(1 - pos) < 0.0005 && Math.abs(velocity) < 0.005) break;
    }
    curve[curve.length - 1] = 1;
    return curve;
  }
  const curves = window.allLinkMotion || {
    press: sample(16, 0.6),
    slide: sample(14, 0.75),
    open: sample(16.5, 0.72),
    stretch: sample(18, 0.78),
  };
  function move(el, key, transform) {
    if (!el?.animate || reduced.matches) return;
    const frames = curves[key];
    const animation = el.animate(
      frames.map(x => ({ transform: transform(1 - x) })),
      ((frames.length - 1) * 1000) / 60,
    );
    if (el.matches('.lens,.scene,.round,.chip')) optics.track(animation);
  }
  function snapshot() {
    const tracks = groups.map(selector => {
      const group = $(selector),
        picked = group?.querySelector('.lens');
      if (!picked) return null;
      const rect = picked.getBoundingClientRect();
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        scroll: group.scrollLeft,
        id: picked.parentNode.dataset.do,
      };
    });
    const switches = new Map();
    for (const el of document.querySelectorAll('.switch')) {
      switches.set(el.dataset.do, el.getAttribute('aria-checked'));
    }
    return {
      tracks,
      switches,
      focus: document.activeElement?.matches(':focus-visible') ? document.activeElement.dataset.do : '',
    };
  }
  function settle(previous) {
    groups.forEach((selector, i) => {
      const group = $(selector);
      const active = group?.querySelector('[aria-current],.selected');
      if (!active) return;
      const lens = document.createElement('span');
      lens.className = 'lens';
      lens.ariaHidden = 'true';
      active.prepend(lens);
      const start = previous.tracks[i];
      if (!start || !start.width) return;
      group.scrollLeft = start.scroll;
      if (start.id === active.dataset.do) return;
      const end = lens.getBoundingClientRect();
      if (!end.width) return;
      const dx = start.x - end.x,
        dy = start.y - end.y;
      move(
        lens,
        'slide',
        d =>
          'translate(' +
          dx * d +
          'px,' +
          dy * d +
          'px) scaleX(' +
          (1 + (start.width / end.width - 1) * d + 0.34 * d * (1 - d)) +
          ')',
      );
    });
    for (const el of document.querySelectorAll('.switch')) {
      const old = previous.switches.get(el.dataset.do);
      if (old == null || old === el.getAttribute('aria-checked')) continue;
      const dx = old === 'true' ? 19 : -19;
      move(
        el.querySelector('.thumb'),
        'press',
        d => 'translateX(' + dx * d + 'px) scaleX(' + (1 + 0.65 * d * (1 - d)) + ')',
      );
    }
    if (previous.focus && document.activeElement === document.body) {
      Array.from(document.querySelectorAll('button[data-do]'))
        .find(b => b.dataset.do === previous.focus && b.offsetWidth)
        ?.focus({ preventScroll: true });
    }
  }
  function reveal(el) {
    move(
      el,
      'open',
      d => 'translateY(' + d * (narrow.matches ? 64 : 22) + 'px) scale(' + (1 - d * 0.055) + ')',
    );
  }
  function fill(el) {
    const fraction = (el.value - el.min) / (el.max - el.min);
    el.style.setProperty('--fill', (Number.isFinite(fraction) ? fraction * 100 : 0) + '%');
  }
  let frame = 0;
  document.addEventListener(
    'pointermove',
    event => {
      if (!desktopPointer.matches || reduced.matches || frame) return;
      const pane = event.target.closest('.scene,.card,.hero,.primary,.ask');
      if (!pane) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const rect = pane.getBoundingClientRect();
        pane.style.setProperty('--glint-x', event.clientX - rect.left + 'px');
        pane.style.setProperty('--glint-y', event.clientY - rect.top + 'px');
      });
    },
    { passive: true },
  );
  document.addEventListener('pointerup', event => {
    const el = event.target.closest('button:not(.devOpen,.switch):not(:disabled)');
    if (el) move(el, 'stretch', d => 'scale(' + (1 - 0.045 * d) + ')');
  });
  return { snapshot, settle, reveal, fill, narrow };
})();
