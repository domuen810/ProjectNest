import { useLocation } from 'react-router-dom'
import DrawingRegister from '../features/drawings/DrawingRegister'
import { ProjectDrawingsPage } from '../features/drawings/DrawingPages'
export default function DrawingsPreview() {
  const params = new URLSearchParams(useLocation().search)
  const projectId = params.get('projectId')
  return projectId
    ? <ProjectDrawingsPage projectId={projectId} />
    : <div className="native-register"><div className="space-y-6"><DrawingRegister /></div></div>
}
