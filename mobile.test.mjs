import {chromium} from 'playwright-core'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']})
try{
 const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(4000)
 let updated=false
 await page.route('https://accounts.google.com/gsi/client',route=>route.fulfill({contentType:'text/javascript',body:`window.google={accounts:{oauth2:{initTokenClient:opts=>({requestAccessToken:()=>opts.callback({scope:opts.scope,access_token:'test',expires_in:3600})}),revoke:()=>{}}}}`}))
 await page.route('https://www.googleapis.com/**',route=>{
  const url=new URL(route.request().url())
  assert.equal(route.request().headers().authorization,'Bearer test')
  if(url.searchParams.has('q')){
   if(url.searchParams.get('q').includes("name='insta33'"))return route.fulfill({json:{files:[{id:'folder'}]}})
   return route.fulfill({json:{files:(updated?['new','old']:['old']).map(id=>({id,name:id+'.zip'}))}})
  }
  const followers=url.pathname.endsWith('/old')?['uno','dos']:['uno']
  return route.fulfill({body:Buffer.from(zipSync({'followers_1.json':strToU8(JSON.stringify(followers)),'following.json':strToU8('["uno","dos"]')}))})
 })
 await page.goto(process.env.TEST_URL||'http://localhost:4173')
 await page.click('summary')
 await page.click('text=Continuar con Google')
 await page.waitForSelector('.reviewed')
 updated=true
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 await page.click('text=Revisar pendientes')
 await page.waitForSelector('text=@dos')
 assert(await page.evaluate(()=>document.body.scrollWidth<=360))
 await page.click('text=Salir')
 await page.waitForSelector('summary'); assert.equal(await page.locator('.reviewed').count(),0)
 console.log('OK móvil')
}finally{await browser.close()}
