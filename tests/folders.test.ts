/**
 * The folder model behind the character panel.
 *
 * A character has one flat `folder` string, so nesting is expressed in the NAME
 * (`Cartoon/winxClub`). Everything that decides what the panel shows is here and
 * has no DOM, so it can be checked directly.
 */
import {
  buildTree,
  bannerPan,
  bannerTransform,
  folderBannerCharacters,
  folderBannerImage,
  normalizeFolderHeight,
  effectiveFolderHeight,
  depthOf,
  findNode,
  flatten,
  folderIconSize,
  hiddenByCollapse,
  isInside,
  joinPath,
  leafOf,
  moveStyles,
  normalizePath,
  parentOf,
  pathKey,
  planRename,
  sanitizePanelSettings,
  segmentsOf,
  setStyle,
  styleOf,
  trailFor,
} from '../src/folders'

import { test, expect } from 'bun:test'
import { matches as matchesFolder } from '../src/prefs'
function check(name: string, ok: boolean): void { test(name, () => { expect(ok).toBe(true) }) }
function eq(name: string, got: unknown, want: unknown): void { test(name, () => { expect(got).toEqual(want) }) }

eq('custom icon sizes are independent of folder height', folderIconSize(48, 3), 48)
eq('manual folder heights are bounded and optional', [normalizeFolderHeight(undefined),normalizeFolderHeight(NaN),normalizeFolderHeight(2),normalizeFolderHeight(900),normalizeFolderHeight(123.6)], [undefined,undefined,24,600,124])
eq('synchronized height takes priority without changing individual height', effectiveFolderHeight({height:84},120),120)
eq('individual height returns when sync is disabled',effectiveFolderHeight({height:84}),84)
eq('height-only folder styles are retained',sanitizePanelSettings({styles:setStyle({},'Plain',{height:96})}).styles.plain.height,96)
eq('global synchronized height survives normalization',sanitizePanelSettings({syncedFolderHeight:132}).syncedFolderHeight,132)
const bannerMembers = [
  {id:'nested',name:'Same',folder:'Parent/Child/Deep',avatar:'/nested.png'},
  {id:'direct',name:'Same',folder:'Parent',avatar:'/direct.png'},
  {id:'outside',name:'Same',folder:'Parentish',avatar:'/outside.png'},
]
eq('banner character list includes every nested level only', folderBannerCharacters('Parent',bannerMembers).map(c=>c.id), ['nested','direct'])
eq('legacy folders do not gain automatic banners', folderBannerImage({},'Parent',bannerMembers),'')
eq('first banner follows provided card order including nested cards', folderBannerImage({bannerMode:'first'},'Parent',bannerMembers),'/nested.png')
eq('specific banner uses stable ID despite duplicate names', folderBannerImage({bannerMode:'character',bannerCharacterId:'direct'},'Parent',bannerMembers),'/direct.png')
eq('specific banner excludes a character moved outside the folder', folderBannerImage({bannerMode:'character',bannerCharacterId:'outside'},'Parent',bannerMembers),'')
eq('none hides a retained uploaded banner', folderBannerImage({bannerMode:'none',image:'data:image/png;base64,AA'},'Parent',bannerMembers),'')
const characterBannerStyle = setStyle({},'Parent',{bannerMode:'character',bannerCharacterId:'nested',focusX:0.2,panY:0.1})
eq('character banner choice and position persist without an uploaded image', sanitizePanelSettings({styles:characterBannerStyle}).styles.parent,characterBannerStyle.parent)
eq('empty folder can retain an opt-in first-character banner for later', sanitizePanelSettings({styles:setStyle({},'Empty',{bannerMode:'first'})}).styles.empty.bannerMode,'first')
eq('banner movement is finite and bounded', [bannerPan(undefined), bannerPan(NaN), bannerPan(5), bannerPan(-5)], [0,0,0.5,-0.5])
eq('legacy banners retain their existing zoom transform', bannerTransform({zoom:1.4}), 'scale(1.4)')
eq('direct banner movement does not get multiplied by zoom', bannerTransform({panX:0.1,panY:-0.2,zoom:2}), 'translate(10%, -20%) scale(2)')
const movedBanner = setStyle({}, 'Folder', {image:'data:image/png;base64,AA',panX:0.2,panY:-0.3,focusX:0.4,focusY:0.6,zoom:1.5})
eq('direct banner movement survives writing and reloading settings',
  [sanitizePanelSettings({styles:movedBanner}).styles.folder.panX,sanitizePanelSettings({styles:movedBanner}).styles.folder.panY], [0.2,-0.3])
