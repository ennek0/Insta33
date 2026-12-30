import { fail, limit } from './model.ts'
export const clientId: string =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '467342353898-4felutt5ol13f2a90g6h31t93j82cfeh.apps.googleusercontent.com'
export const pickerKey = import.meta.env.VITE_GOOGLE_PICKER_KEY || ''
// Separate OAuth client, only configured after restricted scope approval.
export const discoveryClient: string =
  import.meta.env.VITE_APPROVED_DRIVE_READONLY_CLIENT_ID || ''
const base = 'https://www.googleapis.com/auth/'
type Grant = { access_token: string; expires_in: number; scope: string }
type Pick = { id: string; parentId?: string }
type PickerResult = { action: string; docs?: Pick[] }
interface Builder {
  enableFeature(value: string): this
  setAppId(s: string): this
  setDeveloperKey(s: string): this
  setOAuthToken(s: string): this
  addView(v: unknown): this
  setCallback(fn: (result: PickerResult) => void): this
  setLocale(s: string): this
  build(): { setVisible(b: boolean): void }
}
declare global {
  interface Window {
    gapi?: { load: (name: string, opts: object) => void }
    google?: {
      picker?: {
        Feature: { MULTISELECT_ENABLED: string }
        PickerBuilder: new () => Builder
        DocsView: new () => {
          setMimeTypes: (m: string) => unknown
          setQuery: (q: string) => unknown
        }
      }
      accounts?: {
        oauth2: {
          initTokenClient(opts: {
            client_id: string
            scope: string
            prompt: string
            include_granted_scopes: boolean
            callback: (response: Grant) => void
            error_callback: () => void
          }): { requestAccessToken(): void }
          revoke(token: string, done: () => void): void
        }
      }
    }
  }
}
function script(src: string) {
  return new Promise<void>((ok, bad) => {
    const el = document.createElement('script')
    el.src = src
    el.onload = () => ok()
    el.onerror = bad
    document.head.append(el)
  })
}
export async function connectScript() {
  if (!window.google?.accounts?.oauth2)
    await script('https://accounts.google.com/gsi/client')
  if (!window.google?.accounts?.oauth2) fail('Google no está disponible.')
}
export type Session = { token: string; until: number; discovery: boolean }
export function authorize(discovery = false) {
  if (discovery && !discoveryClient)
    fail('La búsqueda ampliada no está disponible.')
  const scope = base + (discovery ? 'drive.readonly' : 'drive.file')
  return new Promise<Session>((ok, bad) => {
    const cancel = () =>
      bad(
        new Error(
          'Acceso cancelado o bloqueado. Comprueba los permisos y las ventanas emergentes.',
        ),
      )
    window
      .google!.accounts!.oauth2.initTokenClient({
        client_id: discovery ? discoveryClient : clientId,
        scope,
        prompt: 'select_account',
        include_granted_scopes: false,
        error_callback: cancel,
        callback: (r) =>
          r.access_token &&
          r.expires_in > 0 &&
          r.scope?.split(' ').includes(scope)
            ? ok({
                token: r.access_token,
                discovery,
                until: Date.now() + r.expires_in * 1000,
              })
            : cancel(),
      })
      .requestAccessToken()
  })
}
export async function chooseFile(session: Session) {
  if (session.discovery)
    fail('Usa el acceso por archivos para abrir el selector.')
  if (!window.gapi) await script('https://apis.google.com/js/api.js')
  await new Promise<void>((ok, bad) =>
    window.gapi!.load('picker', {
      callback: ok,
      onerror: bad,
      timeout: 12000,
      ontimeout: bad,
    }),
  )
  const picker = window.google!.picker!
  const view = new picker.DocsView()
  view.setQuery('follow')
  return new Promise<Pick[] | undefined>((ok, bad) => {
    new picker.PickerBuilder()
      .setAppId(clientId.split('-')[0])
      .setDeveloperKey(pickerKey)
      .setOAuthToken(session.token)
      .setLocale('es')
      .enableFeature(picker.Feature.MULTISELECT_ENABLED)
      .addView(
        view.setMimeTypes(
          'application/zip,application/x-zip-compressed,application/json,text/json,text/plain,application/octet-stream,text/html',
        ),
      )
      .setCallback((r) => {
        if (r.action === 'cancel') ok(undefined)
        if (r.action === 'picked') ok(r.docs)
        if (r.action === 'error') bad()
      })
      .build()
      .setVisible(true)
  })
}
export type Item = {
  id: string
  name: string
  size: string
  parents?: string[]
  mimeType?: string
  modifiedTime: string
  version: string
}
export async function drive(session: Session, signal: AbortSignal) {
  async function request(path: string) {
    if (Date.now() >= session.until)
      fail('Sesión de Google caducada. Vuelve a conectar.')
    const res = await fetch(
      'https://www.googleapis.com/drive/v3/files' + path,
      {
        signal,
        headers: { Authorization: 'Bearer ' + session.token },
        cache: 'no-store',
        credentials: 'omit',
      },
    )
    if (res.status === 401)
      fail('Sesión de Google caducada. Vuelve a conectar.')
    if (!res.ok)
      fail('Drive no pudo leer los archivos. Comprueba la red y los permisos.')
    return res
  }
  const fields = 'id,name,size,modifiedTime,version,parents,mimeType'
  function id(value: string) {
    if (!/^[-\w]+$/.test(value)) fail('Identificador de Drive no válido.')
    return value
  }
  async function info(value: string): Promise<Item> {
    return (await request('/' + id(value) + '?fields=' + fields)).json()
  }
  async function download(item: Item) {
    if (
      !/\.(zip|json|html?)$/i.test(item.name) ||
      !Number.isFinite(+item.size) ||
      +item.size > limit
    )
      fail('Selecciona archivos ZIP, JSON o HTML válidos.')
    const blob = await (await request('/' + id(item.id) + '?alt=media')).blob()
    if (
      blob.size !== +item.size ||
      (await info(item.id)).version !== item.version
    )
      fail('El archivo cambió durante la descarga. Vuelve a intentarlo.')
    return new File([blob], item.name)
  }
  async function authorized(): Promise<Item[]> {
    const names = [
      'follow',
      'seguidor',
      'seguid',
      'siguiendo',
      'cuentas que sigues',
      'instagram-',
      '1-instagram-',
      'connections',
      'conexiones',
    ]
    const q =
      "trashed = false and 'me' in owners and (" +
      names.map((n) => "name contains '" + n + "'").join(' or ') +
      ')'
    const params = new URLSearchParams({
      q,
      spaces: 'drive',
      pageSize: '100',
      fields: 'nextPageToken,incompleteSearch,files(' + fields + ')',
    })
    const files: Item[] = []
    for (let page = 0; page < 10; page++) {
      const data = await (await request('?' + params)).json()
      if (data.incompleteSearch)
        fail('Drive devolvió una búsqueda incompleta. Inténtalo otra vez.')
      files.push(...data.files)
      if (!data.nextPageToken) return files
      params.set('pageToken', data.nextPageToken)
    }
    return fail('Hay demasiados resultados. Usa la selección de archivos.')
  }
  return { info, download, authorized }
}
