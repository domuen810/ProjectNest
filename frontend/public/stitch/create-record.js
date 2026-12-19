(() => {
  const { request, element } = directory;
  const form = document.querySelector('#create-record');
  const isUser = form.dataset.record === 'user';
  const submit = form.querySelector('[type=submit]');
  const error = form.querySelector('[role=alert]');
  const retry = form.querySelector('[data-retry]');
  const cancel = form.querySelector('a');
  const control = name => form.elements.namedItem(name);
  const value = name => control(name).value.trim();
  const selected = name => [...form.querySelectorAll('input[name=' + name + ']:checked')].map(item => item.value);
  let busy = false;
  function choices(name, items) {
    const group = document.getElementById(name);
    group.replaceChildren();
    for (const { code, name: label } of items) {
      const line = element('label', null, 'flex items-center gap-2 text-body-md');
      const check = element('input', null, 'rounded border-outline-variant text-primary focus:ring-primary');
      check.type = 'checkbox';
      check.name = name;
      check.value = code;
      line.append(check, label);
      group.append(line);
    }
  }
  async function load() {
    error.textContent = '';
    retry.hidden = true;
    submit.disabled = true;
    try {
      if (isUser) {
        const [jobs, roles, grants] = await Promise.all(['job-positions', 'roles', 'milestone-permissions']
          .map(path => request('/api/identity/' + path)));
        jobs.forEach(job => control('jobPositionCode').add(new Option(job.name, job.code)));
        choices('systemRoleCodes', roles);
        choices('milestonePermissionCodes', grants);
      } else {
        const owners = await Promise.all(['brands', 'malls'].map(path => request('/api/project-reference/' + path)));
        owners.forEach((items, index) => {
          const group = element('optgroup');
          group.label = index ? 'Malls' : 'Brands';
          for (const item of items) group.append(new Option(item.name + ' · ' + item.code, (index ? 'mall:' : 'brand:') + item.id));
          control('owner').append(group);
        });
        if (!control('owner').options[1]) throw new Error('Create an active Brand or Mall first.');
      }
      submit.disabled = false;
    } catch (reason) {
      error.textContent = reason.message;
      retry.hidden = false;
    }
  }
  retry.onclick = load;
  cancel.onclick = event => { if (busy) event.preventDefault(); };
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled || busy) return;
    busy = submit.disabled = true;
    error.textContent = '';
    try {
      const name = value('name');
      const email = value('email') || null;
      if (!name) throw new Error('Enter a name.');
      if (isUser) {
        const systemRoleCodes = selected('systemRoleCodes');
        if (!systemRoleCodes.length) throw new Error('Select at least one system role.');
        if (control('password').value !== control('confirm').value) throw new Error('Passwords do not match.');
        await request('/api/identity/users', 'POST', {
          name, email, password: control('password').value, jobPositionCode: value('jobPositionCode'),
          systemRoleCodes, milestonePermissionCodes: selected('milestonePermissionCodes')
        });
      } else {
        const [kind, id] = value('owner').split(':');
        await directory.contactWrite('/api/contacts', 'POST', {
          name, email, phone: value('phone') || null, position: value('position') || null, [kind + 'Id']: id
        });
      }
      form.reset();
      window.top.location.assign(cancel.href);
    } catch (reason) {
      error.textContent = reason.message;
      busy = submit.disabled = false;
    }
  };
  void load();
})();
