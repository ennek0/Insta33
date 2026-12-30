import { useMemo, useState } from 'react'
import {
  ArrowDownUp,
  ArrowLeft,
  Download,
  ExternalLink,
  History,
  Search,
  Trash2,
  Users,
  UserRoundCheck,
  UserRoundMinus,
  UserRoundPlus,
  HeartHandshake,
  UserRoundX,
} from 'lucide-react'
import { fans, follows, type Snapshot } from './model'
export const time = (ts: number) =>
  new Date(ts).toLocaleString('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
const day = (d: string) =>
  new Date(d + 'T12:00:00').toLocaleDateString('es-ES', { dateStyle: 'medium' })
function Evolution({ data }: { data: Snapshot }) {
  const recent = data.points.slice(-12)
  const max = Math.max(1, ...recent.map((x) => x.count))
  return (
    <details className="panel history">
      <summary>
        <History size={18} /> Historial y evolución · {data.points.length}
      </summary>
      <p>Seguidores por exportación · Últimos {recent.length} análisis</p>
      <div className="bars">
        {recent.map(({ date, count }, i) => (
          <div key={i}>
            <b>{count}</b>
            <div style={{ height: Math.max(2, (80 * count) / max) }} />
            {date.slice(5).split('-').reverse().join('/')}
          </div>
        ))}
      </div>
      <div className="max-h-56 overflow-auto">
        <table>
          <thead>
            <tr>
              <th>Exportación</th>
              <th>Seguidores</th>
              <th>Seguidos</th>
            </tr>
          </thead>
          <tbody>
            {[...data.points].reverse().map((p, i) => (
              <tr key={i}>
                <td>
                  {day(p.date)}
                  {p.time && <small>Analizado el {time(p.time)}</small>}
                </td>
                <td>{p.count}</td>
                <td>{p.following ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
const names = [
  'No te siguen',
  'Seguidores',
  'Seguidos',
  'Mutuos',
  'Nuevos',
  'Ausentes',
]
const icons = [
  UserRoundX,
  Users,
  UserRoundCheck,
  HeartHandshake,
  UserRoundPlus,
  UserRoundMinus,
]
const colors = [
  '#dc4067',
  '#7151df',
  '#3683cd',
  '#b046c7',
  '#168873',
  '#d47731',
]
const href = (user: string) => 'https://www.instagram.com/' + user + '/'
const deleted = (user: string) => /^__deleted__[a-z0-9_]+$/i.test(user)
export default function Dashboard({
  data,
  back,
  remove,
}: {
  data: Snapshot
  back: () => void
  remove: () => void
}) {
  const [tab, select] = useState(0),
    [q, search] = useState(''),
    [desc, sort] = useState(false),
    [limit, more] = useState(80)
  const lists = useMemo(
    () => [
      data.groups[0],
      fans(data.groups),
      follows(data.groups),
      data.groups[2],
      data.gained,
      data.lost,
    ],
    [data],
  )
  const hasPrevious = data.points.length > 1
  const unavailable = tab >= 4 && !hasPrevious
  const visible = useMemo(() => {
    const rows = lists[tab].filter((x) =>
      x.includes(q.trim().replace(/^@/, '').toLowerCase()),
    )
    return desc ? rows.reverse() : rows
  }, [lists, q, tab, desc])
  function download() {
    const rows = visible.map(
      (u) => u + ',' + names[tab] + ',' + (deleted(u) ? '' : href(u)),
    )
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(['\uFEFFUsuario,Grupo,Perfil\r\n' + rows.join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      }),
    )
    a.download = 'insta33-' + (data.user || 'drive') + '-' + names[tab] + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  return (
    <div className="dashboard">
      <button className="link" onClick={back}>
        <ArrowLeft />
        Inicio y cuentas
      </button>
      <div className="line">
        <h1>{data.user ? '@' + data.user : 'Análisis de Drive'}</h1>
        {data.user && (
          <>
            <button
              className="icon"
              title="Eliminar historial de esta cuenta"
              aria-label="Eliminar historial de esta cuenta"
              onClick={remove}
            >
              <Trash2 />
            </button>
          </>
        )}
      </div>
      <p>
        {data.user ? 'Exportación del ' : 'Vista temporal · Fecha de Drive: '}
        {day(data.points.at(-1)!.date)} · Analizada el {time(data.savedAt)}
      </p>
      <div className="stats">
        {lists.map((list, i) => {
          const Icon = icons[i]
          return (
            <button
              key={i}
              aria-pressed={i === tab}
              onClick={() => {
                select(i)
                search('')
                more(80)
              }}
            >
              <Icon color={colors[i]} />
              <b>{i >= 4 && !hasPrevious ? '—' : list.length}</b>
              {names[i]}
            </button>
          )
        })}
      </div>
      {data.user ? (
        <Evolution data={data} />
      ) : (
        <p>
          Solo se incluyen las partes visibles en Drive. Si faltan archivos,
          autorízalos antes de interpretar los resultados.
        </p>
      )}
      <section className="panel results">
        <div className="line">
          <h2>
            {names[tab]} {!unavailable && '· ' + visible.length}
          </h2>
          <button className="sub" disabled={!visible.length} onClick={download}>
            <Download />
            CSV
          </button>
        </div>
        <p>
          {unavailable
            ? 'Importa una segunda exportación de esta cuenta para comparar.'
            : tab === 0
              ? 'Cuentas que sigues y que no figuran entre tus seguidores en el archivo.'
              : tab === 5
                ? 'Ya no figuran en seguidores. Pueden haber cambiado de nombre, desactivado su cuenta o dejado de seguirte.'
                : tab === 4
                  ? 'Aparecen por primera vez respecto al análisis anterior.'
                  : 'Según las listas de la exportación.'}
        </p>
        {!unavailable && (
          <>
            <div className="flex gap-2 my-4">
              <label className="field">
                <Search />
                <input
                  type="search"
                  aria-label="Buscar usuario"
                  placeholder="Buscar usuario"
                  value={q}
                  onChange={(e) => {
                    search(e.target.value)
                    more(80)
                  }}
                />
              </label>
              <button className="sub" onClick={() => sort(!desc)}>
                <ArrowDownUp />
                {desc ? 'Z–A' : 'A–Z'}
              </button>
            </div>
            {visible.slice(0, limit).map((u) =>
              deleted(u) ? (
                <div className="person" key={u}>
                  Cuenta eliminada en el archivo
                </div>
              ) : (
                <a
                  key={u}
                  className="person"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={href(u)}
                >
                  <span>{u[0].toUpperCase()}</span>@{u}
                  <ExternalLink />
                </a>
              ),
            )}
            {!visible.length && <p>No hay cuentas para este filtro.</p>}
            {visible.length > limit && (
              <button className="sub mt-3" onClick={() => more(limit + 80)}>
                Mostrar más
              </button>
            )}
          </>
        )}
      </section>
    </div>
  )
}
