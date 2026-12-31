// src/mobile-card.ts
function bindMobileCard(node, activate, notes) {
  let press = null;
  let timer;
  let suppressUntil = 0;
  let lastTouch = 0;
  const control = (target) => target instanceof Element && !!target.closest("button,a,input,select,textarea,[data-ncm-card-control],.stp-card-tags");
  const clear = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const down = (event) => {
    if (event.pointerType !== "touch" && event.pointerType !== "pen")
      return;
    clear();
    press = null;
    if (!event.isPrimary || event.button !== 0 || control(event.target))
      return;
    lastTouch = Date.now();
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, held: false };
    timer = setTimeout(() => {
      if (!press || !node.isConnected)
        return;
      press.held = true;
      suppressUntil = Date.now() + 1200;
      notes();
    }, 500);
  };
  const move = (event) => {
    if (!press || press.id !== event.pointerId)
      return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) {
      clear();
      press = null;
      suppressUntil = Date.now() + 800;
    }
  };
  const up = (event) => {
    if (!press || press.id !== event.pointerId)
      return;
    clear();
    const held = press.held;
    press = null;
    suppressUntil = Date.now() + 800;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!held)
      activate();
  };
  const cancel = () => {
    clear();
    if (press)
      suppressUntil = Date.now() + 800;
    press = null;
  };
  const click = (event) => {
    if (Date.now() < suppressUntil && !control(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  const menu = (event) => {
    if (Date.now() - lastTouch < 1500 && !control(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  node.addEventListener("pointerdown", down, { capture: true, passive: true });
  node.addEventListener("pointermove", move, { capture: true, passive: true });
  node.addEventListener("pointerup", up, true);
  node.addEventListener("pointercancel", cancel, true);
  node.addEventListener("click", click, true);
  node.addEventListener("contextmenu", menu, true);
  return () => {
    clear();
    press = null;
    node.removeEventListener("pointerdown", down, true);
    node.removeEventListener("pointermove", move, true);
    node.removeEventListener("pointerup", up, true);
    node.removeEventListener("pointercancel", cancel, true);
    node.removeEventListener("click", click, true);
    node.removeEventListener("contextmenu", menu, true);
  };
}

// src/folders.ts
var ICON_SIZE_MIN = 12;
var FOLDER_HEIGHT_MIN = 24;
var FOLDER_HEIGHT_MAX = 600;
function normalizeFolderHeight(value) {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(Math.min(FOLDER_HEIGHT_MAX, Math.max(FOLDER_HEIGHT_MIN, value))) : undefined;
}
function effectiveFolderHeight(style, synced) {
  return normalizeFolderHeight(synced) ?? normalizeFolderHeight(style.height);
}
function bannerMode(value) {
  return value === "none" || value === "upload" || value === "first" || value === "character" ? value : undefined;
}
function folderBannerCharacters(path, characters) {
  return characters.filter((character) => pathKey(homeFolder(character.folder)) === pathKey(path) || isInside(homeFolder(character.folder), path));
}
function folderBannerImage(style, path, characters) {
  if (style.bannerMode === "none")
    return "";
  if (style.bannerMode !== "first" && style.bannerMode !== "character")
    return style.image || "";
  const members = folderBannerCharacters(path, characters);
  return (style.bannerMode === "first" ? members.find((character) => character.avatar) : members.find((character) => character.id === style.bannerCharacterId))?.avatar || "";
}
function bannerPan(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(0.5, Math.max(-0.5, number)) : 0;
}
function bannerTransform(style) {
  const x = Number((bannerPan(style.panX) * 100).toFixed(4));
  const y = Number((bannerPan(style.panY) * 100).toFixed(4));
  return `${x || y ? `translate(${x}%, ${y}%) ` : ""}scale(${Math.max(1, style.zoom ?? 1)})`;
}
var ICON_SIZE_MAX = 128;
function folderIconSize(value, scale = 1) {
  const legacy = 20 * (Number.isFinite(scale) ? Math.min(3, Math.max(0.9, scale)) : 1);
  const size = typeof value === "number" && Number.isFinite(value) ? value : legacy;
  return Math.round(Math.min(ICON_SIZE_MAX, Math.max(ICON_SIZE_MIN, size)));
}
var DEFAULT_FACE_OPACITY = 0.35;
var FACE_OPACITY_MIN = 0.05;
var FACE_OPACITY_MAX = 1;
var FACE_ZOOM_MIN = 1;
var FACE_ZOOM_MAX = 3;
var DEFAULT_PANEL_SETTINGS = {
  emptyFolders: [],
  assignments: {},
  styles: {},
  collapsed: [],
  includeSubfolderCards: [],
  current: "",
  favourites: [],
  showAvatars: true
};
function segmentsOf(name) {
  return String(name ?? "").split(/[\\/]/).map((part) => part.trim()).filter(Boolean);
}
function joinPath(segments) {
  return segments.filter(Boolean).join("/");
}
function normalizePath(name) {
  return joinPath(segmentsOf(name));
}
function dataImage(value) {
  return typeof value === "string" && value.startsWith("data:image/") ? value : "";
}
function fraction(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}
function pathKey(name) {
  return normalizePath(name).toLowerCase();
}
function parentOf(name) {
  const segments = segmentsOf(name);
  return segments.length > 1 ? joinPath(segments.slice(0, -1)) : "";
}
function isInside(child, parent) {
  if (!parent)
    return segmentsOf(child).length > 0;
  const c = segmentsOf(child).map((s) => s.toLowerCase());
  const p = segmentsOf(parent).map((s) => s.toLowerCase());
  return c.length > p.length && p.every((segment, i) => c[i] === segment);
}
var collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
function buildTree(folderCounts, emptyFolders = []) {
  const root = { path: "", name: "", depth: 0, own: 0, total: 0, children: [] };
  const byPath = new Map([["", root]]);
  const ensure = (segments) => {
    let node = root;
    for (let i = 0;i < segments.length; i++) {
      const path = joinPath(segments.slice(0, i + 1));
      const key = path.toLowerCase();
      let child = byPath.get(key);
      if (!child) {
        child = { path, name: segments[i], depth: i + 1, own: 0, total: 0, children: [] };
        byPath.set(key, child);
        node.children.push(child);
      }
      node = child;
    }
    return node;
  };
  for (const [folder, count] of folderCounts) {
    const segments = segmentsOf(folder);
    if (!segments.length)
      continue;
    ensure(segments).own += count;
  }
  for (const folder of emptyFolders) {
    const segments = segmentsOf(folder);
    if (segments.length)
      ensure(segments);
  }
  const rollUp = (node) => {
    node.children.sort((a, b) => collator.compare(a.name, b.name));
    let total = node.own;
    for (const child of node.children)
      total += rollUp(child);
    node.total = total;
    return total;
  };
  root.children.sort((a, b) => collator.compare(a.name, b.name));
  for (const child of root.children)
    rollUp(child);
  return root.children;
}
function flatten(nodes) {
  const out = [];
  const walk = (node) => {
    out.push(node);
    for (const child of node.children)
      walk(child);
  };
  for (const node of nodes)
    walk(node);
  return out;
}
function trailFor(nodes, path) {
  const trail = [];
  let level = nodes;
  let built = [];
  for (const segment of segmentsOf(path)) {
    const node = level.find((entry) => entry.name.toLowerCase() === segment.toLowerCase());
    if (!node)
      break;
    built = [...built, node.name];
    trail.push(node);
    level = node.children;
  }
  return trail;
}
function styleOf(styles, path) {
  if (!styles || typeof styles !== "object")
    return {};
  const value = styles[pathKey(path)];
  return value && typeof value === "object" ? value : {};
}
function setStyle(styles, path, style) {
  const key = pathKey(path);
  const next = { ...styles ?? {} };
  if (!key)
    return next;
  const icon = String(style.icon ?? "").trim().slice(0, 8);
  const color = String(style.color ?? "").trim().slice(0, 32);
  const image = dataImage(style.image);
  const mode = bannerMode(style.bannerMode);
  const hasBanner = Boolean(image || mode === "first" || mode === "character");
  const iconImage = dataImage(style.iconImage);
  const height = normalizeFolderHeight(style.height);
  const rawOpacity = Number(style.opacity);
  const opacity = Number.isFinite(rawOpacity) ? Math.min(FACE_OPACITY_MAX, Math.max(FACE_OPACITY_MIN, rawOpacity)) : DEFAULT_FACE_OPACITY;
  const focusX = fraction(style.focusX, 0.5);
  const focusY = fraction(style.focusY, 0.5);
  const rawZoom = Number(style.zoom);
  const zoom = Number.isFinite(rawZoom) ? Math.min(FACE_ZOOM_MAX, Math.max(FACE_ZOOM_MIN, rawZoom)) : FACE_ZOOM_MIN;
  if (!icon && !color && !hasBanner && !iconImage && height === undefined)
    delete next[key];
  else {
    next[key] = {
      ...height !== undefined ? { height } : {},
      ...icon ? { icon } : {},
      ...color ? { color } : {},
      ...hasBanner ? {
        ...image ? { image } : {},
        opacity,
        focusX,
        focusY,
        zoom,
        ...bannerPan(style.panX) ? { panX: bannerPan(style.panX) } : {},
        ...bannerPan(style.panY) ? { panY: bannerPan(style.panY) } : {}
      } : {},
      ...mode ? { bannerMode: mode } : {},
      ...mode === "character" && typeof style.bannerCharacterId === "string" ? { bannerCharacterId: style.bannerCharacterId } : {},
      ...iconImage ? { iconImage } : {},
      ...(icon || iconImage) && typeof style.iconSize === "number" && Number.isFinite(style.iconSize) ? { iconSize: folderIconSize(style.iconSize) } : {}
    };
  }
  return next;
}
function planRename(characters, from, to) {
  const source = normalizePath(from);
  const target = normalizePath(to);
  if (!source || !target || pathKey(source) === pathKey(target))
    return [];
  if (isInside(target, source))
    return [];
  const out = [];
  for (const character of characters) {
    const current = normalizePath(character.folder);
    const same = pathKey(current) === pathKey(source);
    if (!same && !isInside(current, source))
      continue;
    const tail = same ? [] : segmentsOf(current).slice(segmentsOf(source).length);
    out.push({ id: character.id, from: current, to: joinPath([...segmentsOf(target), ...tail]) });
  }
  return out;
}
function moveStyles(styles, from, to) {
  const source = pathKey(from);
  const target = pathKey(to);
  const next = {};
  for (const [key, value] of Object.entries(styles ?? {})) {
    if (key === source || isInside(key, source)) {
      const tail = segmentsOf(key).slice(segmentsOf(source).length);
      next[joinPath([...segmentsOf(target), ...tail]).toLowerCase()] = value;
    } else {
      next[key] = value;
    }
  }
  return next;
}
var UNSORTED = "Unsorted";
function homeFolder(folder) {
  const clean = normalizePath(folder);
  return clean || UNSORTED;
}
function sanitizePanelSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const styles = {};
  if (src.styles && typeof src.styles === "object") {
    for (const [key, value] of Object.entries(src.styles)) {
      const record = value ?? {};
      const icon = typeof record.icon === "string" ? record.icon.trim().slice(0, 8) : "";
      const color = typeof record.color === "string" ? record.color.trim().slice(0, 32) : "";
      const image = dataImage(record.image);
      const mode = bannerMode(record.bannerMode);
      const hasBanner = Boolean(image || mode === "first" || mode === "character");
      const iconImage = dataImage(record.iconImage);
      const height = normalizeFolderHeight(record.height);
      const rawOpacity = Number(record.opacity);
      const opacity = Number.isFinite(rawOpacity) ? Math.min(FACE_OPACITY_MAX, Math.max(FACE_OPACITY_MIN, rawOpacity)) : DEFAULT_FACE_OPACITY;
      const rawZoom = Number(record.zoom);
      const zoom = Number.isFinite(rawZoom) ? Math.min(FACE_ZOOM_MAX, Math.max(FACE_ZOOM_MIN, rawZoom)) : FACE_ZOOM_MIN;
      if (key && (icon || color || hasBanner || iconImage || height !== undefined)) {
        styles[key.toLowerCase()] = {
          ...height !== undefined ? { height } : {},
          ...icon ? { icon } : {},
          ...color ? { color } : {},
          ...hasBanner ? {
            ...image ? { image } : {},
            opacity,
            focusX: fraction(record.focusX, 0.5),
            focusY: fraction(record.focusY, 0.5),
            zoom,
            ...bannerPan(record.panX) ? { panX: bannerPan(record.panX) } : {},
            ...bannerPan(record.panY) ? { panY: bannerPan(record.panY) } : {}
          } : {},
          ...mode ? { bannerMode: mode } : {},
          ...mode === "character" && typeof record.bannerCharacterId === "string" ? { bannerCharacterId: record.bannerCharacterId } : {},
          ...iconImage ? { iconImage } : {},
          ...(icon || iconImage) && typeof record.iconSize === "number" && Number.isFinite(record.iconSize) ? { iconSize: folderIconSize(record.iconSize) } : {}
        };
      }
    }
  }
  const strings = (value) => Array.isArray(value) ? [...new Set(value.filter((v) => typeof v === "string" && v.trim().length > 0))] : [];
  const assignmentsOf = (value) => {
    const out = {};
    if (!value || typeof value !== "object")
      return out;
    for (const [id, sub] of Object.entries(value)) {
      if (!id || typeof sub !== "string")
        continue;
      const clean = normalizePath(sub);
      if (clean)
        out[id] = clean;
    }
    return out;
  };
  return {
    emptyFolders: strings(src.emptyFolders).map(normalizePath).filter(Boolean),
    assignments: assignmentsOf(src.assignments),
    styles,
    ...normalizeFolderHeight(src.syncedFolderHeight) !== undefined ? { syncedFolderHeight: normalizeFolderHeight(src.syncedFolderHeight) } : {},
    collapsed: strings(src.collapsed).map((v) => v.toLowerCase()),
    includeSubfolderCards: [...new Set(strings(src.includeSubfolderCards).map(pathKey).filter(Boolean))],
    current: typeof src.current === "string" ? normalizePath(src.current) : "",
    favourites: strings(src.favourites),
    showAvatars: typeof src.showAvatars === "boolean" ? src.showAvatars : DEFAULT_PANEL_SETTINGS.showAvatars
  };
}

// src/prefs.ts
var SORT_FIELDS = ["name", "recent", "folder", "most_chats", "random"];
var VIEW_MODES = ["grid", "compact", "list"];
var SEARCH_SCOPES = ["metadata", "name", "all"];
var DEFAULT_PREFS = {
  view: "grid",
  sort: "name",
  direction: "asc",
  columns: 0,
  cardSize: 170,
  showNames: true,
  showTagsOnCard: true,
  showAvatars: true,
  searchScope: "metadata",
  showPath: false,
  perPage: 200,
  folderScale: 1,
  freezeWhileResizing: true
};
var CARD_SIZE_MIN = 72;
var CARD_SIZE_MAX = 220;
var FOLDER_SCALE_MIN = 0.9;
var FOLDER_SCALE_MAX = 3;
function clampScale(value) {
  const n = Number(value);
  if (!Number.isFinite(n))
    return DEFAULT_PREFS.folderScale;
  return Math.round(Math.min(FOLDER_SCALE_MAX, Math.max(FOLDER_SCALE_MIN, n)) * 10) / 10;
}
function sanitizePrefs(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const oneOf = (value, allowed, fallback) => typeof value === "string" && allowed.includes(value) ? value : fallback;
  const num = (value, min, max, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
  };
  return {
    view: oneOf(src.view, VIEW_MODES, DEFAULT_PREFS.view),
    sort: oneOf(src.sort, SORT_FIELDS, DEFAULT_PREFS.sort),
    direction: src.direction === "desc" ? "desc" : "asc",
    columns: num(src.columns, 0, 6, DEFAULT_PREFS.columns),
    cardSize: num(src.cardSize, CARD_SIZE_MIN, CARD_SIZE_MAX, DEFAULT_PREFS.cardSize),
    showNames: typeof src.showNames === "boolean" ? src.showNames : DEFAULT_PREFS.showNames,
    showTagsOnCard: typeof src.showTagsOnCard === "boolean" ? src.showTagsOnCard : DEFAULT_PREFS.showTagsOnCard,
    showAvatars: typeof src.showAvatars === "boolean" ? src.showAvatars : DEFAULT_PREFS.showAvatars,
    searchScope: oneOf(src.searchScope, SEARCH_SCOPES, DEFAULT_PREFS.searchScope),
    showPath: typeof src.showPath === "boolean" ? src.showPath : DEFAULT_PREFS.showPath,
    perPage: num(src.perPage, 24, 500, DEFAULT_PREFS.perPage),
    folderScale: clampScale(src.folderScale),
    freezeWhileResizing: typeof src.freezeWhileResizing === "boolean" ? src.freezeWhileResizing : DEFAULT_PREFS.freezeWhileResizing
  };
}
function foldText(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
function matches(character, filter) {
  if (filter.favouritesOnly && !filter.favourites.has(character.id))
    return false;
  if (filter.folder) {
    const displayedFolder = homeFolder(character.folder);
    const same = pathKey(displayedFolder) === pathKey(filter.folder);
    const inside = !filter.exactFolder && isInside(displayedFolder, filter.folder);
    if (!same && !inside)
      return false;
  }
  if (filter.includeTags.length) {
    const tags = new Set(character.tags.map(foldText));
    if (!filter.includeTags.every((tag) => tags.has(foldText(tag))))
      return false;
  }
  if (filter.excludeTags.length) {
    const tags = new Set(character.tags.map(foldText));
    if (filter.excludeTags.some((tag) => tags.has(foldText(tag))))
      return false;
  }
  const query = foldText(filter.query).trim();
  if (!query)
    return true;
  const words = query.split(/\s+/).filter(Boolean);
  const haystack = filter.scope === "name" ? foldText(character.name) : filter.scope === "metadata" ? foldText(`${character.name} ${character.creator} ${character.folder} ${character.tags.join(" ")}`) : foldText(`${character.name} ${character.creator} ${character.folder} ${character.tags.join(" ")} ${character.id}`);
  return words.every((word) => haystack.includes(word));
}
var collator2 = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
function sortList(items, prefs, seed = 0, activity = new Map) {
  if (prefs.sort === "random") {
    const rank = (id) => {
      let hash = seed | 0;
      for (let i = 0;i < id.length; i++)
        hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
      hash = Math.imul(hash ^ hash >>> 16, 2246822507);
      hash = Math.imul(hash ^ hash >>> 13, 3266489909);
      return (hash ^ hash >>> 16) >>> 0;
    };
    const ranks = new Map(items.map((item) => [item.id, rank(item.id)]));
    return [...items].sort((a, b) => ranks.get(a.id) - ranks.get(b.id) || a.id.localeCompare(b.id));
  }
  const dir = prefs.direction === "desc" ? -1 : 1;
  const sorted = [...items];
  sorted.sort((a, b) => {
    let result = 0;
    if (prefs.sort === "recent")
      result = (activity.get(a.id)?.last ?? 0) - (activity.get(b.id)?.last ?? 0);
    else if (prefs.sort === "folder") {
      result = collator2.compare(normalizePath(a.folder), normalizePath(b.folder)) || collator2.compare(a.name, b.name);
    } else
      result = collator2.compare(a.name, b.name);
    if (result === 0 && prefs.sort !== "name")
      result = collator2.compare(a.name, b.name);
    return result * dir;
  });
  return sorted;
}
function tagIndex(characters) {
  const seen = new Map;
  for (const character of characters) {
    for (const tag of character.tags) {
      const key = foldText(tag);
      if (!key)
        continue;
      const entry = seen.get(key);
      if (entry)
        entry.count += 1;
      else
        seen.set(key, { tag, count: 1 });
    }
  }
  return [...seen.values()].sort((a, b) => b.count - a.count || collator2.compare(a.tag, b.tag));
}
function cycleTag(tag, include, exclude) {
  const key = foldText(tag);
  const isIn = include.some((entry) => foldText(entry) === key);
  const isOut = exclude.some((entry) => foldText(entry) === key);
  if (!isIn && !isOut)
    return { include: [...include, tag], exclude };
  if (isIn) {
    return {
      include: include.filter((entry) => foldText(entry) !== key),
      exclude: [...exclude, tag]
    };
  }
  return {
    include,
    exclude: exclude.filter((entry) => foldText(entry) !== key)
  };
}
function gridTemplate(prefs) {
  if (prefs.columns > 0)
    return `repeat(${prefs.columns}, minmax(0, 1fr))`;
  return `repeat(auto-fill, minmax(${prefs.cardSize}px, 1fr))`;
}

// src/api.ts
var API = "/api/v1";
async function request(path, init = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: "include",
    headers: { "content-type": "application/json", ...init.headers ?? {} },
    ...init
  });
  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`;
    try {
      const body = await response.json();
      if (body?.error)
        detail = body.error;
    } catch {}
    throw new Error(detail);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
function avatarOf(record) {
  const direct = record.avatar_url;
  if (typeof direct === "string" && direct.trim())
    return direct;
  const imageId = record.image_id;
  if (typeof imageId === "string" && imageId.trim())
    return `${API}/images/${imageId}`;
  const id = record.id;
  if (typeof id === "string" && id)
    return `${API}/characters/${id}/avatar`;
  return null;
}
async function listCharacters(signal) {
  const pageSize = 200;
  const out = [];
  for (let page = 0;page < 60; page++) {
    const batch = await request(`/characters?limit=${pageSize}&offset=${out.length}`, signal ? { signal } : {});
    const data = batch?.data ?? [];
    for (const record of data) {
      const id = typeof record.id === "string" ? record.id : "";
      if (!id)
        continue;
      out.push({
        id,
        name: typeof record.name === "string" && record.name.trim() ? record.name : "(unnamed)",
        folder: typeof record.folder === "string" ? record.folder : "",
        tags: Array.isArray(record.tags) ? record.tags.filter((tag) => typeof tag === "string") : [],
        avatar: avatarOf(record),
        creator: typeof record.creator === "string" ? record.creator : "",
        updatedAt: typeof record.updated_at === "number" ? record.updated_at : 0
      });
    }
    if (data.length < pageSize)
      break;
  }
  return out;
}
async function listFolders() {
  try {
    const row = await request("/settings/characterFolders");
    const value = row?.value;
    return Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : [];
  } catch {
    return [];
  }
}
function createFolder(path) {
  return Promise.resolve(String(path ?? "").trim().length > 0);
}
async function setCharacterFolder(id, folder) {
  const clean = String(folder ?? "").trim();
  try {
    await request(`/characters/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify({ folder: clean })
    });
  } catch (error) {
    return { ok: false, reason: String(error?.message ?? error) };
  }
  try {
    const after = await request(`/characters/${encodeURIComponent(id)}`);
    const landed = typeof after?.folder === "string" ? after.folder : null;
    if (landed !== null && landed.trim() !== clean)
      return { ok: false, reason: `the folder stayed "${landed}"` };
    return { ok: true };
  } catch {
    return { ok: true };
  }
}
async function setManyFolders(ids, folder, onProgress) {
  const failed = [];
  let moved = 0;
  for (let i = 0;i < ids.length; i++) {
    const result = await setCharacterFolder(ids[i], folder);
    if (result.ok)
      moved += 1;
    else
      failed.push({ id: ids[i], reason: result.reason ?? "unknown error" });
    onProgress?.(i + 1, ids.length);
  }
  return { ok: failed.length === 0, moved, failed };
}
async function listFavourites() {
  try {
    const row = await request("/settings/favorites");
    return Array.isArray(row?.value) ? row.value.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}
async function setFavourite(id, favourite) {
  const current = await listFavourites();
  const has = current.includes(id);
  if (has === favourite)
    return favourite;
  const next = favourite ? [...current, id] : current.filter((entry) => entry !== id);
  await request("/settings/favorites", { method: "PUT", body: JSON.stringify({ value: next }) });
  return favourite;
}
async function listChatActivity(signal) {
  const activity = new Map;
  const seen = new Set;
  let offset = 0;
  for (let page = 0;page < 1000; page++) {
    const batch = await request(`/chats?limit=200&offset=${offset}`, signal ? { signal } : {});
    const rows = batch?.data ?? [];
    if (!rows.length)
      break;
    let added = 0;
    for (const chat of rows) {
      if (typeof chat.id !== "string" || seen.has(chat.id))
        continue;
      seen.add(chat.id);
      added++;
      const id = chat.character_id;
      if (typeof id !== "string" || !id || chat.metadata?.group)
        continue;
      const previous = activity.get(id) ?? { count: 0, last: 0, name: "" };
      const time = typeof chat.updated_at === "number" && Number.isFinite(chat.updated_at) ? chat.updated_at : 0;
      activity.set(id, {
        count: previous.count + 1,
        last: Math.max(previous.last, time),
        name: time >= previous.last && typeof chat.name === "string" ? chat.name : previous.name
      });
    }
    offset += rows.length;
    if (!added || (typeof batch.total === "number" ? offset >= batch.total : rows.length < (batch.limit ?? 200)))
      break;
  }
  return activity;
}
async function listChats(characterId, signal) {
  try {
    const page = await request(`/chats?characterId=${encodeURIComponent(characterId)}&limit=50`, signal ? { signal } : {});
    return (page?.data ?? []).map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      name: typeof row.name === "string" ? row.name : "",
      updatedAt: typeof row.updated_at === "number" ? row.updated_at : 0
    })).filter((chat) => chat.id).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}
