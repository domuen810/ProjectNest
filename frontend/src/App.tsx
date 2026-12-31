import OrganizationPage from './features/identity/OrganizationPage'
import ProjectDetailPage from './features/projects/ProjectDetailPage'
import ProjectCreatePage from './features/projects/ProjectCreatePage'
import ProjectsPage from './features/projects/ProjectsPage'
import DashboardPage from './features/dashboard/DashboardPage'
import ContactRegister from './features/directory/ContactRegister'
import DirectoryRegister from './features/directory/DirectoryRegister'
import SurveyRegisterPage from './features/surveys/SurveyRegisterPage'
import SurveyPreview from './features/surveys/SurveyPreview'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { useEffect } from 'react'
import AppShell from './layout/AppShell'
import ModulePreviewPage from './features/previews/ModulePreviewPage'
import LoginPage from './features/identity/LoginPage'
import DrawingsPreview from './components/DrawingsPreview'
import { CreateDrawingRevisionPage } from './features/drawings/DrawingPages'
import { CreateProductionOrderPage, ProductionOrderDetailPage, ProductionRegisterPage } from './features/production/ProductionPages'
import DevelopmentEnvironmentIndicator from './components/DevelopmentEnvironmentIndicator'
import StoresPage from './features/stores/StoresPage'
import DirectoryPage from './features/directory/DirectoryPage'
import { IdentityProvider } from './features/identity/IdentityContext'
import { bindPopupDismissal } from './lib/popupDismissal'
import {
  RequireAdministrator,
  RequireDirectoryManager,
  RequireIdentity,
  RequireProjectManager,
} from './features/identity/RequireIdentity'
import {
  BlueprintPrototype,
  PrototypeDashboard,
  PrototypeProjectDetail,
  PrototypeProjects,
} from './prototype/BlueprintPrototype'

function NotFoundPage() {
  return (
    <div className="page-stack">
      <div className="empty-state panel">
        <span className="empty-state-mark" aria-hidden="true">?</span>
        <h1>Page not found</h1>
        <Link className="button button-primary button-small" to="/">Return to overview</Link>
      </div>
    </div>
  )
}

export default function App() {
  useEffect(() => bindPopupDismissal(document), [])

  return (
    <IdentityProvider>
      <BrowserRouter>
        <DevelopmentEnvironmentIndicator />
        <Routes>
          <Route path="login" element={<LoginPage />} />
          <Route path="prototype" element={<BlueprintPrototype />}>
            <Route index element={<PrototypeDashboard />} />
            <Route path="projects" element={<PrototypeProjects />} />
            <Route path="projects/:projectId" element={<PrototypeProjectDetail />} />
          </Route>
          <Route element={<RequireIdentity />}>
            <Route element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="projects" element={<ProjectsPage />} />
              <Route element={<RequireProjectManager />}>
                <Route path="projects/new" element={<ProjectCreatePage />} />
              </Route>
              <Route path="projects/:projectId" element={<ProjectDetailPage />} />
              <Route path="project" element={<ProjectDetailPage />} />
              <Route path="stores" element={<StoresPage />} />
              <Route path="directory" element={<DirectoryPage />} />
              <Route path="brands" element={<DirectoryRegister key="brand" kind="brand" />} />
              <Route element={<RequireDirectoryManager />}>
                <Route path="contacts/new" element={<ContactRegister key="new-contact" creating />} />
                <Route path="brands/new" element={<DirectoryRegister key="brand" kind="brand" creating />} />
                <Route path="malls/new" element={<DirectoryRegister key="mall" kind="mall" creating />} />
              </Route>
              <Route path="malls" element={<DirectoryRegister key="mall" kind="mall" />} />
              <Route path="contacts" element={<ContactRegister />} />
              <Route path="surveys/work-orders/:workOrderId" element={<SurveyPreview />} />
              <Route path="surveys" element={<SurveyRegisterPage />} />
              <Route path="drawings" element={<DrawingsPreview />} />
              <Route path="drawings/new" element={<CreateDrawingRevisionPage />} />
              <Route path="production" element={<ProductionRegisterPage />} />
              <Route path="production/new" element={<CreateProductionOrderPage />} />
              <Route path="production/:orderId" element={<ProductionOrderDetailPage />} />
              <Route element={<RequireAdministrator />}>
                <Route path="organization" element={<OrganizationPage />} />
                <Route path="organization/new" element={<OrganizationPage />} />
              </Route>
              <Route path="future" element={<ModulePreviewPage module="future" />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </IdentityProvider>
  )
}
