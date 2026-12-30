import { useRef } from 'react'
import {
  BookOpen,
  CalendarCheck,
  ExternalLink,
  FolderDown,
  ListChecks,
  Settings,
  X,
} from 'lucide-react'
const steps = [
  [
    Settings,
    'Elige tu cuenta',
    'En el Centro de cuentas abre Tu información y permisos → Exportar tu información → Crear exportación. Selecciona tu Instagram.',
  ],
  [
    ListChecks,
    'Selecciona las dos listas',
    'Elige Exportar al dispositivo. En Personalizar información marca solo Seguidores y seguidos, dentro de Conexiones.',
  ],
  [
    CalendarCheck,
    'Incluye todo el periodo',
    'Selecciona Todo el tiempo y JSON o HTML. Inicia la exportación y espera el aviso de Instagram.',
  ],
  [
    FolderDown,
    'Abre las listas o el ZIP en insta33',
    'Si ya están en Drive, elige followers_1.json, todas las demás partes de seguidores y following.json. Puedes añadirlos de uno en uno. Si tienes un ZIP, ábrelo sin descomprimir.',
  ],
] as const
import { metaExport, transfer } from './meta'
export function Guide() {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button className="guide" onClick={() => ref.current?.showModal()}>
        <BookOpen />
        Cómo obtener tus datos
        <ExternalLink />
      </button>
      <dialog ref={ref} aria-label="Guía de exportación" className="panel">
        <div className="line">
          <h2>Exporta desde Instagram</h2>
          <button
            className="icon"
            aria-label="Cerrar"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </div>
        {steps.map(([Icon, title, desc], i) => (
          <div className="step" key={title}>
            <span>
              <Icon />
            </span>
            <div>
              <b>
                {i + 1}. {title}
              </b>
              <p>{desc}</p>
            </div>
          </div>
        ))}
        <a
          className="primary"
          href={metaExport}
          target="_blank"
          rel="noreferrer"
        >
          Abrir Centro de cuentas <ExternalLink />
        </a>
        <details className="transfer">
          <summary>¿Se puede automatizar?</summary>
          <p>
            Meta permite programar algunas transferencias. Antes de autorizar,
            revisa el destino y selecciona únicamente Seguidores y seguidos. Si
            no aparece esa opción, usa la descarga al dispositivo. Elige cada
            archivo nuevo en insta33.
          </p>
          <a
            className="link"
            href={transfer()}
            target="_blank"
            rel="noreferrer"
          >
            Ver opciones de Meta para Drive <ExternalLink />
          </a>
        </details>
      </dialog>
    </>
  )
}
