export type Store = {
  id: string
  brandId: string
  brandName: string
  mallId: string
  mallName: string
  storeCode: string | null
  shopNumber: string | null
  storeType: 0 | 1 | null
  status: number
  createdAt?: string
  updatedAt?: string
}

export type Project = {
  responsibleDesignerName?: string | null
  productionStatus?: string | null
  id: string
  projectNumber: string
  storeId: string
  projectNature: number
  projectCategory: number
  openingDate: string
  brandNameSnapshot: string
  mallNameSnapshot: string
  brandPaymentPercentage: number
  mallPaymentPercentage: number
  status: number
  responsibleDesignerId?: string | null
  initialArea?: number | null
  measuredArea?: number | null
  floor?: string | null
  shopNumber?: string | null
  initialRequirements?: string | null
  counterType?: number | null
  hasIntegratedBeautyRoom?: boolean | null
  requiresTemporaryCounter?: boolean
  temporaryCounterNotes?: string | null
  hasExistingCounter?: boolean | null
  existingCounterLocationRelation?: number | null
  requiresExistingCounterRemoval?: boolean
  existingCounterRemovalReason?: string | null
  brandContactName?: string | null
  brandContactPosition?: string | null
  brandContactPhone?: string | null
  brandContactEmail?: string | null
  mallContactName?: string | null
  mallContactPosition?: string | null
  mallContactPhone?: string | null
  mallContactEmail?: string | null
  createdAt?: string
  updatedAt?: string
}

export type TimelineStageStatus =
  | 'NotStarted'
  | 'InProgress'
  | 'Completed'
  | 'Blocked'
  | 'Planned'

export type TimelineStoredFile = {
  id: string
  originalFileName: string
  contentType: string
  fileSize: number
  uploadedAt: string
}

export type SurveyVisitFile = {
  category: string
  file: TimelineStoredFile
}

export type SurveyPersonnel = {
  name: string
  phone: string
}

export type SurveyVisit = {
  id: string
  surveyType: string
  status: string
  plannedDate: string
  actualVisitDate: string | null
  createdAt: string
  updatedAt: string
  findings: string | null
  noResultReason: string | null
  notes: string | null
  confirmedAt: string | null
  confirmedByDesignerName: string | null
  personnel: SurveyPersonnel[]
  files: SurveyVisitFile[]
  visitReportFile: TimelineStoredFile | null
}

export type SurveyWorkOrder = {
  id: string
  surveyNumber: number
  surveyType: string
  status: string
  plannedSurveyDate: string | null
  createdAt: string
  updatedAt: string
  createdByName: string | null
  notes: string | null
  finalSurveyReportFile: TimelineStoredFile | null
  visits: SurveyVisit[]
}

export type SurveyProjectOption = {
  id: string
  projectNumber: string
  brandNameSnapshot: string
  mallNameSnapshot: string
  responsibleDesignerId: string | null
  responsibleDesignerName: string | null
  openingDate: string
  initialArea: number | null
  measuredArea: number | null
  floor: string | null
  shopNumber: string | null
  mallContactName: string | null
  mallContactPosition: string | null
  mallContactPhone: string | null
  mallContactEmail: string | null
  mallCity: string
  mallAddress: string
  hasUnfinishedWorkOrder: boolean
  hasNonCancelledWorkOrder: boolean
  canManageSurveys: boolean
}

export type SurveyWorkspaceRecord = {
  projectId: string
  projectNumber: string
  brandNameSnapshot: string
  mallNameSnapshot: string
  workOrder: SurveyWorkOrder
}

export type SurveyWorkspace = {
  personnelNames?: string[]
  projects: SurveyProjectOption[]
  workOrders: SurveyWorkspaceRecord[]
  canOverrideResponsibleDesigner: boolean
  canDeleteWorkOrders: boolean
}

export type DrawingRevisionFile = {
  fileRole: string
  file: TimelineStoredFile
}

export type DrawingRevision = {
  id: string
  stage: string
  revisionNumber: string
  isCurrent: boolean
  createdAt: string
  changeScope: string
  changeReason: string
  changeSummary: string | null
  feedbackOrChangeRequest: string | null
  affectedPagesOrAreas: string | null
  files: DrawingRevisionFile[]
}

export type ProductionWorkshopProgress = {
  workshopName: string
  status: string
  lastChangedAt: string | null
  lastChangedByName: string | null
}

export type ProductionOrder = {
  id: string
  orderNumber: string
  scope: string
  status: string
  createdAt: string
  updatedAt: string
  currentDrawingRevisionNumber: string | null
  workshopProgress: ProductionWorkshopProgress[]
}

export type ProjectLifecycleTimeline = {
  projectCreatedAt: string
  responsibleDesignerName: string | null
  surveyStatus: Exclude<TimelineStageStatus, 'Planned'>
  designStatus: Exclude<TimelineStageStatus, 'Planned'>
  productionStatus: Exclude<TimelineStageStatus, 'Planned'>
  surveyWorkOrders: SurveyWorkOrder[]
  drawingRevisions: DrawingRevision[]
  productionOrders: ProductionOrder[]
}

export type CreateStoreRequest = {
  brandId: string
  mallId: string
  shopNumber: string
  storeType: 0 | 1
  status: 0 | 1
}
export type UpdateStoreIdentityRequest = Pick<CreateStoreRequest, 'shopNumber' | 'storeType'>

