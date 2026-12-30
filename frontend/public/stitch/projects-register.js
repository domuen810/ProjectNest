(function () {
  const { pageSize } = document.defaultView.ProjectNestList;
  const initialBrand = new URLSearchParams(window.location.search).get('brand');
  const names = {
    status: ['Active', 'Paused', 'Cancelled', 'Completed'],
    productionStatus: { NotStarted: 'Not Started', InProgress: 'In Progress', Completed: 'Completed', Blocked: 'Blocked' },
    nature: ['New', 'Renovation'],
    category: ['Permanent Counter', 'Independent Beauty Room'],
    counter: ['Full Island', 'Half Island', 'Combined Counter', 'Wall Counter'],
  };
  const body = document.getElementById('projects-body');
  const status = document.getElementById('projects-status');
  const footer = document.getElementById('projects-footer');
  const count = document.getElementById('projects-count');
  const headingCount = document.getElementById('projects-heading-count');
  const pagination = footer.querySelector('nav');
  const filters = document.getElementById('project-filters');
  filters.hidden = true;
  filters.style.display = 'none';
  const chips = document.getElementById('active-chips-row');
  const error = document.getElementById('project-filter-error');
  const search = document.getElementById('project-search');
  const actions = document.getElementById('project-actions');
  const editLink = document.getElementById('project-edit');
  const deleteButton = document.getElementById('project-delete');
  const pendingDeletes = new Set();
  let activeAction = null;
  const controls = Object.fromEntries([
    'status', 'brand', 'mall', 'nature', 'category', 'counter-type',
    'designer', 'opening-date-from', 'opening-date-to'
  ].map((key) => [key, document.getElementById(`filter-${key}`)]));
  let projects = [];
  let currentPage = 1;
  let loaded = false;
  let showFilterChips = false;

  function enumName(value, options) {
    return options[value] ?? (value == null ? '—' : `Unknown (${value})`);
  }

  function storeName(project) {
    return [project.brandNameSnapshot, project.mallNameSnapshot, project.shopNumber].filter(Boolean).join(' — ');
  }

  function inRange(value, start, end) {
    if (!start && !end) return true;
    if (!value) return false;
    const date = value.slice(0, 10);
    return (!start || date >= start) && (!end || date <= end);
  }

  function cell(row, value) {
    const td = document.createElement('td');
    td.className = 'py-3 px-2.5 text-body-md font-body-md text-on-surface whitespace-nowrap';
    td.textContent = value || '—';
    row.appendChild(td);
    return td;
  }

  function statusBadge(row, label, colors) {
    const badge = document.createElement('span');
    badge.textContent = label;
    badge.className = 'inline-flex items-center px-2.5 py-0.5 rounded-lg text-label-md border ' +
      (colors || 'bg-surface-container text-on-surface border-outline-variant');
    cell(row, '').replaceChildren(badge);
  }

  async function responseError(response) {
    try {
      const body = await response.json();
      if (body.message || body.detail || body.title) return body.message || body.detail || body.title;
      if (body.errors) return Object.values(body.errors).flat().join(' ');
    } catch {
      // Use the HTTP status below when the response has no JSON body.
    }
    return `Request failed (${response.status}).`;
  }

  function closeActions(restoreFocus = false) {
    if (!activeAction) return;
    const { trigger } = activeAction;
    activeAction = null;
    actions.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus();
  }

  function toggleActions(trigger, project, hover = false) {
    if (activeAction?.trigger === trigger) {
      if (hover) return;
      if (activeAction.hover) {
        activeAction.hover = false;
        editLink.focus({ preventScroll: true });
      } else closeActions(true);
      return;
    }
    closeActions();
    activeAction = { trigger, project, hover };
    trigger.setAttribute('aria-expanded', 'true');
    editLink.href = `/projects/new?edit=${encodeURIComponent(project.id)}`;
    actions.hidden = false;
    // Keep the menu outside the table's horizontal scroll container.
    const rect = trigger.getBoundingClientRect();
    const left = Math.min(rect.right - actions.offsetWidth, window.innerWidth - actions.offsetWidth - 8);
    const top = rect.bottom + actions.offsetHeight + 8 <= window.innerHeight
      ? rect.bottom : rect.top - actions.offsetHeight;
    actions.style.left = `${Math.max(8, left)}px`;
    actions.style.top = `${Math.max(8, top)}px`;
    if (!hover) editLink.focus({ preventScroll: true });
  }

  actions.addEventListener('mouseleave', event => {
    if (activeAction?.hover && !activeAction.trigger.contains(event.relatedTarget)) closeActions();
  });

  function dismissOutside(event) {
    if (activeAction && !actions.contains(event.target) && !activeAction.trigger.contains(event.target)) {
      closeActions();
    }
  }

  document.addEventListener('click', dismissOutside);
  document.addEventListener('projectnest:dismiss-workspace-menus', () => closeActions());
  document.addEventListener('focusin', dismissOutside);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeActions(true);
  });
  document.addEventListener('scroll', () => closeActions(), true);
  window.addEventListener('resize', () => closeActions());
  deleteButton.addEventListener('click', () => {
    if (!activeAction) return;
    const { project } = activeAction;
    closeActions(true);
    void deleteProject(project);
  });

  async function deleteProject(project) {
    if (pendingDeletes.has(project.id)) return;
    pendingDeletes.add(project.id);
    try {
      const title = `Delete Project ${project.projectNumber}?`;
      const message = 'This cannot be undone.';
      const confirmed = window.projectNestPopup
        ? await window.projectNestPopup.confirm(title, message, 'Delete Project')
        : window.confirm(title + ' ' + message);
      if (!confirmed) return;
      const response = await fetch(`/api/projects/${encodeURIComponent(project.id)}`, { method: 'DELETE' });
      if (response.status !== 204) throw new Error(await responseError(response));
      projects = projects.filter((candidate) => candidate.id !== project.id);
      updateProjectOptions();
      render();
    } catch (exception) {
      const message = exception instanceof Error ? exception.message : 'Unable to delete this Project.';
      if (window.projectNestPopup) void window.projectNestPopup.message('Project could not be deleted', message);
      else window.alert(message);
    } finally {
      pendingDeletes.delete(project.id);
    }
  }

  function renderRow(project) {
    const row = document.createElement('tr');
    row.className = 'hover:bg-surface-container-low transition-colors duration-150';
    const url = `/projects/${encodeURIComponent(project.id)}`;
    const number = cell(row, '');
    number.classList.add('workspace-list-regular');
    const link = document.createElement('a');
    link.href = url;
    link.target = '_top';
    link.className = 'hover:underline';
    link.textContent = project.projectNumber;
    number.replaceChildren(link);
    const projectStatus = enumName(project.status, names.status);
    statusBadge(row, projectStatus, projectStatus === 'Active' && 'bg-emerald-50 text-emerald-700 border-emerald-200/80');
    cell(row, storeName(project));
    const category = cell(row, enumName(project.projectNature, names.nature));
    const categoryDetail = document.createElement('div');
    categoryDetail.className = 'text-body-sm text-on-surface-variant';
    categoryDetail.textContent = enumName(project.projectCategory, names.category);
    category.appendChild(categoryDetail);
    cell(row, enumName(project.counterType, names.counter));
    cell(row, project.openingDate);
    cell(row, project.responsibleDesignerId ? project.responsibleDesignerName || 'Name unavailable' : 'Unassigned');
    const productionStatus = cell(row, names.productionStatus[project.productionStatus] || '-');
    productionStatus.classList.add('project-production-status');
    cell(row, project.createdAt?.slice(0, 10));
    const actionCell = cell(row, '');
    actionCell.classList.add('text-center');
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'p-1.5 rounded-xl text-on-surface-variant hover:bg-surface-container';
    trigger.textContent = '⋮';
    trigger.setAttribute('aria-label', `Actions for ${project.projectNumber}`);
    trigger.setAttribute('aria-controls', actions.id);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.addEventListener('mouseenter', () => toggleActions(trigger, project, true));
    trigger.addEventListener('mouseleave', event => {
      if (activeAction?.trigger === trigger && activeAction.hover && !actions.contains(event.relatedTarget)) closeActions();
    });
    trigger.addEventListener('click', () => toggleActions(trigger, project));
    actionCell.replaceChildren(trigger);
    body.appendChild(row);
  }

  function addButton(label, page, disabled, current, arrow) {
    const button = document.createElement('button');
    button.type = 'button';
    if (arrow) {
      button.setAttribute('aria-label', label);
      const icon = document.createElement('span');
      icon.className = 'material-symbols-outlined pagination-arrow';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = arrow;
      button.append(icon);
    } else {
      button.textContent = label;
    }
    button.disabled = disabled;
    button.className = current
      ? 'px-3 py-1.5 rounded-lg text-label-md font-semibold bg-[#e4e4e7]/75 border border-[#d4d4d8]'
      : 'px-3 py-1.5 rounded-xl border border-outline-variant text-label-md hover:bg-surface-container disabled:opacity-50';
    if (current) button.setAttribute('aria-current', 'page');
    button.addEventListener('click', () => { currentPage = page; render(); });
    pagination.appendChild(button);
  }

  function renderChips() {
    chips.querySelectorAll('.filter-chip').forEach((chip) => chip.remove());
    if (!showFilterChips) return;
    const labels = {
      status: 'Status', brand: 'Brand', mall: 'Mall', nature: 'Nature',
      category: 'Category', 'counter-type': 'Counter Type', designer: 'Designer'
    };
    for (const [key, label] of Object.entries(labels)) {
      const control = controls[key];
      if (control.value === 'All') continue;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'filter-chip inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container text-on-surface text-label-md hover:bg-surface-container-high';
      chip.textContent = `${label}: ${control.selectedOptions[0].textContent} ×`;
      chip.addEventListener('click', () => { control.value = 'All'; filterChanged(); });
      chips.insertBefore(chip, document.getElementById('clear-all-filters'));
    }
  }

  const columns = [
    project => project.projectNumber,
    project => enumName(project.status, names.status),
    storeName,
    project => enumName(project.projectNature, names.nature) + ' ' + enumName(project.projectCategory, names.category),
    project => enumName(project.counterType, names.counter),
    project => project.openingDate,
    project => project.responsibleDesignerId ? project.responsibleDesignerName || 'Name unavailable' : 'Unassigned',
    project => names.productionStatus[project.productionStatus],
    project => project.createdAt,
  ];
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  let sortColumn = 0;
  let ascending = true;
  const headers = Array.from(body.closest('table').querySelectorAll('thead th')).slice(0, columns.length);
  function updateSort() {
    headers.forEach((header, index) => {
      const selected = index === sortColumn;
      if (selected) header.setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
      else header.removeAttribute('aria-sort');
      header.querySelector('span').textContent = selected ? (ascending ? ' ↑' : ' ↓') : '';
    });
  }
  headers.forEach((header, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'project-sort-button w-full text-left uppercase hover:underline';
    button.textContent = header.textContent.trim();
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    button.append(arrow);
    button.addEventListener('click', () => {
      ascending = index !== sortColumn || !ascending;
      sortColumn = index;
      currentPage = 1;
      updateSort();
      render();
    });
    header.replaceChildren(button);
  });
  updateSort();

  function render() {
    if (!loaded) return;
    const openingStart = controls['opening-date-from'].value;
    const openingEnd = controls['opening-date-to'].value;
    error.textContent = openingStart && openingEnd && openingStart > openingEnd
      ? 'Opening date end must be on or after the start date.' : '';
    const query = search.value.trim().toLocaleLowerCase();
    const matches = projects.filter((project) => {
      const nature = enumName(project.projectNature, names.nature);
      const category = enumName(project.projectCategory, names.category);
      const counter = enumName(project.counterType, names.counter);
      const projectStatus = enumName(project.status, names.status);
      const designer = project.responsibleDesignerId ? 'Assigned' : 'Unassigned';
      return (!query || [project.projectNumber, project.brandNameSnapshot, project.mallNameSnapshot, storeName(project)]
        .some((value) => value.toLocaleLowerCase().includes(query))) &&
        (controls.status.value === 'All' || controls.status.value === projectStatus) &&
        (controls.brand.value === 'All' || controls.brand.value === project.brandNameSnapshot) &&
        (controls.mall.value === 'All' || controls.mall.value === project.mallNameSnapshot) &&
        (controls.nature.value === 'All' || controls.nature.value === nature) &&
        (controls.category.value === 'All' || controls.category.value === category) &&
        (controls['counter-type'].value === 'All' || controls['counter-type'].value === counter) &&
        (controls.designer.value === 'All' || controls.designer.value === designer) &&
        inRange(project.openingDate, openingStart, openingEnd);
    });
    const value = columns[sortColumn];
    matches.sort((a, b) => {
      const left = value(a);
      const right = value(b);
      if (!left || !right) return Number(!left) - Number(!right);
      return collator.compare(left, right) * (ascending ? 1 : -1);
    });
    headingCount.textContent = matches.length;
    headingCount.hidden = false;
    const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
    currentPage = Math.min(currentPage, pageCount);
    const start = (currentPage - 1) * pageSize;
    closeActions();
    body.replaceChildren();
    const visible = matches.slice(start, start + pageSize);
    visible.forEach(renderRow);
    body.hidden = false;
    status.textContent = matches.length ? '' : projects.length
      ? 'No projects match your current filters.' : 'No projects recorded.';
    count.textContent = `Showing ${visible.length} of ${matches.length}`;
    pagination.replaceChildren();
    addButton('Previous', currentPage - 1, currentPage === 1, false, 'chevron_left');
    const pages = new Set([1, pageCount, currentPage - 1, currentPage, currentPage + 1]);
    let previous = 0;
    for (const page of [...pages].filter((value) => value >= 1 && value <= pageCount).sort((a, b) => a - b)) {
      if (page > previous + 1) {
        const ellipsis = document.createElement('span');
        ellipsis.textContent = '…';
        pagination.appendChild(ellipsis);
      }
      addButton(String(page), page, page === currentPage, page === currentPage);
      previous = page;
    }
    addButton('Next', currentPage + 1, currentPage === pageCount, false, 'chevron_right');
    renderChips();
  }

  function filterChanged() {
    if (initialBrand && loaded && window.top.location.pathname === '/projects') {
      const url = new URL(window.top.location.href);
      if (controls.brand.value === 'All') url.searchParams.delete('brand');
      else url.searchParams.set('brand', controls.brand.value);
      if (url.href !== window.top.location.href) window.top.history.replaceState(window.top.history.state, '', url);
    }
    controls['counter-type'].disabled = controls.category.value === 'Independent Beauty Room';
    if (controls['counter-type'].disabled) controls['counter-type'].value = 'All';
    updatePlaceholderTone();
    currentPage = 1;
    render();
  }

  function updatePlaceholderTone() {
    for (const control of Object.values(controls)) {
      if (control.tagName !== 'SELECT') continue;
      const isPlaceholder = control.value === 'All';
      control.classList.toggle('text-on-surface-variant', isPlaceholder);
      control.classList.toggle('text-on-surface', !isPlaceholder);
    }
  }

  updatePlaceholderTone();
  for (const control of Object.values(controls)) {
    control.addEventListener(control.tagName === 'INPUT' ? 'input' : 'change', () => {
      showFilterChips = true;
      filterChanged();
    });
  }
  search.addEventListener('input', filterChanged);
  document.getElementById('toggle-advanced-filters').addEventListener('click', (event) => {
    filters.hidden = !filters.hidden;
    filters.style.display = filters.hidden ? 'none' : '';
    event.currentTarget.setAttribute('aria-expanded', String(!filters.hidden));
  });
  document.getElementById('clear-all-filters').addEventListener('click', () => {
    showFilterChips = true;
    for (const control of Object.values(controls)) control.value = control.tagName === 'SELECT' ? 'All' : '';
    search.value = '';
    filterChanged();
  });

  function updateProjectOptions() {
    for (const key of ['brand', 'mall']) {
      const control = controls[key];
      const selected = key === 'brand' && !loaded && initialBrand ? initialBrand : control.value;
      const names = new Set(projects.map((project) => project[`${key}NameSnapshot`]));
      if (selected !== 'All') names.add(selected);
      control.replaceChildren(control.options[0]);
      for (const name of [...names].sort()) {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        control.appendChild(option);
      }
      control.value = selected;
    }
  }

  async function load() {
    try {
      const response = await fetch('/api/projects/register');
      if (!response.ok) throw new Error(`Request failed (${response.status}).`);
      const data = await response.json();
      if (!Array.isArray(data) || !data.every((project) =>
        project && typeof project.id === 'string' && typeof project.projectNumber === 'string' &&
        typeof project.storeId === 'string' && typeof project.brandNameSnapshot === 'string' &&
        typeof project.mallNameSnapshot === 'string' && typeof project.projectNature === 'number' &&
        typeof project.projectCategory === 'number' && typeof project.status === 'number' &&
        typeof project.openingDate === 'string')) {
        throw new Error('The projects API returned an invalid response.');
      }
      projects = data
        .sort((a, b) => a.projectNumber.localeCompare(b.projectNumber, undefined, { numeric: true }) || a.id.localeCompare(b.id));
      updateProjectOptions();
      showFilterChips = Boolean(initialBrand);
      loaded = true;
      footer.hidden = false;
      footer.style.display = '';
      filterChanged();
    } catch (exception) {
      status.setAttribute('role', 'alert');
      status.textContent = `Unable to load projects: ${exception.message}`;
      headingCount.hidden = true;
    }
  }
  void load();
})();
