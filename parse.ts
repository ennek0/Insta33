import { ZipReader, BlobReader, configure } from '@zip.js/zip.js'
import { Parser } from 'htmlparser2'

import { valid, limit, compare, ImportError, fail } from './model.ts'
configure({ useWebWorkers: false })
const pattern =
  /^(followers|following|seguidores|seguidos|siguiendo|cuentas que sigues)(?:[_ -]?(\d+))?\.(json|html?)$/i
function clean(raw: unknown): string {
  if (typeof raw !== 'string')
    return fail('Hay una fila sin usuario. Vuelve a exportar ambas listas.')
  let value = raw.trim().toLowerCase()
  if (value.includes('/')) {
    const link =
      value.match(
        /^(?:(?:https?:)?\/\/)?(?:(?:www|m)\.)?instagram\.com\/(?:_u\/)?([^/?#]+)\/?(?:[?#].*)?$/,
      ) ?? value.match(/^\/(?:_u\/)?([^/?#]+)\/?(?:[?#].*)?$/)
    if (!link) fail('Enlace de perfil no reconocido. Revisa los archivos.')
    value = decodeURIComponent(link[1]).toLowerCase()
  }
  value = value.replace(/^@/, '')
  if (!valid.test(value))
    fail('Una fila contiene un usuario no válido. Comprueba la exportación.')
  return value
}
function jsonRows(text: string, side: number) {
  const data = JSON.parse(text)
  const field = side ? 'relationships_following' : 'relationships_followers'
  const rows = Array.isArray(data)
    ? data
    : (data?.[field] ?? data?.[side ? 'following' : 'followers'])
  if (!Array.isArray(rows))
    fail('Estructura JSON desconocida. Selecciona los archivos originales.')
  return rows.map((row) => {
    if (typeof row === 'string') return clean(row)
    const entries = row?.string_list_data
    if (
      entries !== undefined &&
      (!Array.isArray(entries) || entries.length !== 1)
    )
      fail('Fila de Instagram incompleta o ambigua.')
    const entry = entries?.[0] ?? row
    const user = clean(
      entry?.value || entry?.href || row?.title || row?.username,
    )
    if (entry?.href && clean(entry.href) !== user)
      fail('El enlace y el usuario de una fila no coinciden.')
    return user
  })
}
function htmlRows(text: string, side: number) {
  const users: string[] = []
  let closed = false,
    heading = false,
    skip = 0
  const parser = new Parser({
    onopentag(name, attrs) {
      if (name === 'script' || name === 'style') skip++
      if (name === 'a' && !skip) users.push(clean(attrs.href))
    },
    onclosetag(name, implied) {
      if (name === 'script' || name === 'style') skip--
      if (name === 'a' && implied) fail('Enlace incompleto en el HTML.')
      if (name === 'html' && !implied) closed = true
    },
    ontext(value) {
      if (
        !skip &&
        (side
          ? /^(following|seguidos|siguiendo|cuentas que sigues)$/i
          : /^(followers|seguidores)$/i
        ).test(value.trim())
      )
        heading = true
    },
  })
  parser.end(text)
  if (
    (/<html\b/i.test(text) && !closed) ||
    (!users.length && !(closed && heading)) ||
    (!closed && !/<\/a>/i.test(text))
  )
    fail('HTML incompleto o sin una lista reconocible.')
  return users
}
export async function analyze(files: File[]) {
  const sets = [new Set<string>(), new Set<string>()]
  const parts = [new Map<number, string>(), new Map<number, string>()]
  let budget = 64 * 1024 * 1024
  const decoder = new TextDecoder('utf-8', { fatal: true })
  function read(match: RegExpMatchArray, bytes: Uint8Array) {
    const side = /^(followers|seguidores)$/i.test(match[1]) ? 0 : 1
    const n = Number(match[2] || 1)
    if (!Number.isSafeInteger(n) || n < 1) fail('Número de parte no válido.')
    const text = decoder.decode(bytes)
    const rows =
      match[3].toLowerCase() === 'json'
        ? jsonRows(text, side)
        : htmlRows(text, side)
    const unique = [...new Set<string>(rows)].sort()
    const key = unique.join(',')
    if (parts[side].has(n) && parts[side].get(n) !== key)
      fail(
        'Hay dos versiones distintas de la misma lista. Selecciona una sola exportación.',
      )
    parts[side].set(n, key)
    for (const name of unique) sets[side].add(name)
  }
  try {
    if (files.reduce((a, f) => a + f.size, 0) > limit)
      fail('Máximo 512 MB. Descarga solo seguidores y seguidos.')
    if (files.length > 1 && files.some((f) => /\.zip$/i.test(f.name)))
      fail(
        'Selecciona un ZIP por análisis o las listas sueltas de una misma exportación.',
      )
    for (const file of files) {
      if (!/\.zip$/i.test(file.name)) {
        const match = file.name.match(pattern)
        if (!match)
          fail(
            'Conserva los nombres de Instagram, como followers_1.json y following.json.',
          )
        if ((budget -= file.size) < 0) fail('Las listas superan los 64 MB.')
        read(match, new Uint8Array(await file.arrayBuffer()))
        continue
      }
      const archive = new ZipReader(new BlobReader(file))
      try {
        let dir: string | undefined
        for await (const entry of archive.getEntriesGenerator()) {
          if (entry.directory || entry.filename.includes('__MACOSX')) continue
          const path = entry.filename.replaceAll('\\', '/').split('/')
          const match = path.pop()!.match(pattern)
          if (!match) continue
          if (dir !== undefined && dir !== path.join('/'))
            fail(
              'Hay listas en varias carpetas. Selecciona solo las de una misma cuenta y fecha.',
            )
          dir = path.join('/')
          if (entry.encrypted)
            fail(
              'El ZIP está protegido. Usa la exportación original sin contraseña.',
            )
          if (entry.uncompressedSize > budget)
            fail('Las listas superan los 64 MB.')
          const bytes = new Uint8Array(entry.uncompressedSize)
          let offset = 0
          await entry.getData(
            new WritableStream<Uint8Array>({
              write(chunk) {
                if (chunk.length > bytes.length - offset)
                  fail('El tamaño del ZIP no coincide.')
                bytes.set(chunk, offset)
                offset += chunk.length
              },
            }),
            { checkSignature: true },
          )
          if (offset !== bytes.length) fail('El ZIP está incompleto.')
          budget -= offset
          read(match, bytes)
        }
      } finally {
        await archive.close()
      }
    }
  } catch (e) {
    if (e instanceof ImportError) throw e
    fail('Archivo dañado o ilegible. Descarga el original en JSON o HTML.')
  }
  for (const [side, map] of parts.entries()) {
    const label = side ? 'seguidos' : 'seguidores'
    if (!map.size)
      fail(
        'Falta la lista de ' +
          label +
          '. Incluye ambas listas de la misma exportación.',
      )
    for (let n = 1; n <= map.size; n++)
      if (!map.has(n)) fail('Falta la parte ' + n + ' de ' + label + '.')
  }
  return compare(sets[0], sets[1])
}
