'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const hostedByHub = Boolean($('script[src="/static/app.js"]')) && /^https?:$/.test(location.protocol);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const escape = x =>
    String(x ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const icon = key =>
    `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${Object.prototype.hasOwnProperty.call(icons, key) ? icons[key] : icons['layout-grid']}</svg>`;
  const symbol = (key, tone = 'mint') => `<span class="symbol ${tone}">${icon(key)}</span>`;
  const button = (text, action, cls = 'neutral', attr = '') =>
    `<button type="button" class="${cls}" data-do="${escape(action)}" ${attr}>${text}</button>`;
  const round = (name, action, label) => button(icon(name), action, 'round', `aria-label="${label}"`);
  const copy = data => JSON.parse(JSON.stringify(data));
  const read = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem('alllink.' + key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  function write(key, data) {
    try {
      localStorage.setItem('alllink.' + key, JSON.stringify(data));
    } catch {
      toast('此设备暂不支持本地保存', true);
    }
  }
  const pages = {
    home: ['我的家', 'house'],
    scenes: ['场景', 'layers-3'],
    assistant: ['管家', 'sparkles'],
    activity: ['动态', 'history'],
    settings: ['设置', 'settings'],
  };
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const themes = { system: '跟随系统', light: '浅色', dark: '深色' };
  const finishes = { liquid: '液态玻璃', frosted: '磨砂玻璃' };
  let finish = read('finish', 'liquid') === 'frosted' ? 'frosted' : 'liquid';
  let theme = read('appearance', 'system');
  if (!Object.prototype.hasOwnProperty.call(themes, theme)) theme = 'system';
  const isDark = () => theme === 'dark' || (theme === 'system' && systemDark.matches);
  const themeButton = () =>
    round(isDark() ? 'sun' : 'moon', 'theme:toggle', isDark() ? '切换至浅色' : '切换至深色');
  function applyTheme() {
    const dark = isDark();
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('meta[name="theme-color"]').content = dark ? '#191a19' : '#f6f5f1';
    const toggle = $('[data-do="theme:toggle"]');
    if (toggle) toggle.outerHTML = themeButton();
    optics.configure(finish, dark);
    syncChrome();
  }
  function syncChrome() {
    const bridge = window.AllLinkChrome;
    if (!bridge || !$('#nav button')) return;
    const native = glassUI.narrow.matches && bridge.supportsTabs();
    document.body.classList.toggle('native-tabs', native);
    bridge.update(
      Object.keys(pages).indexOf(page),
      native && $('#overlay').hidden,
      isDark(),
      optics.liquid(),
    );
  }
  const types = {
    light: ['lightbulb', 'gold'],
    cover: ['blinds', 'purple'],
    climate: ['air-vent', 'blue'],
    fan: ['fan', 'mint'],
    switch: ['plug-zap', 'coral'],
    binary_sensor: ['person-standing', 'mint'],
    sensor: ['droplet', 'blue'],
    scene: ['layers-3', 'purple'],
    media_player: ['speaker', 'blue'],
    lock: ['lock-keyhole', 'purple'],
    vacuum: ['house', 'mint'],
    camera: ['scan-line', 'blue'],
  };
  const modes = {
    cool: '制冷',
    heat: '制热',
    dry: '除湿',
    fan_only: '送风',
    auto: '自动',
    heat_cool: '冷热自动',
    off: '关闭',
  };
  const verbs = {
    set_hvac_mode: '模式',
    set_color_temp: '色温',
    turn_on: '打开',
    turn_off: '关闭',
    set_brightness: '亮度',
    set_temperature: '温度',
    set_position: '开合度',
    open_cover: '拉开',
    close_cover: '合拢',
    stop_cover: '停止',
  };
  const colors = ['mint', 'purple', 'blue', 'gold', 'coral'];
  const noDevice = msg => `<div class="empty">${icon('scan-line')}${escape(msg)}</div>`;
  const fresh = () => copy(sampleHome);
  function localHome() {
    const home = read('demo', null);
    if (!home) return fresh();
    for (const d of home.devices) {
      const current = sampleHome.devices.find(x => x.entity_id === d.entity_id);
      if (current) Object.assign(d, { product: current.product, pose: current.pose });
      if (!current || (d.domain !== 'climate' && d.domain !== 'light')) continue;
      if (
        (d.domain === 'climate' && !d.attributes.hvac_modes) ||
        (current.attributes.supported_color_modes && !d.attributes.supported_color_modes)
      ) {
        d.attributes = { ...current.attributes, ...d.attributes };
        d.capabilities = [...current.capabilities];
      }
    }
    for (const d of sampleHome.devices)
      if (!home.devices.some(item => item.entity_id === d.entity_id)) home.devices.push(copy(d));
    return home;
  }
  let link = read('link', null),
    data = link ? null : localHome();
  let page = 'home',
    room = '',
    active = '',
    busy = false,
    offline = !!link,
    lastError = '',
    timer,
    serial = 0;
  let draft = null,
    pods = [],
    computers = [],
    preview = null,
    messages = [],
    lastFocus;
  const find = id => data?.devices.find(d => d.entity_id === id);
  const sceneBy = id => data?.scenes.find(d => d.id === id);
  const isOn = d => !['off', 'closed', 'unavailable', 'unknown', 'idle', 'standby'].includes(d.state);
  const broken = d => ['unknown', 'unavailable'].includes(d.state) && d.domain !== 'scene';
  const known = d => d?.capabilities?.length > 0;
  function toast(text, bad = false) {
    const snack = $('#snack');
    snack.hidden = false;
    snack.textContent = text;
    snack.className = bad ? 'bad' : '';
    clearTimeout(timer);
    timer = setTimeout(() => (snack.hidden = true), bad ? 4500 : 2400);
  }
  function dialog(title, html) {
    const opening = $('#overlay').hidden;
    delete $('#sheet').dataset.device;
    $('#snack').hidden = true;
    if (opening) lastFocus = document.activeElement;
    $('#sheet').innerHTML =
      `<div class="between"><h2 id="dialogTitle">${escape(title)}</h2>${round('x', 'close', '关闭面板')}</div>${html}`;
    $('#overlay').hidden = false;
    document.body.style.overflow = 'hidden';
    syncChrome();
    if (opening) glassUI.reveal($('#sheet'));
    $('#sheet').scrollTop = 0;
    $('#sheet button').focus({ preventScroll: true });
  }
  function close() {
    $('#overlay').hidden = true;
    syncChrome();
    document.body.style.overflow = '';
    $('#sheet').replaceChildren();
    delete $('#sheet').dataset.device;
    lastFocus?.focus({ preventScroll: true });
  }
  function confirmBox(title, message, action, label = '确认执行') {
    dialog(
      title,
      `<div class="stack"><p>${escape(message)}</p>${button(label, action, 'primary full')}</div>`,
    );
  }
  function record(message, ok = true) {
    data.events.unshift({ at: new Date().toISOString(), message, ok });
    data.events = data.events.slice(0, 100);
    write('demo', data);
  }
  async function api(path, body, method = body ? 'POST' : 'GET', target = link) {
    if (!target) throw Error('未连接中枢');
    const abort = new AbortController(),
      timeout = setTimeout(() => abort.abort(), method === 'GET' ? 14500 : 45000);
    let res;
    try {
      res = await fetch(target.url + '/api/' + path, {
        method,
        signal: abort.signal,
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        headers: {
          ...(target.key ? { Authorization: 'Bearer ' + target.key } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw Error(
        e.name === 'AbortError' ? '请求超时，请核对设备状态' : '连接失败，请检查中枢地址和局域网权限',
      );
    } finally {
      clearTimeout(timeout);
    }
    const payload = await res.json().catch(() => null);
    if (!res.ok || !payload)
      throw Error(typeof payload?.detail === 'string' ? payload.detail : '中枢响应异常 (' + res.status + ')');
    return payload;
  }
  async function readHome(target) {
    const res = await api('v1/state', null, 'GET', target);
    if (
      !Array.isArray(res.devices) ||
      !Array.isArray(res.scenes) ||
      !Array.isArray(res.events) ||
      !['real', 'mock'].includes(res.mode) ||
      !res.devices.every(
        d =>
          d &&
          typeof d.name === 'string' &&
          typeof d.entity_id === 'string' &&
          Object.prototype.hasOwnProperty.call(types, d.domain) &&
          d.attributes &&
          Array.isArray(d.capabilities) &&
          d.capabilities.every(op => Object.prototype.hasOwnProperty.call(verbs, op)),
      ) ||
      !res.scenes.every(
        s => s && typeof s.id === 'string' && typeof s.name === 'string' && Array.isArray(s.actions),
      )
    )
      throw Error('中枢版本不兼容');
    return res;
  }
  async function sync(silent = false) {
    if (!link) {
      render();
      if (!silent) toast('体验家庭已刷新');
      return;
    }
    const seq = ++serial;
    try {
      const next = await readHome(link);
      if (seq !== serial) return;
      const changed = JSON.stringify(data) !== JSON.stringify(next);
      const redraw = offline || changed;
      if (changed) active = '';
      if (changed && $('#sheet').dataset.device && !busy) {
        const id = $('#sheet').dataset.device;
        const old = find(id),
          current = next.devices.find(d => d.entity_id === id);
        if (!current || JSON.stringify(old) !== JSON.stringify(current)) {
          close();
          toast('设备状态已变化，已同步最新数据');
        }
      }
      data = next;
      offline = false;
      lastError = '';
      if (redraw || !silent) render();
      if (!silent) toast('设备已同步');
    } catch (e) {
      if (seq !== serial) return;
      lastError = e.message;
      if (!$('#overlay').hidden && !$('#pair') && !$('#join')) close();
      data = null;
      offline = true;
      render();
      if (!silent) toast(lastError, true);
    }
  }
  function connection() {
    dialog(
      '连接 AllLink 中枢',
      `<form id="pair" class="stack">
    <label><span>中枢地址或一次性邀请链接</span><input name="url" type="url" placeholder="http://192.168.1.10:8000" required value="${escape(link?.url || (hostedByHub ? location.origin : ''))}"></label>
    <label><span>配对密钥</span><input name="key" type="password" autocomplete="off" minlength="16" placeholder="中枢的 HUB_TOKEN"></label>
    <label class="row"><input name="remember" type="checkbox">在这台私人设备记住密钥</label>
    <p class="sub">在中枢的 .alllink/hub-token 中查看自动生成的密钥。HTTP 仅限可信局域网使用，记住后密钥将保存在本机应用数据中。</p>
    <button type="submit" class="primary">连接并同步</button>
    ${link ? button('断开并返回体验家庭', 'disconnect', 'neutral') : ''}
    </form>`,
    );
  }
  async function join(form) {
    const response = await api('v1/redeem', { code: form.dataset.code }, 'POST', { url: location.origin });
    await accept(form, { url: location.origin, key: response.token }, form.elements.remember.checked);
  }
  async function pair(form) {
    const input = new FormData(form);
    const parsed = new URL(input.get('url'));
    const invite = /^#pair=([a-zA-Z0-9_-]{32})$/.exec(parsed.hash);
    if (invite) parsed.hash = '';
    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    )
      throw Error('请填写完整的 HTTP 或 HTTPS 中枢根地址');
    let key = input.get('key').trim();
    if (invite) key = (await api('v1/redeem', { code: invite[1] }, 'POST', { url: parsed.origin })).token;
    if (!key) throw Error('请输入配对密钥或使用邀请链接');
    const target = { url: parsed.origin, key };
    return accept(form, target, input.has('remember'));
  }
  async function accept(form, target, remember) {
    const home = await readHome(target);
    if (!form.isConnected) return;
    ++serial;
    link = target;
    write('link', remember ? link : null);
    watch(link);
    data = home;
    offline = false;
    resetPage();
    toast(
      data.mode === 'real' ? (data.read_only ? '已连接 · 只读' : '已连接 Home Assistant') : '已连接模拟中枢',
    );
  }
  function resetPage() {
    pods = [];
    computers = [];
    messages = [];
    lastError = '';
    preview = null;
    active = '';
    room = '';
    page = 'home';
    close();
    render();
  }
  function deviceState(d) {
    const a = d.attributes;
    if (broken(d)) return '暂不可用';
    if (d.domain === 'lock')
      return (
        {
          locked: '已上锁',
          unlocked: '未上锁',
          locking: '上锁中',
          unlocking: '解锁中',
          jammed: '卡住',
          open: '已打开',
        }[d.state] || d.state
      );
    if (d.domain === 'scene') return known(d) ? '点击运行' : '只读';
    if (d.domain === 'sensor') return d.state + (a.unit_of_measurement || '');
    if (d.domain === 'vacuum')
      return (
        { docked: '充电座待机', cleaning: '清扫中', returning: '返回中', paused: '暂停', idle: '空闲' }[
          d.state
        ] || d.state
      );
    if (d.domain === 'camera') return d.state === 'idle' ? '待机' : d.state;
    if (d.domain === 'binary_sensor' && a.device_class === 'moisture') return isOn(d) ? '检测到水' : '干燥';
    if (d.domain === 'binary_sensor' && a.device_class === 'connectivity')
      return isOn(d) ? '已联网' : '未联网';
    if (d.domain === 'binary_sensor')
      return ['window', 'opening', 'door'].includes(a.device_class)
        ? isOn(d)
          ? '已打开'
          : '已关闭'
        : isOn(d)
          ? '有人'
          : '无人';
    if (d.domain === 'cover' && a.device_class === 'drying_rack')
      return { open: '已升起', closed: '已降下', opening: '上升中', closing: '下降中' }[d.state] || d.state;
    if (d.domain === 'cover')
      return a.current_position != null
        ? '开合 ' + a.current_position + '%'
        : { open: '已拉开', opening: '打开中', closing: '关闭中', closed: '已合拢' }[d.state] || d.state;
    if (d.domain === 'media_player')
      return { idle: '空闲', playing: '播放中', paused: '暂停', off: '已关闭' }[d.state] || d.state;
    if (!isOn(d)) return '已关闭';
    if (d.domain === 'light' && a.brightness != null) return '亮度 ' + a.brightness + '%';
    if (d.domain === 'climate')
      return (modes[d.state] || '已开启') + (a.temperature != null ? ' ' + a.temperature + '°' : '');
    return '已开启';
  }
  function operation(d, op) {
    if (d?.attributes?.device_class === 'drying_rack')
      return { open_cover: '上升', close_cover: '下降', set_position: '高度' }[op] || verbs[op];
    return verbs[op];
  }
  function toggleAction(d) {
    if (d.domain === 'scene') return 'turn_on';
    if (d.domain === 'cover') return isOn(d) ? 'close_cover' : 'open_cover';
    return isOn(d) ? 'turn_off' : 'turn_on';
  }
  const deviceIcons = { 'switch.tv': 'tv', 'light.bedside': 'lamp', 'light.desk_lamp': 'lamp-desk' };
  function card(d, index) {
    const [i, tone] = types[d.domain] || ['radio', 'blue'];
    const a = toggleAction(d),
      canToggle =
        !broken(d) &&
        d.capabilities.includes(a) &&
        d.domain !== 'scene' &&
        d.attributes.device_class !== 'drying_rack';
    const enabled = isOn(d),
      action = `role="switch" aria-checked="${enabled}" aria-label="${escape(d.name)}开关" ${offline ? 'disabled' : ''}`;
    const deviceIcon =
      deviceIcons[d.entity_id] ||
      (d.domain === 'sensor' && d.attributes.device_class === 'temperature' ? 'thermometer' : i);
    return `<article class="card ${enabled ? 'active' : ''}">
    <div class="between">${artwork.device(deviceIcon, index) || symbol(deviceIcon, enabled || !known(d) ? tone : '')}
      ${canToggle ? button('<span class="thumb"></span>', 'toggle:' + d.entity_id, 'switch', action) : '<span class="tag">' + (broken(d) ? '离线' : known(d) ? '控制' : '只读') + '</span>'}
    </div>
    ${button(`<strong>${escape(d.name)}</strong><small>${escape(d.room)} · ${escape(deviceState(d))}</small>`, 'device:' + d.entity_id, 'devOpen')}
  </article>`;
  }
  function hero() {
    const now = new Date(),
      h = now.getHours();
    const date =
      now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' }) +
      '  ·  ' +
      now.toLocaleDateString('zh-CN', { weekday: 'long' });
    const greet = h < 6 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
    const devices = data.devices.filter(d => d.domain !== 'scene' && !broken(d));
    // Only pair readings from the living room. Never present the thermostat
    // set point or measurements from other rooms as the current conditions.
    const living = devices.filter(d => d.room === '客厅');
    const sensor = type =>
      living.find(
        d =>
          d.domain === 'sensor' &&
          d.attributes.device_class === type &&
          String(d.state).trim() &&
          Number.isFinite(Number(d.state)),
      );
    const climate = living.find(
      d => d.domain === 'climate' && Number.isFinite(d.attributes.current_temperature),
    );
    const temp = sensor('temperature');
    const humidity = sensor('humidity');
    const reading = value => Number(Number(value).toFixed(1));
    const stat = (key, label, value, unit) =>
      `<span class="stat"><strong>${escape(value)}<span>${escape(unit)}</span></strong><span>${icon(key)}${label}</span></span>`;
    const values = [
      temp || climate
        ? stat(
            'thermometer',
            '客厅温度',
            reading(temp?.state ?? climate.attributes.current_temperature),
            (temp || climate).attributes.unit_of_measurement || '°C',
          )
        : '',
      humidity
        ? stat('droplet', '相对湿度', reading(humidity.state), humidity.attributes.unit_of_measurement || '%')
        : '',
      stat('radio', '在线设备', devices.length, '台'),
    ];
    return `<section class="hero">
      <div class="interior" aria-hidden="true"><div id="al-dusk"></div><div id="al-glow"></div><div id="al-cool"></div><div id="al-film"></div></div>
      <div class="heroIntro"><div class="date">${date}</div><h1>${greet}</h1></div>
      <div class="heroStats">${values.join('')}</div>
      ${button(icon('sparkles') + '问问管家', 'go:assistant', 'ask')}
    </section>`;
  }
  const photo = $('#interior-photo');
  function paintRoom() {
    if (!$('#al-film')) return;
    $('.interior').prepend(photo);
    photo.hidden = false;
    const values = data.devices.filter(d => d.room === '客厅' && !broken(d));
    const curtain = values.find(d => d.domain === 'cover' && d.attributes.device_class !== 'drying_rack');
    const bulb = values.find(d => d.domain === 'light');
    const ac = values.find(d => d.domain === 'climate');
    const tv = values.find(d => d.entity_id === 'switch.tv' || d.domain === 'media_player');
    const position = curtain ? (curtain.attributes.current_position ?? (isOn(curtain) ? 100 : 0)) : 100;
    const shine = bulb && isOn(bulb) ? (bulb.attributes.brightness ?? 100) / 100 : 0;
    $('#al-film').style.opacity = tv && isOn(tv) ? 1 : 0;
    $('#al-cool').style.opacity = ac?.state === 'cool' ? 1 : 0;
    $('#al-glow').style.opacity = shine;
    $('#al-dusk').style.opacity = (1 - position / 100) * (1 - 0.4 * shine);
  }
  function quick(s, i) {
    return button(
      (artwork.scene(s.icon) || symbol(s.icon, colors[i % colors.length])) +
        '<span>' +
        escape(s.name) +
        '</span>' +
        icon('play'),
      'run:' + s.id,
      'scene' + (active === s.id ? ' running' : ''),
      offline || data.read_only ? 'disabled' : '',
    );
  }
  const owner = () => !link || data?.role === 'owner' || (data && !data.role);
  const panel = memberPanel({
    api,
    dialog,
    button,
    escape,
    devices: () => data.devices,
    origin: () => link.url,
  });
  const space = homeSpace({
    owner,
    remote: () => link,
    snapshot: () => data,
    device,
    symbol: d => icon(deviceIcons[d.entity_id] || types[d.domain]?.[0]),
    async publish(layout, revision) {
      if (!link) {
        data.layout = layout;
        if (layout)
          for (const b of layout.bindings) {
            const d = find(b.entity_id);
            if (d) d.room = layout.survey.rooms.find(r => r.id === b.room_id).name;
          }
        record('已保存设备布局');
        render();
      } else {
        try {
          await api('v1/layout', { layout, revision }, 'PUT');
        } catch (error) {
          await sync(true);
          throw error;
        }
        await sync(true);
        if (offline) throw Error('保存后同步失败，请重连核对');
      }
    },
    read,
    write,
    button,
    icon,
    escape,
    toast,
    devices: () => (offline ? [] : data?.devices || []),
    refresh(open, filter) {
      if (open) {
        page = 'home';
        room = '';
        close();
        window.scrollTo(0, 0);
      }
      if (filter) room = filter;
      if (page === 'home') render();
      if (filter) $('.deviceHead')?.scrollIntoView({ block: 'start' });
    },
  });
  function home() {
    const rooms = [...new Set(data.devices.map(d => d.room))];
    if (!rooms.includes(room)) room = '';
    const list = data.devices.filter(d => !room || d.room === room);
    return (
      space.html(hero()) +
      (owner()
        ? `<div class="sectionTitle"><h2>快捷场景</h2>${button('管理场景' + icon('chevron-right'), 'go:scenes', 'link')}</div>
    ${data.scenes.length ? '<div class="sceneGrid">' + data.scenes.slice(0, 4).map(quick).join('') + '</div>' : button(icon('plus') + '创建第一个场景', 'create', 'neutral full')}`
        : '') +
      `<div class="deviceHead"><div class="sectionTitle"><h2>我的设备 <small>${list.length}</small></h2>${button('模型库', 'catalog', 'link')}${button(icon('refresh-cw') + '刷新', 'refresh', 'link')}</div>
    <div class="tabs rooms" aria-label="房间">${['', ...rooms].map(r => button(escape(r || '全部'), 'filter:' + r, r === room ? 'selected' : '', 'aria-pressed="' + (r === room) + '"')).join('')}</div></div>
    ${list.length ? '<div class="grid">' + list.map(card).join('') + '</div>' : noDevice('暂无可用设备，检查中枢的接入配置后刷新')}`
    );
  }
  function setLocal(cmd) {
    const d = find(cmd.entity_id),
      a = d?.attributes;
    if (!d || !d.capabilities.includes(cmd.action)) throw Error('设备不支持');
    const v = cmd.value;
    switch (cmd.action) {
      case 'turn_on':
        d.state = a.hvac_mode || 'on';
        if (a.brightness === 0) a.brightness = 80;
        break;
      case 'turn_off':
        d.state = 'off';
        break;
      case 'set_position':
      case 'open_cover':
      case 'close_cover':
        a.current_position = cmd.action === 'open_cover' ? 100 : cmd.action === 'close_cover' ? 0 : v;
        d.state = a.current_position ? 'open' : 'closed';
        break;
      case 'set_temperature':
        a.temperature = v;
        break;
      case 'set_hvac_mode':
        if (!a.hvac_modes.includes(v)) throw Error('设备不支持此模式');
        d.state = v;
        if (v !== 'off') a.hvac_mode = v;
        break;
      case 'set_color_temp':
        a.color_temp_kelvin = v;
        d.state = 'on';
        if (a.brightness === 0) a.brightness = 80;
        break;
      case 'set_brightness':
        a.brightness = v;
        d.state = v ? 'on' : 'off';
        break;
    }
  }
  function valueLabel(a) {
    if (a.value == null) return '';
    if (a.action === 'set_hvac_mode') return modes[a.value] || a.value;
    return a.value + (a.action === 'set_temperature' ? '°' : a.action === 'set_color_temp' ? ' K' : '%');
  }
  function describe(a) {
    return (
      (find(a.entity_id)?.name || a.entity_id) +
      ' · ' +
      operation(find(a.entity_id), a.action) +
      valueLabel(a)
    );
  }
  async function send(cmd) {
    let result;
    if (link) {
      if (offline) throw Error('请先恢复连接');
      result = await api('smart-home/command', cmd);
      await sync(true);
    } else {
      setLocal(cmd);
      record(describe(cmd));
    }
    active = '';
    render();
    const message = data.mode === 'real' ? result?.message || '请核对设备状态' : describe(cmd);
    toast(message + (offline ? ' · 刷新失败' : ''), offline || result?.ok === false);
    return message;
  }
  function rangeSpec(d, op, v = null) {
    const a = d.attributes;
    let min = 0,
      max = 100,
      step = 1,
      unit = '%',
      value = a.brightness ?? 80;
    if (op === 'set_temperature') {
      min = a.min_temp ?? 16;
      max = a.max_temp ?? 30;
      step = a.target_temp_step ?? 1;
      unit = '°';
      value = a.temperature ?? 25;
    } else if (op === 'set_position') value = a.current_position ?? 50;
    else if (op === 'set_color_temp') {
      min = a.min_color_temp_kelvin;
      max = a.max_color_temp_kelvin;
      unit = ' K';
      value = a.color_temp_kelvin ?? 4000;
    }
    value = Math.max(min, Math.min(max, v ?? value));
    value = Number(
      (
        min +
        Math.min(Math.round((value - min) / step), Math.floor((max - min) / step + 1e-6)) * step
      ).toFixed(4),
    );
    return { min, max, step, value, unit };
  }
  function controlValue(input) {
    return input.dataset.op === 'set_hvac_mode' ? input.value : Number(input.value);
  }
  function slider(d, op, value) {
    if (op === 'set_hvac_mode') {
      const selected = value ?? d.state;
      return `<label><span>运行模式</span><select data-op="set_hvac_mode" aria-label="空调模式">${(
        d.attributes.hvac_modes || []
      )
        .filter(m => Object.prototype.hasOwnProperty.call(modes, m))
        .map(m => `<option value="${escape(m)}" ${m === selected ? 'selected' : ''}>${modes[m]}</option>`)
        .join('')}</select></label>`;
    }
    const s = rangeSpec(d, op, value);
    const label = operation(d, op);
    return `<label class="roomier"><span class="fieldTitle">${label}<output>${escape(s.value)}${s.unit}</output></span>
    <input type="range" style="--fill:${(100 * (s.value - s.min)) / Math.max(1, s.max - s.min)}%" aria-label="${label}" data-unit="${s.unit}" data-for="${escape(d.entity_id)}" data-op="${escape(op)}" step="${escape(s.step)}" min="${escape(s.min)}" max="${escape(s.max)}" value="${escape(s.value)}"></label>`;
  }
  function device(id) {
    const d = find(id);
    if (!d) throw Error('设备已移除');
    const can = !offline && !broken(d),
      [i, c] = types[d.domain] || [];
    const modelKey = data.layout?.bindings.find(b => b.entity_id === id)?.model || d.product?.key;
    const product = catalogue.products.get(modelKey);
    const direct = d.capabilities.filter(a => !a.startsWith('set_'));
    dialog(
      d.name,
      `<div class="stack">
    <div class="row">${symbol(i, c)}<div class="grow"><h3>${escape(deviceState(d))}</h3><p class="small">${escape(d.entity_id)}</p>
    ${d.domain === 'climate' && !broken(d) && d.attributes.current_temperature != null ? `<p class="small">当前室温 ${escape(d.attributes.current_temperature)}°</p>` : ''}
    ${data.read_only && d.supported?.length ? `<p class="small">设备支持 · ${escape(d.supported.map(op => operation(d, op)).join('、'))}</p>` : ''}
    ${d.domain === 'light' && !broken(d) && d.attributes.color_temp_kelvin != null && data.read_only ? `<p class="small">色温 ${escape(d.attributes.color_temp_kelvin)} K</p>` : ''}
    ${d.last_updated ? `<p class="small">状态更新 ${escape(new Date(d.last_updated).toLocaleString('zh-CN'))}</p>` : ''}</div></div>
    ${can && direct.length ? `<div class="row wrap">${direct.map(a => button(d.domain === 'scene' ? '执行场景' : operation(d, a), 'direct:' + a, 'neutral grow')).join('')}</div>` : ''}
    ${
      can
        ? d.capabilities
            .filter(a => a.startsWith('set_'))
            .map(a => slider(d, a) + button('应用' + operation(d, a), 'range:' + a, 'primary'))
            .join('')
        : ''
    }
    ${product ? button(escape(product.brand + ' · ' + product.model) + ' ↗', 'model:' + modelKey, 'neutral full') : ''}
    ${
      owner()
        ? `<label><span>所在房间</span><input id="room" maxlength="24" value="${escape(d.room)}"></label>
    ${button('保存房间', 'saveRoom', 'neutral full', offline ? 'disabled' : '')}`
        : `<small>所在房间 · ${escape(d.room)}</small>`
    }
    </div>`,
    );
    $('#sheet').dataset.device = id;
  }

  function sceneList() {
    if (!owner()) return noDevice('家庭场景仅供管理员使用');
    return (
      `<div class="sectionTitle"><p class="sub">${link ? '每日定时由中枢执行 · ' + escape(data.timezone || '本地时区') : '体验家庭可手动执行，连接中枢后支持每日定时。'}</p>
    ${button(icon('plus') + '新建', 'create', 'link', offline || data.read_only ? 'disabled' : '')}</div>` +
      (data.scenes
        .map(
          (s, i) => `<div class="panel">
      <div class="row">${artwork.scene(s.icon) || symbol(s.icon, colors[i % colors.length])}
      <div class="grow"><h3>${escape(s.name)}</h3><small>${s.actions.length} 项操作 · ${s.time ? '每天 ' + escape(s.time) : '手动执行'}</small></div>
      ${round('pencil', 'edit:' + s.id, '编辑' + escape(s.name))}${button(icon('play') + '执行', 'run:' + s.id, 'primary', offline || data.read_only ? 'disabled' : '')}</div>
      <div class="row wrap">${s.actions.map(a => `<span class="tag">${escape(describe(a))}</span>`).join('')}</div></div>`,
        )
        .join('') || noDevice('创建场景后，可一键控制多台设备'))
    );
  }
  function sceneEditor() {
    if (data.read_only) throw Error('只读接入，暂不能编辑场景');
    const marks = [
      'house',
      'moon',
      'sun',
      'clapperboard',
      'door-open',
      'coffee',
      'book-open',
      'music-2',
      'layers-3',
    ];
    const available = data.devices.filter(known);
    dialog(
      draft.id ? '编辑场景' : '新建场景',
      `<form id="editor" class="stack">
    <label><span>场景名称</span><input name="sceneName" maxlength="32" placeholder="例如，起床" required value="${escape(draft.name)}"></label>
    <div class="row wrap">${marks.map(m => button(icon(m), 'mark:' + m, 'round ' + (draft.icon === m ? 'mint' : ''), `aria-label="图标 ${m}" aria-pressed="${draft.icon === m}"`)).join('')}</div>
    ${link ? `<label><span>每天执行时间（可留空 · 中枢时间）</span><input type="time" name="time" value="${escape(draft.time)}"></label>` : ''}
    <h3>设备动作</h3>
    <div>${
      available
        .map(d => {
          const a = draft.actions.find(a => a.entity_id === d.entity_id);
          return `<div class="detail">
        <div class="between"><label class="grow">${escape(d.name)}<br><small>${escape(d.room)}</small></label>
        <select class="grow" data-command="${escape(d.entity_id)}" aria-label="${escape(d.name)}操作"><option value="">不改变</option>
          ${d.capabilities.map(op => `<option value="${escape(op)}" ${op === a?.action ? 'selected' : ''}>${operation(d, op)}</option>`).join('')}</select></div>
        <div class="control">${a?.action?.startsWith('set_') ? slider(d, a.action, a.value) : ''}</div></div>`;
        })
        .join('') || noDevice('暂无可操作设备')
    }</div>
    ${draft.actions.some(a => !find(a.entity_id)) ? '<p class="error">部分设备已移除，保存后将忽略这些动作。</p>' : ''}
    <button type="submit" class="primary" ${offline ? 'disabled' : ''}>保存场景</button>
    ${draft.id ? button('删除场景', 'delete', 'danger', offline ? 'disabled' : '') : ''}
    </form>`,
    );
  }
  async function saveScene(form) {
    const values = new FormData(form);
    const name = values.get('sceneName').trim();
    const actions = $$('#editor select[data-command]')
      .filter(el => el.value)
      .map(el => {
        const cmd = { entity_id: el.dataset.command, action: el.value };
        const input = el.closest('.detail').querySelector('[data-op]');
        if (input) cmd.value = controlValue(input);
        return cmd;
      });
    if (!name || !actions.length) throw Error('请填写名称并选择设备动作');
    if (actions.length > 32) throw Error('单个场景最多支持 32 项操作');
    const s = { name, icon: draft.icon, time: values.get('time') || '', actions };
    if (link) {
      const existing = !!draft.id;
      await api('v1/scenes' + (existing ? '/' + draft.id : ''), s, existing ? 'PUT' : 'POST');
      await sync(true);
    } else {
      if (draft.id) Object.assign(sceneBy(draft.id), s);
      else data.scenes.push({ id: 's' + Date.now(), ...s });
      record('保存场景 · ' + name);
    }
    close();
    render();
    toast('场景已保存');
  }
  async function run(id) {
    const s = sceneBy(id);
    if (!s || offline || data.read_only) throw Error('暂时无法执行');
    let result;
    if (link) {
      result = await api('v1/scenes/' + id + '/run', {});
      await sync(true);
      if (!result.ok) {
        active = '';
        render();
        throw Error(result.message);
      }
    } else {
      s.actions.forEach(setLocal);
      record('执行场景 · ' + s.name);
    }
    active = result?.pending?.length ? '' : id;
    render();
    const message = result?.message || s.name + ' · 已执行';
    toast(message);
    return message;
  }
  function assistant() {
    const samples = [
      ...data.scenes.slice(0, 2).map(s => s.name),
      ...data.devices
        .filter(d => d.capabilities.includes('turn_off'))
        .slice(0, 2)
        .map(d => '关闭' + d.name),
    ];
    return (
      `<div class="panel stack"><div class="row">${symbol('sparkles', 'mint')}<div><h3>今天想做什么？</h3>
    <p class="sub">${data.llm ? '可使用中枢大模型，也可直接匹配本地设备与场景。' : '本地指令 · 输入场景名或设备名与操作，确认后执行。'}</p></div></div>
    <div class="row wrap">${samples.map(t => button(escape(t), 'prompt:' + t, 'tag')).join('')}</div>
    <form id="chat" class="stack"><input type="text" name="q" aria-label="指令" required maxlength="300" placeholder="例如，打开客厅主灯">
    ${data.llm ? '<label class="row"><input type="checkbox" name="llm">交给中枢大模型处理（允许控制已连接设备）</label>' : ''}
    <div class="row">${location.protocol.startsWith('http') && window.isSecureContext && (window.SpeechRecognition || window.webkitSpeechRecognition) ? round('mic', 'dictate', '语音输入') : ''}<button class="primary grow" ${offline ? 'disabled' : ''}>${icon('sparkles')}解析指令</button></div>
    </form></div>` +
      messages
        .map(m => `<div class="panel stack"><small>${escape(m.q)}</small><p>${escape(m.a)}</p></div>`)
        .join('')
    );
  }
  function parse(q, model) {
    const value = q.trim();
    if (!value) throw Error('请输入指令');
    if (model && link && data.llm) {
      preview = { q: value, llm: true };
      confirmBox(
        '交给中枢大模型？',
        value + '。中枢将向已配置的模型发送指令和设备信息，模型可直接操作已连接的电脑、音箱和家电。',
        'confirm',
      );
      return;
    }
    const scenes = data.scenes.filter(s => s.name === value.replace(/^(执行|启动|切换到)/, ''));
    if (scenes.length > 1) throw Error('多个场景同名，请在场景页选择');
    const s = scenes[0];
    if (s) {
      preview = { q: value, id: s.id };
      confirmBox(s.name, s.actions.map(describe).join('，'), 'confirm');
      return;
    }
    const matched = data.devices.filter(d => value.includes(d.name) && known(d));
    const d = matched[0];
    const simple = value.replace(/^(帮我|请)/, '');
    const command = simple.replace(d?.name || '', '');
    const number = command.match(/-?\d+(?:\.\d+)?/);
    const set = {
      light: /色温|[kK]/.test(command) ? 'set_color_temp' : 'set_brightness',
      climate: 'set_temperature',
      cover: 'set_position',
    }[d?.domain];
    const mode =
      d?.domain === 'climate' &&
      Object.keys(modes).find(
        m =>
          m !== 'off' &&
          command.replace(/^(切换到|切换为|调到|设为|开启|打开)?/, '').replace(/模式$/, '') === modes[m],
      );
    let op = '';
    if (matched.length === 1 && !/(不要|别|不|然后|同时|再|并|和|及|、|，|分钟|小时)/.test(value)) {
      if (mode) op = 'set_hvac_mode';
      else if (
        number &&
        set &&
        /^(?:把)?(?:亮度|色温|温度|开合度|高度)?(?:调到|调至|设为|设置为|设置|到)?-?\d+(?:\.\d+)?(?:%|度|°|°C|℃|[kK])?$/.test(
          command,
        )
      )
        op = set;
      else if (
        /^(关闭|关掉|关)$/.test(command) ||
        (d.domain === 'cover' && command === (d.attributes.device_class === 'drying_rack' ? '下降' : '合拢'))
      )
        op = d.domain === 'cover' ? 'close_cover' : 'turn_off';
      else if (
        /^(打开|开启|开)$/.test(command) ||
        (d.domain === 'cover' && command === (d.attributes.device_class === 'drying_rack' ? '上升' : '拉开'))
      )
        op = d.domain === 'cover' ? 'open_cover' : 'turn_on';
      else if (command === '停止' && d.domain === 'cover') op = 'stop_cover';
    }
    if (!op || broken(d) || !d.capabilities.includes(op))
      throw Error('请用完整设备名下达单条指令，或直接输入场景名');
    const cmd = { entity_id: d.entity_id, action: op };
    if (mode) {
      if (!d.attributes.hvac_modes.includes(mode)) throw Error('设备不支持此模式');
      cmd.value = mode;
    } else if (number && set === op) {
      cmd.value = Number(number[0]);
      const { min, max, step, value: aligned } = rangeSpec(d, set, cmd.value);
      if (cmd.value < min || cmd.value > max) throw Error('有效范围 ' + min + '–' + max);
      if (cmd.value !== aligned) throw Error('请以 ' + step + ' 为步长调整');
    }
    preview = { q: value, cmd };
    confirmBox('确认设备操作', describe(cmd), 'confirm');
  }
  async function confirmCommand() {
    const p = preview;
    preview = null;
    close();
    let a;
    if (p.llm) {
      a = (await api('chat', { message: p.q, source: 'alllink' })).reply;
      await sync(true);
    } else if (p.id) {
      a = await run(p.id);
    } else {
      a = await send(p.cmd);
    }
    messages.unshift({ q: p.q, a });
    messages = messages.slice(0, 15);
    render();
  }
  function historyPage() {
    return (
      `<p class="sub roomier">最近 100 条家庭操作</p><div class="panel roomier">` +
      (data.events
        .map(
          e =>
            `<div class="row">${e.ok == null ? symbol('clock', 'gold') : symbol(e.ok ? 'check' : 'circle-alert', e.ok ? 'mint' : 'coral')}<div class="grow">${escape(e.message)}<div class="small">${escape(new Date(e.at).toLocaleString('zh-CN'))}</div></div></div>`,
        )
        .join('') || noDevice('操作设备或执行场景后，记录会显示在这里')) +
      '</div>'
    );
  }
  function integrationPanel() {
    if (!link || offline || data.mode !== 'real') return '';
    const down = data.devices.filter(broken).length;
    const control = data.devices.filter(d => !broken(d) && known(d)).length;
    const missing = data.missing || [];
    const label = data.read_only ? '只读接入' : '允许控制';
    return `<div class="sectionTitle"><h2>设备接入检查</h2>${button(icon('refresh-cw') + '重新读取', 'refresh', 'link')}</div>
    <div class="panel stack">
    <div class="row">${symbol('radio', 'blue')}<div class="grow"><h3>Home Assistant · ${label}</h3>
      <p class="sub">已识别 ${data.devices.length} · 可操作 ${control} · 离线 ${down}</p></div></div>
    ${data.read_only ? '<p class="sub">可在原厂应用操作，再点「重新读取」核对变化。开放控制前请在中枢核对设备清单。</p>' : ''}
    ${missing.length ? `<p class="error">未识别 · ${escape(missing.join('、'))}</p>` : ''}
    ${data.devices.map(d => `<div class="row"><div class="grow"><h3>${escape(d.name)}</h3><small>${escape(d.entity_id)}</small></div>${button(escape(deviceState(d)) + icon('chevron-down'), 'device:' + d.entity_id, 'link')}</div>`).join('')}
    </div>`;
  }
  function settingsPage() {
    const androidScan = typeof window.AllLinkChrome?.openScanLibrary === 'function';
    const name = !link
      ? '本机体验家庭'
      : offline
        ? '连接中断'
        : data.mode === 'real'
          ? '家庭中枢'
          : '模拟中枢';
    return `<div class="panel">
    <div class="row">${symbol('router')}<div class="grow"><h3>${name}</h3><div class="sub">${link ? escape(link.url) : '模拟数据仅保存在当前设备，不会控制真实家电。'}</div></div>
    ${button(link ? '重新配对' : '连接中枢', 'connect', 'primary')}</div>
    ${link ? `<div class="row">${button('刷新', 'refresh', 'neutral grow')}${button('断开连接', 'disconnect', 'neutral grow')}</div>` : ''}
    </div>
    ${link && data?.role === 'owner' ? button('家庭成员与扫码配对', 'members', 'primary full') : ''}
    ${link && data && !owner() ? `<p class="sub">成员权限 · ${data.read_only ? '仅查看' : '可控制授权设备'}</p>` : ''}
    ${integrationPanel()}
    ${
      androidScan || window.webkit?.messageHandlers?.allLinkScan
        ? `
    <div class="sectionTitle"><h2>家庭空间</h2></div>
    <div class="panel">
      <div class="row wrap">${symbol('scan-line', 'blue')}
        <div class="grow"><h3>扫描我的家</h3><p class="sub">${androidScan ? '用相机对准墙角，生成户型、标记门窗并拍照。' : '用激光雷达采集户型与照片，在本机管理和导出项目。'}</p></div>
        ${button('扫描与导出', 'roomScan', 'primary')}
      </div>
    </div>`
        : ''
    }
    ${
      link && !offline && owner()
        ? `<div class="sectionTitle"><h2>音箱和电脑</h2>${button(icon('refresh-cw') + '查找设备', 'scan', 'link')}</div>
    <div class="panel stack"><p class="sub">这些操作通过中枢控制真实设备，即使家电处于模拟模式。</p>
    ${pods.map((p, i) => `<div class="row">${symbol('speaker', 'blue')}<div class="grow"><h3>${escape(p.name)}</h3><small>${escape(p.model)}</small></div>${button('控制', 'pod:' + i)}</div>`).join('')}
    ${computers.map((p, i) => `<div class="row">${symbol('monitor', 'purple')}<div class="grow"><h3>${escape(p.name)}</h3><small>${escape(p.os_type)}</small></div>${button('控制', 'pc:' + i)}</div>`).join('')}
    </div>`
        : ''
    }
    <div class="sectionTitle"><h2>外观</h2></div>
    <div class="panel"><div class="row wrap">
      ${symbol(isDark() ? 'moon' : 'sun', 'blue')}<h3 class="grow">主题</h3>
      <div class="tabs themes" aria-label="主题">${Object.entries(themes)
        .map(([id, label]) =>
          button(
            label,
            'theme:' + id,
            id === theme ? 'selected' : '',
            'aria-pressed="' + (id === theme) + '"',
          ),
        )
        .join('')}</div>
    </div>
    <div class="row wrap">
      ${symbol('layers-3', 'purple')}<h3 class="grow">材质</h3>
      <div class="tabs finishes" aria-label="玻璃材质">${Object.entries(finishes)
        .map(([id, label]) =>
          button(
            label,
            'finish:' + id,
            id === finish ? 'selected' : '',
            'aria-pressed="' + (id === finish) + '"',
          ),
        )
        .join('')}</div>
    </div></div>
    <div class="sectionTitle"><h2>关于 AllLink</h2></div>
    <div class="panel stack"><div class="between"><h3>AllLink</h3><small>v0.1.12 · Liquid Glass</small></div>
    <p class="sub">体验家庭演示客厅、卧室与书房。连接中枢后，以 Home Assistant 实际提供的设备能力为准。定时任务需要中枢保持运行。</p>
    ${link ? '' : button('恢复初始体验家庭', 'reset', 'neutral')}
    </div>`;
  }
  function render() {
    const previous = glassUI.snapshot();
    $('#nav').innerHTML = Object.entries(pages)
      .map(([id, [name, i]]) =>
        button(icon(i) + name, 'go:' + id, '', id === page ? 'aria-current="page"' : ''),
      )
      .join('');
    const status = !link
      ? '体验家庭'
      : offline
        ? '连接中断'
        : data.mode === 'mock'
          ? '模拟中枢'
          : data.read_only
            ? '只读接入'
            : '中枢在线';
    document.body.dataset.page = page;
    const landing = page === 'home' && (!offline || space.visible());
    document.body.classList.toggle('landing', landing);
    const household = button(
      icon('house') + escape(status) + icon('chevron-down'),
      'connect',
      'chip ' + (offline ? 'bad' : ''),
    );
    $('#tools').innerHTML =
      household + (landing ? round('sparkles', 'go:assistant', '问问管家') : '') + themeButton();
    const fail =
      offline && page !== 'settings'
        ? `<div class="panel error stack"><h3>中枢未连接</h3><p>${escape(lastError || '正在尝试连接…')}</p><div class="row">${button('重试', 'refresh', 'primary')}${button('连接设置', 'connect')}</div></div>`
        : '';
    const target = { home, scenes: sceneList, activity: historyPage, assistant, settings: settingsPage }[
      page
    ];
    const heading = landing ? '' : '<h1>' + pages[page][0] + '</h1>';
    space.detach();
    const localPlan = fail && page === 'home' ? space.html('') : '';
    $('#view').innerHTML = heading + localPlan + (fail || (data || page === 'settings' ? target() : ''));
    paintRoom();
    space.attach();
    glassUI.settle(previous);
    syncChrome();
    optics.layout();
  }
  async function scan() {
    const results = await Promise.allSettled([api('computers'), api('homepod/discover')]);
    computers = results[0].value?.devices || [];
    pods = results[1].value?.devices || [];
    render();
    toast(
      results.some(r => r.status === 'rejected')
        ? '部分设备扫描失败'
        : '找到 ' + (pods.length + computers.length) + ' 台设备',
    );
  }
  const pcOps = {
    lock_screen: '锁屏',
    mute: '静音',
    unmute: '取消静音',
    shutdown_timer: '30 分钟后关机',
    cancel_shutdown: '取消定时关机',
  };
  function media(kind, i) {
    if (kind === 'pc') {
      const pc = computers[i];
      dialog(
        pc.name,
        `<div class="stack">${Object.entries(pcOps)
          .map(([op, label]) => button(label, 'pcAsk:' + i + ':' + op))
          .join('')}</div>`,
      );
    } else {
      dialog(
        pods[i].name,
        `<div class="stack">${button('播放 / 暂停', 'hp:' + i + ':toggle')}
    <label><span>音量 0–100</span><input type="number" value="30" min="0" max="100" id="volume"></label>${button('应用音量', 'hp:' + i + ':volume')}
    <input type="text" maxlength="500" id="speak" placeholder="输入要播报的文字" aria-label="播报内容"><small>语音合成会把文本发送至 Edge TTS 服务。</small>${button('语音播报', 'hp:' + i + ':tts', 'primary')}</div>`,
      );
    }
  }
  async function execute(action) {
    const [op, ...args] = action.split(':'),
      arg = args.join(':'),
      [idx, sub] = args;
    const id = $('#sheet').dataset.device;
    switch (op) {
      case 'members':
        return panel.show();
      case 'grant':
        return panel.edit(arg);
      case 'revoke':
      case 'revokeNow':
        return panel.revoke(arg, op === 'revokeNow');
      case 'catalog':
        dialog(
          '设备模型库',
          `<div class="stack"><p class="sub">共 ${catalogue.products.size} 款 · 选择模型查看参数和三维外观。演示状态与厂商实际接入能力可能不同。</p>${catalogue.grid(button, escape)}</div>`,
        );
        catalogue.render($('#sheet'));
        break;
      case 'model': {
        const p = catalogue.products.get(arg);
        const d = data?.devices.find(
          d =>
            d.product?.key === arg ||
            data.layout?.bindings.some(b => b.entity_id === d.entity_id && b.model === arg),
        );
        dialog(
          p.category,
          catalogue.detail(p, escape) +
            `<div class="row wrap">${button('全部模型', 'catalog', 'neutral grow')}${d ? button('查看设备', 'device:' + d.entity_id, 'primary grow') : ''}</div>`,
        );
        catalogue.render($('#sheet'));
        break;
      }
      case 'space':
        await space.action(arg);
        break;
      case 'roomScan':
        if (typeof window.AllLinkChrome?.openScanLibrary === 'function')
          window.AllLinkChrome.openScanLibrary();
        else window.webkit?.messageHandlers?.allLinkScan?.postMessage('open');
        break;
      case 'close':
        close();
        break;
      case 'finish':
        finish = arg === 'frosted' ? 'frosted' : 'liquid';
        write('finish', finish);
        optics.configure(finish, isDark());
        render();
        break;
      case 'theme':
        theme = arg === 'toggle' ? (isDark() ? 'light' : 'dark') : arg;
        write('appearance', theme);
        applyTheme();
        if (page === 'settings') render();
        break;
      case 'go':
        page = arg;
        render();
        window.scrollTo(0, 0);
        break;
      case 'connect':
        connection();
        break;
      case 'disconnect':
        ++serial;
        link = null;
        watch(null);
        offline = false;
        write('link', null);
        data = localHome();
        resetPage();
        break;
      case 'refresh':
        await sync();
        break;
      case 'filter':
        room = arg;
        render();
        $('.tabs .selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        break;
      case 'device':
        device(arg);
        break;
      case 'toggle':
        await send({ entity_id: arg, action: toggleAction(find(arg)) });
        break;
      case 'direct':
      case 'range': {
        const cmd = { entity_id: id, action: arg };
        if (op === 'range') cmd.value = controlValue($('#sheet [data-op="' + arg + '"]'));
        await send(cmd);
        close();
        break;
      }
      case 'saveRoom': {
        const next = $('#room').value.trim() || '未分配';
        if (link) {
          await api('v1/room', { entity_id: id, room: next }, 'PUT');
          await sync(true);
        } else {
          if (data.layout && find(id).room !== next)
            data.layout = { ...data.layout, bindings: data.layout.bindings.filter(b => b.entity_id !== id) };
          find(id).room = next;
          record(find(id).name + ' · 移至' + next);
        }
        room = '';
        close();
        render();
        toast('房间已保存');
        break;
      }
      case 'run':
        await run(arg);
        break;
      case 'create':
        draft = { name: '', icon: 'layers-3', time: '', actions: [] };
        sceneEditor();
        break;
      case 'edit':
        draft = copy(sceneBy(arg));
        sceneEditor();
        break;
      case 'mark':
        draft.icon = arg;
        $$('#editor [aria-pressed]').forEach(b => {
          const on = b.dataset.do === action;
          b.setAttribute('aria-pressed', String(on));
          b.classList.toggle('mint', on);
        });
        break;
      case 'delete':
        confirmBox('删除场景？', draft.name + ' 及其每日定时将被移除。', 'remove', '确认删除');
        break;
      case 'remove':
        if (link) {
          await api('v1/scenes/' + draft.id, null, 'DELETE');
          await sync(true);
        } else {
          data.scenes = data.scenes.filter(s => s.id !== draft.id);
          record('删除场景 · ' + draft.name);
        }
        close();
        render();
        break;
      case 'reset':
        confirmBox('恢复初始状态？', '体验设备、房间、场景和本地操作记录将重置。', 'resetNow', '恢复');
        break;
      case 'resetNow':
        data = fresh();
        write('demo', data);
        resetPage();
        break;
      case 'prompt':
        $('#chat input').value = arg;
        parse(arg, false);
        break;
      case 'confirm':
        await confirmCommand();
        break;
      case 'dictate': {
        const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
        const rec = new Speech();
        rec.lang = 'zh-CN';
        rec.onresult = e => {
          if ($('#chat input')) $('#chat input').value = e.results[0][0].transcript;
        };
        rec.onerror = () => toast('语音不可用，请使用输入法语音输入', true);
        rec.start();
        toast('请说出指令');
        break;
      }
      case 'scan':
        toast('正在扫描中枢所在网络');
        await scan();
        break;
      case 'pod':
      case 'pc':
        media(op, idx);
        break;
      case 'pcAsk':
        confirmBox('确认控制真实电脑', computers[idx].name + ' · ' + pcOps[sub], 'pcNow:' + arg);
        break;
      case 'pcNow': {
        const result = await api('computers/command', {
          target_device: computers[idx].device_id,
          action: sub,
          minutes: 30,
        });
        toast(result.message, !result.ok);
        close();
        break;
      }
      case 'hp': {
        const payload = { device_name: pods[idx].name };
        if (sub === 'volume') payload.level = Number($('#volume').value);
        if (sub === 'tts') payload.text = $('#speak').value.trim();
        if (sub === 'toggle') payload.action = 'toggle';
        const result = await api('homepod/' + (sub === 'toggle' ? 'playback' : sub), payload);
        toast(result.message, !result.ok);
        break;
      }
    }
  }
  async function guard(work) {
    if (busy) return;
    busy = true;
    serial++;
    document.body.setAttribute('aria-busy', 'true');
    try {
      await work();
    } catch (e) {
      toast(e.message, true);
    } finally {
      busy = false;
      document.body.removeAttribute('aria-busy');
    }
  }
  document.addEventListener('click', e => {
    if (e.target === $('#overlay') && !busy) {
      close();
      return;
    }
    const b = e.target.closest('[data-do]');
    if (b) guard(() => execute(b.dataset.do));
  });
  document.addEventListener('keydown', e => {
    if ($('#overlay').hidden) return;
    if (e.key === 'Escape' && !busy) close();
    if (e.key === 'Tab') {
      const focusable = $$('#sheet button:not(:disabled), #sheet input, #sheet select');
      const first = focusable[0],
        last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        last.focus();
        e.preventDefault();
      } else if (!e.shiftKey && document.activeElement === last) {
        first.focus();
        e.preventDefault();
      }
    }
  });
  document.addEventListener('input', e => {
    if (e.target.type === 'range') {
      glassUI.fill(e.target);
      e.target.closest('label').querySelector('output').textContent = e.target.value + e.target.dataset.unit;
    }
  });
  document.addEventListener('change', e => {
    if (e.target.dataset.command) {
      const el = e.target;
      el.closest('.detail').querySelector('.control').innerHTML = el.value.startsWith('set_')
        ? slider(find(el.dataset.command), el.value)
        : '';
    }
  });
  document.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    if (f.id === 'grant') guard(() => panel.save(f));
    if (f.id === 'join') guard(() => join(f));
    if (f.id === 'pair') guard(() => pair(f));
    if (f.id === 'editor') guard(() => saveScene(f));
    if (f.id === 'chat') guard(() => parse(f.elements.q.value, f.elements.llm?.checked));
  });
  window.allLinkBack = () => {
    if (!$('#overlay').hidden) {
      if (!busy) close();
      return true;
    }
    if (space.back()) return true;
    if (page !== 'home') {
      page = 'home';
      render();
      return true;
    }
    return false;
  };
  window.allLinkSelect = i => {
    if (busy || !$('#overlay').hidden) return syncChrome();
    const id = Object.keys(pages)[i];
    if (id) guard(() => execute('go:' + id));
  };
  window.syncAllLinkChrome = syncChrome;
  if (window.AllLinkChrome) {
    glassUI.narrow.addEventListener('change', syncChrome);
  }
  systemDark.addEventListener('change', () => {
    if (theme === 'system') {
      applyTheme();
      if (page === 'settings' && $('#overlay').hidden) render();
    }
  });
  applyTheme();
  render();
  let scheduled,
    updating = false,
    dirty = false;
  function invalidate() {
    if (updating) {
      dirty = true;
      return;
    }
    if (scheduled) return;
    scheduled = setTimeout(async () => {
      if (!link || document.hidden || $('#join') || $('#pair')) {
        scheduled = null;
        return;
      }
      if (busy) {
        scheduled = null;
        return invalidate();
      }
      const before = serial;
      scheduled = null;
      updating = true;
      await sync(true);
      updating = false;
      if (link && (dirty || serial !== before + 1)) invalidate();
      dirty = false;
    }, 180);
  }
  const watch = liveUpdates(invalidate);
  const invitation = hostedByHub && /^#pair=([a-zA-Z0-9_-]{32})$/.exec(location.hash);
  if (invitation) {
    history.replaceState(null, '', location.pathname);
    dialog(
      '加入家庭',
      `<form class="stack" id="join" data-code="${invitation[1]}">
      <p>确认连接 ${escape(location.origin)}？请确认这是你信任的家庭中枢。${link ? '将替换当前配对。' : ''}</p>
      <label class="row"><input type="checkbox" name="remember">在这台私人设备记住配对</label>
      <button class="primary">确认加入</button></form>`,
    );
  } else if (link) {
    sync(true);
    watch(link);
  }
  if (hostedByHub && location.pathname === '/' && window.isSecureContext && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => console.info('当前浏览器未启用离线缓存'));
  }
  setInterval(() => {
    refreshIfVisible();
  }, 20000);
  function refreshIfVisible() {
    if (link && !busy && !document.hidden && !$('#pair') && !$('#join') && (page !== 'assistant' || offline))
      sync(true);
  }
  document.addEventListener('visibilitychange', refreshIfVisible);
  window.addEventListener('online', refreshIfVisible);
})();