eq('legacy icons retain their scaled default until resized', folderIconSize(undefined, 2), 40)
eq('custom icon sizes are bounded', [folderIconSize(0), folderIconSize(999)], [12,128])
eq('saved glyph size survives normalization', sanitizePanelSettings({styles:{folder:{icon:'X',iconSize:64}}}).styles.folder.iconSize,64)
eq('saved uploaded icon size survives a style update', setStyle({},'Folder',{iconImage:'data:image/png;base64,eA==',iconSize:44}).folder.iconSize,44)

for (const folder of ['', '   ', 'Unsorted', 'unsorted']) {
  eq(`Unsorted shows stored folder ${JSON.stringify(folder)}`, matchesFolder(
    {id:'unfiled',name:'Unfiled',creator:'',folder,tags:[],updatedAt:0},
    {query:'',scope:'metadata',folder:'Unsorted',exactFolder:true,includeTags:[],excludeTags:[],favouritesOnly:false,favourites:new Set()},
  ), true)
}
eq('Unsorted excludes cards filed elsewhere', matchesFolder(
  {id:'filed',name:'Filed',creator:'',folder:'Stories',tags:[],updatedAt:0},
  {query:'',scope:'metadata',folder:'Unsorted',exactFolder:true,includeTags:[],excludeTags:[],favouritesOnly:false,favourites:new Set()},
), false)

// ---- 1. paths ----------------------------------------------------------
{
  eq('a plain folder is one segment', segmentsOf('Cartoon'), ['Cartoon'])
  eq('a slash nests', segmentsOf('Cartoon/winxClub'), ['Cartoon', 'winxClub'])
  eq('a backslash nests', segmentsOf('Cartoon\\winxClub'), ['Cartoon', 'winxClub'])
  eq('three levels', segmentsOf('Anime/shonen/Naruto'), ['Anime', 'shonen', 'Naruto'])
  eq('spaces are trimmed', segmentsOf(' Anime / Naruto '), ['Anime', 'Naruto'])
  eq('empty segments are dropped', segmentsOf('A//B/'), ['A', 'B'])
  eq('a spaced chevron is part of the NAME', segmentsOf('A > B'), ['A > B'])
  eq('normalize rebuilds cleanly', normalizePath('Anime\\shonen/Naruto'), 'Anime/shonen/Naruto')
  eq('keys ignore case', pathKey('Cartoon/WINXCLUB'), 'cartoon/winxclub')
  eq('leaf', leafOf('Cartoon/winxClub'), 'winxClub')
  eq('parent', parentOf('Cartoon/winxClub'), 'Cartoon')
  eq('parent of a top folder is the root', parentOf('Cartoon'), '')
  eq('depth', depthOf('A/B/C'), 3)
  eq('join', joinPath(['A', 'B']), 'A/B')
  check('isInside a descendant', isInside('Cartoon/winxClub', 'Cartoon'))
  check('is not inside itself', !isInside('Cartoon', 'Cartoon'))
  check('is not inside another branch', !isInside('Anime/Naruto', 'Cartoon'))
  check('case-insensitive descent', isInside('cartoon/WINXCLUB', 'CARTOON'))
}

