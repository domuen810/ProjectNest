export const dismissWorkspaceMenus = 'projectnest:dismiss-workspace-menus'
let promptSequence = 0

function showPrompt(doc: Document, title: string, message: string, confirmLabel?: string): Promise<boolean> {
  const dialog = doc.createElement('dialog')
  dialog.className = 'workspace-prompt'
  dialog.setAttribute('aria-label', title)

  const heading = doc.createElement('h2')
  heading.textContent = title
  const content = doc.createElement('p')
  content.id = `workspace-prompt-message-${++promptSequence}`
  content.textContent = message
  dialog.setAttribute('aria-describedby', content.id)
  const actions = doc.createElement('div')
  actions.className = 'workspace-prompt-actions'

  const cancel = doc.createElement('button')
  cancel.type = 'button'
  cancel.className = 'button button-secondary'
  cancel.textContent = confirmLabel ? 'Cancel' : 'Close'
  cancel.autofocus = true
  cancel.onclick = () => dialog.close()
  actions.append(cancel)

  if (confirmLabel) {
    const confirm = doc.createElement('button')
    confirm.type = 'button'
    confirm.className = 'button button-primary'
    confirm.textContent = confirmLabel
    confirm.onclick = () => dialog.close('confirmed')
    actions.append(confirm)
  }

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'confirmed')
      dialog.remove()
    }, { once: true })
    dialog.append(heading, content, actions)
    doc.body.append(dialog)
    dialog.showModal()
  })
}

export function confirmWorkspaceAction(doc: Document, title: string, message: string, confirmLabel: string) {
  return showPrompt(doc, title, message, confirmLabel)
}

function dialogBackdrop(event: MouseEvent) {
  const target = event.target as Element | null
  if (target?.tagName !== 'DIALOG') return null
  const dialog = target as HTMLDialogElement
  const rect = dialog.getBoundingClientRect()
  return dialog.open && (
    event.clientX < rect.left || event.clientX >= rect.right ||
    event.clientY < rect.top || event.clientY >= rect.bottom
  ) ? dialog : null
}

function requestDialogClose(dialog: HTMLDialogElement) {
  if (typeof dialog.requestClose === 'function') {
    dialog.requestClose()
  } else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true })) && dialog.open) {
    dialog.close()
  }
}

function closeDropdowns(doc: Document, target: Node | null) {
  for (const dropdown of doc.querySelectorAll<HTMLDetailsElement>('details[data-dismiss-on-outside][open]')) {
    if (!dropdown.contains(target)) dropdown.open = false
  }
}

export function bindPopupDismissal(doc: Document, frame?: HTMLIFrameElement) {
  let pressedOnBackdrop: HTMLDialogElement | null = null
  const parent = frame?.ownerDocument
  const commands = {
    confirm: (title: string, message: string, label: string) => confirmWorkspaceAction(doc, title, message, label),
    message: (title: string, message: string) => showPrompt(doc, title, message),
  }
  const popupWindow = doc.defaultView as (Window & { projectNestPopup?: typeof commands }) | null
  if (popupWindow) popupWindow.projectNestPopup = commands

  function handlePointerDown(event: PointerEvent) {
    pressedOnBackdrop = event.isPrimary && event.button === 0 ? dialogBackdrop(event) : null
  }

  function handlePointerCancel() {
    pressedOnBackdrop = null
  }

  function handleClick(event: MouseEvent) {
    closeDropdowns(doc, event.target as Node | null)
    if (parent) closeDropdowns(parent, null)
    const dialog = dialogBackdrop(event)
    const shouldClose = dialog && dialog === pressedOnBackdrop
    pressedOnBackdrop = null
    if (shouldClose) {
      event.preventDefault()
      event.stopPropagation()
      requestDialogClose(dialog)
    }
  }

  function handleParentClick(event: MouseEvent) {
    const target = event.target as Element | null
    if (event.defaultPrevented || target === frame || target?.closest?.('dialog[open]')) return
    const dialog = Array.from(doc.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1)
    if (dialog) {
      // A dialog embedded in a frame only blocks that frame by default.
      event.preventDefault()
      event.stopPropagation()
      requestDialogClose(dialog)
      return
    }
    doc.dispatchEvent(new Event(dismissWorkspaceMenus))
  }

  doc.addEventListener('pointerdown', handlePointerDown, true)
  doc.addEventListener('pointercancel', handlePointerCancel, true)
  doc.addEventListener('click', handleClick, true)
  parent?.addEventListener('click', handleParentClick, true)
  return () => {
    doc.removeEventListener('pointerdown', handlePointerDown, true)
    doc.removeEventListener('pointercancel', handlePointerCancel, true)
    doc.removeEventListener('click', handleClick, true)
    parent?.removeEventListener('click', handleParentClick, true)
    if (popupWindow?.projectNestPopup === commands) delete popupWindow.projectNestPopup
  }
}
