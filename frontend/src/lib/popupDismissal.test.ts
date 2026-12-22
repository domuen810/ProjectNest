import { fireEvent } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { bindPopupDismissal, confirmWorkspaceAction, dismissWorkspaceMenus } from './popupDismissal'

const cleanups: (() => void)[] = []
const inside = { clientX: 150, clientY: 110 }
const outside = { clientX: 25, clientY: 25 }

function setDialogBounds(dialog: HTMLDialogElement) {
  vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 80, 200, 100))
}

function openDialog(doc: Document) {
  const dialog = doc.createElement('dialog')
  dialog.open = true
  doc.body.append(dialog)
  setDialogBounds(dialog)
  Object.defineProperty(dialog, 'requestClose', { value: undefined })
  dialog.close = vi.fn(() => { dialog.open = false })
  return dialog
}

function clickBackdrop(dialog: HTMLDialogElement) {
  fireEvent.pointerDown(dialog, { ...outside, isPrimary: true, button: 0 })
  fireEvent.click(dialog, outside)
}

afterEach(() => {
  for (const release of cleanups.splice(0)) release()
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

it('only dismisses when the pointer starts and ends outside the bounds of an open dialog', () => {
  cleanups.push(bindPopupDismissal(document))
  const dialog = openDialog(document)

  fireEvent.pointerDown(dialog, { ...inside, isPrimary: true })
  fireEvent.click(dialog, inside)
  expect(dialog.open).toBe(true)

  fireEvent.pointerDown(dialog, { ...inside, isPrimary: true })
  fireEvent.click(dialog, outside)
  expect(dialog.open).toBe(true)

  clickBackdrop(dialog)
  expect(dialog.open).toBe(false)
})

it('preserves a dialog when its cancel handler prevents dismissal during saving', () => {
  cleanups.push(bindPopupDismissal(document))
  const dialog = openDialog(document)
  dialog.addEventListener('cancel', event => event.preventDefault(), { once: true })

  clickBackdrop(dialog)
  expect(dialog.open).toBe(true)
  clickBackdrop(dialog)
  expect(dialog.open).toBe(false)
})

it('dismisses iframe menus and dialogs from the shell without triggering shell actions behind a modal', () => {
  const frame = document.createElement('iframe')
  const shellButton = document.createElement('button')
  document.body.append(shellButton, frame)
  const doc = frame.contentDocument!
  const menuDismissed = vi.fn()
  const shellAction = vi.fn()
  doc.addEventListener(dismissWorkspaceMenus, menuDismissed)
  shellButton.addEventListener('click', shellAction)
  cleanups.push(bindPopupDismissal(doc, frame))

  fireEvent.click(shellButton)
  expect(menuDismissed).toHaveBeenCalledOnce()
  expect(shellAction).toHaveBeenCalledOnce()

  const dialog = openDialog(doc)
  fireEvent.click(shellButton)
  expect(dialog.open).toBe(false)
  expect(shellAction).toHaveBeenCalledOnce()
})

it('dismisses the account dropdown when the user clicks into a framed page', () => {
  document.body.innerHTML = '<details data-dismiss-on-outside open></details><details open></details><iframe></iframe>'
  const [account, section] = document.querySelectorAll('details')
  const frame = document.querySelector('iframe')!
  const doc = frame.contentDocument!
  cleanups.push(bindPopupDismissal(doc, frame))

  fireEvent.click(doc.body)
  expect(account.open).toBe(false)
  expect(section.open).toBe(true)
})

it('treats an outside click on a confirmation as cancellation', async () => {
  cleanups.push(bindPopupDismissal(document))
  const prototype = HTMLDialogElement.prototype
  for (const key of ['showModal', 'close']) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, key)
    cleanups.push(() => {
      if (descriptor) Object.defineProperty(prototype, key, descriptor)
      else Reflect.deleteProperty(prototype, key)
    })
  }
  Object.defineProperties(prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
    close: {
      configurable: true,
      value(this: HTMLDialogElement, result = '') {
        this.returnValue = result
        this.open = false
        this.dispatchEvent(new Event('close'))
      },
    },
  })
  const confirmed = confirmWorkspaceAction(document, 'Delete Project?', 'This cannot be undone.', 'Delete Project')
  const dialog = document.querySelector('dialog')!
  Object.defineProperty(dialog, 'requestClose', { value: undefined })
  setDialogBounds(dialog)
  clickBackdrop(dialog)
  expect(await confirmed).toBe(false)
  expect(document.querySelector('dialog')).toBeNull()
})
