import { contextBridge, ipcRenderer } from 'electron'
import type {
  ScanMode,
  ScanProgress,
  ScanSnapshot,
  ScanStartRequest,
  TrashResult
} from '../shared/types'

export interface ITrashApi {
  startScan: (request?: ScanMode | ScanStartRequest) => Promise<ScanSnapshot>
  cancelScan: () => Promise<boolean>
  getSnapshot: () => Promise<ScanSnapshot | null>
  onProgress: (cb: (progress: ScanProgress) => void) => () => void
  revealInFinder: (path: string) => Promise<boolean>
  canTrash: (path: string) => Promise<TrashResult>
  moveToTrash: (path: string) => Promise<TrashResult>
  moveToTrashMany: (paths: string[]) => Promise<TrashResult[]>
}

function normalizeRequest(
  request?: ScanMode | ScanStartRequest
): ScanStartRequest {
  if (request == null) return { mode: 'hotspots' }
  if (typeof request === 'string') return { mode: request }
  return request
}

const api: ITrashApi = {
  startScan: (request) =>
    ipcRenderer.invoke('scan:start', normalizeRequest(request)),
  cancelScan: () => ipcRenderer.invoke('scan:cancel'),
  getSnapshot: () => ipcRenderer.invoke('scan:snapshot'),
  onProgress: (cb) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      progress: ScanProgress
    ): void => {
      cb(progress)
    }
    ipcRenderer.on('scan:progress', listener)
    return () => ipcRenderer.removeListener('scan:progress', listener)
  },
  revealInFinder: (path) => ipcRenderer.invoke('shell:reveal', path),
  canTrash: (path) => ipcRenderer.invoke('shell:canTrash', path),
  moveToTrash: (path) => ipcRenderer.invoke('shell:trashItem', path),
  moveToTrashMany: (paths) => ipcRenderer.invoke('shell:trashItems', paths)
}

contextBridge.exposeInMainWorld('iTrash', api)
