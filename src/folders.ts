/**
 * Folder tree for the character panel.
 *
 * The host has flat folders: a character carries one `folder` string and the
 * browser groups by it. A folder name that contains `/` is therefore the only
 * hierarchy the data model can express without inventing a second store, and it
 * is exactly the shape the user's library is already in (`Cartoon/winxClub`).
 * So a path IS the folder name, and nesting is a rendering concern.
 *
 * Additional metadata (custom icons, colours, favourites, collapsed state) lives
 * in this extension's own settings, keyed by the lower-cased path.
 */

export interface FolderNode {
  /** Full path, e.g. `Anime/shonen/Naruto`. */
  path: string
  /** Last segment, the label to render. */
  name: string
  depth: number
  /** Characters filed directly here. */
  own: number
  /** Characters at or below this node. */
  total: number
  children: FolderNode[]
}

export interface FolderStyle {
  /** Explicit row height in pixels; absent uses the normal theme/global size. */
  height?: number
  icon?: string
  color?: string
  /** A data URL for the folder's own banner, drawn behind its row. */
  image?: string
  bannerMode?: 'none' | 'upload' | 'first' | 'character'
  bannerCharacterId?: string
  /** How strongly that banner shows, 0.05–1. Defaults to `DEFAULT_FACE_OPACITY`. */
  opacity?: number
  /**
   * Where the banner focuses, as fractions of the image (0–1).
   *
   * Same idea as a profile picture: upload a full character shot and move the
   * focus up to the face, then zoom in until the row is filled to taste.
   */
  focusX?: number
  focusY?: number
  zoom?: number
  /** Viewport-relative movement when an image has no crop overflow to pan. */
  panX?: number
  panY?: number
  /** A separate square-ish icon image, shown where the glyph would sit. */
  iconImage?: string
  /** Custom glyph/image size in CSS pixels, independent of row height. */
  iconSize?: number
}

export const ICON_SIZE_MIN = 12
export const FOLDER_HEIGHT_MIN = 24
export const FOLDER_HEIGHT_MAX = 600
export function normalizeFolderHeight(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.min(FOLDER_HEIGHT_MAX, Math.max(FOLDER_HEIGHT_MIN, value))) : undefined
}
export function effectiveFolderHeight(style: FolderStyle, synced?: number): number | undefined {
  return normalizeFolderHeight(synced) ?? normalizeFolderHeight(style.height)
}
function bannerMode(value: unknown): FolderStyle['bannerMode'] {
  return value === 'none' || value === 'upload' || value === 'first' || value === 'character' ? value : undefined
}
export function folderBannerCharacters<T extends { folder: string }>(path: string, characters: T[]): T[] {
  return characters.filter(character => pathKey(homeFolder(character.folder)) === pathKey(path) || isInside(homeFolder(character.folder), path))
}
export function folderBannerImage(style: FolderStyle, path: string, characters: Array<{id: string; folder: string; avatar: string | null}>): string {
  if (style.bannerMode === 'none') return ''
  if (style.bannerMode !== 'first' && style.bannerMode !== 'character') return style.image || ''
  const members = folderBannerCharacters(path, characters)
  return (style.bannerMode === 'first' ? members.find(character => character.avatar) : members.find(character => character.id === style.bannerCharacterId))?.avatar || ''
}
export function bannerPan(value: unknown): number {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(0.5, Math.max(-0.5, number)) : 0
}
export function bannerTransform(style: Pick<FolderStyle, 'panX' | 'panY' | 'zoom'>): string {
  const x = Number((bannerPan(style.panX) * 100).toFixed(4))
  const y = Number((bannerPan(style.panY) * 100).toFixed(4))
  return `${x || y ? `translate(${x}%, ${y}%) ` : ''}scale(${Math.max(1, style.zoom ?? 1)})`
}
export const ICON_SIZE_MAX = 128
export function folderIconSize(value: unknown, scale = 1): number {
  const legacy = 20 * (Number.isFinite(scale) ? Math.min(3, Math.max(0.9, scale)) : 1)
  const size = typeof value === 'number' && Number.isFinite(value) ? value : legacy
  return Math.round(Math.min(ICON_SIZE_MAX, Math.max(ICON_SIZE_MIN, size)))
}

/** How visible a folder's uploaded banner is until someone changes the slider. */
export const DEFAULT_FACE_OPACITY = 0.35
export const FACE_OPACITY_MIN = 0.05
export const FACE_OPACITY_MAX = 1
/** Banner zoom: 1 is "cover the row", 3 is a tight crop on the focus point. */
export const FACE_ZOOM_MIN = 1
export const FACE_ZOOM_MAX = 3
/** Folder row height, as a multiplier of the default 30px row. */
export const FOLDER_SCALE_MIN = 0.9
export const FOLDER_SCALE_MAX = 3

