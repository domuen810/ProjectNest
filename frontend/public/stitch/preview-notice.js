const routesByScreenTarget = new Map([
  ['../ef77788ceb174606bbd2871dff5cc01e/index.html', '/'],
  ['../b403468583524115a4ba0091d781b6ec/index.html', '/projects'],
  ['../72c7e82106b64fb5b955de676309d530/index.html', '/surveys'],
  ['../e5d3989102b340499be6bf6a2a98e675/index.html', '/drawings'],
  ['../4780c877ab724dc6a07c00cd5db83afd/index.html', '/production'],
  ['../2cff592d8c56481f83a77fbfad63ebf6/index.html', '/stores'],
  ['../brands-register/index.html', '/brands'],
  ['../create-brand/index.html', '/brands/new'],
  ['../malls-register/index.html', '/malls'],
  ['../create-mall/index.html', '/malls/new'],
  ['../saved-contacts-register/index.html', '/contacts'],
  ['../create-contact/index.html', '/contacts/new'],
  ['../administration/index.html', '/organization'],
  ['../invite-user/index.html', '/organization/new'],
])

for (const link of document.querySelectorAll('a[href]')) {
  const route = routesByScreenTarget.get(link.getAttribute('href') ?? '')
  if (route) {
    link.setAttribute('href', route)
    link.setAttribute('target', '_top')
  }
}

document.querySelectorAll('header button[aria-label="Notifications"],header button[aria-label="Help"]').forEach(button => button.remove())
const adminLinks = document.querySelectorAll('aside a[href="/organization"]')
adminLinks.forEach(link => link.style.display = 'none')
const portrait = document.querySelector('img[alt="Admin account avatar"]')
const accountAvatar = document.createElement('button')
accountAvatar.type = 'button'
accountAvatar.className = 'w-8 h-8 rounded-full bg-primary text-on-primary text-label-md font-label-md shrink-0'
accountAvatar.textContent = '…'
portrait?.replaceWith(accountAvatar)
const profileLabel = accountAvatar.nextElementSibling
if (profileLabel?.tagName === 'SPAN') profileLabel.textContent = ''
fetch('/api/identity/me').then(response => response.ok ? response.json() : null).then(user => {
  if (!user) return
  if (user.permissions.includes('identity.users.manage')) adminLinks.forEach(link => link.style.removeProperty('display'))
  if (profileLabel?.tagName === 'SPAN') profileLabel.textContent = user.name
  accountAvatar.textContent = user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
}).catch(() => { accountAvatar.textContent = 'PN' })
if (accountAvatar?.parentElement) {
  const accountArea = accountAvatar.parentElement
  accountArea.classList.add('relative')
  accountAvatar.setAttribute('role', 'button')
  accountAvatar.setAttribute('tabindex', '0')
  accountAvatar.setAttribute('aria-label', 'Open account menu')
  accountAvatar.setAttribute('aria-haspopup', 'menu')
  accountAvatar.setAttribute('aria-expanded', 'false')

  const accountMenu = document.createElement('div')
  accountMenu.className = 'absolute right-0 top-full mt-2 w-40 bg-surface-container-lowest border border-outline-variant rounded-xl shadow-lg p-2 hidden z-50'
  accountMenu.setAttribute('role', 'menu')
  const logoutButton = document.createElement('button')
  logoutButton.className = 'w-full px-3 py-2 text-left rounded-lg text-label-md font-label-md text-on-surface hover:bg-surface-container'
  logoutButton.type = 'button'
  logoutButton.textContent = 'Log out'
  logoutButton.setAttribute('role', 'menuitem')
  const logoutError = document.createElement('p')
  logoutError.className = 'px-3 py-2 text-label-md text-error'
  logoutError.setAttribute('role', 'alert')
  logoutButton.addEventListener('click', async () => {
    logoutButton.disabled = true
    logoutButton.textContent = 'Signing out…'
    logoutError.textContent = ''
    try {
      const response = await fetch('/api/identity/logout', { method: 'POST' })
      if (!response.ok && response.status !== 401) {
        throw new Error(`Sign out failed (${response.status})`)
      }
      window.top.location.assign('/login')
    } catch {
      logoutButton.disabled = false
      logoutButton.textContent = 'Log out'
      logoutError.textContent = 'Unable to log out. Please try again.'
    }
  })
  accountMenu.appendChild(logoutButton)
  accountMenu.appendChild(logoutError)
  accountArea.appendChild(accountMenu)

  function setMenuOpen(isOpen) {
    accountMenu.classList.toggle('hidden', !isOpen)
    accountAvatar.setAttribute('aria-expanded', String(isOpen))
  }

  function toggleMenu() {
    setMenuOpen(accountAvatar.getAttribute('aria-expanded') !== 'true')
  }

  accountAvatar.addEventListener('click', toggleMenu)
  accountAvatar.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggleMenu()
    }
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && accountAvatar.getAttribute('aria-expanded') === 'true') {
      setMenuOpen(false)
      accountAvatar.focus()
    }
  })
  document.addEventListener('click', (event) => {
    if (!accountArea.contains(event.target)) setMenuOpen(false)
  })
}

if (window.self === window.top && !document.body.dataset.directory && !document.querySelector('#projects-body, #create-project-form, #contacts-body, #overview-update')) {
  const notice = document.createElement('div')
  notice.id = 'projectnest-static-preview-notice'
  notice.setAttribute('role', 'note')
  notice.textContent = 'Static preview - sample data'
  notice.style.cssText = [
    'position:fixed',
    'right:14px',
    'bottom:14px',
    'z-index:2147483647',
    'padding:8px 12px',
    'border:1px solid #e2e8f0',
    'border-radius:999px',
    'background:#fff',
    'box-shadow:0 2px 8px rgba(15,23,42,.12)',
    'color:#475569',
    'font:12px/1.2 Arial,sans-serif',
  ].join(';')
  document.body.appendChild(notice)
}

// Keep the same links, access checks and active page in the compact navigation.
const sidebar = document.querySelector('body > aside:not([aria-hidden="true"])')
const header = document.querySelector('header')
if (sidebar && header && window.matchMedia) {
  const compact = window.matchMedia('(max-width: 767px)')
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'material-symbols-outlined p-1 rounded-lg hover:bg-surface-container'
  toggle.setAttribute('aria-label', 'Open navigation')
  toggle.textContent = 'menu'
  header.prepend(toggle)
  const drawer = document.createElement('dialog')
  drawer.setAttribute('aria-label', 'Workspace navigation')
  drawer.className = 'm-0 p-0 h-dvh max-h-none backdrop:bg-black/30'
  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'material-symbols-outlined absolute top-4 right-3 z-10 rounded-lg p-1'
  close.textContent = 'close'
  close.setAttribute('aria-label', 'Close navigation')
  drawer.append(close)
  document.body.append(drawer)
  const anchor = document.createComment('workspace sidebar')
  sidebar.before(anchor)
  const layout = () => {
    if (drawer.open) drawer.close()
    toggle.style.display = compact.matches ? '' : 'none'
    if (compact.matches) drawer.append(sidebar)
    else anchor.after(sidebar)
  }
  sidebar.style.overflowY = 'auto'
  toggle.onclick = () => drawer.showModal()
  close.onclick = () => drawer.close()
  drawer.onclick = event => { if (event.target === drawer) drawer.close() }
  compact.addEventListener('change', layout)
  layout()
}
