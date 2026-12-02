export type StampGroup = 'basic' | 'icon' | 'annotation'

export interface SearchableStamp {
  id: string
  name: string
  group: 'icon' | 'annotation'
}

/** Which tab a stamp belongs to. Built-in stamps have plain names; icon-pack ids carry a prefix. */
export function stampGroupOf(stamp: string): StampGroup {
  if (stamp.startsWith('icon:')) return 'icon'
  if (stamp.startsWith('annotation:')) return 'annotation'
  return 'basic'
}

/** Lower case, with dashes, underscores and runs of spaces treated as one space. */
export function normalizeStampSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[-_\s]+/g, ' ')
    .trim()
}

/** The stamps of one pack whose name contains the query. An empty query keeps the whole pack. */
export function filterStampAssets<T extends SearchableStamp>(
  assets: readonly T[],
  group: 'icon' | 'annotation',
  query: string
): T[] {
  const needle = normalizeStampSearch(query)
  return assets.filter(
    (asset) =>
      asset.group === group && (needle === '' || normalizeStampSearch(asset.name).includes(needle))
  )
}