async function openCharacterChat(characterId) {
  let chatId = "";
  try {
    const chats = await listChats(characterId);
    chatId = chats[0]?.id ?? "";
    if (!chatId) {
      const created = await request("/chats", {
        method: "POST",
        body: JSON.stringify({ character_id: characterId })
      });
      chatId = typeof created?.id === "string" ? created.id : "";
    }
  } catch (error) {
    return { ok: false, reason: String(error?.message ?? error) };
  }
  if (!chatId)
    return { ok: false, reason: "the host returned no chat for this character" };
  navigateToChat(chatId);
  return { ok: true };
}
function navigateToChat(chatId) {
  const target = `/chat/${chatId}`;
  if (location.pathname === target)
    return;
  try {
    history.pushState({}, "", target);
    window.dispatchEvent(new PopStateEvent("popstate", { state: {} }));
  } catch {
    location.assign(target);
    return;
  }
  window.setTimeout(() => {
    if (location.pathname !== target)
      location.assign(target);
  }, 1200);
}

// src/panel.ts
function mountPanel(saveSettings, savePrefs, initial, actions) {
  const state = {
    settings: sanitizePanelSettings(initial.settings),
    prefs: sanitizePrefs(initial.prefs),
    characters: [],
    cards: [],
    folders: [],
    favourites: new Set,
    chats: new Map,
    loading: false,
    busy: "",
    error: "",
    notice: "",
    query: "",
    includeTags: [],
    excludeTags: [],
    favouritesOnly: false,
    selection: new Set,
    batch: false,
    folder: "",
    page: 0,
    showSettings: false,
    tagMenuOpen: false
  };
  const root = document.createElement("div");
  root.className = "icm _browser_ncm";
  let disposed = false;
  let shuffleSeed = Math.floor(Math.random() * 4294967296);
  const cardGestures = new Set;
  const timers = [];
  let visibleCache = { key: "", list: [] };
  let frozen = false;
  let frozenWidth = "";
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls)
      node.className = cls;
    if (text !== undefined)
      node.textContent = text;
    return node;
  };
  const button = (label, cls = "icm-btn") => {
    const node = el("button", cls, label);
    node.type = "button";
    return node;
  };
  const icon = (path, size = 14) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    for (const d of path.split("|")) {
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", d);
      svg.appendChild(p);
    }
    return svg;
  };
  const NAME_LIKE = /^[^,<>{}\[\]|]{1,40}$/;
  const ICONS = {
    search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z|M21 21l-4.3-4.3",
    folder: "M3 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
    plus: "M12 5v14|M5 12h14",
    refresh: "M21 12a9 9 0 1 1-3-6.7|M21 3v6h-6",
    grid: "M3 3h7v7H3z|M14 3h7v7h-7z|M3 14h7v7H3z|M14 14h7v7h-7z",
    compact: "M3 3h4v4H3z|M9 3h4v4H9z|M15 3h4v4h-4z|M21 3h0|M3 9h4v4H3z|M9 9h4v4H9z|M15 9h4v4h-4z|M3 15h4v4H3z|M9 15h4v4H9z|M15 15h4v4h-4z",
    list: "M8 6h13|M8 12h13|M8 18h13|M3 6h.01|M3 12h.01|M3 18h.01",
    sort: "M3 6h18|M7 12h10|M11 18h2",
    star: "M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5L2.6 9.8l6.5-.9z",
    gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.4-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 4.6a2 2 0 1 1 4 0 1.7 1.7 0 0 0 1.1 1.6 1.7 1.7 0 0 0 1.9-.4l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.4 1.9V11a2 2 0 1 1 0 4z",
    batch: "M9 11l3 3L22 4|M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
    chevron: "M9 18l6-6-6-6",
    up: "M18 15l-6-6-6 6",
    down: "M6 9l6 6 6-6",
    tag: "M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0l-7.2-7.2A2 2 0 0 1 3 12V5a2 2 0 0 1 2-2h7a2 2 0 0 1 1.4.6l7.2 7.2a2 2 0 0 1 0 2.6z|M7 7h.01",
    trash: "M3 6h18|M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2|M6 6l1 14a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-14",
    pencil: "M12 20h9|M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
    palette: "M12 21a9 9 0 1 1 0-18c5 0 9 3.6 9 8 0 2.5-2 4-4 4h-1a2 2 0 0 0-1 3.7A2 2 0 0 1 12 21z",
    move: "M5 9l-3 3 3 3|M9 5l3-3 3 3|M15 19l-3 3-3-3|M19 9l3 3-3 3|M2 12h20|M12 2v20",
    chat: "M21 11.5a8.4 8.4 0 0 1-9 8.5 9 9 0 0 1-4-1L3 21l1.9-5a8.4 8.4 0 0 1-.9-3.5 8.4 8.4 0 0 1 9-8.5 8.4 8.4 0 0 1 8 7.5z",
    close: "M18 6L6 18|M6 6l12 12"
  };
  let reloadRevision = 0;
  async function reload() {
    if (state.prefs.sort === "random")
      shuffleSeed = shuffleSeed + 2654435769 >>> 0;
    const revision = ++reloadRevision;
    state.loading = true;
    state.error = "";
    paint();
    try {
      const [characters, folders, favourites] = await Promise.all([listCharacters(), listFolders(), listFavourites()]);
      if (disposed || revision !== reloadRevision)
        return;
      visibleCache = { key: "", list: [] };
      state.characters = characters;
      state.cards = materialise(characters);
      state.folders = folders;
      state.favourites = new Set(favourites);
      state.page = 0;
    } catch (error) {
      if (disposed || revision !== reloadRevision)
        return;
      state.error = `Could not read your library: ${String(error?.message ?? error)}`;
    } finally {
      if (!disposed && revision === reloadRevision) {
        state.loading = false;
        paint();
      }
    }
    if (!disposed && revision === reloadRevision)
      refreshChats();
  }
  let chatRevision = 0;
  let chatRequest;
  async function refreshChats() {
    const revision = ++chatRevision;
    chatRequest?.abort();
    const controller = chatRequest = new AbortController;
    try {
      const activity = await listChatActivity(controller.signal);
      if (disposed || revision !== chatRevision)
        return;
      state.chats = activity;
      visibleCache = { key: "", list: [] };
      paint();
    } catch (error) {
      if (!disposed && !controller.signal.aborted)
        console.warn("[native_character_manager] Could not refresh chat activity", error);
    }
  }
  function materialise(characters) {
    const map = state.settings.assignments;
    return characters.map((character) => {
      const base = normalizePath(String(character.folder ?? ""));
      const sub = String(map[character.id] ?? "").trim();
      if (!sub)
        return { ...character, folder: base };
      return { ...character, folder: normalizePath([base, sub].filter(Boolean).join("/")) };
    });
  }
  function assign(ids, sub) {
    const map = { ...state.settings.assignments };
    for (const id of ids) {
      if (sub)
        map[id] = sub;
      else
        delete map[id];
    }
    state.settings.assignments = map;
    saveSettings({ assignments: map });
  }
  function tree() {
    const counts = new Map;
    for (const character of state.cards) {
      const folder = homeFolder(character.folder);
      counts.set(folder, (counts.get(folder) ?? 0) + 1);
    }
    const empty = state.settings.emptyFolders.filter((path) => !counts.has(normalizePath(path)));
    return buildTree(counts, empty);
  }
  function visible() {
    const signature = JSON.stringify([
      state.query,
      state.prefs.searchScope,
      state.folder,
      state.settings.includeSubfolderCards,
      state.includeTags,
      state.excludeTags,
      state.favouritesOnly,
      state.prefs.sort,
      state.prefs.direction,
      shuffleSeed,
      state.characters.length,
      state.chats.size,
      [...state.favourites].length
    ]);
    if (signature === visibleCache.key)
      return visibleCache.list;
    const searching = Boolean(state.query.trim());
    const filter = {
      query: state.query,
      scope: state.prefs.searchScope,
      folder: searching ? "" : state.folder === null ? "" : state.folder,
      exactFolder: !state.settings.includeSubfolderCards.includes(pathKey(state.folder ?? "")),
      includeTags: state.includeTags,
      excludeTags: state.excludeTags,
      favouritesOnly: state.favouritesOnly,
      favourites: state.favourites
    };
    const list = state.cards.filter((character) => matches(character, filter));
    const sorted = orderCharacters(list);
    visibleCache = { key: signature, list: sorted };
    return sorted;
  }
  function orderCharacters(list) {
    if (state.prefs.sort === "most_chats") {
      const dir = state.prefs.direction === "desc" ? -1 : 1;
      return [...list].sort((a, b) => {
        const diff = (state.chats.get(a.id)?.count ?? 0) - (state.chats.get(b.id)?.count ?? 0);
        return diff !== 0 ? diff * dir : a.name.localeCompare(b.name);
      });
    }
    return sortList(list, { sort: state.prefs.sort, direction: state.prefs.direction }, shuffleSeed, state.chats);
  }
  function changeSort(sort) {
    if (sort === "random")
      shuffleSeed = shuffleSeed + 2654435769 >>> 0;
    state.prefs = { ...state.prefs, sort, direction: sort === "recent" ? "desc" : state.prefs.direction };
    state.page = 0;
    savePrefs({ sort, direction: state.prefs.direction });
    paint();
  }
  function paint() {
    if (disposed)
      return;
    for (const cleanup of cardGestures)
      cleanup();
    cardGestures.clear();
    const focused = document.activeElement;
    const focusKey = focused instanceof HTMLElement ? focused.dataset.icmFocus : undefined;
    const caret = focused instanceof HTMLInputElement ? focused.selectionStart : null;
    root.textContent = "";
    if (state.showSettings) {
      paintSettings();
      return;
    }
    paintToolbar();
    paintFolderBar();
    if (state.loading) {
      root.appendChild(el("div", "icm-empty", "Reading your library…"));
      return;
    }
    if (state.error)
      root.appendChild(el("div", "icm-err icm-pad", state.error));
    paintBody();
    paintBatchBar();
    if (focusKey) {
      const node = root.querySelector(`[data-icm-focus="${focusKey}"]`);
      node?.focus();
      if (node instanceof HTMLInputElement && caret !== null)
        node.setSelectionRange(caret, caret);
    }
  }
  function applyCardSize() {
    const grid = root.querySelector(".icm-grid");
    if (!grid)
      return;
    grid.style.gridTemplateColumns = gridTemplate(state.prefs);
    grid.style.setProperty("--icm-card", `${state.prefs.cardSize}px`);
  }
  function renderLimit() {
    const base = 160;
    const scale = Math.round(3200 / Math.max(1, state.prefs.cardSize));
    return Math.min(state.prefs.perPage, Math.max(48, Math.min(base, scale)));
  }
  function paintToolbar() {
    const bar = el("div", "icm-toolbar");
    const searchWrap = el("div", "icm-searchwrap");
    searchWrap.appendChild(icon(ICONS.search, 14));
    const search = el("input", "icm-search");
    search.type = "search";
    search.placeholder = "Search characters…";
    search.value = state.query;
    search.dataset.icmFocus = "search";
    search.addEventListener("input", () => {
      state.query = search.value;
      if (state.query.trim())
        state.folder = null;
      else if (state.folder === null)
        state.folder = "";
      state.page = 0;
      paint();
    });
    searchWrap.appendChild(search);
    if (state.query) {
      const clear = button("", "icm-iconbtn");
      clear.appendChild(icon(ICONS.close, 12));
      clear.title = "Clear search";
      clear.addEventListener("click", () => {
        state.query = "";
        state.folder = "";
        paint();
      });
      searchWrap.appendChild(clear);
    }
    bar.appendChild(searchWrap);
    const add = button("", "icm-iconbtn");
    add.appendChild(icon(ICONS.plus, 15));
    add.title = "New folder — a / nests it";
    add.addEventListener("click", () => void newFolder());
    bar.appendChild(add);
    const refresh = button("", "icm-iconbtn");
    refresh.appendChild(icon(ICONS.refresh, 14));
    refresh.title = "Reload the library";
    refresh.addEventListener("click", () => void reload());
    bar.appendChild(refresh);
    root.appendChild(bar);
    const tools = el("div", "icm-tools");
    const scope = el("select", "icm-select icm-scope");
    for (const [value, label] of [
      ["metadata", "Names, creators & tags"],
      ["name", "Names only"],
      ["all", "Everything"]
    ]) {
      const option = el("option");
      option.value = value;
      option.textContent = label;
      scope.appendChild(option);
    }
    scope.value = state.prefs.searchScope;
    scope.title = "What the search looks at";
    scope.addEventListener("change", () => {
      state.prefs = { ...state.prefs, searchScope: scope.value };
      savePrefs({ searchScope: state.prefs.searchScope });
      paint();
    });
    tools.appendChild(scope);
    const views = [
      ["grid", "Grid", ICONS.grid],
      ["compact", "Small tiles", ICONS.compact],
      ["list", "List", ICONS.list]
    ];
    const viewGroup = el("div", "icm-seg");
    for (const [mode, title, glyph] of views) {
      const node = button("", `icm-segbtn${state.prefs.view === mode ? " on" : ""}`);
      node.appendChild(icon(glyph, 14));
      node.title = title;
      node.addEventListener("click", () => {
        state.prefs = { ...state.prefs, view: mode };
        savePrefs({ view: mode });
        paint();
      });
      viewGroup.appendChild(node);
    }
    tools.appendChild(viewGroup);
    const direction = button("", "icm-iconbtn");
    direction.appendChild(icon(state.prefs.sort === "random" ? ICONS.refresh : state.prefs.direction === "asc" ? ICONS.up : ICONS.down, 14));
    direction.title = state.prefs.sort === "random" ? "Shuffle again" : state.prefs.direction === "asc" ? "Ascending" : "Descending";
    direction.addEventListener("click", () => {
      if (state.prefs.sort === "random") {
        shuffleSeed = shuffleSeed + 2654435769 >>> 0;
        state.page = 0;
        paint();
        return;
      }
      state.prefs = { ...state.prefs, direction: state.prefs.direction === "asc" ? "desc" : "asc" };
      savePrefs({ direction: state.prefs.direction });
      paint();
    });
    tools.appendChild(direction);
    const sort = el("select", "icm-select");
    for (const [value, label] of [
      ["name", "Name"],
      ["recent", "Recent"],
      ["folder", "Folder"],
      ["most_chats", "Most chats"],
      ["random", "Random"]
    ]) {
      const option = el("option");
      option.value = value;
      option.textContent = label;
      sort.appendChild(option);
    }
    sort.value = state.prefs.sort;
    sort.title = "Sort by";
    sort.setAttribute("aria-label", "Sort by");
    sort.addEventListener("change", () => {
      changeSort(sort.value);
    });
    tools.appendChild(sort);
    const tagBtn = button("", `icm-iconbtn${state.includeTags.length || state.excludeTags.length ? " on" : ""}`);
    tagBtn.appendChild(icon(ICONS.tag, 14));
    tagBtn.title = "Filter by tag";
    tagBtn.addEventListener("click", () => {
      state.tagMenuOpen = !state.tagMenuOpen;
      paint();
    });
    tagBtn.hidden = true;
    tagBtn.tabIndex = -1;
    tagBtn.setAttribute("aria-hidden", "true");
    tagBtn.style.setProperty("display", "none", "important");
    root.appendChild(tagBtn);
    const batchBtn = button("", `icm-iconbtn${state.batch ? " on" : ""}`);
    batchBtn.appendChild(icon(ICONS.batch, 14));
    batchBtn.title = state.batch ? "Leave batch select" : "Batch select";
    batchBtn.addEventListener("click", () => {
      state.batch = !state.batch;
      if (!state.batch)
        state.selection.clear();
      paint();
    });
    tools.appendChild(batchBtn);
    const gear = button("", "icm-iconbtn");
    gear.appendChild(icon(ICONS.gear, 14));
    gear.title = "Panel settings";
    gear.addEventListener("click", () => {
      state.showSettings = true;
      paint();
    });
    tools.appendChild(gear);
    root.appendChild(tools);
    if (state.tagMenuOpen)
      paintTagMenu();
    if (state.includeTags.length || state.excludeTags.length) {
      const chips = el("div", "icm-chips icm-pad");
      for (const tag of state.includeTags)
        chips.appendChild(tagChip(tag, "in"));
      for (const tag of state.excludeTags)
        chips.appendChild(tagChip(tag, "out"));
      const clear = button("Clear", "icm-chipbtn");
      clear.addEventListener("click", () => {
        state.includeTags = [];
        state.excludeTags = [];
        paint();
      });
      chips.appendChild(clear);
      root.appendChild(chips);
    }
  }
  function tagChip(tag, kind) {
    const chip = el("button", `icm-chip ${kind === "in" ? "icm-chip-in" : "icm-chip-out"}`);
    chip.append(el("span", undefined, tag), el("span", "icm-chipx", kind === "in" ? "✓" : "⊘"));
    chip.title = kind === "in" ? "Required — click to exclude" : "Excluded — click to clear";
    chip.addEventListener("click", () => {
      const next = cycleTag(tag, state.includeTags, state.excludeTags);
      state.includeTags = next.include;
      state.excludeTags = next.exclude;
      paint();
    });
    return chip;
  }
  function paintTagMenu() {
    const menu = el("div", "icm-tagmenu");
    const tags = tagIndex(state.cards);
    if (!tags.length) {
      menu.appendChild(el("div", "icm-hint", "No tags in your library."));
      root.appendChild(menu);
      return;
    }
    const scroll = el("div", "icm-tagscroll");
    for (const { tag, count } of tags) {
      const isIn = state.includeTags.some((entry) => foldText(entry) === foldText(tag));
      const isOut = state.excludeTags.some((entry) => foldText(entry) === foldText(tag));
      const row = button("", `icm-tagrow${isIn ? " in" : ""}${isOut ? " out" : ""}`);
      row.append(el("span", "icm-tagname", tag), el("span", "icm-count", String(count)));
      row.addEventListener("click", () => {
        const next = cycleTag(tag, state.includeTags, state.excludeTags);
        state.includeTags = next.include;
        state.excludeTags = next.exclude;
        paint();
      });
      scroll.appendChild(row);
    }
    menu.appendChild(scroll);
    root.appendChild(menu);
  }
  function paintFolderBar() {
    const nodes = tree();
    const here = state.folder;
    const crumbs = el("div", "icm-crumbs icm-pad");
    const all = button("All", "icm-crumb");
    if (here === "" && !state.query)
      all.classList.add("icm-cur");
    all.addEventListener("click", () => {
      state.folder = "";
      state.query = "";
      state.page = 0;
      paint();
    });
    crumbs.appendChild(all);
    if (here) {
      for (const node of trailFor(nodes, here)) {
        crumbs.appendChild(icon(ICONS.chevron, 10));
        const link = button(node.name, "icm-crumb");
        if (pathKey(node.path) === pathKey(here))
          link.classList.add("icm-cur");
        link.addEventListener("click", () => {
          state.folder = node.path;
          state.page = 0;
          paint();
        });
        crumbs.appendChild(link);
      }
    }
    if (state.query) {
      crumbs.appendChild(el("span", "icm-crumbnote", `· ${place()}`));
    }
    if (!state.query && here !== null) {
      const actions = el("span", "icm-breadcrumb-actions");
      const trail = here ? trailFor(nodes, here) : [];
      if (here && trail.at(-1)?.children.length) {
        const included = state.settings.includeSubfolderCards.includes(pathKey(here));
        const toggle = button("", `icm-iconbtn icm-subfolder-toggle${included ? " on" : ""}`);
        toggle.title = included ? "Hide subfolder cards" : "Include subfolder cards";
        toggle.setAttribute("aria-label", "Include subfolder cards");
        toggle.setAttribute("aria-pressed", String(included));
        toggle.appendChild(icon("M4 3h6v6H4z|M14 15h6v6h-6z|M7 9v9h7", 13));
        toggle.addEventListener("click", () => {
          const key = pathKey(here);
          const selected = state.settings.includeSubfolderCards.filter((entry) => entry !== key);
          state.settings.includeSubfolderCards = included ? selected : [...selected, key];
          saveSettings({ includeSubfolderCards: state.settings.includeSubfolderCards });
          state.page = 0;
          paintKeepingScroll();
        });
        actions.appendChild(toggle);
      }
      const add = button("", "icm-iconbtn icm-breadcrumb-add");
      add.title = here ? "New folder inside this one" : "New folder";
      add.setAttribute("aria-label", add.title);
      add.appendChild(icon(ICONS.plus, 14));
      add.addEventListener("click", () => void newFolder());
      actions.appendChild(add);
      crumbs.appendChild(actions);
    }
    root.appendChild(crumbs);
  }
  function place() {
    if (state.query)
      return `results for "${state.query}"`;
    const level = state.folder ? trailFor(tree(), state.folder).map((n) => n.name).join(" / ") : "All folders";
    return level;
  }
  function paintBody() {
    const nodes = tree();
    const here = state.folder;
    const trail = here ? trailFor(nodes, here) : [];
    const children = here === null ? [] : trail.length ? trail[trail.length - 1].children : nodes;
    if (!state.query) {
      const list = el("div", "icm-folderlist icm-pad");
      const bannerCharacters = children.length ? orderCharacters(state.cards) : [];
      for (const node of children)
        list.appendChild(folderRow(node, bannerCharacters));
      root.appendChild(list);
    }
    const browsingRoot = !state.query && !here && children.length > 0;
    const list = browsingRoot ? [] : visible();
    if (!list.length) {
      if (!browsingRoot) {
        root.appendChild(el("div", "icm-empty", state.query ? "Nothing matches those filters." : "No characters in this folder yet."));
      }
      if (state.notice)
        root.appendChild(el("div", "icm-hint icm-pad", state.notice));
      return;
    }
    const pageSize = Math.min(state.prefs.perPage, renderLimit());
    const windowed = list.length > pageSize;
    const start = windowed ? state.page * pageSize : 0;
    const slice = list.slice(start, start + pageSize);
    root.appendChild(state.prefs.view === "list" ? listView(slice) : gridView(slice));
    if (windowed)
      root.appendChild(pager(list.length, pageSize));
  }
  function defaultFolderIcon() {
    const mark = icon(ICONS.folder, 14);
    mark.classList.add("icm-default-folder-icon");
    return mark;
  }
  function applyFolderColour(container, colour) {
    for (const node of container.querySelectorAll(".icm-fname,.icm-fpreviewname,.icm-count,.icm-default-folder-icon,.icm-default-folder-icon *")) {
      for (const property of ["color", "-webkit-text-fill-color"]) {
        if (colour)
          node.style.setProperty(property, colour, "important");
        else
          node.style.removeProperty(property);
      }
      if (node instanceof SVGElement) {
        if (colour)
          node.style.setProperty("stroke", colour, "important");
        else
          node.style.removeProperty("stroke");
      }
    }
  }
  function applyFolderHeight(node, height) {
    for (const property of ["height", "min-height", "max-height"]) {
      if (height !== undefined)
        node.style.setProperty(property, `${height}px`, "important");
      else
        node.style.removeProperty(property);
    }
    if (height !== undefined) {
      node.style.setProperty("box-sizing", "border-box", "important");
      node.style.setProperty("overflow", "hidden", "important");
    } else {
      node.style.removeProperty("box-sizing");
      node.style.removeProperty("overflow");
    }
  }
  function folderRow(node, bannerCharacters) {
    const style = styleOf(state.settings.styles, node.path);
    const row = el("div", "icm-frow");
    row.dataset.icmFolderPath = node.path;
    row.style.setProperty("--icm-icon-size", `${folderIconSize(style.iconSize, state.prefs.folderScale)}px`);
    row.style.paddingLeft = `${Math.max(0, node.depth - 1) * 10}px`;
    const scale = clampScale(state.prefs.folderScale);
    row.style.setProperty("--icm-fs", String(scale));
    applyFolderHeight(row, effectiveFolderHeight(style, state.settings.syncedFolderHeight));
    const open = button("", "icm-fopen");
    if (style.iconImage) {
      const mark = el("img", "icm-ficon");
      mark.src = style.iconImage;
      mark.alt = "";
      mark.loading = "lazy";
      mark.addEventListener("error", () => {
        mark.replaceWith(defaultFolderIcon());
        applyFolderColour(row, style.color || "");
      });
      open.appendChild(mark);
    } else if (style.icon) {
      open.appendChild(el("span", "icm-fcustomicon", style.icon));
    } else {
      open.appendChild(defaultFolderIcon());
    }
    const name = el("span", "icm-fname", node.name);
    const bannerImage = folderBannerImage(style, node.path, bannerCharacters);
    const face = bannerImage ? imageFace({ ...style, image: bannerImage }) : null;
    if (face)
      row.appendChild(face);
    open.append(name, el("span", "icm-count", String(node.total)));
    open.addEventListener("click", () => {
      state.folder = node.path;
      state.query = "";
      state.page = 0;
      paint();
    });
    row.appendChild(open);
    applyFolderColour(row, style.color || "");
    const actions = el("div", "icm-facts");
    const add = button("", "icm-mini");
    add.appendChild(icon(ICONS.palette, 13));
    add.title = "Icon and colour";
    add.addEventListener("click", (event) => {
      event.stopPropagation();
      editFolderStyle(node.path);
    });
    const rename = button("", "icm-mini");
    rename.appendChild(icon(ICONS.pencil, 13));
    rename.title = "Rename or move this branch";
    rename.addEventListener("click", (event) => {
      event.stopPropagation();
      renameFolder(node.path);
    });
    const del = button("", "icm-mini icm-danger");
    del.appendChild(icon(ICONS.trash, 13));
    del.title = "Delete this folder";
    del.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteFolder(node.path);
    });
    actions.append(add, rename, del);
    row.appendChild(actions);
    row.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      showFolderMenu(node.path, event.clientX, event.clientY);
    });
    return row;
  }
  function gridView(characters) {
    const grid = el("div", "icm-grid");
    grid.setAttribute("data-virtual-grid", "");
    grid.style.gridTemplateColumns = gridTemplate(state.prefs);
    grid.style.setProperty("--icm-card", `${state.prefs.cardSize}px`);
    for (const character of characters)
      grid.appendChild(card(character));
    return grid;
  }
  function listView(characters) {
    const list = el("div", "icm-list");
    for (const character of characters) {
      const row = el("div", "icm-lrow _row_ncm");
      row.setAttribute("role", "button");
      row.dataset.icmId = character.id;
      if (state.selection.has(character.id))
        row.classList.add("icm-sel");
      if (state.prefs.showAvatars) {
        const thumb = el("div", "icm-lthumb _avatar_ncm");
        if (character.avatar) {
          const img = el("img");
          img.loading = "lazy";
          img.src = character.avatar;
          img.alt = "";
          img.addEventListener("error", () => img.remove());
          thumb.appendChild(img);
        }
        row.appendChild(thumb);
      }
      const body = el("div", "icm-lbody _info_ncm");
      body.appendChild(el("div", "icm-lname _name_ncm", character.name));
      const byline = el("div", "ncm-creator _creator_ncm", character.creator || "");
      const meta = el("div", "icm-lmeta");
      const info = state.chats.get(character.id);
      if (character.folder)
        meta.appendChild(el("span", "icm-pill", character.folder));
      if (info?.count)
        meta.appendChild(el("span", "icm-lsub", `${info.count} chat${info.count === 1 ? "" : "s"}`));
      else if (state.prefs.showPath)
        meta.appendChild(el("span", "icm-lsub", character.folder || "no folder"));
      if (meta.childElementCount)
        byline.appendChild(meta);
      body.appendChild(byline);
      row.appendChild(body);
      row.addEventListener("click", (event) => {
        if (event.target instanceof Element && event.target.closest(".stp-card-tags"))
          return;
        if (state.batch || event.ctrlKey || event.metaKey || event.shiftKey)
          toggleSelect(character.id);
        else
          openChat(character);
      });
      bindCardTouch(row, character);
      row.appendChild(editButton(character));
      row.appendChild(favStar(character, state.favourites.has(character.id)));
      row.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        showCardMenu(character, event.clientX, event.clientY);
      });
      list.appendChild(row);
    }
    return list;
  }
  function card(character) {
    const node = el("div", `icm-card _card_ncm icm-view-${state.prefs.view}`);
    node.setAttribute("role", "button");
    node.dataset.icmId = character.id;
    if (state.selection.has(character.id))
      node.classList.add("icm-sel");
    const info = state.chats.get(character.id);
    const thumb = el("div", "icm-thumb _imageWrap_ncm");
    if (state.prefs.showAvatars && character.avatar) {
      const img = el("img");
      img.loading = "lazy";
      img.src = character.avatar;
      img.alt = character.name;
      img.addEventListener("error", () => img.remove());
      thumb.appendChild(img);
    } else {
      thumb.appendChild(el("span", "icm-initial", character.name.slice(0, 1).toUpperCase()));
    }
    thumb.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest(".stp-card-tags"))
        return;
      if (state.batch || event.ctrlKey || event.metaKey || event.shiftKey)
        toggleSelect(character.id);
      else
        openChat(character);
    });
    thumb.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      showCardMenu(character, event.clientX, event.clientY);
    });
    node.appendChild(thumb);
    const tools = el("span", "icm-ctools");
    const pick = button("", "icm-mini");
    pick.appendChild(icon(ICONS.move, 13));
    pick.title = "Move to a folder";
    pick.addEventListener("click", (event) => {
      event.stopPropagation();
      moveCharacters([character.id]);
    });
    tools.append(pick);
    thumb.appendChild(editButton(character));
    thumb.appendChild(tools);
    if (state.batch || state.selection.has(character.id))
      node.appendChild(el("span", "icm-tick", state.selection.has(character.id) ? "✓" : ""));
    if (state.favourites.has(character.id))
      thumb.appendChild(favStar(character, true));
    else if (!state.batch) {
      const star = favStar(character, false);
      star.classList.add("icm-star-soft");
      thumb.appendChild(star);
    }
    const cardInfo = el("div", "ncm-card-info _info_ncm");
    if (state.prefs.showNames)
      cardInfo.appendChild(el("div", "icm-cname _name_ncm", character.name));
    if (character.creator)
      cardInfo.appendChild(el("div", "ncm-creator _creator_ncm", character.creator));
    node.appendChild(cardInfo);
    bindCardTouch(node, character);
    if (state.prefs.showTagsOnCard || state.prefs.showPath) {
      const meta = el("div", "icm-cmeta");
      if (state.prefs.showPath && character.folder)
        meta.appendChild(el("span", "icm-pill", character.folder));
      else if (state.prefs.showTagsOnCard)
        for (const tag of character.tags.slice(0, 2))
          meta.appendChild(el("span", "icm-pill", tag));
      if (info?.count && state.prefs.view === "grid")
        meta.appendChild(el("span", "icm-lsub", `${info.count}\uD83D\uDCAC`));
      node.appendChild(meta);
    }
    return node;
  }
  function bindCardTouch(node, character) {
    cardGestures.add(bindMobileCard(node, () => {
      if (state.batch)
        toggleSelect(character.id);
      else
        openChat(character);
    }, () => {
      if (state.batch)
        return;
      node.classList.add("icm-notes-open");
    }));
  }
  async function editCharacter(character) {
    try {
      await actions.openEditor(character.id);
    } catch (error) {
      state.error = `Could not open the character editor: ${String(error?.message ?? error)}`;
      paint();
    }
  }
  function editButton(character) {
    const edit = button("", "icm-mini ncm-edit _editBtn_ncm");
    edit.title = "Edit character";
    edit.setAttribute("aria-label", `Edit ${character.name}`);
    edit.appendChild(icon(ICONS.pencil, 13));
    edit.addEventListener("click", (event) => {
      event.stopPropagation();
      editCharacter(character);
    });
    return edit;
  }
  function favStar(character, on) {
    const star = button("", `icm-star _favBtn_ncm${on ? " on" : ""}`);
    star.appendChild(icon(ICONS.star, 13));
    star.title = on ? "Remove from favourites" : "Add to favourites";
    star.addEventListener("click", async (event) => {
      event.stopPropagation();
      const next = !state.favourites.has(character.id);
      if (next)
        state.favourites.add(character.id);
      else
        state.favourites.delete(character.id);
      paint();
      try {
        await setFavourite(character.id, next);
      } catch (error) {
        state.error = `Favourite not saved: ${String(error?.message ?? error)}`;
        paint();
      }
    });
    return star;
  }
  function pager(total, pageSize = state.prefs.perPage) {
    const bar = el("div", "icm-pager");
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const prev = button("‹", "icm-btn");
    prev.disabled = state.page === 0;
    prev.addEventListener("click", () => {
      state.page = Math.max(0, state.page - 1);
      paint();
    });
    const next = button("›", "icm-btn");
    next.disabled = state.page >= pages - 1;
    next.addEventListener("click", () => {
      state.page = Math.min(pages - 1, state.page + 1);
      paint();
    });
    bar.append(prev, el("span", "icm-hint", `${state.page + 1} / ${pages} · ${total} total`), next);
    return bar;
  }
  function paintBatchBar() {
    if (!state.batch)
      return;
    const bar = el("div", "icm-batchbar");
    const count = state.selection.size;
    bar.appendChild(el("span", "icm-batchcount", count ? `${count} selected` : "Tap characters to select"));
    const all = button("Select all", "icm-btn");
    all.addEventListener("click", () => {
      for (const character of visible())
        state.selection.add(character.id);
      applySelectionToDom();
    });
    bar.appendChild(all);
    const none = button("Clear", "icm-btn");
    none.dataset.icmClear = "1";
    none.disabled = !count;
    none.addEventListener("click", () => {
      state.selection.clear();
      applySelectionToDom();
    });
    bar.appendChild(none);
    const move = button("Move…", "icm-btn icm-primary");
    move.dataset.icmMove = "1";
    move.disabled = !count;
    move.addEventListener("click", () => moveCharacters([...state.selection]));
    bar.appendChild(move);
    const done = button("Done", "icm-btn");
    done.addEventListener("click", () => {
      state.batch = false;
      state.selection.clear();
      paint();
    });
    bar.appendChild(done);
    root.appendChild(bar);
  }
  const SCROLLERS = ".icm-grid, .icm-list, .icm-folderlist, .icm-settings";
  function paintKeepingScroll() {
    const before = new Map;
    for (const node of root.querySelectorAll(SCROLLERS))
      before.set(node, node.scrollTop);
    paint();
    const restore = () => {
      for (const node of root.querySelectorAll(SCROLLERS)) {
        const was = before.get(node);
        if (was)
          node.scrollTop = was;
      }
    };
    requestAnimationFrame(() => {
      restore();
      requestAnimationFrame(restore);
    });
  }
  function applySelectionToDom() {
    for (const node of root.querySelectorAll(".icm-card, .icm-lrow")) {
      const id = node.dataset.icmId;
      if (!id)
        continue;
      const on = state.selection.has(id);
      node.classList.toggle("icm-sel", on);
      const tick = node.querySelector(".icm-tick");
      if (tick)
        tick.textContent = on ? "V" : "";
    }
    const count = state.selection.size;
    const label = root.querySelector(".icm-batchcount");
    if (label)
      label.textContent = count ? `${count} selected` : "Tap characters to select";
    const clear = root.querySelector("[data-icm-clear]");
    if (clear)
      clear.disabled = !count;
    const move = root.querySelector("[data-icm-move]");
    if (move)
      move.disabled = !count;
  }
  function toggleSelect(id) {
    if (state.selection.has(id))
      state.selection.delete(id);
    else
      state.selection.add(id);
    applySelectionToDom();
  }
  function askText(options) {
    return new Promise((resolve) => {
      const back = el("div", "icm-modalback");
      const box = el("div", "icm-modal icm-modal-sm");
      box.appendChild(el("div", "icm-mtitle", options.title));
      if (options.hint)
        box.appendChild(el("div", "icm-hint", options.hint));
      const input = el("input", "icm-search");
      input.value = options.value ?? "";
      input.placeholder = options.placeholder ?? "";
      box.appendChild(input);
      let tick = null;
      if (options.checkbox) {
        const label = el("label", "icm-mcheck");
        tick = el("input");
        tick.type = "checkbox";
        tick.checked = options.checkboxOn ?? true;
        label.append(tick, el("span", undefined, options.checkbox));
        box.appendChild(label);
      }
      if (options.suggestions?.length) {
        const row = el("div", "icm-suggest");
        for (const suggestion of options.suggestions.slice(0, 12)) {
          const leaf = suggestion.split("/").filter(Boolean).pop() ?? suggestion;
          const chip = button(leaf, "icm-chip");
          chip.title = suggestion;
          chip.addEventListener("click", () => {
            input.value = suggestion;
            input.focus();
          });
          row.appendChild(chip);
        }
        box.appendChild(row);
      }
      const foot = el("div", "icm-mfoot");
      const ok = button(options.confirm ?? "Create", "icm-btn icm-primary");
      const done = (value) => {
        back.remove();
        resolve(value === null ? null : { value, checked: tick ? tick.checked : false });
      };
      ok.addEventListener("click", () => done(input.value));
      foot.appendChild(ok);
      const cancel = button("Cancel", "icm-btn");
      cancel.addEventListener("click", () => done(null));
      foot.appendChild(cancel);
      box.appendChild(foot);
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          done(input.value);
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          done(null);
        }
      });
      back.appendChild(box);
      back.addEventListener("click", (event) => {
        if (event.target === back)
          done(null);
      });
      document.body.appendChild(back);
      input.focus();
      input.select();
    });
  }
  function askConfirm(message, confirmLabel = "Delete", danger = true) {
    return new Promise((resolve) => {
      const back = el("div", "icm-modalback");
      const box = el("div", "icm-modal icm-modal-sm");
      const text = el("div", "icm-mtext", message);
      box.appendChild(text);
      const foot = el("div", "icm-mfoot");
      const ok = button(confirmLabel, `icm-btn ${danger ? "icm-danger-solid" : "icm-primary"}`);
      const done = (value) => {
        back.remove();
        resolve(value);
      };
      ok.addEventListener("click", () => done(true));
      foot.appendChild(ok);
      const cancel = button("Cancel", "icm-btn");
      cancel.addEventListener("click", () => done(false));
      foot.appendChild(cancel);
      box.appendChild(foot);
      back.appendChild(box);
      back.addEventListener("click", (event) => {
        if (event.target === back)
          done(false);
      });
      const onKey = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          document.removeEventListener("keydown", onKey, true);
          done(false);
        }
      };
      document.addEventListener("keydown", onKey, true);
      document.body.appendChild(back);
      ok.focus();
    });
  }
  function closeMenus() {
    for (const node of document.querySelectorAll(".icm-menu"))
      node.remove();
  }
  function menu(items, x, y) {
    closeMenus();
    const box = el("div", "icm-menu");
    for (const item of items) {
      const row = button("", `icm-menuitem${item.danger ? " icm-danger" : ""}`);
      if (item.icon)
        row.appendChild(icon(item.icon, 13));
      row.appendChild(el("span", undefined, item.label));
      row.addEventListener("click", () => {
        box.remove();
        item.run();
      });
      box.appendChild(row);
    }
    document.body.appendChild(box);
    const rect = box.getBoundingClientRect();
    box.style.left = `${Math.min(x, window.innerWidth - rect.width - 8)}px`;
    box.style.top = `${Math.min(y, window.innerHeight - rect.height - 8)}px`;
    const dismiss = (event) => {
      if (!box.contains(event.target)) {
        box.remove();
        document.removeEventListener("mousedown", dismiss, true);
      }
    };
    setTimeout(() => document.addEventListener("mousedown", dismiss, true), 0);
  }
  function showCardMenu(character, x, y) {
    menu([
      { label: "Edit character", icon: ICONS.pencil, run: () => void editCharacter(character) },
      { label: "Open chat", icon: ICONS.chat, run: () => void openChat(character) },
      { label: "Move to folder…", icon: ICONS.move, run: () => moveCharacters([character.id]) },
      {
        label: state.favourites.has(character.id) ? "Remove from favourites" : "Add to favourites",
        icon: ICONS.star,
        run: () => {
          const next = !state.favourites.has(character.id);
          if (next)
            state.favourites.add(character.id);
          else
            state.favourites.delete(character.id);
          paint();
          setFavourite(character.id, next);
        }
      },
      {
        label: state.selection.has(character.id) ? "Deselect" : "Select",
        icon: ICONS.batch,
        run: () => {
          if (!state.batch)
            state.batch = true;
          toggleSelect(character.id);
        }
      }
    ], x, y);
  }
  function showFolderMenu(path, x, y) {
    menu([
      { label: "Open", icon: ICONS.folder, run: () => {
        state.folder = path;
        paint();
      } },
      {
        label: "Select characters in here",
        icon: ICONS.batch,
        run: () => {
          state.batch = true;
          state.folder = path;
          for (const character of state.cards) {
            if (pathKey(character.folder) === pathKey(path) || isInside(character.folder, path)) {
              state.selection.add(character.id);
            }
          }
          paint();
        }
      },
      { label: "Icon and colour…", icon: ICONS.palette, run: () => void editFolderStyle(path) },
      { label: "Rename or move…", icon: ICONS.pencil, run: () => void renameFolder(path) },
      { label: "Delete folder", icon: ICONS.trash, danger: true, run: () => void deleteFolder(path) }
    ], x, y);
  }
  function paintSettings() {
    const head = el("div", "icm-settingshead");
    const back = button("", "icm-iconbtn");
    back.appendChild(icon(ICONS.chevron, 14));
    back.style.transform = "rotate(180deg)";
    back.title = "Back";
    back.addEventListener("click", () => {
      state.showSettings = false;
      paint();
    });
    head.append(back, el("b", undefined, "Panel settings"));
    const saveAll = button("Save settings", "icm-btn icm-primary");
    saveAll.style.marginLeft = "auto";
    saveAll.addEventListener("click", async () => {
      saveSettings({ ...state.settings });
      savePrefs({ ...state.prefs });
      saveAll.disabled = true;
      saveAll.textContent = "Saving…";
      try {
        await actions.persistSettings();
        saveAll.textContent = "Saved";
      } catch {
        saveAll.textContent = "Retry save";
      } finally {
        saveAll.disabled = false;
      }
    });
    head.appendChild(saveAll);
    root.appendChild(head);
    const body = el("div", "icm-settings");
    const group = (title, ...rows) => {
      const box = el("div", "icm-setgroup");
      box.appendChild(el("div", "icm-setlabel", title));
      for (const row of rows)
        box.appendChild(row);
      body.appendChild(box);
    };
    const toggle = (label, hint, checked, commit) => {
      const row = el("label", "icm-setrow");
      const text = el("div", "icm-settext");
      text.append(el("span", undefined, label), el("span", "icm-hint", hint));
      row.appendChild(text);
      const box = el("input");
      box.type = "checkbox";
      box.checked = checked;
      box.addEventListener("change", () => commit(box.checked));
      row.appendChild(box);
      return row;
    };
    const choice = (label, hint, value, options, commit) => {
      const row = el("label", "icm-setrow");
      const text = el("div", "icm-settext");
      text.append(el("span", undefined, label), el("span", "icm-hint", hint));
      row.appendChild(text);
      const select = el("select", "icm-select");
      for (const [optionValue, optionLabel] of options) {
        const option = el("option");
        option.value = optionValue;
        option.textContent = optionLabel;
        select.appendChild(option);
      }
      select.value = value;
      select.addEventListener("change", () => commit(select.value));
      row.appendChild(select);
      return row;
    };
    group("Layout", choice("View", "Grid, small tiles or a list", state.prefs.view, [
      ["grid", "Grid"],
      ["compact", "Small tiles"],
      ["list", "List"]
    ], (value) => {
      state.prefs = { ...state.prefs, view: value };
      savePrefs({ view: value });
      paint();
    }), choice("Columns", "Fixed count, or Auto to fill the width", String(state.prefs.columns), [
      ["0", "Auto (fill)"],
      ["2", "2"],
      ["3", "3"],
      ["4", "4"],
      ["5", "5"],
      ["6", "6"]
    ], (value) => {
      state.prefs = { ...state.prefs, columns: Number(value) };
      savePrefs({ columns: state.prefs.columns });
      paint();
    }), choice("Per page", "Characters per page", String(state.prefs.perPage), [
      ["50", "50"],
      ["100", "100"],
      ["200", "200"],
      ["500", "500"]
    ], (value) => {
      state.prefs = { ...state.prefs, perPage: Number(value) };
      savePrefs({ perPage: state.prefs.perPage });
      paint();
    }), (() => {
      const row = el("div", "icm-setrow");
      const text = el("div", "icm-settext");
      const hint = el("span", "icm-hint", `${state.prefs.cardSize}px · Used by automatic columns; themes may fix the column layout.`);
      text.append(el("span", undefined, "Card width"), hint);
      row.appendChild(text);
      const slider = el("input", "icm-slider");
      slider.type = "range";
      slider.min = String(CARD_SIZE_MIN);
      slider.max = String(CARD_SIZE_MAX);
      slider.step = "4";
      slider.value = String(state.prefs.cardSize);
      slider.setAttribute("aria-label", "Card width");
      slider.addEventListener("input", () => {
        state.prefs = { ...state.prefs, cardSize: Number(slider.value) };
        hint.textContent = `${state.prefs.cardSize}px · Used by automatic columns; themes may fix the column layout.`;
      });
      slider.addEventListener("change", () => savePrefs({ cardSize: state.prefs.cardSize }));
      row.appendChild(slider);
      return row;
    })(), (() => {
      const row = el("div", "icm-setrow");
      const text = el("div", "icm-settext");
      const label = el("span", undefined, "Folder height");
      const hint = el("span", "icm-hint", `${Math.round(clampScale(state.prefs.folderScale) * 100)}%`);
      text.append(label, hint);
      row.appendChild(text);
      const slider = el("input", "icm-slider");
      slider.type = "range";
      slider.min = String(Math.round(FOLDER_SCALE_MIN * 100));
      slider.max = String(Math.round(FOLDER_SCALE_MAX * 100));
      slider.step = "5";
      slider.value = String(Math.round(clampScale(state.prefs.folderScale) * 100));
      slider.setAttribute("aria-label", "Folder height");
      slider.addEventListener("input", () => {
        const next = clampScale(Number(slider.value) / 100);
        hint.textContent = `${Math.round(next * 100)}%`;
        state.prefs = { ...state.prefs, folderScale: next };
        for (const node of root.querySelectorAll(".icm-frow")) {
          node.style.setProperty("--icm-fs", String(next));
        }
      });
      slider.addEventListener("change", () => savePrefs({ folderScale: state.prefs.folderScale }));
      row.appendChild(slider);
      return row;
    })());
    group("What a card shows", toggle("Names", "The character name under the image", state.prefs.showNames, (value) => {
      state.prefs = { ...state.prefs, showNames: value };
      savePrefs({ showNames: value });
      paint();
    }), toggle("Tags", "The first two tags, as chips", state.prefs.showTagsOnCard, (value) => {
      state.prefs = { ...state.prefs, showTagsOnCard: value };
      savePrefs({ showTagsOnCard: value });
      paint();
    }), toggle("Folder path", "The folder instead of the tags", state.prefs.showPath, (value) => {
      state.prefs = { ...state.prefs, showPath: value };
      savePrefs({ showPath: value });
      paint();
    }), toggle("Avatars", "Off shows the initial letter instead", state.prefs.showAvatars, (value) => {
      state.prefs = { ...state.prefs, showAvatars: value };
      savePrefs({ showAvatars: value });
      paint();
    }));
    group("Behaviour", toggle("Freeze while resizing the sidebar", "Applies the new width when you release the drag instead of live — smoother with a large library", state.prefs.freezeWhileResizing, (value) => {
      state.prefs = { ...state.prefs, freezeWhileResizing: value };
      savePrefs({ freezeWhileResizing: value });
      paint();
    }), choice("Default sort", "The order the panel opens in", state.prefs.sort, [
      ["name", "Name"],
      ["recent", "Recent"],
      ["folder", "Folder"],
      ["most_chats", "Most chats"],
      ["random", "Random"]
    ], (value) => {
      changeSort(value);
    }), choice("Direction", "Ascending or descending", state.prefs.direction, [
      ["asc", "Ascending"],
      ["desc", "Descending"]
    ], (value) => {
      state.prefs = { ...state.prefs, direction: value === "desc" ? "desc" : "asc" };
      savePrefs({ direction: state.prefs.direction });
      paint();
    }));
    const about = el("div", "icm-setgroup");
    about.appendChild(el("div", "icm-setlabel", "About"));
    about.appendChild(el("div", "icm-hint", 'Nested folders are folder names containing "/". Nothing in the host is modified: remove this extension and Lumiverse is unchanged.'));
    const reset = button("Reset panel settings", "icm-btn icm-danger");
    reset.addEventListener("click", async () => {
      if (!await askConfirm("Reset the panel layout to its defaults?", "Reset"))
        return;
      state.prefs = { ...DEFAULT_PREFS };
      savePrefs(state.prefs);
      paint();
    });
    about.appendChild(reset);
    body.appendChild(about);
    root.appendChild(body);
  }
  function openFolder(path) {
    state.folder = path;
    state.query = "";
    state.page = 0;
    paint();
  }
  async function openChat(character) {
    state.busy = `Opening ${character.name}…`;
    paint();
    const result = await openCharacterChat(character.id);
    state.busy = "";
    if (!result.ok) {
      state.error = `Could not open ${character.name}: ${result.reason}. Opening it from the native browser still works.`;
      paint();
    }
  }
  function folderSuggestions(here) {
    const out = [];
    const base = here ? `${here}/` : "";
    const seen = new Set;
    const childFolders = new Set;
    for (const path of state.folders) {
      if (!here)
        continue;
      if (!isInside(here, path))
        continue;
      const rest = path.slice(here.length + 1);
      if (rest && !rest.includes("/"))
        childFolders.add(rest.toLowerCase());
    }
    const push = (name) => {
      const clean = String(name ?? "").trim().replace(/[\\/]+/g, "-");
      if (!clean)
        return;
      if (!NAME_LIKE.test(clean))
        return;
      if (childFolders.has(clean.toLowerCase()))
        return;
      if (seen.has(clean.toLowerCase()))
        return;
      seen.add(clean.toLowerCase());
      out.push(`${base}${clean}`);
    };
    const pool = visible();
    for (const character of pool) {
      const folder = String(character.folder ?? "");
      if (here && pathKey(folder) !== pathKey(here))
        continue;
      if (!here && folder)
        continue;
      for (const tag of character.tags.slice(0, 3))
        push(tag);
      if (out.length >= 10)
        break;
    }
    if (out.length < 10) {
      for (const character of pool) {
        if (out.length >= 10)
          break;
        const folder = String(character.folder ?? "");
        if (here && pathKey(folder) !== pathKey(here))
          continue;
        if (!here && folder)
          continue;
        push(character.creator);
      }
    }
    return out.filter((path) => !!normalizePath(path));
  }
  async function newFolder() {
    const here = state.folder ?? "";
    const answer = await askText({
      title: here ? `New folder inside “${here}”` : "New folder",
      hint: "Pick a suggested name, or type your own — a / nests it (Stella/Chibi).",
      value: here ? `${here}/` : "",
      placeholder: "Folder name",
      confirm: "Create",
      suggestions: folderSuggestions(here),
      checkbox: "Also move the matching cards into it",
      checkboxOn: true
    });
    if (answer === null)
      return;
    const path = normalizePath(String(answer.value).trim());
    if (!path)
      return;
    try {
      const known = state.folders.some((entry) => pathKey(entry) === pathKey(path)) || state.settings.emptyFolders.some((entry) => pathKey(entry) === pathKey(path)) || state.characters.some((character) => pathKey(character.folder) === pathKey(path));
      if (known) {
        state.notice = `“${path}” already exists — opened it.`;
        openFolder(path);
        return;
      }
      if (!state.settings.emptyFolders.some((entry) => pathKey(entry) === pathKey(path))) {
        state.settings.emptyFolders = [...state.settings.emptyFolders, path];
        saveSettings({ emptyFolders: state.settings.emptyFolders });
      }
      const moved = answer.checked ? await fileMatching(here, path) : 0;
      state.notice = moved ? `Created ${path} and moved ${moved} card(s) in.` : `Created ${path}`;
      openFolder(path);
    } catch (error) {
      state.error = `Could not create the folder: ${String(error?.message ?? error)}`;
      paint();
    }
  }
  async function fileMatching(parent, target) {
    const leaf = (target.split("/").filter(Boolean).pop() ?? "").toLowerCase();
    if (!leaf)
      return 0;
    if (!parent)
      return 0;
    const parentIsReal = state.folders.some((entry) => pathKey(entry) === pathKey(parent)) || state.cards.some((character) => pathKey(character.folder) === pathKey(parent));
    if (!parentIsReal)
      return 0;
    const isBrowsing = !state.query.trim() && state.folder !== null && pathKey(state.folder) === pathKey(parent);
    const pool = isBrowsing ? state.cards.filter((character) => pathKey(character.folder) === pathKey(parent)) : [];
    const picked = pool.filter((character) => character.name.trim().toLowerCase() === leaf || String(character.creator ?? "").trim().toLowerCase() === leaf || character.tags.some((tag) => tag.trim().toLowerCase() === leaf));
    if (!picked.length)
      return 0;
    await runMove(picked.map((character) => ({ id: character.id, to: target })), "");
    return picked.length;
  }
  async function editFolderStyle(path) {
    const current = styleOf(state.settings.styles, path);
    const pick = await pickIconAndColour(path, current);
    if (!pick)
      return;
    state.settings.styles = setStyle(state.settings.styles, path, pick);
    if (pick.syncAllFolderHeights !== undefined) {
      state.settings.syncedFolderHeight = pick.syncAllFolderHeights ? pick.sharedFolderHeight : undefined;
    }
    saveSettings({ styles: state.settings.styles, syncedFolderHeight: state.settings.syncedFolderHeight });
    paintKeepingScroll();
  }
  function imageFace(style) {
    const face = el("div", "icm-fface");
    const img = el("img");
    img.src = style.image ?? "";
    img.alt = "";
    img.loading = "lazy";
    img.addEventListener("error", () => face.remove());
    const x = Math.round((style.focusX ?? 0.5) * 100);
    const y = Math.round((style.focusY ?? 0.5) * 100);
    img.style.setProperty("object-position", `${x}% ${y}%`, "important");
    img.style.setProperty("transform-origin", `${x}% ${y}%`, "important");
    img.style.setProperty("transform", bannerTransform(style), "important");
    face.style.opacity = String(Math.min(1, Math.max(0.05, style.opacity ?? DEFAULT_FACE_OPACITY)));
    face.appendChild(img);
    return face;
  }
  function pickIconAndColour(path, current) {
    const leaf = path.split("/").filter(Boolean).pop() ?? path;
    return new Promise((resolve) => {
      const back = el("div", "icm-modalback");
      const box = el("div", "icm-modal");
      box.appendChild(el("div", "icm-mtitle", `Folder look · ${leaf}`));
      let chosenIcon = current.icon ?? "";
      const defaultHeight = Math.round(34 * clampScale(state.prefs.folderScale));
      let personalHeight = current.height;
      let syncAllHeights = state.settings.syncedFolderHeight !== undefined;
      const existingRow = [...root.querySelectorAll(".icm-frow")].find((row) => row.dataset.icmFolderPath === path);
      let sharedHeight = state.settings.syncedFolderHeight ?? personalHeight ?? existingRow?.offsetHeight ?? defaultHeight;
      let chosenColour = current.color ?? "";
      let chosenImage = current.image ?? "";
      let chosenMode = current.bannerMode ?? (chosenImage ? "upload" : "none");
      let chosenCharacter = current.bannerCharacterId ?? "";
      const members = folderBannerCharacters(path, orderCharacters(state.cards));
      const activeImage = () => folderBannerImage({ image: chosenImage, bannerMode: chosenMode, bannerCharacterId: chosenCharacter }, path, members);
      let chosenOpacity = current.opacity ?? DEFAULT_FACE_OPACITY;
      let chosenIconImage = current.iconImage ?? "";
      let chosenIconSize = folderIconSize(current.iconSize, state.prefs.folderScale);
      let focusX = current.focusX ?? 0.5;
      let focusY = current.focusY ?? 0.5;
      let zoom = current.zoom ?? FACE_ZOOM_MIN;
      let panX = bannerPan(current.panX);
      let panY = bannerPan(current.panY);
      const frame = el("div", "icm-crop");
      const cropImg = el("img", "icm-cropimg");
      cropImg.alt = "";
      cropImg.draggable = false;
      const crossX = el("div", "icm-cropline icm-cropline-x");
      const crossY = el("div", "icm-cropline icm-cropline-y");
      const hint = el("div", "icm-crophint", "Use the position sliders below");
      frame.append(cropImg, crossX, crossY, hint);
      box.appendChild(frame);
      const preview = el("div", "icm-fpreview");
      const face = el("div", "icm-fface");
      const faceImg = el("img");
      faceImg.alt = "";
      face.appendChild(faceImg);
      const inner = el("div", "icm-fpreviewrow");
      const glyph = el("span", "icm-fpreviewicon");
      const iconMark = el("img", "icm-ficon");
      iconMark.alt = "";
      inner.append(iconMark, glyph, el("span", "icm-fpreviewname", leaf), el("span", "icm-count", "12"));
      preview.append(face, inner);
      box.appendChild(preview);
      box.append(el("div", "icm-mlabel", "Folder height"));
      const heightRow = el("div", "icm-logorow");
      const heightInput = el("input", "icm-search");
      heightInput.type = "number";
      heightInput.min = String(FOLDER_HEIGHT_MIN);
      heightInput.max = String(FOLDER_HEIGHT_MAX);
      heightInput.step = "1";
      heightInput.placeholder = "Default";
      heightInput.setAttribute("aria-label", "Folder height in pixels");
      heightInput.style.width = "100px";
      heightInput.style.flex = "0 1 100px";
      const resetHeight = button("Reset height", "icm-btn");
      heightRow.append(heightInput, el("span", "icm-hint", "px"), resetHeight);
      const syncLabel = el("label", "icm-hint");
      syncLabel.style.cssText = "display:flex;align-items:center;gap:6px;";
      const syncHeight = el("input");
      syncHeight.type = "checkbox";
      syncHeight.checked = syncAllHeights;
      syncHeight.setAttribute("aria-label", "Sync all folder heights");
      syncLabel.append(syncHeight, document.createTextNode("Sync all folder heights"));
      box.append(heightRow, syncLabel, el("div", "icm-hint", "Reset uses the normal panel size. Sync applies one height to all folders, including nested and new folders. Turning sync off restores individual heights."));
      const syncHeightInput = () => {
        heightInput.value = syncAllHeights ? String(sharedHeight) : personalHeight === undefined ? "" : String(personalHeight);
      };
      syncHeightInput();
      heightInput.addEventListener("input", () => {
        if (!heightInput.value.trim())
          return;
        const height = normalizeFolderHeight(Number(heightInput.value));
        if (height === undefined)
          return;
        if (syncAllHeights)
          sharedHeight = height;
        else
          personalHeight = height;
        paintPreview();
      });
      heightInput.addEventListener("change", syncHeightInput);
      resetHeight.addEventListener("click", () => {
        if (syncAllHeights)
          sharedHeight = defaultHeight;
        else
          personalHeight = undefined;
        syncHeightInput();
        paintPreview();
      });
      syncHeight.addEventListener("change", () => {
        if (syncHeight.checked && !syncAllHeights)
          sharedHeight = personalHeight ?? sharedHeight;
        syncAllHeights = syncHeight.checked;
        syncHeightInput();
        paintPreview();
      });
      const paintCrop = () => {
        const source = activeImage();
        const has = Boolean(source);
        frame.style.display = has ? "" : "none";
        if (!has)
          return;
        const x = Math.round(focusX * 100);
        const y = Math.round(focusY * 100);
        if (cropImg.getAttribute("src") !== source)
          cropImg.src = source;
        cropImg.style.setProperty("object-position", `${x}% ${y}%`, "important");
        cropImg.style.setProperty("transform-origin", `${x}% ${y}%`, "important");
        cropImg.style.setProperty("transform", bannerTransform({ panX, panY, zoom }), "important");
        crossX.style.top = `${y}%`;
        crossY.style.left = `${x}%`;
      };
      const paintPreview = () => {
        preview.style.setProperty("--icm-icon-size", `${chosenIconSize}px`);
        preview.style.minHeight = `${34 * state.prefs.folderScale}px`;
        const previewHeight = effectiveFolderHeight({ height: personalHeight }, syncAllHeights ? sharedHeight : undefined);
        applyFolderHeight(preview, previewHeight);
        if (previewHeight === undefined)
          preview.style.minHeight = `${34 * state.prefs.folderScale}px`;
        if (activeImage()) {
          faceImg.src = activeImage();
          face.style.display = "";
          face.style.opacity = String(chosenOpacity);
          const x = Math.round(focusX * 100);
          const y = Math.round(focusY * 100);
          faceImg.style.setProperty("object-position", `${x}% ${y}%`, "important");
          faceImg.style.setProperty("transform-origin", `${x}% ${y}%`, "important");
          faceImg.style.setProperty("transform", bannerTransform({ panX, panY, zoom }), "important");
        } else {
          face.style.display = "none";
          faceImg.removeAttribute("src");
        }
        if (chosenIconImage) {
          iconMark.src = chosenIconImage;
          iconMark.style.display = "";
          glyph.style.display = "none";
        } else {
          iconMark.style.display = "none";
          glyph.style.display = "";
          glyph.replaceChildren(chosenIcon ? document.createTextNode(chosenIcon) : defaultFolderIcon());
        }
        applyFolderColour(preview, chosenColour);
      };
      paintCrop();
      paintPreview();
      box.appendChild(el("div", "icm-mlabel", "Folder banner"));
      const sourceMode = el("select", "icm-select");
      sourceMode.setAttribute("aria-label", "Banner image source");
      sourceMode.style.width = "100%";
      for (const [value, label] of [["none", "No banner"], ["upload", "Uploaded image"], ["first", "First character in the list"], ["character", "Choose a character"]]) {
        const option = el("option", undefined, label);
        option.value = value;
        sourceMode.append(option);
      }
      sourceMode.value = chosenMode;
      const characterSelect = el("select", "icm-select");
      characterSelect.setAttribute("aria-label", "Banner character");
      characterSelect.style.width = "100%";
      const placeholder = el("option", undefined, members.length ? "Choose a character…" : "No characters in this folder or its subfolders");
      placeholder.value = "";
      characterSelect.append(placeholder);
      const nameCounts = new Map;
      for (const character of members)
        nameCounts.set(character.name, (nameCounts.get(character.name) || 0) + 1);
      for (const character of members) {
        const duplicate = (nameCounts.get(character.name) || 0) > 1;
        const option = el("option", undefined, `${character.name} · ${homeFolder(character.folder)}${duplicate ? " · " + character.id : ""}`);
        option.value = character.id;
        characterSelect.append(option);
      }
      if (chosenCharacter && !members.some((character) => character.id === chosenCharacter)) {
        const missing = el("option", undefined, "Previously selected character is no longer in this folder");
        missing.value = chosenCharacter;
        characterSelect.append(missing);
      }
      characterSelect.value = chosenCharacter;
      const sourceHint = el("div", "icm-hint", "Character choices include all nested folders. First character follows the current list sorting.");
      box.append(sourceMode, characterSelect, sourceHint);
      sourceMode.addEventListener("change", () => {
        chosenMode = sourceMode.value;
        paintBanner();
      });
      characterSelect.addEventListener("change", () => {
        chosenCharacter = characterSelect.value;
        paintBanner();
      });
      const logoRow = el("div", "icm-logorow");
      const pick = button("Upload an image", "icm-btn");
      const file = el("input");
      file.type = "file";
      file.accept = "image/*";
      file.style.display = "none";
      pick.addEventListener("click", () => file.click());
      file.addEventListener("change", () => {
        const chosen = file.files?.[0];
        if (!chosen)
          return;
        pick.textContent = "Reading…";
        shrinkImage(chosen, 900).then((dataUrl) => {
          chosenImage = dataUrl;
          chosenMode = "upload";
          sourceMode.value = chosenMode;
          panX = panY = 0;
          drop.disabled = false;
          strength.disabled = false;
          zoomInput.disabled = false;
          paintBanner();
          pick.textContent = "Change image";
        }).catch(() => {
          pick.textContent = "Upload an image";
        });
      });
      const drop = button("Remove image", "icm-btn");
      drop.disabled = !chosenImage;
      drop.addEventListener("click", () => {
        chosenImage = "";
        chosenMode = "none";
        sourceMode.value = chosenMode;
        file.value = "";
        drop.disabled = true;
        strength.disabled = true;
        zoomInput.disabled = true;
        pick.textContent = "Upload an image";
        paintBanner();
      });
      logoRow.append(pick, drop, file);
      box.appendChild(logoRow);
      const strengthLabel = el("span", "icm-hint", `Logo strength · ${Math.round(chosenOpacity * 100)}%`);
      const strength = el("input");
      strength.type = "range";
      strength.min = String(Math.round(FACE_OPACITY_MIN * 100));
      strength.max = String(Math.round(FACE_OPACITY_MAX * 100));
      strength.step = "1";
      strength.value = String(Math.round(chosenOpacity * 100));
      strength.disabled = !chosenImage;
      strength.addEventListener("input", () => {
        chosenOpacity = Number(strength.value) / 100;
        strengthLabel.textContent = `Logo strength · ${strength.value}%`;
        face.style.opacity = String(chosenOpacity);
      });
      const strengthRow = el("div", "icm-sliderrow");
      strengthRow.append(strengthLabel);
      const resetStrength = button("Reset logo strength", "icm-btn");
      resetStrength.addEventListener("click", () => {
        chosenOpacity = DEFAULT_FACE_OPACITY;
        strength.value = String(Math.round(chosenOpacity * 100));
        strengthLabel.textContent = `Logo strength · ${strength.value}%`;
        face.style.opacity = String(chosenOpacity);
      });
      strengthRow.append(resetStrength);
      box.appendChild(strengthRow);
      box.appendChild(strength);
      const zoomLabel = el("span", "icm-hint", `Zoom · ${zoom.toFixed(1)}×`);
      const zoomInput = el("input");
      zoomInput.type = "range";
      zoomInput.min = String(FACE_ZOOM_MIN);
      zoomInput.max = String(FACE_ZOOM_MAX);
      zoomInput.step = "0.1";
      zoomInput.value = String(zoom);
      zoomInput.disabled = !chosenImage;
      zoomInput.addEventListener("input", () => {
        zoom = Number(zoomInput.value);
        zoomLabel.textContent = `Zoom · ${zoom.toFixed(1)}×`;
        paintCrop();
        paintPreview();
      });
      const zoomRow = el("div", "icm-sliderrow");
      zoomRow.append(zoomLabel);
      const resetPosition = button("Reset position", "icm-btn");
      resetPosition.addEventListener("click", () => {
        focusX = focusY = 0.5;
        panX = panY = 0;
        paintCrop();
        paintPreview();
      });
      box.appendChild(zoomRow);
      box.appendChild(zoomInput);
      const positionInputs = [];
      const positionLabels = [];
      for (const axis of ["Horizontal", "Vertical"]) {
        const label = el("span", "icm-hint", `${axis} position`);
        const input = el("input");
        input.type = "range";
        input.min = "0";
        input.max = "100";
        input.step = "1";
        input.setAttribute("aria-label", `${axis} banner position`);
        input.value = String(Math.round(Math.min(1, Math.max(0, axis === "Horizontal" ? focusX - panX : focusY - panY)) * 100));
        input.addEventListener("input", () => {
          const value = Number(input.value) / 100;
          const cover = cropImg.naturalWidth ? Math.max(frame.clientWidth / cropImg.naturalWidth, frame.clientHeight / cropImg.naturalHeight) : 0;
          const overflow = axis === "Horizontal" ? cropImg.naturalWidth * cover * zoom - frame.clientWidth : cropImg.naturalHeight * cover * zoom - frame.clientHeight;
          if (axis === "Horizontal") {
            focusX = overflow > 0.5 ? value : 0.5;
            panX = overflow > 0.5 ? 0 : 0.5 - value;
          } else {
            focusY = overflow > 0.5 ? value : 0.5;
            panY = overflow > 0.5 ? 0 : 0.5 - value;
          }
          label.textContent = `${axis} position · ${input.value}%`;
          paintCrop();
          paintPreview();
        });
        label.textContent = `${axis} position · ${input.value}%`;
        positionInputs.push(input);
        positionLabels.push(label);
        box.append(label, input);
      }
      resetPosition.addEventListener("click", () => {
        positionInputs.forEach((input, index) => {
          input.value = "50";
          positionLabels[index].textContent = `${index ? "Vertical" : "Horizontal"} position · 50%`;
        });
      });
      const positionActions = el("div", "icm-logorow");
      resetPosition.title = "Center the banner and reset both position sliders";
      positionActions.append(resetPosition);
      box.append(positionActions);
      const paintBanner = () => {
        const has = Boolean(activeImage());
        characterSelect.hidden = chosenMode !== "character";
        characterSelect.disabled = !members.length;
        logoRow.style.display = chosenMode === "upload" ? "" : "none";
        strength.disabled = zoomInput.disabled = !has;
        resetStrength.disabled = !has;
        resetPosition.disabled = !has;
        positionInputs.forEach((input) => {
          input.disabled = !has;
        });
        paintCrop();
        paintPreview();
      };
      box.appendChild(el("div", "icm-mlabel", "Icon image"));
      const iconRow = el("div", "icm-logorow");
      const pickIcon = button("Upload an icon", "icm-btn");
      const iconFile = el("input");
      iconFile.type = "file";
      iconFile.accept = "image/*";
      iconFile.style.display = "none";
      pickIcon.addEventListener("click", () => iconFile.click());
      iconFile.addEventListener("change", () => {
        const chosen = iconFile.files?.[0];
        if (!chosen)
          return;
        pickIcon.textContent = "Reading…";
        shrinkImage(chosen, 128).then((dataUrl) => {
          chosenIconImage = dataUrl;
          dropIcon.disabled = false;
          paintPreview();
          pickIcon.textContent = "Change icon";
        }).catch(() => {
          pickIcon.textContent = "Upload an icon";
        });
      });
      const dropIcon = button("Remove icon", "icm-btn");
      dropIcon.disabled = !chosenIconImage;
      dropIcon.addEventListener("click", () => {
        chosenIconImage = "";
        iconFile.value = "";
        dropIcon.disabled = true;
        pickIcon.textContent = "Upload an icon";
        paintPreview();
      });
      iconRow.append(pickIcon, dropIcon, iconFile);
      box.appendChild(iconRow);
      const iconSizeRow = el("div", "icm-sliderrow");
      const iconSizeLabel = el("span", "icm-hint", `Icon size · ${chosenIconSize}px`);
      const iconSizeInput = el("input");
      iconSizeInput.type = "range";
      iconSizeInput.min = String(ICON_SIZE_MIN);
      iconSizeInput.max = String(ICON_SIZE_MAX);
      iconSizeInput.step = "1";
      iconSizeInput.value = String(chosenIconSize);
      iconSizeInput.setAttribute("aria-label", "Folder icon size");
      iconSizeInput.addEventListener("input", () => {
        chosenIconSize = folderIconSize(Number(iconSizeInput.value));
        iconSizeLabel.textContent = `Icon size · ${chosenIconSize}px`;
        paintPreview();
      });
      iconSizeRow.append(iconSizeLabel);
      box.append(iconSizeRow, iconSizeInput);
      box.appendChild(el("div", "icm-mlabel", "Or pick an icon"));
      const grid = el("div", "icm-glyphgrid");
      const choices = ["\uD83D\uDCC1", "\uD83D\uDCC2", "\uD83C\uDFAC", "\uD83C\uDFAE", "\uD83D\uDCFA", "\uD83C\uDFA8", "\uD83D\uDCDA", "\uD83D\uDC64", "\uD83D\uDCAC", "⭐", "❤️", "\uD83D\uDD25", "\uD83C\uDF19", "\uD83E\uDDDA", "\uD83D\uDDE1️", "\uD83C\uDFF0", "\uD83C\uDF38", "\uD83C\uDFA7", "\uD83E\uDDEA", "\uD83C\uDF0D", "\uD83D\uDC80", "✨"];
      for (const glyphText of choices) {
        const node = button(glyphText, `icm-glyph${chosenIcon === glyphText ? " on" : ""}`);
        node.addEventListener("click", () => {
          chosenIcon = chosenIcon === glyphText ? "" : glyphText;
          chosenIconImage = "";
          dropIcon.disabled = true;
          pickIcon.textContent = "Upload an icon";
          glyph.textContent = chosenIcon || "\uD83D\uDCC1";
          for (const sibling of grid.children)
            sibling.classList.remove("on");
          if (chosenIcon)
            node.classList.add("on");
          paintPreview();
        });
        grid.appendChild(node);
      }
      box.appendChild(grid);
      box.appendChild(el("div", "icm-mlabel", "Colour"));
      const colourRow = el("div", "icm-colorrow");
      const colours = ["", "#ffffff", "#000000", "#e5484d", "#f76b15", "#ffb224", "#46a758", "#12a594", "#0091ff", "#8e4ec6", "#e93d82", "#8d8d8d"];
      for (const colour of colours) {
        const swatch = button("", "icm-swatch");
        swatch.style.background = colour || "transparent";
        swatch.title = colour === "#ffffff" ? "White" : colour === "#000000" ? "Black" : colour || "No colour";
        swatch.setAttribute("aria-label", swatch.title);
        if (!colour)
          swatch.textContent = "×";
        if (colour === chosenColour)
          swatch.classList.add("on");
        swatch.addEventListener("click", () => {
          chosenColour = colour;
          for (const sibling of colourRow.children)
            sibling.classList.remove("on");
          swatch.classList.add("on");
          applyFolderColour(preview, colour);
        });
        colourRow.appendChild(swatch);
      }
      box.appendChild(colourRow);
      const manual = el("input", "icm-search");
      manual.placeholder = "Or type an emoji";
      manual.dataset.icmFocus = "style-icon";
      manual.value = chosenIcon;
      manual.addEventListener("input", () => {
        chosenIcon = manual.value.trim().slice(0, 8);
        chosenIconImage = "";
        dropIcon.disabled = true;
        paintPreview();
      });
      box.appendChild(manual);
      const foot = el("div", "icm-mfoot");
      const save = button("Save", "icm-btn icm-primary");
      save.addEventListener("click", () => {
        back.remove();
        resolve({
          icon: chosenIcon,
          color: chosenColour,
          ...personalHeight !== undefined ? { height: personalHeight } : {},
          syncAllFolderHeights: syncAllHeights,
          sharedFolderHeight: sharedHeight,
          bannerMode: chosenMode,
          ...chosenMode === "character" ? { bannerCharacterId: chosenCharacter } : {},
          ...chosenImage ? { image: chosenImage } : {},
          opacity: chosenOpacity,
          focusX,
          focusY,
          zoom,
          panX,
          panY,
          ...chosenIconImage ? { iconImage: chosenIconImage } : {},
          ...chosenIcon || chosenIconImage ? { iconSize: chosenIconSize } : {}
        });
      });
      foot.appendChild(save);
      const clear = button("Clear", "icm-btn");
      clear.addEventListener("click", () => {
        back.remove();
        resolve({ icon: "", color: "" });
      });
      foot.appendChild(clear);
      const cancel = button("Cancel", "icm-btn");
      cancel.addEventListener("click", () => {
        back.remove();
        resolve(null);
      });
      foot.appendChild(cancel);
      box.appendChild(foot);
      back.appendChild(box);
      back.addEventListener("click", (event) => {
        if (event.target === back) {
          back.remove();
          resolve(null);
        }
      });
      document.body.appendChild(back);
      paintBanner();
      sourceMode.focus({ preventScroll: true });
    });
  }
  function shrinkImage(file, max = 900) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader;
      reader.onerror = () => reject(new Error("unreadable image"));
      reader.onload = () => {
        const source = String(reader.result ?? "");
        const img = new Image;
        img.onerror = () => reject(new Error("not an image"));
        img.onload = () => {
          const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
          const width = Math.max(1, Math.round((img.width || max) * scale));
          const height = Math.max(1, Math.round((img.height || max) * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(source);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const webp = canvas.toDataURL("image/webp", 0.85);
          resolve(webp.startsWith("data:image/webp") ? webp : source);
        };
        img.src = source;
      };
      reader.readAsDataURL(file);
    });
  }
  async function renameFolder(path) {
    const raw = await askText({
      title: `Rename or move “${path}”`,
      hint: "Its whole branch follows. Change the parent part to move it elsewhere.",
      value: path,
      placeholder: "New path",
      confirm: "Rename"
    });
    if (raw === null)
      return;
    const target = normalizePath(raw.value.trim());
    if (!target || pathKey(target) === pathKey(path))
      return;
    if (isInside(target, path)) {
      state.error = "A folder cannot be moved inside itself.";
      paint();
      return;
    }
    const plan = planRename(state.cards.map((character) => ({ id: character.id, folder: character.folder })), path, target);
    if (plan.length) {
      await runMove(plan.map((entry) => ({ id: entry.id, to: entry.to })), `Renamed to ${target}`);
    }
    const emptyFolders = state.settings.emptyFolders.map((entry) => pathKey(entry) === pathKey(path) || isInside(entry, path) ? normalizePath([target, ...segmentsOf(entry).slice(segmentsOf(path).length)].join("/")) : entry);
    state.settings.emptyFolders = emptyFolders;
    state.settings.styles = moveStyles(state.settings.styles, path, target);
    state.settings.includeSubfolderCards = state.settings.includeSubfolderCards.map((entry) => pathKey(entry) === pathKey(path) || isInside(entry, path) ? pathKey([target, ...segmentsOf(entry).slice(segmentsOf(path).length)].join("/")) : entry);
    saveSettings({ emptyFolders, styles: state.settings.styles, includeSubfolderCards: state.settings.includeSubfolderCards });
    state.folder = target;
    await reload();
  }
  async function deleteFolder(path) {
    const members = state.cards.filter((character) => pathKey(character.folder) === pathKey(path) || isInside(character.folder, path));
    const message = members.length ? `Delete “${path}”?

${members.length} character(s) move to “${parentOf(path) || "no folder"}”. No character is deleted.` : `Delete the empty folder “${path}”?`;
    if (!await askConfirm(message, "Delete folder"))
      return;
    if (members.length) {
      await runMove(members.map((character) => ({ id: character.id, to: parentOf(character.folder) })), "");
    }
    state.settings.emptyFolders = state.settings.emptyFolders.filter((entry) => pathKey(entry) !== pathKey(path) && !isInside(entry, path));
    const styles = { ...state.settings.styles };
    delete styles[pathKey(path)];
    state.settings.styles = styles;
    state.settings.includeSubfolderCards = state.settings.includeSubfolderCards.filter((entry) => pathKey(entry) !== pathKey(path) && !isInside(entry, path));
    saveSettings({ emptyFolders: state.settings.emptyFolders, styles, includeSubfolderCards: state.settings.includeSubfolderCards });
    state.notice = `Deleted ${path}`;
    state.folder = parentOf(path);
    await reload();
  }
  function moveCharacters(ids) {
    if (!ids.length)
      return;
    chooseFolder(ids.length, (target) => {
      runMove(ids.map((id) => ({ id, to: target })), "");
    });
  }
  async function runMove(moves, done) {
    const known = new Set;
    for (const entry of state.folders)
      if (!entry.includes("/"))
        known.add(pathKey(entry));
    for (const character of state.characters) {
      const folder = normalizePath(String(character.folder ?? ""));
      if (folder && !folder.includes("/"))
        known.add(pathKey(folder));
    }
    const split = (to) => {
      const path = normalizePath(to);
      if (!path)
        return { host: "", sub: "" };
      const segments = segmentsOf(path);
      for (let cut = segments.length;cut > 0; cut--) {
        const head = segments.slice(0, cut).join("/");
        if (known.has(pathKey(head)) || cut === 1) {
          return { host: head, sub: segments.slice(cut).join("/") };
        }
      }
      return { host: path, sub: "" };
    };
    const byHost = new Map;
    for (const move of moves) {
      const { host } = split(move.to);
      const list = byHost.get(host) ?? [];
      list.push(move.id);
      byHost.set(host, list);
    }
    let moved = 0;
    const failures = [];
    for (const [host, ids] of byHost) {
      const needsWrite = ids.filter((id) => {
        const current = state.characters.find((character) => character.id === id);
        return pathKey(String(current?.folder ?? "")) !== pathKey(host);
      });
      if (!needsWrite.length) {
        moved += ids.length;
      } else {
        const result = await setManyFolders(needsWrite, host, (n, total) => {
          if (total > 1) {
            state.busy = `Moving ${moved + n} / ${moves.length}…`;
            const line = root.querySelector(".icm-busy");
            if (line)
              line.textContent = state.busy;
            else
              paint();
          }
        });
        moved += result.moved + (ids.length - needsWrite.length);
        if (result.failed.length)
          failures.push(result.failed[0].reason);
      }
    }
    for (const move of moves) {
      const { host, sub } = split(move.to);
      assign([move.id], host ? sub : "");
    }
    state.busy = "";
    state.selection.clear();
    await reload();
    if (failures.length) {
      state.error = `${moved} moved, ${failures.length} refused (${failures[0]}).`;
      paint();
    } else if (done) {
      state.notice = done;
      paint();
    }
  }
  function chooseFolder(count, onPick) {
    const back = el("div", "icm-modalback");
    const box = el("div", "icm-modal");
    box.appendChild(el("div", "icm-mtitle", `Move ${count} character${count === 1 ? "" : "s"} to…`));
    const input = el("input", "icm-search");
    input.placeholder = "Search a folder, or type a path";
    box.appendChild(input);
    const list = el("div", "icm-mlist");
    const nodes = flatten(tree());
    let query = "";
    const render = () => {
      list.textContent = "";
      const pick = (value) => {
        back.remove();
        onPick(value);
      };
      const none = button("", "icm-mitem");
      none.textContent = "(no folder)";
      none.addEventListener("click", () => pick(""));
      list.appendChild(none);
      const needle = foldText(query);
      const shown = nodes.filter((node) => !needle || foldText(node.path).includes(needle));
      for (const node of shown) {
        const item = button("", "icm-mitem");
        item.textContent = node.name;
        item.title = node.path;
        item.style.paddingLeft = `${10 + (node.depth - 1) * 14}px`;
        item.addEventListener("click", () => pick(node.path));
        list.appendChild(item);
      }
      if (needle && !shown.some((node) => foldText(node.path) === needle)) {
        const create = button("", "icm-mitem icm-mitem-new");
        create.textContent = `Move to new folder “${normalizePath(query)}”`;
        create.addEventListener("click", async () => {
          const path = normalizePath(query);
          try {
            await createFolder(path);
          } catch {}
          back.remove();
          onPick(path);
        });
        list.appendChild(create);
      }
    };
    input.addEventListener("input", () => {
      query = input.value;
      render();
    });
    render();
    box.appendChild(list);
    const foot = el("div", "icm-mfoot");
    const confirm = button("Move here", "icm-btn icm-primary");
    confirm.addEventListener("click", () => {
      const value = normalizePath(input.value);
      back.remove();
      onPick(value);
    });
    foot.appendChild(confirm);
    const cancel = button("Cancel", "icm-btn");
    cancel.addEventListener("click", () => back.remove());
    foot.appendChild(cancel);
    box.appendChild(foot);
    back.appendChild(box);
    back.addEventListener("click", (event) => {
      if (event.target === back)
        back.remove();
    });
    document.body.appendChild(back);
    input.focus();
  }
  let offScreen = false;
  const offScreenObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const visible = entry.isIntersecting && entry.intersectionRect.width > 0;
      if (visible === !offScreen)
        continue;
      offScreen = !visible;
      if (offScreen) {
        for (const node of root.querySelectorAll(".icm-grid, .icm-list, .icm-folderlist, .icm-pager, .icm-batchbar"))
          node.remove();
      } else {
        paint();
      }
    }
  }, { threshold: 0 });
  const onPointerDown = (event) => {
    for (const card of root.querySelectorAll(".icm-notes-open")) {
      if (event.target instanceof Node && !card.contains(event.target)) {
        card.classList.remove("icm-notes-open");
        if (document.activeElement instanceof HTMLElement && card.contains(document.activeElement))
          document.activeElement.blur();
      }
    }
    if (!state.prefs.freezeWhileResizing || frozen)
      return;
    const target = event.target;
    const element = target instanceof HTMLElement ? target : null;
    const cursor = (() => {
      const at = document.elementFromPoint(event.clientX, event.clientY);
      return at ? getComputedStyle(at).cursor : "";
    })();
    const nearEdge = (() => {
      const box = root.getBoundingClientRect();
      if (box.width < 10)
        return false;
      return Math.abs(event.clientX - box.right) < 18 || Math.abs(event.clientX - box.left) < 18;
    })();
    const isGrip = Boolean(element?.closest('[class*="resize" i], [class*="grip" i], [data-resize-handle]'));
    if (!isGrip && !nearEdge && !/resize|col-resize|ew-resize/.test(cursor))
      return;
    const grid = root.querySelector(".icm-grid");
    if (!grid)
      return;
    frozen = true;
    frozenWidth = `${Math.round(grid.getBoundingClientRect().width)}px`;
    grid.style.width = frozenWidth;
    grid.style.maxWidth = frozenWidth;
    root.classList.add("icm-freezing");
  };
  const onPointerUp = () => {
    if (!frozen)
      return;
    frozen = false;
    frozenWidth = "";
    root.classList.remove("icm-freezing");
    for (const grid of root.querySelectorAll(".icm-grid")) {
      grid.style.width = "";
      grid.style.maxWidth = "";
    }
  };
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointerup", onPointerUp, true);
  document.addEventListener("pointercancel", onPointerUp, true);
  offScreenObserver.observe(root);
  const onKey = (event) => {
    if (!root.isConnected)
      return;
    if (event.key === "Escape") {
      if (state.showSettings) {
        state.showSettings = false;
        paint();
      } else if (state.batch) {
        state.batch = false;
        state.selection.clear();
        paint();
      }
    }
  };
  document.addEventListener("keydown", onKey);
  paint();
  return {
    root,
    paint,
    reload,
    refreshChats,
    setCollection: (mode) => {
      state.showSettings = false;
      state.favouritesOnly = mode === "favorites";
      state.folder = mode === "favorites" ? null : "";
      state.query = "";
      state.page = 0;
      paint();
    },
    adopt: (next, nextPrefs) => {
      state.settings = next;
      state.prefs = nextPrefs;
      state.cards = materialise(state.characters);
      state.page = 0;
      paint();
    },
    destroy: () => {
      disposed = true;
      chatRequest?.abort();
      for (const cleanup of cardGestures)
        cleanup();
      cardGestures.clear();
      for (const timer of timers)
        clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      document.removeEventListener("pointercancel", onPointerUp, true);
      try {
        offScreenObserver.disconnect();
      } catch {}
      closeMenus();
      for (const node of document.querySelectorAll(".icm-modalback"))
        node.remove();
    }
  };
}

