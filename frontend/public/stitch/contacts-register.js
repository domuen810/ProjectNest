(function () {
  const get = id => document.getElementById(id);
  const pageSize = 5;
  const body = get('contacts-body');
  const count = get('contacts-count');
  const search = get('contacts-search');
  const [role, association, status] = document.querySelectorAll('main select');
  const pages = get('contacts-pages');
  const [previous, next] = pages.querySelectorAll('button');
  const [currentButton, pageButton] = get('contact-page-buttons').content.querySelectorAll('button');
  const preview = get('contact-preview');
  let contacts = [];
  let page = 1;

  function showContact(contact, badge) {
    preview.hidden = false;
    preview.querySelector('h3').textContent = 'Contact Detail Preview — ' + contact.name;
    preview.querySelector('span').replaceWith(badge.cloneNode(true));
    const fields = preview.querySelectorAll('.grid > div > div:last-child');
    fields[0].textContent = [contact.position, contact.association].filter(Boolean).join(' · ') || '—';
    fields[1].textContent = [contact.phone, contact.email].filter(Boolean).join(' · ') || '—';
  }

  function addRow(contact, index) {
    const row = get(contact.isActive ? 'contact-active' : 'contact-archived').content.querySelector('tr').cloneNode(true);
    for (const [i, field] of ['name', 'position', 'phone', 'email', 'association'].entries()) {
      row.cells[i].textContent = contact[field] || '—';
    }
    const select = () => showContact(contact, row.querySelector('span'));
    row.addEventListener('click', select);
    body.appendChild(row);
    if (index === 0) select();
  }

  function render(target) {
    const query = search.value.trim().toLocaleLowerCase();
    const matches = contacts.filter(c =>
      (!role.value || role.value === c.position) &&
      (!association.value || association.value === c.association) &&
      (!status.value || status.value === (c.isActive ? 'Active' : 'Archived')) &&
      (!query || [c.name, c.phone, c.email, c.association].some(value => value?.toLocaleLowerCase().includes(query))));
    const total = Math.ceil(matches.length / pageSize);
    page = Math.max(1, Math.min(target, total));
    const start = (page - 1) * pageSize;
    const visible = matches.slice(start, start + pageSize);
    body.replaceChildren();
    preview.hidden = !visible.length;
    visible.forEach(addRow);
    count.textContent = visible.length
      ? `Showing ${start + 1}–${start + visible.length} of ${matches.length} Saved Contacts`
      : 'Showing 0 of 0 Saved Contacts';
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
      const response = await fetch('/api/contacts');
      if (!response.ok) throw new Error('Request failed (' + response.status + ').');
      contacts = await response.json();
      for (const [select, key] of [[role, 'position'], [association, 'association']]) {
        const values = new Set(contacts.map(c => c[key]).filter(Boolean));
        for (const value of [...values].sort()) select.add(new Option(value, value));
      }
      get('contacts-heading').textContent = `Saved Contacts (${contacts.length})`;
      previous.addEventListener('click', () => render(page - 1));
      next.addEventListener('click', () => render(page + 1));
      search.addEventListener('input', () => render(1));
      for (const select of [role, association, status]) select.addEventListener('change', () => render(1));
      render(1);
    } catch (error) {
      count.textContent = 'Unable to load Saved Contacts. ' + error.message;
    }
  }
  void load();
})();
