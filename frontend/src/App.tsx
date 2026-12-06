import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import AppShell from './layout/AppShell'
import DashboardPage from './features/dashboard/DashboardPage'
import DirectoryPage from './features/directory/DirectoryPage'
import ModulePreviewPage from './features/previews/ModulePreviewPage'
import ProjectCreatePage from './features/projects/ProjectCreatePage'
import ProjectDetailPage from './features/projects/ProjectDetailPage'
import ProjectsPage from './features/projects/ProjectsPage'
import StoresPage from './features/stores/StoresPage'
import SurveyWorkspacePage from './features/surveys/SurveyWorkspacePage'
import LoginPage from './features/identity/LoginPage'
import OrganizationPage from './features/identity/OrganizationPage'
import { IdentityProvider } from './features/identity/IdentityContext'
import {
  RequireAdministrator,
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
              <Route path="stores" element={<StoresPage />} />
              <Route path="directory" element={<DirectoryPage />} />
              <Route path="contacts" element={<ModulePreviewPage module="contacts" />} />
              <Route path="surveys" element={<SurveyWorkspacePage />} />
              <Route path="drawings" element={<ModulePreviewPage module="drawings" />} />
              <Route path="production" element={<ModulePreviewPage module="production" />} />
              <Route element={<RequireAdministrator />}>
                <Route path="organization" element={<OrganizationPage />} />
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
