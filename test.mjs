import {chromium} from 'playwright-core'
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
 console.log('OK inicio')
}finally{await browser.close()}
