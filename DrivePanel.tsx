import { useEffect, useRef, useState } from 'react'
import { RefreshCw, Unplug, X } from 'lucide-react'
import {
  authorize,
  chooseFile,
  connectScript,
  drive,
  pickerKey,
  type Item,
  type Session,
} from './google'
import { commit, identity, read, type Snapshot, fail } from './model'
import { newest, parseFiles, signature } from './sync'
import { time } from './Dashboard'

type Watch = { item: Item; user: string; seen: string }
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
    [items, setItems] = useState<Item[]>([]),
    [watch, track] = useState<Watch>()
  const [checked, stamp] = useState(0),
    [automatic, enable] = useState(false)
  const control = useRef(new AbortController()),
    lock = useRef(false)
  const signal = control.current.signal
  const folder = !!session?.folder
  function disconnect() {
    control.current.abort()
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
      setItems([])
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
  async function list(s: Session) {
    say('Buscando ZIP en Mi unidad / insta33…')
    const rows = await (await drive(s, signal)).files()
    setItems(
      rows.sort((a, b) =>
        identity(b.name)!.date.localeCompare(identity(a.name)!.date),
      ),
    )
    say(
      rows.length
        ? 'Selecciona una exportación.'
        : 'No se encontraron ZIP con el nombre original de Instagram.',
    )
  }
  async function pick(s: Session) {
    const id = await chooseFile(s)
    if (!id || signal.aborted) return
    const item = await (await drive(s, signal)).info(id)
    await sync(s, item)
  }
  function login(mode: boolean) {
    run(async () => {
      const s = await authorize(mode)
      if (signal.aborted) return
      start(s)
      say('')
      if (mode) await list(s)
      else await pick(s)
    })
  }
  async function sync(s: Session, item: Item, old?: Watch) {
    const owner = identity(item.name)
    if (!owner || (old && owner.user !== old.user))
      fail('Conserva el nombre original del ZIP de la misma cuenta.')
    if (old?.seen === signature(item)) {
      stamp(Date.now())
      say('Sin cambios.')
      return
    }
    const prev = read(owner.user)
    if (prev && prev.points.at(-1)!.date > owner.date)
      fail('El ZIP es anterior al análisis guardado.')
    say('Analizando la exportación…')
    const file = await (await drive(s, signal)).download(item)
    const groups = await parseFiles([file], signal)
    if (signal.aborted || Date.now() >= s.until) return
    let replace = false
    if (
      prev &&
      prev.points.at(-1)!.date === owner.date &&
      JSON.stringify(prev.groups) !== JSON.stringify(groups)
    ) {
      if (old)
        fail(
          'Hay cambios de la misma fecha. Selecciona el ZIP manualmente para confirmarlo.',
        )
      replace = confirm(
        'Ya hay datos diferentes de ese día. ¿Es más reciente este ZIP?',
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
    track({ user: owner.user, item, seen: signature(item) })
    stamp(Date.now())
    say(duplicate ? 'Ya estaba analizado.' : 'Análisis actualizado.')
    setItems([])
    show(snapshot)
  }
  function refresh() {
    if (!session || paused || !watch || document.hidden) return
    const s = session,
      w = watch
    run(async () => {
      const api = await drive(s, signal)
      const item = s.folder
        ? newest(await api.files(), w.user)
        : await api.info(w.item.id)
      await sync(s, item, w)
    })
  }
  useEffect(() => {
    if (!automatic || !watch || !session || paused || items.length) return
    const timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [automatic, watch, session, paused, items])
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
          {pickerKey && (
            <>
              <p>
                Autoriza archivos concretos con Google Picker. Solo leemos el
                ZIP elegido y detectamos cambios en ese archivo.
              </p>
              <button
                className="primary"
                disabled={!ready || busy}
                onClick={() => login(false)}
              >
                Elegir ZIP con Google
              </button>
            </>
          )}
          <p>
            Para detectar nuevos ZIP, guarda los originales en{' '}
            <b>Mi unidad / insta33</b>. Google exige lectura de todo Drive para
            descubrir archivos nuevos. Solo consultamos esa carpeta y
            descargamos los ZIP de la cuenta que elijas.
          </p>
          <button
            className="sub"
            disabled={!ready || busy}
            onClick={() => login(true)}
          >
            Autorizar lectura y elegir ZIP
          </button>
          <small>
            Si prefieres no dar este permiso, usa Importar archivo desde tu
            dispositivo.
          </small>
        </>
      ) : (
        <>
          {watch && (
            <p>
              @{watch.user} ·{' '}
              {automatic && !items.length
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
              onClick={() =>
                run(() => (folder ? list(session) : pick(session)))
              }
            >
              {folder ? 'Ver archivos' : 'Elegir archivo'}
            </button>
            {watch && (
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
          <div className="max-h-52 overflow-auto">
            {!!items.length && watch && (
              <button
                className="link"
                onClick={() => {
                  setItems([])
                  say('')
                }}
              >
                Cerrar selección
              </button>
            )}
            {items.map((item) => (
              <button
                key={item.id}
                className="person"
                disabled={busy}
                onClick={() => run(() => sync(session, item))}
              >
                {item.name}
              </button>
            ))}
          </div>
        </>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  )
}
