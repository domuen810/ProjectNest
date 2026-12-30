(function () {
  const get = id => document.getElementById(id);
  const clone = id => get(id).content.firstElementChild.cloneNode(true);
  const search = get('store-search');
  const [brand, mall, status, project] = ['brand','mall','status','project'].map(key => get('store-' + key));
  const headingCount = get('store-heading-count');
  const body = get('stores-body');
  const count = get('stores-count');
  const pages = get('stores-pages');
  const [previous, next] = pages.querySelectorAll('button');
  const [currentButton, pageButton] = get('store-page-buttons').content.children;
  const { pageSize, paginateRows } = document.defaultView.ProjectNestList;
  const statuses = ['Pre-Opening', 'Open', 'Closed'];
  const { actions, dialog, request } = directory;
  const types = ['Permanent Counter', 'Independent Beauty Room'];
  let canManage = false;
  let stores = [];
  let page = 1;

  function badge(text, style) {
    const span = clone('badge-' + style);
    span.textContent = text || '—';
    return span;
  }

  function projectRow(item) {
    const row = clone('linked-projects-row');
    const link = document.createElement('a');
    link.target = '_top';
    link.href = '/projects/' + encodeURIComponent(item.id);
    link.textContent = item.projectNumber;
    link.className = 'hover:underline';
    row.cells[0].append(link);
    row.cells[1].textContent = ['New', 'Renovation'][item.projectNature] ?? '—';
    row.cells[2].textContent = ['Permanent Counter', 'Independent Beauty Room'][item.projectCategory] ?? '—';
    row.cells[3].textContent = item.openingDate || '—';
    row.cells[4].replaceChildren(badge(['Active','Paused','Cancelled','Completed'][item.status],
      ['open','pre-opening','closed','closed'][item.status] || 'closed'));
    return row;
  }

  function createDetails(store, statusBadge) {
    const details = clone('store-details-row');
    details.id = 'store-details-' + store.id;
    const heading = details.querySelector('h3');
    heading.id = details.id + '-heading';
    heading.textContent = 'Store Details — ' + store.label;
    details.querySelector('section').setAttribute('aria-labelledby', heading.id);
    details.querySelector('[data-detail-brand]').textContent = store.brandName;
    details.querySelector('[data-detail-mall]').textContent = store.location;
    details.querySelector('[data-detail-status]').append(statusBadge.cloneNode(true));
    details.querySelector('[data-detail-type]').textContent = types[store.storeType] ?? '—';
    details.querySelector('h4').textContent = 'Linked Projects (' + store.projects.length + ')';
    const linked = details.querySelector('[data-linked-projects]');
    paginateRows(linked.closest('.workspace-list-frame'), store.projects, projects => {
      linked.replaceChildren(...projects.map(projectRow));
    });
    return details;
  }

  function addStore(store) {
    const row = clone('stores-row');
    const statusBadge = badge(statuses[store.status], ['pre-opening','open','closed'][store.status] || 'closed');
    const details = createDetails(store, statusBadge);
    const button = document.createElement('button');
    const icon = document.createElement('span');
    icon.className = 'material-symbols-outlined text-[18px]';
    icon.setAttribute('aria-hidden', 'true');
    button.type = 'button';
    button.className = 'store-disclosure inline-flex items-center gap-2 text-left';
    button.setAttribute('aria-controls', details.id);
    button.append(icon, store.label);

    function setExpanded(expanded) {
      details.hidden = !expanded;
      button.setAttribute('aria-expanded', String(expanded));
      icon.textContent = expanded ? 'expand_more' : 'chevron_right';
      row.classList.toggle('bg-surface-container-low/60', expanded);
    }
    setExpanded(false);
    button.addEventListener('click', () => setExpanded(details.hidden));
    row.cells[0].append(button);
    row.cells[1].textContent = store.brandName;
    row.cells[2].textContent = store.mallName;
    row.cells[3].textContent = store.shopNumber;
    row.cells[4].replaceChildren(statusBadge);

    const url = '/api/stores/' + store.id;
    const entries = [['View Details', () => {
      setExpanded(true);
      button.focus({ preventScroll: true });
    }]];
    if (canManage) addManagement(entries, store, url);
    row.cells[5].append(actions(store.storeCode, entries));
    row.addEventListener('click', event => {
      if (!event.target.closest('button, a')) setExpanded(details.hidden);
    });
    body.append(row, details);
  }

  function render(target) {
    const query = search.value.trim().toLocaleLowerCase();
    const matches = stores.filter(s =>
      (!brand.value || s.brandId === brand.value) &&
      (!mall.value || s.mallId === mall.value) &&
      (!status.value || String(s.status) === status.value) &&
      (!project.value || s.projects.some(p => p.id === project.value)) &&
      (!query || s.searchText.includes(query)));
    headingCount.textContent = matches.length;
    headingCount.hidden = false;
    const total = Math.ceil(matches.length / pageSize);
    page = Math.max(1, Math.min(total, target));
    const start = (page - 1) * pageSize;
    const visible = matches.slice(start, start + pageSize);
    body.replaceChildren();
    visible.forEach(addStore);
    count.textContent = visible.length
      ? `Showing ${visible.length} of ${matches.length}`
      : stores.length ? 'No matching stores.' : 'No stores recorded.';
    previous.disabled = page === 1;
    next.disabled = page >= total;
    pages.querySelectorAll('[data-page]').forEach(btn => btn.remove());
    for (let n = 1; n <= total; n++) {
      const btn = (page === n ? currentButton : pageButton).cloneNode(true);
      btn.textContent = String(n);
      btn.dataset.page = String(n);
      if (page === n) btn.setAttribute('aria-current', 'page');
      btn.addEventListener('click', () => {
        render(n);
        pages.querySelector('[aria-current]').focus({ preventScroll: true });
      });
      pages.insertBefore(btn, next);
    }
  }

  function options(control, entries) {
    const choices = [...new Map(entries)].sort((a, b) => a[1].localeCompare(b[1]));
    for (const [id, label] of choices) control.add(new Option(label, id));
  }

  const typeOptions = [['', 'Select Store Type'], ...types.map((name, id) => [id, name])];

  function addManagement(entries, store, url) {
    entries.push(['Edit', async () => {
      const current = await request(url);
      dialog('Edit Store', [
        [null, 'Store Code', current.storeCode], [null, 'Brand', current.brandName], [null, 'Mall', current.mallName],
        ['shopNumber', 'Shop Number', current.shopNumber],
        ['storeType', 'Store Type', current.storeType, typeOptions]
      ], async data => {
        await request(url, 'PUT', { shopNumber: data.shopNumber, storeType: Number(data.storeType) });
        await refresh();
      });
    }]);
    const verb = ['Mark as Open', 'Close Store', 'Reopen'][store.status];
    entries.push([verb, () => dialog(verb + '?', [[null, 'Store Code', store.storeCode]], async () => {
      await request(url + '/status', 'PUT', { status: store.status === 1 ? 2 : 1 });
      await refresh();
    }, verb)]);
  }

  async function createStore() {
    const [brands, malls] = await Promise.all([
      request('/api/project-reference/brands'), request('/api/project-reference/malls')
    ]);
    const options = (items, label) => [['', 'Select ' + label], ...items.map(i => [i.id, i.name + ' (' + i.code + ')'])];
    const fields = dialog('Create Store', [
      ['brandId', 'Brand', '', options(brands, 'Brand')],
      ['mallId', 'Mall', '', options(malls, 'Mall')],
      ['shopNumber', 'Shop Number', ''],
      ['storeType', 'Store Type', '', typeOptions],
      ['status', 'Status', 0, [[0, statuses[0]], [1, statuses[1]]]]
    ], async data => {
      await request('/api/stores', 'POST', { ...data, storeType: Number(data.storeType), status: Number(data.status) });
      await refresh();
    }, 'Create Store');
    const preview = directory.element('small');
    fields.shopNumber.after(preview);
    const update = () => {
      const brand = brands.find(item => item.id === fields.brandId.value);
      const mall = malls.find(item => item.id === fields.mallId.value);
      const shop = fields.shopNumber.value.trim();
      preview.textContent = brand && mall && shop ? 'Store Code · ' + [brand.code, mall.code, shop.toUpperCase()].join('-') : '';
    };
    fields.shopNumber.oninput = fields.brandId.onchange = fields.mallId.onchange = update;
  }

  async function load() {
    const [records, projects, malls, user] = await Promise.all([
      request('/api/stores'), request('/api/projects/register'), request('/api/malls'), request('/api/identity/me')
    ]);
    canManage = user.permissions.includes('directory.manage');
    get('directory-create').hidden = !canManage;
    const cities = new Map(malls.map(m => [m.id, m.city]));
    const linked = new Map(records.map(s => [s.id, []]));
    for (const p of projects) linked.get(p.storeId)?.push(p);
    stores = records.map(s => {
      const items = linked.get(s.id).sort((a,b) => a.projectNumber.localeCompare(b.projectNumber));
      const label = s.storeCode;
      const location = [s.mallName, cities.get(s.mallId)].filter(Boolean).join(' · ');
      const searchText = [label, s.shopNumber, s.brandName, location, ...items.map(p => p.projectNumber)].join(' ').toLocaleLowerCase();
      return { ...s, label, location, projects: items, searchText };
    }).sort((a,b) => a.label.localeCompare(b.label));
    const filters = [brand, mall, status, project];
    const previousValues = filters.map(control => control.value);
    filters.forEach(control => { control.options.length = 1; });
    options(brand, stores.map(s => [s.brandId, s.brandName]));
    options(mall, stores.map(s => [s.mallId, s.location]));
    statuses.forEach((name, id) => status.add(new Option(name, String(id))));
    options(project, stores.flatMap(s => s.projects.map(p => [p.id, p.projectNumber])));
    filters.forEach((control, index) => { control.value = previousValues[index]; });
    render(page);
  }
  async function refresh() {
    try { await load(); }
    catch (error) {
      stores = [];
      render(1);
      headingCount.hidden = true;
      count.textContent = 'Unable to load stores. ' + error.message;
    }
  }
  get('directory-create').onclick = () => createStore().catch(error => directory.dialog('Unable to complete action', [[null, 'Details', error.message]]));
  previous.addEventListener('click', () => render(page - 1));
  next.addEventListener('click', () => render(page + 1));
  search.addEventListener('input', () => render(1));
  for (const control of [brand, mall, status, project]) control.addEventListener('change', () => render(1));
  refresh();
})();
