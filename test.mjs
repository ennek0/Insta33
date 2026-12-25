import {chromium} from 'playwright-core'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']})
try{
const page=await browser.newPage({viewport:{width:1280,height:900}})
page.setDefaultTimeout(3000)
page.on('pageerror',console.error)
await page.goto(process.env.TEST_URL||'http://localhost:4173')
await page.waitForSelector('form')
await page.screenshot({path:'/tmp/test.png'})
await page.setViewportSize({width:360,height:800})
assert(await page.evaluate(()=>document.body.scrollWidth<=360))
await page.click('.theme')
await page.click('.help')
await page.click('dialog button')
await page.fill('#name','test')
const files={'connections/followers_1.json':strToU8('[{"string_list_data":[{"value":"uno"}]}]'),'connections/followers_2.html':strToU8('<a href="https://www.instagram.com/dos/">dos</a>'),'connections/following.json':strToU8('{"relationships_following":[{"title":"uno"},{"title":"tres"}]}')}
for(const data of [[{name:'export.zip',mimeType:'application/zip',buffer:Buffer.from(zipSync(files))}],Object.entries(files).map(([name,b])=>({name:name.split('/')[1],mimeType:'application/octet-stream',buffer:Buffer.from(b)}))]){
await page.setInputFiles('input[type=file]',data)
await page.click('form .cta')
for(const [i,user] of ['tres','dos','uno'].entries()){
await page.locator('.stat').nth(i).click()
assert.equal(await page.innerText('a.row'),'@'+user)
}
await page.fill('.field input','otro')
assert.equal(await page.locator('a.row').count(),0)
const dl=page.waitForEvent('download')
await page.click('text=Todo en CSV')
assert.equal((await readFile(await (await dl).path(),'utf8')).split('\r\n').length,4)
await page.click('text=Nuevo análisis')
}
console.log('OK')
}finally{await browser.close()}
