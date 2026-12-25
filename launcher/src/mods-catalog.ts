// Community mods catalog (Sawalftech galleries, checked each update cycle).
// Entries credit their authors; Ad confirmed author permission 2026-12-24.
// Mod files ship as per-author SBT-Mods-<author>.zip packs, a separate release asset (not in the
// installer, ~150 MB), downloaded by the launcher on demand and verified
// against the SHA-256 manifest in mods-pack.json / backend allowlist.
export interface CatalogFeature {
  id: string
  label: string
  // Lowercase filename fragments identifying this feature's installed file.
  match: string[]
  // Inner control shown in the launcher. 'language' = عربي/English buttons
  // driving this feature file; 'style' = in-game style note (Home key);
  // 'repair' = install/repair action. Default: plain enable/disable toggle.
  control?: 'toggle' | 'language' | 'style' | 'repair'
  // Mutually exclusive group: enabling one locks the others in the group.
  conflictGroup?: string
  note?: string
  // Launcher-only shortcut. F2 and F5-F11 are fixed in-game layer keys
  // (language, on-foot, cursor, first person, camera, F9/F10, advisor),
  // so mods must never claim them; only F1/F3/F4 are free.
  hotkey?: string
  // One-click install source. Only stable, author-published URLs belong
  // here — never expiring Discord CDN attachment links. Adding a stable
  // URL to an entry enables its install button with no other code change
  // (the backend manifest mirrors this entry by feature id).
  install?: { kind: 'sbt-pack'; archive: string; version: string }
}
export interface CatalogCreator {
  id: string
  // Project owner, shown first so each name sits with what he makes:
  // "Ryū — تعريبات معراب", "Oden — Oden mods & tools", …
  creator: string
  project: string
  author: string
  description: string
  source: string
  features: CatalogFeature[]
}

