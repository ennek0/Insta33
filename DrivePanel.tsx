import { useEffect, useRef, useState } from 'react'
import { RefreshCw, Unplug, X } from 'lucide-react'
import {
  authorize,
  chooseFile,
  connectScript,
  drive,
  type Item,
  type Session,
} from './google'
import {
  commit,
  identity,
  read,
  valid,
  listPattern,
  limit,
  type Snapshot,
  fail,
} from './model'
import { parseFiles, signature } from './sync'
import { time } from './Dashboard'

import {
  forgetDrive,
  rememberDrive,
  restoreDrive,
  suggestDrive,
  type Watch,
} from './driveSelection'
function localDate(items: Item[]) {
  const d = new Date(Math.max(...items.map((i) => Date.parse(i.modifiedTime))))
  if (!Number.isFinite(d.getTime())) return ''
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10)
}
export default function DrivePanel({
  show,
  close,
  paused,
}: {
  show: (s: Snapshot) => void
  close: () => void
  paused: boolean
}) {
  const [ready, setReady] = useState(false),
    [busy, wait] = useState(false),
    [status, say] = useState('Preparando Google…')
  const [session, start] = useState<Session>(),
    [watch, track] = useState<Watch>()
  const [checked, stamp] = useState(0),
    [automatic, enable] = useState(false)
  const control = useRef(new AbortController()),
    lock = useRef(false)
  const signal = control.current.signal

  const [draft, stage] = useState<Item[]>([])
  const [name, label] = useState(''),
    [date, setDate] = useState('')
  const complete = [
    /^(followers|seguidores)/i,
    /^(following|seguidos|siguiendo|cuentas que sigues)/i,
  ].every((re) => draft.some((x) => re.test(x.name)))
  function reset() {
    stage([])
    label('')
    setDate('')
    say('')
  }
  function disconnect() {
    control.current.abort()
    forgetDrive()
    if (session) window.google?.accounts?.oauth2.revoke(session.token, () => {})
    close()
  }
  useEffect(() => {
    connectScript()
      .then(() => {
        setReady(true)
        say('')
      })
      .catch(() =>
        say('Google no está disponible. Prueba la importación local.'),
      )
    return () => control.current.abort()
  }, [])
  useEffect(() => {
    if (!session) return
    const timer = setTimeout(() => {
      start(undefined)
      track(undefined)
      reset()

      say('Sesión caducada. Conecta de nuevo para actualizar.')
    }, session.until - Date.now())
    return () => clearTimeout(timer)
  }, [session])
  async function run(task: () => Promise<void>) {
    if (lock.current || signal.aborted) return
    lock.current = true
    wait(true)
    try {
      await task()
    } catch (e) {
      if (!signal.aborted)
        say(
          (e instanceof Error ? e.message : 'No se pudo abrir Google Drive.') +
            ' Se conserva el último análisis válido.',
        )
    } finally {
      lock.current = false
      wait(false)
    }
  }
  async function pick(s: Session) {
    const ids = await chooseFile(s)
    if (!ids?.length || signal.aborted) return
    if (ids.length > 100) fail('Selecciona como máximo 100 archivos.')
    const api = await drive(s, signal)
    const items = await Promise.all([...new Set(ids)].map((id) => api.info(id)))
    if (items.some((x) => /\.zip$/i.test(x.name))) {
      if (items.length !== 1 || draft.length)
        fail('Usa un ZIP por separado o selecciona solo las listas.')
      await sync(s, items)
      return
    }
    const lists = items.filter((x) => listPattern.test(x.name))
    if (!lists.length)
      fail(
        'Elige followers_1.json y following.json o sus equivalentes en HTML.',
      )
    const batch = [
      ...new Map([...draft, ...lists].map((x) => [x.id, x])).values(),
    ]
    if (batch.length > 100) fail('Demasiadas partes.')
    stage(batch)
    setDate(localDate(batch))
    say(
      lists.length < items.length
        ? 'Se ignoraron archivos ajenos a las listas.'
        : '',
    )
  }
  function login() {
    run(async () => {
      const s = await authorize()
      if (signal.aborted) return
      start(s)
      say('Buscando exportaciones autorizadas…')
      const api = await drive(s, signal)
      const files = await api.authorized()
      if (signal.aborted || Date.now() >= s.until) return
      const saved = restoreDrive(files)
      if (saved) {
        enable(true)
        track(saved.old)
        show(saved.snapshot)
        await sync(s, saved.items, saved.old)
        return
      }
      const suggestion = suggestDrive(files)
      if (suggestion.length) {
        if (/\.zip$/i.test(suggestion[0].name)) return sync(s, suggestion)
        stage(suggestion)
        setDate(localDate(suggestion))
        say(
          'Listas encontradas. Confirma la cuenta, la fecha y las partes antes de analizar.',
        )
        return
      }
      say(
        'Elige las listas de una misma exportación para autorizar su lectura.',
      )
      await pick(s)
    })
  }
  async function sync(s: Session, items: Item[], old?: Watch) {
    const zip = items.length === 1 && /\.zip$/i.test(items[0].name)
    const owner = zip
      ? identity(items[0].name)
      : {
          user: old?.user ?? name.trim().replace(/^@/, '').toLowerCase(),
          date: old ? localDate(items) : date,
        }
    if (!owner || !valid.test(owner.user) || (old && owner.user !== old.user))
      fail('Revisa el usuario y el nombre original de la exportación.')
    if (old) {
      const changes = items.filter(
        (x, i) => signature(x) !== signature(old.items[i]),
      )
      if (!changes.length) {
        stamp(Date.now())
        say('Sin cambios.')
        return
      }
      if (!zip && items.some((x, i) => x.name !== old.items[i].name))
        fail('Han cambiado los nombres de las listas. Vuelve a elegirlas.')
      if (changes.length !== items.length)
        fail(
          'Solo se ha actualizado parte de la exportación. Esperando al resto.',
        )
      if (!zip && new Set(items.map((x) => localDate([x]))).size !== 1)
        fail(
          'Las fechas de modificación son distintas. Revisa las listas manualmente.',
        )
    }
    if (
      items.reduce((sum, x) => sum + Number(x.size), 0) >
      (zip ? limit : 64 * 1024 * 1024)
    )
      fail('La selección supera el límite de tamaño.')
    const prev = read(owner.user)
    if (prev && prev.points.at(-1)!.date > owner.date)
      fail('La exportación es anterior al análisis guardado.')
    say('Analizando la exportación…')
    const api = await drive(s, signal)
    const files = await Promise.all(items.map((item) => api.download(item)))
    const groups = await parseFiles(files, signal)
    if (signal.aborted || Date.now() >= s.until) return
    let replace = false
    if (
      prev &&
      prev.points.at(-1)!.date === owner.date &&
      JSON.stringify(prev.groups) !== JSON.stringify(groups)
    ) {
      if (old)
        fail(
          'Hay cambios de la misma fecha. Vuelve a elegir los archivos para confirmarlo.',
        )
      replace = confirm(
        'Ya hay datos diferentes de ese día. ¿Es más reciente esta exportación?',
      )
      if (!replace) {
        say('Se conserva la versión anterior.')
        return
      }
    }
    const { snapshot, duplicate } = commit(
      owner.user,
      owner.date,
      groups,
      replace,
    )
    if (!old) enable(true)
    reset()
    rememberDrive({ user: owner.user, items }, snapshot.savedAt)
    track({ user: owner.user, items })
    stamp(Date.now())
    say(duplicate ? 'Ya estaba analizado.' : 'Análisis actualizado.')

    show(snapshot)
  }
  function refresh() {
    if (!session || draft.length || paused || !watch || document.hidden) return
    const s = session,
      w = watch
    run(async () => {
      const api = await drive(s, signal)
      const items = await Promise.all(w.items.map((i) => api.info(i.id)))
      await sync(s, items, w)
    })
  }
  useEffect(() => {
    if (!automatic || !watch || !session || draft.length || paused) return
    const timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [automatic, watch, session, paused, draft])
  return (
    <section className="panel drive">
      <div className="line">
        <h2>Google Drive</h2>
        <button className="sub" onClick={disconnect}>
          {session ? (
            <>
              <Unplug />
              Desconectar
            </>
          ) : (
            <>
              <X />
              Cerrar
            </>
          )}
        </button>
      </div>
      {!session ? (
        <>
          <p>
            Buscamos tus listas autorizadas y recuperamos la última selección en
            este navegador. La primera vez, elige followers_1.json, todas sus
            partes y following.json o el ZIP original. Google permite modificar
            los archivos autorizados, pero insta33 solo los lee.
          </p>
          <button className="primary" disabled={!ready || busy} onClick={login}>
            Continuar con Google
          </button>
        </>
      ) : (
        <>
          {!!draft.length && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                run(() => sync(session, draft))
              }}
            >
              {draft.map((item) => (
                <div key={item.id} className="line py-2">
                  <b className="break-all">{item.name}</b>
                  <button
                    type="button"
                    className="link"
                    disabled={busy}
                    onClick={() => {
                      if (draft.length === 1) reset()
                      else stage(draft.filter((i) => i.id !== item.id))
                    }}
                  >
                    Quitar
                  </button>
                </div>
              ))}
              {!complete ? (
                <p>
                  Añade también la lista de{' '}
                  {draft.some((x) => /^(followers|seguidores)/i.test(x.name))
                    ? 'seguidos (following.json)'
                    : 'seguidores (followers_1.json)'}
                  .
                </p>
              ) : (
                <>
                  <label>
                    Cuenta de Instagram
                    <input
                      className="field"
                      placeholder="@usuario"
                      autoCapitalize="none"
                      required
                      value={name}
                      onChange={(e) => label(e.target.value)}
                    />
                  </label>
                  <label>
                    Fecha de exportación
                    <input
                      className="field"
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </label>
                  <small>
                    Fecha sugerida según Drive. Confirma la fecha de Instagram.
                    Para las actualizaciones se usará la fecha de modificación.
                  </small>
                  <label>
                    <input
                      type="checkbox"
                      required
                      key={draft.map((i) => i.id).join(',')}
                    />{' '}
                    Son todas las partes de una sola cuenta y exportación.
                  </label>
                  <button className="primary mb-3" disabled={busy}>
                    Analizar listas
                  </button>
                </>
              )}
            </form>
          )}
          {watch && !draft.length && (
            <p>
              @{watch.user} ·{' '}
              {automatic
                ? 'Revisión cada minuto con la página visible'
                : 'En pausa'}{' '}
              ·{' '}
              {checked ? 'Última comprobación correcta: ' + time(checked) : ''}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              className="sub"
              disabled={busy}
              onClick={() => run(() => pick(session))}
            >
              {draft.length ? 'Añadir archivos' : 'Elegir archivos'}
            </button>
            {!!draft.length && (
              <button className="sub" disabled={busy} onClick={reset}>
                Cancelar
              </button>
            )}
            {watch && !draft.length && (
              <>
                <button className="sub" disabled={busy} onClick={refresh}>
                  <RefreshCw />
                  Revisar ahora
                </button>
                <button
                  className="sub"
                  disabled={busy}
                  onClick={() => enable(!automatic)}
                >
                  {automatic ? 'Pausar' : 'Reanudar'}
                </button>
              </>
            )}
          </div>
        </>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  )
}