export interface PanelSettings {
  /** Extra folders that exist but hold nothing yet. */
  emptyFolders: string[]
  /**
   * Which sub-folder each character sits in, **as this panel sees it**.
   *
   * The host's `character.folder` stays the real, flat folder, so the native
   * Characters tab never grows a row per nested path we invent. A card in
   * `Cartoon/WinxClub/Stella` here is `Cartoon` to the host.
   */
  assignments: Record<string, string>
  styles: Record<string, FolderStyle>
  /** When set, every folder (including new/nested folders) uses this height. */
  syncedFolderHeight?: number
  /** Collapsed paths, lower-cased. */
  collapsed: string[]
  /** Parent folders that also display cards from every nested level. */
  includeSubfolderCards: string[]
  /** Open path in the panel. */
  current: string
  favourites: string[]
  showAvatars: boolean
}

export const DEFAULT_PANEL_SETTINGS: PanelSettings = {
  emptyFolders: [],
  assignments: {},
  styles: {},
  collapsed: [],
  includeSubfolderCards: [],
  current: '',
  favourites: [],
  showAvatars: true,
}

/** Only `/` and `\` split a path: this is a folder NAME, not free text. */
export function segmentsOf(name: string): string[] {
  return String(name ?? '')
    .split(/[\\/]/)
    .map((part) => part.trim())
    .filter(Boolean)
}

export function joinPath(segments: string[]): string {
  return segments.filter(Boolean).join('/')
}

export function normalizePath(name: string): string {
  return joinPath(segmentsOf(name))
}

/** A stored image, or '' when the value is not one. */
function dataImage(value: unknown): string {
  return typeof value === 'string' && value.startsWith('data:image/') ? value : ''
}

/** Clamp a 0–1 fraction, falling back when the value is not a number. */
function fraction(value: unknown, fallback: number): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback
}

export function pathKey(name: string): string {
  return normalizePath(name).toLowerCase()
}

export function leafOf(name: string): string {
  const segments = segmentsOf(name)
  return segments.length ? segments[segments.length - 1] : ''
}

export function parentOf(name: string): string {
  const segments = segmentsOf(name)
  return segments.length > 1 ? joinPath(segments.slice(0, -1)) : ''
}

export function depthOf(name: string): number {
  return segmentsOf(name).length
}

/** True when `child` sits strictly below `parent`. */
export function isInside(child: string, parent: string): boolean {
  if (!parent) return segmentsOf(child).length > 0
  const c = segmentsOf(child).map((s) => s.toLowerCase())
  const p = segmentsOf(parent).map((s) => s.toLowerCase())
  return c.length > p.length && p.every((segment, i) => c[i] === segment)
}

