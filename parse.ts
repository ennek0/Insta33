import {unzipSync,strFromU8} from 'fflate'

export const valid = /^[a-z0-9_](?:[a-z0-9_]|\.(?!\.)){0,28}[a-z0-9_]$|^[a-z0-9_]$/i
const listFile = /^(followers|following|seguidores|seguidos|siguiendo)(?:[_ -]?(\d+))?\.(json|html?)$/i
const base = (path:string)=>path.split('/').pop()!.toLowerCase()
function profile(url:string){
 return url?.match(/^https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:_u\/)?([\w.]+)\/?(?:[?#].*)?$/i)?.[1]
}

export async function analyze(files: File[]){
 const sets = [new Set<string>(),new Set<string>()]
 const parts = [new Set<number>(),new Set<number>()]
 let remaining = 128*1024*1024
 function read(path:string,raw:string){
  const name=base(path)
  const match=name.match(listFile)
  let side=match? (/^(followers|seguidores)$/i.test(match[1])?0:1):-1
  const fail=()=>new Error('No se pudo interpretar '+name+'. Comprueba el formato de la exportación.')
  if(name.endsWith('.json')){
   let data
   try{ data=JSON.parse(raw) }catch{throw fail()}
   if(data?.relationships_following) side=1
   if(data?.relationships_followers) side=0
   const rows=data?.relationships_following??data?.relationships_followers??data
   if(side<0||!Array.isArray(rows)) throw fail()
   for(const row of rows){
    const entry=row?.string_list_data?.[0]??row
    const user=typeof row==='string'?row:entry?.value||profile(entry?.href)||row?.title
    if(typeof user!=='string'||!valid.test(user)) throw fail()
    sets[side].add(user.toLowerCase())
   }
  }else{
   const template=document.createElement('template')
   template.innerHTML=raw
   const doc=template.content
   if(side<0||!/<html|<!doctype|<a\s/i.test(raw)) throw fail()
   for(const a of doc.querySelectorAll('a[href]')){
    const user=profile(a.getAttribute('href')!)
    if(user&&valid.test(user)) sets[side].add(user.toLowerCase())
    else throw fail()
   }
   if(!doc.querySelector('a[href]')&&!/followers|following|seguidores|seguidos|siguiendo/i.test(doc.textContent||'')) throw fail()
  }
  parts[side].add(Number(match?.[2]||1))
 }
 function budget(size:number){
  remaining-=size
  if(remaining<0) throw new Error('Las listas superan los 128 MB. Exporta solo seguidores y seguidos.')
 }
 for(const file of files){
  if(/\.zip$/i.test(file.name)){
   if(file.size>512*1024*1024) throw new Error('ZIP demasiado grande. Extrae e importa solo las listas.')
   const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:e=>{
    if(!listFile.test(base(e.name))||e.name.includes('__MACOSX')) return false
    budget(e.originalSize)
    return true
   }})
   for(const [name,bytes] of Object.entries(entries)) read(name,strFromU8(bytes))
  }else{
   budget(file.size)
   read(file.name,await file.text())
  }
 }
 for(const [i,p] of parts.entries()){
  const label=i?'seguidos':'seguidores'
  if(!p.size) throw new Error('Falta la lista de '+label+'. Añade los archivos originales de seguidores y seguidos.')
  for(const n of p) if(n>1&&!p.has(n-1)) throw new Error('Falta la parte '+(n-1)+' de '+label+'.')
 }
 const [fans,follows]=sets
 return [[...follows].filter(x=>!fans.has(x)),[...fans].filter(x=>!follows.has(x)),[...fans].filter(x=>follows.has(x))].map(group=>group.sort())
}
