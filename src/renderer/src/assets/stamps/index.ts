const ringSources = import.meta.glob('./ring/*.svg', {
  query: '?raw',
  import: 'default'
}) as Record<string, () => Promise<string>>

const inkSources = import.meta.glob('./ink/*.svg', {
  query: '?raw',
  import: 'default'
}) as Record<string, () => Promise<string>>

export type StampAsset = {
  id: string
  name: string
  group: 'icon' | 'annotation'
  keywords: readonly string[]
}

type StampSource = StampAsset & { load: () => Promise<string> }

const build = (
  sources: Record<string, () => Promise<string>>,
  group: StampAsset['group']
): StampSource[] =>
  Object.entries(sources)
    .map(([path, load]) => {
      const file = (path.split('/').pop() as string).replace('.svg', '')
      const name = file.replace(/^A?\d+_/, '')
      return {
        id: `${group}:${file}`,
        name,
        group,
        keywords: [group, ...name.split(/[-_]+/)],
        load
      }
    })
    .sort((a, b) => a.id.localeCompare(b.id))

const sources: StampSource[] = [...build(ringSources, 'icon'), ...build(inkSources, 'annotation')]
const sourceById = new Map(sources.map((asset) => [asset.id, asset]))

/** Searchable metadata only. SVG modules remain unloaded until loadStampSvg is called. */
export const STAMP_ASSETS: readonly StampAsset[] = sources.map((asset) => ({
  id: asset.id,
  name: asset.name,
  group: asset.group,
  keywords: asset.keywords
}))

export function hasStampAsset(id: string): boolean {
  return sourceById.has(id)
}

/** Loads one SVG source on demand. Vite emits a separate lazy module for each file. */
export function loadStampSvg(id: string): Promise<string> | undefined {
  return sourceById.get(id)?.load()
}
