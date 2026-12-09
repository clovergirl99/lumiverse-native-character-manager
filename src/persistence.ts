/** Stable, authenticated account settings, independent of extension generations. */
export const ACCOUNT_KEYS = {
  library: 'nativeCharacterManager.library.v1',
  preferences: 'nativeCharacterManager.preferences.v1',
} as const
export type SettingsBucket = keyof typeof ACCOUNT_KEYS

function objectValue(value: unknown): Record<string, unknown> | undefined {
  if (value == null) return undefined
  if (typeof value === 'string') value = JSON.parse(value)
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Saved settings are not an object')
  return value as Record<string, unknown>
}
const canonical = (value: any): any => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value

export function createAccountSettings(legacy: { get: (key: string) => Promise<unknown> }, request: typeof fetch = fetch) {
  const url = (bucket: SettingsBucket) => '/api/v1/settings/' + encodeURIComponent(ACCOUNT_KEYS[bucket])
  const read = async (bucket: SettingsBucket) => {
    const response = await request(url(bucket), { credentials: 'same-origin', cache: 'no-store' })
    if (response.status === 404) return undefined
    if (!response.ok) throw new Error(`Loading settings failed (${response.status})`)
    const row = await response.json()
    return objectValue(row.value)
  }
  const save = async (bucket: SettingsBucket, value: unknown) => {
    const snapshot = structuredClone(value)
    const response = await request(url(bucket), {
      method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: snapshot }),
    })
    if (!response.ok) throw new Error(`Saving settings failed (${response.status})`)
    const confirmed = await read(bucket)
    if (JSON.stringify(canonical(confirmed)) !== JSON.stringify(canonical(snapshot))) throw new Error('The server did not retain the saved settings')
  }
  return {
    save,
    async load(bucket: SettingsBucket) {
      const value = await read(bucket)
      if (value !== undefined) return value
      const prior = objectValue(await legacy.get('manager:' + bucket))
      if (prior !== undefined) await save(bucket, prior)
      return prior
    },
  }
}
