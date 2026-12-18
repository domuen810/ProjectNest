(function () {
  const projectId = new URLSearchParams(window.location.search).get('projectId');
  if (!projectId) return;

  const header = document.getElementById('project-overview-header');
  const facts = document.getElementById('project-key-facts');
  const cards = document.getElementById('project-operational-cards');
  const timeline = document.getElementById('project-timeline');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.className = 'text-body-sm text-on-surface-variant';
  status.textContent = 'Loading project…';
  header.before(status);
  for (const section of [header, facts, cards, timeline]) section.style.display = 'none';

  function note(text) {
    const element = document.createElement('p');
    element.className = 'font-body-sm text-body-sm text-on-surface-variant';
    element.textContent = text;
    return element;
  }

  function value(value) {
    return value == null || value === '' ? '—' : String(value);
  }

  function enumValue(value, options) {
    if (typeof value === 'number') return options[value] || 'Unknown';
    return typeof value === 'string' ? value.replace(/([a-z])([A-Z])/g, '$1 $2') : '—';
  }

  function contact(project, owner) {
    return ['Name', 'Position', 'Phone', 'Email']
      .map((key) => project[`${owner}Contact${key}`])
      .filter(Boolean).join(' · ') || '—';
  }

  async function get(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Request failed (${response.status}).`);
    return response.json();
  }

  function addLiveRow(body, cells) {
    const row = document.createElement('tr');
    for (const content of cells) {
      const cell = document.createElement('td');
      cell.className = 'py-3 px-4 text-on-surface-variant whitespace-nowrap';
      cell.textContent = value(content);
      row.appendChild(cell);
    }
    body.appendChild(row);
  }

  function showTimeline(data) {
    const designer = header.querySelector('.items-start.sm\\:items-end span:last-child');
    designer.textContent = data.responsibleDesignerName || 'Unassigned';
    const cardBodies = Array.from(cards.children);
    const summaries = [
      `Live: ${data.surveyStatus} · ${data.surveyWorkOrders.length} work order(s)`,
      `Live: ${data.designStatus} · ${data.drawingRevisions.length} revision(s)`,
      `Live: ${data.productionStatus} · ${data.productionOrders.length} order(s)`,
      'Business History preview only — live history is not connected.'
    ];
    cardBodies.forEach((card, index) => {
      card.firstElementChild.appendChild(note(summaries[index]));
    });

    const body = timeline.querySelector('tbody');
    const sampleRows = Array.from(body.children);
    body.replaceChildren();
    const rows = [
      ...data.surveyWorkOrders.map((order) => ({
        time: order.createdAt, cells: ['Survey', `#${order.surveyNumber} · ${order.surveyType}`, order.status, order.createdByName, order.createdAt, '']
      })),
      ...data.drawingRevisions.map((revision) => ({
        time: revision.createdAt, cells: ['Drawing revision', revision.stage, revision.revisionNumber, '', revision.createdAt, '']
      })),
      ...data.productionOrders.map((order) => ({
        time: order.createdAt, cells: ['Production order', order.orderNumber, order.status, '', order.createdAt, '']
      })),
      ...data.productionOrders.flatMap((order) => order.workshopProgress.map((progress) => ({
        time: progress.lastChangedAt, cells: [progress.workshopName, order.orderNumber, progress.status, progress.lastChangedByName, progress.lastChangedAt, '']
      })))
    ].sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    if (!rows.length) addLiveRow(body, ['No live timeline records yet.', '', '', '', '', '']);
    for (const row of rows) addLiveRow(body, row.cells);
    const separator = document.createElement('tr');
    const label = document.createElement('td');
    label.colSpan = 6;
    label.className = 'py-3 px-4 font-medium text-on-surface-variant';
    label.textContent = 'Example preview below — not project records';
    separator.appendChild(label);
    body.append(separator, ...sampleRows);
  }

  async function load() {
    try {
      const project = await get(`/api/projects/${encodeURIComponent(projectId)}`);
      const number = project.projectNumber;
      document.querySelector('nav[aria-label="Breadcrumb"] span:last-child').textContent = number;
      header.querySelector('h2').textContent = `${number} · ${project.brandNameSnapshot} – ${project.mallNameSnapshot}`;
      const badge = header.querySelector('h2 + span');
      badge.textContent = enumValue(project.status, ['Active', 'Paused', 'Cancelled', 'Completed']);
      badge.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container text-on-surface-variant font-label-sm text-label-sm border border-outline-variant';
      header.querySelector('.items-start.sm\\:items-end span:last-child').textContent = project.responsibleDesignerId ? 'Assigned; loading name…' : 'Unassigned';
      const warnings = header.querySelectorAll('.bg-primary-fixed\\/40');
      warnings[0].style.display = project.responsibleDesignerId ? 'none' : '';
      warnings[1].style.display = 'none';
      facts.querySelector('h3 + span').textContent = 'Unavailable fields shown as —';
      const values = Array.from(facts.querySelector('.grid').children, (element) => element.lastElementChild);
      const factValues = [
        enumValue(project.projectNature, ['New', 'Renovation']),
        enumValue(project.projectCategory, ['Permanent Counter', 'Independent Beauty Room']),
        project.openingDate, project.floor, project.shopNumber,
        `${project.initialArea == null ? '—' : `${project.initialArea} m²`} / ${project.measuredArea == null ? '—' : `${project.measuredArea} m²`}`,
        enumValue(project.counterType, ['Full Island', 'Half Island', 'Combined Counter', 'Wall Counter']),
        `Brand: ${contact(project, 'brand')} | Mall: ${contact(project, 'mall')}`
      ];
      values.forEach((element, index) => { element.textContent = value(factValues[index]); });
      cards.before(note('Operational card examples below are previews, not live project records. Live summaries appear separately.'));
      const timelineNote = note('Loading live records. All currently visible rows are examples only.');
      timeline.querySelector('h3').after(timelineNote);
      for (const section of [header, facts, cards, timeline]) section.style.display = '';
      status.textContent = '';
      if (window.location.hash === '#timeline') timeline.scrollIntoView();
      try {
        const data = await get(`/api/projects/${encodeURIComponent(projectId)}/timeline`);
        showTimeline(data);
        timelineNote.textContent = 'Live records appear first; the separately marked example rows are previews.';
      } catch (exception) {
        timelineNote.textContent = 'All timeline rows below are examples only.';
        header.querySelector('.items-start.sm\\:items-end span:last-child').textContent = project.responsibleDesignerId ? 'Assigned; name unavailable' : 'Unassigned';
        timeline.querySelector('.overflow-x-auto').before(note(`Live timeline unavailable: ${exception.message} The rows below are examples only.`));
        cards.before(note(`Live operational summaries unavailable: ${exception.message}`));
      }
    } catch (exception) {
      status.setAttribute('role', 'alert');
      status.textContent = `Unable to load project: ${exception.message}`;
    }
  }

  void load();
})();
