import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'
import {
  IPC_FAILURE_REPEATS,
  createIpcFailureLogger,
  describeIpcError
} from '../src/main/ipc/ipcFailure'
import { overlayBuiltInStampSchema, overlayCommandSchema } from '../src/shared/ipc-schemas'

describe('describeIpcError', () => {
  it('lists the failing field of a Zod error instead of dumping the issue JSON', () => {
    const result = overlayCommandSchema.safeParse({ type: 'stamp', stamp: 'banana' })
    expect(result.success).toBe(false)
    const text = describeIpcError((result as { error: ZodError }).error)
    expect(text).toContain('invalid input')
    expect(text).toContain('stamp')
    expect(text).not.toContain('"code"')
  })

  it('names the schema that rejected an unknown tool', () => {
    const result = overlayCommandSchema.safeParse({ type: 'tool', tool: 'laser' })
    expect(describeIpcError((result as { error: ZodError }).error)).toContain('tool')
  })

  it('uses the message of a plain error and the text of a non-error', () => {
    expect(
      describeIpcError(new Error('Only the annotation toolbar can send annotation commands'))
    ).toBe('Only the annotation toolbar can send annotation commands')
    expect(describeIpcError('boom')).toBe('boom')
  })

  it('is one short line', () => {
    const text = describeIpcError(new Error(`a\n  b\n${'x'.repeat(2000)}`))
    expect(text).not.toContain('\n')
    expect(text.length).toBeLessThanOrEqual(300)
  })

  it('accepts every stamp the schema knows', () => {
    for (const stamp of overlayBuiltInStampSchema.options) {
      expect(overlayCommandSchema.safeParse({ type: 'stamp', stamp }).success).toBe(true)
    }
  })
})

describe('createIpcFailureLogger', () => {
  it('names the channel and the reason', () => {
    const lines: string[] = []
    createIpcFailureLogger((line) => lines.push(line))('overlay-command', new Error('untrusted'))
    expect(lines).toEqual(['IPC overlay-command rejected: untrusted'])
  })

  it('writes a repeated failure a few times, then one notice, then nothing', () => {
    const lines: string[] = []
    const report = createIpcFailureLogger((line) => lines.push(line))
    for (let i = 0; i < 50; i++) report('panel-mic-command', new Error('same'))
    expect(lines).toHaveLength(IPC_FAILURE_REPEATS + 1)
    expect(lines[IPC_FAILURE_REPEATS]).toContain('keeps failing')
  })

  it('keeps counting channels and messages separately', () => {
    const lines: string[] = []
    const report = createIpcFailureLogger((line) => lines.push(line))
    for (let i = 0; i < 10; i++) report('a', new Error('x'))
    report('b', new Error('x'))
    report('a', new Error('y'))
    expect(lines.filter((line) => line.startsWith('IPC b'))).toHaveLength(1)
    expect(lines.filter((line) => line.includes('rejected: y'))).toHaveLength(1)
  })

  it('does not grow without bound for ever-changing messages', () => {
    const lines: string[] = []
    const report = createIpcFailureLogger((line) => lines.push(line))
    for (let i = 0; i < 1000; i++) report('c', new Error(`id ${i}`))
    expect(lines.length).toBeLessThanOrEqual(100)
  })
})