// src/styles.ts
var PANEL_CSS = `

.icm {
  display: flex; flex-direction: column;
  flex: 1 1 auto; width: 100%; max-width: none; min-width: 0;
  height: 100%; min-height: 0; overflow: hidden;
  color: var(--lumiverse-text); font-size: 13px;
  --icm-card: 108px;
}
.icm-pad { padding: 4px 10px; }
.icm-hint { color: var(--lumiverse-text-muted,#999); font-size: 11px; }
.icm-err { color: var(--lumiverse-danger,#e5484d); font-size: 11px; }
.icm-pill { display: inline-block; padding: 0 5px; font-size: 10px; line-height: 16px; border-radius: 999px; border: 1px solid var(--lumiverse-border); color: var(--lumiverse-text-muted,#999); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.icm-count { flex: 0 0 auto; font-size: 11px; color: var(--lumiverse-text-muted,#999); }

/* ---- toolbar ---- */
.icm-toolbar { display: flex; align-items: center; gap: 6px; padding: 8px 10px 6px; flex: 0 0 auto; }
.icm-searchwrap { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; padding: 0 8px; height: 32px; background: var(--lumiverse-fill); border: 1px solid var(--lumiverse-border); border-radius: var(--lumiverse-radius); color: var(--lumiverse-text-muted,#999); }
.icm-searchwrap:focus-within { border-color: var(--lumiverse-primary); }
.icm-search { flex: 1; min-width: 0; height: 100%; padding: 0; font: inherit; font-size: 13px; color: var(--lumiverse-text); background: none; border: 0; outline: none; }
.icm-search::-webkit-search-cancel-button { display: none; }
.icm-iconbtn { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 30px; height: 30px; padding: 0; cursor: pointer; color: var(--lumiverse-text-muted,#999); background: var(--lumiverse-fill); border: 1px solid var(--lumiverse-border); border-radius: var(--lumiverse-radius); }
.icm-iconbtn:hover { color: var(--lumiverse-text); border-color: var(--lumiverse-primary); }
.icm-iconbtn.on { color: var(--lumiverse-primary); border-color: var(--lumiverse-primary); }
.icm-tools { display: flex; align-items: center; gap: 6px; padding: 0 10px 8px; flex: 0 0 auto; flex-wrap: wrap; }
.icm-select { min-width: 0; height: 28px; padding: 0 6px; font: inherit; font-size: 12px; color: var(--lumiverse-text); background: var(--lumiverse-fill); border: 1px solid var(--lumiverse-border); border-radius: var(--lumiverse-radius); cursor: pointer; }
.icm-scope { flex: 1 1 130px; max-width: 200px; }
.icm-seg { display: inline-flex; flex: 0 0 auto; border: 1px solid var(--lumiverse-border); border-radius: var(--lumiverse-radius); overflow: hidden; }
.icm-segbtn { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 26px; padding: 0; cursor: pointer; color: var(--lumiverse-text-muted,#999); background: var(--lumiverse-fill); border: 0; }
.icm-segbtn + .icm-segbtn { border-left: 1px solid var(--lumiverse-border); }
.icm-segbtn.on { color: var(--lumiverse-primary); background: var(--lumiverse-bg-elevated, #26262a); }
.icm-slider { flex: 1 1 90px; min-width: 70px; max-width: 180px; height: 26px; accent-color: var(--lumiverse-primary); cursor: pointer; }
.icm-btn { display: inline-flex; align-items: center; gap: 5px; padding: 5px 9px; font: inherit; font-size: 12px; cursor: pointer; color: var(--lumiverse-text); background: var(--lumiverse-fill); border: 1px solid var(--lumiverse-border); border-radius: var(--lumiverse-radius); white-space: nowrap; }
.icm-btn:hover:not([disabled]) { border-color: var(--lumiverse-primary); }
.icm-btn[disabled] { opacity: .45; cursor: default; }
.icm-primary { background: var(--lumiverse-primary); color: #000; border-color: var(--lumiverse-primary); font-weight: 600; }
.icm-mini { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 0; cursor: pointer; color: var(--lumiverse-text-muted,#999); background: rgba(0,0,0,.55); border: 0; border-radius: 5px; }
.icm-mini:hover { color: #fff; background: rgba(0,0,0,.8); }
.icm-danger:hover { color: var(--lumiverse-danger,#e5484d); }

/* ---- chips ---- */
.icm-chips { display: flex; gap: 5px; flex-wrap: wrap; align-items: center; flex: 0 0 auto; padding-bottom: 6px; }
.icm-chip { display: inline-flex; align-items: center; gap: 5px; padding: 2px 7px; font: inherit; font-size: 11px; cursor: pointer; border-radius: 999px; border: 1px solid var(--lumiverse-border); background: var(--lumiverse-fill); color: var(--lumiverse-text); }
.icm-chip-in { border-color: var(--lumiverse-primary); color: var(--lumiverse-primary); }
.icm-chip-out { opacity: .55; text-decoration: line-through; }
.icm-chipx { font-size: 10px; opacity: .8; }
.icm-chipbtn { padding: 2px 8px; font: inherit; font-size: 11px; cursor: pointer; color: var(--lumiverse-text-muted,#999); background: none; border: 0; }

/* ---- tag menu ---- */
.icm-tagmenu { flex: 0 0 auto; margin: 0 10px 8px; border: 1px solid var(--lumiverse-border); border-radius: var(--lumiverse-radius); background: var(--lumiverse-bg-elevated,#1c1c1f); overflow: hidden; }
.icm-tagscroll { max-height: 210px; overflow-y: auto; padding: 4px; }
.icm-tagrow { display: flex; align-items: center; gap: 8px; width: 100%; padding: 5px 7px; font: inherit; font-size: 12px; text-align: left; cursor: pointer; color: inherit; background: none; border: 0; border-radius: 5px; }
.icm-tagrow:hover { background: var(--lumiverse-fill); }
.icm-tagrow.in { color: var(--lumiverse-primary); background: var(--lumiverse-fill); }
.icm-tagrow.out { opacity: .5; text-decoration: line-through; }
.icm-tagname { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* ---- folders ---- */

.icm-crumbs { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; flex: 0 0 auto; padding-bottom: 4px; color: var(--lumiverse-text-muted,#999); }
.icm-crumb { padding: 2px 4px; font: inherit; font-size: 12px; cursor: pointer; color: var(--lumiverse-text-muted,#999); background: none; border: 0; border-radius: 4px; white-space: nowrap; max-width: 180px; overflow: hidden; text-overflow: ellipsis; }
.icm-breadcrumb-actions { margin-left:auto;display:inline-flex;align-items:center;gap:4px;flex:0 0 auto; }
.icm-breadcrumb-actions .icm-iconbtn { width:22px;height:22px;min-height:0;padding:0;flex:0 0 22px; }
.icm-subfolder-toggle.on { background:var(--lumiverse-primary-020,var(--lumiverse-fill));box-shadow:inset 0 0 0 1px currentColor; }
.icm-crumb:hover { color: var(--lumiverse-text); background: var(--lumiverse-fill); }
.icm-crumbs .icm-cur { color: var(--lumiverse-primary); font-weight: 600; }
.icm-crumbnote { font-size: 11px; color: var(--lumiverse-text-muted,#999); }
.icm-folderlist { display: flex; flex-direction: column; gap: 8px; flex: 0 0 auto; max-height: 34%; overflow-y: auto; }
.icm-frow { --icm-fs: 1; --icm-fh: calc(34px * var(--icm-fs)); position: relative; display: flex; align-items: center; gap: 2px; border-radius: var(--lumiverse-radius); min-height: var(--icm-fh); }
.icm-frow:hover { background: var(--lumiverse-fill); }
/* A folder's uploaded banner, drawn behind its own row. Pointer-events off so the
   row stays one clickable target; the wrapper's opacity is the strength slider. */
.icm-fface { position: absolute; inset: 0; border-radius: var(--lumiverse-radius); overflow: hidden; pointer-events: none; }
.icm-fface img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center; will-change: transform; }
.icm-frow > .icm-fopen, .icm-frow > .icm-facts { position: relative; }
.icm-fopen { flex: 1; min-width: 0; display: flex; align-items: center; gap: calc(8px * var(--icm-fs)); padding: calc(7px * var(--icm-fs)) 8px; font: inherit; font-size: 13px; text-align: left; cursor: pointer; color: inherit; background: none; border: 0; }
.icm-fopen svg { color: var(--lumiverse-text-muted,#999); flex: 0 0 auto; width: calc(14px * var(--icm-fs)); height: calc(14px * var(--icm-fs)); }
.icm-ficon {display:block;align-self:center;width:var(--icm-icon-size,20px);height:var(--icm-icon-size,20px);flex:0 0 auto;margin-block:0;border-radius:4px;object-fit:contain;}
.icm-fcustomicon,.icm-fpreviewicon{display:inline-flex;align-items:center;justify-content:center;align-self:center;flex:0 0 auto;width:var(--icm-icon-size,20px);height:var(--icm-icon-size,20px);font-size:var(--icm-icon-size,20px);line-height:1;}
.icm-count { font-size:11px; }
.icm-fname { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.icm-facts { display: flex; gap: 1px; padding-right: 4px; opacity: 0; }
.icm-frow:hover .icm-facts { opacity: 1; }
.icm-facts .icm-mini { background: none; }
.icm-facts .icm-mini:hover { background: var(--lumiverse-fill); }

/* ---- the grid ---- */
.icm-grid { flex: 1 1 auto; min-height: 0; overflow-y: auto; display: grid; gap: 10px; padding: 4px 10px 14px; align-content: start; }
.icm-card { position: relative; display: flex; flex-direction: column; justify-content:flex-end; gap:0; width:100%; min-width:0; min-height:220px; aspect-ratio:3 / 4; border:1px solid var(--lumiverse-border); border-radius:18px; overflow:hidden; background:var(--lumiverse-bg); box-shadow:0 2px 10px rgba(0,0,0,.12);
  /* Off-screen cards are not painted or laid out until scrolled to. With a large
     library this is what keeps a sidebar drag smooth; the intrinsic size keeps
     the scrollbar honest so nothing jumps when they come into view. */
  content-visibility: auto; contain-intrinsic-size: auto 220px; }
.icm-card.icm-view-compact .icm-cmeta { display: none; }
.icm-card.icm-view-compact .icm-cname { font-size: 10px; }
.icm-thumb { position:absolute;inset:0;width:100%;height:100%;min-height:0;aspect-ratio:auto;border-radius:inherit;overflow:visible;cursor:pointer;background:var(--lumiverse-fill);display:block; }
.icm-thumb::after {content:"";position:absolute;inset:35% 0 0;pointer-events:none;background:linear-gradient(to bottom,transparent,var(--lumiverse-bg) 88%);z-index:1;}
.icm-thumb > img { position: absolute; inset: 0; display: block; width: 100%; height: 100%; max-width: none; max-height: none; object-fit: cover; }
.icm-card:hover .icm-thumb { border-color: var(--lumiverse-primary); transition: background-color .12s, border-color .12s; }
.icm-card.icm-sel .icm-thumb { outline: 2px solid var(--lumiverse-primary); outline-offset: 1px; }
.icm-initial { font-size: 24px; color: var(--lumiverse-text-dim,#888); }
.icm-cname { font-size: 11px; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: center; }
.icm-cmeta { position:relative;z-index:2;padding:0 12px 5px;display: flex; gap: 3px; flex-wrap: wrap; justify-content: center; }
.icm-lsub { font-size: 10px; color: var(--lumiverse-text-muted,#999); }
.icm-ctools { z-index:3;position: absolute; left:10px; top:48px; bottom:auto; display:flex; gap: 3px; opacity: 0; }
.icm-card:hover .icm-ctools { opacity: 1; }
.icm-tick { position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; line-height: 20px; text-align: center; font-size: 12px; border-radius: 50%; background: var(--lumiverse-primary); color: #000; font-weight: 700; pointer-events: none; }
.icm-card .icm-star { z-index:3;position: absolute; top: 10px; right: 10px; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; padding: 0; cursor: pointer; color: #fff; background: rgba(0,0,0,.5); border: 0; border-radius: 50%; opacity: 0; }
.icm-card:hover .icm-star, .icm-card .icm-star.on { opacity: 1; }
.icm-card .icm-star.on { color: #ffd54a; }

/* ---- list view ---- */
.icm-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; padding: 2px 8px 12px; }
.icm-lrow { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: var(--lumiverse-radius); cursor: pointer; border: 1px solid transparent; }
.icm-lrow:hover { background: var(--lumiverse-fill); }
.icm-lrow.icm-sel { border-color: var(--lumiverse-primary); background: var(--lumiverse-fill); }
.icm-lthumb { flex: 0 0 auto; width: 34px; height: 46px; border-radius: 5px; overflow: hidden; position: relative; background: var(--lumiverse-fill); border: 1px solid var(--lumiverse-border); }
.icm-lthumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }.icm-lbody { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.icm-lname { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.icm-lmeta { display: flex; gap: 5px; align-items: center; }
.icm-lrow .icm-star { position: static; opacity: 0; width: 24px; height: 24px; background: none; color: var(--lumiverse-text-muted,#999); }
.icm-lrow:hover .icm-star, .icm-lrow .icm-star.on { opacity: 1; }
.icm-lrow .icm-star.on { color: #ffd54a; }

/* ---- batch ---- */
.icm-batchbar { display: flex; align-items: center; gap: 6px; padding: 8px 10px; flex: 0 0 auto; background: var(--lumiverse-bg-elevated,#1c1c1f); border-top: 1px solid var(--lumiverse-border); flex-wrap: wrap; }
.icm-batchcount { flex: 1; font-size: 12px; }
.icm-pager { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 8px; flex: 0 0 auto; }
.icm-empty { flex: 1; display: flex; align-items: center; justify-content: center; padding: 28px; color: var(--lumiverse-text-muted,#999); font-size: 12px; text-align: center; }

/* ---- context menu ---- */
.icm-menu { position: fixed; z-index: 2147483001; min-width: 190px; padding: 4px; background: var(--lumiverse-bg-elevated,#1c1c1f); border: 1px solid var(--lumiverse-border); border-radius: calc(var(--lumiverse-radius) + 1px); box-shadow: 0 12px 32px rgba(0,0,0,.5); display: flex; flex-direction: column; }
.icm-menuitem { display: flex; align-items: center; gap: 8px; padding: 6px 9px; font: inherit; font-size: 12px; text-align: left; cursor: pointer; color: inherit; background: none; border: 0; border-radius: 5px; }
.icm-menuitem:hover { background: var(--lumiverse-fill); }

/* ---- modal ---- */
.icm-modalback { position: fixed; inset: 0; z-index: 2147483000; background: rgba(0,0,0,.5); display: flex; align-items: center; justify-content: center; padding: 20px; }
.icm-modal { width: min(430px, 100%); max-height: 82vh; overflow-y: auto; display: flex; flex-direction: column; gap: 9px; padding: 13px; box-sizing: border-box; background: var(--lumiverse-bg-elevated,#1c1c1f); border: 1px solid var(--lumiverse-border); border-radius: calc(var(--lumiverse-radius) + 2px); box-shadow: 0 16px 48px rgba(0,0,0,.55); }
.icm-mtitle { font-weight: 600; font-size: 13px; }
.icm-mlist { display: flex; flex-direction: column; overflow-y: auto; min-height: 120px; max-height: 44vh; border: 1px solid var(--lumiverse-border); border-radius: var(--lumiverse-radius); }
.icm-mitem { padding: 6px 10px; font: inherit; font-size: 12px; text-align: left; cursor: pointer; color: inherit; background: none; border: 0; border-bottom: 1px solid var(--lumiverse-border); }
.icm-mitem:last-child { border-bottom: 0; }
.icm-mitem:hover { background: var(--lumiverse-fill); }
.icm-mitem-new { color: var(--lumiverse-primary); }
.icm-mfoot { display: flex; gap: 6px; justify-content: flex-end; }
.icm-mtext { font-size: 12.5px; line-height: 1.5; white-space: pre-line; }
.icm-suggest { display: flex; gap: 4px; flex-wrap: wrap; max-height: 92px; overflow-y: auto; }
.icm-suggest .icm-chip { cursor: pointer; }
.icm-mcheck { display: flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; }
.icm-mcheck input { accent-color: var(--lumiverse-primary); cursor: pointer; }
.icm-danger-solid { background: #b3383a; border-color: #b3383a; color: #fff; }
.icm-danger-solid:hover { background: #c94446; border-color: #c94446; }

/* ---- folder icon picker ---- */
.icm-fpreview { flex-shrink: 0; position: relative; display: flex; align-items: center; gap: 8px; padding: 6px 8px; min-height: 42px; border: 1px dashed var(--lumiverse-border); border-radius: var(--lumiverse-radius); overflow: hidden; }
.icm-fpreviewrow { position: relative; display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
/* The reframe box: the banner at a readable size, with a crosshair for the
   focus point. Drag to move it, the zoom slider to tighten the crop. */
.icm-crop { position: relative; flex: 0 0 132px; min-height: 132px; height: 132px; border: 1px solid var(--lumiverse-border); border-radius: var(--lumiverse-radius); overflow: hidden; cursor: grab; touch-action: none; background: var(--lumiverse-fill); }
.icm-crop { cursor: default; touch-action: auto; }
.icm-cropimg { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center; user-select: none; pointer-events: none; }
.icm-cropline { position: absolute; pointer-events: none; background: var(--lumiverse-primary); opacity: .85; box-shadow: 0 0 0 1px rgba(0,0,0,.5); }
.icm-cropline-x { left: 0; right: 0; height: 1px; }
.icm-cropline-y { top: 0; bottom: 0; width: 1px; }
.icm-crophint { position: absolute; left: 6px; bottom: 5px; padding: 1px 6px; font-size: 10px; border-radius: 999px; background: rgba(0,0,0,.55); color: #fff; pointer-events: none; }
.icm-mlabel { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--lumiverse-text-muted,#999); }
.icm-logorow { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.icm-sliderrow { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.icm-modal input[type="range"] { width: 100%; accent-color: var(--lumiverse-primary); }

.icm-fpreviewname { font-weight: 600; }
.icm-glyphgrid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; }
.icm-glyph { display: flex; align-items: center; justify-content: center; aspect-ratio: 1; padding: 0; font-size: 17px; cursor: pointer; background: var(--lumiverse-fill); border: 1px solid transparent; border-radius: 6px; }
.icm-glyph:hover { border-color: var(--lumiverse-border); }
.icm-glyph.on { border-color: var(--lumiverse-primary); background: var(--lumiverse-bg-elevated,#26262a); }
.icm-colorrow { display: flex; gap: 6px; flex-wrap: wrap; }
.icm-swatch { width: 20px; height: 20px; padding: 0; cursor: pointer; border: 1px solid var(--lumiverse-border); border-radius: 50%; }
.icm-swatch.on { outline: 2px solid var(--lumiverse-primary); outline-offset: 1px; }

/* ---- settings page ---- */
.icm-settingshead { display: flex; align-items: center; gap: 8px; padding: 10px 10px 6px; flex: 0 0 auto; }
.icm-settings { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 0 10px 16px; display: flex; flex-direction: column; gap: 14px; }
.icm-setgroup { display: flex; flex-direction: column; gap: 2px; }
.icm-setlabel { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--lumiverse-text-muted,#999); padding: 2px 0 4px; }
.icm-setrow { display: flex; align-items: center; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--lumiverse-border); cursor: pointer; }
.icm-setrow:last-child { border-bottom: 0; }
.icm-settext { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.icm-setrow input[type=checkbox] { flex: 0 0 auto; width: 16px; height: 16px; accent-color: var(--lumiverse-primary); cursor: pointer; }
.icm-setrow .icm-select { flex: 0 0 auto; width: 130px; }
.icm-setrow .icm-slider { flex: 0 0 120px; }
.icm-busy { padding: 0 10px; }
/* While the sidebar is dragged the grid holds its measured width and the cards
   stop being laid out; widths come back on release. contain:strict isolates the
   grid so the panel edge can move without touching cards. */
.icm.icm-freezing .icm-grid { contain: strict; }
.icm.icm-freezing .icm-card { content-visibility: hidden; }
`;

