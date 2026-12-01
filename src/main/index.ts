import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { join, resolve } from 'node:path'
import { ScanOrchestrator } from '../core'
import { moveToTrash } from '../core/trashService'
import type { ScanMode, ScanStartRequest } from '../shared/types'

// macOS 15+/26 GPU helper crashes are common with unsigned Electron builds.
// Software rendering keeps the window alive.
app.disableHardwareAcceleration()
app.commandLine.appendSwitch('disable-gpu')
app.commandLine.appendSwitch('disable-gpu-compositing')

const orchestrator = new ScanOrchestrator()

function protectedAppPaths(): string[] {
  const paths = [app.getPath('userData'), app.getAppPath()]
  try {
    const exe = app.getPath('exe')
    if (exe) paths.push(exe)
  } catch {
    // ignore
  }
  return paths.map((p) => resolve(p))
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'iTrash',
    backgroundColor: '#fafafa',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  win.webContents.on('did-fail-load', (_event, code, desc, url) => {
    console.error('[iTrash] did-fail-load', { code, desc, url })
  })
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('[iTrash] render-process-gone', details)
  })
  win.on('unresponsive', () => {
    console.error('[iTrash] window unresponsive')
  })

  win.on('ready-to-show', () => {
    if (!win.isDestroyed()) win.show()
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function normalizeStartRequest(
  payload: ScanMode | ScanStartRequest | undefined
): ScanStartRequest {
  if (payload == null) return { mode: 'hotspots' }
  if (typeof payload === 'string') return { mode: payload }
  return payload
}

function registerIpc(): void {
  ipcMain.handle(
    'scan:start',
    async (event, payload: ScanMode | ScanStartRequest = 'hotspots') => {
      const request = normalizeStartRequest(payload)
      const wc = event.sender
      return orchestrator.run({
        mode: request.mode ?? 'hotspots',
        minSizeBytes: request.minSizeBytes,
        maxItems: request.maxItems,
        timeBudgetMs: request.timeBudgetMs,
        thresholds: request.thresholds,
        onProgress: (progress) => {
          if (!wc.isDestroyed()) wc.send('scan:progress', progress)
        }
      })
    }
  )

  ipcMain.handle('scan:cancel', () => {
    orchestrator.cancel()
    return true
  })

  ipcMain.handle('scan:snapshot', () => orchestrator.getStore().getSnapshot())

  ipcMain.handle('shell:reveal', (_event, path: string) => {
    shell.showItemInFolder(path)
    return true
  })

  ipcMain.handle('shell:canTrash', (_event, path: string) => {
    const reason = orchestrator
      .getPolicy()
      .trashBlockedReason(path, protectedAppPaths())
    return {
      ok: reason == null,
      path: resolve(path),
      reason: reason ?? undefined
    }
  })

  ipcMain.handle('shell:trashItem', async (_event, path: string) => {
    const result = await moveToTrash(
      path,
      orchestrator.getPolicy(),
      protectedAppPaths()
    )
    if (result.ok) {
      orchestrator.getStore().removeItemByPath(result.path)
    }
    return result
  })

  ipcMain.handle('shell:trashItems', async (_event, paths: string[]) => {
    const policy = orchestrator.getPolicy()
    const protectedPaths = protectedAppPaths()
    const results = []
    for (const path of paths) {
      const result = await moveToTrash(path, policy, protectedPaths)
      if (result.ok) {
        orchestrator.getStore().removeItemByPath(result.path)
      }
      results.push(result)
    }
    return results
  })
}

process.on('uncaughtException', (err) => {
  console.error('[iTrash] uncaughtException', err)
})
process.on('unhandledRejection', (reason) => {
  console.error('[iTrash] unhandledRejection', reason)
})

app.on('child-process-gone', (_event, details) => {
  console.error('[iTrash] child-process-gone', details)
})
app.on('render-process-gone', (_event, _webContents, details) => {
  console.error('[iTrash] app render-process-gone', details)
})

app
  .whenReady()
  .then(() => {
    registerIpc()
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
  .catch((err) => {
    console.error('[iTrash] app ready failed', err)
  })

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
