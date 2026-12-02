const ring = import.meta.glob('./ring/*.svg', {
  eager: true,
  query: '?url',
  import: 'default'
}) as Record<string, string>
const ink = import.meta.glob('./ink/*.svg', {
  eager: true,
  query: '?url',
  import: 'default'
}) as Record<string, string>
export type StampAsset = { id: string; name: string; group: 'icon' | 'annotation'; url: string }
const build = (m: Record<string, string>, group: StampAsset['group']): StampAsset[] =>
  Object.entries(m).map(([p, url]) => {
    const f = (p.split('/').pop() as string).replace('.svg', '')
    return { id: group + ':' + f, name: f.replace(/^A?\d+_/, ''), group, url }
  })
export const STAMP_ASSETS: StampAsset[] = [...build(ring, 'icon'), ...build(ink, 'annotation')]
