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
  const activityStatus = get('activity-status');
  const timeline = get('project-timeline');
  const team = get('staff-members');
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
    header.dataset.project = JSON.stringify({
      projectNumber: project.projectNumber, brandNameSnapshot: project.brandNameSnapshot,
      mallNameSnapshot: project.mallNameSnapshot, status: project.status
    });
    header.dispatchEvent(new Event('project-loaded'));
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
      ['Responsible Designer', workspace.responsibleDesignerName || 'Unassigned'],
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
    const summary = get('stage-assignments');
    summary.replaceChildren();
    function addStage(title, name) {
      const field = element('div');
      field.append(element('dt', title, 'text-label-sm text-on-surface-variant'),
        element('dd', name || 'Unassigned', 'text-body-md break-words'));
      summary.append(field);
    }
    addStage('Surveys', workspace.surveyPersonnel?.join(', '));
    addStage('Design', workspace.responsibleDesignerName);
    const workshops = workspace.workshops || [];
    const multipleOrders = new Set(workshops.map(item => item.orderNumber)).size > 1;
    for (const item of workshops) {
      addStage(multipleOrders ? item.orderNumber + ' · ' + item.name : item.name, item.owner);
    }
    const inspectors = workspace.assignments.filter(item => item.stage === 'QualityControl');
    addStage('Quality Control · Members', inspectors.map(item => item.name).join(', '));
    get('staff-management').hidden = !canManage;
    team.replaceChildren();
    get('team-actions').replaceChildren();
    for (const item of workspace.assignments) {
      const row = element('li', null, 'flex flex-wrap gap-2 items-center justify-between py-3');
      const owned = workshops.filter(workshop => workshop.ownerId === item.userId && item.userId);
      const role = item.stage === 'Factory'
        ? owned.map(workshop => workshop.name).join(', ') || 'Production team'
        : stageNames[item.stage];
      row.append(element('span', role + ' · ' + item.name));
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
      const row = element('li', null, 'history-row');
      row.append(element('strong', entry.event, 'text-label-lg'),
        element('span', entry.detail, 'text-body-md break-words'),
        element('span', format(entry.actor) + ' · ' + date(entry.at), 'text-body-sm text-on-surface-variant'));
      history.append(row);
    }
    if (!history.children.length) history.append(element('li', 'No project changes recorded yet.', 'py-3 text-on-surface-variant'));
  }

  function showOperations(data) {
    const query = '?projectId=' + encodeURIComponent(projectId);
    activityStatus.hidden = true;
    const rows = [
      ...data.surveyWorkOrders.map(o => ['Survey', 'SV' + String(o.surveyNumber).padStart(3, '0') + '-' + project.projectNumber + ' · ' + label(o.surveyType), label(o.status), o.createdByName, o.createdAt,
        '/surveys/work-orders/preview?workOrderId=' + o.id]),
      ...data.drawingRevisions.map(r => ['Drawing revision', label(r.stage), r.revisionNumber, null, r.createdAt, '/drawings' + query]),
      ...data.productionOrders.map(o => ['Production order', o.orderNumber, label(o.status), null, o.createdAt, '/production' + query]),
      ...data.productionOrders.flatMap(o => o.workshopProgress.filter(p => p.lastChangedAt).map(p =>
        [p.workshopName, o.orderNumber, label(p.status), p.lastChangedByName, p.lastChangedAt, '/production' + query]))
    ].sort((a, b) => b[4].localeCompare(a[4]));
    const body = timeline.querySelector('tbody');
    document.defaultView.ProjectNestList.paginateRows(body.closest('.workspace-list-frame'), rows, visibleRows => {
      body.replaceChildren();
      for (const [event, scope, state, actor, at, url] of visibleRows) {
        const row = body.insertRow();
        for (const value of [event, scope, state, actor, date(at)]) row.append(element('td', format(value), 'p-3 whitespace-nowrap'));
        const cell = row.insertCell();
        cell.className = 'p-3 text-right';
        cell.append(link('View record', url));
      }
    });
    if (!rows.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = 6;
      cell.className = 'p-4';
      cell.textContent = 'No operational activity recorded yet.';
    }
  }

  async function load() {
    try {
      const [record, overview, user] = await Promise.all([request(base), request(base + '/workspace'), request('/api/identity/me')]);
      project = record;
      workspace = overview;
      canManage = user.permissions.includes('projects.manage');
      showProject();
      if (!workspace.workshops) {
        try {
          const orders = await request('/api/production/orders?projectId=' + encodeURIComponent(projectId));
          workspace.workshops = orders.flatMap(order => order.workshops
            .filter(item => item.status !== 'NotApplicable')
            .map(item => ({ orderNumber: order.orderNumber, name: item.workshopName,
              owner: item.responsibleUserName, ownerId: item.responsibleUserId })));
        } catch {
          workspace.workshops = [];
        }
      }
      showTeam();
      main.hidden = false;
      status.hidden = true;
      activityStatus.hidden = false;
      activityStatus.textContent = 'Loading operational activity…';
      timeline.hidden = true;
      try {
        showOperations(await request(base + '/timeline'));
        timeline.hidden = false;
        if (window.location.hash === '#timeline') timeline.scrollIntoView();
      } catch (error) {
        activityStatus.textContent = 'Unable to load operational activity. ' + error.message;
        activityStatus.append(button('Retry', load));
      }
    } catch (error) {
      status.hidden = false;
      status.textContent = 'Unable to load project. ' + error.message + ' ';
      status.append(button('Retry', load));
    }
  }

  void load();
})();
