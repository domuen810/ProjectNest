(function () {
  const get = id => document.getElementById(id);
  const metric = (key, value) => { get('metric-' + key).textContent = String(value); };
  const failed = [];

  async function load(path, label, field) {
    try {
      const response = await fetch('/api/' + path, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = await response.json();
      const rows = field ? data[field] : data;
      if (!Array.isArray(rows)) throw new Error();
      return rows;
    } catch {
      failed.push(label);
      return null;
    }
  }

  function renderBrands(projects, brands) {
    const template = get('brand-row');
    const counts = new Map((brands ?? []).map(brand => [brand.name, 0]));
    for (const project of projects ?? []) {
      const name = project.brandNameSnapshot;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const rows = [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
    if (!projects || !rows.length) rows.splice(0, rows.length, ['—', projects ? 0 : '—']);
    for (const [name, count] of rows) {
      const row = template.content.firstElementChild.cloneNode(true);
      row.firstElementChild.textContent = name;
      row.lastElementChild.textContent = count;
      if (counts.has(name) && projects) {
        row.href = '/projects?' + new URLSearchParams({ brand: name });
      } else {
        row.removeAttribute('href');
      }
      template.parentElement.appendChild(row);
    }
  }

  function workload(key, records, inProgress, completed) {
    metric(key + '-progress', records ? records.filter(inProgress).length : '—');
    metric(key + '-completed', records ? records.filter(completed).length : '—');
  }

  async function render() {
    const [records, brands, surveys, drawings, orders] = await Promise.all([
      load('projects/register', 'Projects'),
      load('project-reference/brands', 'Brands'),
      load('surveys', 'Surveys', 'workOrders'),
      load('drawings', 'Drawings'),
      load('production/orders', 'Production')
    ]);
    const projects = records;
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const end = today + 30 * 86400000;
    const active = projects?.filter(p => p.status === 0);
    metric('total', projects?.length ?? '—');
    metric('paused', projects?.filter(p => p.status === 1).length ?? '—');
    metric('completed', projects?.filter(p => p.status === 3).length ?? '—');
    metric('upcoming', active?.filter(p => {
      const opening = Date.parse(p.openingDate);
      return opening >= today && opening < end;
    }).length ?? '—');
    renderBrands(projects, brands);

    // Production drawings complete the design stage. Order status also covers projects already in production.
    const started = new Set(drawings?.map(d => d.projectId));
    const finished = new Set([
      ...(drawings ?? []).filter(d => d.stage === 'ProductionOrder').map(d => d.projectId),
      ...(orders ?? []).filter(o => o.status === 'InProduction' || o.status === 'Completed').map(o => o.projectId)
    ]);
    const drawingProgressAvailable = drawings !== null && orders !== null;
    metric('design', active && drawingProgressAvailable
      ? active.filter(p => started.has(p.id) && !finished.has(p.id)).length : '—');
    const inFactory = new Set(orders?.filter(o => o.status === 'InProduction').map(o => o.projectId));
    metric('production', projects && orders ? projects.filter(p => inFactory.has(p.id)).length : '—');

    workload('surveys', surveys, s => s.workOrder.status === 'InProgress', s => s.workOrder.status === 'Completed');
    workload('orders', orders, o => o.status === 'InProduction', o => o.status === 'Completed');
    metric('drawings-progress', drawingProgressAvailable ? [...started].filter(id => !finished.has(id)).length : '—');
    metric('drawings-completed', drawingProgressAvailable ? finished.size : '—');
    const notice = get('overview-update');
    notice.textContent = failed.length ? 'Unable to load ' + failed.join(', ') : '';
    notice.hidden = failed.length === 0;
  }

  render().catch(() => { get('overview-update').textContent = 'Unable to load overview.'; });
})();
