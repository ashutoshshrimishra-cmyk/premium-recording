import { describe, expect, it } from 'vitest'
import { createFirstUseLog } from '../src/renderer/src/overlay/canvasDiagnostics'

describe('createFirstUseLog', () => {
  it('writes a line only the first time a key is seen', () => {
    const lines: string[] = []
    const log = createFirstUseLog((line) => lines.push(line))
    log('down:draw:true', 'first')
    log('down:draw:true', 'second')
    log('down:text:true', 'third')
    expect(lines).toEqual(['first', 'third'])
  })

  it('stops after the line limit', () => {
    const lines: string[] = []
    const log = createFirstUseLog((line) => lines.push(line), 3)
    for (let i = 0; i < 10; i++) log(`k${i}`, `line ${i}`)
    expect(lines).toEqual(['line 0', 'line 1', 'line 2'])
  })
})
