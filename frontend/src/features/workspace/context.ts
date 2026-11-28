import { createContext, useContext } from 'react'
import type { User } from '../../lib/api'
import type { EditorSpec } from '../records/RecordEditor'

export type WorkspaceContextValue = { user: User; t: (value: string) => string; openEditor: (spec: EditorSpec) => void }
export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)
export function useWorkspace() {
  const value = useContext(WorkspaceContext)
  if (!value) throw new Error('The workspace is unavailable.')
  return value
}
