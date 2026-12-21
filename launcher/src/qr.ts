// Small local QR encoder for public wallet addresses.
//
// This intentionally supports only byte mode, error-correction level M, and
// versions 1-6 (up to 106 UTF-8 bytes). That covers ordinary public wallet
// addresses without sending an address to a QR web service. Longer values
// return null and the UI keeps the copy button as the safe fallback.

type BlockSpec = { eccPerBlock: number; blocks: readonly (readonly [number, number])[] }

const BLOCKS: readonly BlockSpec[] = [
  { eccPerBlock: 10, blocks: [[1, 16]] },
  { eccPerBlock: 16, blocks: [[1, 28]] },
  { eccPerBlock: 26, blocks: [[1, 44]] },
  { eccPerBlock: 18, blocks: [[2, 32]] },
  { eccPerBlock: 24, blocks: [[2, 43]] },
  { eccPerBlock: 16, blocks: [[4, 27]] },
]

const ALIGNMENT: readonly (readonly number[])[] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
]

const REMAINDER_BITS = [0, 7, 7, 7, 7, 7] as const

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let value = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = value
    GF_LOG[value] = i
    value <<= 1
    if (value & 0x100) value ^= 0x11d
  }
  for (let i = 255; i < GF_EXP.length; i++) GF_EXP[i] = GF_EXP[i - 255]
}

function gfMultiply(x: number, y: number): number {
  return x === 0 || y === 0 ? 0 : GF_EXP[GF_LOG[x] + GF_LOG[y]]
}

function reedSolomonDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j], root) ^ (j + 1 < result.length ? result[j + 1] : 0)
    }
    root = gfMultiply(root, 2)
  }
  return result
}

function reedSolomonRemainder(data: readonly number[], divisor: readonly number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0)
  for (const byte of data) {
    const factor = byte ^ result.shift()!
    result.push(0)
    for (let i = 0; i < divisor.length; i++) {
      result[i] ^= gfMultiply(divisor[i], factor)
    }
  }
  return result
}

function dataCapacity(version: number): number {
  return BLOCKS[version - 1].blocks.reduce((sum, [count, size]) => sum + count * size, 0)
}

function encodeData(bytes: Uint8Array, version: number): number[] {
  const capacity = dataCapacity(version)
  const bits: number[] = []
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  push(0b0100, 4) // byte mode
  push(bytes.length, 8)
  for (const byte of bytes) push(byte, 8)
  push(0, Math.min(4, capacity * 8 - bits.length))
  push(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < capacity * 8; pad ^= 0xec ^ 0x11) push(pad, 8)

  const codewords: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    codewords.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0))
  }
  return codewords
}

function addEccAndInterleave(data: readonly number[], version: number): number[] {
  const spec = BLOCKS[version - 1]
  const divisor = reedSolomonDivisor(spec.eccPerBlock)
  const blocks: number[][] = []
  let offset = 0
  for (const [count, size] of spec.blocks) {
    for (let i = 0; i < count; i++) {
      const block = data.slice(offset, offset + size)
      offset += size
      blocks.push([...block, ...reedSolomonRemainder(block, divisor)])
    }
  }

  const result: number[] = []
  const maxData = Math.max(...spec.blocks.map(([, size]) => size))
  for (let i = 0; i < maxData; i++) {
    for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
      const dataLength = blocks[blockIndex].length - spec.eccPerBlock
      if (i < dataLength) result.push(blocks[blockIndex][i])
    }
  }
  for (let i = 0; i < spec.eccPerBlock; i++) {
    for (const block of blocks) result.push(block[block.length - spec.eccPerBlock + i])
  }
  return result
}

function maskBit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0: return (x + y) % 2 === 0
    case 1: return y % 2 === 0
    case 2: return x % 3 === 0
    case 3: return (x + y) % 3 === 0
    case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
  }
}

function formatBits(mask: number): number {
  // Error-correction level M has format indicator 00.
  const data = mask
  let remainder = data
  for (let i = 0; i < 10; i++) {
    remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537)
  }
  return ((data << 10) | remainder) ^ 0x5412
}

