// The native app owns the selected project. Keep only the view preference in
// web storage there. Browser users can explicitly import local scan.json geometry.
function homeSpace({
  read,
  write,
  button,
  icon,
  escape,
  toast,
  refresh,
  devices,
  publish,
  remote,
  owner,
  snapshot,
  device,
  symbol,
}) {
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
  let source,
    revision,
    shared = false,
    editing = null,
    bindings = [],
    localOnly = false;
  const find = id => devices().find(d => d.entity_id === id);
  function defaults() {
    if (!model.sample) return [];
    return devices()
      .filter(
        d =>
          d.pose &&
          d.product &&
          model.survey.rooms.some(
            r => r.name === d.room && spaceModel.inside(r.floors[0], d.pose[0], d.pose[1]),
          ),
      )
      .map(d => {
        const [x, z, base, yaw] = d.pose;
        return { entity_id: d.entity_id, room_id: d.room, model: d.product.key, x, z, base, yaw };
      });
  }
  function local() {
    const saved = read('spaceSurvey', null);
    try {
      use(spaceModel.load(saved));
    } catch {
      use(null);
    }
  }
  function reconcile() {
    const data = snapshot();
    if (source !== remote() || !data) {
      if (!native && (shared || editing || source !== undefined)) local();
      source = remote();
      revision = undefined;
      shared = false;
      localOnly = false;
      editing = null;
    }
    if (!data || native) return;
    if (editing && !editing.saving && data.layout_revision !== editing.revision) {
      editing = null;
      localOnly = false;
      revision = undefined;
      toast('中枢户型已变更，请根据最新布局重新编辑', true);
    }
    if (editing) return;
    // Permission edits can change the visible subset without changing the home revision.
    const rev = remote() ? JSON.stringify([data.layout_revision, data.layout?.bindings]) : data.layout;
    if (revision !== rev) {
      revision = rev;
      if (data.layout && !localOnly) {
        try {
          const survey = data.layout.survey;
          use(spaceModel.load({ ...survey, rooms: survey.rooms.map(r => ({ ...r, photos: [] })) }));
          shared = true;
          bindings = data.layout.bindings.map(b => ({ ...b }));
        } catch {
          local();
          toast('共享户型格式异常，保留本机视图', true);
        }
      } else if (shared) local();
    }
    if (!shared && model?.sample) bindings = defaults();
  }
  function use(project) {
    model = project;
    select('');
    shared = false;
    editing = null;
    bindings = defaults();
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
        localOnly = true;
        if (!remote() && snapshot()) {
          snapshot().layout = null;
          write('demo', snapshot());
        }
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
      .map(([value, label]) => button(label, 'space:' + value, '', 'aria-pressed="' + (mode === value) + '"'))
      .join('');
    const action = native
      ? button(icon('scan-line') + '扫描', 'roomScan', 'spaceSource')
      : button(icon('archive-restore') + '导入', 'space:import', 'spaceSource', 'title="导入本机 scan.json"');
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
  function editor() {
    if (!editing) return '';
    const e = editing;
    return `<div class="bindingControls">
      <p class="full sub">点房间内放置，拖动图标可调整位置。保存会更新设备所在房间。${remote() ? '将替换中枢共享户型，包含房间几何与设备位置，不含照片。' : '仅保存到本机。'}</p>
      <label class="full">设备<select id="bindingId">${devices()
        .filter(d => d.domain !== 'scene')
        .map(
          d =>
            `<option value="${escape(d.entity_id)}" ${d.entity_id === e.id ? 'selected' : ''}>${escape(d.name)} · ${escape(d.room)}${bindings.some(b => b.entity_id === d.entity_id) ? ' ✓' : ''}</option>`,
        )
        .join('')}</select></label>
      <label class="full">外观<select id="bindingModel">${[...catalogue.products.values()].map(p => `<option value="${p.key}" ${p.key === e.model ? 'selected' : ''}>${escape(p.category + ' · ' + p.brand + ' ' + p.model)}</option>`).join('')}</select></label>
      <label>底部高度 (m)<input type="number" min="0" max="30" step="0.01" id="bindingBase" value="${e.base}"></label>
      <label>朝向 (°)<input type="number" min="-360" max="360" id="bindingYaw" value="${Math.round((e.yaw * 180) / Math.PI)}"></label>
      <div class="row wrap full">${button('移除定位', 'space:remove')}${button('取消', 'space:cancel')}${button(remote() ? '保存并共享' : '保存布局', 'space:save', 'primary grow')}</div>
    </div>`;
  }
  function choose(id) {
    const b = bindings.find(b => b.entity_id === id),
      d = find(id);
    editing = {
      ...editing,
      id,
      model: b?.model || d?.product?.key || 'ceiling',
      base: b?.base ?? 0,
      yaw: b?.yaw ?? 0,
    };
  }
  function placement() {
    const { id, model, base, yaw } = editing;
    const b = bindings.find(b => b.entity_id === id);
    if (b) Object.assign(b, { model, base, yaw });
  }
  function place(id, point) {
    const r = regions.find(r => r.floors.some(f => spaceModel.inside(f.points, ...point)));
    if (!r) return false;
    if (id !== editing.id) choose(id);
    const [x, z] = point.map((v, i) => Math.round((v + plan.offset[i]) * 10000) / 10000);
    bindings = bindings.filter(b => b.entity_id !== id);
    bindings.push({ entity_id: id, room_id: r.id, x, z });
    placement();
    return true;
  }
  function html(photo) {
    reconcile();
    if (mode === 'photo' || pending) return photo + toolbar();
    if (!plan) use(null);
    const available = bindings.filter(
      b => find(b.entity_id) && catalogue.products.has(b.model) && regions.some(r => r.id === b.room_id),
    );
    plan = {
      ...plan,
      devices: available.map(b => ({
        ...b,
        x: b.x - plan.offset[0],
        z: b.z - plan.offset[1],
        device: find(b.entity_id),
        base: ['ac', 'curtain', 'radar', 'camera', 'panel', 'meter', 'contact', 'lock'].includes(b.model)
          ? Math.min(b.base, 0.76)
          : b.base,
      })),
    };
    const chosen = regions.find(r => r.id === focus);
    const area = plan.floors.reduce((sum, f) => sum + f.area, 0);
    const title = chosen
      ? chosen.name
      : shared && remote()
        ? '共享户型'
        : model.sample
          ? '示例户型'
          : '我的户型';
    const count = chosen ? devices().filter(d => d.room === chosen.name).length : 0;
    const measure = chosen ? '层高 ' + plan.floors[0].height.toFixed(2) + ' m' : regions.length + ' 间';
    const subtitle = measure + ' · 约 ' + area.toFixed(1) + ' m²';
    const tags =
      chosen || editing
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
      (!native && (!shared || !remote()) && !editing && !model.sample && !chosen
        ? button('移除户型', 'space:clear', 'spaceGlass')
        : '');
    const hint = mode === 'orbit' ? '拖动旋转 · 双指缩放' : '拖动平移 · 双指缩放';
    const picker = model.survey.rooms
      .map((r, i) => button(escape(r.name), 'space:room-' + i, '', 'aria-pressed="' + (focus === r.id) + '"'))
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
      plan.devices
        .map((b, i) => {
          const d = b.device;
          const on = !['off', 'idle', 'unknown', 'closed', 'unavailable', 'docked'].includes(d.state);
          return button(
            symbol(d),
            'space:pin-' + i,
            'pin' + (on ? ' lit' : '') + (editing?.id === b.entity_id ? ' selected' : ''),
            'aria-label="' + escape(d.name) + '" title="' + escape(d.name) + '"',
          );
        })
        .join('') +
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
      '</div>' +
      (editing
        ? editor()
        : `<div class="row wrap">${owner() && devices().some(d => d.domain !== 'scene') && !native ? button('布置设备', 'space:edit', 'link') : ''}
      ${shared && remote() ? button('查看本机户型', 'space:local', 'link') : ''}
      ${shared && remote() && owner() ? button('取消共享', 'space:unshare', 'link') : ''}
      ${localOnly && remote() && snapshot()?.layout ? button('查看共享户型', 'space:shared', 'link') : ''}
      </div>`)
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
    stage.querySelectorAll('.pin').forEach((el, i) => {
      const b = plan.devices[i];
      const [x, py] = view.project([b.x, b.z]);
      const y =
        py -
        (mode === 'orbit'
          ? (b.base + catalogue.products.get(b.model).mm[2] / 2000) * view.scale * view.cp
          : 0);
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      const hide = !editing && !focus && used.some(p => Math.hypot(p.x - x, p.y - y) < 21);
      el.style.visibility = hide ? 'hidden' : 'visible';
      if (!hide) used.push({ x, y });
    });
    used.length = 0;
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
    let start, moved, drag;
    el.onpointerdown = e => {
      if (e.button || points.size >= 2) return;
      el.setPointerCapture(e.pointerId);
      const pt = { x: e.clientX, y: e.clientY };
      moved = points.size > 0;
      start = pt;
      drag = editing && !moved ? e.target.closest('.pin') : null;
      points.set(e.pointerId, pt);
    };
    el.onpointermove = e => {
      const before = points.get(e.pointerId);
      if (!before) return;
      const x = e.clientX,
        y = e.clientY;
      if (!moved && Math.hypot(x - start.x, y - start.y) < 5) return;
      moved = true;
      if (drag) {
        const r = el.getBoundingClientRect();
        drag.style.left = x - r.left + 'px';
        drag.style.top = y - r.top + 'px';
        return;
      }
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
      if (!points.delete(e.pointerId) || !view || document.body.hasAttribute('aria-busy')) return;
      if (editing && (!moved || drag)) {
        const r = el.getBoundingClientRect();
        const id = drag
          ? plan.devices[[...el.querySelectorAll('.pin')].indexOf(drag)]?.entity_id
          : editing.id;
        if (!moved && drag) choose(id);
        else if (!place(id, view.floor(e.clientX - r.left, e.clientY - r.top)))
          toast('请放在房间轮廓内', true);
        refresh(false);
        return;
      }
      if (moved) return;
      const pin = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pin');
      if (pin) {
        pin.click();
        return;
      }
      if (focus) return;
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
    if (editing) {
      const field = name => document.getElementById('binding' + name);
      field('Id').onchange = () => {
        choose(field('Id').value);
        refresh(false);
      };
      for (const key of ['Model', 'Base', 'Yaw'])
        field(key).onchange = () => {
          editing.model = field('Model').value;
          editing.base = clamp(Number(field('Base').value), 0, 30);
          editing.yaw = (clamp(Number(field('Yaw').value), -360, 360) * Math.PI) / 180;
          placement();
        };
    }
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
  async function action(key) {
    if (key.startsWith('pin-')) {
      const b = plan.devices[Number(key.slice(4))];
      if (editing) {
        choose(b.entity_id);
        return refresh(false);
      }
      return device(b.entity_id);
    }
    if (key === 'edit') {
      editing = { original: bindings, revision: snapshot().layout_revision };
      bindings = bindings.filter(b => find(b.entity_id)).map(b => ({ ...b }));
      choose(devices().find(d => d.domain !== 'scene').entity_id);
      switchMode('plan');
      select('');
      return refresh(false);
    }
    if (key === 'cancel') {
      bindings = editing.original;
      editing = null;
      return refresh(false);
    }
    if (key === 'remove') {
      bindings = bindings.filter(b => b.entity_id !== editing.id);
      return refresh(false);
    }
    if (key === 'local') {
      local();
      localOnly = true;
      return refresh(false);
    }
    if (key === 'shared') {
      revision = undefined;
      localOnly = false;
      return refresh(false);
    }
    if (key === 'unshare') {
      if (confirm('取消全屋共享？本机导入的文件会保留。')) await publish(null, snapshot().layout_revision);
      return;
    }
    if (key === 'save') {
      const survey = { format: 'AllLinkScan', version: 1, unit: 'm', ...model.survey };
      if (survey.rooms.some(r => r.floors.length !== 1 || r.floors[0].length > 64))
        throw Error('共享要求每间房有一个 3 至 64 点的轮廓');
      if (
        remote() &&
        snapshot().layout &&
        localOnly &&
        !confirm('用本机户型和当前设备定位覆盖中枢共享户型？')
      )
        return;
      const current = editing;
      current.saving = true;
      try {
        await publish({ survey, bindings }, current.revision);
      } catch (error) {
        current.saving = false;
        if (editing && snapshot()?.layout_revision !== current.revision) refresh(false);
        throw error;
      }
      editing = null;
      localOnly = false;
      revision = undefined;
      refresh(false);
      toast(remote() ? '布局已共享' : '布局已保存');
      return;
    }
    if (editing && !['in', 'out', 'reset', 'expand', 'plan', 'all'].includes(key))
      return toast('请先保存或取消布置');
    if (['photo', 'plan', 'orbit'].includes(key)) {
      pending = false;
      switchMode(key);
    } else if (key === 'import') return importPlan();
    else if (key === 'clear' && !native) {
      write('spaceSurvey', null);
      if (!remote()) {
        snapshot().layout = null;
        write('demo', snapshot());
      }
      use(null);
      localOnly = true;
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
