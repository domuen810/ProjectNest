import { Children, cloneElement, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { dismissWorkspaceMenus } from '../lib/popupDismissal'

type ColumnKind = 'project-id' | 'survey-id' | 'order-id' | 'store-id' | 'code' | 'status' | 'flag' | 'progress'
  | 'date' | 'datetime' | 'actions' | 'revision' | 'name' | 'person' | 'description' | 'contact' | 'category'
export type WorkspaceColumn = readonly [heading: string, kind: ColumnKind]

declare global {
  interface Window {
    ProjectNestList?: {
      pageSize: number
      observeColumns(table: HTMLTableElement): (() => void) | undefined
    }
  }
}

export const workspacePageSize = window.ProjectNestList?.pageSize ?? 25

export function PaginatedWorkspaceTable({ label, columns, rows }: {
  label: string
  columns: readonly WorkspaceColumn[]
  rows: ReactNode[]
}) {
  const [requestedPage, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(rows.length / workspacePageSize))
  const page = Math.min(requestedPage, pages)
  const visible = rows.slice((page - 1) * workspacePageSize, page * workspacePageSize)

  return <>
    <WorkspaceTable label={label} columns={columns}>{visible}</WorkspaceTable>
    {pages > 1 && <div className="workspace-list-footer workspace-table-pager">
      <span role="status">Showing {visible.length} of {rows.length}</span>
      <nav aria-label={`${label} pagination`}>
        <button type="button" aria-label="Previous" disabled={page === 1} onClick={() => setPage(page - 1)}>
          <span className="material-symbols-outlined pagination-arrow" aria-hidden="true">chevron_left</span>
        </button>
        <button type="button" aria-label="Next" disabled={page === pages} onClick={() => setPage(page + 1)}>
          <span className="material-symbols-outlined pagination-arrow" aria-hidden="true">chevron_right</span>
        </button>
      </nav>
    </div>}
  </>
}

export function WorkspaceTable({ label, columns, details, children }: {
  label: string
  columns: readonly WorkspaceColumn[]
  details?: boolean
  children: ReactNode
}) {
  const table = useRef<HTMLTableElement>(null)
  const columnSignature = JSON.stringify(columns)
  useLayoutEffect(() => {
    if (table.current) return window.ProjectNestList?.observeColumns(table.current)
  }, [columnSignature])

  function labelRows(rows: ReactNode): ReactNode {
    return Children.map(rows, row => {
      if (!isValidElement<{ children?: ReactNode; role?: string }>(row)) return row
      if (row.type === Fragment) return cloneElement(row, undefined, labelRows(row.props.children))
      return cloneElement(row, { role: 'row' }, Children.map(row.props.children, (cell, index) => {
        if (!isValidElement<{ colSpan?: number; role?: string; 'data-list-heading'?: string }>(cell)) return cell
        return cloneElement(cell, {
          role: cell.type === 'th' ? 'rowheader' : 'cell',
          'data-list-heading': cell.props.colSpan ? undefined : columns[index]?.[0],
        })
      }))
    })
  }

  return <div className="workspace-list-frame" role="region" aria-label={label}>
    <table ref={table} className={details ? 'workspace-list-table workspace-detail-table' : 'workspace-list-table'} role="table">
      <colgroup>{columns.map(([heading, kind]) =>
        <col key={heading} data-list-col={kind} />)}</colgroup>
      <thead role="rowgroup"><tr role="row">{columns.map(([heading, kind]) =>
        <th key={heading} role="columnheader" scope="col" title={heading} className={kind === 'actions' ? 'workspace-list-actions-cell' : undefined}>{heading}</th>
      )}</tr></thead>
      <tbody role="rowgroup">{labelRows(children)}</tbody>
    </table>
  </div>
}

export function TableText({ value, identifier = false, className }: { value: string; identifier?: boolean; className?: string }) {
  const suffix = identifier && value.length > 10 ? value.match(/[-_/]\d{1,8}$/)?.[0] ?? value.slice(-5) : ''
  return <span title={value} className={[suffix ? 'workspace-list-id' : 'workspace-list-text', className].filter(Boolean).join(' ')}>
    {suffix ? <><span>{value.slice(0, -suffix.length)}</span><span>{suffix}</span></> : value}
  </span>
}

export function TableActions({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  const menu = useRef<HTMLDivElement>(null)
  const hoverOpen = useRef(false)
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!trigger || !menu.current) return
    const doc = trigger.ownerDocument
    const view = doc.defaultView!
    const element = menu.current
    const rect = trigger.getBoundingClientRect()
    element.style.right = `${Math.max(8, view.innerWidth - rect.right)}px`
    if (rect.bottom + element.offsetHeight + 8 <= view.innerHeight)
      element.style.top = `${rect.bottom}px`
    else
      element.style.bottom = `${view.innerHeight - rect.top}px`
    if (!hoverOpen.current) element.querySelector('a')?.focus({ preventScroll: true })

    const close = () => setTrigger(null)
    const outside = (event: Event) => {
      if (!element.contains(event.target as Node) && !trigger.contains(event.target as Node)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      close()
      trigger.focus({ preventScroll: true })
    }
    doc.addEventListener('pointerdown', outside)
    doc.addEventListener('focusin', outside)
    doc.addEventListener('keydown', escape)
    doc.addEventListener(dismissWorkspaceMenus, close)
    view.addEventListener('scroll', close, true)
    view.addEventListener('resize', close)
    return () => {
      doc.removeEventListener('pointerdown', outside)
      doc.removeEventListener('focusin', outside)
      doc.removeEventListener('keydown', escape)
      doc.removeEventListener(dismissWorkspaceMenus, close)
      view.removeEventListener('scroll', close, true)
      view.removeEventListener('resize', close)
    }
  }, [trigger])

  return <>
    <button type="button" aria-label={`Actions for ${label}`} aria-expanded={Boolean(trigger)} aria-controls={trigger ? id : undefined}
      onMouseEnter={event => {
        if (trigger) return
        event.currentTarget.ownerDocument.dispatchEvent(new Event(dismissWorkspaceMenus))
        hoverOpen.current = true
        setTrigger(event.currentTarget)
      }}
      onMouseLeave={event => {
        const next = event.relatedTarget as Node | null
        if (hoverOpen.current && !(next?.nodeType && menu.current?.contains(next))) setTrigger(null)
      }}
      onClick={event => {
        if (trigger && hoverOpen.current) {
          hoverOpen.current = false
          menu.current?.querySelector('a')?.focus({ preventScroll: true })
          return
        }
        if (!trigger) event.currentTarget.ownerDocument.dispatchEvent(new Event(dismissWorkspaceMenus))
        hoverOpen.current = false
        setTrigger(trigger ? null : event.currentTarget)
      }}>⋮</button>
    {trigger && createPortal(
      <div className="workspace-list-action-menu" id={id} ref={menu}
        onMouseLeave={event => {
          const next = event.relatedTarget as Node | null
          if (hoverOpen.current && !(next?.nodeType && trigger.contains(next))) setTrigger(null)
        }}
        onClick={() => setTrigger(null)}>{children}</div>,
      trigger.ownerDocument.body,
    )}
  </>
}