// ---- 2. the tree the library produces ----------------------------------
{
  // Exactly the user's library: flat host folders, one of them already nested.
  const counts = new Map<string, number>([
    ['Anime', 39],
    ['Cartoon', 25],
    ['Cartoon/winxClub', 15],
    ['Game', 14],
    ['Unsorted', 12],
  ])
  const nodes = buildTree(counts, [])
  eq('top level is sorted', nodes.map((node) => node.name), ['Anime', 'Cartoon', 'Game', 'Unsorted'])

  const cartoon = findNode(nodes, 'Cartoon')
  eq('the nested folder is a CHILD of Cartoon, not a sibling', cartoon?.children.map((c) => c.name), ['winxClub'])
  eq('the child counts its own', cartoon?.children[0].own, 15)
  eq('the parent rolls up', cartoon?.total, 40)
  eq('a folder with no children has none', findNode(nodes, 'Game')?.children, [])
  eq('the top level is not polluted by the nested name', nodes.some((node) => /winx/i.test(node.name)), false)

  eq('flatten is depth-first', flatten(nodes).map((n) => `${n.depth}:${n.path}`), [
    '1:Anime',
    '1:Cartoon',
    '2:Cartoon/winxClub',
    '1:Game',
    '1:Unsorted',
  ])

  // A folder with nothing in it must still exist.
  const withEmpty = buildTree(new Map([['Anime', 2]]), ['Anime/shonen/Naruto', 'Movies'])
  eq('an empty folder is created', flatten(withEmpty).map((n) => n.path), ['Anime', 'Anime/shonen', 'Anime/shonen/Naruto', 'Movies'])
  eq('and holds nothing', findNode(withEmpty, 'Anime/shonen/Naruto')?.own, 0)
  eq('its parent still exists with one member', findNode(withEmpty, 'Anime')?.total, 2)
}

// ---- 3. collapse hides children, never the folder itself --------------
{
  const collapsed = new Set(['cartoon'])
  check('a child of a collapsed folder hides', hiddenByCollapse(collapsed, 'Cartoon/winxClub'))
  check('the collapsed folder itself stays', !hiddenByCollapse(collapsed, 'Cartoon'))
  check('a deep descendant hides', hiddenByCollapse(new Set(['anime']), 'Anime/shonen/Naruto'))
  check('an adjacent branch stays', !hiddenByCollapse(collapsed, 'Anime/Naruto'))
  check('a collapsed leaf does not hide itself', !hiddenByCollapse(new Set(['game']), 'Game'))
}

// ---- 4. breadcrumbs ----------------------------------------------------
{
  const nodes = buildTree(new Map([['Cartoon/winxClub/Season 1', 3], ['Game', 1]]))
  eq('trail', trailFor(nodes, 'Cartoon/winxClub').map((n) => n.path), ['Cartoon', 'Cartoon/winxClub'])
  eq('trail stops at a missing level', trailFor(nodes, 'Cartoon/Nope/deep').map((n) => n.path), ['Cartoon'])
  eq('trail of an unknown path is empty', trailFor(nodes, 'Nope'), [])
}

// ---- 5. rename keeps every character's own subpath --------------------
{
  const characters = [
    { id: 'a', folder: 'Anime/Naruto' },
    { id: 'b', folder: 'Anime/Naruto/Boruto' },
    { id: 'c', folder: 'Game' },
  ]
  eq('renaming a branch preserves the subtree', planRename(characters, 'Anime', 'Manga'), [
    { id: 'a', from: 'Anime/Naruto', to: 'Manga/Naruto' },
    { id: 'b', from: 'Anime/Naruto/Boruto', to: 'Manga/Naruto/Boruto' },
  ])
  eq('other branches are untouched', planRename(characters, 'Anime', 'Manga').some((m) => m.id === 'c'), false)
  eq('renaming a leaf', planRename(characters, 'Anime/Naruto', 'Anime/Konoha'), [
    { id: 'a', from: 'Anime/Naruto', to: 'Anime/Konoha' },
    { id: 'b', from: 'Anime/Naruto/Boruto', to: 'Anime/Konoha/Boruto' },
  ])
  eq('moving to another branch', planRename(characters, 'Anime/Naruto', 'Media/Naruto')[0].to, 'Media/Naruto')
  eq('a folder cannot move into itself', planRename(characters, 'Anime', 'Anime/Naruto'), [])
  eq('a no-op rename does nothing', planRename(characters, 'Anime', 'anime'), [])
  eq('an empty folder has no plan', planRename([], 'Anime', 'Manga'), [])
}

