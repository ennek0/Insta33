import {useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {FileUp,Moon,Sun,ShieldCheck,UsersRound,Check,Download,ExternalLink,Search,RefreshCw,LogOut,Heart,UserPlus} from 'lucide-react'
import {accounts,retrieve,record,forget,Trends,Delete,type Snapshot} from './History'
import {analyze} from './parse'
import {authorize,clientId,cloudFiles,DriveError,loadGoogle} from './google'
import '@fontsource-variable/manrope'
import './style.css'

type Decision='yes'|'no'
function Results({groups,user}:{groups:string[][],user?:string}){
 const key=user?'insta33:reviews:'+user:''
 const [marks,set]=useState<Map<string,Decision>>(()=>{
  try{return new Map(JSON.parse(localStorage.getItem(key)||'[]'))}catch{return new Map()}
 })
 const [warning,warn]=useState(false)
 const [query,search]=useState('')
 const [index,move]=useState(0)
 const [review,show]=useState(false)
 const [opened,open]=useState('')
 const [undo,remember]=useState<string>()
 const [lookup,find]=useState('')
 const handle=lookup.trim().replace(/^@/,'').toLowerCase()
 const candidates=groups[0].filter(u=>!/^__deleted__[a-z0-9_]+$/i.test(u))
 const excluded=groups[0].length-candidates.length
 const mutual=groups[2].includes(handle)
 const follows=mutual||groups[0].includes(handle)
 const follower=mutual||groups[1].includes(handle)
 const confirmed=candidates.filter(u=>marks.get(u)==='yes')
 const pending=candidates.filter(u=>!marks.has(u))
 const skipped=candidates.length-confirmed.length-pending.length
 const current=pending[index%pending.length]
 const visible=confirmed.filter(u=>u.includes(query.trim().replace(/^@/,'').toLowerCase()))
 function save(next:Map<string,Decision>){
  set(next);open('')
  if(key)try{localStorage.setItem(key,JSON.stringify([...next]));warn(false)}catch{warn(true)}
 }
 function mark(u:string,decision?:Decision){
  const next=new Map(marks)
  if(decision)next.set(u,decision)
  else next.delete(u)
  remember(decision?u:undefined)
  save(next)
 }
 function csv(){
  const rows=visible.map(u=>u+',https://www.instagram.com/'+u+'/')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\uFEFFUsuario,Perfil\r\n'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  link.download='insta33-confirmados.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 }
 return <section className="card text-left reviewed">
 <h2>No te siguen de vuelta</h2>
 <p className="mt-2 text-sm">En el ZIP · {groups[1].length+groups[2].length} seguidores · {groups[0].length+groups[2].length} seguidos</p>
 {excluded>0&&<p className="mt-2 text-sm">Registros excluidos por la marca de cuenta eliminada: {excluded}.</p>}
 <details className="changes">
 <summary>Comprobar un usuario en el ZIP</summary>
 <div className="field"><Search/><input placeholder="@usuario" aria-label="Usuario exacto" autoCapitalize="none" spellCheck={false} value={lookup} onChange={e=>find(e.target.value)}/></div>
 {handle&&<p className="mt-2 text-sm" aria-live="polite">En seguidores: {follower?'sí':'no'} · En seguidos: {follows?'sí':'no'}</p>}
 <p className="my-2 text-xs">Busca el nombre exacto de la fecha de exportación. Si las cifras difieren mucho de Instagram, comprueba que elegiste todo el periodo y la cuenta correcta.</p>
 </details>
 <p className="mt-2 text-sm" role="status">{confirmed.length} confirmados por ti · Pendientes: {pending.length} · {skipped} ocultos</p>
 <p className="mt-3 text-sm">Solo revisamos cuentas de seguidos que faltan en seguidores. Antes de continuar, comprueba que Instagram esté abierto con la misma cuenta del ZIP. Abrir un perfil no confirma si te sigue hoy.</p>
 {warning&&<p role="alert">No se han podido guardar las decisiones en este navegador.</p>}
 {!key&&<p className="mt-2 text-sm">Las decisiones solo se conservan durante esta consulta.</p>}
 {pending.length>0&&<button className="cta" onClick={()=>show(!review)}>{review?'Cerrar revisión':'Revisar pendientes ('+pending.length+')'}</button>}
 {review&&current&&<div className="my-4 p-4 rounded-xl bg-violet-500/10">
 <p className="text-sm">Perfil pendiente de revisión</p>
 <a className="row" href={'https://www.instagram.com/'+current+'/'} target="_blank" rel="noopener noreferrer" onClick={()=>open(current)}>@{current}<ExternalLink/></a>
 <div className="flex flex-wrap gap-2 mt-3">
 <button className="small" disabled={opened!==current} onClick={()=>mark(current,'yes')}>Se abre</button>
 <button className="small" onClick={()=>mark(current,'no')}>Ocultar</button>
 {pending.length>1&&<button className="small" onClick={()=>{move(index+1);open('')}}>Saltar</button>}
 </div></div>}
 <div className="flex flex-wrap gap-3 my-4">
 {undo&&<button className="help" onClick={()=>mark(undo)}>Deshacer última marca</button>}
 {!!skipped&&<button className="help" onClick={()=>{
 const next=new Map(marks)
 for(const u of candidates)if(next.get(u)==='no')next.delete(u)
 save(next);remember(undefined);move(0);show(true)
 }}>Volver a revisar ocultos</button>}
 </div>
 {confirmed.length>0&&<>
 <div className="field"><Search/><input placeholder="Buscar entre confirmados" aria-label="Buscar usuario" value={query} onChange={e=>search(e.target.value)}/></div>
 <button className="small my-4" disabled={!visible.length} onClick={csv}><Download/>Exportar CSV ({visible.length})</button>
 {!visible.length&&<p>Sin coincidencias.</p>}
 {visible.map(u=><div key={u} className="row"><a className="flex gap-2 items-center min-w-0 break-all" href={'https://www.instagram.com/'+u+'/'} target="_blank" rel="noopener noreferrer">@{u}<ExternalLink className="shrink-0"/></a><button className="help" onClick={()=>mark(u,'no')}>Ocultar</button></div>)}
 </>}
 {!candidates.length&&<p>No hay perfiles para revisar en esta exportación.</p>}
 </section>
}

type Session={token:string,until:number}
function Dashboard({session,exit}:{session:Session,exit:(message?:string)=>void}){
 const [groups,result]=useState<string[][]>()
 const [status,say]=useState('Buscando tus exportaciones en Drive…')
 const [retry,refresh]=useState(0)
 const [busy,wait]=useState(true)
 useEffect(()=>{
  const controller=new AbortController()
  const {signal}=controller
  let last='',running=false
  async function check(){
   if(running||document.hidden)return
   if(Date.now()>=session.until)return exit('Tu sesión ha caducado. Vuelve a entrar.')
   running=true
   wait(true)
   try{
    const files=await cloudFiles(session.token,signal)
    if(signal.aborted)return
    if(!files.length)throw new DriveError('Todavía no hay archivos ZIP en la carpeta insta33.')
    const key=JSON.stringify(files.map(f=>f.key))
    if(last===key)return
    const current=await analyze([await files[0].read()])
    if(signal.aborted)return
    const now=new Set([...current[1],...current[2]])
    let diff:string[]=[]
    let message='Análisis actualizado · Se revisará Drive cada 30 segundos.'
    if(files[1]){
     try{
      const previous=await analyze([await files[1].read()])
      diff=[...previous[1],...previous[2]].filter(x=>!now.has(x))
      message='Comparación actualizada · '+diff.length+' cuentas ausentes desde la exportación anterior.'
     }catch(e){
      if(e instanceof DriveError)throw e
      message='Análisis actual listo. No se pudo comparar el ZIP anterior.'
     }
    }
    if(signal.aborted)return
    result(current);say(message);last=key
   }catch(e){
    if(signal.aborted)return
    if(e instanceof DriveError&&e.message.startsWith('Sesión'))return exit(e.message)
    last='';result(undefined)
    say(e instanceof DriveError?e.message:'No se pudo completar el análisis. Comprueba tu conexión y que el ZIP incluya ambas listas.')
   }finally{running=false;if(!signal.aborted)wait(false)}
  }
  check()
  const timer=setInterval(check,30000)
  const expiry=setTimeout(()=>exit('Tu sesión ha caducado. Vuelve a entrar.'),Math.max(0,session.until-Date.now()))
  document.addEventListener('visibilitychange',check)
  return ()=>{controller.abort();clearInterval(timer);clearTimeout(expiry);document.removeEventListener('visibilitychange',check)}
 },[session,retry])
 return <main className="mx-auto text-center">
  <h1>Tus <span>seguidores</span></h1>
  <p role="status" className="my-5">{status}</p>
  {groups?<Results groups={groups}/>:!busy&&<section className="card text-left">
   <h2>Prepara tu exportación</h2>
   <ol className="list-decimal pl-5 my-4 space-y-3">
    <li>En Instagram, abre Tu información y permisos y solicita una exportación al dispositivo.</li>
    <li>Selecciona Seguidores y seguidos, todo el periodo y formato JSON o HTML.</li>
    <li>Guarda el ZIP sin descomprimir en <b>Mi unidad → insta33</b>. Usa solo una cuenta de Instagram por carpeta y un ZIP completo por fecha.</li>
   </ol>
   <p>Al volver a esta pestaña, insta33 buscará el archivo automáticamente.</p>
   <div className="flex flex-wrap gap-3 mt-4"><a className="small" target="_blank" rel="noreferrer" href="https://accountscenter.instagram.com/info_and_permissions/">Abrir Instagram <ExternalLink/></a><a className="small" target="_blank" rel="noreferrer" href="https://drive.google.com/drive/my-drive">Abrir Drive <ExternalLink/></a></div>
  </section>}
  <button className="small mx-auto mt-5" disabled={busy} onClick={()=>refresh(retry+1)}><RefreshCw className={busy?'animate-spin':''}/>{busy?'Sincronizando…':'Actualizar'}</button>
 </main>
}

function App(){
 const [dark,toggle]=useState(localStorage.theme==='dark')
 const [session,start]=useState<Session>()
 const [ready,setReady]=useState(false),[busy,wait]=useState(false)
 const [message,say]=useState('')
 function prepare(){
  if(!clientId){say('El acceso aún no está disponible. Falta configurar Google en esta web.');return}
  say('')
  loadGoogle().then(()=>setReady(true)).catch(()=>say('No se pudo cargar Google. Comprueba tu conexión.'))
 }
 const picker=useRef<HTMLInputElement>(null)
 const [local,setLocal]=useState<Snapshot>()
 const [profiles,list]=useState(accounts)
 const [note,notify]=useState('')
 function home(){
  list(accounts());setLocal(undefined);notify('');report('');window.scrollTo(0,0)
 }
 const [error,report]=useState('')
 async function upload(file?:File){
  if(!file)return
  report('');wait(true)
  try{
   if(!/\.zip$/i.test(file.name))return report('Selecciona el ZIP original de Instagram.')
   const saved=record(file,await analyze([file]))
   setLocal(saved.snapshot);notify(saved.note);list(accounts())
   window.scrollTo(0,0)
  }catch(e){
   report(e instanceof Error&&/^(Falta|No se pudo interpretar|ZIP demasiado|Las listas)/.test(e.message)?e.message:'No se pudo leer el ZIP. Comprueba que incluya seguidores y seguidos.')
  }finally{wait(false)}
 }
 async function login(){
  if(!ready)return prepare()
  wait(true);say('')
  try{
   const grant=await authorize()
   start({token:grant.access_token,until:Date.now()+Number(grant.expires_in)*1000})
  }catch{say('No se pudo iniciar sesión. Permite ventanas emergentes y autoriza la lectura de Drive.')}
  finally{wait(false)}
 }
 function exit(reason=''){
  start(undefined);say(reason)
  if(session&&!reason)window.google?.accounts.oauth2.revoke(session.token,()=>{})
 }
 return <div className={dark?'page dark':'page'}>
 <header><nav className="flex items-center justify-between mx-auto">
 <div className="brand flex items-center"><span><UsersRound size={25}/><Check size={14} strokeWidth={4}/></span>insta33</div>
 <div className="flex gap-2">{session&&<button className="small" onClick={()=>exit()}><LogOut/>Salir</button>}
 <button className="theme" aria-label={dark?'Modo claro':'Modo oscuro'} onClick={()=>{localStorage.theme=dark?'light':'dark';toggle(!dark)}}>{dark?<Sun/>:<Moon/>}</button></div>
 </nav></header>
 {local?<main className="mx-auto text-center">
 <div className="flex flex-wrap justify-center gap-2 mb-4">
 <button className="small" onClick={home}>Analizar otro ZIP</button>
 {profiles.some(x=>x.user===local.user)&&<Delete onClick={()=>{if(forget(local.user))home()}}/>}
 </div>
 <Trends data={local} note={note}/>
 <Results groups={local.groups} user={local.user}/>
 </main>:session?<Dashboard session={session} exit={exit}/>:<main className="login mx-auto text-center">
 <section className="card">
 <div className="orbit" aria-hidden="true"><div><Heart fill="currentColor"/></div><span><UsersRound size={48}/></span><div><UserPlus/></div></div>
 <h1>¿Quién no te sigue<br/><span>de vuelta?</span></h1>
 <p className="subtitle">Selecciona el ZIP de Instagram sin descomprimirlo. Revisa qué perfiles se abren y guarda tu lista de confirmados.</p>
 <input hidden ref={picker} type="file" accept=".zip,application/zip,application/x-zip-compressed" onChange={e=>{const file=e.target.files?.[0];e.target.value='';upload(file)}}/>
 <button className="cta" disabled={busy} onClick={()=>picker.current?.click()}><FileUp/>Seleccionar ZIP de Instagram</button>
 <p className="text-sm mt-3">Guardamos las listas y su evolución en este navegador. El ZIP no se guarda.</p>
 {profiles.map(({user})=><button key={user} className="small w-full mt-3 break-all" onClick={()=>{
 const item=retrieve(user)
 if(item){setLocal(item);notify('');window.scrollTo(0,0)}
 else{report('No se encontró el análisis guardado.');list(accounts())}
 }}>Ver último análisis · @{user}</button>)}
 {error&&<p role="alert" className="mt-4 text-sm">{error}</p>}
 <details className="mt-6" onToggle={e=>{if(e.currentTarget.open&&!ready)prepare()}}>
 <summary className="cursor-pointer help mb-4">Usar Google Drive</summary>
 <button className="google" disabled={busy||!clientId||(!ready&&!message)} onClick={login}>
 <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.05-3.71 1.05-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.15a11 11 0 0 0 0 9.88Z"/><path fill="#EA4335" d="M12 5.37c1.62 0 3.07.56 4.21 1.65l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.85 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37Z"/></svg>
 {busy?'Conectando…':!ready&&message&&clientId?'Reintentar':'Continuar con Google'}</button>
 {message&&<p role="alert" className="mt-4 text-sm">{message}</p>}
 <p className="text-sm mt-5">Google pedirá permiso de lectura de todo Drive. Solo buscamos tus dos ZIP más recientes en Mi unidad / insta33.</p>
 </details>
 </section>
 <p className="mt-6 flex items-center justify-center gap-2 text-sm"><ShieldCheck size={17}/>Análisis local · Sin contraseña de Instagram</p>
 </main>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
