(function () {
  const byId = (id) => document.getElementById(id);
  const form = byId('create-project-form');
  const brand = byId('brand-select');
  const mall = byId('mall-select');
  const store = byId('store-select');
  const designer = byId('responsible-designer');
  const error = byId('project-form-error');
  const success = byId('project-form-success');
  const save = document.querySelector('button[form="create-project-form"]');
  const storeForm = byId('new-store-form');
  const storeDialog = byId('new-store-dialog');
  const contactDialog = byId('contact-dialog');
  const createStoreButton = byId('create-new-store-open');
  let stores = [];
  let ready = false;
  let dirty = false;
  let saved = false;
  let projectSubmissionPending = false;
  let storeSubmissionPending = false;

  async function request(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) {
      let message = `Request failed (${response.status}).`;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('json')) {
        const body = await response.json();
        message = Object.values(body.errors || {}).flat().join(' ') || body.detail || body.title || message;
      }
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  function setOptions(select, placeholder, items, label) {
    select.replaceChildren(new Option(placeholder, ''));
    for (const item of items) select.add(new Option(label(item), item.id));
    select.value = '';
  }

  function syncStores(selectedId) {
    const matched = stores.filter((item) => item.brandId === brand.value && item.mallId === mall.value);
    setOptions(store, 'Select a matching Store', matched, (item) =>
      [item.storeCode || 'Incomplete Store Code', item.shopNumber || 'Incomplete Shop Number'].join(' — '));
    const canChoose = ready && Boolean(brand.value && mall.value);
    store.disabled = !canChoose;
    createStoreButton.disabled = !canChoose;
    if (selectedId) store.value = selectedId;
    syncShopNumber();
    byId('store-match-message').textContent = !canChoose
      ? 'Choose a Brand and Mall to see matching Stores.'
      : matched.length ? 'Showing Stores that match the selected Brand and Mall.'
        : 'No existing Store matches this Brand and Mall. Create a new Store to continue.';
    byId('new-store-success').classList.add('hidden');
  }

  function syncShopNumber() {
    const selected = stores.find((item) => item.id === store.value);
    byId('shop-number').value = selected?.shopNumber || '';
  }

  function updateConditions() {
    const permanent = form.elements.project_category.value === 'Permanent Counter';
    const wall = byId('counter-type').value === 'Wall Counter';
    const existing = form.elements.has_existing_counter.value === 'Yes';
    byId('category-dependent-section').style.display = permanent ? '' : 'none';
    byId('integrated-beauty-room').disabled = !permanent || !wall;
    byId('conditional-notes').disabled = !permanent || !byId('temp-counter-required').checked;
    for (const id of ['existing-counter-relation-field', 'existing-counter-removal-field', 'existing-counter-note-field']) {
      byId(id).style.display = existing ? '' : 'none';
    }
    byId('existing-counter-relation').disabled = !existing;
    byId('requires-removal').disabled = !existing;
    byId('existing-counter-note').disabled = !existing || !byId('requires-removal').checked;
  }

  function updateAllocation() {
    const first = byId('brand-pct').value;
    const second = byId('mall-pct').value;
    const sum = Number(first) + Number(second);
    byId('cost-sum-indicator').textContent = first !== '' && second !== '' ? `Total: ${sum}%` : 'Total: —';
    const valid = first !== '' && second !== '' && Number(first) >= 0 && Number(first) <= 100 &&
      Number(second) >= 0 && Number(second) <= 100 && Math.abs(sum - 100) < 1e-9;
    byId('cost-validation-msg').classList.toggle('hidden', valid);
    byId('cost-validation-msg').querySelector('span:last-child').textContent =
      'Brand and Mall shares must each be between 0 and 100 and total 100%.';
    return valid;
  }

  const text = (id) => byId(id).value.trim() || null;
  function optionalNumber(id) {
    const value = byId(id).value.trim();
    if (!value) return null;
    const result = Number(value);
    if (!Number.isFinite(result)) throw new Error('Area values must be valid numbers.');
    return result;
  }

  function projectPayload() {
    const permanent = form.elements.project_category.value === 'Permanent Counter';
    const existing = form.elements.has_existing_counter.value === 'Yes';
    const types = ['Full Island', 'Half Island', 'Combined Counter', 'Wall Counter'];
    const counterType = types.indexOf(byId('counter-type').value);
    const openingDate = text('opening-date');
    const parsedDate = openingDate && /^\d{4}-\d{2}-\d{2}$/.test(openingDate)
      ? new Date(`${openingDate}T00:00:00Z`) : null;
    if (!brand.value || !mall.value || !store.value) throw new Error('Select a Brand, Mall and Store.');
    const selectedStore = stores.find((item) => item.id === store.value);
    if (!selectedStore || !selectedStore.storeCode || !selectedStore.shopNumber || selectedStore.storeType == null) {
      throw new Error('Complete the Store Code, Shop Number and Store Type before creating a Project.');
    }
    if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== openingDate) {
      throw new Error('Enter a valid opening date in YYYY-MM-DD format.');
    }
    if (!updateAllocation()) throw new Error('Correct the cost allocation before saving.');
    if (permanent && counterType < 0) throw new Error('Select a counter type.');
    if (existing && byId('existing-counter-relation').value === '') {
      throw new Error('Select the existing counter location relation.');
    }
    return {
      storeId: store.value,
      projectNature: form.elements.project_nature.value === 'New' ? 0 : 1,
      projectCategory: permanent ? 0 : 1,
      openingDate,
      brandPaymentPercentage: Number(byId('brand-pct').value),
      mallPaymentPercentage: Number(byId('mall-pct').value),
      counterType: permanent ? counterType : null,
      hasIntegratedBeautyRoom: permanent && counterType === 3 ? byId('integrated-beauty-room').checked : null,
      requiresTemporaryCounter: permanent && byId('temp-counter-required').checked,
      temporaryCounterNotes: permanent && byId('temp-counter-required').checked ? text('conditional-notes') : null,
      hasExistingCounter: existing,
      existingCounterLocationRelation: existing ? Number(byId('existing-counter-relation').value) : null,
      requiresExistingCounterRemoval: existing && byId('requires-removal').checked,
      existingCounterRemovalReason: existing && byId('requires-removal').checked ? text('existing-counter-note') : null,
      initialArea: optionalNumber('initial-area'),
      measuredArea: optionalNumber('measured-area'),
      floor: text('floor-input'),
      initialRequirements: text('initial-requirements'),
      responsibleDesignerId: designer.value || null,
      brandContactName: text('brand-contact-name'),
      brandContactPosition: text('brand-contact-position'),
      brandContactPhone: text('brand-contact-phone'),
      brandContactEmail: text('brand-contact-email'),
      mallContactName: text('mall-contact-name'),
      mallContactPosition: text('mall-contact-position'),
      mallContactPhone: text('mall-contact-phone'),
      mallContactEmail: text('mall-contact-email')
    };
  }

  brand.addEventListener('change', () => syncStores());
  mall.addEventListener('change', () => syncStores());
  store.addEventListener('change', syncShopNumber);
  form.addEventListener('input', () => { dirty = true; updateConditions(); updateAllocation(); });
  form.addEventListener('change', () => { dirty = true; updateConditions(); });
  byId('cancel-project').addEventListener('click', () => {
    if (!dirty || saved || window.confirm('Discard unsaved changes?')) window.top.location.assign('/projects');
  });
  createStoreButton.addEventListener('click', () => {
    byId('new-store-brand-context').textContent = brand.selectedOptions[0].textContent;
    byId('new-store-mall-context').textContent = mall.selectedOptions[0].textContent;
    byId('new-store-error').textContent = '';
    storeForm.reset();
    storeDialog.showModal();
  });
  byId('new-store-close').addEventListener('click', () => storeDialog.close());
  byId('new-store-cancel').addEventListener('click', () => storeDialog.close());
  storeForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (storeSubmissionPending) return;
    if (!storeForm.reportValidity()) return;
    storeSubmissionPending = true;
    const button = storeForm.querySelector('button[type="submit"]');
    button.disabled = true;
    let outcomeUnknown = false;
    byId('new-store-error').textContent = '';
    try {
      const created = await request('/api/stores', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandId: brand.value, mallId: mall.value, shopNumber: text('new-store-shop'),
          storeType: byId('new-store-type').value === 'Permanent Counter' ? 0 : 1
        })
      });
      stores.push(created);
      syncStores(created.id);
      if (store.value !== created.id) throw new Error('Store created, but it could not be selected. Reload and select it manually.');
      storeDialog.close();
      byId('new-store-success').classList.remove('hidden');
      dirty = true;
    } catch (exception) {
      if (!exception.status || exception.status === 408 || exception.status >= 500) {
        outcomeUnknown = true;
        byId('new-store-error').textContent = 'Store creation could not be confirmed. Check with an administrator before trying again.';
        return;
      }
      byId('new-store-error').textContent = exception.message;
    } finally {
      if (!outcomeUnknown) {
        storeSubmissionPending = false;
        button.disabled = false;
      }
    }
  });

  for (const button of document.querySelectorAll('[data-contact-owner]')) {
    button.addEventListener('click', async () => {
      const owner = button.dataset.contactOwner;
      const ownerId = owner === 'brand' ? brand.value : mall.value;
      byId('contact-dialog-error').textContent = '';
      byId('contact-options').replaceChildren();
      contactDialog.showModal();
      if (!ownerId) {
        byId('contact-dialog-error').textContent = `Select a ${owner === 'brand' ? 'Brand' : 'Mall'} first.`;
        return;
      }
      try {
        const contacts = await request(`/api/project-reference/contacts?${owner}Id=${encodeURIComponent(ownerId)}`);
        if (!contacts.length) byId('contact-options').textContent = 'No active Saved Contacts.';
        for (const contact of contacts) {
          const option = document.createElement('button');
          option.type = 'button';
          option.className = 'w-full rounded-lg border border-outline-variant px-3 py-2 text-left hover:bg-surface-container';
          option.textContent = [contact.name, contact.position, contact.phone].filter(Boolean).join(' — ');
          option.addEventListener('click', () => {
            for (const field of ['name', 'position', 'phone', 'email']) {
              byId(`${owner}-contact-${field}`).value = contact[field] || '';
            }
            dirty = true;
            contactDialog.close();
          });
          byId('contact-options').appendChild(option);
        }
      } catch (exception) {
        byId('contact-dialog-error').textContent = exception.message;
      }
    });
  }
  byId('contact-dialog-close').addEventListener('click', () => contactDialog.close());

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!ready || saved || projectSubmissionPending) return;
    error.textContent = '';
    success.textContent = '';
    let payload;
    try {
      payload = projectPayload();
      if (!form.reportValidity()) return;
    } catch (exception) {
      error.textContent = exception.message;
      return;
    }
    projectSubmissionPending = true;
    save.disabled = true;
    try {
      const project = await request('/api/projects', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      saved = true;
      dirty = false;
      success.textContent = `Project ${project.projectNumber} created. Opening its details…`;
      window.top.location.assign(`/projects/${encodeURIComponent(project.id)}`);
    } catch (exception) {
      if (!exception.status || exception.status === 408 || exception.status >= 500) {
        error.textContent = 'Project creation could not be confirmed. Check with an administrator before trying again.';
      } else {
        error.textContent = exception.message;
        projectSubmissionPending = false;
        save.disabled = false;
      }
    }
  });

  save.disabled = true;
  updateConditions();
  updateAllocation();
  Promise.all([
    request('/api/project-reference/brands'),
    request('/api/project-reference/malls'),
    request('/api/stores'),
    request('/api/project-reference/designers')
  ]).then(([brands, malls, loadedStores, designers]) => {
    stores = loadedStores;
    setOptions(brand, 'Select Brand', brands, (item) => item.name);
    setOptions(mall, 'Select Mall', malls, (item) => item.name);
    setOptions(designer, 'Select Designer', designers, (item) => item.name);
    designer.disabled = designers.length === 0;
    byId('designer-options-status').textContent = designers.length ? '' : 'No active users with the Designer job position are available.';
    ready = true;
    save.disabled = false;
    syncStores();
  }).catch((exception) => {
    error.textContent = `Unable to load project creation data: ${exception.message}`;
    byId('designer-options-status').textContent = 'Designer options could not be loaded.';
  });
})();