// ---- 6. styles ---------------------------------------------------------
{
  const styles = setStyle({}, 'Cartoon/winxClub', { icon: '🧚', color: '#f0a' })
  eq('stored by lower-case path', Object.keys(styles), ['cartoon/winxclub'])
  eq('found regardless of case', styleOf(styles, 'CARTOON/WinXClub').icon, '🧚')
  eq('an unknown folder has none', styleOf(styles, 'Game'), {})
  eq('no map at all is safe', styleOf(undefined, 'Game'), {})
  eq('clearing both fields removes it', Object.keys(setStyle(styles, 'Cartoon/winxClub', {})), [])
  eq('an icon is length-capped', (setStyle({}, 'A', { icon: '🧚🧚🧚🧚🧚🧚🧚🧚🧚' }).a.icon ?? '').length, 8)

  const moved = moveStyles({ 'anime': { icon: '📺' }, 'anime/naruto': { icon: '🍥' }, 'game': { icon: '🎮' } }, 'Anime', 'Manga')
  eq('styles follow a rename', Object.keys(moved).sort(), ['game', 'manga', 'manga/naruto'])
  eq('the branch keeps its icon', moved['manga'].icon, '📺')
  eq('the child keeps its own', moved['manga/naruto'].icon, '🍥')
}

// ---- 7. settings sanitising -------------------------------------------
{
  const clean = sanitizePanelSettings(undefined)
  eq('missing settings are usable', [clean.emptyFolders.length, clean.collapsed.length, clean.showAvatars], [0, 0, true])
  eq('junk styles are dropped', Object.keys(sanitizePanelSettings({ styles: { a: null } }).styles), [])
  eq('an empty icon is dropped', Object.keys(sanitizePanelSettings({ styles: { a: { icon: '  ' } } }).styles), [])
  eq('a real style survives', sanitizePanelSettings({ styles: { A: { icon: 'X' } } }).styles, { a: { icon: 'X' } })
  eq('duplicate folders collapse', sanitizePanelSettings({ emptyFolders: ['A', 'A', ' '] }).emptyFolders, ['A'])
  eq('a stray type in a list is ignored', sanitizePanelSettings({ collapsed: ['a', 5, null] }).collapsed, ['a'])
  eq('the open path is normalised', sanitizePanelSettings({ current: 'A\\B' }).current, 'A/B')
}

