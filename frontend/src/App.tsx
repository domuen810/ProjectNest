import SurveyRegisterPage from './features/surveys/SurveyRegisterPage'
import SurveyPreview from './features/surveys/SurveyPreview'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { useEffect } from 'react'
import AppShell from './layout/AppShell'
import ModulePreviewPage from './features/previews/ModulePreviewPage'
import LoginPage from './features/identity/LoginPage'
import StitchScreen, { DrawingsPreview } from './components/StitchScreen'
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
              <Route index element={<StitchScreen screen="02-company-portfolio-overview" title="02 — Company Portfolio Overview" />} />
              <Route path="projects" element={<StitchScreen screen="03-projects-register" title="03 — Projects Register" />} />
              <Route element={<RequireProjectManager />}>
                <Route path="projects/new" element={<StitchScreen screen="04-create-project" title="04 — Create Project" />} />
              </Route>
              <Route path="projects/:projectId" element={<StitchScreen screen="05-project-overview" title="05 — Project Overview" />} />
              <Route path="project" element={<StitchScreen screen="05-project-overview" title="05 — Project Overview" />} />
              <Route path="stores" element={<StoresPage />} />
              <Route path="directory" element={<DirectoryPage />} />
              <Route path="brands" element={<StitchScreen screen="13-brands-register" title="13 — Brands Register" />} />
              <Route element={<RequireDirectoryManager />}>
                <Route path="contacts/new" element={<StitchScreen screen="15b-create-contact" title="15b — Add Contact" />} />
                <Route path="brands/new" element={<StitchScreen screen="13b-create-brand" title="13b — Create Brand" />} />
                <Route path="malls/new" element={<StitchScreen screen="14b-create-mall" title="14b — Create Mall" />} />
              </Route>
              <Route path="malls" element={<StitchScreen screen="14-malls-register" title="14 — Malls Register" />} />
              <Route path="contacts" element={<StitchScreen screen="15-contacts-register" title="15 — Saved Contacts Register" />} />
              <Route path="surveys/work-orders/:workOrderId" element={<SurveyPreview />} />
              <Route path="surveys" element={<SurveyRegisterPage />} />
              <Route path="drawings" element={<DrawingsPreview />} />
              <Route path="drawings/new" element={<CreateDrawingRevisionPage />} />
              <Route path="production" element={<ProductionRegisterPage />} />
              <Route path="production/new" element={<CreateProductionOrderPage />} />
              <Route path="production/:orderId" element={<ProductionOrderDetailPage />} />
              <Route element={<RequireAdministrator />}>
                <Route path="organization" element={<StitchScreen screen="16-administration" title="16 — Administration" />} />
                <Route path="organization/new" element={<StitchScreen screen="16b-invite-user" title="16b — Create User" />} />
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
