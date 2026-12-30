const directory = (() => {
  async function request(url, method = 'GET', data, headers = {}) {
    const response = await fetch(url, {
      method,
      headers: data ? { 'Content-Type': 'application/json', ...headers } : headers,
      body: JSON.stringify(data)
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(Object.values(body.errors || {}).flat().join(' ') || body.message || body.detail ||
        (response.status === 403 ? 'You do not have permission for this action.' : 'Request failed (' + response.status + ').'));
    }
    return response.status === 204 ? null : response.json();
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function fileName(name) {
    const label = element('span', null, 'workspace-file-name');
    label.dataset.fileName = name;
    const icon = element('span', null, 'material-symbols-outlined workspace-file-icon');
    icon.setAttribute('aria-hidden', 'true');
    label.append(icon, element('span', name));
    return label;
  }

  const menu = element('div', null, 'directory-menu');
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  document.body.append(menu);
  let trigger;
  let hoverOpen = false;
  function closeMenu(restoreFocus = false) {
    menu.hidden = true;
    trigger?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger?.focus();
    trigger = null;
    hoverOpen = false;
  }
  menu.addEventListener('mouseleave', event => {
    if (hoverOpen && !trigger.contains(event.relatedTarget)) closeMenu();
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) closeMenu();
  });
  document.addEventListener('projectnest:dismiss-workspace-menus', () => closeMenu());
  document.addEventListener('focusin', event => {
    if (!menu.contains(event.target) && event.target !== trigger) closeMenu();
  });
  document.addEventListener('scroll', () => closeMenu(), true);
  window.addEventListener('resize', () => closeMenu());
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenu(true);
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const items = [...menu.children];
    const index = items.indexOf(event.target) + (event.key === 'ArrowUp' ? -1 : 1);
    items[(index + items.length) % items.length].focus();
  });

  function actions(name, entries) {
    const button = element('button', '⋮', 'directory-trigger');
    button.type = 'button';
    button.setAttribute('aria-label', 'Actions for ' + name);
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', 'false');
    function toggleMenu(hover = false) {
      if (trigger === button) {
        if (hover) return;
        if (hoverOpen) {
          hoverOpen = false;
          menu.firstElementChild.focus({ preventScroll: true });
        } else closeMenu(true);
        return;
      }
      closeMenu();
      trigger = button;
      hoverOpen = hover;
      trigger.setAttribute('aria-expanded', 'true');
      menu.replaceChildren();
      for (const [title, run] of entries) {
        const option = element('button', title);
        option.type = 'button';
        option.setAttribute('role', 'menuitem');
        option.addEventListener('click', async () => {
          closeMenu(true);
          try { await run(); } catch (error) { dialog('Unable to complete action', [[null, 'Details', error.message]]); }
        });
        menu.append(option);
      }
      const rect = button.getBoundingClientRect();
      menu.hidden = false;
      menu.style.left = Math.max(6, rect.right - menu.offsetWidth) + 'px';
      menu.style.top = (rect.bottom + menu.offsetHeight + 6 < window.innerHeight
        ? rect.bottom : Math.max(6, rect.top - menu.offsetHeight)) + 'px';
      if (!hover) menu.firstElementChild.focus({ preventScroll: true });
    }
    button.addEventListener('mouseenter', () => toggleMenu(true));
    button.addEventListener('mouseleave', event => {
      if (trigger === button && hoverOpen && !menu.contains(event.relatedTarget)) closeMenu();
    });
    button.addEventListener('click', event => {
      event.stopPropagation();
      toggleMenu();
    });
    return button;
  }

  function dialog(title, fields, save, submitLabel = 'Save Changes') {
    const modal = element('dialog', null, 'directory-dialog');
    const form = element('form');
    const heading = element('h3', title);
    heading.id = 'directory-title';
    modal.setAttribute('aria-labelledby', heading.id);
    form.append(heading);
    const details = element('dl');
    const controls = {};
    for (const [key, caption, value, choices] of fields) {
      if (!key) {
        const field = element('dd');
        field.append(value ?? '—');
        details.append(element('dt', caption), field);
        if (!details.parentNode) form.append(details);
        continue;
      }
      const label = element('label', caption);
      const input = element(choices ? 'select' : 'input');
      if (choices) {
        for (const [id, text] of choices) input.add(new Option(text, id));
      }
      input.name = key;
      input.required = !['siteAccess', 'position', 'email', 'phone'].includes(key);
      if (key === 'email') input.type = 'email';
      if (key === 'phone') input.type = 'tel';
      input.value = value ?? '';
      if (key === 'code') input.oninput = () => { input.value = input.value.toUpperCase(); };
      controls[key] = input;
      label.append(input);
      form.append(label);
    }
    const error = element('p');
    error.setAttribute('role', 'alert');
    const footer = element('footer');
    const cancel = element('button', save ? 'Cancel' : 'Close');
    cancel.type = 'button';
    cancel.onclick = () => modal.close();
    footer.append(cancel);
    if (save) {
      const submit = element('button', submitLabel, 'bg-primary text-on-primary transition-colors duration-150');
      submit.type = 'submit';
      footer.append(submit);
      modal.oncancel = event => { if (submit.disabled) event.preventDefault(); };
      form.onsubmit = async event => {
        event.preventDefault();
        if (submit.disabled) return;
        cancel.disabled = submit.disabled = true;
        error.textContent = '';
        try {
          await save(Object.fromEntries(Object.entries(controls).map(([key, input]) => [key, input.value.trim()])));
          modal.close();
        } catch (exception) {
          error.textContent = exception.message;
          cancel.disabled = submit.disabled = false;
        }
      };
    }
    form.append(error, footer);
    modal.append(form);
    document.body.append(modal);
    modal.onclose = () => modal.remove();
    modal.showModal();
    return controls;
  }
  async function contactWrite(url, method, data) {
    const token = await request('/api/directory/antiforgery');
    return request(url, method, data, { RequestVerificationToken: token.requestToken });
  }
  return { request, actions, dialog, element, fileName, contactWrite };
})();
