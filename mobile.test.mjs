import { chromium } from 'playwright-core'
import { zipSync, strToU8 } from 'fflate'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--no-sandbox'],
})
const url = process.env.TEST_URL || 'http://localhost:4173'
const make = (users) =>
  Buffer.from(
    zipSync({
      'followers_1.json': strToU8(JSON.stringify(users)),
      'following.json': strToU8('["uno","dos"]'),
    }),
  )
try {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', console.error)
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 200))
  })
  await page.route('**/*', (route) =>
    route.request().url().startsWith(url) ? route.continue() : route.abort(),
  )
  await page.goto(url, { waitUntil: 'networkidle' })
  if (process.env.SHOTS)
    await page.screenshot({ path: '/tmp/home33.png', fullPage: true })
  const fit = async () =>
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await fit()
  await page.click('.guide')
  await page.click('dialog button')
  const upload = async (files) => {
    await page.setInputFiles('input[type=file]', files)
    await page.waitForSelector('.stats, [role=alert]')
    if (await page.locator('[role=alert]').count())
      throw Error(await page.innerText('[role=alert]'))
    await fit()
  }
  for (const path of process.argv.slice(2)) {
    await upload(path)
    console.log('ZIP real', await page.locator('.stats b').allTextContents())
    await page.click('.brand')
  }
  await page.setInputFiles('input[type=file]', [
    {
      name: 'followers_1.json',
      mimeType: 'application/json',
      buffer: Buffer.from('["Uno"]'),
    },
    {
      name: 'followers_2.json',
      mimeType: 'application/json',
      buffer: Buffer.from('["dos"]'),
    },
    {
      name: 'following.html',
      mimeType: 'text/html',
      buffer: Buffer.from('<a href="https://instagram.com/UNO/">UNO</a>'),
    },
  ])
  await page.fill('input[placeholder="@usuario"]', 'loose')
  await page.fill('input[type=date]', '2026-01-02')
  await page.check('input[type=checkbox]')
  await page.click('text=Ver análisis')
  await page.waitForSelector('.stats')
  assert.deepEqual(await page.locator('.stats b').allTextContents(), [
    '0',
    '2',
    '1',
    '1',
    '—',
    '—',
  ])
  await page.click('.brand')
  const manual = {
    name: 'instagram-test-2026-01-01-one.zip',
    mimeType: 'application/zip',
    buffer: make(['uno', 'tres']),
  }
  await upload(manual)
  await page.waitForSelector('text=@dos')
  await page.fill('input[type=search]', '@DO')
  assert.equal(await page.locator('a.person').count(), 1)
  const download = page.waitForEvent('download')
  await page.click('text=CSV')
  const exported = fs.readFileSync(await (await download).path(), 'utf8')
  assert(exported.includes('dos,No te siguen,https://www.instagram.com/dos/'))
  await page.click('.history summary')
  await page.click('.brand')
  await page.setInputFiles('input[type=file]', {
    ...manual,
    buffer: Buffer.from('bad'),
  })
  await page.waitForSelector('[role=alert]')
  await page.reload()
  await page.click('.saved .person:has-text("@test")')
  await page.waitForSelector('text=@dos')
  await page.click('.brand')
  await page.click('.theme, [aria-label="Modo oscuro"]')
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished)),
  )
  if (process.env.SHOTS)
    await page.screenshot({ path: '/tmp/desktop33.png', fullPage: true })
  await page.click('[aria-label="Modo claro"]')
  await page.once('dialog', (d) => d.accept())
  await page.click('text=Borrar todo')
  await page.waitForSelector('.saved', { state: 'detached' })
  let authorized = []
  let version = 1,
    jsonVersion = 1
  const blobs = {
    1: make(['uno', 'dos']),
    2: make(['dos', 'tres']),
    3: Buffer.from('broken'),
  }
  const item = () => ({
    id: 'selected',
    name: 'instagram-demo-2026-01-0' + version + '-export.zip',
    version: String(version),
    size: String(blobs[version].length),
  })
  const jsonFile = (id) => {
    const rev =
      id === 'fans' ? Math.min(2, jsonVersion) : Math.max(1, jsonVersion - 1)
    const body = Buffer.from(
      JSON.stringify(
        id === 'fans' ? (rev === 1 ? ['uno'] : ['dos']) : ['uno', 'dos'],
      ),
    )
    return {
      body,
      metadata: {
        id,
        name: id === 'fans' ? 'followers_1.json' : 'following.json',
        version: String(rev),
        modifiedTime: '2026-02-0' + rev + 'T12:00:00Z',
        size: String(body.length),
      },
    }
  }
  const pair = () => ['fans', 'follows'].map((id) => jsonFile(id).metadata)
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.google={accounts:{oauth2:{initTokenClient:opts=>({requestAccessToken:()=>(opts.scope==='https://www.googleapis.com/auth/drive.file'||(opts.client_id==='mock-approved'&&opts.scope==='https://www.googleapis.com/auth/drive.readonly'))&&opts.callback({scope:opts.scope,access_token:'test',expires_in:3600})}),revoke:()=>{}}}} `,
    }),
  )
  await page.route('https://www.googleapis.com/**', (route) => {
    const u = new URL(route.request().url())
    assert.equal(route.request().headers().authorization, 'Bearer test')
    const id = u.pathname.split('/').pop()
    if (id === 'files') {
      assert(u.searchParams.get('q').includes('trashed = false'))
      return route.fulfill({ json: { files: authorized } })
    }
    if (id === 'newfans' || id === 'newfollows') {
      const file = authorized.find((x) => x.id === id)
      const body = jsonFile(id.slice(3)).body
      return u.searchParams.has('alt')
        ? route.fulfill({ body })
        : route.fulfill({ json: file })
    }
    if (id === 'fans' || id === 'follows') {
      const { metadata, body } = jsonFile(id)
      return u.searchParams.has('alt')
        ? route.fulfill({ body })
        : route.fulfill({ json: metadata })
    }
    assert(u.pathname.endsWith('/selected'))
    return u.searchParams.has('alt')
      ? route.fulfill({ body: blobs[version] })
      : route.fulfill({ json: item() })
  })
  if (await page.getByText('Conectar Drive').count()) {
    await page.route('https://apis.google.com/js/api.js', (r) =>
      r.fulfill({
        contentType: 'text/javascript',
        body: `
     window.gapi={load:(name,opts)=>opts.callback()}
     window.google.picker={Feature:{MULTISELECT_ENABLED:'multi'},DocsView:class{setQuery(q){if(q!=='follow')throw Error()}setMimeTypes(m){if(m.includes('application/json'))return this;throw Error()}},PickerBuilder:class{enableFeature(){return this}
     setAppId(){return this} setDeveloperKey(){return this} setOAuthToken(){return this}
     setLocale(){return this} addView(){return this} setCallback(fn){this.fn=fn;return this}
     build(){return this} setVisible(){this.fn({action:'picked',docs:window.mockDocs || [{id:'selected'}]})}}}
    `,
      }),
    )
    await page.click('text=Conectar Drive')
    await page.click('text=Continuar con Google')
    await page.waitForSelector('text=Autorizar archivos')
    assert.equal(await page.evaluate(() => !!window.google.picker), false)
    await page.click('text=Autorizar archivos')
    await page.waitForSelector('.stats')
    version = 2
    authorized = [item()]
    await page.evaluate(() =>
      document.dispatchEvent(new Event('visibilitychange')),
    )
    await page.waitForSelector('text=@uno')
    assert.deepEqual(await page.locator('.stats b').allTextContents(), [
      '1',
      '2',
      '2',
      '1',
      '1',
      '1',
    ])
    version = 3
    authorized = [item()]
    await page.click('text=Revisar ahora')
    await page.waitForSelector('text=Se conserva el último análisis válido')
    assert.equal(await page.locator('a.person').count(), 1)
    await page.setViewportSize({ width: 375, height: 812 })
    await page.evaluate(() => (window.mockDocs = [{ id: 'fans' }]))
    await page
      .getByRole('button', { name: 'Elegir archivos', exact: true })
      .click()
    await page.waitForSelector('text=Añadir archivos')
    assert.equal(
      await page.locator('.drive input[placeholder="@usuario"]').count(),
      0,
    )
    await page.evaluate(() => (window.mockDocs = [{ id: 'follows' }]))
    await page.click('text=Añadir archivos')
    await page.fill('.drive input[placeholder="@usuario"]', 'demojson')
    await page.check('.drive input[type=checkbox]')
    await page.click('text=Analizar listas')
    await page.waitForSelector('a.person:has-text("@dos")')
    jsonVersion = 2
    authorized = pair()
    await page.click('text=Revisar ahora')
    await page.waitForSelector('text=Solo se ha actualizado parte')
    await page.waitForSelector('a.person:has-text("@dos")')
    jsonVersion = 3
    authorized = pair()
    await page.click('text=Revisar ahora')
    await page.waitForSelector('a.person:has-text("@uno")')
    await page.evaluate(() => {
      window.mockDocs = [{ id: 'fans' }, { id: 'follows' }]
    })
    await page
      .getByRole('button', { name: 'Elegir archivos', exact: true })
      .click()
    await page.waitForSelector('text=Analizar listas')
    assert.equal(await page.locator('.drive form b').count(), 2)
    authorized = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('insta33:drive:last')).items.reverse(),
    )
    const reconnect = async () => {
      await page.reload()
      await page.click('text=Conectar Drive')
      await page.click('text=Continuar con Google')
    }
    await reconnect()
    await page.waitForSelector('text=Sin cambios.')
    await page.waitForSelector('a.person:has-text("@uno")')
    assert.equal(await page.evaluate(() => !!window.google.picker), false)
    await page.click('text=Desconectar')
    assert.equal(
      await page.evaluate(() => localStorage.getItem('insta33:drive:last')),
      null,
    )
    await reconnect()
    await page.waitForSelector('text=Analizar listas')
    assert.equal(await page.evaluate(() => !!window.google.picker), false)
    await page.click('text=Desconectar')
    assert.equal(await page.locator('.drive').count(), 0)
    authorized = []
    await reconnect()
    await page.waitForSelector('text=Autorizar archivos')
    const visiblePair = pair().map((f) => ({ ...f, parents: ['folder'] }))
    authorized = visiblePair
    await page.evaluate(() =>
      document.dispatchEvent(new Event('visibilitychange')),
    )
    await page.waitForSelector('text=Análisis de Drive')
    await page.waitForSelector('a.person:has-text("@uno")')
    assert.equal(await page.locator('.drive form').count(), 0)
    assert.equal(await page.evaluate(() => !!window.google.picker), false)
    await fit()
    await page.click('text=Desconectar')
    const folder = {
      id: 'folder',
      mimeType: 'application/vnd.google-apps.folder',
      name: 'instagram-identificada-2026-02-02-export',
    }
    authorized = [...visiblePair, folder]
    await reconnect()
    await page.waitForSelector('h1:has-text("@identificada")')
    const newPair = visiblePair.map((f) => ({
      ...f,
      id: 'new' + f.id,
      parents: ['newfolder'],
      modifiedTime: '2026-03-05T12:01:00Z',
    }))
    authorized.push(
      {
        ...folder,
        id: 'newfolder',
        name: 'instagram-identificada-2026-03-05-export',
      },
      newPair[0],
    )
    await page.click('text=Revisar ahora')
    await page.waitForSelector('text=Sin cambios.')
    assert.equal(await page.locator('.history tbody tr').count(), 1)
    authorized.push(newPair[1])
    await page.click('text=Revisar ahora')
    await page.waitForSelector('.history tbody tr:nth-child(2)', {
      state: 'attached',
    })
    assert.equal(await page.evaluate(() => !!window.google.picker), false)
    await page.click('text=Desconectar')
    await page.reload()
    await page.click('text=Conectar Drive')
    if (process.env.TEST_APPROVED) {
      await page.click('text=Detectar también archivos nuevos')
      await page.click('text=Autorizar lectura de todo Drive')
      await page.waitForSelector('h1:has-text("@identificada")')
      assert.equal(await page.evaluate(() => !!window.google.picker), false)
      assert.equal(await page.getByText('Autorizar archivos').count(), 0)
    } else {
      assert.equal(
        await page.getByText('Autorizar lectura de todo Drive').count(),
        0,
      )
    }
  }
  console.log('OK móvil, historial, importación local y Drive simulado')
} finally {
  await browser.close()
}
