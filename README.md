# Native Character Manager

## v1.5.1 — folder banner spacing

Folder rows have an 8px vertical gap on desktop and mobile, keeping adjacent banners visually separate. Individual and synced folder heights still control the rows themselves.

## v1.5.0 — per-folder height, height sync and strength reset

Each folder's **Icon and colour** menu now includes a numeric **Folder height** control (pixels) and **Reset height**. Reset removes the individual override and restores normal panel/theme sizing. Height changes keep name/count text and icon sizing independent.

Enable **Sync all folder heights** to use one height across every folder, including nested and newly created folders. The shared height and sync choice persist. Disable sync to restore individual folder heights; their values are kept while sync is enabled. Changes apply when you save the menu.

**Reset logo strength** restores the default 35% opacity in the preview and saved banner.

## v1.4.1 — visible position reset and complete folder colours

**Reset position** is directly beneath the horizontal and vertical banner sliders. The colour palette now has actual **White** and **Black** choices; **No colour** is marked with × instead of looking like a white swatch. A chosen colour applies to the folder name, built-in default folder icon, and count in both the preview and the saved row, including themes that set their own text/icon colours. Custom emoji and uploaded icon images are not recoloured.

## v1.4.0 — banner sliders and optional character images

Open a folder's **Icon and colour** menu to choose **No banner**, **Uploaded image**, **First character in the list**, or **Choose a character**. Both character choices include every nested folder. The first-character option follows current sorting; a specific character is saved by stable ID, with folder paths shown in the picker. Character banners are opt-in per folder.

Use **Horizontal banner position** and **Vertical banner position** sliders instead of dragging, alongside the existing zoom, strength and Reset position controls. The preview updates live and positions save with each folder. Existing uploads, icons, colors and saved crop settings remain compatible.

## v1.3.14 — narrower toolbar dropdowns

The search-scope dropdown is smaller and can shrink in a narrow drawer. The sort dropdown is compact too, leaving room for the view and action buttons without a horizontal scrollbar at normal phone and sidebar widths.

## v1.3.13 — fix banner repositioning at 1×

Dragging a custom folder banner now moves the image even in directions where it exactly fits the crop area and `object-position` alone cannot move it. Direct movement is saved with the folder and used in the editor, live preview and actual banner. The control accounts for UI scaling, supports mouse and touch, and includes **Reset position**. Existing saved focus and zoom remain compatible; automatic avatar banners stay removed.

## v1.3.12 — remove automatic avatar banners

Folder rows now show only banners you explicitly assign. Character avatars are no longer used as fallback banners. Existing custom banners, crops, icons, colors and saved settings are preserved.

## v1.3.11 — stretch automatic avatars across the banner

Automatic avatar banners show the full image stretched across the entire folder row using `object-fit: fill`. This keeps the whole portrait visible with no cropped edges or unfilled sides. Custom uploaded banners retain their saved crop and zoom.

## v1.3.10 — medium automatic portrait crop

Automatic folder avatars now use a top-center portrait crop at three times the folder row's height. This makes the portrait larger than a full-height thumbnail while avoiding the extreme enlargement caused by filling a wide banner. Uploaded banner crops are unchanged.

## v1.3.9 — fit automatic portraits without cropping

Automatic avatar banners now use `object-fit: contain` with a top-center position. The portrait fits the folder row's height instead of being enlarged to fill the entire wide banner. Custom uploaded banners retain their original cover, focus and zoom settings.

## v1.3.8 — automatic folder banners

Folders without an uploaded banner use the first available character avatar in their current card order, positioned at the top center. Direct members take priority; a parent containing only subfolders can use its first descendant. Empty folders keep their plain appearance. Custom banners retain their saved focus and zoom. Automatic banners are derived from the folder contents without writing or replacing any saved folder style.

## v1.3.7 — Recent conversation activity

**Recent** now uses the latest activity across a character's chats and branches, instead of the character card's edit time. Sending a message, generating a reply or swiping refreshes the order automatically. Characters without chats stay after those with activity when sorting newest first.

## v1.3.6 — inline mobile creator notes

Holding a character card now reveals its inline creator notes instead of opening a modal dialog. Tapping still opens the chat; tapping outside clears the inline preview. Tag areas no longer trigger card activation, so tags can scroll without opening a chat. No changes to stored folders or preferences.

Ikarus-style organization **inside Lumiverse's existing Characters tab**, with real **Edit character** buttons that open Lumiverse's native editor.

