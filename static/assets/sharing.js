function memberPanel({ api, dialog, button, escape, devices, origin }) {
  let members = [];
  async function show() {
    members = (await api('v1/members')).members;
    dialog(
      '家庭成员',
      `<div class="stack">
      <p class="sub">每台设备单独邀请。成员只能查看或操作勾选的设备，无法管理家庭或执行全屋场景。</p>
      ${members
        .map(
          (m, i) => `<div class="row"><div class="grow"><h3>${escape(m.name)}</h3>
      <small>${m.role === 'viewer' ? '只读' : '可控制'} · ${m.entities.length} 台${m.share_layout ? ' · 可见户型' : ''}</small></div>
      ${button('编辑', 'grant:' + i)}${button('撤销', 'revoke:' + i)}</div>`,
        )
        .join('')}
      ${button('邀请新成员', 'grant', 'primary')}</div>`,
    );
  }
  function edit(index) {
    const m = members[index];
    dialog(
      m ? '编辑权限' : '新成员邀请',
      `<form class="stack" id="grant" data-id="${escape(m?.id)}">
      <label>成员名称<input name="member" maxlength="32" required value="${escape(m?.name)}" placeholder="例如 家人手机"></label>
      ${m ? '' : `<label>手机可访问的中枢根地址<input name="origin" type="url" required value="${escape(origin())}"></label>`}
      <select aria-label="权限" name="role"><option value="viewer">仅查看</option>
        <option value="operator" ${m?.role === 'operator' ? 'selected' : ''}>允许控制所选设备</option></select>
      <label class="row"><input type="checkbox" name="layout" ${m?.share_layout ? 'checked' : ''}>共享全屋几何及所选设备的位置</label>
      <strong>可访问的设备</strong>
      <div class="grants">${devices()
        .filter(d => d.domain !== 'scene')
        .map(
          d =>
            `<label class="row"><input name="entity" type="checkbox" value="${escape(d.entity_id)}" ${m?.entities.includes(d.entity_id) ? 'checked' : ''}>${escape(d.name)} · ${escape(d.room)}</label>`,
        )
        .join('')}</div>
      <button class="primary">${m ? '保存权限' : '生成一次性二维码'}</button></form>`,
    );
  }
  async function save(form) {
    const values = new FormData(form),
      id = form.dataset.id;
    const body = {
      name: values.get('member').trim(),
      role: values.get('role'),
      share_layout: values.has('layout'),
      entities: values.getAll('entity'),
    };
    if (!body.name || !body.entities.length) throw Error('请填写名称并选择设备');
    if (id) {
      await api('v1/members/' + id, body, 'PUT');
      return show();
    }
    const u = new URL(values.get('origin'));
    if (
      !['http:', 'https:'].includes(u.protocol) ||
      u.username ||
      u.password ||
      u.hash ||
      u.search ||
      u.pathname !== '/'
    )
      throw Error('请使用中枢根地址');
    const { link, qr } = await api('v1/invite', { ...body, origin: u.origin });
    dialog(
      '扫描加入家庭',
      `<div class="stack"><canvas id="inviteQR" aria-label="配对码"></canvas>
      <p>用手机相机扫码，在浏览器确认加入。也可复制链接到原生客户端的连接页。</p>
      <label>一次性邀请 · 3 分钟内有效<input readonly value="${escape(link)}"></label>
      <p class="sub">${['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) ? '本机地址仅限本机使用，跨设备请填写局域网地址。' : ''}只交给受邀者，请勿公开二维码。</p>
      ${button('完成', 'close', 'primary')}</div>`,
    );
    const canvas = document.querySelector('#inviteQR');
    canvas.width = canvas.height = qr.length * 8;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#101c23';
    qr.forEach((row, y) =>
      row.forEach((on, x) => {
        if (on) ctx.fillRect(x * 8, y * 8, 8, 8);
      }),
    );
  }
  async function revoke(i, confirmed) {
    if (!confirmed)
      return dialog(
        '撤销 ' + members[i].name + ' 的权限？',
        button('确认撤销', 'revokeNow:' + i, 'primary full'),
      );
    await api('v1/members/' + members[i].id, null, 'DELETE');
    await show();
  }
  return { show, edit, save, revoke };
}

// Notification-only WebSocket, with HTTP snapshots for both resync and fallback.
function liveUpdates(onChange) {
  let socket,
    retry,
    watchdog,
    attempt = 0;
  function stop() {
    clearTimeout(retry);
    clearTimeout(watchdog);
    if (socket) {
      socket.onclose = null;
      socket.close();
      socket = null;
    }
  }
  function watch(link) {
    stop();
    if (!link) return;
    const retryLater = () => {
      retry = setTimeout(() => watch(link), Math.min(30000, 1000 * 2 ** attempt++));
    };
    try {
      const ws = (socket = new WebSocket(link.url.replace(/^http/, 'ws') + '/ws/v1/changes'));
      const arm = () => {
        clearTimeout(watchdog);
        watchdog = setTimeout(() => ws.close(), 37000);
      };
      arm();
      ws.onopen = () => {
        if (ws === socket) ws.send(JSON.stringify({ token: link.key }));
      };
      ws.onmessage = e => {
        if (ws !== socket) return;
        attempt = 0;
        arm();
        if (JSON.parse(e.data).type === 'changed') onChange();
      };
      ws.onclose = e => {
        if (ws !== socket) return;
        clearTimeout(watchdog);
        onChange();
        if (e.code !== 1008) retryLater();
      };
    } catch {
      retryLater();
    }
  }
  return watch;
}
