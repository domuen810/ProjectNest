import { Children, cloneElement, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { dismissWorkspaceMenus } from '../lib/popupDismissal'

type ColumnKind = 'project-id' | 'survey-id' | 'order-id' | 'store-id' | 'code' | 'status' | 'flag' | 'progress'
  | 'date' | 'datetime' | 'actions' | 'revision' | 'name' | 'person' | 'description' | 'contact' | 'category'
export type WorkspaceColumn = readonly [heading: string, kind: ColumnKind]

export const workspacePageSize = 25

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
    if (table.current) return observeColumns(table.current)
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

export function TableActions({ label, children, variant }: { label: string; children: ReactNode; variant?: 'directory' }) {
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
    if (!hoverOpen.current) element.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true })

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
    <button type="button" className={variant === 'directory' ? 'directory-trigger' : undefined}
      aria-label={`Actions for ${label}`} aria-expanded={Boolean(trigger)} aria-controls={trigger ? id : undefined}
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
          menu.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true })
          return
        }
        if (!trigger) event.currentTarget.ownerDocument.dispatchEvent(new Event(dismissWorkspaceMenus))
        hoverOpen.current = false
        setTrigger(trigger ? null : event.currentTarget)
      }}>⋮</button>
    {trigger && createPortal(
      <div className={variant === 'directory' ? 'directory-menu' : 'workspace-list-action-menu'} id={id} ref={menu}
        onMouseLeave={event => {
          const next = event.relatedTarget as Node | null
          if (hoverOpen.current && !(next?.nodeType && trigger.contains(next))) setTrigger(null)
        }}
        onClick={() => setTrigger(null)}>{children}</div>,
      trigger.ownerDocument.body,
    )}
  </>
}

const exampleDate = new Date(2026, 8, 28, 23, 58);
const dateFormat = { year: 'numeric', month: 'short', day: 'numeric' } as const;
// Widths include cell padding. Only open-ended fields absorb space beyond their preferred width.
const columnWidths = {
  'project-id': { min: 112, preferred: 170, grow: 2 },
  'survey-id': { min: 152, preferred: 212, grow: 2 },
  'order-id': { min: 128, preferred: 184, grow: 2 },
  'store-id': { min: 128, preferred: 184, grow: 2 },
  code: { min: 80, preferred: 104, grow: 1 },
  name: { min: 100, preferred: 180, grow: 3 },
  person: { min: 90, preferred: 148, grow: 2 },
  position: { min: 108, preferred: 168, grow: 2 },
  description: { min: 120, preferred: 192, grow: 3 },
  contact: { min: 112, preferred: 168, grow: 2 },
  phone: { min: 124, samples: ['+1-888-888-8888'] },
  category: { min: 96, preferred: 136 },
  visit: { min: 116, preferred: 174 },
  revision: { min: 72, preferred: 114 },
  progress: { min: 104, preferred: 148, grow: 2 },
  status: { min: 100 },
  flag: { min: 72 },
  date: { min: 92, samples: ['8888-88-88', new Intl.DateTimeFormat(undefined, dateFormat).format(exampleDate)] },
  datetime: { min: 144, samples: [new Intl.DateTimeFormat(undefined, { ...dateFormat, hour: 'numeric', minute: '2-digit' }).format(exampleDate)] },
  actions: { min: 64 },
};

export function observeColumns(table: HTMLTableElement) {
  const view = table.ownerDocument.defaultView!;
  const frame = table.closest<HTMLElement>('.workspace-list-frame')!;
  if (!frame || !view?.ResizeObserver) return;

  const measure = table.ownerDocument.createElement('canvas').getContext('2d');
  if (!measure) return;
  const cols = Array.from(table.querySelectorAll<HTMLTableColElement>(':scope > colgroup > col'));
  const headers = Array.from(table.tHead?.rows[0]?.cells ?? []);
  if (!cols.length || cols.length !== headers.length) return;

  const fonts = table.ownerDocument.fonts;
  let animationFrame: number | undefined;
  let lastWidth: number | undefined;
  let limits: ReturnType<typeof measureLimits> | undefined;

  const measureLimits = () => {
    const bodyFont = view.getComputedStyle(table);
    return cols.map((col, index) => {
      const rule: { min: number; preferred?: number; grow?: number; samples?: string[] } = columnWidths[col.dataset.listCol as keyof typeof columnWidths] ?? columnWidths.category;
      const header = headers[index];
      const style = view.getComputedStyle(header);
      const label = (header.textContent ?? '').trim().toUpperCase();
      const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      measure.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const headingWidth = measure.measureText(label).width + (parseFloat(style.letterSpacing) || 0) * label.length;
      measure.font = `400 13px ${bodyFont.fontFamily}`;
      const contentWidth = rule.samples ? Math.max(...rule.samples.map(sample => measure.measureText(sample).width)) + 16 : 0;
      const min = Math.max(rule.min, Math.ceil(headingWidth + padding + 2), Math.ceil(contentWidth + 2));
      return { min, preferred: Math.max(min, rule.preferred ?? min), grow: rule.grow ?? 0 };
    });
  }

  function layout() {
    const available = frame.clientWidth;
    if (!available || available === lastWidth) return;
    lastWidth = available;
    limits ??= measureLimits();
    const minimum = limits.reduce((sum, col) => sum + col.min, 0);
    table.classList.toggle('workspace-list-stacked', available < minimum);
    if (available < minimum) return;

    const deficit = limits.reduce((sum, col) => sum + col.preferred - col.min, 0);
    const needed = Math.min(available - minimum, deficit);
    const extra = available - minimum - needed;
    const growth = limits.reduce((sum, col) => sum + col.grow, 0);
    cols.forEach((col, index) => {
      const limit = limits![index];
      const preferredGrowth = deficit ? needed * (limit.preferred - limit.min) / deficit : 0;
      const extraGrowth = growth ? extra * limit.grow / growth : extra / cols.length;
      col.style.width = `${limit.min + preferredGrowth + extraGrowth}px`;
    });
  }

  function schedule() {
    if (animationFrame !== undefined) return;
    animationFrame = view.requestAnimationFrame(() => {
      animationFrame = undefined;
      layout();
    });
  }

  function fontsChanged() {
    limits = undefined;
    lastWidth = undefined;
    schedule();
  }

  const observer = new view.ResizeObserver(schedule);
  observer.observe(frame);
  fonts?.addEventListener('loadingdone', fontsChanged);
  layout();
  return () => {
    observer.disconnect();
    fonts?.removeEventListener('loadingdone', fontsChanged);
    if (animationFrame !== undefined) view.cancelAnimationFrame(animationFrame);
  };
}
