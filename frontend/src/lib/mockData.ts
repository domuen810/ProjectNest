import type { DrawingRevisionRecord, ProductionOrderRecord } from '../types'

export const mockDrawingRevisions: DrawingRevisionRecord[] = [
  {
    id: 'mock-drawing-1',
    projectId: 'mock-project-1',
    projectNumber: 'PRJ-2026-001',
    brandName: 'Aurora Beauty',
    mallName: 'Harbour City',
    stage: 'InitialDesign',
    revisionNumber: 'ID-001',
    changeScope: 'FullSet',
    changeReason: 'ClientChange',
    changeSummary: 'Initial design package prepared from the completed site survey.',
    feedbackOrChangeRequest: 'Adjust display plinth depth.',
    affectedPagesOrAreas: null,
    isCurrent: true,
    createdByUserId: 'designer-maya',
    createdAt: '2026-12-04T09:30:00.000Z',
    files: [
      { id: 'mock-drawing-file-1', fileName: 'PRJ-2026-001_Initial-Design.pdf', contentType: 'application/pdf', fileSize: 2457600, role: 'Drawing' },
      { id: 'mock-drawing-file-2', fileName: 'Brand-feedback.pdf', contentType: 'application/pdf', fileSize: 184320, role: 'SupportingFeedback' },
    ],
  },
]

export const mockProductionOrders: ProductionOrderRecord[] = [
  {
    id: 'mock-production-1',
    projectId: 'mock-project-1',
    projectNumber: 'PRJ-2026-001',
    brandName: 'Aurora Beauty',
    mallName: 'Harbour City',
    orderNumber: 'PO-2026-001',
    scope: 'Permanent counter fabrication and packing',
    status: 'InProduction',
    initialDrawingRevisionNumber: 'PO-001',
    initialDrawingStage: 'ProductionOrder',
    currentDrawingRevisionNumber: 'PO-001',
    currentDrawingStage: 'ProductionOrder',
    createdAt: '2026-12-02T03:00:00.000Z',
    updatedAt: '2026-12-07T05:40:00.000Z',
    workshops: [
      { progressId: 'mock-workshop-1', productionOrderId: 'mock-production-1', workshopName: 'Carpentry', status: 'InProgress', reworkHistory: [] },
      { progressId: 'mock-workshop-2', productionOrderId: 'mock-production-1', workshopName: 'Painting', status: 'NotStarted', reworkHistory: [] },
      { progressId: 'mock-workshop-3', productionOrderId: 'mock-production-1', workshopName: 'Glass', status: 'NotStarted', reworkHistory: [] },
      { progressId: 'mock-workshop-4', productionOrderId: 'mock-production-1', workshopName: 'Metal', status: 'NotStarted', reworkHistory: [] },
      { progressId: 'mock-workshop-5', productionOrderId: 'mock-production-1', workshopName: 'Electrical', status: 'NotStarted', reworkHistory: [] },
      { progressId: 'mock-workshop-6', productionOrderId: 'mock-production-1', workshopName: 'Packing & Shipping', status: 'NotStarted', reworkHistory: [] },
    ],
  },
]
