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
 const [pair,set]=useState<Pair>(),[msg,say]=useState(''),[paused,pause]=useState(false)
 const [lost,loss]=useState<string[]>([]),[alerts,alert]=useState(false)
 useEffect(()=>{if(pick)storage().then(set).catch(()=>say('El navegador no permite recordar carpetas.'))},[])
 useEffect(()=>{
  if(!pair||paused)return
  let stopped=false,running=false,last=''
  async function check({folder,user}:Pair){
   if(running)return
   running=true
   try{
    if(await folder.queryPermission()!=='granted'){
     if(!stopped){update(user);pause(true);say('Autoriza la lectura para reanudar.')}
     return
    }
    const zips:File[]=[]
    for await(const entry of folder.values()){
     if(entry.kind==='file'&&/\.zip$/i.test(entry.name))zips.push(await (entry as FileSystemFileHandle).getFile())
    }
    if(stopped)return
    const recent=zips.sort((a,b)=>b.lastModified-a.lastModified).slice(0,2)
    const key=JSON.stringify(recent.map(f=>[f.name,f.lastModified,f.size]))
    if(key===last)return
    if(!recent.length){say('Esperando el primer ZIP…');loss([]);update(user);last=key;return}
    const groups=await analyze([recent[0]])
    const before=recent[1]?await analyze([recent[1]]):null
    if(stopped)return
    const now=new Set([...groups[1],...groups[2]])
    const gone=before?[...before[1],...before[2]].filter(x=>!now.has(x)):[]
    loss(gone)
    update(user,groups)
    say(recent[0].name+(before?' · Comparado con '+recent[1].name+' · '+gone.length+' cuentas ya no figuran como seguidoras.':' · Añade otro ZIP más reciente para detectar cambios.'))
    if(last&&alerts&&Notification.permission==='granted'){
     try{new Notification('FollowCheck',{body:'Nueva exportación analizada. Cuentas que ya no te siguen: '+gone.length})}catch{}
    }
    last=key
   }catch{if(!stopped){say('No se pudieron leer los últimos ZIP. Comprueba que cada uno incluya ambas listas. Se volverá a intentar.');update(user);loss([]);last=''}}
   finally{running=false}
  }
  check(pair)
  const timer=setInterval(()=>check(pair),30000)
  return ()=>{stopped=true;clearInterval(timer)}
 },[pair,paused,alerts])
 async function connect(){
  if(!valid.test(user))return say('Escribe primero tu usuario de Instagram.')
  try{
   const next={folder:await pick!.call(window),user}
   await storage(next)
   update(user);set(next);say('Revisando carpeta…')
  }catch(e){if((e as Error).name!=='AbortError')say('No se pudo conectar la carpeta. Prueba en Chrome o Edge de escritorio.')}
 }
 return <section className="card text-left mt-5 break-words">
 <details open={!!pair||undefined}>
 <summary className="cursor-pointer font-bold"><FolderSync className="inline mr-2 accent"/>Google Drive para ordenadores</summary>
 <p className="my-3 text-sm">Usa una carpeta sincronizada exclusiva para una cuenta. Guarda cada exportación completa de Instagram como un ZIP distinto. FollowCheck revisa la carpeta cada 30 segundos con la página abierta y compara los dos ZIP más recientes por fecha de modificación. Recuerda la carpeta y el usuario en este navegador.</p>
 {pair?<><b>@{pair.user} · {pair.folder.name}</b>
 <div className="flex flex-wrap gap-2 mt-3">
 {paused&&<button className="small" onClick={async()=>{try{if(await pair.folder.requestPermission()==='granted')pause(false)}catch{say('Vuelve a conectar la carpeta.')}}}>Reanudar</button>}
 {'Notification' in window&&<button className="small" onClick={async()=>{if(alerts)return alert(false);if(await Notification.requestPermission()==='granted')alert(true);else say('Avisos bloqueados por el navegador.')}}>{alerts?'Silenciar avisos':'Activar avisos'}</button>}
 <button className="small" onClick={async()=>{await storage(null);set(undefined);pause(false);loss([]);say('');alert(false);update('')}}>Olvidar carpeta</button></div></>:pick?<button className="small" onClick={connect}>Elegir carpeta sincronizada</button>:<p>Abre esta página en Chrome o Edge de escritorio para sincronizar. En móvil puedes elegir el ZIP directamente desde Drive.</p>}
 <p role="status" className="mt-3 text-sm">{msg}</p>
 {lost.length>0&&<details><summary className="cursor-pointer">Ver cuentas ausentes ({lost.length})</summary><div className="max-h-52 overflow-auto">{lost.map(x=><a key={x} className="row" href={'https://www.instagram.com/'+x+'/'} rel="noreferrer" target="_blank">@{x}</a>)}</div></details>}
 </details></section>
}
