import { describe, expect, it } from 'vitest'
import { exceedsLimit } from '../shared/domain/limits'

describe('exceedsLimit', () => {
  it('allows filling up to the limit exactly', () => {
    expect(exceedsLimit(99, 1, 100)).toBe(false)
  })

  it('refuses anything past it', () => {
    expect(exceedsLimit(100, 1, 100)).toBe(true)
    expect(exceedsLimit(40, 61, 100)).toBe(true)
  })
})
