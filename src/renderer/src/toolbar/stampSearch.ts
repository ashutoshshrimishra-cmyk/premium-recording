export type StampGroup = 'basic' | 'icon' | 'annotation'

export interface SearchableStamp {
  id: string
  name: string
  group: 'icon' | 'annotation'
  keywords?: readonly string[]
}

export function stampGroupOf(stamp: string): StampGroup {
  if (stamp.startsWith('icon:')) return 'icon'
  if (stamp.startsWith('annotation:')) return 'annotation'
  return 'basic'
}

export function normalizeStampSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[-_\s]+/g, ' ')
    .trim()
}

/** Matches every query token against the name, category, group and generated filename keywords. */
export function filterStampAssets<T extends SearchableStamp>(
  assets: readonly T[],
  group: 'icon' | 'annotation',
  query: string
): T[] {
  const tokens = normalizeStampSearch(query).split(' ').filter(Boolean)
  return assets.filter((asset) => {
    if (asset.group !== group) return false
    if (tokens.length === 0) return true
    const haystack = normalizeStampSearch(
      [asset.name, asset.group, ...(asset.keywords ?? [])].join(' ')
    )
    return tokens.every((token) => haystack.includes(token))
  })
}

/** Stable recent-first ordering; unknown and duplicate persisted ids are ignored. */
export function recentFirst<T extends { id: string }>(
  assets: readonly T[],
  recent: readonly string[]
): T[] {
  if (recent.length === 0) return [...assets]
  const rank = new Map<string, number>()
  for (const id of recent) if (!rank.has(id)) rank.set(id, rank.size)
  return assets
    .map((asset, index) => ({ asset, index, rank: rank.get(asset.id) ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ asset }) => asset)
}

export function addRecentStamp(recent: readonly string[], id: string, limit = 16): string[] {
  return [id, ...recent.filter((item) => item !== id)].slice(0, Math.max(0, limit))
}

/** Search plus recent-first ordering, shared by the debounced grid and immediate Enter handling. */
export function stampSearchResults<T extends SearchableStamp>(
  assets: readonly T[],
  group: 'icon' | 'annotation',
  query: string,
  recent: readonly string[]
): T[] {
  return recentFirst(filterStampAssets(assets, group, query), recent)
}
