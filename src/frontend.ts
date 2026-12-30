import { mountPanel, type PanelHost } from './panel'
import { sanitizePanelSettings } from './folders'
import { sanitizePrefs } from './prefs'
import { PANEL_CSS } from './styles'
import { createAccountSettings, type SettingsBucket } from './persistence'

// Bucket labels map to stable account keys in persistence.ts.
const LIBRARY_KEY = 'library'
const PREFERENCES_KEY = 'preferences'

const CSS = `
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
`

const icon = (paths: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`
const collections = `<div class="ncm-collections" role="group" aria-label="Character collections">
  <button type="button" data-ncm-collection="all" title="All characters" aria-label="All characters" aria-pressed="true">${icon('<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>')}</button>
  <button type="button" data-ncm-collection="favorites" title="Favourites" aria-label="Favourites" aria-pressed="false">${icon('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>')}</button>
  <button type="button" data-ncm-collection="groups" title="Group chats" aria-label="Group chats" aria-pressed="false">${icon('<circle cx="9" cy="8" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M21 21v-2a6 6 0 0 0-3-5.2"/>')}</button>
</div>`

export async function setup(ctx: any): Promise<() => void> {
  let disposed = false
  let settings = sanitizePanelSettings({})
  let prefs = sanitizePrefs({})
  let pendingWrite = Promise.resolve()
  const offStyle = ctx.dom.addStyle(PANEL_CSS + CSS)
  const mounts = new Map<HTMLElement, { host: PanelHost; wrapper: HTMLElement; original: HTMLElement; destroy: () => void }>()
  const warn = (error: unknown) => console.warn('[native_character_manager]', error)
  const accountSettings = createAccountSettings(ctx.settings)
  const saveErrors = new Map<string, string>()
  let pendingSaves = 0
  const updateSaveStatus = () => {
    const message = saveErrors.size ? 'Settings could not be saved: ' + [...saveErrors.values()].join('; ') : pendingSaves ? 'Saving settings…' : ''
    for (const mount of mounts.values()) {
      const status = mount.wrapper.querySelector<HTMLElement>('.ncm-save-status')!
      status.textContent = message; status.dataset.state = saveErrors.size ? 'error' : 'pending'
      status.setAttribute('role', saveErrors.size ? 'alert' : 'status')
    }
  }
  const save = (key: SettingsBucket, value: unknown) => {
    const snapshot = structuredClone(value)
    pendingSaves += 1; updateSaveStatus()
    pendingWrite = pendingWrite.catch(warn).then(() => accountSettings.save(key, snapshot)).then(() => {
      saveErrors.delete(key); updateSaveStatus()
    }).catch((error: unknown) => {
      warn(error); saveErrors.set(key, String(error))
    }).finally(() => { pendingSaves -= 1; updateSaveStatus() })
  }
  try {
    const stored = await Promise.all([accountSettings.load(LIBRARY_KEY), accountSettings.load(PREFERENCES_KEY)])
    settings = sanitizePanelSettings(stored[0]); prefs = sanitizePrefs(stored[1])
  } catch (error) {
    offStyle()
    throw new Error('Saved Character Manager settings could not be loaded. The original Characters tab was left intact so saved settings cannot be overwritten with defaults. ' + String(error))
  }
  if (disposed) { offStyle(); return () => {} }
  if (!ctx.host?.surfaces?.invoke) {
    offStyle()
    throw new Error('Native Character Manager needs Lumiverse with ctx.host.surfaces.invoke support. The original Characters tab was left intact.')
  }
  const openEditor = (id: string) => ctx.host.surfaces.invoke({ kind: 'modal', id: 'character_editor' }, { id })
  let queued = false
  const scan = () => {
    queued = false
    if (disposed) return
    for (const [root, mount] of mounts) if (!root.isConnected || !mount.wrapper.isConnected || !mount.original.isConnected) mount.destroy()
    for (const root of document.querySelectorAll<HTMLElement>('[data-spindle-drawer-tab="characters"]')) {
      if (mounts.has(root)) continue
      const original = [...root.children].find(child => child instanceof HTMLElement && !child.hasAttribute('data-spindle-ext') && !child.classList.contains('ncm-host')) as HTMLElement | undefined
      if (!original) continue
      const wrapper = ctx.dom.inject(root, `<div class="ncm-bar">${collections}<button class="ncm-original-toggle" type="button" aria-pressed="false">Original view · import &amp; tools</button></div><div class="ncm-save-status" role="alert"></div><div class="ncm-group-status" role="status"></div><div class="ncm-content"></div>`, 'afterbegin') as HTMLElement
      wrapper.classList.add('ncm-host')
      const host = mountPanel(patch => {
        settings = sanitizePanelSettings({ ...settings, ...patch }); save(LIBRARY_KEY, settings)
      }, patch => {
        prefs = sanitizePrefs({ ...prefs, ...patch }); save(PREFERENCES_KEY, prefs)
      }, { settings, prefs }, { openEditor, persistSettings: async () => {
        await pendingWrite
        if (saveErrors.size) throw new Error([...saveErrors.values()].join('; '))
      } })
      wrapper.querySelector('.ncm-content')!.appendChild(host.root)
      original.setAttribute('data-ncm-original', '')
      root.classList.add('ncm-mounted')
      const toggle = wrapper.querySelector<HTMLButtonElement>('.ncm-original-toggle')!
      const collectionButtons = [...wrapper.querySelectorAll<HTMLButtonElement>('[data-ncm-collection]')]
      let managerCollection: 'all' | 'favorites' = 'all'
      const markCollection = (mode: string) => {
        for (const button of collectionButtons) button.setAttribute('aria-pressed', String(button.dataset.ncmCollection === mode))
      }
      const updateToggle = () => {
        const native = root.classList.contains('ncm-original-mode')
        toggle.textContent = native ? 'Return to Character Manager' : 'Original view · import & tools'
        toggle.setAttribute('aria-pressed', String(native))
      }
      for (const button of collectionButtons) button.addEventListener('click', () => {
        const mode = button.dataset.ncmCollection
        wrapper.querySelector('.ncm-group-status')!.textContent = ''
        if (mode === 'groups') {
          // Drive Lumiverse's real group-chat tab, preserving its search,
          // creation, opening and deletion UI rather than copying chat data.
          const nativeGroups = original.querySelector<HTMLButtonElement>('[class*="_filterTabs_"] button:has(svg.lucide-users-round)')
          root.classList.add('ncm-original-mode')
          if (nativeGroups) { nativeGroups.click(); root.classList.add('ncm-group-mode') }
          else {
            root.classList.remove('ncm-group-mode')
            wrapper.querySelector('.ncm-group-status')!.textContent = 'Choose Group chats in the native tools below.'
          }
          markCollection('groups')
        } else {
          managerCollection = mode === 'favorites' ? 'favorites' : 'all'
          root.classList.remove('ncm-original-mode', 'ncm-group-mode')
          markCollection(managerCollection)
          host.setCollection(managerCollection)
          void host.reload()
        }
        updateToggle()
      })
      toggle.addEventListener('click', () => {
        const native = root.classList.toggle('ncm-original-mode')
        root.classList.remove('ncm-group-mode')
        wrapper.querySelector('.ncm-group-status')!.textContent = ''
        markCollection(managerCollection)
        updateToggle()
        if (!native) void host.reload()
      })
      const destroy = () => {
        host.destroy(); ctx.dom.uninject(wrapper)
        original.removeAttribute('data-ncm-original')
        root.classList.remove('ncm-mounted', 'ncm-original-mode', 'ncm-group-mode')
        mounts.delete(root)
      }
      mounts.set(root, { host, wrapper, original, destroy })
      updateSaveStatus()
      void host.reload()
    }
  }
  const observer = new MutationObserver(() => { if (!queued && !disposed) { queued = true; queueMicrotask(scan) } })
  observer.observe(document.body, { subtree: true, childList: true })
  const offs: Array<() => void> = []
  let activityTimer: ReturnType<typeof setTimeout> | undefined
  const refreshActivity = () => {
    clearTimeout(activityTimer)
    activityTimer = setTimeout(() => {
      if (!disposed) for (const mount of mounts.values()) void mount.host.refreshChats()
    }, 200)
  }
  for (const name of ['MESSAGE_SENT', 'MESSAGE_EDITED', 'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'GENERATION_ENDED', 'GENERATION_STOPPED', 'CHAT_CREATED', 'CHAT_DELETED', 'CHAT_CHANGED']) {
    if (ctx.events?.on) offs.push(ctx.events.on(name, refreshActivity))
  }
  for (const name of ['CHARACTER_CREATED', 'CHARACTER_EDITED', 'CHARACTER_DELETED', 'CHARACTER_DUPLICATED', 'CHARACTER_LIBRARY_CHANGED']) {
    if (ctx.events?.on) offs.push(ctx.events.on(name, () => { for (const mount of mounts.values()) void mount.host.reload() }))
  }
  scan()
  return () => {
    disposed = true; observer.disconnect()
    clearTimeout(activityTimer)
    for (const mount of [...mounts.values()]) mount.destroy()
    for (const off of offs) off()
    offStyle()
  }
}
