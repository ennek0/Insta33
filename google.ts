export const clientId:string=import.meta.env.VITE_GOOGLE_CLIENT_ID || '467342353898-4felutt5ol13f2a90g6h31t93j82cfeh.apps.googleusercontent.com'
const scope='https://www.googleapis.com/auth/drive.readonly'
type Grant={access_token:string,expires_in:number,scope:string}
type Google={accounts:{oauth2:{
 initTokenClient(opts:{client_id:string,scope:string,prompt:string,include_granted_scopes:boolean,callback:(response:Grant)=>void,error_callback:()=>void}):{requestAccessToken():void}
 revoke(token:string,done:()=>void):void
}}}
declare global{interface Window{google?:Google}}
export function loadGoogle(){
 return new Promise<void>((resolve,reject)=>{
  if(window.google?.accounts.oauth2)return resolve()
  const script=document.createElement('script')
  script.src='https://accounts.google.com/gsi/client'
  script.onload=()=>window.google?.accounts.oauth2?resolve():reject()
  script.onerror=reject
  document.head.append(script)
 })
}
export function authorize(){
 return new Promise<Grant>((resolve,reject)=>{
  window.google!.accounts.oauth2.initTokenClient({
   client_id:clientId,scope,prompt:'select_account',include_granted_scopes:false,
   callback:r=>r.access_token&&r.scope?.split(' ').includes(scope)?resolve(r):reject(),
   error_callback:()=>reject()
  }).requestAccessToken()
 })
}
export class DriveError extends Error{}
type Item={id:string,name:string,size:string,modifiedTime:string}
export type Archive={key:string,read:()=>Promise<File>}
export async function cloudFiles(token:string,signal:AbortSignal){
 async function request(path:string){
  const res=await fetch('https://www.googleapis.com/drive/v3/'+path,{headers:{Authorization:'Bearer '+token},signal,cache:'no-store',credentials:'omit'})
  if(res.status===401)throw new DriveError('Sesión caducada. Vuelve a conectar Google.')
  if(!res.ok)throw new DriveError('Google Drive no pudo leer la carpeta. Comprueba los permisos y la conexión.')
  return res
 }
 async function list(q:string,pageToken=''){
  const params=new URLSearchParams({q:q+' and trashed=false',fields:'nextPageToken,files(id,name,size,modifiedTime)',orderBy:'modifiedTime desc',pageSize:'100',spaces:'drive'})
  if(pageToken)params.set('pageToken',pageToken)
  return (await request('files?'+params)).json() as Promise<{files:Item[],nextPageToken?:string}>
 }
 const folder=await list("name='FollowCheck' and mimeType='application/vnd.google-apps.folder' and 'root' in parents")
 if(!folder.files.length)throw new DriveError('Crea la carpeta FollowCheck directamente en Mi unidad y guarda allí tus ZIP.')
 if(folder.files.length!==1)throw new DriveError('Hay varias carpetas FollowCheck en Mi unidad. Conserva solo una con ese nombre.')
 const id=folder.files[0].id
 if(!/^[a-zA-Z0-9_-]+$/.test(id))throw new DriveError('Carpeta no válida.')
 const archives:Archive[]=[]
 let page:string|undefined
 do{
  const response=await list("'"+id+"' in parents and mimeType!='application/vnd.google-apps.folder'",page)
  for(const item of response.files){
   if(!/\.zip$/i.test(item.name)||!/^[-\w]+$/.test(item.id))continue
   archives.push({key:JSON.stringify(item),read:async()=>{
    if(+item.size>512*1024*1024)throw new DriveError('ZIP demasiado grande. Exporta solo seguidores y seguidos.')
    const blob=await (await request('files/'+item.id+'?alt=media')).blob()
    return new File([blob],item.name)
   }})
   if(archives.length===2)return archives
  }
  page=response.nextPageToken
 }while(page)
 return archives
}
