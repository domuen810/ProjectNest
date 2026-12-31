import { useLayoutEffect, useRef, useState } from 'react'
import { getErrorMessage, transitionSurvey } from '../../lib/api'
import { dismissWorkspaceMenus } from '../../lib/popupDismissal'
import { surveyPreviewUrl } from './surveyTypes'
import type { SurveyWorkspaceRecord } from '../../types'
import type { SurveyRow } from './surveyRegister'

type Menu = { row: SurveyRow; trigger: HTMLButtonElement; hover: boolean }

export default function SurveyActions({ menu, close, onCancelled }: {
  menu?: Menu
  close: () => void
  onCancelled: (record: SurveyWorkspaceRecord) => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [order, setOrder] = useState<SurveyRow>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useLayoutEffect(() => {
    if (!menu) return
    const { trigger, hover } = menu
    const element = panel.current!
    const rect = trigger.getBoundingClientRect()
    const above = rect.bottom + element.offsetHeight + 8 > document.documentElement.clientHeight
    element.style.left = Math.max(8, rect.right - element.offsetWidth) + 'px'
    element.style.top = Math.max(8, above ? rect.top - element.offsetHeight : rect.bottom) + 'px'
    if (!hover) element.querySelector('a')?.focus({ preventScroll: true })
    const controller = new AbortController()
    const { signal } = controller
    function outside(event: Event) {
      if (!element.contains(event.target as Node) && !trigger.contains(event.target as Node)) close()
    }
    document.addEventListener('click', outside, { signal })
    document.addEventListener('focusin', outside, { signal })
    document.addEventListener(dismissWorkspaceMenus, close, { signal })
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') { trigger.focus(); close() }
    }, { signal })
    document.addEventListener('scroll', close, { capture: true, signal })
    window.addEventListener('resize', close, { signal })
    return () => controller.abort()
  }, [menu, close])

  async function cancel() {
    if (!order?.canCancel || saving) return
    setSaving(true)
    setError('')
    try {
      const updated = await transitionSurvey('/surveys/work-orders/' + order.id + '/cancel')
      onCancelled(updated)
      dialog.current?.close()
    } catch (reason) {
      setError(getErrorMessage(reason))
    } finally {
      setSaving(false)
    }
  }

  return <>
      <div id="survey-actions" ref={panel} hidden={!menu} onMouseLeave={event => {
        if (menu?.hover && !(event.relatedTarget instanceof Node && menu.trigger.contains(event.relatedTarget))) close()
      }} className="fixed z-50 w-40 rounded-xl border border-outline-variant bg-surface-container-lowest py-1 text-left shadow-sm">
      <a href={menu && surveyPreviewUrl(menu.row.id)} target="_top" className="block w-full px-3.5 py-2 text-left text-body-sm text-on-surface hover:bg-surface-container">View</a>
      <a hidden={!menu?.row.canEdit} href={menu && surveyPreviewUrl(menu.row.id, true)} data-workspace-action="" target="_top" className="block w-full px-3.5 py-2 text-left text-body-sm text-on-surface hover:bg-surface-container">Edit</a>
      <button type="button" hidden={!menu?.row.canCancel} onClick={() => {
        if (!menu?.row.canCancel) return
        menu.trigger.focus()
        setOrder(menu.row)
        setError('')
        close()
        dialog.current?.showModal()
      }} className="w-full px-3.5 py-2 text-left text-body-sm text-on-surface hover:bg-surface-container">Cancel Work Order</button>
      </div>
      <dialog ref={dialog} onCancel={event => { if (saving) event.preventDefault() }} id="survey-dialog" aria-labelledby="survey-title" className="m-auto rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface w-full max-w-lg p-6 backdrop:bg-black/30">
      <form onSubmit={event => { event.preventDefault(); void cancel() }} className="space-y-4 text-body-sm">
      <h2 id="survey-title" className="text-title-lg font-title-lg">{order && `Cancel · ${order.number}`}</h2>
      <p>Cancel this survey work order and its unfinished visits? The records will remain in the survey history.</p>
      <p role="alert" className="text-error" hidden={!error}>{error}</p>
      <div className="flex justify-end gap-2">
      <button type="button" disabled={saving} onClick={() => dialog.current?.close()} className="rounded-xl border border-outline-variant px-4 py-2">Back</button>
      <button disabled={saving} type="submit" className="rounded-xl bg-primary text-on-primary px-4 py-2">Cancel Work Order</button>
      </div>
      </form>
      </dialog>
  </>
}
