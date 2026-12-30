import { identity, listPattern } from './model.ts'
import type { Item } from './google'

export type ExportBatch = {
  items: Item[]
  owner?: { user: string; date: string }
}

export function localDate(items: Item[]) {
  const d = new Date(Math.max(...items.map((i) => Date.parse(i.modifiedTime))))
  if (!Number.isFinite(d.getTime())) return ''
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10)
}

function parent(item: Item) {
  return item.parents?.length === 1 ? item.parents[0] : undefined
}

// Do not join by day or file name. Meta may place different accounts in
// different folders at the same time. Only follow visible folder metadata.
function folderOwner(folder: string, folders: Map<string, Item>) {
  let id: string | undefined = folder
  for (let depth = 0; depth < 4 && id; depth++) {
    const entry: Item | undefined = folders.get(id)
    if (!entry) break
    const owner = identity(entry.name)
    if (owner) return owner
    id = parent(entry)
  }
}

export function coherent(items: Item[]) {
  const dir = items.length && parent(items[0])
  if (!dir || items.length > 100 || items.some((i) => parent(i) !== dir))
    return false
  const times = items.map((i) => Date.parse(i.modifiedTime))
  if (
    !times.every(Number.isFinite) ||
    Math.max(...times) - Math.min(...times) > 15 * 60000
  )
    return false
  const parts = [new Set<number>(), new Set<number>()]
  const formats = new Set<string>()
  for (const item of items) {
    const match = item.name.match(listPattern)
    if (!match) return false
    const side = /^(followers|seguidores)$/i.test(match[1]) ? 0 : 1
    const n = Number(match[2] || 1)
    if (!Number.isSafeInteger(n) || n < 1 || parts[side].has(n)) return false
    parts[side].add(n)
    formats.add(match[3].toLowerCase())
  }
  return (
    formats.size === 1 &&
    parts.every((set) => set.size > 0 && Math.max(...set) === set.size)
  )
}

export function discover(files: Item[]): ExportBatch[] {
  const folders = new Map<string, Item>()
  const lists = new Map<string, Item[]>()
  const batches: ExportBatch[] = []
  for (const item of files) {
    if (item.mimeType === 'application/vnd.google-apps.folder') {
      folders.set(item.id, item)
    } else if (/\.zip$/i.test(item.name)) {
      const owner = identity(item.name)
      if (owner) batches.push({ items: [item], owner })
    } else if (listPattern.test(item.name)) {
      const dir = parent(item)
      if (!dir) continue
      if (!lists.has(dir)) lists.set(dir, [])
      lists.get(dir)!.push(item)
    }
  }
  for (const [dir, items] of lists) {
    if (coherent(items))
      batches.push({ items, owner: folderOwner(dir, folders) })
  }
  return batches
}

// An unknown owner can be viewed separately, never appended to a named history.
export function latest(batches: ExportBatch[], user?: string, after?: string) {
  const candidates = batches.filter((b) => !user || b.owner?.user === user)
  if (!candidates.length) return
  if (!user && candidates.length === 1) return candidates[0]
  if (
    candidates.some(
      (b) => !b.owner || b.owner.user !== candidates[0].owner?.user,
    )
  )
    return
  candidates.sort((a, b) => b.owner!.date.localeCompare(a.owner!.date))
  const date = candidates[0].owner!.date
  if ((after && date <= after) || date === candidates[1]?.owner?.date) return
  return candidates[0]
}

// A replacement in a known directory is safe to preview only as a separate
// analysis. A directory alone never identifies the Instagram account.
export function replacement(previous: Item[], batches: ExportBatch[]) {
  const dir = parent(previous[0])
  if (!dir || !coherent(previous)) return
  const next = batches.find(
    (b) => parent(b.items[0]) === dir && coherent(b.items),
  )
  if (!next || next.items.length < previous.length) return
  const lastChange = Math.max(
    ...previous.map((i) => Date.parse(i.modifiedTime)),
  )
  if (
    !next.items.every(
      (i) =>
        !previous.some((old) => old.id === i.id) &&
        Date.parse(i.modifiedTime) > lastChange,
    )
  )
    return
  return next
}
