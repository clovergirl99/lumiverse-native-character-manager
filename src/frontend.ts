import { mountPanel, type PanelHost } from './panel'
import { sanitizePanelSettings } from './folders'
import { sanitizePrefs } from './prefs'
import { PANEL_CSS } from './styles'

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
  .icm .ncm-card-info{display:flex;flex-direction:column;gap:2px;min-width:0}
  .icm .icm-card>.stp-ikarus-card-host{display:contents}
  .icm .ncm-creator{font-size:10px;color:var(--lumiverse-text-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .icm .ncm-creator>.icm-lmeta{display:inline-flex;margin-left:6px;vertical-align:middle}
  .icm .ncm-list-actions{display:flex;gap:4px;align-items:center;flex:0 0 auto}
  .icm .ncm-edit{display:inline-flex;align-items:center;justify-content:center;opacity:1;flex:0 0 auto;cursor:pointer}
  .icm .icm-thumb>.ncm-edit{position:absolute;top:3px;right:29px}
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
  @media(hover:none){.icm .icm-ctools,.icm .icm-card .icm-star{opacity:1}}
`

export async function setup(ctx: any): Promise<() => void> {
  let disposed = false
  let settings = sanitizePanelSettings({})
  let prefs = sanitizePrefs({})
  let pendingWrite = Promise.resolve()
  const offStyle = ctx.dom.addStyle(PANEL_CSS + CSS)
  const mounts = new Map<HTMLElement, { host: PanelHost; wrapper: HTMLElement; original: HTMLElement; destroy: () => void }>()
  const warn = (error: unknown) => console.warn('[native_character_manager]', error)
  const save = (key: string, value: unknown) => {
    const snapshot = structuredClone(value)
    pendingWrite = pendingWrite.catch(warn).then(() => ctx.settings.set(key, snapshot))
    pendingWrite.catch(warn)
  }
  try {
    const stored = await Promise.all([ctx.settings.get('library'), ctx.settings.get('preferences')])
    settings = sanitizePanelSettings(stored[0]); prefs = sanitizePrefs(stored[1])
  } catch (error) { warn(error) }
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
      const wrapper = ctx.dom.inject(root, '<div class="ncm-bar"><span>Character Manager</span><button type="button" aria-pressed="false">Original view · import &amp; tools</button></div><div class="ncm-content"></div>', 'afterbegin') as HTMLElement
      wrapper.classList.add('ncm-host')
      const host = mountPanel(patch => {
        settings = sanitizePanelSettings({ ...settings, ...patch }); save('library', settings)
      }, patch => {
        prefs = sanitizePrefs({ ...prefs, ...patch }); save('preferences', prefs)
      }, { settings, prefs }, { openEditor })
      wrapper.querySelector('.ncm-content')!.appendChild(host.root)
      original.setAttribute('data-ncm-original', '')
      root.classList.add('ncm-mounted')
      const toggle = wrapper.querySelector('button')!
      toggle.addEventListener('click', () => {
        const native = root.classList.toggle('ncm-original-mode')
        toggle.textContent = native ? 'Return to Character Manager' : 'Original view · import & tools'
        toggle.setAttribute('aria-pressed', String(native))
        if (!native) void host.reload()
      })
      const destroy = () => {
        host.destroy(); ctx.dom.uninject(wrapper)
        original.removeAttribute('data-ncm-original')
        root.classList.remove('ncm-mounted', 'ncm-original-mode')
        mounts.delete(root)
      }
      mounts.set(root, { host, wrapper, original, destroy })
      void host.reload()
    }
  }
  const observer = new MutationObserver(() => { if (!queued && !disposed) { queued = true; queueMicrotask(scan) } })
  observer.observe(document.body, { subtree: true, childList: true })
  const offs: Array<() => void> = []
  for (const name of ['CHARACTER_CREATED', 'CHARACTER_EDITED', 'CHARACTER_DELETED', 'CHARACTER_DUPLICATED', 'CHARACTER_LIBRARY_CHANGED']) {
    if (ctx.events?.on) offs.push(ctx.events.on(name, () => { for (const mount of mounts.values()) void mount.host.reload() }))
  }
  scan()
  return () => {
    disposed = true; observer.disconnect()
    for (const mount of [...mounts.values()]) mount.destroy()
    for (const off of offs) off()
    offStyle()
  }
}
