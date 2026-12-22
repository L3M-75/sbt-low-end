// S.B.T default-settings GPU catalog, strongest to weakest.
//
// Support status follows the actual compatibility paths in this build:
// NVIDIA RTX 20-series and newer have the DLSS path (supported), AMD
// RDNA 2 and newer have the FSR path but are untested on real AMD
// hardware here, and GTX / RDNA 1 and older / Intel have no supported
// path. Anything not proven on real hardware is labelled
// "Unsupported or experimental" under the card name instead of being
// promised as working. The preset beside each card is the recommended
// starting point for that strength class; applying it is always the
// player's choice and every option stays manually adjustable afterwards.
export type GpuSupport = 'supported' | 'unproven'

export interface GpuCatalogEntry {
  /** Display name, shown exactly as written. */
  name: string
  /** Lowercase tokens matched against the detected GPU name. */
  match: string[]
  /** Recommended preset id from graphics-presets. */
  preset: string
  support: GpuSupport
}

const rtx = (name: string, match: string[], preset: string): GpuCatalogEntry =>
  ({ name, match, preset, support: 'supported' })
const amd = (name: string, match: string[], preset: string): GpuCatalogEntry =>
  ({ name, match, preset, support: 'unproven' })
const old = (name: string, match: string[]): GpuCatalogEntry =>
  ({ name, match, preset: 'potato', support: 'unproven' })

export const gpuCatalog: GpuCatalogEntry[] = [
  // NVIDIA RTX 50-series (DLSS path)
  rtx('RTX 5090', ['5090'], 'quality'),
  rtx('RTX 5080', ['5080'], 'quality'),
  rtx('RTX 5070 Ti', ['5070 ti'], 'quality'),
  rtx('RTX 5070', ['5070'], 'balanced'),
  rtx('RTX 5060 Ti 16 GB', ['5060 ti'], 'balanced'),
  rtx('RTX 5060', ['5060'], 'balanced-3060'),
  // AMD RDNA 4 (FSR path, untested on real AMD hardware)
  amd('RX 9070 XT', ['9070 xt'], 'balanced'),
  amd('RX 9070', ['9070'], 'balanced'),
  // NVIDIA RTX 40-series
  rtx('RTX 4090', ['4090'], 'quality'),
  rtx('RTX 4080 Super / 4080', ['4080'], 'quality'),
  rtx('RTX 4070 Ti Super / 4070 Ti', ['4070 ti'], 'quality'),
  rtx('RTX 4070 Super / 4070', ['4070'], 'balanced'),
  rtx('RTX 4060 Ti', ['4060 ti'], 'balanced'),
  rtx('RTX 4060', ['4060'], 'balanced-3060'),
  rtx('RTX 4050 (laptop)', ['4050'], 'safe-2060'),
  // AMD RDNA 3
  amd('RX 7900 XTX', ['7900 xtx'], 'balanced'),
  amd('RX 7900 XT', ['7900 xt'], 'balanced'),
  amd('RX 7900 GRE', ['7900 gre'], 'balanced'),
  amd('RX 7800 XT', ['7800 xt'], 'balanced-3060'),
  amd('RX 7700 XT', ['7700 xt'], 'balanced-3060'),
  amd('RX 7600 XT / 7600', ['7600'], 'balanced-2060-super'),
  // NVIDIA RTX 30-series
  rtx('RTX 3090 Ti / 3090', ['3090'], 'quality'),
  rtx('RTX 3080 Ti / 3080', ['3080'], 'balanced'),
  rtx('RTX 3070 Ti / 3070', ['3070'], 'balanced'),
  rtx('RTX 3060 Ti', ['3060 ti'], 'balanced-3060'),
  rtx('RTX 3060 12 GB', ['3060'], 'balanced-3060'),
  rtx('RTX 3050', ['3050'], 'safe-2060'),
  // AMD RDNA 2
  amd('RX 6950 XT / 6900 XT', ['6950', '6900'], 'balanced'),
  amd('RX 6800 XT / 6800', ['6800'], 'balanced-3060'),
  amd('RX 6750 XT / 6700 XT / 6700', ['6750', '6700'], 'balanced-3060'),
  amd('RX 6650 XT / 6600 XT / 6600', ['6650', '6600'], 'balanced-2060-super'),
  amd('RX 6500 XT', ['6500'], 'potato'),
  amd('RX 6400', ['6400'], 'potato'),
  // NVIDIA RTX 20-series
  rtx('RTX 2080 Ti', ['2080 ti'], 'balanced'),
  rtx('RTX 2080 Super / 2080', ['2080'], 'balanced-3060'),
  rtx('RTX 2070 Super / 2070', ['2070'], 'balanced-3060'),
  rtx('RTX 2060 Super', ['2060 super'], 'balanced-2060-super'),
  rtx('RTX 2060 12 GB / 6 GB', ['2060'], 'safe-2060'),
  // No supported compatibility path in this build. Listed so the answer
  // to "does my card run it?" is visible inside the launcher, labelled
  // honestly, with the lightest preset if the player still wants to try.
  old('GTX 1080 Ti', ['1080 ti']),
  old('GTX 1080', ['1080']),
  old('GTX 1070 Ti / 1070', ['1070']),
  old('GTX 1660 Super / 1660 Ti / 1660', ['1660']),
  old('GTX 1650 Super / 1650', ['1650']),
  old('GTX 1060 6 GB', ['1060']),
  old('GTX 1050 Ti', ['1050']),
  old('RX 5700 XT / 5700 (RDNA 1)', ['5700']),
  old('RX 5600 XT (RDNA 1)', ['5600']),
  old('RX 5500 XT (RDNA 1)', ['5500']),
  old('Intel Arc B580 / B570', ['b580', 'b570']),
  old('Intel Arc A770 / A750', ['a770', 'a750']),
  old('Intel Arc A580 / A380', ['a580', 'a380']),
]

/** The catalog entry for a detected GPU name, if one matches. */
export function catalogEntryFor(gpuName: string): GpuCatalogEntry | undefined {
  const name = gpuName.toLowerCase()
  if (!name) return undefined
  return gpuCatalog.find(entry => entry.match.some(token => name.includes(token)))
}
