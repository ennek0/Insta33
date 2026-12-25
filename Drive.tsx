import {authorize,clientId,cloudFiles,DriveError,loadGoogle,type Archive} from './google'
import {useEffect,useState} from 'react'
import {FolderSync} from 'lucide-react'
import {analyze,valid} from './parse'

type Folder=FileSystemDirectoryHandle & {
 values():AsyncIterableIterator<FileSystemHandle>
 queryPermission():Promise<PermissionState>
 requestPermission():Promise<PermissionState>
}
const pick=(window as Window & {showDirectoryPicker?:()=>Promise<Folder>}).showDirectoryPicker
type Pair={folder:Folder,user:string}
function storage(value?:Pair|null){
 return new Promise<Pair|undefined>((resolve,reject)=>{
  const req=indexedDB.open('followcheck',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('sync')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result
   const tx=db.transaction('sync','readwrite')
   const store=tx.objectStore('sync')
   const op=value===undefined?store.get('folder'):value?store.put(value,'folder'):store.delete('folder')
   tx.oncomplete=()=>{db.close();resolve(value===undefined?op.result:undefined)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
export default function Drive({user,update}:{user:string,update:(name:string,groups?:string[][])=>void}){
 const [ready,loaded]=useState(false),[waiting,requesting]=useState(false)
 const [cloud,session]=useState<{token:string,user:string,expires:number}>()
 const [pair,set]=useState<Pair>(),[msg,say]=useState(''),[paused,pause]=useState(false)
 const [lost,loss]=useState<string[]>([]),[alerts,alert]=useState(false)
 useEffect(()=>{if(pick)storage().then(set).catch(()=>say('El navegador no permite recordar carpetas.'))},[])
 useEffect(()=>{
  if((!pair&&!cloud)||paused)return
  const controller=new AbortController()
  let stopped=false,running=false,last=''
  async function check(){
   if(running||document.hidden)return
   running=true
   const user=cloud?.user??pair!.user
   try{
    let recent:Archive[]
    if(cloud){
     if(Date.now()>=cloud.expires)throw new DriveError('Sesión caducada. Vuelve a conectar Google.')
     recent=await cloudFiles(cloud.token,controller.signal)
    }else{
     const folder=pair!.folder
     if(await folder.queryPermission()!=='granted'){
      if(!stopped){update(user);pause(true);say('Autoriza la lectura para reanudar.')}
      return
     }
     const zips:File[]=[]
     for await(const entry of folder.values()){
      if(entry.kind==='file'&&/\.zip$/i.test(entry.name))zips.push(await (entry as FileSystemFileHandle).getFile())
     }
     recent=zips.sort((a,b)=>b.lastModified-a.lastModified).slice(0,2).map(f=>({key:JSON.stringify([f.name,f.lastModified,f.size]),read:async()=>f}))
    }
    if(stopped)return
    const key=JSON.stringify(recent.map(f=>f.key))
    if(key===last)return
    if(!recent.length){say('Esperando el primer ZIP…');loss([]);update(user);last=key;return}
    const newest=await recent[0].read()
    const groups=await analyze([newest])
    const previous=await recent[1]?.read()
    const before=previous?await analyze([previous]):null
    if(stopped)return
    const now=new Set([...groups[1],...groups[2]])
    const gone=before?[...before[1],...before[2]].filter(x=>!now.has(x)):[]
    loss(gone)
    update(user,groups)
    say(newest.name+(before?' · Comparado con '+previous!.name+' · '+gone.length+' cuentas ya no figuran como seguidoras.':' · Añade otro ZIP más reciente para detectar cambios.'))
    if(last&&alerts&&Notification.permission==='granted'){
     try{new Notification('FollowCheck',{body:'Nueva exportación analizada. Cuentas que ya no te siguen: '+gone.length})}catch{}
    }
    last=key
   }catch(e){if(!stopped){
    if(e instanceof DriveError&&e.message.startsWith('Sesión')){session(undefined);update('');loss([]);say(e.message);return}
    say(e instanceof DriveError?e.message:'No se pudieron leer los últimos ZIP. Comprueba que cada uno incluya ambas listas. Se volverá a intentar.');update(user);loss([]);last=''}}
   finally{running=false}
  }
  check()
  const timer=setInterval(check,30000)
  document.addEventListener("visibilitychange",check)
  return ()=>{stopped=true;controller.abort();clearInterval(timer);document.removeEventListener("visibilitychange",check)}
 },[pair,paused,alerts,cloud])
 async function connect(){
  if(!valid.test(user))return say('Escribe primero tu usuario de Instagram.')
  try{
   const next={folder:await pick!.call(window),user}
   await storage(next)
   update(user);set(next);say('Revisando carpeta…')
  }catch(e){if((e as Error).name!=='AbortError')say('No se pudo conectar la carpeta. Prueba en Chrome o Edge de escritorio.')}
 }
 async function login(){
  if(!valid.test(user))return say('Introduce primero tu usuario de Instagram.')
  requesting(true)
  try{
   const grant=await authorize()
   session({user,token:grant.access_token,expires:Date.now()+Number(grant.expires_in)*1000})
   update(user);say('Buscando ZIP en Google Drive…')
  }catch{say('No se completó el acceso a Drive. Permite ventanas emergentes y autoriza la lectura.')}
  finally{requesting(false)}
 }
 return <section className="card text-left mt-5 break-words">
 <details open={!!pair||!!cloud||!!msg||undefined} onToggle={e=>{
  if(e.currentTarget.open&&clientId&&!ready&&!pair)loadGoogle().then(()=>loaded(true)).catch(()=>say('No se pudo cargar Google. Cierra y abre este panel para reintentar.'))
 }}>
 <summary className="cursor-pointer font-bold"><FolderSync className="inline mr-2 accent"/>Sincronizar con Google Drive</summary>
 <p className="my-3 text-sm">Crea la carpeta <b>FollowCheck</b> en Mi unidad. Guarda allí un ZIP completo por fecha de una sola cuenta de Instagram. Con la página visible comparamos los dos más recientes por fecha de modificación cada 30 segundos.</p>
 {pair||cloud?<><b>@{cloud?.user??pair?.user} · {pair?.folder.name??'Mi unidad / FollowCheck'}</b>
 <div className="flex flex-wrap gap-2 mt-3">
 {pair&&paused&&<button className="small" onClick={async()=>{try{if(await pair.folder.requestPermission()==='granted')pause(false)}catch{say('Vuelve a conectar la carpeta.')}}}>Reanudar</button>}
 {'Notification' in window&&<button className="small" onClick={async()=>{if(alerts)return alert(false);if(await Notification.requestPermission()==='granted')alert(true);else say('Avisos bloqueados por el navegador.')}}>{alerts?'Silenciar avisos':'Activar avisos'}</button>}
 <button className="small" onClick={async()=>{
  if(pair)await storage(null)
  if(cloud)window.google?.accounts.oauth2.revoke(cloud.token,()=>{})
  session(undefined);set(undefined);pause(false);loss([]);say('');alert(false);update('')
 }}>{cloud?'Desconectar Google':'Olvidar carpeta'}</button></div></>:<>
 {clientId?<><p className="text-sm mb-3">Elige la cuenta de Google que contiene la carpeta. Google solicita lectura de todo Drive. FollowCheck consulta la carpeta indicada y descarga solo sus ZIP para analizarlos en este dispositivo. Tendrás que renovar el acceso cuando caduque.</p>
 <button className="small" disabled={!ready||waiting} onClick={login}>{waiting?'Esperando a Google…':'Conectar con Google'}</button></>:<p className="text-sm">El acceso automático requiere configurar Google OAuth. Puedes elegir un ZIP de Drive desde el selector de archivos de tu móvil.</p>}
 {pick&&<button className="small mt-3" onClick={connect} disabled={waiting}>Elegir carpeta sincronizada</button>}
 </>}
 <p role="status" className="mt-3 text-sm">{msg}</p>
 {lost.length>0&&<details><summary className="cursor-pointer">Ver cuentas ausentes ({lost.length})</summary><div className="max-h-52 overflow-auto">{lost.map(x=><a key={x} className="row" href={'https://www.instagram.com/'+x+'/'} rel="noreferrer" target="_blank">@{x}</a>)}</div></details>}
 </details></section>
}
