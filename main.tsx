import {useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {FileUp,Moon,Sun,ShieldCheck,UsersRound,Check,Download,ExternalLink,Search,RefreshCw,LogOut,Heart,UserPlus} from 'lucide-react'
import {accounts,retrieve,record,forget,Trends,Delete,type Snapshot} from './History'
import {analyze} from './parse'
import {authorize,clientId,cloudFiles,DriveError,loadGoogle} from './google'
import '@fontsource-variable/manrope'
import './style.css'

const labels=['No te siguen','No sigues','Mutuos']
const colors=['#9653fa','#fa488c','#ff9042']

function Results({groups}:{groups:string[][]}){
 const [tab,setTab]=useState(0),[q,query]=useState(''),[limit,more]=useState(100)
 const visible=groups[tab].filter(u=>u.includes(q.trim().replace(/^@/,'').toLowerCase()))
 const [a,b,c]=groups.map(g=>g.length), total=a+b+c
 function csv(all:boolean){
  const rows=(all?groups:groups.map((_,i)=>i===tab?visible:[])).flatMap((g,i)=>g.map(u=>[u,labels[i],'https://www.instagram.com/'+u+'/'].join(',')))
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\uFEFFUsuario,Grupo,Perfil\r\n'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  link.download='insta33'+(all?'':'-'+tab)+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 }
 return <section className="card text-left">
 <p className="my-4">{b+c} seguidores · {a+c} seguidos</p>
 <div className="grid grid-cols-3 gap-2">{groups.map((g,i)=><button className="stat" key={i} aria-pressed={tab===i} onClick={()=>{setTab(i);more(100)}}><strong style={{color:colors[i]}}>{g.length}</strong>{labels[i]}</button>)}</div>
 <div className="flex rounded-full overflow-hidden h-3 my-5 bg-gray-200" aria-label="Distribución de cuentas">{groups.map((g,i)=><span key={i} style={{width:100*g.length/(total||1)+'%',background:colors[i]}}/>)}</div>
 <h2 className="mb-4">{['No te siguen de vuelta','Te siguen y tú no les sigues','Seguimiento mutuo'][tab]} ({groups[tab].length})</h2>
 <div className="field"><Search/><input placeholder="Buscar usuario" aria-label="Buscar usuario" value={q} onChange={e=>{query(e.target.value);more(100)}}/></div>
 <div className="flex flex-wrap gap-3 justify-between my-5"><button className="small" onClick={()=>csv(true)}><Download/>Todo en CSV</button><button className="small" disabled={!visible.length} onClick={()=>csv(false)}>CSV del filtro ({visible.length})</button></div>
 {!visible.length&&<p>No hay usuarios en esta selección.</p>}
 {visible.slice(0,limit).map(u=><a key={u} className="row" href={'https://www.instagram.com/'+u+'/'} target="_blank" rel="noopener noreferrer">@{u}<ExternalLink/></a>)}
 {visible.length>limit&&<button className="small mt-4" onClick={()=>more(limit+50)}>Mostrar más</button>}
 </section>
}

type Session={token:string,until:number}
function Dashboard({session,exit}:{session:Session,exit:(message?:string)=>void}){
 const [groups,result]=useState<string[][]>()
 const [lost,loss]=useState<string[]>([])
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
    result(current);loss(diff);say(message);last=key
   }catch(e){
    if(signal.aborted)return
    if(e instanceof DriveError&&e.message.startsWith('Sesión'))return exit(e.message)
    last='';result(undefined);loss([])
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
  {!!lost.length&&<details className="card mt-4 text-left"><summary className="cursor-pointer">Ver cuentas ausentes ({lost.length})</summary>{lost.map(x=><a key={x} className="row" href={'https://www.instagram.com/'+x+'/'} target="_blank" rel="noreferrer">@{x}<ExternalLink/></a>)}</details>}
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
 <Results groups={local.groups}/>
 </main>:session?<Dashboard session={session} exit={exit}/>:<main className="login mx-auto text-center">
 <section className="card">
 <div className="orbit" aria-hidden="true"><div><Heart fill="currentColor"/></div><span><UsersRound size={48}/></span><div><UserPlus/></div></div>
 <h1>¿Quién no te sigue<br/><span>de vuelta?</span></h1>
 <p className="subtitle">Selecciona el ZIP de Instagram sin descomprimirlo. Verás los nombres de usuario al instante.</p>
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
