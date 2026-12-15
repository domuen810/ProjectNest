import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import AppShell from './layout/AppShell'
import ModulePreviewPage from './features/previews/ModulePreviewPage'
import LoginPage from './features/identity/LoginPage'
import StitchScreen from './components/StitchScreen'
import DevelopmentEnvironmentIndicator from './components/DevelopmentEnvironmentIndicator'
import StoresPage from './features/stores/StoresPage'
import DirectoryPage from './features/directory/DirectoryPage'
import { IdentityProvider } from './features/identity/IdentityContext'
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
        <p>This workspace does not have a page at this address.</p>
        <Link className="button button-primary button-small" to="/">Return to overview</Link>
      </div>
    </div>
  )
}

export default function App() {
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
                <Route path="brands/new" element={<StitchScreen screen="13b-create-brand" title="13b — Create Brand" />} />
                <Route path="malls/new" element={<StitchScreen screen="14b-create-mall" title="14b — Create Mall" />} />
              </Route>
              <Route path="malls" element={<StitchScreen screen="14-malls-register" title="14 — Malls Register" />} />
              <Route path="contacts" element={<StitchScreen screen="15-contacts-register" title="15 — Saved Contacts Register" />} />
              <Route path="contacts/new" element={<StitchScreen screen="15b-create-contact" title="15b — Add Contact" />} />
              <Route path="surveys/work-orders/:workOrderId" element={<StitchScreen screen="07-survey-detail" title="07 — Survey Work Order Detail" />} />
              <Route path="surveys" element={<StitchScreen screen="06-surveys-register" title="06 — Surveys Register" />} />
              <Route path="drawings" element={<StitchScreen screen="08-project-drawings" title="08 — Project Drawings with Design Approval" />} />
              <Route path="drawings/new" element={<StitchScreen screen="09-create-drawing" title="09 — Create Drawing Revision" />} />
              <Route path="production" element={<StitchScreen screen="10-production-register" title="10 — Production Register" />} />
              <Route path="production/new" element={<StitchScreen screen="10b-create-production-order" title="10b — Create Production Order" />} />
              <Route path="production/:orderId" element={<StitchScreen screen="11-production-detail" title="11 — Production Order Detail" />} />
              <Route element={<RequireAdministrator />}>
                <Route path="organization" element={<StitchScreen screen="16-administration" title="16 — Administration" />} />
                <Route path="organization/new" element={<StitchScreen screen="16b-invite-user" title="16b — Invite User" />} />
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
