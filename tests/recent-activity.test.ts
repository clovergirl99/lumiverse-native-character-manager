import { afterEach, expect, test } from 'bun:test'
import { listChatActivity } from '../src/api'
import { sortList } from '../src/prefs'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

test('activity includes branches on later pages and excludes group chats', async () => {
  const calls: number[] = []
  const rows = [
    { id: 'group', character_id: 'a', updated_at: 9999, metadata: { group: true } },
    { id: 'parent', character_id: 'a', name: 'Parent', updated_at: 100 },
    { id: 'branch', character_id: 'a', name: 'Latest branch', updated_at: 300 },
    { id: 'other', character_id: 'b', name: 'Other', updated_at: 200 },
  ]
  globalThis.fetch = (async (input: any) => {
    const offset = Number(new URL(String(input), 'https://local.test').searchParams.get('offset'))
    calls.push(offset)
    // A host may cap the requested page size.
    return Response.json({ data: rows.slice(offset, offset + 2), total: rows.length, limit: 2 })
  }) as typeof fetch
  const activity = await listChatActivity()
  expect(calls).toEqual([0, 2])
  expect(activity.get('a')).toEqual({ count: 2, last: 300, name: 'Latest branch' })
  const cards = ['a', 'b', 'c'].map((id, i) => ({ id, name: id, folder: '', tags: [], creator: '', updatedAt: i * 999999 }))
  expect(sortList(cards, { sort: 'recent', direction: 'desc' }, 0, activity).map(c => c.id)).toEqual(['a', 'b', 'c'])
  expect(sortList(cards, { sort: 'recent', direction: 'asc' }, 0, activity).map(c => c.id)).toEqual(['c', 'b', 'a'])
  expect(cards.map(c => c.id)).toEqual(['a', 'b', 'c'])
})

test('refresh replaces activity even when the number of chats has not changed', async () => {
  let last = 10
  globalThis.fetch = (async () => Response.json({ data: [{ id: 'chat', character_id: 'a', updated_at: last }], total: 1 })) as typeof fetch
  expect((await listChatActivity()).get('a')?.last).toBe(10)
  last = 50
  expect((await listChatActivity()).get('a')?.last).toBe(50)
})
