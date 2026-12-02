/**
 * Writes a diagnostic line the first time each key is seen, up to `maxLines` lines in total. The
 * annotation canvas uses it to leave a short trail in the log (first pointer press per tool, first
 * committed annotation), so a canvas that never receives a click can be told apart from one that
 * receives it and does not draw. It never grows beyond `maxLines`.
 */
export function createFirstUseLog(
  write: (line: string) => void,
  maxLines = 12
): (key: string, line: string) => void {
  const seen = new Set<string>()
  return (key, line) => {
    if (seen.size >= maxLines || seen.has(key)) return
    seen.add(key)
    write(line)
  }
}
