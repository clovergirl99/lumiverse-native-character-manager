import { test, expect } from 'bun:test'
import { ACCOUNT_KEYS, createAccountSettings } from '../src/persistence'

function fixture() {
  const values = new Map<string, unknown>()
  let dropWrites = false
  const request = (async (url: string, options: RequestInit = {}) => {
    const key = decodeURIComponent(url.split('/').at(-1)!)
    if (options.method === 'PUT') {
      if (!dropWrites) values.set(key, JSON.parse(String(options.body)).value)
      return Response.json({ key, value: values.get(key) })
    }
    return values.has(key) ? Response.json({ key, value: values.get(key), updated_at: 123 }) : Response.json({}, { status: 404 })
  }) as typeof fetch
  return { values, request, drop: () => { dropWrites = true } }
}
test('all layout preferences survive a fresh extension settings context', async () => {
  const f = fixture(), legacy = { get: async () => undefined }
  const before = createAccountSettings(legacy, f.request)
  const prefs = { columns: 2, perPage: 50, folderScale: 0.9, showNames: false, showTagsOnCard: false, showPath: true, cardSize: 170 }
  await before.save('preferences', prefs)
  expect(await createAccountSettings({ get: async () => undefined }, f.request).load('preferences')).toEqual(prefs)
  expect(f.values.get(ACCOUNT_KEYS.preferences)).toEqual(prefs)
})
test('legacy extension settings migrate once to stable account storage', async () => {
  const f = fixture()
  const prior = { styles: { art: { iconSize: 64 } }, assignments: { card: 'Branch' } }
  expect(await createAccountSettings({ get: async () => prior }, f.request).load('library')).toEqual(prior)
  expect(await createAccountSettings({ get: async () => undefined }, f.request).load('library')).toEqual(prior)
})
test('a write that is accepted but not retained fails read-back verification', async () => {
  const f = fixture(); f.drop()
  await expect(createAccountSettings({ get: async () => undefined }, f.request).save('preferences', { columns: 4 })).rejects.toThrow('did not retain')
})
test('read failure cannot be mistaken for empty saved settings', async () => {
  const request = (async () => Response.json({}, { status: 503 })) as typeof fetch
  await expect(createAccountSettings({ get: async () => undefined }, request).load('preferences')).rejects.toThrow('503')
})
