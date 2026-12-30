import { identity, fail } from './model.ts'
import type { Item } from './google'
export function newest(items: Item[], user: string) {
  const matches = items.filter((x) => identity(x.name)?.user === user)
  matches.sort(
    (a, b) =>
      identity(b.name)!.date.localeCompare(identity(a.name)!.date) ||
      b.modifiedTime.localeCompare(a.modifiedTime),
  )
  if (!matches.length)
    fail('No hay un ZIP original de esta cuenta en la carpeta.')
  return matches[0]
}
export const signature = (x: Item) =>
  JSON.stringify([x.id, x.version, x.name, x.modifiedTime])
export function parseFiles(files: File[], signal: AbortSignal) {
  return new Promise<string[][]>((resolve, reject) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
    })
    const stop = () => {
      worker.terminate()
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
    }
    const cancel = () => {
      stop()
      reject(new Error('Análisis interrumpido.'))
    }
    const timer = setTimeout(cancel, 60000)
    if (signal.aborted) return cancel()
    signal.addEventListener('abort', cancel)
    worker.onerror = () => {
      stop()
      reject(new Error('No se pudo analizar la exportación.'))
    }
    worker.onmessage = ({ data }) => {
      stop()
      if (data.error) reject(new Error(data.error))
      else resolve(data.groups)
    }
    worker.postMessage(files)
  })
}