// src/persistence.ts
var ACCOUNT_KEYS = {
  library: "nativeCharacterManager.library.v1",
  preferences: "nativeCharacterManager.preferences.v1"
};
function objectValue(value) {
  if (value == null)
    return;
  if (typeof value === "string")
    value = JSON.parse(value);
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Saved settings are not an object");
  return value;
}
var canonical = (value) => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])])) : value;
function createAccountSettings(legacy, request = fetch) {
  const url = (bucket) => "/api/v1/settings/" + encodeURIComponent(ACCOUNT_KEYS[bucket]);
  const read = async (bucket) => {
    const response = await request(url(bucket), { credentials: "same-origin", cache: "no-store" });
    if (response.status === 404)
      return;
    if (!response.ok)
      throw new Error(`Loading settings failed (${response.status})`);
    const row = await response.json();
    return objectValue(row.value);
  };
  const save = async (bucket, value) => {
    const snapshot = structuredClone(value);
    const response = await request(url(bucket), {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: snapshot })
    });
    if (!response.ok)
      throw new Error(`Saving settings failed (${response.status})`);
    const confirmed = await read(bucket);
    if (JSON.stringify(canonical(confirmed)) !== JSON.stringify(canonical(snapshot)))
      throw new Error("The server did not retain the saved settings");
  };
  return {
    save,
    async load(bucket) {
      const value = await read(bucket);
      if (value !== undefined)
        return value;
      const prior = objectValue(await legacy.get("manager:" + bucket));
      if (prior !== undefined)
        await save(bucket, prior);
      return prior;
    }
  };
}

