export const valid = /^(?!\.)(?!.*\.\.)(?!.*\.$)[a-z0-9._]{1,30}$/i
export const limit = 512 * 1024 * 1024
export class ImportError extends Error {}
export function fail(message: string): never {
  throw new ImportError(message)
}
export function identity(name: string) {
  const m = name.match(
    /(?:^|\d-)instagram-([\w.]+)-(\d{4}-\d\d-\d\d)(?=[-. ]|$)/i,
  )
  if (!m || !valid.test(m[1])) return
  if (
    !Number.isFinite(Date.parse(m[2])) ||
    new Date(m[2]).toISOString().slice(0, 10) !== m[2]
  )
    return
  return { user: m[1].toLowerCase(), date: m[2] }
}
export function compare(fans: Set<string>, following: Set<string>) {
  return [
    [...following].filter((x) => !fans.has(x)),
    [...fans].filter((x) => !following.has(x)),
    [...fans].filter((x) => following.has(x)),
  ].map((group) => group.sort())
}

export type Point = {
  date: string
  count: number
  following?: number
  time?: number
}
export type Snapshot = {
  user: string
  groups: string[][]
  points: Point[]
  gained: string[]
  lost: string[]
  savedAt: number
}
const prefix = 'insta33:history:1:'
export const fans = (g: string[][]) => [...g[1], ...g[2]].sort()
export const follows = (g: string[][]) => [...g[0], ...g[2]].sort()
export function read(user: string): Snapshot | undefined {
  const raw = localStorage.getItem(prefix + user)
  if (!raw) return
  const s = JSON.parse(raw) as Snapshot
  if (
    !valid.test(user) ||
    s.user !== user ||
    !s.points.length ||
    s.groups.length !== 3 ||
    !Number.isFinite(s.savedAt) ||
    ![...s.groups, s.gained, s.lost].every(
      (a) =>
        Array.isArray(a) &&
        a.every((x) => typeof x === 'string' && valid.test(x)),
    )
  )
    fail('Historial dañado. Borra los datos locales antes de continuar.')
  return s
}
export function accounts() {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .flatMap((k) => {
        try {
          const item = read(k.slice(prefix.length))
          return item ? [{ user: item.user, time: item.savedAt }] : []
        } catch {
          return []
        }
      })
      .sort((a, b) => b.time - a.time)
  } catch {
    return []
  }
}
export function erase(user?: string) {
  for (const k of Object.keys(localStorage)) {
    if (
      user
        ? k === prefix + user || k === 'insta33:reviews:' + user
        : k.startsWith('insta33:') || k === 'theme'
    )
      localStorage.removeItem(k)
  }
}
export function nextSnapshot(
  user: string,
  date: string,
  groups: string[][],
  prev?: Snapshot,
  replace = false,
) {
  if (!valid.test(user) || (prev && prev.user !== user))
    fail('Comprueba la cuenta de esta exportación.')
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    fail('Indica la fecha de exportación.')
  if (prev) {
    const last = prev.points.at(-1)!.date
    if (last > date)
      fail(
        'El archivo es anterior al análisis guardado. Conservamos el más reciente.',
      )
    if (last === date) {
      if (JSON.stringify(groups) === JSON.stringify(prev.groups)) return prev
      if (!replace)
        fail(
          'Ya hay otras listas de ese día. Confirma cuál es la más reciente.',
        )
    }
  }
  const current = new Set(fans(groups)),
    before = new Set(prev ? fans(prev.groups) : [])
  const savedAt = Date.now()
  return {
    user,
    groups,
    savedAt,
    points: [
      ...(prev?.points ?? []),
      {
        date,
        count: current.size,
        following: groups[0].length + groups[2].length,
        time: savedAt,
      },
    ],
    gained: prev ? [...current].filter((x) => !before.has(x)) : [],
    lost: [...before].filter((x) => !current.has(x)),
  }
}
export function commit(
  user: string,
  date: string,
  groups: string[][],
  replace = false,
) {
  const prev = read(user)
  const snapshot = nextSnapshot(user, date, groups, prev, replace)
  if (prev === snapshot) return { snapshot, duplicate: true }
  try {
    localStorage.setItem(prefix + user, JSON.stringify(snapshot))
  } catch {
    fail(
      'No hay espacio para guardar la actualización. El análisis anterior se conserva.',
    )
  }
  return { snapshot, duplicate: false }
}

export const listPattern =
  /^(followers|following|seguidores|seguidos|siguiendo|cuentas que sigues)(?:[_ -]?(\d+))?\.(json|html?)$/i
