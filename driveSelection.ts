import { identity, listPattern, read, valid } from './model.ts'
import type { Item } from './google'

export type Watch = { items: Item[]; user: string }
const key = 'insta33:drive:last'

export function forgetDrive(user?: string) {
  try {
    if (!user || JSON.parse(localStorage.getItem(key) || 'null')?.user === user)
      localStorage.removeItem(key)
  } catch {
    localStorage.removeItem(key)
  }
}

export function rememberDrive(watch: Watch, savedAt: number) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...watch, savedAt }))
  } catch {
    forgetDrive()
  }
}

// Only restore IDs returned by Drive for the currently authorized account.
export function restoreDrive(files: Item[]) {
  try {
    const old = JSON.parse(localStorage.getItem(key) || 'null') as Watch & {
      savedAt: number
    }
    if (
      !old ||
      !valid.test(old.user) ||
      !old.items.length ||
      old.items.length > 100
    )
      return
    const byId = new Map(files.map((f) => [f.id, f]))
    const items: Item[] = []
    for (const previous of old.items) {
      const current = byId.get(previous.id)
      if (!current) return
      items.push(current)
    }
    const snapshot = read(old.user)
    if (snapshot && snapshot.savedAt === old.savedAt)
      return { old, items, snapshot }
  } catch {
    return
  }
}

export function suggestDrive(files: Item[]) {
  const lists = files.filter((f) => listPattern.test(f.name))
  const zips = files.filter((f) => /\.zip$/i.test(f.name) && identity(f.name))
  if (!lists.length) return zips.length === 1 ? zips : []
  if (
    lists.length > 100 ||
    new Set(lists.map((f) => f.name.toLowerCase())).size !== lists.length
  )
    return []
  if (
    !lists.some((f) => /^(followers|seguidores)/i.test(f.name)) ||
    !lists.some((f) =>
      /^(following|seguidos|siguiendo|cuentas que sigues)/i.test(f.name),
    )
  )
    return []
  return lists
}
