import {ExternalLink,Trash2,TrendingUp} from 'lucide-react'
import {valid} from './parse'

const prefix='insta33:history:1:'
type Point={date:string,count:number}
export type Snapshot={
 user:string, groups:string[][], points:Point[], gained:string[], lost:string[], savedAt:number
}
function read(user:string):Snapshot|undefined{
 const raw=localStorage.getItem(prefix+user)
 if(!raw)return
 const data=JSON.parse(raw) as Snapshot
 if(data.user!==user||!valid.test(user)||!data.points.length||data.groups.length!==3||
    ![...data.groups,data.gained,data.lost].every(list=>Array.isArray(list)&&list.every(u=>typeof u==='string'&&valid.test(u))))throw Error()
 return data
}
export function accounts(){
 const profiles:{user:string,time:number}[]=[]
 try{
  for(const key of Object.keys(localStorage)){
   if(!key.startsWith(prefix))continue
   const user=key.slice(prefix.length)
   try{const item=read(user);if(item)profiles.push({user,time:item.savedAt})}catch{}
  }
 }catch{}
 return profiles.sort((a,b)=>b.time-a.time)
}
export function retrieve(user:string){
 try{return read(user)}catch{return undefined}
}
export function forget(user:string){
 if(!confirm('¿Borrar el análisis y todo el historial de @'+user+' de este navegador?'))return false
 try{localStorage.removeItem(prefix+user);return true}catch{alert('No se pudo borrar el historial.');return false}
}
const followers=(groups:string[][])=>new Set([...groups[1],...groups[2]])
const format=(date:string)=>new Date(date+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'2-digit'})
export function record(file:File,groups:string[][]){
 const match=file.name.match(/instagram-([\w.]+)-(\d{4}-\d\d-\d\d)(?:-|\.| )/i)
 const user=(match?.[1]??prompt('¿A qué cuenta pertenece este ZIP? Escribe su usuario para separar los historiales.')??'').trim().replace(/^@/,'').toLowerCase()
 const now=new Date()
 const today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const date=match?.[2]??today
 const fans=followers(groups)
 const snapshot:Snapshot={user,groups,points:[{date,count:fans.size}],gained:[],lost:[],savedAt:Date.now()}
 if(!valid.test(user)||!Number.isFinite(Date.parse(date)))return {snapshot:{...snapshot,user:'',points:[{date:today,count:fans.size}]},note:'Consulta temporal. Conserva el nombre original del ZIP para guardar el historial.'}
 try{
  const prev=read(user)
  if(prev){
   const last=prev.points.at(-1)!
   if(date<last.date)return {snapshot,note:'ZIP anterior al último guardado. Solo se muestra esta consulta, sin modificar tu historial.'}
   if(date===last.date){
    if(JSON.stringify(groups)===JSON.stringify(prev.groups))return {snapshot:prev,note:'Ya habías analizado estas listas. Se conserva la última comparación.'}
    if(!confirm('Ya hay una exportación de esa fecha para @'+user+'. ¿Es este ZIP más reciente y quieres guardarlo?'))return {snapshot,note:'Consulta temporal. Tu historial sigue igual.'}
   }
   const before=followers(prev.groups)
   snapshot.gained=[...fans].filter(u=>!before.has(u)).sort()
   snapshot.lost=[...before].filter(u=>!fans.has(u)).sort()
   snapshot.points=[...prev.points,...snapshot.points]
  }
  localStorage.setItem(prefix+user,JSON.stringify(snapshot))
  return {snapshot,note:match?'':'Se ha usado la fecha de importación porque el ZIP está renombrado.'}
 }catch{return {snapshot,note:'No se pudo guardar en este navegador. Comprueba el espacio disponible y los permisos.'}}
}
export function Trends({data,note}:{data:Snapshot,note:string}){
 const {points,gained,lost,user}=data
 const prev=points.at(-2),last=points.at(-1)!
 const range=points.slice(-12)
 const max=Math.max(1,...range.map(x=>x.count))
 return <section className="card text-left mb-4">
 <div className="flex items-center justify-between flex-wrap gap-2"><b className="break-all">{user?'@'+user:'Análisis local'}</b><p className="text-sm">{format(last.date)}</p></div>
 {note&&<p role="status" className="mt-2 text-sm">{note}</p>}
 {prev?<><p className="my-3 text-sm">Cambios desde el {format(prev.date)}</p>
 {[gained,lost].map((list,i)=><details key={i} className="changes">
 <summary><strong style={{color:i?'#e34276':'#16896a'}}>{i?'−':'+'}{list.length}</strong> {i?'Ya no aparecen':'Nuevos seguidores'}</summary>
 {list.length===0&&<p>Sin cambios.</p>}
 <div className="max-h-52 overflow-auto">{list.map(u=><a className="row" key={u} href={'https://www.instagram.com/'+u+'/'} rel="noreferrer" target="_blank">@{u}<ExternalLink/></a>)}</div>
 </details>)}
 <p className="text-xs mt-2">Una ausencia también puede deberse a un cambio de nombre o a una cuenta desactivada.</p>
 <details className="changes"><summary><TrendingUp className="inline accent mr-2" size={18}/>Evolución de seguidores</summary>
 <div className="overflow-auto"><div className="flex items-end gap-3 min-w-max py-2">
 {range.map(({date,count},i)=><div className="text-center text-xs flex-1" key={i}><b>{count}</b><div style={{height:Math.max(1,90*count/max),background:'var(--grad)'}} className="rounded-md my-1 max-w-16 mx-auto"/>{format(date)}</div>)}
 </div></div><p className="text-xs">Últimos {range.length} análisis · Total de seguidores</p></details>
 </>:!note&&<p className="text-sm mt-2">Primer análisis guardado. Añade un ZIP más reciente para ver los cambios.</p>}
 </section>
}
export function Delete({onClick}:{onClick:()=>void}){
 return <button className="small" onClick={onClick}><Trash2/>Borrar historial</button>
}
