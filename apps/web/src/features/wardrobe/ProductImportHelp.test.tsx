import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ImportStatus, RetailerDirectory } from './ProductImportHelp'

const t = (key: string) => key
describe('link import UI feedback', () => {
  it('renders import failure as an accessible error with a separate fallback explanation', () => {
    const html = renderToStaticMarkup(<ImportStatus t={t} notice={{ tone: 'error', message: 'Shop blocked access.', detail: 'Link-only suggestions were used.' }} />)
    expect(html).toContain('role="alert"')
    expect(html).toContain('wardrobe-import-status--error')
    expect(html).toContain('wardrobe-import-status-detail')
    expect(html).toContain('Shop blocked access.')
  })
  it('distinguishes partial imports from full success and link-only suggestions', () => {
    for (const tone of ['warning', 'success', 'info'] as const) {
      const html = renderToStaticMarkup(<ImportStatus t={t} notice={{tone, message:'Review'} } />)
      expect(html).toContain('role="status"')
      expect(html).toContain('wardrobe-import-status--' + tone)
      expect(html).not.toContain('role="alert"')
    }
  })
  it('provides shop-specific help, keyboard-focusable controls and searchable directory', () => {
    const html = renderToStaticMarkup(<RetailerDirectory t={t} />)
    expect(html).toContain('aria-label="Find a shop"')
    expect(html).toContain('swatch-search wardrobe-shop-search')
    expect(html).toContain('type="search"')
    expect(html).toContain('aria-label="AMI Paris: Import information"')
    expect(html).toContain('role="tooltip"')
    expect(html).toContain('A previous sample imported successfully.')
    expect(html).toContain('Recognised shops (10)')
    expect(html).not.toContain('aria-label="ASICS: Import information"')
    expect(html).not.toContain('aria-label="Zalando: Import information"')
    expect(html).not.toContain('Show all shops')
  })
})
