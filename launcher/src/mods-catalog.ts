// Community mods catalog (Sawalftech galleries, checked each update cycle).
// Entries credit their authors; Ad confirmed author permission 2026-12-24.
// Mod files ship as per-author SBT-Mods-<author>.zip packs, a separate release asset (not in the
// installer, ~150 MB), downloaded by the launcher on demand and verified
// against the SHA-256 manifest in mods-pack.json / backend allowlist.
export interface CatalogFeature {
  id: string
  label: string
  // Exact lowercase filenames of this feature's own installed file(s).
  // Hub-app features have none: they are installed only when their own
  // extracted app is present (see featureInstalled in mods.ts). Broad
  // fragments false-positived (any file containing 'car'/'map'/'rpc'
  // marked features installed that were never installed).
  match: string[]
  // Inner control shown in the launcher. 'language' = عربي/English buttons
  // driving this feature file; 'style' = in-game style note (F12 key);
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
  // Function-based display names (التعريب، السيارات، الوزنية، …);
  // original author/source stay in author/source metadata below.
  creator: string
  project: string
  author: string
  description: string
  source: string
  // Ad's rule (2026-12-25): each author keeps his own things in his own
  // section. launcherFeature is that author's own launcher/app alone and
  // gets the section's main install button; sideFeatures are separate
  // optional downloads, each with its own button, never bundled into the
  // main button. Authors with no sideFeatures keep everything inside
  // their app (launcher updates arrive inside that app).
  launcherFeature: string
  launcherName: string
  installLabel: string
  sideFeatures: string[]
  features: CatalogFeature[]
}

