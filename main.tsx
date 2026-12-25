import Drive from "./Drive"
import {useState,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {BookOpen,Moon,Sun,AtSign,ArrowRight,ShieldCheck,LockKeyhole,MonitorCheck,UsersRound,Check,X,FileArchive,Download,ExternalLink,Search,Settings,FolderDown,ListChecks,CalendarDays,ChartNoAxesColumn,Upload} from 'lucide-react'
import {analyze,valid} from './parse'
import '@fontsource-variable/manrope'
import './style.css'

const labels=['No te siguen','No sigues','Mutuos']
const colors=['#9653fa','#fa488c','#ff9042']
const steps=[
 [Settings,'Abre el Centro de cuentas','En Instagram, ve a tu perfil, pulsa ☰ y entra en Centro de cuentas → Tu información y permisos.'],
 [FolderDown,'Crea una exportación','Pulsa Exportar tu información (o Descargar tu información), elige Crear exportación, selecciona tu perfil y exporta al dispositivo.'],
 [ListChecks,'Selecciona las listas','En Personalizar información, marca solo Seguidores y seguidos, dentro de Conexiones.'],
 [CalendarDays,'Elige todo el periodo','Selecciona Desde el principio o Todo el tiempo y formato JSON o HTML. Inicia la exportación.'],
 [Upload,'Importa tus archivos','Cuando Instagram te avise, descarga el ZIP y añádelo aquí. También puedes extraer followers_1 y following de followers_and_following. Incluye todas las partes de una misma exportación.']
] as const

function Folder(){
 return <div aria-hidden className="art"><div className="back"/><div className="paper"><UsersRound size={32} strokeWidth={2.6}/></div><div className="front"/><i>✦</i><i>✦</i><i>✦</i></div>
}

function Results({groups,user,reset,sync}:{sync:boolean,groups:string[][],user:string,reset:()=>void}){
 const [tab,setTab]=useState(0),[q,query]=useState(''),[limit,more]=useState(50)
 const visible=groups[tab].filter(u=>u.includes(q.trim().replace(/^@/,'').toLowerCase()))
 const [a,b,c]=groups.map(g=>g.length), total=a+b+c
 function csv(all:boolean){
  const rows=(all?groups:groups.map((_,i)=>i===tab?visible:[])).flatMap((g,i)=>g.map(u=>[u,labels[i],'https://www.instagram.com/'+u+'/'].join(',')))
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\uFEFFUsuario,Grupo,Perfil\r\n'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  link.download='FollowCheck-'+user+(all?'':'-'+tab)+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 }
 return <section className="card text-left">
 <div className="flex flex-wrap justify-between gap-3 items-center"><h2 className="break-all">@{user}</h2><button className="small" onClick={reset}>{sync?"Gestionar carpeta":"Nuevo análisis"}</button></div>
 <p className="my-4">{b+c} seguidores · {a+c} seguidos</p>
 <div className="grid grid-cols-3 gap-2">{groups.map((g,i)=><button className="stat" key={i} aria-pressed={tab===i} onClick={()=>{setTab(i);more(50)}}><strong style={{color:colors[i]}}>{g.length}</strong>{labels[i]}</button>)}</div>
 <div className="flex rounded-full overflow-hidden h-3 my-5 bg-gray-200" aria-label="Distribución de cuentas">{groups.map((g,i)=><span key={i} style={{width:100*g.length/(total||1)+'%',background:colors[i]}}/>)}</div>
 <div className="field"><Search/><input placeholder="Buscar usuario" aria-label="Buscar usuario" value={q} onChange={e=>{query(e.target.value);more(50)}}/></div>
 <div className="flex flex-wrap gap-3 justify-between my-5"><button className="small" onClick={()=>csv(true)}><Download/>Todo en CSV</button><button className="small" disabled={!visible.length} onClick={()=>csv(false)}>CSV del filtro ({visible.length})</button></div>
 {!visible.length&&<p>No hay usuarios en esta selección.</p>}
 {visible.slice(0,limit).map(u=><a key={u} className="row" href={'https://www.instagram.com/'+u+'/'} target="_blank" rel="noopener noreferrer">@{u}<ExternalLink/></a>)}
 {visible.length>limit&&<button className="small mt-4" onClick={()=>more(limit+50)}>Mostrar más</button>}
 </section>
}

function App(){
 const [sync,syncing]=useState(false)
 const [dark,toggle]=useState(localStorage.theme==='dark'),[name,setName]=useState(''),[files,setFiles]=useState<File[]>([]),[error,report]=useState(''),[busy,wait]=useState(false),[drag,hover]=useState(false),[groups,result]=useState<string[][]>()
 const guide=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null)
 const user=name.trim().replace(/^@/,'')
 function add(list:FileList|null){
  hover(false)
  if(!list||busy)return
  const items=Array.from(list)
  if(items.some(f=>!/[.](zip|json|html?)$/i.test(f.name)))return report('Utiliza archivos ZIP, JSON o HTML.')
  setFiles([...new Set([...files,...items])])
  report('')
 }
 async function run(){
  if(!valid.test(user)) return report('Introduce un usuario válido de Instagram, con un máximo de 30 caracteres.')
  if(!files.length)return report('Añade el ZIP o los archivos de seguidores y seguidos.')
  wait(true)
  try{result(await analyze(files));report('')}
  catch(e){report(e instanceof Error&&/[áóñíé]|^Falta/.test(e.message)?e.message:'No se pudo leer el archivo. Comprueba que sea una exportación válida sin contraseña.')}
  finally{wait(false)}
 }
 return <div className={dark?'page dark':'page'}>
 <header><nav className="flex items-center justify-between mx-auto">
 <div className="brand flex items-center"><span><UsersRound size={25}/><Check size={14} strokeWidth={4}/></span>FollowCheck</div>
 <div className="flex items-center gap-3"><button className="small" onClick={()=>guide.current?.showModal()}><BookOpen/>Guía<span className="hidden sm:inline"> de descarga</span></button><button className="theme" aria-label={dark?'Modo claro':'Modo oscuro'} onClick={()=>{localStorage.theme=dark?'light':'dark';toggle(!dark)}}>{dark?<Sun/>:<Moon/>}</button></div>
 </nav></header>
 <main className="mx-auto text-center">
 <h1>{groups?'Tus ':'Analiza tus '}<span>{groups?'resultados':'seguidores'}</span></h1>
 <p className="subtitle">{groups?'Selecciona una categoría para explorar las cuentas.':'Descubre quién no te sigue de vuelta en Instagram.'}</p>
 {sync&&!groups?null:groups?<Results sync={sync} groups={groups} user={user} key={String(sync)} reset={()=>{if(sync){document.querySelector('main details')?.scrollIntoView();return}result(undefined);setFiles([])}}/>:
 <form className="card text-left" onSubmit={e=>{e.preventDefault();run()}}>
 <label htmlFor="name">Usuario de Instagram</label>
 <div className="field"><AtSign/><input id="name" disabled={busy} autoCapitalize="none" spellCheck={false} placeholder="tu_usuario" value={name} onChange={e=>{setName(e.target.value);report('')}}/></div>
 <div className="flex justify-between items-center mt-6 mb-3"><b>Archivos de Instagram</b><button type="button" className="help" onClick={()=>guide.current?.showModal()}>¿Cómo obtenerlos?</button></div>
 <input ref={input} hidden multiple accept=".zip,.html,.htm,.json" type="file" onChange={e=>{add(e.target.files);e.target.value=''}}/>
 <button type="button" disabled={busy} className={'drop '+(drag?'active':'')} onClick={()=>input.current?.click()} onDragOver={e=>{e.preventDefault();hover(true)}} onDragLeave={()=>hover(false)} onDrop={e=>{e.preventDefault();add(e.dataTransfer.files)}}>
 <Folder/><strong>{files.length?'Añade más archivos':'Arrastra tus archivos aquí'}</strong><p>o <em>selecciona archivos</em> de tu dispositivo</p>
 <div className="formats">{['ZIP','JSON','HTML'].map(x=><span key={x}>{x}</span>)}</div></button>
 {files.map((f,i)=><div className="row" key={i}><FileArchive/><span className="truncate flex-1">{f.name}</span><button type="button" aria-label={'Quitar '+f.name} disabled={busy} onClick={()=>{setFiles(files.filter((_,j)=>i!==j));report('')}}><X/></button></div>)}
 {error&&<div role="alert" className="text-rose-500 mt-4">{error}</div>}
 <button disabled={busy} className="cta"><ChartNoAxesColumn/>{busy?'Analizando…':'Analizar seguidores'}<ArrowRight/></button>
 </form>}
 <Drive user={user} update={(n,g)=>{syncing(!!n);setName(n);result(g);setFiles([]);report("")}}/>
 <footer className="flex flex-wrap items-center justify-center"><span><ShieldCheck/>100 % privado</span><span><MonitorCheck/>Procesamiento local</span><span><LockKeyhole/>Sin contraseñas</span></footer>
 </main>
 <dialog ref={guide} className="card" onClick={e=>{if(e.target===guide.current)guide.current.close()}}>
 <div className="flex justify-between items-center"><h2>Guía de descarga</h2><button aria-label="Cerrar" onClick={()=>guide.current?.close()}><X/></button></div>
 {steps.map(([Icon,title,desc],i)=><div className="flex gap-4 mt-6" key={title}><Icon className="accent shrink-0"/><div><b>{i+1}. {title}</b><p>{desc}</p></div></div>)}
 <a className="cta" target="_blank" rel="noreferrer" href="https://accountscenter.instagram.com/info_and_permissions/">Abrir Centro de cuentas <ExternalLink/></a>
 </dialog></div>
}
createRoot(document.getElementById('root')!).render(<App/>)
