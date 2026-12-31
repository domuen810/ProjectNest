(function () {
  const byId = (id) => document.getElementById(id);
  const form = byId('create-project-form');
  const brand = byId('brand-select');
  const mall = byId('mall-select');
  const store = byId('store-select');
  const designer = byId('responsible-designer');
  const openingDateInput = byId('opening-date');
  const error = byId('project-form-error');
  const success = byId('project-form-success');
  const save = document.querySelector('button[form="create-project-form"]');
  const storeForm = byId('new-store-form');
  const storeDialog = byId('new-store-dialog');
  const contactDialog = byId('contact-dialog');
  const createStoreButton = byId('create-new-store-open');
  const editId = new URLSearchParams(window.location?.search).get('edit');
  const editing = editId !== null;
  const storeCategories = ['Permanent Counter', 'Independent Beauty Room'];
  const counterTypes = ['Full Island', 'Half Island', 'Combined Counter', 'Wall Counter'];
  let originalProject = null;
  let stores = [];
  let ready = false;
  let dirty = false;
  let saved = false;
  let projectSubmissionPending = false;
  let storeSubmissionPending = false;
  const brandCodes = new Map();
  const mallCodes = new Map();

  async function request(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) {
      let message = `Request failed (${response.status}).`;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('json')) {
        const body = await response.json();
        message = Object.values(body.errors || {}).flat().join(' ') || body.message || body.detail || body.title || message;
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
    setOptions(store, 'Select a matching Store', matched, item => item.storeCode);
    const canChoose = ready && Boolean(brand.value && mall.value);
    store.disabled = !canChoose;
    createStoreButton.disabled = !canChoose || !brandCodes.has(brand.value) || !mallCodes.has(mall.value);
    if (selectedId) store.value = selectedId;
    syncStoreFields();
    byId('store-match-message').textContent = !canChoose
      ? 'Choose a Brand and Mall to see matching Stores.'
      : matched.length ? 'Showing Stores that match the selected Brand and Mall.'
        : 'No existing Store matches this Brand and Mall. Create a new Store to continue.';
    byId('new-store-success').classList.add('hidden');
  }

  function syncStoreFields() {
    const selected = stores.find((item) => item.id === store.value);
    byId('shop-number').value = originalProject && selected?.id === originalProject.storeId
      ? originalProject.shopNumber ?? '' : selected?.shopNumber ?? '';
    if (!editing) {
      const category = storeCategories[selected?.storeType] ?? '';
      byId('project-category-display').value = category;
      for (const option of form.elements.project_category) option.checked = option.value === category;
      updateConditions();
    }
  }

  function populateProject(project) {
    if (!project || project.id !== editId || !project.updatedAt) {
      throw new Error('The requested project could not be loaded.');
    }
    originalProject = project;
    const linkedStore = stores.find((item) => item.id === project.storeId);
    if (!linkedStore) throw new Error('The linked Store could not be loaded.');
    for (const [select, id, name] of [
      [brand, linkedStore.brandId, project.brandNameSnapshot],
      [mall, linkedStore.mallId, project.mallNameSnapshot]
    ]) {
      if (![...select.options].some(option => option.value === id)) select.add(new Option(name, id));
      select.value = id;
    }
    byId('project-number-display').textContent = project.projectNumber;
    byId('project-status-display').textContent = ['Active', 'Paused', 'Cancelled', 'Completed'][project.status] ?? '—';
    form.elements.project_nature.value = ['New', 'Renovation'][project.projectNature];
    form.elements.project_category.value = storeCategories[project.projectCategory];
    form.elements.has_existing_counter.value = project.hasExistingCounter ? 'Yes' : 'No';
    byId('counter-type').value = counterTypes[project.counterType] ?? '';
    byId('integrated-beauty-room').checked = Boolean(project.hasIntegratedBeautyRoom);
    byId('temp-counter-required').checked = project.requiresTemporaryCounter;
    byId('requires-removal').checked = project.requiresExistingCounterRemoval;
    openingDateInput.value = project.openingDate;
    byId('conditional-notes').value = project.temporaryCounterNotes ?? '';
    byId('existing-counter-relation').value = project.existingCounterLocationRelation ?? '';
    byId('existing-counter-note').value = project.existingCounterRemovalReason ?? '';
    byId('initial-area').value = project.initialArea ?? '';
    byId('measured-area').value = project.measuredArea ?? '';
    byId('floor-input').value = project.floor ?? '';
    byId('initial-requirements').value = project.initialRequirements ?? '';
    byId('brand-pct').value = project.brandPaymentPercentage;
    byId('mall-pct').value = project.mallPaymentPercentage;
    for (const owner of ['brand', 'mall']) {
      for (const field of ['Name', 'Position', 'Phone', 'Email']) {
        byId(`${owner}-contact-${field.toLowerCase()}`).value = project[`${owner}Contact${field}`] ?? '';
      }
    }
    if (project.responsibleDesignerId) {
      designer.options[0].disabled = true;
      if (![...designer.options].some((option) => option.value === project.responsibleDesignerId)) {
        designer.add(new Option('Current designer (inactive or unavailable)', project.responsibleDesignerId));
      }
      designer.value = project.responsibleDesignerId;
    }
    updateConditions();
    updateAllocation();
  }

  function updateConditions() {
    const areaChanged = originalProject !== null &&
      optionalNumber('measured-area') !== (originalProject.measuredArea ?? null);
    byId('area-change-field').hidden = !areaChanged;
    byId('area-change-reason').disabled = !areaChanged;
    byId('area-change-reason').required = areaChanged;
    const permanent = form.elements.project_category.value === 'Permanent Counter';
    const wall = byId('counter-type').value === 'Wall Counter';
    const existing = form.elements.has_existing_counter.value === 'Yes';
    const temporaryCounter = permanent && byId('temp-counter-required').checked;
    const requiresRemoval = existing && byId('requires-removal').checked;
    byId('category-dependent-section').style.display = permanent ? '' : 'none';
    byId('integrated-beauty-room-field').style.display = permanent && wall ? '' : 'none';
    byId('integrated-beauty-room').disabled = !permanent || !wall;
    byId('conditional-notes-field').style.display = temporaryCounter ? '' : 'none';
    byId('conditional-notes').disabled = !temporaryCounter;
    for (const id of ['existing-counter-relation-field', 'existing-counter-removal-field']) {
      byId(id).style.display = existing ? '' : 'none';
    }
    byId('existing-counter-note-field').style.display = requiresRemoval ? '' : 'none';
    byId('existing-counter-relation').disabled = !existing;
    byId('requires-removal').disabled = !existing;
    byId('existing-counter-note').disabled = !requiresRemoval;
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
    const existing = form.elements.has_existing_counter.value === 'Yes';
    const counterType = counterTypes.indexOf(byId('counter-type').value);
    const openingDate = text('opening-date');
    const parsedDate = openingDate && /^\d{4}-\d{2}-\d{2}$/.test(openingDate)
      ? new Date(`${openingDate}T00:00:00Z`) : null;
    if (!brand.value || !mall.value || !store.value) throw new Error('Select a Brand, Mall and Store.');
    const selectedStore = stores.find((item) => item.id === store.value);
    if (!selectedStore || selectedStore.brandId !== brand.value || selectedStore.mallId !== mall.value) {
      throw new Error('Select a Store matching the Brand and Mall.');
    }
    if (store.value !== originalProject?.storeId && (!selectedStore.storeCode || !selectedStore.shopNumber || selectedStore.storeType == null)) {
      throw new Error('Complete the Store Code, Shop Number and Store Type before saving the Project.');
    }
    const category = editing ? form.elements.project_category.value : storeCategories[selectedStore.storeType];
    const permanent = category === 'Permanent Counter';
    if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== openingDate) {
      throw new Error('Enter a valid opening date in YYYY-MM-DD format.');
    }
    if (!updateAllocation()) throw new Error('Correct the cost allocation before saving.');
    if (permanent && counterType < 0) throw new Error('Select a counter type.');
    if (existing && byId('existing-counter-relation').value === '') {
      throw new Error('Select the existing counter location relation.');
    }
    return {
      brandId: brand.value, mallId: mall.value, storeId: store.value,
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

  function bindOwner(owner, select) {
    const fields = ['name', 'position', 'phone', 'email'].map(field => byId(`${owner}-contact-${field}`));
    const drafts = new Map();
    let previousId = select.value;
    select.addEventListener('change', () => {
      if (previousId) drafts.set(previousId, fields.map(field => field.value));
      const draft = drafts.get(select.value);
      fields.forEach((field, i) => { field.value = draft?.[i] ?? ''; });
      previousId = select.value;
      syncStores();
    });
  }
  store.addEventListener('change', syncStoreFields);
  openingDateInput.addEventListener('click', () => {
    if (typeof openingDateInput.showPicker === 'function') openingDateInput.showPicker();
  });
  openingDateInput.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' || event.key === 'Escape') return;
    event.preventDefault();
    if ((event.key === 'Enter' || event.key === ' ') && typeof openingDateInput.showPicker === 'function') {
      openingDateInput.showPicker();
    }
  });
  openingDateInput.addEventListener('paste', (event) => event.preventDefault());
  openingDateInput.addEventListener('drop', (event) => event.preventDefault());
  function syncShare({ target }) {
    if (target.id !== 'brand-pct' && target.id !== 'mall-pct') return;
    const other = byId(target.id === 'brand-pct' ? 'mall-pct' : 'brand-pct');
    const share = target.valueAsNumber;
    other.value = share >= 0 && share <= 100
      ? String(Number((100 - share).toFixed(12))) : '';
    updateAllocation();
  }
  form.addEventListener('input', syncShare);
  form.addEventListener('change', syncShare);
  form.addEventListener('input', () => { dirty = true; updateConditions(); updateAllocation(); });
  form.addEventListener('change', () => { dirty = true; updateConditions(); });
  byId('cancel-project').addEventListener('click', async () => {
    if (!dirty || saved || await (window.projectNestPopup
      ? window.projectNestPopup.confirm('Discard changes?', 'Any unsaved Project changes will be lost.', 'Discard Changes')
      : window.confirm('Discard unsaved changes?'))) window.top.location.assign('/projects');
  });
  function previewStoreCode() {
    const shop = text('new-store-shop');
    byId('new-store-code').value = shop
      ? [brandCodes.get(brand.value), mallCodes.get(mall.value), shop.toUpperCase()].join('-') : '';
  }
  byId('new-store-shop').addEventListener('input', previewStoreCode);
  createStoreButton.addEventListener('click', () => {
    byId('new-store-brand-context').textContent = brand.selectedOptions[0].textContent;
    byId('new-store-mall-context').textContent = mall.selectedOptions[0].textContent;
    byId('new-store-error').textContent = '';
    storeForm.reset();
    storeDialog.showModal();
  });
  function closeStoreDialog() {
    if (!storeSubmissionPending) storeDialog.close();
  }
  byId('new-store-close').addEventListener('click', closeStoreDialog);
  byId('new-store-cancel').addEventListener('click', closeStoreDialog);
  storeDialog.addEventListener('cancel', event => {
    if (storeSubmissionPending) event.preventDefault();
  });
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
          storeType: byId('new-store-type').value === 'Permanent Counter' ? 0 : 1,
          status: Number(byId('new-store-status').value)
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
        storeSubmissionPending = false;
        createStoreButton.disabled = true;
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
        if (!contacts.length) byId('contact-options').textContent = 'No active Saved Contacts. Enter a name and details on the form to save a new contact with the Project.';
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
      updateConditions();
      payload = projectPayload();
      if (editing) {
        payload.updatedAt = originalProject.updatedAt;
        if (!byId('area-change-reason').disabled) payload.measuredAreaChangeReason = text('area-change-reason');
      }
      if (!form.reportValidity()) return;
    } catch (exception) {
      error.textContent = exception.message;
      if (editing) error.scrollIntoView?.({ block: 'center' });
      return;
    }
    projectSubmissionPending = true;
    save.disabled = true;
    try {
      const project = await request(editing ? `/api/projects/${encodeURIComponent(editId)}` : '/api/projects', {
        method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      saved = true;
      dirty = false;
      success.textContent = editing ? 'Changes saved.' : `Project ${project.projectNumber} created. Opening its details…`;
      window.top.location.assign(editing ? '/projects' : `/projects/${encodeURIComponent(project.id)}`);
    } catch (exception) {
      if (editing) {
        error.textContent = exception.message;
        error.scrollIntoView?.({ block: 'center' });
        projectSubmissionPending = false;
        save.disabled = false;
      } else if (!exception.status || exception.status === 408 || exception.status >= 500) {
        error.textContent = 'Project creation could not be confirmed. Check with an administrator before trying again.';
      } else {
        error.textContent = exception.message;
        projectSubmissionPending = false;
        save.disabled = false;
      }
    }
  });

  save.disabled = true;
  if (editing) {
    byId('project-category-locked').hidden = true;
    byId('project-category-edit').hidden = false;
    byId('project-category-edit').disabled = false;
    document.title = 'Edit Project — ProjectNest';
    byId('project-form-heading').textContent = 'Edit Project';
    byId('project-form-breadcrumb').textContent = 'Edit Project';
    byId('project-number-note').textContent = 'The Project Number stays the same.';
    byId('project-status-note').hidden = true;
    byId('project-status-display').textContent = '—';
    byId('project-number-display').textContent = '—';
    save.textContent = 'Save Changes';
    if (!editId) {
      error.textContent = 'Missing project ID.';
      return;
    }
    form.inert = true;
  }
  updateConditions();
  updateAllocation();
  Promise.all([
    request('/api/project-reference/brands'),
    request('/api/project-reference/malls'),
    request('/api/stores'),
    request('/api/project-reference/designers'),
    editing ? request(`/api/projects/${encodeURIComponent(editId)}`) : null
  ]).then(([brands, malls, loadedStores, designers, project]) => {
    for (const item of brands) brandCodes.set(item.id, item.code);
    for (const item of malls) mallCodes.set(item.id, item.code);
    stores = loadedStores.filter(item => item.id === project?.storeId ||
      (item.status !== 2 && item.storeType != null && brandCodes.has(item.brandId) && mallCodes.has(item.mallId)));
    setOptions(designer, 'Select Designer', designers, (item) => item.name);
    designer.disabled = designers.length === 0;
    byId('designer-options-status').textContent = designers.length ? '' : 'No active users with the Designer job position are available.';
    setOptions(brand, 'Select Brand', brands, (item) => item.name);
    setOptions(mall, 'Select Mall', malls, (item) => item.name);
    if (editing) {
      populateProject(project);
      form.inert = false;
    }
    bindOwner('brand', brand);
    bindOwner('mall', mall);
    ready = true;
    save.disabled = false;
    syncStores(originalProject?.storeId);
  }).catch((exception) => {
    if (editing) form.inert = false;
    error.textContent = `Unable to load project ${editing ? 'edit' : 'creation'} data: ${exception.message}`;
    byId('designer-options-status').textContent = '';
  });
})();