function penalty(modules: readonly (readonly boolean[])[]): number {
  const size = modules.length
  let score = 0

  const runPenalty = (line: readonly boolean[]) => {
    let runColor = line[0]
    let runLength = 1
    let result = 0
    for (let i = 1; i <= line.length; i++) {
      if (i < line.length && line[i] === runColor) {
        runLength++
      } else {
        if (runLength >= 5) result += 3 + runLength - 5
        runColor = line[i]
        runLength = 1
      }
    }
    return result
  }

  for (let y = 0; y < size; y++) {
    score += runPenalty(modules[y])
    score += runPenalty(modules.map(row => row[y]))
  }

  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const color = modules[y][x]
      if (color === modules[y][x + 1] && color === modules[y + 1][x] && color === modules[y + 1][x + 1]) {
        score += 3
      }
    }
  }

  const patterns = [
    [true, false, true, true, true, false, true, false, false, false, false],
    [false, false, false, false, true, false, true, true, true, false, true],
  ]
  const patternPenalty = (line: readonly boolean[]) => {
    let result = 0
    for (let i = 0; i + 11 <= line.length; i++) {
      if (patterns.some(pattern => pattern.every((bit, j) => line[i + j] === bit))) result += 40
    }
    return result
  }
  for (let y = 0; y < size; y++) {
    score += patternPenalty(modules[y])
    score += patternPenalty(modules.map(row => row[y]))
  }

  const dark = modules.flat().filter(Boolean).length
  const total = size * size
  const k = Math.max(0, Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1)
  return score + k * 10
}

export interface QrCode {
  version: number
  size: number
  modules: boolean[][]
}

export function encodeQr(value: string): QrCode | null {
  if (!value || /[\s\u0000-\u001f\u007f]/.test(value)) return null
  const bytes = new TextEncoder().encode(value)
  const version = BLOCKS.findIndex((_, index) => bytes.length <= dataCapacity(index + 1) - 2) + 1
  if (version === 0) return null

  const size = version * 4 + 17
  const codewords = addEccAndInterleave(encodeData(bytes, version), version)
  const dataBits: boolean[] = []
  for (const byte of codewords) {
    for (let i = 7; i >= 0; i--) dataBits.push(((byte >>> i) & 1) === 1)
  }
  for (let i = 0; i < REMAINDER_BITS[version - 1]; i++) dataBits.push(false)

  let best: boolean[][] | undefined
  let bestPenalty = Number.POSITIVE_INFINITY

  for (let mask = 0; mask < 8; mask++) {
    const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
    const isFunction = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
    const setFunction = (x: number, y: number, dark: boolean) => {
      if (x >= 0 && x < size && y >= 0 && y < size) {
        modules[y][x] = dark
        isFunction[y][x] = true
      }
    }

    for (let i = 0; i < size; i++) {
      setFunction(6, i, i % 2 === 0)
      setFunction(i, 6, i % 2 === 0)
    }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const distance = Math.max(Math.abs(dx), Math.abs(dy))
          setFunction(cx + dx, cy + dy, distance !== 2 && distance !== 4)
        }
      }
    }
    const centers = ALIGNMENT[version - 1]
    for (const cy of centers) {
      for (const cx of centers) {
        if ((cx === centers[0] && cy === centers[0]) ||
            (cx === centers[0] && cy === centers[centers.length - 1]) ||
            (cx === centers[centers.length - 1] && cy === centers[0])) continue
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            setFunction(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
          }
        }
      }
    }

    const drawFormat = () => {
      const bits = formatBits(mask)
      const bit = (index: number) => ((bits >>> index) & 1) === 1
      for (let i = 0; i <= 5; i++) setFunction(8, i, bit(i))
      setFunction(8, 7, bit(6))
      setFunction(8, 8, bit(7))
      setFunction(7, 8, bit(8))
      for (let i = 9; i < 15; i++) setFunction(14 - i, 8, bit(i))
      for (let i = 0; i < 8; i++) setFunction(size - 1 - i, 8, bit(i))
      for (let i = 8; i < 15; i++) setFunction(8, size - 15 + i, bit(i))
      setFunction(8, size - 8, true)
    }
    drawFormat()

    let bitIndex = 0
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5
      for (let vertical = 0; vertical < size; vertical++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j
          const upward = ((right + 1) & 2) === 0
          const y = upward ? size - 1 - vertical : vertical
          if (!isFunction[y][x]) {
            modules[y][x] = dataBits[bitIndex++] !== maskBit(mask, x, y)
          }
        }
      }
    }

    const score = penalty(modules)
    if (score < bestPenalty) {
      bestPenalty = score
      best = modules
    }
  }

  return best ? { version, size, modules: best } : null
}

export function qrSvg(value: string, label: string): string {
  const qr = encodeQr(value)
  if (!qr) return ''
  const quiet = 4
  const dimension = qr.size + quiet * 2
  let path = ''
  qr.modules.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${x + quiet} ${y + quiet}h1v1h-1z`
    })
  })
  const safeLabel = label.replace(/[<>&"]/g, character => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;',
  })[character]!)
  return `<svg class="support-qr" viewBox="0 0 ${dimension} ${dimension}" role="img" aria-label="${safeLabel}"><rect width="${dimension}" height="${dimension}" fill="#fff"/><path d="${path}" fill="#07130d"/></svg>`
}