export const MODS_CATALOG: CatalogCreator[] = [
  {
    id: 'oden',
    creator: 'Oden',
    project: 'Oden mods & tools',
    author: 'Oden',
    description: 'Arabic language and mod menu, online mode, frame generation, interactive map and more.',
    source: 'Sawalftech gallery — #مودات-وادوات-oden',
    features: [
      { id: 'oden-arabic-menu', label: 'Arabic language + mod menu', match: ['oden'], control: 'language', conflictGroup: 'arabic' , install: { kind: 'sbt-pack', archive: 'oden-hub.zip', version: '0.1.6' } },
      { id: 'oden-online', label: 'Online mode (up to 30 players)', match: ['oden-online', 'online'] , install: { kind: 'sbt-pack', archive: 'oden-hub.zip', version: '0.1.6' } },
      { id: 'oden-fg', label: 'Frame generation (FG)', match: ['oden-fg', 'framegen'], note: 'Graphics: may affect performance.' , install: { kind: 'sbt-pack', archive: 'oden-hub.zip', version: '0.1.6' } },
      { id: 'oden-map', label: 'Interactive map', match: ['oden-map', 'map'] , install: { kind: 'sbt-pack', archive: 'oden-hub.zip', version: '0.1.6' } },
      { id: 'oden-wrestling', label: 'Wrestling mod', match: ['wrestling'] , install: { kind: 'sbt-pack', archive: 'oden-hub.zip', version: '0.1.6' } },
    ],
  },
  {
    id: 'moaath',
    creator: 'мoaaтн',
    project: 'мoaaтн mods',
    author: 'мoaaтн',
    description: 'Handling menu, speedometer with three styles, activity status and fixes.',
    source: 'Sawalftech gallery — мoaaтн',
    features: [
      { id: 'moaath-handling', label: 'Handling menu', hotkey: 'F4', match: ['handling'] , install: { kind: 'sbt-pack', archive: 'moaath-handling.zip', version: '0.1.6' } },
      { id: 'moaath-speedometer', label: 'Speedometer (3 styles, Home key)', match: ['speedometer', 'speedo', 'moaathspeed', 'modsdk'], control: 'style', note: 'Style 1/2/3/Off with the Home key in game.' , install: { kind: 'sbt-pack', archive: 'moaath-speedometer.zip', version: '0.1.6' } },
      { id: 'moaath-rpc', label: 'Activity status (vi_rpc)', match: ['vi_rpc', 'rpc'] , install: { kind: 'sbt-pack', archive: 'moaath-vi_rpc.zip', version: '0.1.6' } },
      { id: 'moaath-modsdk', label: 'modsdk.dll fix', match: ['modsdk'], control: 'repair', note: 'Install / repair.' , install: { kind: 'sbt-pack', archive: 'moaath-modsdk.rar', version: '0.1.6' } },
    ],
  },
  {
    id: 'mohammed',
    creator: 'Mohammed 𓂃 ☁ ⋆',
    project: 'Mohammed merged mod & car customization',
    author: 'Mohammed 𓂃 ☁ ⋆',
    description: 'Two-in-one merged mod with car customization options.',
    source: 'Sawalftech gallery — Mohammed · CarsVIMod v1.1.1 in per-author pack',
    features: [
      { id: 'mohammed-merged', label: 'CarsVIMod v1.1.1', hotkey: 'F3', match: ['carsvimod', 'mohammed', 'merged'], conflictGroup: 'mod-menu',
        install: { kind: 'sbt-pack', archive: 'mohammed-carsvimod-v1.1.1.zip', version: '1.1.1' } },
      { id: 'mohammed-cars', label: 'Car customization', match: ['car', 'tuning', 'custom'] , install: { kind: 'sbt-pack', archive: 'mohammed-carsvimod-v1.1.1.zip', version: '0.1.6' } },
    ],
  },
  {
    // معراب (MeerabHub) is Ryū's arabized-mods hub in Sawalftech
    // (#تعريبات-معراب). Downloads exist there; no license is stated, so
    // nothing is bundled here until source + SHA-256 + permission scope
    // are verified with Ryū. Toggles drive installed/imported files only.
    id: 'meerab',
    creator: 'Ryū',
    project: 'تعريبات معراب',
    author: 'Ryū (معراب)',
    description: 'Arabized mods by Ryū: MeerabHub program, arabized Homestead, pandamart and street cars.',
    source: 'Sawalftech — #تعريبات-معراب (Ryū)',
    features: [
      { id: 'meerab-hub', label: 'MeerabHub — game language', hotkey: 'F1', match: ['meerabhub', 'meerab'], control: 'language', conflictGroup: 'arabic', note: 'Open the app and install the arabization inside it; auto-detects game and port paths.' , install: { kind: 'sbt-pack', archive: 'ryu-meerabhub.zip', version: '0.1.6' } },
      { id: 'meerab-homestead', label: 'Homestead arabized (properties, furniture, pets, garages)', match: ['homestead'] , install: { kind: 'sbt-pack', archive: 'ryu-meerabhub.zip', version: '0.1.6' } },
      { id: 'meerab-pandamart', label: 'Pandamart arabized', match: ['pandamart'] , install: { kind: 'sbt-pack', archive: 'ryu-meerabhub.zip', version: '0.1.6' } },
      { id: 'meerab-cars', label: 'Street cars update', match: ['meerab-cars', 'streetcars'] , install: { kind: 'sbt-pack', archive: 'ryu-meerabhub.zip', version: '0.1.6' } },
    ],
  },
]

// Find the installed file for a catalog feature, if any. Exact-ish fragment
// match on the lowercase file name; conflicts stay locked by the caller.
export function catalogMatch<T extends { name: string }>(feature: CatalogFeature, files: T[]): T | undefined {
  return files.find(file => feature.match.some(fragment => file.name.toLowerCase().includes(fragment)))
}

// Launcher-only F-key map. In game F2/F5-F11 belong to the layer and
// Home opens the CarsVIMod / speedometer menus.
export const MOD_HOTKEYS: Record<string, string> = Object.fromEntries([
  ...MODS_CATALOG.flatMap(m => m.features.filter(f => f.hotkey).map(f => [f.hotkey!, f.id])),
])
