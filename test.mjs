import test from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { analyze } from './parse.ts'
import { identity, commit, read, erase, accounts } from './model.ts'
import { newest, signature } from './sync.ts'
const file = (name, text) => new File([text], name)
const zip = (rows) =>
  file(
    'test.zip',
    zipSync(
      Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, strToU8(v)])),
    ),
  )
const json = file(
  'followers_1.json',
  JSON.stringify([
    {
      string_list_data: [
        { value: 'ALICE', href: 'https://Instagram.com/_u/Alice/?hl=es' },
      ],
    },
    '@alice',
  ]),
)
const html = file(
  'following.html',
  '<html><body><a href="/alice/">A</a><a href="https://m.instagram.com/bob/?x">B</a></body></html>',
)
test('Normalización y diferencia de conjuntos', async () => {
  assert.deepEqual(
    await analyze([json, html, file('followers_2.json', '["Carol","alice"]')]),
    [['bob'], ['carol'], ['alice']],
  )
})
test('ZIP con estructura alternativa, HTML y JSON', async () => {
  const input = zip({
    'a/b/followers_1.html': '<a href="https://instagram.com/_u/A">a</a>',
    'a/b/following.json':
      '{"relationships_following":[{"title":"B","string_list_data":[{"href":"https://www.instagram.com/b/"}]}]}',
    'other/messages.json': 'invalid',
  })
  assert.deepEqual(await analyze([input]), [['b'], ['a'], []])
})
test('Una lista vacía se distingue de una ausente', async () => {
  assert.deepEqual(await analyze([file('followers.json', '[]'), html]), [
    ['alice', 'bob'],
    [],
    [],
  ])
  assert.deepEqual(
    await analyze([
      json,
      file('following.html', '<html><h1>Following</h1></html>'),
    ]),
    [[], ['alice'], []],
  )
  await assert.rejects(analyze([json]), /Falta/)
  await assert.rejects(analyze([html]), /Falta/)
})
test('Rechaza corrupción, partes ausentes y colisiones', async () => {
  for (const bad of [
    [file('bad.zip', 'x')],
    [json, file('following.json', '{}')],
    [json, file('following.html', '<html></html>')],
    [json, file('following.json', '[{"string_list_data":[]}]')],
    [json, html, file('followers_3.json', '[]')],
    [json, html, file('followers.json', '["another"]')],
    [json, file('following.json', '["https://instagram.com.evil.example/a"]')],
    [zip({ 'x/followers.json': '[]', 'y/following.json': '[]' })],
    [
      json,
      file(
        'following.json',
        '[{"value":"x","href":"https://instagram.com/y"}]',
      ),
    ],
  ]) {
    await assert.rejects(analyze(bad))
  }
})
test('Separa cuentas, conserva el último válido y evita duplicados', () => {
  const store = {}
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => store[k],
      setItem: (k, v) => (store[k] = v),
      removeItem: (k) => delete store[k],
    },
  })
  const a = [['uno'], ['dos'], ['tres']],
    b = [['dos'], ['cuatro'], ['tres']]
  commit('test', '2026-01-01', a)
  assert.equal(commit('test', '2026-01-01', a).duplicate, true)
  assert.equal(read('test').points.length, 1)
  commit('test', '2026-01-02', b)
  commit('another', '2026-01-01', a)
  assert.deepEqual(read('test').lost, ['dos'])
  assert.deepEqual(read('test').gained, ['cuatro'])
  assert.deepEqual(read('another').gained, [])
  assert.throws(() => commit('test', '2026-01-01', a))
  assert.throws(() => commit('test', '2026-01-02', a))
  localStorage.setItem = () => {
    throw Error()
  }
  assert.throws(() => commit('test', '2026-01-03', a))
  assert.deepEqual(read('test').groups, b)
})
test('Drive usa la fecha de exportación, versión y cuenta', () => {
  const entries = [
    'instagram-demo-2026-02-01-X.zip',
    'instagram-demo-2026-01-01-X.zip',
    'instagram-demo2-2026-04-04-Z.zip',
    'renamed.zip',
  ].map((name, i) => ({ name, id: String(i), modifiedTime: String(i) }))
  assert.equal(newest(entries, 'demo').id, '0')
  assert.throws(() => newest(entries, 'other'))
  assert.notEqual(
    signature(entries[0]),
    signature({ ...entries[0], version: '2' }),
  )
  assert.equal(identity('instagram-demo-2026-02-31-test.zip'), undefined)
})
test('Una exportación incompleta nunca genera resultados parciales', async () => {
  const input = zip({
    'followers_1.json': '["uno"]',
    'following.json': '["dos"]',
  })
  const bytes = new Uint8Array(await input.arrayBuffer())
  await assert.rejects(analyze([file('truncated.zip', bytes.slice(0, -50))]))
  const changed = bytes.slice()
  changed[30 + 'followers_1.json'.length] ^= 8
  await assert.rejects(analyze([file('broken.zip', changed)]))
})
test('Partes idénticas no duplican filas', async () => {
  assert.deepEqual(await analyze([json, json, html]), [['bob'], [], ['alice']])
})

