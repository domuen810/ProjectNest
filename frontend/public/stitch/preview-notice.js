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

if (window.self === window.top) {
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
