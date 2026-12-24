import { describe, expect, it } from 'vitest'
import {
  SUMMARY_HEADLINE_MAX_LENGTH,
  SUMMARY_HIGHLIGHT_MAX_LENGTH,
  SUMMARY_HIGHLIGHTS_MAX_COUNT,
  SUMMARY_SUGGESTION_MAX_LENGTH,
  WeeklySummary,
} from './aiSummary.ts'

const valid = {
  headline: 'A steady week: you focused on five of seven days.',
  highlights: ['Most of your time went to "Thesis", 4 h 10 min.', 'You finished 18 of 20 Pomodoros.'],
  suggestion: 'Try one short session on Saturday to keep the streak going.',
}

describe('WeeklySummary', () => {
  it('accepts a valid summary', () => {
    expect(WeeklySummary.parse(valid)).toEqual(valid)
  })

  it('needs one to three highlights', () => {
    expect(WeeklySummary.safeParse({ ...valid, highlights: [] }).success).toBe(false)
    const tooMany = Array.from({ length: SUMMARY_HIGHLIGHTS_MAX_COUNT + 1 }, () => 'Nice work.')
    expect(WeeklySummary.safeParse({ ...valid, highlights: tooMany }).success).toBe(false)
  })

  it('rejects empty and overlong text', () => {
    expect(WeeklySummary.safeParse({ ...valid, headline: '' }).success).toBe(false)
    expect(WeeklySummary.safeParse({ ...valid, headline: 'x'.repeat(SUMMARY_HEADLINE_MAX_LENGTH + 1) }).success).toBe(
      false,
    )
    expect(
      WeeklySummary.safeParse({ ...valid, highlights: ['x'.repeat(SUMMARY_HIGHLIGHT_MAX_LENGTH + 1)] }).success,
    ).toBe(false)
    expect(
      WeeklySummary.safeParse({ ...valid, suggestion: 'x'.repeat(SUMMARY_SUGGESTION_MAX_LENGTH + 1) }).success,
    ).toBe(false)
  })

  it('rejects a missing field', () => {
    const { suggestion: _, ...withoutSuggestion } = valid
    expect(WeeklySummary.safeParse(withoutSuggestion).success).toBe(false)
  })

  it('becomes a JSON Schema with only standard keywords and no extra properties', () => {
    const schema = WeeklySummary.toJSONSchema() as Record<string, unknown>
    expect(schema.type).toBe('object')
    expect(schema.additionalProperties).toBe(false)
    expect(schema.required).toEqual(['headline', 'highlights', 'suggestion'])
  })
})
