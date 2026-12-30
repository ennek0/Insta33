import { forgetDrive } from './driveSelection'
import { pickerKey } from './google'
import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Moon,
  Sun,
  ArrowRight,
  FileUp,
  ShieldCheck,
  UsersRound,
  Check,
  Trash2,
  FolderOpen,
  ChevronRight,
  Cloud,
  FileArchive,
} from 'lucide-react'
import { accounts, read, identity, commit, erase, type Snapshot } from './model'
import { parseFiles } from './sync'
import Dashboard, { time } from './Dashboard'
import DrivePanel from './DrivePanel'
import { Guide } from './Guide'
import '@fontsource-variable/manrope'
import './style.css'

function Artwork({ cloud = false }: { cloud?: boolean }) {
  return (
    <div aria-hidden className={'art ' + (cloud ? 'cloud' : 'local')}>
      <span className="orbit" />
      <span className="orbit" />
      <i>✦</i>
      <i>✦</i>
      <i>✦</i>
      {cloud ? (
        <>
          <Cloud className="puff" fill="currentColor" />
          <div className="tile">
            <svg viewBox="0 0 88 78" width="56">
              <path fill="#00ac47" d="M3 52 30 5l14 24-13 23Z" />
              <path fill="#ffba00" d="M44 29 58 5l27 47H57Z" />
              <path fill="#00832d" d="M30 5Q33 0 39 0h10q6 0 9 5L44 29Z" />
              <path fill="#2684fc" d="M31 52h26l14 25H17Z" />
              <path
                fill="#0066da"
                d="M3 52h28L17 77q-5 0-8-5L3 62Q0 57 3 52Z"
              />
              <path fill="#ea4335" d="M57 52h28q3 5 0 10l-6 10q-3 5-8 5Z" />
            </svg>
          </div>
        </>
      ) : (
        <div className="folder">
          <span />
          <div>
            <FileArchive />
          </div>
          <b />
        </div>
      )}
    </div>
  )
}
function App() {
  const [dark, toggle] = useState(() => {
    try {
      return localStorage.theme === 'dark'
    } catch {
      return false
    }
  })
  const [data, set] = useState<Snapshot>(),
    [profiles, list] = useState(accounts)
  const [drive, connect] = useState(false),
    [busy, wait] = useState(false),
    [drag, hover] = useState(false)
  const [message, say] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const [pending, prepare] = useState<{
    groups: string[][]
    user: string
    date: string
  }>()
  function show(snapshot?: Snapshot) {
    set(snapshot)
    list(accounts())
    say('')
    window.scrollTo(0, 0)
  }
  function save(user: string, date: string, groups: string[][]) {
    if (!/^[a-z0-9._]{1,30}$/i.test(user))
      throw Error('Indica un nombre de usuario de Instagram válido.')
    const prev = read(user)
    let replace = false
    if (
      prev &&
      prev.points.at(-1)!.date === date &&
      JSON.stringify(prev.groups) !== JSON.stringify(groups)
    ) {
      replace = confirm(
        'Ya existe otra exportación de esta fecha. ¿Es más reciente la que acabas de elegir?',
      )
      if (!replace) return
    }
    const result = commit(user, date, groups, replace)
    prepare(undefined)
    show(result.snapshot)
    if (result.duplicate)
      say(
        'Estas listas ya estaban guardadas. Se conserva la última comparación.',
      )
  }
  async function upload(files: File[]) {
    if (!files.length || busy || drive) return
    wait(true)
    say('')
    try {
      const groups = await parseFiles(files, new AbortController().signal)
      const id =
        files.length === 1 && /\.zip$/i.test(files[0].name)
          ? identity(files[0].name)
          : undefined
      if (id) save(id.user, id.date, groups)
      else prepare({ groups, user: '', date: '' })
    } catch (e) {
      say((e as Error).message)
    } finally {
      wait(false)
    }
  }
  function remove(user?: string) {
    if (
      !confirm(
        user
          ? '¿Borrar todo el historial de @' + user + ' en este navegador?'
          : '¿Borrar todas las cuentas, preferencias y análisis de este navegador?',
      )
    )
      return
    try {
      forgetDrive(user)
      erase(user)
      if (!user) toggle(false)
      show()
    } catch {
      say('El navegador no permitió borrar el historial.')
    }
  }
  return (
    <div className={dark ? 'page dark' : 'page'}>
      <header>
        <nav className="line">
          <button
            className="brand"
            disabled={busy}
            onClick={() => {
              connect(false)
              prepare(undefined)
              show()
            }}
          >
            <span>
              <UsersRound />
              <Check />
            </span>
            insta33
          </button>
          <div className="flex items-center gap-3">
            <Guide />
            <button
              className="icon"
              aria-label={dark ? 'Modo claro' : 'Modo oscuro'}
              onClick={() => {
                try {
                  localStorage.theme = dark ? 'light' : 'dark'
                } catch {}
                toggle(!dark)
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </nav>
      </header>
      <main>
        {!data && (
          <div className="hero">
            <h1>
              Tu círculo en <span>Instagram</span>
            </h1>
            <p>
              Descubre quién no te sigue de vuelta y qué ha cambiado desde tu
              último análisis.
            </p>
          </div>
        )}
        {drive && (
          <DrivePanel paused={busy} show={show} close={() => connect(false)} />
        )}
        {message && (
          <div className="notice" role="alert">
            {message}
          </div>
        )}
        {data ? (
          <Dashboard
            data={data}
            key={data.user}
            back={() => {
              connect(false)
              show()
            }}
            remove={() => {
              connect(false)
              remove(data.user)
            }}
          />
        ) : pending ? (
          <form
            className="panel drive"
            onSubmit={(e) => {
              e.preventDefault()
              try {
                save(
                  pending.user.trim().replace(/^@/, '').toLowerCase(),
                  pending.date,
                  pending.groups,
                )
              } catch (err) {
                say((err as Error).message)
              }
            }}
          >
            <h2>Identifica esta exportación</h2>
            <p>
              Comprueba que todas las partes sean de la misma cuenta y fecha.
              Estos datos separan los historiales.
            </p>
            <label>
              Usuario de Instagram
              <input
                className="field"
                placeholder="@usuario"
                required
                value={pending.user}
                onChange={(e) => prepare({ ...pending, user: e.target.value })}
              />
            </label>
            <label>
              Fecha de exportación
              <input
                required
                className="field"
                type="date"
                value={pending.date}
                onChange={(e) => prepare({ ...pending, date: e.target.value })}
              />
            </label>
            <label>
              <input type="checkbox" required /> He incluido ambas listas
              completas de una sola exportación.
            </label>
            <div className="line">
              <button
                type="button"
                className="link"
                onClick={() => {
                  prepare(undefined)
                  say('')
                }}
              >
                Cancelar
              </button>
              <button className="primary">Ver análisis</button>
            </div>
          </form>
        ) : (
          <>
            {!drive && (
              <div className="choices">
                <button
                  className="option panel"
                  disabled={busy}
                  onClick={() => {
                    if (pickerKey) connect(true)
                    else picker.current?.click()
                    say('')
                  }}
                >
                  <Artwork cloud />
                  <h2>Google Drive</h2>
                  <p>
                    {pickerKey
                      ? 'Busca automáticamente tus listas o ZIP ya autorizados.'
                      : 'Elige Drive en el selector de archivos de tu dispositivo si lo tienes instalado.'}
                  </p>
                  <span className="primary">
                    {pickerKey
                      ? 'Conectar Drive'
                      : 'Abrir selector de archivos'}{' '}
                    <ArrowRight />
                  </span>
                </button>
                <button
                  className={'option panel ' + (drag ? 'active' : '')}
                  disabled={busy}
                  onClick={() => picker.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault()
                    hover(true)
                  }}
                  onDragLeave={() => hover(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    hover(false)
                    upload([...e.dataTransfer.files])
                  }}
                >
                  <Artwork />
                  <h2>Importar archivo</h2>
                  <p>
                    Elige tu ZIP sin descomprimir o las listas en JSON o HTML.
                  </p>
                  <span className="sub">
                    <FileUp />
                    {busy ? 'Analizando…' : 'Seleccionar archivos'}
                  </span>
                </button>
                <input
                  hidden
                  multiple
                  ref={picker}
                  type="file"
                  accept=".zip,.json,.html,.htm,application/zip,application/x-zip-compressed"
                  onChange={(e) => {
                    upload(Array.from(e.target.files ?? []))
                    e.target.value = ''
                  }}
                />
              </div>
            )}
            {!drive && (
              <div className="privacy">
                <ShieldCheck />
                Análisis local · Sin contraseña de Instagram
              </div>
            )}
            {!drive && !!profiles.length && (
              <section className="saved panel">
                <div className="line">
                  <h2>Últimos análisis</h2>
                  {!drive && (
                    <button className="link" onClick={() => remove()}>
                      <Trash2 />
                      Borrar todo
                    </button>
                  )}
                </div>
                {profiles.map(({ user, time: ts }) => (
                  <button
                    key={user}
                    className="person"
                    disabled={busy || drive}
                    onClick={() => {
                      connect(false)
                      show(read(user))
                    }}
                  >
                    <FolderOpen />@{user}
                    <small>{time(ts)}</small>
                    <ChevronRight />
                  </button>
                ))}
              </section>
            )}
          </>
        )}
        <footer>
          <div className="flex flex-wrap justify-center gap-4 mb-3 underline">
            <a href="/privacidad.html">Política de privacidad</a>
            <a href="/condiciones.html">Condiciones de uso</a>
          </div>
          El historial se guarda en este navegador. Las cifras reflejan las
          fechas de exportación.
          {!drive && !profiles.length && (
            <button
              className="mx-auto block mt-3 underline"
              onClick={() => remove()}
            >
              Borrar datos locales
            </button>
          )}
        </footer>
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
