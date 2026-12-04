export type Store = {
  id: string
  brandId: string
  brandName: string
  mallId: string
  mallName: string
  status: number
  createdAt?: string
  updatedAt?: string
}

export type Project = {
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

export type CreateStoreRequest = {
  brandId: string
  mallId: string
  status: 0 | 1
}

export type CreateProjectRequest = {
  projectNumber: string
  storeId: string
  projectNature: 0 | 1
  projectCategory: 0 | 1
  openingDate: string
  brandNameSnapshot: string
  mallNameSnapshot: string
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
  shopNumber?: string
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
  systemRoleCodes: string[]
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
}

export type UpdateIdentityUserRequest = {
  name: string
  email: string
  jobPositionCode: string
  isActive: boolean
  systemRoleCodes: string[]
}
