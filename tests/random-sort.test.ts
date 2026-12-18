import {test,expect} from 'bun:test'
import {sortList,sanitizePrefs} from '../src/prefs'

const cards=Array.from({length:80},(_,i)=>({id:'character-'+i,name:'Same name',folder:'',tags:[],updatedAt:i}))
const prefs={sort:'random' as const,direction:'asc' as const}
test('random sorting preserves every unique card and leaves the source untouched',()=>{
  const before=[...cards],result=sortList(cards,prefs,7)
  expect(cards).toEqual(before)
  expect(new Set(result.map(c=>c.id)).size).toBe(cards.length)
  expect([...result].map(c=>c.id).sort()).toEqual(cards.map(c=>c.id).sort())
  expect(result).not.toEqual(cards)
})
test('one shuffle remains stable across redraws, pages and filtered subsets',()=>{
  const result=sortList(cards,prefs,7)
  expect(sortList([...cards].reverse(),prefs,7)).toEqual(result)
  const filtered=cards.filter(c=>c.updatedAt%2===0)
  expect(sortList(filtered,prefs,7)).toEqual(result.filter(c=>c.updatedAt%2===0))
  expect(new Set([...result.slice(0,24),...result.slice(24,48)].map(c=>c.id)).size).toBe(48)
})
test('reshuffling produces a different order without changing the available cards',()=>{
  expect(sortList(cards,prefs,8)).not.toEqual(sortList(cards,prefs,7))
  expect(sortList(cards,{...prefs,direction:'desc'},7)).toEqual(sortList(cards,prefs,7))
})
test('saved Random preferences survive normalization',()=>{
  expect(sanitizePrefs({sort:'random'}).sort).toBe('random')
})
