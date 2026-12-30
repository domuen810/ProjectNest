import { getErrorMessage, transitionSurvey } from '../../lib/api'
import { dismissWorkspaceMenus } from '../../lib/popupDismissal'
import { surveyPreviewUrl } from './surveyTypes'
import type { SurveyWorkspaceRecord } from '../../types'
import type { SurveyRow } from './surveyRegister'

export function surveyActions(doc: Document, onCancelled: (record: SurveyWorkspaceRecord) => void, signal?: AbortSignal) {
  const menu = doc.getElementById('survey-actions')!
  const [view, edit] = menu.querySelectorAll('a')
  const cancelOrder = menu.querySelector('button')!
  const dialog = doc.querySelector<HTMLDialogElement>('#survey-dialog')!
  const form = dialog.querySelector('form')!
  const title = doc.getElementById('survey-title')!
  const error = form.querySelector<HTMLElement>('[role=alert]')!
  const [cancel, submit] = form.querySelectorAll('button')
  let active: HTMLButtonElement | undefined
  let hoverOpen = false

  function closeMenu() {
    menu.hidden = true
    active?.setAttribute('aria-expanded', 'false')
    active = undefined
    hoverOpen = false
  }

  function dismissOutside(event: Event) {
    const target = event.target as Node
    if (active && !menu.contains(target) && !active.contains(target)) closeMenu()
  }
  doc.addEventListener('click', dismissOutside, { signal })
  doc.addEventListener('focusin', dismissOutside, { signal })
  menu.addEventListener('mouseleave', event => {
    if (hoverOpen && !active?.contains(event.relatedTarget as Node | null)) closeMenu()
  }, { signal })
  doc.addEventListener(dismissWorkspaceMenus, closeMenu, { signal })
  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active) {
      active.focus()
      closeMenu()
    }
  }, { signal })
  doc.addEventListener('scroll', closeMenu, { capture: true, signal })
  doc.defaultView?.addEventListener('resize', closeMenu, { signal })

  function confirmCancellation(row: SurveyRow) {
    active?.focus()
    closeMenu()
    title.textContent = `Cancel · ${row.number}`
    error.hidden = true
    cancel.onclick = () => dialog.close()
    dialog.oncancel = event => { if (submit.disabled) event.preventDefault() }
    form.onsubmit = async event => {
      event.preventDefault()
      if (submit.hidden || submit.disabled) return
      submit.disabled = cancel.disabled = true
      error.hidden = true
      try {
        const record = await transitionSurvey(`/surveys/work-orders/${row.id}/cancel`)
        onCancelled(record)
        dialog.close()
      } catch (reason) {
        error.textContent = getErrorMessage(reason)
        error.hidden = false
      } finally {
        submit.disabled = cancel.disabled = false
      }
    }
    dialog.showModal()
  }

  function toggleMenu(trigger: HTMLButtonElement, row: SurveyRow, hover = false) {
    if (active === trigger) {
      if (hover) return
      if (hoverOpen) {
        hoverOpen = false
        view.focus({ preventScroll: true })
      } else closeMenu()
      return
    }
    closeMenu()
    active = trigger
    hoverOpen = hover
    trigger.setAttribute('aria-expanded', 'true')
    view.href = surveyPreviewUrl(row.id)
    edit.href = surveyPreviewUrl(row.id, true)
    edit.hidden = !row.canEdit
    cancelOrder.hidden = !row.canCancel
    cancelOrder.onclick = () => confirmCancellation(row)
    menu.hidden = false
    const rect = trigger.getBoundingClientRect()
    const above = rect.bottom + menu.offsetHeight + 8 > doc.documentElement.clientHeight
    menu.style.left = `${Math.max(8, rect.right - menu.offsetWidth)}px`
    menu.style.top = `${Math.max(8, above ? rect.top - menu.offsetHeight : rect.bottom)}px`
    if (!hover) view.focus({ preventScroll: true })
  }

  return (trigger: HTMLButtonElement, row: SurveyRow) => {
    trigger.onclick = () => toggleMenu(trigger, row)
    trigger.onmouseenter = () => toggleMenu(trigger, row, true)
    trigger.onmouseleave = event => {
      if (active === trigger && hoverOpen && !menu.contains(event.relatedTarget as Node | null)) closeMenu()
    }
  }
}
