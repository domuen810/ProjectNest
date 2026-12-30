import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import ProjectTabs from '../../components/ProjectTabs'
import type { SurveyWorkspace } from '../../types'
import SurveyEditor from './SurveyEditor'
import { surveyPreviewUrl } from './surveyTypes'
import { bindSurveyRegister } from './surveyRegister'

export default function SurveyRegisterPage() {
  const [params] = useSearchParams()
  const projectId = params.get('projectId') || ''
  return <Register key={projectId} projectId={projectId} />
}

function Register({ projectId }: { projectId: string }) {
  const root = useRef<HTMLDivElement>(null)
  const rowTemplate = useRef<HTMLTemplateElement>(null)
  const navigate = useNavigate()
  const [project, setProject] = useState<SurveyWorkspace['projects'][number]>()
  const [creation, setCreation] = useState<{ workspace: SurveyWorkspace; projectId: string }>()
  useEffect(() => {
    const controller = new AbortController()
    rowTemplate.current!.innerHTML = `<tr class="cursor-pointer hover:bg-surface-container-low transition-colors duration-150">
<td class="workspace-list-regular px-2 py-3 text-body-md font-body-md text-on-surface whitespace-nowrap"></td>
<td class="workspace-list-regular px-2 py-3 text-body-md font-body-md text-on-surface whitespace-nowrap"><a target="_top" class="hover:underline"></a></td>
<td class="px-2 py-3 text-body-sm font-body-sm text-on-surface whitespace-nowrap">
<div></div>
<div class="text-on-surface-variant text-label-sm font-label-sm"></div>
</td>
<td class="px-2 py-3 whitespace-nowrap">
<span class="inline-flex items-center survey-status" title="Read-only visit status"></span>
</td>
<td class="px-2 py-3 text-body-sm font-body-sm text-on-surface-variant whitespace-nowrap"></td>
<td class="px-2 py-3 text-body-sm font-body-sm text-on-surface whitespace-nowrap"></td>
<td class="px-2 py-3 whitespace-nowrap">
<span class="inline-flex items-center px-2 py-0.5 rounded-lg bg-surface-container text-on-surface-variant text-label-sm font-label-sm"></span>
</td>
<td class="px-2 py-3 text-center whitespace-nowrap">
<button type="button" class="p-1.5 rounded-xl text-on-surface-variant hover:bg-surface-container" aria-controls="survey-actions" aria-expanded="false">⋮</button>
</td>
</tr>
`
    void bindSurveyRegister(root.current!, projectId || null,
      (workspace, id) => setCreation({ workspace, projectId: id }), controller.signal, setProject)
    return () => controller.abort()
  }, [projectId])

  return <div className="native-survey">
    {projectId && <div id="project-sections"><ProjectTabs projectId={projectId} project={project} active="Surveys" /></div>}
    <div ref={root}>
      <main className="flex-1 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
      <div className="flex flex-col gap-1">
      <div className="workspace-register-heading">
      <h2 className="workspace-register-title">Surveys</h2>
      <span className="workspace-record-count" id="survey-count" role="status" aria-label="Surveys count" hidden></span>
      </div>
      </div>
      <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
      <button type="button" disabled id="create-survey" aria-haspopup="dialog" className="hover:bg-[#dc2626] hover:text-white inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-on-primary text-label-lg font-label-lg transition-colors duration-150">
      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
      <span>Create Work Order</span>
      </button>
      </div>
      </div>
      <section aria-label="Search and Filters" className="workspace-register-card bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-3">
      <div className="relative flex-1">
      <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
      <input className="form-input w-full pl-10 pr-4 py-2 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-md font-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20 transition-colors" placeholder="Search by Survey No., Project No., Brand, or Mall..." type="search" aria-label="Search surveys" />
      </div>
      <button aria-expanded="false" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-label-lg font-label-lg text-on-surface hover:bg-surface-container transition-colors duration-150" id="toggle-advanced-filters" type="button">
      <span className="material-symbols-outlined" aria-hidden="true" data-icon="tune">tune</span>
      <span>Filters</span>
      </button>
      </div>
      <div id="survey-filters" hidden className="hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-visitType" className="text-label-sm font-label-sm text-on-surface-variant">Visit Type</label>
      <select id="filter-visitType" name="visitType" className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Visit Types</option>
      </select>
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-visitStatus" className="text-label-sm font-label-sm text-on-surface-variant">Visit Status</label>
      <select id="filter-visitStatus" name="visitStatus" className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Visit Statuses</option>
      </select>
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-plannedDate" className="text-label-sm font-label-sm text-on-surface-variant">Planned Date</label>
      <input id="filter-plannedDate" type="date" className="form-input w-full min-w-0 px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20" />
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-brand" className="text-label-sm font-label-sm text-on-surface-variant">Brand</label>
      <select id="filter-brand" name="brand" className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Brands</option>
      </select>
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-mall" className="text-label-sm font-label-sm text-on-surface-variant">Mall</label>
      <select id="filter-mall" name="mall" className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Malls</option>
      </select>
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-projectId" className="text-label-sm font-label-sm text-on-surface-variant">Project No.</label>
      <select id="filter-projectId" name="projectId" className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Projects</option>
      </select>
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-designer" className="text-label-sm font-label-sm text-on-surface-variant">Designer</label>
      <select id="filter-designer" name="designer" className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Designers</option>
      </select>
      </div>
      <div className="flex flex-col gap-1 sm:col-span-2">
      <label htmlFor="filter-report" className="text-label-sm font-label-sm text-on-surface-variant">Report</label>
      <select id="filter-report" name="report" className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Reports</option>
      </select>
      </div>
      </div>
      <div id="active-chips-row" hidden>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant has-[.filter-chip]:col-span-full">
      <span className="text-label-sm font-label-sm text-on-surface-variant mr-1">Active filters:</span>
      <button className="ml-2 text-label-md font-label-md text-on-surface hover:underline" id="clear-all-filters" type="button">Clear all</button>
      </div>
      </div>
      </div>
      </section>
      <section aria-label="Survey Work Orders Register" className="workspace-list-card bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden">
      <div className="workspace-list-frame" role="region" aria-label="Surveys"><table data-list-columns="project-id survey-id visit status date person flag actions" className="workspace-list-table w-full text-left border-collapse data-table">
      <thead>
      <tr className="bg-surface-container border-b border-outline-variant">
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Proj. No.</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Survey No.</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Visit Type</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Status</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Planned Date</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Personnel</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Report</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider text-center whitespace-nowrap">Actions</th>
      </tr>
      </thead>
      <tbody className="divide-y divide-outline-variant">
      <template id="survey-row" ref={rowTemplate}>
      </template>
      </tbody>
      </table>
      </div>
      <div id="survey-pagination" className="workspace-list-footer flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 bg-surface-container-low border-t border-outline-variant">
      <span className="text-body-sm font-body-sm text-on-surface-variant">Loading…</span>
      <div className="flex items-center gap-1.5">
      <button className="px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-label-md font-label-md text-on-surface-variant hover:bg-surface-container transition-colors" type="button" aria-label="Previous"><span className="material-symbols-outlined pagination-arrow" aria-hidden="true">chevron_left</span></button>
      <button className="px-3 py-1.5 rounded-lg text-label-md font-label-md font-semibold text-[#09090b] bg-[#e4e4e7]/75 border border-[#d4d4d8]" type="button">
                      1
                    </button>
      <button className="px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-label-md font-label-md text-on-surface-variant hover:bg-surface-container transition-colors" type="button">
                      2
                    </button>
      <button className="px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-label-md font-label-md text-on-surface-variant hover:bg-surface-container transition-colors" type="button" aria-label="Next"><span className="material-symbols-outlined pagination-arrow" aria-hidden="true">chevron_right</span></button>
      </div>
      </div>
      </section>
      </main>
      <div id="survey-actions" hidden className="fixed z-50 w-40 rounded-xl border border-outline-variant bg-surface-container-lowest py-1 text-left shadow-sm">
      <a target="_top" className="block w-full px-3.5 py-2 text-left text-body-sm text-on-surface hover:bg-surface-container">View</a>
      <a data-workspace-action="" target="_top" className="block w-full px-3.5 py-2 text-left text-body-sm text-on-surface hover:bg-surface-container">Edit</a>
      <button type="button" className="w-full px-3.5 py-2 text-left text-body-sm text-on-surface hover:bg-surface-container">Cancel Work Order</button>
      </div>
      <dialog id="survey-dialog" aria-labelledby="survey-title" className="m-auto rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface w-full max-w-lg p-6 backdrop:bg-black/30">
      <form className="space-y-4 text-body-sm">
      <h2 id="survey-title" className="text-title-lg font-title-lg"></h2>
      <p>Cancel this survey work order and its unfinished visits? The records will remain in the survey history.</p>
      <p role="alert" className="text-error" hidden></p>
      <div className="flex justify-end gap-2">
      <button type="button" className="rounded-xl border border-outline-variant px-4 py-2">Back</button>
      <button type="submit" className="rounded-xl bg-primary text-on-primary px-4 py-2">Cancel Work Order</button>
      </div>
      </form>
      </dialog>
    </div>
    {creation && <SurveyEditor workspace={creation.workspace} target={{ mode: 'create', projectId: creation.projectId }}
      onClose={() => setCreation(undefined)} onSaved={record => navigate(surveyPreviewUrl(record.workOrder.id))} />}
  </div>
}