export const MODS_CATALOG: CatalogCreator[] = [
  {
    id: 'oden',
    creator: 'Oden',
    project: 'Arabic & tools',
    author: 'Oden',
    description: 'Arabic language and mod menu, frame generation, interactive map and more.',
    source: 'Sawalftech gallery — #مودات-وادوات-oden',
    launcherFeature: 'oden-arabic-menu', launcherName: 'Oden app', installLabel: 'Install now — {0} app', sideFeatures: [],
    features: [
      { id: 'oden-arabic-menu', label: 'Arabic + menu', match: [], control: 'language', conflictGroup: 'arabic' , install: { kind: 'sbt-pack', archive: 'oden-hub.zip', version: '0.1.19' } },
      { id: 'oden-fg', label: 'Frame generation (FG)', match: [], note: 'Graphics: may affect performance.' , install: { kind: 'sbt-pack', archive: 'oden-hub.zip', version: '0.1.19' } },
      { id: 'oden-map', label: 'Map', match: [] , install: { kind: 'sbt-pack', archive: 'oden-hub.zip', version: '0.1.19' } },
      { id: 'oden-wrestling', label: 'Wrestling', match: [] , install: { kind: 'sbt-pack', archive: 'oden-hub.zip', version: '0.1.19' } },
    ],
  },
  {
    id: 'moaath',
    creator: 'мoaaтн',
    project: 'Handling & speedometer',
    author: 'мoaaтн',
    description: 'Handling menu, speedometer with three styles, activity status and fixes.',
    source: 'Sawalftech gallery — мoaaтн',
    launcherFeature: 'moaath-handling', launcherName: 'Handling launcher', installLabel: 'Install now — {0} launcher', sideFeatures: ['moaath-speedometer', 'moaath-rpc', 'moaath-modsdk'],
    features: [
      { id: 'moaath-handling', label: 'Handling', hotkey: 'F4', match: ['handling.asi'] , install: { kind: 'sbt-pack', archive: 'moaath-handling.zip', version: '0.1.19' } },
      { id: 'moaath-speedometer', label: 'Speedometer (3 styles, F12 key)', match: ['moaathspeed.dll', 'modsdk.dll'], control: 'style', note: 'Style 1/2/3/Off with the F12 key in game.' , install: { kind: 'sbt-pack', archive: 'moaath-speedometer.zip', version: '0.1.19' } },
      { id: 'moaath-rpc', label: 'Activity status', match: ['vi_rpc.asi'] , install: { kind: 'sbt-pack', archive: 'moaath-vi_rpc.zip', version: '0.1.19' } },
      { id: 'moaath-modsdk', label: 'Repair fix', match: [], control: 'repair', note: 'Install / repair.' , install: { kind: 'sbt-pack', archive: 'moaath-modsdk.rar', version: '0.1.19' } },
    ],
  },
  {
    id: 'mohammed',
    creator: 'Mohammed 𓂃 ☁ ⋆',
    project: 'Cars',
    author: 'Mohammed 𓂃 ☁ ⋆',
    description: 'Two-in-one merged mod with car customization options.',
    source: 'Sawalftech gallery — Mohammed · CarsVIMod v1.1.1 in per-author pack',
    launcherFeature: 'mohammed-merged', launcherName: 'CarsVIMod app', installLabel: 'Install now — {0} app', sideFeatures: [],
    features: [
      { id: 'mohammed-merged', label: 'Cars menu v1.1.1', hotkey: 'F3', match: ['carsvimod.dll'], conflictGroup: 'mod-menu',
        install: { kind: 'sbt-pack', archive: 'mohammed-carsvimod-v1.1.1.zip', version: '1.1.1' } },
      { id: 'mohammed-cars', label: 'Car customization', match: ['carsvimod.dll'] , install: { kind: 'sbt-pack', archive: 'mohammed-carsvimod-v1.1.1.zip', version: '0.1.19' } },
    ],
  },
  {
    // معراب (MeerabHub) is Ryū's arabized-mods hub in Sawalftech
    // (#تعريبات-معراب). Downloads exist there; no license is stated, so
    // nothing is bundled here until source + SHA-256 + permission scope
    // are verified with Ryū. Toggles drive installed/imported files only.
    id: 'meerab',
    creator: 'Ryū',
    project: 'Arabization',
    author: 'Ryū (معراب)',
    description: 'Arabization app, homes, store and street cars.',
    source: 'Sawalftech — #تعريبات-معراب (Ryū)',
    launcherFeature: 'meerab-hub', launcherName: 'MeerabHub app', installLabel: 'Install now — {0} app', sideFeatures: [],
    features: [
      { id: 'meerab-hub', label: 'Arabization — game language', hotkey: 'F1', match: [], control: 'language', conflictGroup: 'arabic', note: 'Open the app and install the arabization inside it; auto-detects game and port paths.' , install: { kind: 'sbt-pack', archive: 'ryu-meerabhub.zip', version: '0.1.19' } },
      { id: 'meerab-homestead', label: 'Homes (properties, furniture, pets, garages)', match: [] , install: { kind: 'sbt-pack', archive: 'ryu-meerabhub.zip', version: '0.1.19' } },
      { id: 'meerab-pandamart', label: 'Store', match: [] , install: { kind: 'sbt-pack', archive: 'ryu-meerabhub.zip', version: '0.1.19' } },
      { id: 'meerab-cars', label: 'Street cars', match: [] , install: { kind: 'sbt-pack', archive: 'ryu-meerabhub.zip', version: '0.1.19' } },
    ],
  },
]

// Find the installed file for a catalog feature, if any. Exact filename
// match only (a parked .disabled/.off copy still counts as installed);
// conflicts stay locked by the caller.
export function catalogMatch<T extends { name: string }>(feature: CatalogFeature, files: T[]): T | undefined {
  return files.find(file => {
    const name = file.name.toLowerCase().replace(/\.(disabled|off)$/, '')
    return feature.match.includes(name)
  })
}

// Launcher-only F-key map. In game F2/F5-F11 belong to the layer and
// F12 opens the cars / speedometer menus.
export const MOD_HOTKEYS: Record<string, string> = Object.fromEntries([
  ...MODS_CATALOG.flatMap(m => m.features.filter(f => f.hotkey).map(f => [f.hotkey!, f.id])),
])
