(() => {
  const { element, fileName, request } = directory;
  const kind = document.body.dataset.directory;
  const get = id => document.getElementById(id);
  const field = name => get('create-' + kind + '-' + name);
  const form = get('create-directory');
  const submit = form.querySelector('button[type=submit]');
  const error = get('create-error');
  const contacts = get(kind + '-contacts-list');
  const template = contacts.firstElementChild.cloneNode(true);
  function prepareContact(row) {
    for (const label of row.querySelectorAll('label')) label.nextElementSibling.setAttribute('aria-label', label.textContent.trim());
    const remove = element('button', 'Remove contact', 'sm:col-span-12 text-right text-label-md hover:text-error');
    remove.type = 'button';
    remove.onclick = () => { row.remove(); get('add-contact').focus(); };
    row.append(remove);
  }
  prepareContact(contacts.firstElementChild);
  const input = get(kind + '-files-input');
  const drop = input.closest('label');
  const files = [];
  input.accept = kind === 'brand' ? '.pdf,.dwg,.xlsx,.zip' : '.pdf,.dwg,.xlsx';
  field('code').oninput = () => { field('code').value = field('code').value.toUpperCase(); };
  get('add-contact').onclick = () => {
    const row = template.cloneNode(true);
    prepareContact(row);
    contacts.append(row);
    row.querySelector('input').focus();
  };

  function renderFiles() {
    const list = get('selected-files');
    list.replaceChildren();
    files.forEach((file, index) => {
      const row = element('div', null, 'flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant');
      const remove = element('button', 'close', 'material-symbols-outlined');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove ' + file.name);
      remove.onclick = () => { files.splice(index, 1); renderFiles(); };
      row.append(fileName(file.name), element('span', Math.ceil(file.size / 1024) + ' KB', 'ml-auto shrink-0 text-body-sm'), remove);
      list.append(row);
    });
  }
  function addFiles(selected) {
    error.textContent = '';
    for (const file of selected) {
      if (!input.accept.split(',').some(ext => file.name.toLowerCase().endsWith(ext)) ||
          file.size === 0 || file.size > 50 * 1024 * 1024) {
        error.textContent = 'Check the file type and size of ' + file.name + '.';
        continue;
      }
      files.push(file);
    }
    renderFiles();
  }
  input.onchange = () => { addFiles(input.files); input.value = ''; };
  drop.ondragover = event => event.preventDefault();
  drop.ondrop = event => { event.preventDefault(); addFiles(event.dataTransfer.files); };

  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    error.textContent = '';
    try {
      const payload = { name: field('name').value.trim(), code: field('code').value.trim(), contacts: [] };
      if (kind === 'mall') {
        payload.city = field('city').value.trim();
        payload.address = field('address').value.trim();
        payload.siteAccess = field('access').value.trim();
      }
      for (const row of contacts.children) {
        const [name, position, email, phone] = [...row.querySelectorAll('input')].map(control => control.value.trim());
        if (!name && !position && !email && !phone) continue;
        if (!name) throw new Error('Enter a name for each contact.');
        payload.contacts.push({ name, position, email, phone });
      }
      const body = new FormData();
      body.append('payload', JSON.stringify(payload));
      for (const file of files) body.append('files', file);
      const token = await request('/api/directory/antiforgery');
      const result = await fetch('/api/' + kind + 's/with-resources', {
        method: 'POST', headers: { RequestVerificationToken: token.requestToken }, body
      });
      if (!result.ok) {
        const problem = await result.json().catch(() => ({}));
        throw new Error(Object.values(problem.errors || {}).flat().join(' ') ||
          problem.message || problem.detail || 'Unable to save (' + result.status + ').');
      }
      window.top.location.assign('/' + kind + 's');
    } catch (exception) {
      error.textContent = exception.message;
      submit.disabled = false;
    }
  };
  request('/api/identity/me').then(user => {
    if (!user.permissions.includes('directory.manage')) throw new Error('Directory management permission required.');
    submit.disabled = false;
  }).catch(exception => { error.textContent = exception.message; });
})();