Based on [IkarusV's Character Manager v2.6.1](https://github.com/IkarusV/Ikarus-char-manager-Lumiverse-ext-/tree/6da6ef8459f28d5b810c836bb1706ae2e7dbdbfe), used under the MIT license. This is an independent adaptation, not an official Ikarus release.

## v1.3.5 — Random sorting and a simpler toolbar

Removed the tree-shaped smooth-resize shortcut from the toolbar; the preference remains in Panel settings. **Random** is now available under Sort by and Default sort. The direction arrow becomes **Shuffle again** while Random is selected. Random order stays stable across repaints, view changes, filtering and pagination; Shuffle again or Refresh generates a fresh order. The Random preference survives reloads and updates.

## v1.3.4 — mobile tap and hold

On mobile, tapping a card opens its character chat immediately. Hold a card for half a second to read creator notes in a popup. Moving your finger cancels the hold so the library still scrolls normally. Edit, Favourite and Move buttons keep their own actions. Grid, small tiles and list rows share this behavior; desktop hover remains unchanged.

## v1.3.3 — quieter character moves

Moving characters no longer leaves a “Moved N to folder” success message in the browser. Move failures remain visible.

## v1.3.2 — folder rename correction

Renaming now reads the dialog's text value instead of converting the whole dialog result into `[object Object]`. Artwork and saved folder choices follow the corrected name. An already affected folder can be renamed to its intended name after updating.

## v1.3.1 — compact breadcrumb toggle

Subfolder-card visibility is now a 22px icon beside the breadcrumb **+**, with a pressed state and tooltip. The separate checkbox/text row is removed on desktop and mobile. Saved per-parent choices are unchanged.

## v1.3.0 — per-folder nested card visibility

Open any folder with subfolders and toggle **Show cards from subfolders** under the breadcrumb. Off shows only cards filed directly in that parent; on also includes cards in all nested levels. Each parent's choice is saved independently in account settings and restored after reload/update. Existing folders default to off. The option follows folder renames, and deleting a branch clears its saved choices. Search still covers the whole library. New folder creation is an icon-only **+** at the far right of the breadcrumb bar on desktop and mobile, replacing the separate New folder row.

## v1.2.1 — banner dragging and compact mobile rows

Folder banner dragging now pans the image with your finger/mouse, without jumping on press. Movement uses the actual image overflow at the current zoom, and the crop preview keeps its height inside the scrolling dialog. Zoom in to create room to pan an image that already fits an axis. Saved crops survive reloads.

On mobile, the search and view/sort controls have shorter rows, and the New folder row stays compact regardless of the configured folder height. Desktop sizing is unchanged.

## v1.2.0 — custom icon sizing and verified settings saves

In a folder's **Icon and colour** dialog, **Icon size** adjusts uploaded/custom icons from 12 to 128px, with a live preview. Icons stay vertically centered, and their size survives reloads. Folder names and card-count text keep fixed font sizes when folder height changes.

The persistence path now writes directly to authenticated, account-level settings using stable keys, then reads each write back to confirm it was retained. Existing extension-private settings are migrated when available. The settings header has **Save settings**, changing to **Saved** only after both layout preferences and folder metadata are confirmed. Autosave shows a pending message until confirmation; failures remain visible.

Change any layout controls, click **Save settings**, and wait for **Saved** before updating or closing. Validation includes columns, per-page count, folder height, card width, name/tag visibility, a fresh extension context, and custom icon dimensions/centering across reloads. The earlier v1.1.2 bridge-key change alone did not solve the reported app behavior; this release uses a verified durable account-setting path.

## v1.1.3 — aligned portrait controls

Default Edit and Move buttons share a 30px circular shape, left alignment, and 8px vertical spacing. Both use visible white SVG strokes. Angel.OS can continue applying its own native titlebar treatment. Includes the v1.1.2 persistence fix below.

## v1.1.2 — settings survive reloads and updates

Fixed rejected persistence keys: settings now use Lumiverse's required `module:path` format (`manager:library` and `manager:preferences`) under the stable extension identifier. The old bare keys were rejected by current Lumiverse, so earlier changes could exist only in memory and disappear on reload. Previously rejected saves cannot be recovered; settings may need configuring once after this update. Changes made afterward are saved to the account's extension settings and retained across updates.

Save failures now appear in the manager instead of only in the console. If saved settings cannot be read, startup leaves the native browser intact rather than allowing defaults to overwrite existing saved values. The browser check enforces the real key format and verifies preferences plus folder metadata across extension teardown/reinitialization.

## v1.1.1 — simpler card controls

Removed the individual Select checkbox button from grid cards and small tiles. Batch selection remains available through the toolbar, modifier-clicking, and the card context menu.

## v1.1.0 — Unsorted, collections, default cards, and toolbar improvements

Default grid cards use rounded full-portrait artwork, circular Edit/Favourite controls, and a faded lower area for the name, creator, notes, and tags. These defaults use ordinary CSS declarations so native card themes such as Angel.OS can override them. Compact All / Favourites / Group chats tabs stay visible above the manager. Group chats opens Lumiverse's real group-chat browser, retaining its own chat opening and creation tools.

Cards with no assigned folder now appear under Unsorted, using the same virtual-folder mapping for counts and card filtering. This also restores cards already moved to no folder; no data migration is needed. The browser check covers moving into/out of Unsorted and reloading.

Choose **Recent** in the sort menu for characters with the newest chat activity first. The toolbar controls share one compact row, with sideways scrolling on narrow drawers. The duplicate tag-filter icon is removed from the visible toolbar; Shared Tag Picker's Tag list still controls filtering. **Card width** is now only in **Panel settings → Layout**, with a labeled slider and live value. Folder height can be increased without enlarging folder-name text.

## v1.0.2 — consistent card spacing

Grid and list views keep a visible 14px gap between card rows, including when a native theme removes those gaps. Grid columns retain a 12px gutter.

## v1.0.1 — large-folder and theme fixes

Grid and list rows keep their natural card/portrait heights instead of compressing large folders into status-bar stripes. List rows no longer flex-shrink to fit the viewport. Cards remain rendered while the sidebar width is locked during resizing. Edit and Favourite buttons now share the portrait wrapper expected by native character themes; the other controls are no longer mistaken for lazy-image divs. Browser tag-list chips use one theme color, with outlines and strikethrough marking include/exclude filters; category colors in Shared Tag Picker settings remain saved.

## Install

In Lumiverse, open **Extensions → Add Extension → Install from Source** and paste:

```text
https://github.com/clovergirl99/lumiverse-native-character-manager
```

Enable it, grant its requested character/UI permissions, then open the usual **Characters** tab. There is no additional sidebar tab. The checked-in `dist/frontend.js` is ready to install on Android and desktop; no ZIP or build step is needed.

You can disable the original Ikarus extension if you no longer want its separate Characters panel. Keep **Shared Tag Picker v2.5.0 or newer** enabled for the Tag list, category colors/dividers, Manage tags, and plain-text creator-note previews.

## Features

- Nested folders, breadcrumbs, folder counts, and search across your library.
- Folder icons, colors, uploaded banners, banner crop/zoom/opacity, and adjustable folder height.
- Create folders from a suggested tag or creator; organize matching cards in the same step.
- Grid, small tiles, and list views, with card sizes, columns, sorting, paging, and display preferences.
- Include/exclude tag filters, shared favorites, chat counts, and batch selection/moves.
- Edit buttons in every view and an Edit character entry in the card context menu. These call `ctx.host.surfaces.invoke({kind: 'modal', id: 'character_editor'}, {id})`, the supported host action for Lumiverse's real editor. They do not open a chat.
- **Original view · import & tools** switches to Lumiverse's untouched browser within the same tab. Use it for native imports, new-character creation, group chats, and other native tools. Return to the manager afterward.
- Native-compatible card class aliases let existing Angel.OS character-grid and landscape-list CSS apply. No pink theme is forced on other themes.

The extension mounts its enhanced browser in the existing tab and keeps the native browser mounted behind the Original view switch. It does not modify Lumiverse's application files. Disabling it removes its surface and restores the native browser.

## Settings and data

Real characters, tags, favorites, and top-level folders use your existing Lumiverse library. Nested placements and folder artwork/preferences are saved in this extension's own Lumiverse settings. Like Ikarus, nested assignments can be specific to this manager rather than extra flat folder names in the native browser.

Simply opening the tab does **not** move unfiled cards, clean up folders, or change character data. Folder and favorite writes happen when you explicitly use those controls. Existing Ikarus-specific assignments and uploaded artwork are not automatically copied from its separate extension storage.

## Development and validation

```sh
bun run build
bun test
```

The folder/filter/sorting suite contains 103 tests. The browser check exercises the compiled frontend at phone and desktop sizes, native editor IDs, all three views, the Original view switch, settings, and cleanup:

```sh
npm install
npm run test:browser
```

Set `CHROME_PATH` if Chrome is installed in a different location. Set `THEME_CSS` to a local stylesheet file to also check themed titlebar button alignment. The browser fixture includes a large folder to verify card heights, portrait visibility, scrolling, and resize behavior. Integration was also checked with Shared Tag Picker v2.5.0 and the supplied full Angel.OS Light/landscape-list theme. Browser checks use a local host fixture, not your live library.

## License

MIT. Original folder/panel implementation copyright © 2026 IkarusV; attribution is retained in [LICENSE](LICENSE). Adaptations add native-tab mounting, native editing, theme-compatible markup, user-scoped settings, and reversible lifecycle handling.


