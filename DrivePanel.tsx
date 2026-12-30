import { useEffect, useRef, useState } from 'react'
import { RefreshCw, Unplug, X } from 'lucide-react'
import {
  authorize,
  discoveryClient,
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
import {
  coherent,
  discover,
  latest,
  replacement,
  localDate,
  type ExportBatch,
} from './discovery'
import { transfer } from './meta'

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

  const [choices, offer] = useState<ExportBatch[]>([])
  const [draft, stage] = useState<Item[]>([])
  const [name, label] = useState(''),
    [date, setDate] = useState('')
  const complete = [
    /^(followers|seguidores)/i,
    /^(following|seguidos|siguiendo|cuentas que sigues)/i,
  ].every((re) => draft.some((x) => re.test(x.name)))
  function reset() {
    offer([])
    stage([])
    label('')
    setDate('')
    say('')
  }
  function disconnect() {
    control.current.abort()
    if (session) forgetDrive()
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
      stamp(0)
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
  async function pick(s: Session, base = draft) {
    const docs = await chooseFile(s)
    if (!docs?.length || signal.aborted || Date.now() >= s.until) return
    if (docs.length > 100) fail('Selecciona como máximo 100 archivos.')
    const api = await drive(s, signal)
    const ids = new Map(docs.map((doc) => [doc.id, doc.parentId]))
    const items = await Promise.all(
      [...ids].map(async ([id, parentId]) => {
        const item = await api.info(id)
        if (!item.parents?.length && parentId) item.parents = [parentId]
        return item
      }),
    )
    if (items.some((x) => /\.zip$/i.test(x.name))) {
      if (items.length !== 1 || base.length)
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
      ...new Map([...base, ...lists].map((x) => [x.id, x])).values(),
    ]
    if (batch.length > 100) fail('Demasiadas partes.')
    if (new Set(batch.flatMap((i) => i.parents ?? [])).size > 1)
      fail('Las listas están en carpetas distintas. Usa una única exportación.')
    if (coherent(batch)) {
      if (base.length && watch?.user && base === watch.items) {
        label(watch.user)
        stage(batch)
        setDate(read(watch.user)?.points.at(-1)?.date ?? localDate(batch))
        say('Confirma que todas las partes pertenecen a la misma exportación.')
        return
      }
      await openBatch(s, { items: batch })
      return
    }
    stage(batch)
    setDate(localDate(batch))
    say(
      lists.length < items.length
        ? 'Se ignoraron archivos ajenos a las listas.'
        : '',
    )
  }
  async function openBatch(s: Session, batch: ExportBatch) {
    await sync(s, batch.items, undefined, batch.owner ?? null)
  }
  async function scan(s: Session, current?: Watch) {
    const api = await drive(s, signal)
    const files = await api.authorized()
    if (signal.aborted || Date.now() >= s.until) return
    const saved = current ? undefined : restoreDrive(files)
    const existing = current ?? saved?.old
    if (saved) {
      track(saved.old)
      show(saved.snapshot)
    }
    const batches = discover(files)
    const process = async (batch: ExportBatch) => {
      // Wait a cycle if the upload is still fresh. Another part may be in transit.
      if (
        batch.items.some((item) => {
          const elapsed = Date.now() - Date.parse(item.modifiedTime)
          return elapsed >= 0 && elapsed < 60000
        })
      ) {
        say(
          'Drive está recibiendo archivos. Esperando a que termine la transferencia…',
        )
        return
      }
      await openBatch(s, batch)
    }
    if (existing) {
      if (existing.user) {
        const date = read(existing.user)?.points.at(-1)?.date
        const update = latest(batches, existing.user, date)
        if (update) {
          if (
            existing.items.length > 1 &&
            update.items.length > 1 &&
            update.items.length < existing.items.length
          )
            fail(
              'La nueva exportación tiene menos partes. Verifica que esté completa antes de usarla.',
            )
          await process(update)
          return
        }
      }
      const next = replacement(existing.items, batches)
      if (next && !next.owner) {
        await process(next)
        return
      }
      const byId = new Map(files.map((f) => [f.id, f]))
      const present = existing.items.map((i) => {
        const file = byId.get(i.id)
        if (!file)
          return fail(
            'Faltan archivos autorizados. Revisa los permisos o vuelve a elegir las listas.',
          )
        return file
      })
      const folder = present[0].parents?.[0]
      if (folder && listPattern.test(present[0].name)) {
        const others = files.filter(
          (f) =>
            f.parents?.[0] === folder &&
            listPattern.test(f.name) &&
            !present.some((i) => i.id === f.id),
        )
        if (others.length)
          fail(
            'Hay más partes en la carpeta. Comprueba la exportación antes de actualizar.',
          )
      }
      await sync(s, present, existing)
      return
    }
    const match = latest(batches)
    if (match) {
      await process(match)
      return
    }
    if (batches.length) {
      offer(batches)
      say('Hay varias exportaciones. Elige cuál quieres analizar.')
      return
    }
    const suggestion = suggestDrive(files)
    if (
      suggestion.length &&
      !suggestion.some((i) => /\.zip$/i.test(i.name)) &&
      new Set(suggestion.flatMap((i) => i.parents ?? [])).size <= 1
    ) {
      stage(suggestion)
      setDate(localDate(suggestion))
      say(
        'No se pudo identificar una única carpeta y fecha. Comprueba las listas antes de continuar.',
      )
      return
    }
    offer([])
    stamp(Date.now())
    say(
      s.discovery
        ? 'Esperando una exportación completa en Drive.'
        : 'Autoriza followers_1.json, todas sus partes y following.json. Si buscas un ZIP, borra «follow» en el selector.',
    )
  }
  function login(discovery = false) {
    run(async () => {
      const s = await authorize(discovery)
      if (signal.aborted) return
      start(s)
      enable(true)
      say('Buscando exportaciones…')
      await scan(s)
    })
  }
  async function sync(
    s: Session,
    items: Item[],
    old?: Watch,
    detected?: ExportBatch['owner'] | null,
  ) {
    const zip = items.length === 1 && /\.zip$/i.test(items[0].name)
    const temporary = detected === null || old?.user === ''
    const owner =
      detected ??
      (zip
        ? identity(items[0].name)
        : {
            user: temporary
              ? ''
              : (old?.user ?? name.trim().replace(/^@/, '').toLowerCase()),
            date: temporary || old ? localDate(items) : date,
          })
    if (
      !owner ||
      (!temporary && !valid.test(owner.user)) ||
      (old && owner.user !== old.user)
    )
      fail('Revisa el usuario y el nombre original de la exportación.')
    if (old) {
      if (
        !zip &&
        items.some(
          (x, i) =>
            x.parents?.length &&
            old.items[i].parents?.length &&
            x.parents[0] !== old.items[i].parents?.[0],
        )
      )
        fail('Una lista ha cambiado de carpeta. Comprueba los archivos.')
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
      if (
        !zip &&
        coherent(old.items) &&
        items.every((i) => i.parents?.length) &&
        !coherent(items)
      )
        fail(
          'Las listas no parecen de la misma entrega. Esperando a que se complete.',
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
    const prev = temporary ? undefined : read(owner.user)
    if (prev && prev.points.at(-1)!.date > owner.date)
      fail('La exportación es anterior al análisis guardado.')
    say('Analizando la exportación…')
    const api = await drive(s, signal)
    const files = await Promise.all(items.map((item) => api.download(item)))
    const groups = await parseFiles(files, signal)
    if (signal.aborted || Date.now() >= s.until) return
    if (temporary) {
      if (!owner.date) fail('Comprueba la fecha de los archivos en Drive.')
      const snapshot: Snapshot = {
        user: '',
        groups,
        gained: [],
        lost: [],
        savedAt: Date.now(),
        points: [
          {
            date: owner.date,
            count: groups[1].length + groups[2].length,
            following: groups[0].length + groups[2].length,
          },
        ],
      }
      reset()
      track({ user: '', items })
      enable(true)
      stamp(Date.now())
      say('Listas analizadas en este dispositivo.')
      show(snapshot)
      return
    }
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
    if (!session || draft.length || paused || document.hidden) return
    run(() => scan(session, watch))
  }
  useEffect(() => {
    if (!automatic || !session || draft.length || paused) return
    const timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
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
            Detectamos las listas que hayas autorizado y abrimos el análisis
            automáticamente. Google permite modificar los archivos elegidos,
            pero insta33 solo los lee.
          </p>
          <button
            className="primary"
            disabled={!ready || busy}
            onClick={() => login()}
          >
            Continuar con Google
          </button>
          {discoveryClient && (
            <details className="mt-4">
              <summary>Detectar también archivos nuevos</summary>
              <p>
                Este acceso opcional permite leer y descargar cualquier archivo
                de tu Drive. Insta33 busca exportaciones propias de Instagram y
                analiza las listas o el ZIP en el navegador. Puedes desconectar
                cuando quieras.
              </p>
              <button
                className="sub"
                disabled={!ready || busy}
                onClick={() => login(true)}
              >
                Autorizar lectura de todo Drive
              </button>
            </details>
          )}
        </>
      ) : (
        <>
          {!!choices.length && !draft.length && (
            <div className="flex flex-col gap-2 my-3">
              {choices.map((batch) => (
                <button
                  key={batch.items[0].id}
                  className="sub"
                  disabled={busy}
                  onClick={() => run(() => openBatch(session, batch))}
                >
                  {batch.owner
                    ? '@' + batch.owner.user + ' · ' + batch.owner.date
                    : 'Listas del ' +
                      time(Date.parse(batch.items[0].modifiedTime))}{' '}
                  ·{' '}
                  {batch.items.length === 1
                    ? 'ZIP'
                    : batch.items.length + ' archivos'}
                </button>
              ))}
            </div>
          )}
          {!!draft.length && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                run(() =>
                  name.trim()
                    ? sync(session, draft)
                    : openBatch(session, { items: draft }),
                )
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
                    Usuario para guardar el historial (opcional)
                    <input
                      className="field"
                      placeholder="@usuario"
                      autoCapitalize="none"
                      value={name}
                      onChange={(e) => label(e.target.value)}
                    />
                  </label>
                  {name.trim() && (
                    <>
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
                        Fecha sugerida según Drive. Confirma la fecha de
                        Instagram. Para las actualizaciones se usará la fecha de
                        modificación.
                      </small>
                    </>
                  )}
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
          {!draft.length && (
            <p>
              {watch?.user && '@' + watch.user + ' · '}
              {automatic
                ? 'Revisión cada minuto con la página visible'
                : 'En pausa'}
              {checked ? ' · Última revisión: ' + time(checked) : ''}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {!session.discovery && (
              <button
                className={watch || draft.length ? 'sub' : 'primary'}
                disabled={busy}
                onClick={() => run(() => pick(session))}
              >
                {draft.length
                  ? 'Añadir archivos'
                  : watch
                    ? 'Elegir archivos'
                    : 'Autorizar archivos'}
              </button>
            )}
            {!!draft.length && (
              <button className="sub" disabled={busy} onClick={reset}>
                Cancelar
              </button>
            )}
            {!draft.length && (
              <>
                <button className="sub" disabled={busy} onClick={refresh}>
                  <RefreshCw /> Revisar ahora
                </button>
                <button
                  className="sub"
                  disabled={busy}
                  onClick={() => enable(!automatic)}
                >
                  {automatic ? 'Pausar' : 'Reanudar'}
                </button>
                {watch && !session.discovery && watch.items.length > 1 && (
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() => run(() => pick(session, watch.items))}
                  >
                    Añadir partes
                  </button>
                )}
                {watch && !watch.user && (
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() => {
                      stage(watch.items)
                      setDate(localDate(watch.items))
                      say(
                        'Indica la cuenta para guardar el historial en este navegador.',
                      )
                    }}
                  >
                    Guardar en historial
                  </button>
                )}
              </>
            )}
          </div>
          {!watch && !draft.length && !choices.length && (
            <details className="mt-4">
              <summary>¿Aún no tienes las listas en Drive?</summary>
              <p>
                Revisa en Instagram la transferencia semanal a Drive. Selecciona
                solo Seguidores y seguidos si está disponible. Si no aparece,
                usa la exportación al dispositivo.
              </p>
              <a
                className="link"
                href={transfer('GoogleDrive', true)}
                target="_blank"
                rel="noreferrer"
              >
                Configurar en Instagram
              </a>
            </details>
          )}
        </>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  )
}