/** True when a STRICT ancestor of `path` is collapsed, so a row should hide. */
export function hiddenByCollapse(collapsed: Set<string>, path: string): boolean {
  const segments = segmentsOf(path)
  for (let i = 1; i < segments.length; i++) {
    if (collapsed.has(joinPath(segments.slice(0, i)).toLowerCase())) return true
  }
  return false
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/**
 * Build the tree from every folder name in the library plus any empty ones.
 *
 * Intermediate levels are created from the paths themselves, so `Cartoon` appears
 * even when only `Cartoon/winxClub` is a real host folder — the branch the user
 * made by naming it that way.
 */
export function buildTree(
  folderCounts: Map<string, number>,
  emptyFolders: string[] = [],
): FolderNode[] {
  const root: FolderNode = { path: '', name: '', depth: 0, own: 0, total: 0, children: [] }
  const byPath = new Map<string, FolderNode>([['', root]])

  const ensure = (segments: string[]): FolderNode => {
    let node = root
    for (let i = 0; i < segments.length; i++) {
      const path = joinPath(segments.slice(0, i + 1))
      const key = path.toLowerCase()
      let child = byPath.get(key)
      if (!child) {
        child = { path, name: segments[i], depth: i + 1, own: 0, total: 0, children: [] }
        byPath.set(key, child)
        node.children.push(child)
      }
      node = child
    }
    return node
  }

  for (const [folder, count] of folderCounts) {
    const segments = segmentsOf(folder)
    if (!segments.length) continue
    ensure(segments).own += count
  }
  // A folder with no characters still exists; creating one must not look like it
  // silently failed.
  for (const folder of emptyFolders) {
    const segments = segmentsOf(folder)
    if (segments.length) ensure(segments)
  }

  const rollUp = (node: FolderNode): number => {
    node.children.sort((a, b) => collator.compare(a.name, b.name))
    let total = node.own
    for (const child of node.children) total += rollUp(child)
    node.total = total
    return total
  }
  root.children.sort((a, b) => collator.compare(a.name, b.name))
  for (const child of root.children) rollUp(child)
  return root.children
}

/** Every node, depth-first in display order. */
export function flatten(nodes: FolderNode[]): FolderNode[] {
  const out: FolderNode[] = []
  const walk = (node: FolderNode): void => {
    out.push(node)
    for (const child of node.children) walk(child)
  }
  for (const node of nodes) walk(node)
  return out
}

export function findNode(nodes: FolderNode[], path: string): FolderNode | null {
  const key = pathKey(path)
  if (!key) return null
  for (const node of flatten(nodes)) {
    if (pathKey(node.path) === key) return node
  }
  return null
}

/** Breadcrumb from the root to `path`, stopping at the last folder that exists. */
export function trailFor(nodes: FolderNode[], path: string): FolderNode[] {
  const trail: FolderNode[] = []
  let level = nodes
  let built: string[] = []
  for (const segment of segmentsOf(path)) {
    const node = level.find((entry) => entry.name.toLowerCase() === segment.toLowerCase())
    if (!node) break
    built = [...built, node.name]
    trail.push(node)
    level = node.children
  }
  return trail
}

export function styleOf(styles: Record<string, FolderStyle> | undefined, path: string): FolderStyle {
  if (!styles || typeof styles !== 'object') return {}
  const value = styles[pathKey(path)]
  return value && typeof value === 'object' ? value : {}
}

/** Immutably set a folder's style; clearing both fields drops the entry. */
export function setStyle(
  styles: Record<string, FolderStyle> | undefined,
  path: string,
  style: FolderStyle,
): Record<string, FolderStyle> {
  const key = pathKey(path)
  const next = { ...(styles ?? {}) }
  if (!key) return next
  const icon = String(style.icon ?? '').trim().slice(0, 8)
  const color = String(style.color ?? '').trim().slice(0, 32)
  const image = dataImage(style.image)
  const mode = bannerMode(style.bannerMode)
  const hasBanner = Boolean(image || mode === 'first' || mode === 'character')
  const iconImage = dataImage(style.iconImage)
  const height = normalizeFolderHeight(style.height)
  const rawOpacity = Number(style.opacity)
  const opacity = Number.isFinite(rawOpacity)
    ? Math.min(FACE_OPACITY_MAX, Math.max(FACE_OPACITY_MIN, rawOpacity))
    : DEFAULT_FACE_OPACITY
  const focusX = fraction(style.focusX, 0.5)
  const focusY = fraction(style.focusY, 0.5)
  const rawZoom = Number(style.zoom)
  const zoom = Number.isFinite(rawZoom) ? Math.min(FACE_ZOOM_MAX, Math.max(FACE_ZOOM_MIN, rawZoom)) : FACE_ZOOM_MIN
  if (!icon && !color && !hasBanner && !iconImage && height === undefined) delete next[key]
  else {
    next[key] = {
      ...(height !== undefined ? {height} : {}),
      ...(icon ? { icon } : {}),
      ...(color ? { color } : {}),
      ...(hasBanner ? { ...(image ? {image} : {}), opacity, focusX, focusY, zoom,
        ...(bannerPan(style.panX) ? { panX: bannerPan(style.panX) } : {}),
        ...(bannerPan(style.panY) ? { panY: bannerPan(style.panY) } : {}),
      } : {}),
      ...(mode ? {bannerMode: mode} : {}),
      ...(mode === 'character' && typeof style.bannerCharacterId === 'string' ? {bannerCharacterId: style.bannerCharacterId} : {}),
      ...(iconImage ? { iconImage } : {}),
      ...((icon || iconImage) && typeof style.iconSize === 'number' && Number.isFinite(style.iconSize) ? { iconSize: folderIconSize(style.iconSize) } : {}),
    }
  }
  return next
}

/**
 * Where every character under `from` lands when the folder is renamed to `to`.
 *
 * The subtree is preserved per character: renaming `Anime` to `Manga` turns
 * `Anime/Naruto/Boruto` into `Manga/Naruto/Boruto`, never into `Manga` for all of
 * them. A folder cannot be renamed into itself.
 */
export function planRename(
  characters: Array<{ id: string; folder: string }>,
  from: string,
  to: string,
): Array<{ id: string; from: string; to: string }> {
  const source = normalizePath(from)
  const target = normalizePath(to)
  if (!source || !target || pathKey(source) === pathKey(target)) return []
  if (isInside(target, source)) return []
  const out: Array<{ id: string; from: string; to: string }> = []
  for (const character of characters) {
    const current = normalizePath(character.folder)
    const same = pathKey(current) === pathKey(source)
    if (!same && !isInside(current, source)) continue
    const tail = same ? [] : segmentsOf(current).slice(segmentsOf(source).length)
    out.push({ id: character.id, from: current, to: joinPath([...segmentsOf(target), ...tail]) })
  }
  return out
}

/** Remap icons/colours for a branch rename. */
export function moveStyles(
  styles: Record<string, FolderStyle> | undefined,
  from: string,
  to: string,
): Record<string, FolderStyle> {
  const source = pathKey(from)
  const target = pathKey(to)
  const next: Record<string, FolderStyle> = {}
  for (const [key, value] of Object.entries(styles ?? {})) {
    if (key === source || isInside(key, source)) {
      const tail = segmentsOf(key).slice(segmentsOf(source).length)
      next[joinPath([...segmentsOf(target), ...tail]).toLowerCase()] = value
    } else {
      next[key] = value
    }
  }
  return next
}

/** The folder that holds characters with no folder assigned. */
export const UNSORTED = 'Unsorted'

/**
 * The folder a character actually appears under.
 *
 * An unfiled character belongs in `Unsorted`, not on the all-folders landing
 * view: a card with no folder used to leak into the top level of the panel, which
 * made the level look like it held loose cards as well as folders.
 */
export function homeFolder(folder: string): string {
  const clean = normalizePath(folder)
  return clean || UNSORTED
}

/** True when an unfiled character would be filed into `Unsorted` in the host. */
export function needsUnsorted(folder: string): boolean {
  return normalizePath(folder) === ''
}

export function sanitizePanelSettings(raw: unknown): PanelSettings {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<PanelSettings>
  const styles: Record<string, FolderStyle> = {}
  if (src.styles && typeof src.styles === 'object') {
    for (const [key, value] of Object.entries(src.styles)) {
      const record = (value ?? {}) as Record<string, unknown>
      const icon = typeof record.icon === 'string' ? record.icon.trim().slice(0, 8) : ''
      const color = typeof record.color === 'string' ? record.color.trim().slice(0, 32) : ''
      const image = dataImage(record.image)
      const mode = bannerMode(record.bannerMode)
      const hasBanner = Boolean(image || mode === 'first' || mode === 'character')
      const iconImage = dataImage(record.iconImage)
      const height = normalizeFolderHeight(record.height)
      const rawOpacity = Number(record.opacity)
      const opacity = Number.isFinite(rawOpacity)
        ? Math.min(FACE_OPACITY_MAX, Math.max(FACE_OPACITY_MIN, rawOpacity))
        : DEFAULT_FACE_OPACITY
      const rawZoom = Number(record.zoom)
      const zoom = Number.isFinite(rawZoom) ? Math.min(FACE_ZOOM_MAX, Math.max(FACE_ZOOM_MIN, rawZoom)) : FACE_ZOOM_MIN
      if (key && (icon || color || hasBanner || iconImage || height !== undefined)) {
        styles[key.toLowerCase()] = {
          ...(height !== undefined ? {height} : {}),
          ...(icon ? { icon } : {}),
          ...(color ? { color } : {}),
          ...(hasBanner
            ? { ...(image ? {image} : {}), opacity, focusX: fraction(record.focusX, 0.5), focusY: fraction(record.focusY, 0.5), zoom,
                ...(bannerPan(record.panX) ? { panX: bannerPan(record.panX) } : {}),
                ...(bannerPan(record.panY) ? { panY: bannerPan(record.panY) } : {}),
              }
            : {}),
          ...(mode ? {bannerMode: mode} : {}),
          ...(mode === 'character' && typeof record.bannerCharacterId === 'string' ? {bannerCharacterId: record.bannerCharacterId} : {}),
          ...(iconImage ? { iconImage } : {}),
          ...((icon || iconImage) && typeof record.iconSize === 'number' && Number.isFinite(record.iconSize) ? { iconSize: folderIconSize(record.iconSize) } : {}),
        }
      }
    }
  }
  const strings = (value: unknown): string[] =>
    Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0))] : []
  const assignmentsOf = (value: unknown): Record<string, string> => {
    const out: Record<string, string> = {}
    if (!value || typeof value !== 'object') return out
    for (const [id, sub] of Object.entries(value as Record<string, unknown>)) {
      if (!id || typeof sub !== 'string') continue
      const clean = normalizePath(sub)
      if (clean) out[id] = clean
    }
    return out
  }
  return {
    emptyFolders: strings(src.emptyFolders).map(normalizePath).filter(Boolean),
    assignments: assignmentsOf(src.assignments),
    styles,
    ...(normalizeFolderHeight(src.syncedFolderHeight) !== undefined ? {syncedFolderHeight: normalizeFolderHeight(src.syncedFolderHeight)} : {}),
    collapsed: strings(src.collapsed).map((v) => v.toLowerCase()),
    includeSubfolderCards: [...new Set(strings(src.includeSubfolderCards).map(pathKey).filter(Boolean))],
    current: typeof src.current === 'string' ? normalizePath(src.current) : '',
    favourites: strings(src.favourites),
    showAvatars: typeof src.showAvatars === 'boolean' ? src.showAvatars : DEFAULT_PANEL_SETTINGS.showAvatars,
  }
}

