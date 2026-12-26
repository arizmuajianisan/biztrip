import { describe, expect, it } from 'vitest'
import { budgetsSchema } from '../server/utils/budget'

const accepts = (value: unknown) => budgetsSchema.safeParse(value).success
const one = (over: object) => ({ categories: [{ name: 'Meals', amount: 1, ...over }], perDiem: 0 })

describe('budgetsSchema', () => {
  it('trims names, in any alphabet', () => {
    expect(budgetsSchema.parse(one({ name: ' 食事 ' }))).toEqual({
      categories: [{ name: '食事', amount: 1 }],
      perDiem: 0
    })
  })

  it('accepts a trip with only per diem', () => {
    expect(accepts({ categories: [], perDiem: 0 })).toBe(true)
  })

  // A tab opened before the update must get an error, not a save that does nothing.
  it('refuses the list sent by older versions of the page', () => {
    expect(accepts([{ category: 'hotel', amount: 1 }])).toBe(false)
  })

  it('refuses 21 categories', () => {
    const categories = Array.from({ length: 21 }, (_, i) => ({ name: `Category ${i}`, amount: 0 }))
    expect(accepts({ categories, perDiem: 0 })).toBe(false)
    expect(accepts({ categories: categories.slice(1), perDiem: 0 })).toBe(true)
  })

  it('refuses duplicate and reserved names', () => {
    expect(accepts({ categories: [{ name: 'Meals', amount: 0 }, { name: 'meals', amount: 0 }], perDiem: 0 })).toBe(false)
    expect(accepts(one({ name: 'per diem' }))).toBe(false)
  })

  it('refuses amounts out of range', () => {
    expect(accepts(one({ amount: -1 }))).toBe(false)
    expect(accepts(one({ amount: 1_000_000_001 }))).toBe(false)
    expect(accepts({ categories: [], perDiem: -1 })).toBe(false)
  })

  it('refuses an id that is not a uuid', () => {
    expect(accepts(one({ id: 'hotel' }))).toBe(false)
  })
})
