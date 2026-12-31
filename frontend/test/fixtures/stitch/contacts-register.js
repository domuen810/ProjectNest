(function () {
  const get = id => document.getElementById(id);
  const { pageSize } = document.defaultView.ProjectNestList;
  const body = get('contacts-body');
  const count = get('contacts-count');
  const headingCount = get('contacts-heading-count');
  const search = get('contacts-search');
  const [role, association, status] = document.querySelectorAll('main select');
  const pages = get('contacts-pages');
  const [previous, next] = pages.querySelectorAll('button');
  const [currentButton, pageButton] = get('contact-page-buttons').content.querySelectorAll('button');
  const { request, actions, dialog, contactWrite } = directory;
  let contacts = [];
  let page = 1;
  let canManage = false;

  function filters() {
    for (const [select, key] of [[role, 'position'], [association, 'association']]) {
      const current = select.value;
      select.options.length = 1;
      const values = new Set(contacts.map(c => c[key]).filter(Boolean));
      for (const value of [...values].sort()) select.add(new Option(value, value));
      if (values.has(current)) select.value = current;
    }
  }

  function addRow(contact) {
    const row = get(contact.isActive ? 'contact-active' : 'contact-archived').content.querySelector('tr').cloneNode(true);
    const fields = [['name','Full Name'], ['position','Position'], ['phone','Phone'], ['email','Email']];
    for (const [i, [field]] of fields.entries()) row.cells[i].textContent = contact[field] || '—';
    const owner = (contact.brandId ? 'Brand · ' : 'Mall · ') + contact.association;
    row.cells[4].textContent = owner;
    const view = () => dialog('Contact Details', [
      ...fields.map(([key, label]) => [null, label, contact[key]]),
      [null, 'Association', owner], [null, 'Status', contact.isActive ? 'Active' : 'Inactive']
    ]);
    async function save(path, data) {
      const result = await contactWrite('/api/contacts/' + contact.id + path, 'PUT', data);
      Object.assign(contact, result);
      filters();
      render(page);
    }
    const entries = [['View Details', view]];
    if (canManage) {
      const action = contact.isActive ? 'Deactivate' : 'Activate';
      entries.push(['Edit', () => dialog('Edit Contact', [
        [null, 'Association', owner], ...fields.map(([key, label]) => [key, label, contact[key]])
      ], data => save('', { ...data, email: data.email || null }))],
      [action, () => dialog(action + ' Contact', [[null, 'Contact', contact.name], [null, 'Association', owner]],
        () => save('/status', { isActive: !contact.isActive }), action)]);
    }
    row.cells[6].replaceChildren(actions(contact.name, entries));
    row.cells[0].replaceChildren(directory.element('button', contact.name, 'text-left hover:underline'));
    row.cells[0].firstChild.onclick = view;
    body.appendChild(row);
  }

  function render(target) {
    const query = search.value.trim().toLocaleLowerCase();
    const matches = contacts.filter(c =>
      (!role.value || role.value === c.position) &&
      (!association.value || association.value === c.association) &&
      (!status.value || status.value === (c.isActive ? 'Active' : 'Inactive')) &&
      (!query || [c.name, c.phone, c.email, c.association].some(value => value?.toLocaleLowerCase().includes(query))));
    headingCount.textContent = matches.length;
    headingCount.hidden = false;
    const total = Math.ceil(matches.length / pageSize);
    page = Math.max(1, Math.min(target, total));
    const start = (page - 1) * pageSize;
    const visible = matches.slice(start, start + pageSize);
    body.replaceChildren();

    visible.forEach(addRow);
    count.textContent = `Showing ${visible.length} of ${matches.length}`;
    previous.disabled = page === 1;
    next.disabled = page >= total;
    pages.querySelectorAll('[data-page]').forEach(button => button.remove());
    for (let n = 1; n <= total; n++) {
      const button = (n === page ? currentButton : pageButton).cloneNode(true);
      button.textContent = String(n);
      button.dataset.page = String(n);
      if (n === page) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => {
        render(n);
        pages.querySelector('[aria-current]').focus({ preventScroll: true });
      });
      pages.insertBefore(button, next);
    }
  }

  async function load() {
    try {
      const [records, user] = await Promise.all([request('/api/contacts'), request('/api/identity/me')]);
      contacts = records;
      canManage = user.permissions.includes('directory.manage');
      get('add-contact').hidden = !canManage;
      filters();
      previous.addEventListener('click', () => render(page - 1));
      next.addEventListener('click', () => render(page + 1));
      search.addEventListener('input', () => render(1));
      for (const select of [role, association, status]) select.addEventListener('change', () => render(1));
      render(1);
    } catch (error) {
      headingCount.hidden = true;
      count.textContent = 'Unable to load Saved Contacts. ' + error.message;
      const retry = directory.element('button', 'Retry', 'ml-3 underline');
      retry.onclick = () => { retry.remove(); void load(); };
      count.append(retry);
    }
  }
  void load();
})();