export type ProjectBrandOption = { id: string; name: string; code: string }
export type ProjectMallOption = { id: string; name: string; code: string; city: string }

export type DrawingFileRecord = { id: string; fileName: string; contentType: string; fileSize: number; role: string }
export type DesignApprovalRecord = { approvedBy: string; approvedAt: string; drawingRevisionId: string; revisionNumber: string }
export type DrawingRevisionRecord = {
  id: string; projectId: string; projectNumber: string; brandName: string; mallName: string
  stage: string; revisionNumber: string; changeScope: string; changeReason: string
  changeSummary: string | null; feedbackOrChangeRequest: string | null; affectedPagesOrAreas: string | null
  isCurrent: boolean; createdByUserId: string; createdByName: string; createdAt: string; files: DrawingFileRecord[]
}
export type ReworkRecordView = {
  id: string; progressId: string; reason: string; note: string | null
  recordedByUserId: string; recordedByName: string; recordedAt: string; photos?: WorkshopPhoto[]
}
export type WorkshopProgressRecord = {
  progressId: string; productionOrderId: string; workshopName: string; status: string
  responsibleUserId: string | null; responsibleUserName: string | null; notes: string | null; confirmedAt: string | null
  actualStartedAt: string | null; expectedCompletionDate: string | null; photos: WorkshopPhoto[]
  reworkHistory: ReworkRecordView[]
  history: { id: string; previousStatus: string; newStatus: string; changedAt: string; changedBy: string; notes: string | null }[]
  events: { id: string; type: string; actor: string; assignee: string | null; recordedAt: string }[]
}
export type WorkshopPhoto = {
  id: string; fileName: string; contentType: string; fileSize: number
}
export type ProductionMilestone = {
  id: string; type: 'Preassembly' | 'FirstQuality' | 'FinalQuality' | 'FinalApproval'
  outcome: 'Passed' | 'Failed' | 'Completed' | 'Approved'; recordedByName: string; recordedAt: string; note: string | null
}
export type ProductionReadiness = {
  preassemblyReady: boolean; preassemblyPassed: boolean; allWorkshopsAccounted: boolean
  finalQualityCompleted: boolean; canApproveFinal: boolean
}
export type ProductionDrawingAdoption = {
  id: string; previousRevisionId: string; previousRevisionNumber: string; adoptedRevisionId: string
  adoptedRevisionNumber: string; adoptedByName: string; adoptedAt: string
}
export type ProductionOrderRecord = {
  id: string; projectId: string; projectNumber: string; brandName: string; mallName: string
  orderNumber: string; scope: string; status: string
  initialDrawingRevisionId: string; currentDrawingRevisionId: string; createdByName: string; updatedByName: string
  initialDrawingRevisionNumber: string; initialDrawingStage: string
  currentDrawingRevisionNumber: string; currentDrawingStage: string
  createdAt: string; updatedAt: string; workshops: WorkshopProgressRecord[]
  drawingAdoptions: ProductionDrawingAdoption[]
  milestones?: ProductionMilestone[]
  readiness?: ProductionReadiness | null
}

export type CreateProjectRequest = {
  brandId: string
  mallId: string
  storeId: string
  projectNature: 0 | 1
  projectCategory: 0 | 1
  openingDate: string
  brandPaymentPercentage: number
  mallPaymentPercentage: number
  mallContactName?: string
  mallContactPhone?: string
  counterType?: 0 | 1 | 2 | 3
  hasIntegratedBeautyRoom?: boolean
  requiresTemporaryCounter: boolean
  temporaryCounterNotes?: string
  hasExistingCounter: boolean
  existingCounterLocationRelation?: 0 | 1
  requiresExistingCounterRemoval: boolean
  existingCounterRemovalReason?: string
  initialArea?: number
  measuredArea?: number
  floor?: string
  initialRequirements?: string
  responsibleDesignerId?: string
  brandContactName?: string
  brandContactPosition?: string
  brandContactPhone?: string
  brandContactEmail?: string
  mallContactPosition?: string
  mallContactEmail?: string
}

export type IdentityUser = {
  id: string
  name: string
  email: string
  jobPositionCode: string
  jobPositionName: string
  isActive: boolean
  hasLoginAccount: boolean
  lastActiveAt: string | null
  systemRoleCodes: string[]
  milestonePermissionCodes: string[]
  permissions: string[]
}

export type SystemRole = {
  code: string
  name: string
}

export type JobPosition = {
  code: string
  name: string
}

export type CreateIdentityUserRequest = {
  name: string
  email: string
  password: string
  jobPositionCode: string
  systemRoleCodes: string[]
  milestonePermissionCodes: string[]
}

export type UpdateIdentityUserRequest = {
  name: string
  email: string
  jobPositionCode: string
  isActive: boolean
  systemRoleCodes: string[]
  milestonePermissionCodes: string[]
}

export type RegisterProject = Pick<Project, 'id' | 'projectNumber' | 'brandNameSnapshot' | 'mallNameSnapshot' |
  'responsibleDesignerId' | 'status' | 'openingDate' | 'shopNumber' | 'createdAt'> & {
  responsibleDesignerName: string | null
  approval: DesignApprovalRecord | null
  hasEngineeringAssignment: boolean
  hasFactoryAssignment: boolean
  hasQualityControlAssignment: boolean
  hasProductionOrder: boolean
  currentDrawings: { id: string; stage: string; revisionNumber: string; hasProductionFiles: boolean }[]
}
