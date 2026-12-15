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

const accountAvatar = document.querySelector('img[alt="Admin account avatar"]')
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