// src/frontend.ts
var LIBRARY_KEY = "library";
var PREFERENCES_KEY = "preferences";
var CSS = `
  [data-spindle-drawer-tab="characters"].ncm-mounted{display:flex!important;flex-direction:column;min-height:0}
  .ncm-mounted:not(.ncm-original-mode)>[data-ncm-original]{display:none!important}
  .ncm-mounted.ncm-original-mode>[data-ncm-original]{flex:1 1 auto;min-height:0}
  .ncm-host{display:flex;flex:1 1 auto;flex-direction:column;min-height:0;width:100%}
  .ncm-original-mode>.ncm-host{flex:0 0 auto}
  .ncm-bar{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 10px;border-bottom:1px solid var(--lumiverse-border);flex:0 0 auto;font-size:11px;line-height:1.4;color:var(--lumiverse-text-dim)}
  .ncm-bar button{font:inherit;color:var(--lumiverse-text);background:var(--lumiverse-bg-elevated);border:1px solid var(--lumiverse-border);border-radius:5px;padding:5px 8px;cursor:pointer}
  .ncm-content{display:flex;flex:1 1 auto;flex-direction:column;min-height:0;width:100%}
  .ncm-original-mode .ncm-content{display:none}
  .icm .ncm-card-info{position:relative;z-index:2;display:flex;flex-direction:column;gap:2px;min-width:0;padding:12px 12px 5px}
  .icm-card .icm-cname{text-align:left;font-size:14px;font-weight:600}
  html .icm-card>.stp-ikarus-card-host>.stp-card-extra{position:relative;z-index:2;margin:0;padding:0 12px 12px;gap:6px}
  .icm .icm-card>.stp-ikarus-card-host{display:contents}
  .icm .ncm-creator{font-size:10px;color:var(--lumiverse-text-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .icm .ncm-creator>.icm-lmeta{display:inline-flex;margin-left:6px;vertical-align:middle}
  .icm .ncm-list-actions{display:flex;gap:4px;align-items:center;flex:0 0 auto}
  .icm .ncm-edit{display:inline-flex;align-items:center;justify-content:center;opacity:1;flex:0 0 auto;cursor:pointer}
  .icm .icm-thumb>.ncm-edit{position:absolute;top:10px;left:10px;right:auto;width:30px;height:30px;border-radius:50%;z-index:3}
  .icm-card .icm-ctools{left:10px;top:48px;bottom:auto;opacity:1}
  .icm-card .icm-ctools>.icm-mini{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;min-width:30px;min-height:30px;padding:0;border:0;border-radius:50%}
  .icm-card .ncm-edit,.icm-card .icm-ctools>.icm-mini{background:rgba(0,0,0,.58);color:#fff}
  .icm-card .ncm-edit svg,.icm-card .icm-ctools>.icm-mini svg{width:14px;height:14px;opacity:1;visibility:visible;color:inherit;stroke:currentColor;fill:none}
  .ncm-collections{display:inline-flex;gap:0;flex:0 0 auto;border:1px solid var(--lumiverse-border);border-radius:6px;overflow:hidden}
  .ncm-bar .ncm-collections button{display:flex;align-items:center;justify-content:center;width:28px;height:26px;padding:0;border:0;border-radius:0;background:transparent}
  .ncm-bar .ncm-collections button+button{border-left:1px solid var(--lumiverse-border)}
  .ncm-bar .ncm-collections button[aria-pressed="true"]{background:var(--lumiverse-primary-020,var(--lumiverse-fill));color:var(--lumiverse-primary)}
  .ncm-collections svg{width:13px;height:13px}
  .ncm-group-mode [data-ncm-original] [class*="_filterTabs_"]{display:none!important}
  .ncm-group-status:empty{display:none}
  .ncm-save-status:empty{display:none}.ncm-save-status{padding:5px 10px;font-size:11px;color:var(--lumiverse-text-dim)}.ncm-save-status[data-state="error"]{color:var(--lumiverse-danger,#b33)}
  /* One tools row; narrow drawers can scroll it without hiding controls. */
  .ncm-content .icm-tools{flex-wrap:nowrap!important;overflow-x:auto;overflow-y:hidden;max-width:100%;min-width:0;gap:4px;scrollbar-width:thin}
  .ncm-content .icm-tools>.icm-scope{flex:1 1 76px!important;min-width:40px!important;max-width:90px!important;width:76px!important}
  .ncm-content .icm-tools>select[title="Sort by"]{flex:0 1 76px;min-width:60px!important;max-width:76px;width:76px}
  .ncm-content .icm-tools>.icm-iconbtn{width:28px;height:28px}
  .ncm-content .icm-tools .icm-segbtn{width:26px}
  /* Natural row heights are required for theme grids with many cards. The
     original virtualizer's sizing/containment assumptions do not apply here. */
  .ncm-content .icm-grid{grid-auto-rows:max-content!important;align-items:start!important;contain:none!important}
  .ncm-content .icm-card{content-visibility:visible!important;contain:none!important;contain-intrinsic-size:none!important;align-self:start!important}
  .ncm-content .icm-lrow{flex:0 0 auto!important}
  /* Override native-theme zero row gaps in both browser layouts. */
  html body .ncm-mounted .ncm-content .icm>.icm-grid{row-gap:14px!important;column-gap:12px!important}
  html body .ncm-mounted .ncm-content .icm>.icm-list{row-gap:14px!important}
  /* Keep category colors stored in Shared Tag Picker; use one palette for the
     browser's filter chips. Filter states use outlines/strikethrough instead. */
  .ncm-mounted .stp-library .stp-filter-tag{
    --stp-tag-color:var(--lumiverse-primary)!important;
    background:var(--faye-tb-char,var(--lumiverse-primary-020,var(--lumiverse-bg-elevated)))!important;
    border-color:var(--faye-periwinkle-light,var(--lumiverse-border))!important;
    color:var(--faye-text,var(--lumiverse-text))!important;
    -webkit-text-fill-color:var(--faye-text,var(--lumiverse-text))!important;
  }
  .ncm-mounted .stp-library .stp-filter-tag[data-state="include"]{box-shadow:inset 0 0 0 1px var(--lumiverse-primary);font-weight:700}
  .ncm-mounted .stp-library .stp-filter-tag[data-state="exclude"]{border-style:dashed!important;text-decoration:line-through!important}
  .icm .icm-cmeta:has([data-stp-replaced-tag]):not(:has(.icm-lsub)):not(:has(.icm-pill:not([data-stp-replaced-tag]))){display:none}
  @media(max-width:600px){
    .ncm-content .icm-toolbar{padding:3px 10px 2px!important;gap:4px!important}
    .ncm-content .icm-toolbar .icm-searchwrap{height:26px!important;min-height:0!important;padding-block:0!important}
    .ncm-content .icm-toolbar .icm-search{font-size:11px!important;min-height:0!important;padding-block:0!important;line-height:normal!important}
    .ncm-content .icm-toolbar .icm-iconbtn,.ncm-content .icm-tools>.icm-iconbtn{width:26px!important;height:26px!important;min-height:0!important;padding:0!important}
    .ncm-content .icm-tools{padding:0 10px 3px!important;gap:3px!important}
    .ncm-content .icm-tools .icm-select{height:25px!important;min-height:0!important;font-size:10px!important;padding-block:0!important}
    .ncm-content .icm-tools .icm-segbtn{height:23px!important;min-height:0!important;padding:0!important}
  }
  @media(hover:none){.icm .icm-ctools,.icm .icm-card .icm-star{opacity:1}}
`;
var icon = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
var collections = `<div class="ncm-collections" role="group" aria-label="Character collections">
  <button type="button" data-ncm-collection="all" title="All characters" aria-label="All characters" aria-pressed="true">${icon('<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>')}</button>
  <button type="button" data-ncm-collection="favorites" title="Favourites" aria-label="Favourites" aria-pressed="false">${icon('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>')}</button>
  <button type="button" data-ncm-collection="groups" title="Group chats" aria-label="Group chats" aria-pressed="false">${icon('<circle cx="9" cy="8" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M21 21v-2a6 6 0 0 0-3-5.2"/>')}</button>
</div>`;
async function setup(ctx) {
  let disposed = false;
  let settings = sanitizePanelSettings({});
  let prefs = sanitizePrefs({});
  let pendingWrite = Promise.resolve();
  const offStyle = ctx.dom.addStyle(PANEL_CSS + CSS);
  const mounts = new Map;
  const warn = (error) => console.warn("[native_character_manager]", error);
  const accountSettings = createAccountSettings(ctx.settings);
  const saveErrors = new Map;
  let pendingSaves = 0;
  const updateSaveStatus = () => {
    const message = saveErrors.size ? "Settings could not be saved: " + [...saveErrors.values()].join("; ") : pendingSaves ? "Saving settings…" : "";
    for (const mount of mounts.values()) {
      const status = mount.wrapper.querySelector(".ncm-save-status");
      status.textContent = message;
      status.dataset.state = saveErrors.size ? "error" : "pending";
      status.setAttribute("role", saveErrors.size ? "alert" : "status");
    }
  };
  const save = (key, value) => {
    const snapshot = structuredClone(value);
    pendingSaves += 1;
    updateSaveStatus();
    pendingWrite = pendingWrite.catch(warn).then(() => accountSettings.save(key, snapshot)).then(() => {
      saveErrors.delete(key);
      updateSaveStatus();
    }).catch((error) => {
      warn(error);
      saveErrors.set(key, String(error));
    }).finally(() => {
      pendingSaves -= 1;
      updateSaveStatus();
    });
  };
  try {
    const stored = await Promise.all([accountSettings.load(LIBRARY_KEY), accountSettings.load(PREFERENCES_KEY)]);
    settings = sanitizePanelSettings(stored[0]);
    prefs = sanitizePrefs(stored[1]);
  } catch (error) {
    offStyle();
    throw new Error("Saved Character Manager settings could not be loaded. The original Characters tab was left intact so saved settings cannot be overwritten with defaults. " + String(error));
  }
  if (disposed) {
    offStyle();
    return () => {};
  }
  if (!ctx.host?.surfaces?.invoke) {
    offStyle();
    throw new Error("Native Character Manager needs Lumiverse with ctx.host.surfaces.invoke support. The original Characters tab was left intact.");
  }
  const openEditor = (id) => ctx.host.surfaces.invoke({ kind: "modal", id: "character_editor" }, { id });
  let queued = false;
  const scan = () => {
    queued = false;
    if (disposed)
      return;
    for (const [root, mount] of mounts)
      if (!root.isConnected || !mount.wrapper.isConnected || !mount.original.isConnected)
        mount.destroy();
    for (const root of document.querySelectorAll('[data-spindle-drawer-tab="characters"]')) {
      if (mounts.has(root))
        continue;
      const original = [...root.children].find((child) => child instanceof HTMLElement && !child.hasAttribute("data-spindle-ext") && !child.classList.contains("ncm-host"));
      if (!original)
        continue;
      const wrapper = ctx.dom.inject(root, `<div class="ncm-bar">${collections}<button class="ncm-original-toggle" type="button" aria-pressed="false">Original view · import &amp; tools</button></div><div class="ncm-save-status" role="alert"></div><div class="ncm-group-status" role="status"></div><div class="ncm-content"></div>`, "afterbegin");
      wrapper.classList.add("ncm-host");
      const host = mountPanel((patch) => {
        settings = sanitizePanelSettings({ ...settings, ...patch });
        save(LIBRARY_KEY, settings);
      }, (patch) => {
        prefs = sanitizePrefs({ ...prefs, ...patch });
        save(PREFERENCES_KEY, prefs);
      }, { settings, prefs }, { openEditor, persistSettings: async () => {
        await pendingWrite;
        if (saveErrors.size)
          throw new Error([...saveErrors.values()].join("; "));
      } });
      wrapper.querySelector(".ncm-content").appendChild(host.root);
      original.setAttribute("data-ncm-original", "");
      root.classList.add("ncm-mounted");
      const toggle = wrapper.querySelector(".ncm-original-toggle");
      const collectionButtons = [...wrapper.querySelectorAll("[data-ncm-collection]")];
      let managerCollection = "all";
      const markCollection = (mode) => {
        for (const button of collectionButtons)
          button.setAttribute("aria-pressed", String(button.dataset.ncmCollection === mode));
      };
      const updateToggle = () => {
        const native = root.classList.contains("ncm-original-mode");
        toggle.textContent = native ? "Return to Character Manager" : "Original view · import & tools";
        toggle.setAttribute("aria-pressed", String(native));
      };
      for (const button of collectionButtons)
        button.addEventListener("click", () => {
          const mode = button.dataset.ncmCollection;
          wrapper.querySelector(".ncm-group-status").textContent = "";
          if (mode === "groups") {
            const nativeGroups = original.querySelector('[class*="_filterTabs_"] button:has(svg.lucide-users-round)');
            root.classList.add("ncm-original-mode");
            if (nativeGroups) {
              nativeGroups.click();
              root.classList.add("ncm-group-mode");
            } else {
              root.classList.remove("ncm-group-mode");
              wrapper.querySelector(".ncm-group-status").textContent = "Choose Group chats in the native tools below.";
            }
            markCollection("groups");
          } else {
            managerCollection = mode === "favorites" ? "favorites" : "all";
            root.classList.remove("ncm-original-mode", "ncm-group-mode");
            markCollection(managerCollection);
            host.setCollection(managerCollection);
            host.reload();
          }
          updateToggle();
        });
      toggle.addEventListener("click", () => {
        const native = root.classList.toggle("ncm-original-mode");
        root.classList.remove("ncm-group-mode");
        wrapper.querySelector(".ncm-group-status").textContent = "";
        markCollection(managerCollection);
        updateToggle();
        if (!native)
          host.reload();
      });
      const destroy = () => {
        host.destroy();
        ctx.dom.uninject(wrapper);
        original.removeAttribute("data-ncm-original");
        root.classList.remove("ncm-mounted", "ncm-original-mode", "ncm-group-mode");
        mounts.delete(root);
      };
      mounts.set(root, { host, wrapper, original, destroy });
      updateSaveStatus();
      host.reload();
    }
  };
  const observer = new MutationObserver(() => {
    if (!queued && !disposed) {
      queued = true;
      queueMicrotask(scan);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true });
  const offs = [];
  let activityTimer;
  const refreshActivity = () => {
    clearTimeout(activityTimer);
    activityTimer = setTimeout(() => {
      if (!disposed)
        for (const mount of mounts.values())
          mount.host.refreshChats();
    }, 200);
  };
  for (const name of ["MESSAGE_SENT", "MESSAGE_EDITED", "MESSAGE_DELETED", "MESSAGE_SWIPED", "GENERATION_ENDED", "GENERATION_STOPPED", "CHAT_CREATED", "CHAT_DELETED", "CHAT_CHANGED"]) {
    if (ctx.events?.on)
      offs.push(ctx.events.on(name, refreshActivity));
  }
  for (const name of ["CHARACTER_CREATED", "CHARACTER_EDITED", "CHARACTER_DELETED", "CHARACTER_DUPLICATED", "CHARACTER_LIBRARY_CHANGED"]) {
    if (ctx.events?.on)
      offs.push(ctx.events.on(name, () => {
        for (const mount of mounts.values())
          mount.host.reload();
      }));
  }
  scan();
  return () => {
    disposed = true;
    observer.disconnect();
    clearTimeout(activityTimer);
    for (const mount of [...mounts.values()])
      mount.destroy();
    for (const off of offs)
      off();
    offStyle();
  };
}
export {
  setup
};
