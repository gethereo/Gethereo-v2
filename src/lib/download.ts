import { createZip, zipName } from './zip'

/** Builds the .zip in the browser and starts the download. */
export function downloadZip(files: { path: string; content: string }[], projectName: string, versionNumber: number): void {
  const bytes = createZip(files, zipName(projectName, versionNumber).replace(/\.zip$/, ''))
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }))
  const a = document.createElement('a')
  a.href = url
  a.download = zipName(projectName, versionNumber)
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
