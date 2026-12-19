(() => {
  const { request, element, dialog } = directory;
  const get = id => document.getElementById(id);
  const main = document.querySelector('main');
  const projectId = new URLSearchParams(window.location.search).get('projectId');
  const base = '/api/projects/' + encodeURIComponent(projectId ?? '');
  const status = element('p', 'Loading project…', 'p-6 text-body-sm');
  status.setAttribute('role', 'status');
  main.before(status);
  if (!projectId) {
    status.textContent = 'Select a project from the ';
    const projects = element('a', 'Projects register', 'underline');
    projects.href = '/projects';
    projects.target = '_top';
    status.append(projects, '.');
    return;
  }
  const header = get('project-overview-header');
  const facts = get('project-key-facts');
  const cards = get('project-operational-cards');
  const timeline = get('project-timeline');
  const team = get('stage-assignments');
  const history = get('history-entries');
  const statuses = ['Active', 'Paused', 'Cancelled', 'Completed'];
  const count = (amount, unit) => amount + ' ' + unit + (amount === 1 ? '' : 's');
  const stageNames = { Engineering: 'Engineering', Factory: 'Factory', QualityControl: 'Quality Control' };
  const buttonClass = 'px-3 py-2 rounded-xl border border-outline-variant text-label-md hover:bg-surface-container';
  const format = value => value == null || value === '' ? '—' : String(value);
  const label = value => value?.replace(/([a-z])([A-Z])/g, '$1 $2');
  const date = value => value ? new Date(value).toLocaleString() : '—';
  let project;
  let workspace;
  let canManage;

  function button(text, run) {
    const control = element('button', text, buttonClass);
    control.type = 'button';
    control.onclick = run;
    return control;
  }

  function link(text, url, className = 'underline hover:text-error') {
    const anchor = element('a', text, className);
    anchor.href = url;
    anchor.target = '_top';
    return anchor;
  }

  async function save(path, data) {
    const token = await request('/api/projects/workspace-token');
    await request(base + path, 'POST', data, { RequestVerificationToken: token.requestToken });
    await load();
  }

  function showProject() {
    document.querySelector('nav[aria-label="Breadcrumb"] span:last-child').textContent = project.projectNumber;
    header.querySelector('h2').textContent = project.projectNumber + ' · ' + project.brandNameSnapshot + ' – ' + project.mallNameSnapshot;
    header.querySelector('h2 + span').textContent = statuses[project.status];
    header.querySelector('.items-start.sm\\:items-end span:last-child').textContent = workspace.responsibleDesignerName || 'Unassigned';
    const contact = owner => ['Name', 'Position', 'Phone', 'Email'].map(key => project[owner + 'Contact' + key]).filter(Boolean).join(' · ');
    const grid = facts.querySelector('.grid');
    grid.replaceChildren();
    const values = [
      ['Nature', ['New', 'Renovation'][project.projectNature]],
      ['Category', ['Permanent Counter', 'Independent Beauty Room'][project.projectCategory]],
      ['Opening Date', project.openingDate], ['Floor', project.floor], ['Shop Number', project.shopNumber],
      ['Initial / Measured Area', [project.initialArea, project.measuredArea].map(v => v == null ? '—' : v + ' m²').join(' / ')],
      ['Counter Type', ['Full Island', 'Half Island', 'Combined Counter', 'Wall Counter'][project.counterType]],
      ['Brand Contact', contact('brand')], ['Mall Contact', contact('mall')],
      ['Payment Allocation', 'Brand ' + project.brandPaymentPercentage + '% · Mall ' + project.mallPaymentPercentage + '%'],
      ['Temporary Counter', project.requiresTemporaryCounter ? (project.temporaryCounterNotes || 'Required') : 'No'],
      ['Existing Counter Removal', project.requiresExistingCounterRemoval ? (project.existingCounterRemovalReason || 'Required') : 'No'],
      ['Initial Requirements', project.initialRequirements],
    ];
    for (const [name, value] of values) {
      const field = element('div', null, 'flex flex-col gap-1 min-w-0');
      field.append(element('span', name, 'text-label-sm text-on-surface-variant uppercase'),
        element('span', format(value), 'text-body-md break-words'));
      grid.append(field);
    }
    const actions = get('project-actions');
    actions.replaceChildren();
    if (!canManage) return;
    actions.append(link('Edit Project', '/projects/new?edit=' + encodeURIComponent(projectId), buttonClass));
    const allowed = [['pause', 'complete', 'cancel'], ['resume', 'cancel']][project.status] || [];
    for (const action of allowed) {
      const title = action.charAt(0).toUpperCase() + action.slice(1) + ' Project';
      const needsReason = action === 'cancel' || action === 'pause';
      actions.append(button(title, () => dialog(title,
        [[null, 'Project', project.projectNumber], ...(needsReason ? [['reason', 'Reason', '']] : [])],
        data => save('/status', { action, reason: data.reason || null, updatedAt: project.updatedAt }), title)));
    }
  }

  function showTeam() {
    team.replaceChildren();
    get('team-actions').replaceChildren();
    for (const item of workspace.assignments) {
      const row = element('li', null, 'flex flex-wrap gap-2 items-center justify-between py-3');
      row.append(element('span', stageNames[item.stage] + ' · ' + item.name));
      if (canManage) row.append(button('End assignment', () => dialog('End Stage Assignment', [
        [null, 'Staff member', item.name], [null, 'Stage', stageNames[item.stage]]
      ], () => save('/stage-assignments/' + item.id + '/end', {}), 'End assignment')));
      team.append(row);
    }
    if (!team.children.length) team.append(element('li', 'No stage assignments yet.', 'py-3 text-on-surface-variant'));
    if (canManage) get('team-actions').append(button('Assign Staff', async () => {
      try {
        const staff = await request(base + '/stage-assignees');
        if (!staff.length) return dialog('Assign Staff', [[null, 'Staff', 'No active staff accounts are available.']]);
        dialog('Assign Staff', [
          ['stage', 'Stage', '', [['', 'Select stage'], ...Object.entries(stageNames)]],
          ['userId', 'Staff member', '', [['', 'Select staff'], ...staff.map(u => [u.id, u.name + ' · ' + u.email])]]
        ], data => save('/stage-assignments', data), 'Assign');
      } catch (error) {
        dialog('Unable to load staff', [[null, 'Details', error.message]]);
      }
    }));
    history.replaceChildren();
    for (const entry of workspace.history) {
      const row = element('li', null, 'py-3 space-y-1');
      row.append(element('strong', entry.event, 'text-label-lg'),
        element('p', entry.detail, 'text-body-md break-words'),
        element('p', format(entry.actor) + ' · ' + date(entry.at), 'text-body-sm text-on-surface-variant'));
      history.append(row);
    }
    if (!history.children.length) history.append(element('li', 'No project changes recorded yet.', 'py-3 text-on-surface-variant'));
  }

  function showOperations(data) {
    const query = '?projectId=' + encodeURIComponent(projectId);
    const sections = [
      ['Surveys', label(data.surveyStatus) + ' · ' + count(data.surveyWorkOrders.length, 'work order'), '/surveys/work-orders/preview' + query],
      ['Drawings', label(data.designStatus) + ' · ' + count(data.drawingRevisions.length, 'revision'), '/drawings' + query],
      ['Design Approval', workspace.approval ?
        (workspace.approval.isCurrent ? 'Approved' : 'Approval needed for current revision') + ' · Revision ' + workspace.approval.revisionNumber +
        ' · ' + workspace.approval.approvedBy + ' · ' + date(workspace.approval.approvedAt) : 'Pending', '/drawings' + query],
      ['Production', label(data.productionStatus) + ' · ' + count(data.productionOrders.length, 'order'), '/production' + query]
    ];
    cards.replaceChildren();
    for (const [title, summary, url] of sections) {
      const card = element('article', null, 'bg-surface-container-lowest border border-outline-variant rounded-xl p-6 space-y-3');
      card.append(element('h3', title, 'font-title-lg text-title-lg'),
        element('p', summary, 'text-body-md text-on-surface-variant'), link('View ' + title, url));
      cards.append(card);
    }
    const rows = [
      ...data.surveyWorkOrders.map(o => ['Survey', '#' + o.surveyNumber + ' · ' + label(o.surveyType), label(o.status), o.createdByName, o.createdAt,
        '/surveys/work-orders/preview?workOrderId=' + o.id]),
      ...data.drawingRevisions.map(r => ['Drawing revision', label(r.stage), r.revisionNumber, null, r.createdAt, '/drawings' + query]),
      ...data.productionOrders.map(o => ['Production order', o.orderNumber, label(o.status), null, o.createdAt, '/production' + query]),
      ...data.productionOrders.flatMap(o => o.workshopProgress.filter(p => p.lastChangedAt).map(p =>
        [p.workshopName, o.orderNumber, label(p.status), p.lastChangedByName, p.lastChangedAt, '/production' + query]))
    ].sort((a, b) => b[4].localeCompare(a[4]));
    const body = timeline.querySelector('tbody');
    body.replaceChildren();
    if (!rows.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = 6;
      cell.className = 'p-4';
      cell.textContent = 'No operational activity recorded yet.';
    }
    for (const [event, scope, state, actor, at, url] of rows) {
      const row = body.insertRow();
      for (const value of [event, scope, state, actor, date(at)]) row.append(element('td', format(value), 'p-3 whitespace-nowrap'));
      const cell = row.insertCell();
      cell.className = 'p-3 text-right';
      cell.append(link('View record', url));
    }
  }

  async function load() {
    try {
      const [record, overview, user] = await Promise.all([request(base), request(base + '/workspace'), request('/api/identity/me')]);
      project = record;
      workspace = overview;
      canManage = user.permissions.includes('projects.manage');
      showProject();
      showTeam();
      main.hidden = false;
      status.hidden = true;
      cards.textContent = 'Loading operational activity…';
      timeline.hidden = true;
      try {
        showOperations(await request(base + '/timeline'));
        timeline.hidden = false;
        if (window.location.hash === '#timeline') timeline.scrollIntoView();
      } catch (error) {
        cards.textContent = 'Unable to load operational activity. ' + error.message;
        cards.append(button('Retry', load));
      }
    } catch (error) {
      status.hidden = false;
      status.textContent = 'Unable to load project. ' + error.message + ' ';
      status.append(button('Retry', load));
    }
  }

  void load();
})();
