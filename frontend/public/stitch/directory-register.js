(() => {
  const { pageSize, paginateRows } = document.defaultView.ProjectNestList;
  const { actions, dialog, element, fileName, request } = directory;
  const kind = document.body.dataset.directory;
  const label = kind === 'brand' ? 'Brand' : 'Mall';
  const endpoint = '/api/' + kind + 's';
  const get = id => document.getElementById(id);
  const body = get(kind + 's-tbody');
  const search = get(kind + '-search');
  const status = get(kind + '-status-filter');
  const count = get('directory-count');
  const headingCount = get('directory-heading-count');
  const [previous, next] = document.querySelectorAll('main nav button');
  const columns = [['name', label + ' Name'], ['code', label + ' Code']];
  if (kind === 'mall') columns.push(['city', 'City'], ['address', 'Address']);
  let page = 1;
  let records = [];
  let canManage = false;
  const statusText = row => row.isActive ? 'Active' : 'Inactive';

  let selectedId;
  let requestId = 0;
  async function view(id, scroll = false) {
    const version = ++requestId;
    selectedId = id;
    const panel = get('directory-details');
    panel.hidden = true;
    const url = endpoint + '/' + encodeURIComponent(id);
    try {
      const [row, resources] = await Promise.all([request(url), request(url + '/resources')]);
      if (version !== requestId) return;
      get('detail-title').textContent = label + ' Details — ' + row.name;
      for (const [key] of columns) get('detail-' + key).textContent = row[key];
      get('detail-created').textContent = new Date(row.createdAt).toLocaleString();
      get('detail-updated').textContent = new Date(row.updatedAt).toLocaleString();
      get('detail-status').textContent = statusText(row);
      get('detail-status').className = statusStyle(row);
      get('detail-edit').hidden = !canManage;
      get('detail-edit').onclick = () => edit(id).catch(error => directory.dialog('Unable to complete action', [[null, 'Details', error.message]]));
      const files = get('detail-files');
      files.replaceChildren();
      const card = 'flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant text-body-sm';
      if (kind === 'mall') files.append(element('div', row.siteAccess || 'No site access instructions.', card));
      for (const file of resources.files) {
        const link = element('a', null, card + ' hover:underline');
        link.append(fileName(file.originalFileName),
          element('span', Math.ceil(file.fileSize / 1024) + ' KB', 'shrink-0'));
        link.href = url + '/files/' + file.id;
        link.download = file.originalFileName;
        files.append(link);
      }
      if (!resources.files.length) files.append(element('p', 'No files attached.', 'text-body-sm'));
      get('detail-stores').textContent = 'Linked Stores · ' + (resources.stores.join(', ') || 'None');
      const contacts = get('detail-contacts');
      paginateRows(contacts.closest('.workspace-list-frame'), resources.contacts, visibleContacts => {
        contacts.replaceChildren();
        for (const contact of visibleContacts) {
          const tr = contacts.insertRow();
          for (const value of [contact.name + (contact.isActive ? '' : ' (inactive)'), contact.position, contact.email, contact.phone]) {
            tr.append(element('td', value || '—', 'py-3 px-4 text-body-sm'));
          }
        }
      });
      if (!resources.contacts.length) {
        const cell = contacts.insertRow().insertCell();
        cell.colSpan = 4;
        cell.className = 'py-3 px-4 text-body-sm';
        cell.textContent = 'No contacts recorded.';
      }
      panel.hidden = false;
      if (scroll) panel.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    } catch (error) {
      if (version === requestId) count.textContent = 'Unable to load details. ' + error.message;
    }
  }

  function statusStyle(row) {
    return 'inline-flex items-center px-2.5 py-0.5 rounded-lg text-label-md border ' +
      (row.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80' : 'bg-surface-variant text-on-surface-variant border-outline-variant');
  }

  async function edit(id) {
    const url = endpoint + '/' + encodeURIComponent(id);
    const row = await request(url);
    const codeLocked = kind === 'mall' && row.codeLocked;
    const fields = columns.map(([key, caption]) => [
      key === 'code' && codeLocked ? null : key, caption, row[key]
    ]);
    if (kind === 'mall') fields.push(['siteAccess', 'Site Access & Construction Hours', row.siteAccess]);
    if (codeLocked) fields.push([null, 'Code locked', 'Already referenced']);
    dialog('Edit ' + label, fields, async data => {
      await request(url, 'PUT', { code: row.code, ...data });
      await refresh();
    });
  }

  function addRow(row) {
    const tr = body.insertRow();
    tr.className = 'hover:bg-surface-container-low';
    for (const [key] of columns) {
      const cell = tr.insertCell();
      cell.className = 'py-3 px-4 text-body-md';
      cell.textContent = row[key];
    }
    const badge = element('span', statusText(row), statusStyle(row));
    const state = tr.insertCell();
    state.className = 'py-3 px-4';
    state.append(badge);
    const entries = [['View Details', () => view(row.id, true)]];
    if (canManage) {
      entries.push(['Edit', () => edit(row.id)]);
      const verb = row.isActive ? 'Deactivate' : 'Activate';
      entries.push([verb, () => dialog(verb + ' ' + label + '?', [[null, label, row.name]], async () => {
        await request(endpoint + '/' + row.id + '/status', 'PUT', { isActive: !row.isActive });
        await refresh();
      }, verb)]);
    }
    const cell = tr.insertCell();
    cell.className = 'text-right px-4';
    cell.append(actions(row.name, entries));
  }

  function render(target) {
    const query = search.value.trim().toLocaleLowerCase();
    const matches = records.filter(row =>
      (status.value === 'all' || status.value === statusText(row)) &&
      columns.some(([key]) => row[key].toLocaleLowerCase().includes(query)));
    headingCount.textContent = matches.length;
    headingCount.hidden = false;
    const total = Math.ceil(matches.length / pageSize);
    page = Math.max(1, Math.min(target, total));
    const start = (page - 1) * pageSize;
    body.replaceChildren();
    const visible = matches.slice(start, start + pageSize);
    visible.forEach(addRow);
    if (visible.length) view(visible.find(row => row.id === selectedId)?.id ?? visible[0].id);
    else {
      requestId++;
      get('directory-details').hidden = true;
    }
    previous.disabled = page <= 1;
    next.disabled = page >= total;
    previous.parentElement.hidden = total <= 1;
    get('directory-page').textContent = page + ' / ' + total;
    count.textContent = matches.length
      ? `Showing ${visible.length} of ${matches.length}`
      : 'No matching ' + label.toLowerCase() + 's.';
  }
  async function refresh() {
    try {
      records = await request(endpoint);
      render(page);
    } catch (error) {
      body.replaceChildren();
      records = [];
      requestId++;
      get('directory-details').hidden = true;
      headingCount.hidden = true;
      count.textContent = 'Unable to load ' + label.toLowerCase() + 's. ' + error.message;
    }
  }
  search.oninput = status.onchange = () => render(1);
  previous.onclick = () => render(page - 1);
  next.onclick = () => render(page + 1);
  request('/api/identity/me').then(user => {
    canManage = user.permissions.includes('directory.manage');
    get('directory-create').hidden = !canManage;
    return refresh();
  }).catch(error => { count.textContent = error.message; });
})();
