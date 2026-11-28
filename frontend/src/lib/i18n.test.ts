import { describe, expect, it } from 'vitest'
import { textDirection, translate } from './i18n'

describe('workspace localization', () => {
  it('uses right-to-left direction for Arabic locale variants', () => {
    expect(textDirection('ar')).toBe('rtl')
    expect(textDirection('ar-MA')).toBe('rtl')
    expect(textDirection('fr')).toBe('ltr')
    expect(textDirection('en')).toBe('ltr')
  })

  it('translates dynamic record editor labels', () => {
    expect(translate('fr', 'Edit note')).toBe('Modifier la note')
    expect(translate('fr', 'Search notes')).toBe('Rechercher des notes')
    expect(translate('en', 'Edit note')).toBe('Edit note')
  })
})