// ---- 9. sorting, filtering and preferences ----------------------------
{
  const { DEFAULT_PREFS, sanitizePrefs, matches, sortList, tagIndex, cycleTag, gridTemplate, foldText, CARD_SIZE_MIN, CARD_SIZE_MAX } =
    await import('../src/prefs')

  const characters = [
    { id: 'a', name: 'Boruto', folder: 'Anime/Naruto', tags: ['Naruto', 'Shonen'], creator: 'x', updatedAt: 300 },
    { id: 'b', name: 'Amelia', folder: 'Cartoon', tags: ['Oc'], creator: 'y', updatedAt: 100 },
    { id: 'c', name: 'Naruto 2', folder: 'Anime/Naruto', tags: ['Naruto'], creator: 'z', updatedAt: 200 },
    { id: 'd', name: 'Naruto 10', folder: 'Anime', tags: ['Naruto'], creator: 'w', updatedAt: 400 },
  ]
  const base = {
    query: '', scope: 'metadata' as const, folder: '', includeTags: [], excludeTags: [],
    favouritesOnly: false, favourites: new Set<string>(),
  }

  // Sorting: names sort naturally, so 2 comes before 10.
  eq('names sort numerically', sortList(characters, { sort: 'name', direction: 'asc' }).map((c) => c.name), ['Amelia', 'Boruto', 'Naruto 2', 'Naruto 10'])
  eq('descending reverses it', sortList(characters, { sort: 'name', direction: 'desc' }).map((c) => c.name), ['Naruto 10', 'Naruto 2', 'Boruto', 'Amelia'])
  eq('recent sorts by chat activity rather than character edits', sortList(characters, { sort: 'recent', direction: 'desc' }, 0,
    new Map([['a', { last: 100 }], ['b', { last: 400 }], ['c', { last: 300 }], ['d', { last: 200 }]]),
  ).map((c) => c.id), ['b', 'c', 'd', 'a'])
  eq('sorting never mutates the input', characters.map((c) => c.id), ['a', 'b', 'c', 'd'])

  // Filtering: folder scope includes the subtree, which is what "in Anime" means.
  eq('folder includes descendants', characters.filter((c) => matches(c, { ...base, folder: 'Anime' })).map((c) => c.id), ['a', 'c', 'd'])
  eq('direct-only browsing excludes nested cards', characters.filter((c) => matches(c, { ...base, folder: 'Anime', exactFolder: true })).map((c) => c.id), ['d'])
  eq('a leaf folder excludes siblings', characters.filter((c) => matches(c, { ...base, folder: 'Cartoon' })).map((c) => c.id), ['b'])
  eq('tags are ANDed', characters.filter((c) => matches(c, { ...base, includeTags: ['naruto', 'shonen'] })).map((c) => c.id), ['a'])
  eq('excluded tags remove matches', characters.filter((c) => matches(c, { ...base, excludeTags: ['Shonen'] })).map((c) => c.id), ['b', 'c', 'd'])
  eq('search looks at tags', characters.filter((c) => matches(c, { ...base, query: 'shonen' })).map((c) => c.id), ['a'])
  eq('search looks at the folder', characters.filter((c) => matches(c, { ...base, query: 'cartoon' })).map((c) => c.id), ['b'])
  eq('name scope ignores tags', characters.filter((c) => matches(c, { ...base, query: 'shonen', scope: 'name' })).map((c) => c.id), [])
  eq('words are ANDed', characters.filter((c) => matches(c, { ...base, query: 'naruto 10' })).map((c) => c.id), ['d'])
  eq('accents are folded', foldText('Pokémon') === 'pokemon', true)
  eq('favourites only', characters.filter((c) => matches(c, { ...base, favouritesOnly: true, favourites: new Set(['b']) })).map((c) => c.id), ['b'])

  // Tag index: most used first.
  eq('tag index counts usage', tagIndex(characters)[0], { tag: 'Naruto', count: 3 })
  // Chip cycling: neutral -> include -> exclude -> neutral.
  const t1 = cycleTag('Naruto', [], [])
  eq('first click includes', t1, { include: ['Naruto'], exclude: [] })
  const t2 = cycleTag('Naruto', t1.include, t1.exclude)
  eq('second click excludes', t2, { include: [], exclude: ['Naruto'] })
  const t3 = cycleTag('Naruto', t2.include, t2.exclude)
  eq('third click clears', t3, { include: [], exclude: [] })

  // Preferences.
  const clean = sanitizePrefs(undefined)
  eq('missing prefs are usable', clean, DEFAULT_PREFS)
  eq('a junk view falls back', sanitizePrefs({ view: 'nope' as never }).view, 'grid')
  eq('the size slider is clamped low', sanitizePrefs({ cardSize: 1 }).cardSize, CARD_SIZE_MIN)
  eq('the size slider is clamped high', sanitizePrefs({ cardSize: 9999 }).cardSize, CARD_SIZE_MAX)
  eq('columns are capped', sanitizePrefs({ columns: 99 }).columns, 6)
  eq('booleans survive', sanitizePrefs({ showNames: false }).showNames, false)
  eq('auto grid uses the card size', gridTemplate({ ...DEFAULT_PREFS, columns: 0, cardSize: 120 }), 'repeat(auto-fill, minmax(120px, 1fr))')
  eq('fixed columns win', gridTemplate({ ...DEFAULT_PREFS, columns: 3 }), 'repeat(3, minmax(0, 1fr))')
}


// Per-parent subtree display choices are normalized and survive settings loads.
eq('missing subtree options keep direct-only browsing', sanitizePanelSettings({}).includeSubfolderCards, [])
eq('subtree options normalize and deduplicate', sanitizePanelSettings({includeSubfolderCards:[' Slow Burns / Betrayal ', 'slow burns/betrayal', 'Other', '', 12]}).includeSubfolderCards, ['slow burns/betrayal','other'])
eq('invalid subtree options cannot enable every folder', sanitizePanelSettings({includeSubfolderCards:true}).includeSubfolderCards, [])
