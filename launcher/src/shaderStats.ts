// "PROGRESS" counts all containers. "prepared" counts successful containers
// in its numerator and lists skipped containers separately.
export class ShaderStats {
  done: number | null = null
  total: number | null = null
  cached: number | null = null
  newlyTranslated: number | null = null
  pipelines: number | null = null
  skipped: number | null = null
  compatibility = false
  compileLimit: { reason: 'commit' | 'ram', workers: number } | null = null

  ingest(text: string): boolean {
    // This is the cap for new work, independent of progress and the size of the worker pool.
    if (text === 'COMPILE_LIMIT none 0') {
      this.compileLimit = null
      return true
    }
    const limit = text.match(/^COMPILE_LIMIT (commit|ram) ([12])$/)
    if (limit) {
      this.compileLimit = { reason: limit[1] === 'commit' ? 'commit' : 'ram', workers: Number(limit[2]) }
      return true
    }

    // Every remaining pattern needs a number, so digit-free lines (most
    // preparation chatter) return before any lowercasing or regex work.
    if (!/\d/.test(text)) return false

    // Fast gates (spec §3): skip each regex unless its literal marker is
    // present (case-insensitively, like the patterns); a pattern cannot
    // match without its literal marker.
    const lower = text.toLowerCase()
    const prepared = lower.includes('shaders (')
      ? text.match(/^\s*prepared\s+(\d+)\/(\d+) shaders \((\d+) cached, (\d+) newly translated, (\d+) pipelines, (\d+) skipped\)/i)
      : null
    if (prepared) {
      const [ok, total, cached, translated, pipelines, skipped] = prepared.slice(1).map(Number)
      this.compileLimit = null
      this.compatibility = false
      this.done = ok + skipped
      this.total = total
      this.cached = cached
      this.newlyTranslated = translated
      this.pipelines = pipelines
      this.skipped = skipped
      return true
    }

    const progress = lower.includes('progress') ? text.match(/^\s*PROGRESS\s+(\d+)\/(\d+)/i) : null
    const counts = progress ?? (lower.includes('translated')
      ? text.match(/^\s*programs\s+(\d+)\s+translated\s+of\s+(\d+)/i)
      : null)
    if (counts) {
      this.done = Number(counts[1])
      this.total = Number(counts[2])
      this.compatibility = !progress
      return true
    }

    // Legacy translate reports pipelines per stage. Duplicate input containers
    // say nothing about disk cache hits.
    const hits = lower.includes('cach') ? text.match(/\b(?:cached|cache\s*hits?)[=:\s]+(\d+)/i) : null
    const pipes = lower.includes('pipelines') ? text.match(/\bpipelines[=:\s]+(\d+)/i) : null
    const stage = lower.includes('validated') ? text.match(/\bvalidated,\s+(\d+) pipelines\b/i) : null
    if (hits) this.cached = Number(hits[1])
    if (pipes) this.pipelines = Number(pipes[1])
    else if (stage) this.pipelines = (this.pipelines ?? 0) + Number(stage[1])
    return !!(hits || pipes || stage)
  }

  get label(): string {
    return this.compatibility ? 'Translated' : 'Processed'
  }

  summary(interrupted: boolean, t: (text: string) => string = text => text, locale?: string): string {
    const incomplete = interrupted || (!this.compatibility && this.done != null && this.total != null && this.done < this.total)
    const parts = [incomplete ? t('Shader preparation incomplete') : t('Shader preparation finished')]
    if (this.done != null && this.total != null) {
      parts.push(t(this.label) + ' ' + this.done.toLocaleString(locale) + ' / ' + this.total.toLocaleString(locale))
    }
    if (this.cached != null) parts.push(t('Cached') + ' ' + this.cached.toLocaleString(locale))
    if (this.newlyTranslated != null) parts.push(t('Newly translated') + ' ' + this.newlyTranslated.toLocaleString(locale))
    if (this.pipelines != null) parts.push(t('Pipelines') + ' ' + this.pipelines.toLocaleString(locale))
    if (this.skipped != null) parts.push(t('Skipped') + ' ' + this.skipped.toLocaleString(locale))
    return parts.join(' · ')
  }
}
