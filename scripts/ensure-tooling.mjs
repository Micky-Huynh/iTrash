#!/usr/bin/env node
/**
 * Ensures electron + esbuild binaries are complete after npm install.
 *
 * Why this exists:
 * - npm 12+ can skip dependency install scripts even with allowScripts
 * - electron's own install.js treats a stub MacOS/Electron binary as "installed"
 *   without checking Electron Framework.framework — that stub crashes on launch
 * - path.txt with a trailing newline breaks electron-vite spawn
 *
 * Repair order: cache unzip → electron/install.js → @electron/get download → fail clearly
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function resolvePackageRoot(name) {
  try {
    return dirname(require.resolve(`${name}/package.json`, { paths: [root] }))
  } catch {
    return null
  }
}

function electronRelativePath() {
  if (process.platform === 'darwin') {
    return 'Electron.app/Contents/MacOS/Electron'
  }
  if (process.platform === 'win32') {
    return 'electron.exe'
  }
  return 'electron'
}

function electronBinaryPath(pkgRoot) {
  return join(pkgRoot, 'dist', electronRelativePath())
}

function electronFrameworkPath(pkgRoot) {
  if (process.platform !== 'darwin') return null
  return join(
    pkgRoot,
    'dist',
    'Electron.app',
    'Contents',
    'Frameworks',
    'Electron Framework.framework'
  )
}

function esbuildBinaryPath(pkgRoot) {
  const binName = process.platform === 'win32' ? 'esbuild.exe' : 'esbuild'
  return join(pkgRoot, 'bin', binName)
}

function writeElectronPathTxt(pkgRoot) {
  // No trailing newline — electron-vite joins this path and a newline breaks spawn.
  writeFileSync(join(pkgRoot, 'path.txt'), electronRelativePath(), {
    encoding: 'utf8'
  })
}

function ensurePathTxt(pkgRoot) {
  const pathTxt = join(pkgRoot, 'path.txt')
  const expected = electronRelativePath()
  const current = existsSync(pathTxt)
    ? readFileSync(pathTxt, 'utf8').replace(/\r?\n$/, '')
    : ''
  if (current !== expected) {
    writeElectronPathTxt(pkgRoot)
    console.log('[ensure-tooling] restored electron/path.txt')
  }
}

function electronLooksComplete(pkgRoot) {
  if (!existsSync(electronBinaryPath(pkgRoot))) return false
  const framework = electronFrameworkPath(pkgRoot)
  if (framework && !existsSync(framework)) return false
  return true
}

function wipeElectronDist(pkgRoot) {
  const dist = join(pkgRoot, 'dist')
  const pathTxt = join(pkgRoot, 'path.txt')
  rmSync(dist, { recursive: true, force: true })
  rmSync(pathTxt, { force: true })
  mkdirSync(dist, { recursive: true })
}

function findCachedElectronZip(version) {
  const cacheRoot = join(homedir(), 'Library', 'Caches', 'electron')
  if (!existsSync(cacheRoot)) return null
  const name = `electron-v${version}-${process.platform}-${process.arch}.zip`
  const result = spawnSync(
    'find',
    [cacheRoot, '-name', name, '-type', 'f'],
    { encoding: 'utf8' }
  )
  const lines = (result.stdout || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return lines[0] ?? null
}

function extractZipToDist(pkgRoot, zip) {
  const dist = join(pkgRoot, 'dist')
  wipeElectronDist(pkgRoot)
  console.log(`[ensure-tooling] extracting ${zip}`)
  const unzip = spawnSync('unzip', ['-q', zip, '-d', dist], { stdio: 'inherit' })
  if (unzip.status !== 0) return false
  writeElectronPathTxt(pkgRoot)
  return electronLooksComplete(pkgRoot)
}

function repairElectronFromCache(pkgRoot) {
  const { version } = require(join(pkgRoot, 'package.json'))
  const zip = findCachedElectronZip(version)
  if (!zip) {
    console.log('[ensure-tooling] no cached electron zip found')
    return false
  }
  return extractZipToDist(pkgRoot, zip)
}

function downloadElectronZip(pkgRoot) {
  const { version } = require(join(pkgRoot, 'package.json'))
  console.log(`[ensure-tooling] downloading electron ${version} (${process.platform}-${process.arch})…`)
  try {
    const { downloadArtifact } = require('@electron/get')
    // downloadArtifact is async — run via child so this script stays sync/simple
    const code = `
      const { downloadArtifact } = require('@electron/get');
      downloadArtifact({
        version: ${JSON.stringify(version)},
        artifactName: 'electron',
        force: true,
        platform: process.platform,
        arch: process.arch
      }).then((p) => { process.stdout.write(p); }).catch((err) => {
        console.error(err);
        process.exit(1);
      });
    `
    const result = spawnSync(process.execPath, ['-e', code], {
      cwd: pkgRoot,
      encoding: 'utf8',
      env: process.env
    })
    if (result.status !== 0) {
      console.error(result.stderr || result.stdout)
      return null
    }
    const zip = (result.stdout || '').trim()
    return zip || null
  } catch (err) {
    console.error('[ensure-tooling] @electron/get unavailable:', err)
    return null
  }
}

function runElectronInstall(pkgRoot) {
  // Force a real install: wipe stub dist so electron's isInstalled() returns false.
  wipeElectronDist(pkgRoot)
  const installJs = join(pkgRoot, 'install.js')
  if (!existsSync(installJs)) return false
  console.log('[ensure-tooling] running electron/install.js…')
  const result = spawnSync(process.execPath, [installJs], {
    cwd: pkgRoot,
    stdio: 'inherit',
    env: {
      ...process.env,
      ELECTRON_SKIP_BINARY_DOWNLOAD: '',
      force_no_cache: 'true'
    }
  })
  if (result.status !== 0) return false
  if (electronLooksComplete(pkgRoot)) {
    writeElectronPathTxt(pkgRoot)
    return true
  }
  return false
}

function ensureElectron() {
  const electronRoot = resolvePackageRoot('electron')
  if (!electronRoot) return 'electron'

  if (electronLooksComplete(electronRoot)) {
    ensurePathTxt(electronRoot)
    return null
  }

  console.log('[ensure-tooling] electron install incomplete — repairing…')

  if (repairElectronFromCache(electronRoot)) {
    console.log('[ensure-tooling] electron restored from cache')
    return null
  }

  if (runElectronInstall(electronRoot)) {
    console.log('[ensure-tooling] electron restored via install.js')
    return null
  }

  const zip = downloadElectronZip(electronRoot)
  if (zip && extractZipToDist(electronRoot, zip)) {
    console.log('[ensure-tooling] electron restored via download')
    return null
  }

  if (repairElectronFromCache(electronRoot)) {
    console.log('[ensure-tooling] electron restored from cache after download')
    return null
  }

  return 'electron'
}

function missingTooling() {
  const missing = []

  const electronMissing = ensureElectron()
  if (electronMissing) missing.push(electronMissing)

  const esbuildRoot = resolvePackageRoot('esbuild')
  if (!esbuildRoot || !existsSync(esbuildBinaryPath(esbuildRoot))) {
    missing.push('esbuild')
  }

  return missing
}

function rebuild(packages) {
  console.log(`[ensure-tooling] missing binaries for: ${packages.join(', ')}`)
  console.log('[ensure-tooling] running npm rebuild…')
  const result = spawnSync('npm', ['rebuild', ...packages], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env
  })
  return result.status === 0
}

function main() {
  let missing = missingTooling()
  if (missing.length === 0) {
    console.log('[ensure-tooling] electron + esbuild binaries OK')
    return
  }

  if (!rebuild(missing)) {
    console.error('[ensure-tooling] npm rebuild failed')
    console.error(
      'Fix: npm install-scripts approve --no-allow-scripts-pin electron esbuild && npm run ensure-tooling'
    )
    process.exit(1)
  }

  missing = missingTooling()
  if (missing.length > 0) {
    console.error(`[ensure-tooling] still missing: ${missing.join(', ')}`)
    console.error(
      'Fix: npm install-scripts approve --no-allow-scripts-pin electron esbuild && npm run ensure-tooling'
    )
    process.exit(1)
  }

  console.log('[ensure-tooling] binaries restored')
}

main()
