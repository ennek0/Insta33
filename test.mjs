import {chromium} from 'playwright-core'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']})
try{
 const page=await browser.newPage()
 page.setDefaultTimeout(4000)
 await page.goto(process.env.TEST_URL||'http://localhost:4173')
 await page.waitForSelector('.cta')
 assert.equal(await page.locator('input:visible,.stat').count(),0)
 await page.click('.theme')
 assert(await page.locator('.dark').count())
 await page.setViewportSize({width:360,height:800})
 async function upload(day,users,user='test'){
  const buffer=Buffer.from(zipSync({'followers_1.json':strToU8(JSON.stringify(users)),'following.json':strToU8('["uno","dos"]')}))
  await page.setInputFiles('input[type=file]',{name:'instagram-'+user+'-2026-01-0'+day+'-info.zip',mimeType:'application/zip',buffer})
  await page.waitForSelector('.stat')
 }
 const home=()=>page.click('text=Analizar otro ZIP')
 await upload(1,['uno','dos'])
 await page.reload()
 await page.click('text=Ver último análisis')
 await page.waitForSelector('text=Primer análisis guardado')
 await home()
 for(let n=0;n<2;n++){
  await upload(2,['dos','tres','cuatro'])
  await page.click('text=Nuevos seguidores')
  await page.click('text=Ya no aparecen')
  await page.click('text=Evolución de seguidores')
  assert.deepEqual(await page.locator('.changes a').allTextContents(),['@cuatro','@tres','@uno'])
  assert.deepEqual(await page.locator('.changes b').allTextContents(),['2','3'])
  assert(await page.evaluate(()=>document.body.scrollWidth<=360))
  await home()
 }
 await upload(1,['uno'])
 await page.waitForSelector('text=ZIP anterior')
 await home()
 await upload(3,['uno'],'otra')
 await page.waitForSelector('text=Primer análisis guardado')
 await home()
 await page.click('text=Ver último análisis · @test')
 await page.waitForSelector('text=Nuevos seguidores')
 page.once('dialog',d=>d.accept())
 await page.click('text=Borrar historial')
 await page.reload()
 await page.waitForSelector('text=Ver último análisis · @otra')
 assert.equal(await page.locator('text=Ver último análisis · @test').count(),0)
 console.log('OK historial')
}finally{await browser.close()}