import { suggestDrive } from './driveSelection.ts'
test('Drive propone listas autorizadas y descarta pares incompletos o ambiguos', () => {
  const a = { name: 'followers_1.json' },
    b = { name: 'following.json' },
    c = { name: 'followers_2.json' }
  assert.deepEqual(suggestDrive([a]), [])
  assert.deepEqual(suggestDrive([a, b, { ...a }]), [])
  assert.deepEqual(suggestDrive([a, b, c, { name: 'follow_requests.json' }]), [
    a,
    b,
    c,
  ])
})

import { coherent, discover, latest } from './discovery.ts'
import { transfer } from './meta.ts'
const folder = (id, name, parent) => ({
  id,
  name,
  parents: [parent],
  mimeType: 'application/vnd.google-apps.folder',
})
const lists = (parent, day = '01') =>
  ['followers_1.json', 'following.json'].map((name, i) => ({
    name,
    id: parent + i,
    modifiedTime: '2026-03-' + day + 'T12:00:00Z',
    parents: [parent],
  }))
test('Detecta una exportación sin asociarla a una cuenta por la hora', () => {
  const [a, b] = lists('uno')
  assert.equal(latest(discover([a, b])).owner, undefined)
  assert.ok(coherent([a, b, { ...a, name: 'followers_2.json' }]))
  assert.equal(discover([a, { ...b, parents: ['dos'] }]).length, 0)
  assert.equal(discover([a, { ...b, parents: undefined }]).length, 0)
  assert.equal(discover([a, lists('uno', '02')[1]]).length, 0)
  assert.equal(discover([a, b, { ...a, name: 'followers_3.json' }]).length, 0)
  assert.equal(discover([a, b, { ...a, name: 'followers.json' }]).length, 0)
  assert.equal(latest(discover([...lists('uno'), ...lists('dos')])), undefined)
})
test('Usa la fecha de la carpeta de Instagram y no mezcla usuarios o fechas empatadas', () => {
  const batch = (dir, user, day) => [
    folder(dir, 'instagram-' + user + '-2026-03-' + day),
    folder(dir + 'C', 'connections', dir),
    folder(dir + 'F', 'followers_and_following', dir + 'C'),
    ...lists(dir + 'F', day),
  ]
  const files = discover([
    ...batch('A', 'uno', '01'),
    ...batch('B', 'uno', '03'),
    ...batch('C', 'dos', '05'),
  ])
  assert.equal(latest(files), undefined)
  assert.equal(latest(files, 'uno', '2026-03-01').owner.date, '2026-03-03')
  assert.equal(latest(files, 'uno', '2026-03-03'), undefined)
  assert.equal(latest([...files, files[1]], 'uno'), undefined)
  assert.equal(latest(files, 'tres'), undefined)
})
test('El enlace semanal usa los parámetros oficiales y deja las categorías a Meta', () => {
  const params = new URL(transfer('GoogleDrive', true)).searchParams
  assert.equal(params.get('schedule_frequency'), 'ONCE_A_WEEK_FOR_ONE_YEAR')
  assert.equal(params.get('account_type'), '1')
  assert.equal(params.get('import_service'), 'GoogleDrive')
  assert.ok(!params.has('sections[0]'))
})

import { replacement } from './discovery.ts'
test('Detecta sustituciones con ID nuevos en la misma carpeta sin combinar entregas', () => {
  const old = lists('A')
  const update = lists('A', '02').map((x) => ({ ...x, id: 'new' + x.id }))
  assert.deepEqual(replacement(old, discover(update)).items, update)
  assert.equal(replacement(old, discover([update[0], old[1]])), undefined)
  assert.equal(replacement(old, discover(lists('B', '02'))), undefined)
  assert.equal(replacement(old, discover([update[0]])), undefined)
})
