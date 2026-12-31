// The native app owns the selected project. Keep only the view preference in
// web storage there. Browser users can explicitly import local scan.json geometry.
function homeSpace({ read, write, button, icon, escape, toast, refresh, devices }) {
  const native =
    typeof window.AllLinkChrome?.openScanLibrary === 'function' ||
    !!window.webkit?.messageHandlers?.allLinkScan;
  let pending = native;
  let mode = read('spaceMode', 'photo');
  if (!['photo', 'plan', 'orbit'].includes(mode)) mode = 'photo';
  let model,
    plan,
    focus = '',
    regions = [],
    view,
    expanded = false;
  let stage, frame, observer, state, gpu;
  const orbit = document.createElement('canvas'),
    flat = document.createElement('canvas');
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  function reset() {
    state = {
      yaw: mode === 'orbit' ? -0.4 : 0,
      pitch: mode === 'orbit' ? 0.86 : Math.PI / 2,
      zoom: 1,
      dx: 0,
      dy: 0,
    };
  }
  function select(id) {
    if (!model) model = spaceModel.load(null);
    plan = spaceModel.focus(model, id);
    focus = id;
    regions = spaceModel.regions(plan);
    reset();
  }
  function use(project) {
    model = project;
    select('');
  }
  function switchMode(value) {
    mode = value;
    if (mode === 'photo') expanded = false;
    write('spaceMode', mode);
    reset();
  }
  if (native) {
    window.allLinkHomePlan = (json, open) => {
      pending = false;
      try {
        if (json) {
          use(spaceModel.load(JSON.parse(json)));
          if (open) switchMode('orbit');
        } else if (model && !model.sample) {
          use(null);
          switchMode('photo');
        } else if (mode === 'photo') return;
        refresh(open);
      } catch {
        use(null);
        switchMode('photo');
        refresh(false);
        toast('无法预览这个项目，请检查墙线和房间数据。原扫描已保留。', true);
      }
    };
  } else {
    const saved = read('spaceSurvey', null);
    if (saved) {
      try {
        use(spaceModel.load(saved));
      } catch {
        write('spaceSurvey', null);
        switchMode('photo');
      }
    }
  }
  function importPlan() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        if (file.size > 8 * 1024 * 1024) throw Error();
        const next = spaceModel.load(JSON.parse(await file.text()));
        use(next);
        write('spaceSurvey', { format: 'AllLinkScan', version: 1, unit: 'm', ...next.survey });
        switchMode('orbit');
        refresh(true);
      } catch {
        toast('无法载入，请选择不超过 8 MB 的 scan.json 或 roomplan.json', true);
      }
    };
    input.click();
  }

  function toolbar() {
    const choices = [
      ['photo', '实景'],
      ['plan', '2D 平面'],
      ['orbit', '3D 户型'],
    ];
    const group = choices
      .map(([value, label]) =>
        button(label, 'space:' + value, '', 'aria-pressed="' + (mode === value) + '"'),
      )
      .join('');
    const action = native
      ? button(icon('scan-line') + '扫描', 'roomScan', 'spaceSource')
      : button(
          icon('archive-restore') + '导入',
          'space:import',
          'spaceSource',
          'title="导入本机 scan.json"',
        );
    return (
      '<div class="spaceTools"><div role="group" aria-label="首页视图" class="spaceModes">' +
      group +
      '</div>' +
      action +
      '</div>'
    );
  }

  const control = (content, key, title) =>
    button(content, 'space:' + key, '', 'aria-label="' + title + '" title="' + title + '"');
  function html(photo) {
    if (mode === 'photo' || pending) return photo + toolbar();
    if (!plan) select('');
    const chosen = regions.find(r => r.id === focus);
    const area = plan.floors.reduce((sum, f) => sum + f.area, 0);
    const title = chosen ? chosen.name : model.sample ? '示例户型' : '我的户型';
    const count = chosen ? devices().filter(d => d.room === chosen.name).length : 0;
    const measure = chosen ? '层高 ' + plan.floors[0].height.toFixed(2) + ' m' : regions.length + ' 间';
    const subtitle = measure + ' · 约 ' + area.toFixed(1) + ' m²';
    const tags = chosen
      ? ''
      : regions
          .map((r, i) =>
            button(
              escape(r.name),
              'space:room-' + i,
              'spaceLabel',
              'aria-label="进入' + escape(r.name) + '"',
            ),
          )
          .join('');
    const actions =
      (chosen ? button(icon('arrow-left') + '全屋', 'space:all', 'spaceGlass') : '') +
      (count ? button('设备 ' + count + ' 台', 'space:devices', 'spaceGlass') : '') +
      (!native && !model.sample && !chosen ? button('移除户型', 'space:clear', 'spaceGlass') : '');
    const hint = mode === 'orbit' ? '拖动旋转 · 双指缩放' : '拖动平移 · 双指缩放';
    const picker = model.survey.rooms
      .map((r, i) =>
        button(escape(r.name), 'space:room-' + i, '', 'aria-pressed="' + (focus === r.id) + '"'),
      )
      .join('');
    return (
      '<section class="hero spaceHero' +
      (expanded ? ' tall' : '') +
      '">' +
      '<div class="spaceHeader"><div><h2>' +
      escape(title) +
      '</h2><p>' +
      subtitle +
      '</p></div>' +
      actions +
      '</div>' +
      '<div id="spaceStage" role="group" aria-label="户型视图，' +
      hint +
      '">' +
      tags +
      '</div>' +
      '<div class="spaceFoot"><div class="spaceHint">' +
      hint +
      '</div><div class="spaceGlass spaceControls">' +
      control('−', 'out', '缩小') +
      control('+', 'in', '放大') +
      control(icon('focus'), 'reset', '复位') +
      control(icon(expanded ? 'arrow-left' : 'scan-eye'), 'expand', expanded ? '收起视图' : '展开视图') +
      '</div></div></section>' +
      toolbar() +
      '<div class="spaceRooms" role="group" aria-label="户型房间">' +
      button('全屋', 'space:all', '', 'aria-pressed="' + !focus + '"') +
      picker +
      '</div>'
    );
  }

  function draw() {
    frame = 0;
    if (!stage) return;
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (w < 50 || h < 50) return;
    const canvas = mode === 'orbit' ? orbit : flat;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    view = spaceRender.camera(plan, w, h, state);
    if (mode === 'orbit') {
      gpu ??= spaceRender.createGPU(orbit);
      if (!gpu) return fallback();
      gpu(plan, view);
    } else spaceRender.flat(flat, plan, view);
    const used = [];
    stage.querySelectorAll('.spaceLabel').forEach((b, i) => {
      const [x, y] = view.project(regions[i].label);
      const bw = b.offsetWidth / 2 + 3,
        bh = b.offsetHeight / 2 + 2;
      const hide =
        x < bw ||
        y < bh ||
        x + bw > w ||
        y + bh > h ||
        used.some(p => Math.abs(p.x - x) < bw + p.bw && Math.abs(p.y - y) < bh + p.bh);
      b.style.visibility = hide ? 'hidden' : 'visible';
      if (hide) return;
      used.push({ x, y, bw, bh });
      b.style.left = x + 'px';
      b.style.top = y + 'px';
    });
  }
  function fallback() {
    switchMode('plan');
    refresh(false);
    toast('当前设备的 3D 渲染不可用，已切换到平面图');
  }
  orbit.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    gpu = null;
    if (stage && mode === 'orbit') fallback();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && stage) update();
  });
  function update() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function zoom(factor) {
    state.zoom = clamp(state.zoom * factor, 0.48, 4);
    update();
  }
  function gestures(el) {
    const points = new Map();
    const distance = () => {
      const [a, b] = points.values();
      return Math.max(4, Math.hypot(a.x - b.x, a.y - b.y));
    };
    let start, moved;
    el.onpointerdown = e => {
      if (e.button || points.size >= 2) return;
      el.setPointerCapture(e.pointerId);
      const pt = { x: e.clientX, y: e.clientY };
      moved = points.size > 0;
      start = pt;
      points.set(e.pointerId, pt);
    };
    el.onpointermove = e => {
      const before = points.get(e.pointerId);
      if (!before) return;
      const x = e.clientX,
        y = e.clientY;
      if (!moved && Math.hypot(x - start.x, y - start.y) < 5) return;
      moved = true;
      const two = points.size === 2;
      const span = two && distance();
      points.set(e.pointerId, { x, y });
      const dx = x - before.x,
        dy = y - before.y;
      if (two) zoom(distance() / span);
      if (two || mode === 'plan') {
        const pan = (v, d, size) => clamp(v + d / (two ? 2 : 1), -size * 0.65, size * 0.65);
        state.dx = pan(state.dx, dx, el.clientWidth);
        state.dy = pan(state.dy, dy, el.clientHeight);
      } else {
        state.yaw -= dx * 0.012;
        state.pitch = clamp(state.pitch + dy * 0.009, 0.28, 1.48);
      }
      update();
    };
    el.onpointercancel = el.onlostpointercapture = e => points.delete(e.pointerId);
    el.onpointerup = e => {
      if (!points.delete(e.pointerId) || moved || !view || focus) return;
      // Capture is on the stage, so hit test the final position, including labels.
      const btn = document.elementFromPoint(e.clientX, e.clientY)?.closest('.spaceLabel');
      const r = el.getBoundingClientRect();
      const p = view.floor(e.clientX - r.left, e.clientY - r.top);
      const hit = regions.findIndex(region => region.floors.some(f => spaceModel.inside(f.points, ...p)));
      if (btn) btn.click();
      else if (hit >= 0) el.querySelectorAll('.spaceLabel')[hit].click();
    };
    el.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        zoom(Math.exp(-e.deltaY * 0.002));
      },
      { passive: false },
    );
  }
  function detach() {
    observer?.disconnect();
    cancelAnimationFrame(frame);
    frame = 0;
    view = stage = null;
  }
  function attach() {
    stage = document.getElementById('spaceStage');
    if (!stage) return;
    stage.prepend(mode === 'orbit' ? orbit : flat);
    gestures(stage);
    observer = new ResizeObserver(update);
    observer.observe(stage);
    draw();
    const tab = document.querySelector('.spaceRooms [aria-pressed="true"]');
    if (tab) {
      const track = tab.parentElement;
      track.scrollLeft =
        tab.getBoundingClientRect().left -
        track.getBoundingClientRect().left -
        (track.clientWidth - tab.offsetWidth) / 2;
    }
  }
  function action(key) {
    if (['photo', 'plan', 'orbit'].includes(key)) {
      pending = false;
      switchMode(key);
    } else if (key === 'import') return importPlan();
    else if (key === 'clear' && !native) {
      write('spaceSurvey', null);
      use(null);
    } else if (key === 'expand') expanded = !expanded;
    else if (key === 'reset') {
      reset();
      return update();
    } else if (key === 'in' || key === 'out') return zoom(key === 'in' ? 1.24 : 1 / 1.24);
    else if (key.startsWith('room-')) select(model.survey.rooms[Number(key.slice(5))].id);
    else if (key === 'all') select('');
    else if (key === 'devices') return refresh(false, regions[0].name);
    refresh(false);
  }
  function back() {
    if (!stage || (!focus && !expanded)) return false;
    action(focus ? 'all' : 'expand');
    return true;
  }
  return { html, action, attach, detach, back, visible: () => !pending && mode !== 'photo' };
}
