(function () {
  const get = id => document.getElementById(id);
  const metric = (key, value) => { get('metric-' + key).textContent = String(value); };
  const treemap = get('brand-treemap');
  let brandTiles = [];
  let renderedBrands;

  // Split near half the total weight along the longer edge to keep the tiles readable.
  function placeTiles(tiles, total, x, y, width, height, ratio) {
    if (tiles.length === 1) {
      const { card } = tiles[0];
      card.style.setProperty('--left', x + '%');
      card.style.setProperty('--top', y + '%');
      card.style.setProperty('--width', width + '%');
      card.style.setProperty('--height', height + '%');
      return;
    }

    let split = 1;
    let weight = tiles[0].count;
    while (split < tiles.length - 1 &&
      Math.abs(total / 2 - weight - tiles[split].count) < Math.abs(total / 2 - weight)) {
      weight += tiles[split].count;
      split++;
    }

    if (width * ratio >= height) {
      const firstWidth = width * weight / total;
      placeTiles(tiles.slice(0, split), weight, x, y, firstWidth, height, ratio);
      placeTiles(tiles.slice(split), total - weight, x + firstWidth, y, width - firstWidth, height, ratio);
    } else {
      const firstHeight = height * weight / total;
      placeTiles(tiles.slice(0, split), weight, x, y, width, firstHeight, ratio);
      placeTiles(tiles.slice(split), total - weight, x, y + firstHeight, width, height - firstHeight, ratio);
    }
  }

  function layoutTreemap() {
    if (!brandTiles.length) return;
    const { width, height } = treemap.getBoundingClientRect();
    placeTiles(brandTiles, brandTiles.reduce((total, { count }) => total + count, 0),
      0, 0, 100, 100, width > 0 && height > 0 ? width / height : 1.6);
  }

  const ResizeObserver = document.defaultView.ResizeObserver;
  if (ResizeObserver) new ResizeObserver(layoutTreemap).observe(treemap);

  async function load(path, field) {
    try {
      const response = await fetch('/api/' + path, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = await response.json();
      const rows = field ? data[field] : data;
      if (!Array.isArray(rows)) throw new Error();
      return rows;
    } catch {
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
    const signature = JSON.stringify([Boolean(projects), rows]);
    if (signature === renderedBrands) return;
    renderedBrands = signature;
    const zeroGrid = get('brand-zero-grid');
    const zeroCards = [];
    brandTiles = [];
    for (const [name, count] of rows) {
      const card = template.content.firstElementChild.cloneNode(true);
      card.firstElementChild.textContent = name;
      card.lastElementChild.textContent = count;
      if (counts.has(name) && projects) {
        card.href = '/projects?' + new URLSearchParams({ brand: name });
        card.title = name + ' · ' + count + (count === 1 ? ' project' : ' projects');
      } else {
        card.removeAttribute('href');
      }
      if (count > 0) {
        card.classList.add('brand-tile');
        brandTiles.push({ card, count });
      } else {
        zeroCards.push(card);
      }
    }
    treemap.hidden = !brandTiles.length;
    zeroGrid.hidden = !zeroCards.length;
    treemap.replaceChildren(...brandTiles.map(({ card }) => card));
    zeroGrid.replaceChildren(...zeroCards);
    layoutTreemap();
  }

  function workload(key, records, inProgress, completed) {
    metric(key + '-progress', records ? records.filter(inProgress).length : '—');
    metric(key + '-completed', records ? records.filter(completed).length : '—');
  }

  async function render() {
    const [records, brands, surveys, drawings, orders] = await Promise.all([
      load('projects/register'),
      load('project-reference/brands'),
      load('surveys', 'workOrders'),
      load('drawings'),
      load('production/orders')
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
    const failed = [
      [projects, 'Projects'], [brands, 'Brands'], [surveys, 'Surveys'], [drawings, 'Drawings'], [orders, 'Production']
    ].filter(([rows]) => rows === null).map(([, name]) => name);
    const notice = get('overview-update');
    notice.textContent = failed.length ? 'Unable to load ' + failed.join(', ') : '';
    notice.hidden = failed.length === 0;
  }

  let loading = false;
  let refreshRequested = false;
  async function refresh() {
    if (loading) {
      refreshRequested = true;
      return;
    }
    loading = true;
    do {
      refreshRequested = false;
      try {
        await render();
      } catch {
        const notice = get('overview-update');
        notice.textContent = 'Unable to load overview.';
        notice.hidden = false;
      }
    } while (refreshRequested && !document.hidden);
    loading = false;
  }

  function refreshWhenVisible() {
    if (!document.hidden) void refresh();
  }

  void refresh();
  document.addEventListener('projectnest:refresh-overview', refreshWhenVisible);
  document.addEventListener('visibilitychange', refreshWhenVisible);
  document.defaultView.setInterval(refreshWhenVisible, 60_000);
})();
