(function () {
  const pageSize = 25;

  function paginateRows(frame, records, renderRows) {
    const existing = frame.nextElementSibling;
    if (existing?.matches('.workspace-table-pager')) existing.remove();
    if (records.length <= pageSize) {
      renderRows(records);
      return;
    }

    const footer = document.createElement('div');
    footer.className = 'workspace-list-footer workspace-table-pager';
    const summary = document.createElement('span');
    summary.setAttribute('role', 'status');
    const controls = document.createElement('nav');
    controls.setAttribute('aria-label', `${frame.getAttribute('aria-label') || 'Table'} pagination`);
    const previous = createArrow('Previous', 'chevron_left');
    const next = createArrow('Next', 'chevron_right');
    const lastPage = Math.ceil(records.length / pageSize);
    let page = 1;

    function createArrow(label, glyph) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', label);
      const icon = document.createElement('span');
      icon.className = 'material-symbols-outlined pagination-arrow';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = glyph;
      button.append(icon);
      return button;
    }

    function render() {
      const first = (page - 1) * pageSize;
      const visible = records.slice(first, first + pageSize);
      renderRows(visible);
      summary.textContent = `Showing ${visible.length} of ${records.length}`;
      previous.disabled = page === 1;
      next.disabled = page === lastPage;
    }

    previous.onclick = () => { page--; render(); };
    next.onclick = () => { page++; render(); };
    controls.append(previous, next);
    footer.append(summary, controls);
    frame.after(footer);
    render();
  }

  const exampleDate = new Date(2026, 8, 28, 23, 58);
  const dateFormat = { year: 'numeric', month: 'short', day: 'numeric' };
  // Widths include cell padding. Only open-ended fields absorb space beyond their preferred width.
  const columnWidths = {
    'project-id': { min: 112, preferred: 170, grow: 2 },
    'survey-id': { min: 152, preferred: 212, grow: 2 },
    'order-id': { min: 128, preferred: 184, grow: 2 },
    'store-id': { min: 128, preferred: 184, grow: 2 },
    code: { min: 80, preferred: 104, grow: 1 },
    name: { min: 100, preferred: 180, grow: 3 },
    person: { min: 90, preferred: 148, grow: 2 },
    position: { min: 108, preferred: 168, grow: 2 },
    description: { min: 120, preferred: 192, grow: 3 },
    contact: { min: 112, preferred: 168, grow: 2 },
    phone: { min: 124, samples: ['+1-888-888-8888'] },
    category: { min: 96, preferred: 136 },
    visit: { min: 116, preferred: 174 },
    revision: { min: 72, preferred: 114 },
    progress: { min: 104, preferred: 148, grow: 2 },
    status: { min: 100 },
    flag: { min: 72 },
    date: { min: 92, samples: ['8888-88-88', new Intl.DateTimeFormat(undefined, dateFormat).format(exampleDate)] },
    datetime: { min: 144, samples: [new Intl.DateTimeFormat(undefined, { ...dateFormat, hour: 'numeric', minute: '2-digit' }).format(exampleDate)] },
    actions: { min: 64 },
  };

  function observeColumns(table) {
    const view = table.ownerDocument.defaultView;
    const frame = table.closest('.workspace-list-frame');
    if (!frame || !view?.ResizeObserver) return;

    const measure = table.ownerDocument.createElement('canvas').getContext('2d');
    if (!measure) return;
    const cols = Array.from(table.querySelectorAll(':scope > colgroup > col'));
    const headers = Array.from(table.tHead?.rows[0]?.cells ?? []);
    if (!cols.length || cols.length !== headers.length) return;

    const fonts = table.ownerDocument.fonts;
    let animationFrame;
    let lastWidth;
    let limits;

    function measureLimits() {
      const bodyFont = view.getComputedStyle(table);
      return cols.map((col, index) => {
        const rule = columnWidths[col.dataset.listCol] ?? columnWidths.category;
        const header = headers[index];
        const style = view.getComputedStyle(header);
        const label = header.textContent.trim().toUpperCase();
        const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
        measure.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const headingWidth = measure.measureText(label).width + (parseFloat(style.letterSpacing) || 0) * label.length;
        measure.font = `400 13px ${bodyFont.fontFamily}`;
        const contentWidth = rule.samples ? Math.max(...rule.samples.map(sample => measure.measureText(sample).width)) + 16 : 0;
        const min = Math.max(rule.min, Math.ceil(headingWidth + padding + 2), Math.ceil(contentWidth + 2));
        return { min, preferred: Math.max(min, rule.preferred ?? min), grow: rule.grow ?? 0 };
      });
    }

    function layout() {
      const available = frame.clientWidth;
      if (!available || available === lastWidth) return;
      lastWidth = available;
      limits ??= measureLimits();
      const minimum = limits.reduce((sum, col) => sum + col.min, 0);
      table.classList.toggle('workspace-list-stacked', available < minimum);
      if (available < minimum) return;

      const deficit = limits.reduce((sum, col) => sum + col.preferred - col.min, 0);
      const needed = Math.min(available - minimum, deficit);
      const extra = available - minimum - needed;
      const growth = limits.reduce((sum, col) => sum + col.grow, 0);
      cols.forEach((col, index) => {
        const limit = limits[index];
        const preferredGrowth = deficit ? needed * (limit.preferred - limit.min) / deficit : 0;
        const extraGrowth = growth ? extra * limit.grow / growth : extra / cols.length;
        col.style.width = `${limit.min + preferredGrowth + extraGrowth}px`;
      });
    }

    function schedule() {
      if (animationFrame !== undefined) return;
      animationFrame = view.requestAnimationFrame(() => {
        animationFrame = undefined;
        layout();
      });
    }

    function fontsChanged() {
      limits = undefined;
      lastWidth = undefined;
      schedule();
    }

    const observer = new view.ResizeObserver(schedule);
    observer.observe(frame);
    fonts?.addEventListener('loadingdone', fontsChanged);
    layout();
    return () => {
      observer.disconnect();
      fonts?.removeEventListener('loadingdone', fontsChanged);
      if (animationFrame !== undefined) view.cancelAnimationFrame(animationFrame);
    };
  }

  if (document.defaultView) document.defaultView.ProjectNestList = { pageSize, observeColumns, paginateRows };

  const tables = document.querySelectorAll('table[data-list-columns]');
  if (!tables.length) return;
  let stylesheet = document.querySelector('link[href$="/workspace-actions.css"]');
  if (!stylesheet) {
    stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/stitch/workspace-actions.css';
    document.head.append(stylesheet);
  }

  const identifierKinds = new Set(['project-id', 'survey-id', 'order-id', 'store-id', 'code']);

  function fitIdentifier(cell) {
    const carrier = cell.querySelector('a, button') ?? cell;
    const existing = carrier.querySelector(':scope > .workspace-list-id');
    if (existing) return existing.title;
    const node = Array.from(carrier.childNodes).find(child => child.nodeType === 3 && child.textContent.trim());
    if (!node) return '';
    const value = node.textContent.trim();
    if (value.length <= 10) return value;
    const suffix = value.match(/[-_/]\d{1,8}$/)?.[0] ?? value.slice(-5);
    if (value.length === suffix.length) return value;
    const fitted = document.createElement('span');
    fitted.className = 'workspace-list-id';
    fitted.title = value;
    const start = document.createElement('span');
    start.textContent = value.slice(0, -suffix.length);
    const end = document.createElement('span');
    end.textContent = suffix;
    fitted.append(start, end);
    node.replaceWith(fitted);
    return value;
  }

  for (const table of tables) {
    if (table.querySelector(':scope > colgroup')) continue;
    const kinds = table.dataset.listColumns.trim().split(/\s+/);
    const columns = document.createElement('colgroup');
    for (const kind of kinds) {
      const col = document.createElement('col');
      col.dataset.listCol = kind;
      columns.append(col);
    }
    table.prepend(columns);
    table.setAttribute('role', 'table');

    const actionColumn = kinds.indexOf('actions');
    const headRow = table.tHead?.rows[0];
    table.tHead?.setAttribute('role', 'rowgroup');
    headRow?.setAttribute('role', 'row');
    if (actionColumn >= 0) headRow?.cells[actionColumn]?.classList.add('workspace-list-actions-cell');
    const headings = Array.from(headRow?.cells ?? [], head => {
      head.setAttribute('role', 'columnheader');
      head.scope = 'col';
      head.title = head.textContent.trim();
      return head.title;
    });

    function prepareRows(body) {
      for (const row of body.rows) {
        row.setAttribute('role', 'row');
        for (const [index, cell] of Array.from(row.cells).entries()) {
          cell.setAttribute('role', cell.tagName === 'TH' ? 'rowheader' : 'cell');
          if (row.cells.length !== kinds.length) continue;
          cell.dataset.listHeading = headings[index];
          const kind = kinds[index];
          if (kind === 'actions') {
            cell.classList.add('workspace-list-actions-cell');
            continue;
          }
          const content = (identifierKinds.has(kind) ? fitIdentifier(cell) : '') || cell.textContent.trim();
          if (content && cell.title !== content) cell.title = content;
        }
      }
    }

    for (const body of table.tBodies) {
      body.setAttribute('role', 'rowgroup');
      prepareRows(body);
      new MutationObserver(() => prepareRows(body)).observe(body, { childList: true, characterData: true, subtree: true });
    }
    if (stylesheet.sheet) observeColumns(table);
    else stylesheet.addEventListener('load', () => observeColumns(table), { once: true });
  }
})();
