import { describe, expect, it } from 'vitest'
import { describeSecondLaunch, launchInfo } from '../src/main/singleInstance'

describe('single instance hand-over', () => {
  it('sends the version and process id of the launch', () => {
    expect(launchInfo('1.8.1', 42)).toEqual({ version: '1.8.1', pid: 42 })
  })

  it('logs a launch of the same version at info level', () => {
    const note = describeSecondLaunch(launchInfo('1.8.1', 7), '1.8.1')
    expect(note.level).toBe('info')
    expect(note.message).toContain('v1.8.1')
  })

  it('warns when another version was launched while this one runs', () => {
    const note = describeSecondLaunch(launchInfo('1.8.1', 7), '1.8.0')
    expect(note.level).toBe('warn')
    expect(note.message).toContain('v1.8.1')
    expect(note.message).toContain('running v1.8.0')
  })

  it('warns about a launch from a copy that sends no data, and ignores malformed data', () => {
    for (const data of [undefined, null, 'x', {}, { version: 1, pid: 'a' }, { version: '1.8.1' }]) {
      const note = describeSecondLaunch(data, '1.8.1')
      expect(note.level).toBe('warn')
      expect(note.message).toContain('unknown')
    }
  })
})
