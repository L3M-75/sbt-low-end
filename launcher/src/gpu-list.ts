// Graphics cards from strongest to weakest, with honest support labels.
// Based on the documented requirements: NVIDIA RTX or AMD RX 6000+
// (RDNA 2+), 8 GB+ VRAM, Direct3D 12 / Shader Model 6.6-class features.
// AMD support is experimental in this build; GTX, RDNA 1 and older, and
// Intel GPUs have no supported compatibility path. Ordering is a rough
// class ranking, not a measured FPS claim for any card.
export type GpuStatus = 'supported' | 'experimental' | 'unsupported'
export type GpuVendorTab = 'rtx' | 'amd'
export interface GpuEntry { name: string; vram: string; status: GpuStatus }

const s = (name: string, vram: string): GpuEntry => ({ name, vram, status: 'supported' })
const x = (name: string, vram: string): GpuEntry => ({ name, vram, status: 'experimental' })
const u = (name: string, vram: string): GpuEntry => ({ name, vram, status: 'unsupported' })

export const GPU_LIST: GpuEntry[] = [
  s('RTX 5090', '32 GB'), s('RTX 5080', '16 GB'), s('RTX 4090', '24 GB'),
  s('RTX 4080 / 4080 SUPER', '16 GB'), s('RTX 5070 Ti', '16 GB'),
  s('RTX 4070 Ti SUPER', '16 GB'), s('RTX 4070 Ti', '12 GB'),
  s('RTX 3090 Ti / 3090', '24 GB'), s('RTX 5070', '12 GB'),
  s('RTX 4070 SUPER', '12 GB'), s('RTX 4070', '12 GB'),
  s('RTX 3080 Ti', '12 GB'), s('RTX 3080', '10–12 GB'),
  x('RX 9070 XT', '16 GB'), x('RX 7900 XTX', '24 GB'), x('RX 7900 XT', '20 GB'),
  s('RTX 5060 Ti', '16 GB'), s('RTX 3070 Ti', '8 GB'), s('RTX 3070', '8 GB'),
  s('RTX 4060 Ti', '8–16 GB'), s('RTX 2080 Ti', '11 GB'),
  x('RX 9070', '16 GB'), x('RX 7900 GRE', '16 GB'), x('RX 7800 XT', '16 GB'),
  x('RX 6950 XT / 6900 XT', '16 GB'), x('RX 6800 XT', '16 GB'),
  s('RTX 5060', '8 GB'), s('RTX 4060', '8 GB'), s('RTX 3060 Ti', '8 GB'),
  s('RTX 2080 SUPER / 2080', '8 GB'), s('RTX 2070 SUPER', '8 GB'),
  x('RX 7700 XT', '12 GB'), x('RX 6800', '16 GB'), x('RX 9060 XT', '8–16 GB'),
  x('RX 6750 XT / 6700 XT', '12 GB'), x('RX 7600 XT', '16 GB'),
  s('RTX 3060', '12 GB'), s('RTX 2070', '8 GB'), s('RTX 2060 SUPER', '8 GB'),
  x('RX 7600', '8 GB'), x('RX 6650 XT / 6600 XT', '8 GB'), x('RX 6600', '8 GB'),
  x('RTX 3060', '8 GB'), x('RTX 3050', '8 GB'), x('RTX 2060', '6–12 GB'),
  x('RX 6500 XT', '4–8 GB'), x('RX 6400', '4 GB'),
  u('GTX 1660 Ti / 1660 SUPER / 1660', '6 GB'), u('GTX 1650 SUPER / 1650', '4 GB'),
  u('GTX 1080 Ti / 1080', '8–11 GB'), u('GTX 1070 Ti / 1070', '8 GB'),
  u('GTX 1060', '3–6 GB'), u('RX 5700 XT / 5700 (RDNA 1)', '8 GB'),
  u('RX 5600 XT / 5500 XT (RDNA 1)', '4–8 GB'),
  u('Intel Arc A770 / A750 / B580', '8–16 GB'),
  u('GTX 1050 Ti / 1050', '2–4 GB'), u('RX 580 / 570 and older', '4–8 GB'),
  u('Integrated graphics (iGPU)', 'shared'),
]

// Match a detected GPU name (e.g. "NVIDIA GeForce RTX 2060 SUPER") to its
// catalog entry, preferring the longest name fragment that fits, so a
// 2060 SUPER does not land on the plain 2060 row.
export function matchGpu(detected: string | null | undefined): GpuEntry | undefined {
  if (!detected) return undefined
  const name = detected.toLowerCase()
  let best: GpuEntry | undefined
  let bestLen = 0
  for (const entry of GPU_LIST) {
    for (const part of entry.name.split('/')) {
      let fragment = part.trim().toLowerCase().replace(/\s*\(.*\)$/, '')
      if (!/^(rtx|gtx|rx|arc)/.test(fragment)) fragment = entry.name.split(' ')[0].toLowerCase() + ' ' + fragment
      const model = fragment.match(/(rtx|gtx|rx|arc)\s*[a-z]?\d{3,4}(?:\s*(?:ti|super|xtx|xt|gre))?/)?.[0]
      if (model && name.includes(model) && model.length > bestLen) {
        // Plain model must not claim a SUPER/Ti card and vice versa.
        const detectedSuffix = name.match(new RegExp(model.replace(/\s*(ti|super|xtx|xt|gre)$/, '') + '\\s*(ti|super|xtx|xt|gre)?'))?.[1] ?? ''
        const modelSuffix = model.match(/(ti|super|xtx|xt|gre)$/)?.[1] ?? ''
        if (detectedSuffix !== modelSuffix) continue
        best = entry; bestLen = model.length
      }
    }
  }
  return best
}

// Vendor tabs for the card list: RTX tab holds the RTX cards, AMD tab
// holds the RX cards. GTX / Intel / integrated entries belong to
// neither tab and are shown as an unsupported footnote.
export function gpuVendorTab(entry: GpuEntry): GpuVendorTab | undefined {
  if (entry.name.startsWith('RTX ')) return 'rtx'
  if (entry.name.startsWith('RX ')) return 'amd'
  return undefined
}
export function gpusForTab(tab: GpuVendorTab): GpuEntry[] {
  return GPU_LIST.filter(entry => gpuVendorTab(entry) === tab)
}
export function detectedTab(detected: string | null | undefined): GpuVendorTab {
  const entry = matchGpu(detected)
  if (entry) return gpuVendorTab(entry) ?? 'rtx'
  return /amd|radeon|\brx\b/i.test(detected ?? '') ? 'amd' : 'rtx'
}
