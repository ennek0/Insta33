import { fail, identity, limit } from './model.ts'
export const clientId: string =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '467342353898-4felutt5ol13f2a90g6h31t93j82cfeh.apps.googleusercontent.com'
export const pickerKey = import.meta.env.VITE_GOOGLE_PICKER_KEY || ''
const base = 'https://www.googleapis.com/auth/'
type Grant = { access_token: string; expires_in: number; scope: string }
type PickerResult = { action: string; docs?: { id: string }[] }
interface Builder {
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
        PickerBuilder: new () => Builder
        DocsView: new () => { setMimeTypes: (m: string) => unknown }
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
export type Session = { token: string; until: number; folder: boolean }
export function authorize(folder: boolean) {
  const scope = base + (folder ? 'drive.readonly' : 'drive.file')
  return new Promise<Session>((ok, bad) => {
    const cancel = () =>
      bad(
        new Error(
          'Acceso cancelado o bloqueado. Comprueba los permisos y las ventanas emergentes.',
        ),
      )
    window
      .google!.accounts!.oauth2.initTokenClient({
        client_id: clientId,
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
                until: Date.now() + r.expires_in * 1000,
                folder,
              })
            : cancel(),
      })
      .requestAccessToken()
  })
}
export async function chooseFile(session: Session) {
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
  return new Promise<string | undefined>((ok, bad) => {
    new picker.PickerBuilder()
      .setAppId(clientId.split('-')[0])
      .setDeveloperKey(pickerKey)
      .setOAuthToken(session.token)
      .setLocale('es')
      .addView(
        new picker.DocsView().setMimeTypes(
          'application/zip,application/x-zip-compressed',
        ),
      )
      .setCallback((r) => {
        if (r.action === 'cancel') ok(undefined)
        if (r.action === 'picked') ok(r.docs?.[0]?.id)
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
  const fields = 'id,name,size,modifiedTime,version'
  async function list(q: string) {
    const rows: Item[] = []
    let page = ''
    do {
      const params = new URLSearchParams({
        q: q + ' and trashed=false',
        fields: 'nextPageToken,files(' + fields + ')',
        pageSize: '100',
        spaces: 'drive',
      })
      if (page) params.set('pageToken', page)
      const data = await (await request('?' + params)).json()
      rows.push(...data.files)
      page = data.nextPageToken
    } while (page)
    return rows
  }
  function id(value: string) {
    if (!/^[-\w]+$/.test(value)) fail('Identificador de Drive no válido.')
    return value
  }
  async function info(value: string): Promise<Item> {
    return (await request('/' + id(value) + '?fields=' + fields)).json()
  }
  async function files() {
    if (!session.folder) fail('Selecciona el archivo en Google Picker.')
    const dirs = await list(
      "name='insta33' and mimeType='application/vnd.google-apps.folder' and 'root' in parents",
    )
    if (!dirs.length)
      fail(
        'Crea la carpeta insta33 en Mi unidad y guarda allí el ZIP original.',
      )
    if (dirs.length !== 1)
      fail(
        'Hay varias carpetas insta33 en Mi unidad. Conserva solo una con ese nombre.',
      )
    return (
      await list(
        "'" +
          id(dirs[0].id) +
          "' in parents and mimeType!='application/vnd.google-apps.folder'",
      )
    ).filter((f) => /\.zip$/i.test(f.name) && identity(f.name))
  }
  async function download(item: Item) {
    if (
      !/\.zip$/i.test(item.name) ||
      !Number.isFinite(+item.size) ||
      +item.size > limit
    )
      fail('Selecciona un ZIP de hasta 512 MB.')
    const blob = await (await request('/' + id(item.id) + '?alt=media')).blob()
    if (
      blob.size !== +item.size ||
      (await info(item.id)).version !== item.version
    )
      fail('El ZIP cambió durante la descarga. Vuelve a intentarlo.')
    return new File([blob], item.name)
  }
  return { info, files, download }
}
