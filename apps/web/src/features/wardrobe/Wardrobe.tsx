import { SwatchSelect } from "../../components/SwatchSelect";
import { SwatchSearch } from "../../components/SwatchSearch";
import { Icon } from "../../components/Icon";
import { ImportHelp, ImportStatus, RetailerDirectory } from './ProductImportHelp'
import { useEffect, useMemo, useRef, useState } from 'react'
import './Wardrobe.css'
import { GARMENT_PATTERNS, PATTERN_LABELS, normalizeGarmentPattern, PRODUCT_IMPORT_MESSAGES, productPhotoMessage, mergeImportedGarmentDetails, sameProductSourceUrl, productImportErrorCode, canSuggestProductFromImportError, normalizeProductSourceUrl, normalizePrivateImportRequestUrl, isActiveImportUrl, isKnownRetailerNavigation, suggestProductFromLink, importedDetailsTone, type ImportFeedback, REMOVED_WARDROBE_PHOTO_KEY, isRemovedWardrobePhoto, wardrobePhotoKeyAfterEdit, type GarmentPattern } from '@swatchwell/shared'
import { importWardrobeProduct } from './product-import'
import { reviewLoadedGarmentPhoto, type GarmentPhotoReview } from './local-photo-review'
import { supabase } from '../../lib/supabase'
import { useI18n, translateCategory } from '../../lib/i18n'
import { loadUserStyleData } from '../../lib/user-style-data'
import { assertWardrobeItemCurrent, saveWardrobeMutation } from '../../lib/wardrobe-sync'
import { useStyleDataRefresh } from '../../lib/use-style-data-refresh'
import { WardrobeSyncConflict, type WardrobeMutation } from '@swatchwell/shared'
import { authHref } from '../../lib/routes'
import { getWardrobePhotoUrl, uploadWardrobePhoto, deleteWardrobePhoto } from '../../lib/wardrobe-photos'
import { WardrobePhotoOptimizationError } from '../../lib/image-compression'

type Category =
  | 'Shirts'
  | 'T-shirts'
  | 'Polo shirts'
  | 'Sweaters'
  | 'Trousers'
  | 'Outerwear'
  | 'Shoes'
  | 'Accessories'

interface ClothingItem {
  id: string
  name: string
  category: Category
  color: string
  extraColors?: string[]
  brand: string
  notes: string
  imageKey: string
  createdAt: number
  purchasePrice?: number
  pattern?: GarmentPattern
  sourceUrl?: string
}

interface Draft {
  name: string
  category: Category
  color: string
  extraColors: string[]
  brand: string
  notes: string
  purchasePrice: string
  image: File | null
  pattern: GarmentPattern | ''
  sourceUrl: string
}

const categories: Category[] = [
  'Shirts',
  'T-shirts',
  'Polo shirts',
  'Sweaters',
  'Trousers',
  'Outerwear',
  'Shoes',
  'Accessories',
]

const emptyDraft: Draft = {
  name: '',
  category: 'Shirts',
  color: '#D8D4C9',
  extraColors: [],
  brand: '',
  notes: '',
  purchasePrice: '',
  image: null,
  pattern: '',
  sourceUrl: '',
}


export default function Wardrobe({accountId}: {accountId?:string|null} = {}) {
  const { t } = useI18n()
  const [items, setItems] = useState<ClothingItem[]>([])
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [wardrobeReady, setWardrobeReady] = useState(false)
  const readyRef = useRef(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [accountEmail, setAccountEmail] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const reloadRef = useRef<() => Promise<void>>(async () => {})
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All pieces')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  // A retry of the same new draft replaces one photo instead of creating duplicates.
  const pendingNewId = useRef<string | null>(null)
  const ownerRef = useRef<string | null>(null)
  const importGeneration = useRef(0)
  const [productLink, setProductLink] = useState('')
  const [privateUse, setPrivateUse] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importNotice, setImportNotice] = useState<ImportFeedback | null>(null)
  const [imagePreview, setImagePreview] = useState<{ file: File; url: string } | null>(null)
  const previewRef = useRef<HTMLImageElement>(null)
  const [manualPhoto, setManualPhoto] = useState<File | null>(null)
  const [photoReview, setPhotoReview] = useState<{ file: File; result: GarmentPhotoReview } | null>(null)
  const manualProductSource = normalizeProductSourceUrl(productLink)
  const requestProductSource = normalizePrivateImportRequestUrl(productLink)
  const differentProductSource = Boolean(draft.sourceUrl && !sameProductSourceUrl(draft.sourceUrl,manualProductSource))
  const canAutoImport = Boolean(requestProductSource && isActiveImportUrl(requestProductSource) && !isKnownRetailerNavigation(requestProductSource))
  const linkOnly = Boolean(manualProductSource && !differentProductSource && !canAutoImport)
  const linkHints = linkOnly ? suggestProductFromLink(productLink) : null
  const linkValidation = productLink.trim() ? (!manualProductSource ? t(PRODUCT_IMPORT_MESSAGES.invalid_url) : differentProductSource ? t("This link is different from the saved product link. Remove the saved link before importing another garment.") : !requestProductSource ? t("This link contains an unrecognised product selector. Use local link details or open the original page.") : !isActiveImportUrl(requestProductSource) ? t("Automatic import is unavailable for this link. Use link details or enter the garment manually.") : isKnownRetailerNavigation(requestProductSource) ? t(PRODUCT_IMPORT_MESSAGES.not_a_product) : "") : ""
  const editingItem = items.find(item => item.id === editing)

  useEffect(() => {
    if (!draft.image) { setImagePreview(null); return }
    const url = URL.createObjectURL(draft.image)
    setImagePreview({ file: draft.image, url })
    return () => URL.revokeObjectURL(url)
  }, [draft.image])

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    let active = true
    let generation = 0
    let initialized = false
    const client = supabase

    async function loadForUser(id: string, current: number) {
      try {
        const data = await loadUserStyleData()
        if (!active || current !== generation) return
        if (data?.userId !== id) throw new Error('Wardrobe unavailable.')

        const stored = data.wardrobe as ClothingItem[]
        const loadedPhotos: Record<string, string> = {}

        // Load bounded groups in parallel. A slow or absent photo must not
        // serialize every garment's request or replace the last confirmed list.
        for (let offset = 0; offset < stored.length; offset += 6) {
          if (!active || current !== generation) return
          await Promise.all(stored.slice(offset, offset + 6).map(async item => {
            try {
              const url = await getWardrobePhotoUrl(id, item.id, item.imageKey)
              if (url && active && current === generation) loadedPhotos[item.id] = url
            } catch { /* Missing photos do not prevent loading the collection. */ }
          }))
        }

        if (active && current === generation) {
          setItems(stored)
          setPhotos(loadedPhotos)
          readyRef.current = true
          setWardrobeReady(true)
          setError('')
        }
      } catch {
        if (active && current === generation) {
          setError(t('Your wardrobe could not be loaded. Please refresh the page.'))
        }
      } finally {
        if (active && current === generation) { setLoading(false); setRefreshing(false) }
      }
    }

    reloadRef.current = async () => {
      const id = ownerRef.current
      if (!active || !id) return
      const current = ++generation
      readyRef.current = false
      setWardrobeReady(false)
      setRefreshing(true)
      await loadForUser(id, current)
    }

    function scheduleUser(id: string | null) {
      if (!active || (initialized && ownerRef.current === id)) return
      initialized = true
      const current = ++generation
      ownerRef.current = id
      pendingNewId.current = null
      readyRef.current = false
      importGeneration.current++
      setWardrobeReady(false)
      setImporting(false)
      setSaving(false)
      setProductLink('')
      setPrivateUse(false)
      setImportNotice(null)
      setModalOpen(false)
      setEditing(null)
      setDraft(emptyDraft)
      setUserId(id)
      setItems([])
      setPhotos({})
      setError('')
      setRefreshing(false)
      setLoading(Boolean(id))
      // Never call a second Supabase auth operation inside onAuthStateChange.
      if (id) setTimeout(() => {
        if (active && current === generation) void loadForUser(id, current)
      }, 0)
    }

    const { data } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      const id = session?.user.email_confirmed_at ? session.user.id : null
      setAccountEmail(id ? session?.user.email ?? '' : '')
      scheduleUser(id)
    })

    return () => {
      active = false
      reloadRef.current = async () => {}
      importGeneration.current++
      ownerRef.current = null
      readyRef.current = false
      generation++
      data.subscription.unsubscribe()
    }
  }, [])

  useStyleDataRefresh(accountId===undefined?userId:accountId, () => reloadRef.current(), loading || refreshing || modalOpen || saving || importing)

  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase()

    return items.filter((item) => {
      const matchesCategory = filter === 'All pieces' || item.category === filter
      const matchesSearch =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.brand.toLowerCase().includes(query) ||
        item.notes.toLowerCase().includes(query) ||
        (normalizeGarmentPattern(item.pattern) ? t(PATTERN_LABELS[normalizeGarmentPattern(item.pattern)!]).toLowerCase().includes(query) : false)

      return matchesCategory && matchesSearch
    })
  }, [items, search, filter, t])

  async function persist(change: WardrobeMutation) {
    if (!userId || !readyRef.current || ownerRef.current !== userId) throw new Error(t('Sign in before saving wardrobe items.'))
    const merged = await saveWardrobeMutation(userId, change)
    if (ownerRef.current === userId) setItems(merged as ClothingItem[])
  }

  function syncError(error: unknown, fallback: string) {
    return t(error instanceof WardrobeSyncConflict ? 'This piece changed on another device. Close the editor and refresh your wardrobe before trying again.' : fallback)
  }

  function resetImport() {
    importGeneration.current++
    setImporting(false)
    setProductLink('')
    setPrivateUse(false)
    setImportNotice(null)
    setManualPhoto(null)
    setPhotoReview(null)
  }

  function closeModal() {
    pendingNewId.current = null
    resetImport()
    setModalOpen(false)
    setDraft(emptyDraft)
  }

  function applyLinkHints(source: string) {
    const hints = suggestProductFromLink(productLink)
    setDraft(previous => {
      if (previous.sourceUrl && !sameProductSourceUrl(previous.sourceUrl,source)) return previous
      const blank = !previous.name.trim()
      return {
        ...previous,
        sourceUrl: source,
        name: blank && hints ? hints.name : previous.name,
        brand: previous.brand || hints?.brand || '',
        category: blank && previous.category === emptyDraft.category && hints ? hints.category : previous.category,
        color: blank && previous.color === emptyDraft.color && !previous.extraColors.length ? hints?.color ?? previous.color : previous.color,
        pattern: previous.pattern || hints?.pattern || '',
      }
    })
    return hints ? t('Suggestions are based only on the text of the link, not on the shop page. Review all details and add a lawful photo.') :
      t('Product link saved. No reliable garment details could be inferred from the link; enter them manually.')
  }

  function keepProductLink() {
    if (!userId || ownerRef.current !== userId || !readyRef.current || loading || importing || saving) return
    const source = normalizeProductSourceUrl(productLink)
    if (!source) return
    if (draft.sourceUrl && !sameProductSourceUrl(draft.sourceUrl,source)) {
      setImportNotice({ tone: 'error', message: t('This link is different from the saved product link. Remove the saved link before importing another garment.') })
      return
    }
    setImportNotice({ tone: 'info', message: applyLinkHints(source) })
  }

  async function handleImport() {
    if (!userId || ownerRef.current !== userId || !readyRef.current || loading || !productLink.trim() || importing || saving) return
    const source=normalizeProductSourceUrl(productLink)
    if (!source) {
      setImportNotice({ tone: 'error', message: t(PRODUCT_IMPORT_MESSAGES.invalid_url) })
      return
    }
    const requestUrl=normalizePrivateImportRequestUrl(productLink)
    if (!requestUrl) { setImportNotice({ tone: 'error', message: t('This link contains an unrecognised product selector. Use local link details or open the original page.') }); return }
    if (!isActiveImportUrl(requestUrl)) { setImportNotice({ tone: 'error', message: t(PRODUCT_IMPORT_MESSAGES.unsupported_retailer) }); return }
    if (isKnownRetailerNavigation(requestUrl)) { setImportNotice({ tone: 'error', message: t(PRODUCT_IMPORT_MESSAGES.not_a_product) }); return }
    if (!privateUse) { setImportNotice({ tone: 'error', message: t(PRODUCT_IMPORT_MESSAGES.private_use_required) }); return }
    if (draft.sourceUrl && !sameProductSourceUrl(draft.sourceUrl,source)) {
      setImportNotice({ tone: 'error', message: t('This link is different from the saved product link. Remove the saved link before importing another garment.') })
      return
    }
    const before = draft
    const generation = ++importGeneration.current
    const owner = userId
    const current = () => generation === importGeneration.current && ownerRef.current === owner
    setImporting(true)
    setImportNotice(null)
    setError('')
    try {
      const result = await importWardrobeProduct(requestUrl)
      // Copy permission is not automatically permission to analyse pixels.
      const colors = result.colors
      if (!current()) return
      setDraft(previous => {
        const details=mergeImportedGarmentDetails(before,previous,result,categories.includes(result.category as Category)?result.category as Category:undefined)
        return {...details,image:previous.image&&previous.image===manualPhoto?previous.image:
          result.image??(sameProductSourceUrl(previous.sourceUrl,result.sourceUrl)?previous.image:null)}
      })
      const notices = [t('Review the imported details before adding this piece. Colours and patterns are estimates.')]
      if (result.matchedSourceUrl) notices.push(t('The product was matched to the same article at another shop. Review the photo and details.'))
      if (!colors.length) notices.push(t('No reliable colour was found. Choose the correct colour manually.'))
      if (!result.category) notices.push(t('The garment category could not be detected. Select the correct category.'))
      if (!result.image) notices.push(t(productPhotoMessage(result.photoStatus)))
      else if(before.image&&before.image===manualPhoto)notices.push(t("Your selected photo was kept."))
      else if(result.photoDimensions)notices.push(t("Imported photo resolution:")+" "+result.photoDimensions.width+" × "+result.photoDimensions.height+" px.")
      setImportNotice({ tone: importedDetailsTone(Boolean(result.image), colors.length > 0, Boolean(result.category)), message: notices.join(' ') })
    } catch (error) {
      if (!current()) return
      const code = productImportErrorCode(error instanceof Error ? error.message : '')
      if (canSuggestProductFromImportError(code)) {
        const notice=applyLinkHints(source)
        setImportNotice({ tone: 'error', message: t(PRODUCT_IMPORT_MESSAGES[code]), detail: notice })
      } else setImportNotice({ tone: 'error', message: t(PRODUCT_IMPORT_MESSAGES[code]) })
    } finally {
      if (current()) setImporting(false)
    }
  }

  function checkManualPhoto() {
    const file = draft.image
    const preview = previewRef.current
    if (!file || file !== manualPhoto || importing || saving || !preview || imagePreview?.file !== file || preview.getAttribute('src') !== imagePreview.url) return
    setPhotoReview({ file, result: reviewLoadedGarmentPhoto(preview) })
  }

  function openNew() {
    if (!wardrobeReady || !readyRef.current || loading || saving) return
    pendingNewId.current = null
    resetImport()
    setEditing(null)
    setDraft(emptyDraft)
    setError('')
    setModalOpen(true)
  }

  function openEdit(item: ClothingItem) {
    if (!wardrobeReady || !readyRef.current || loading || saving) return
    resetImport()
    setEditing(item.id)
    setDraft({
      name: item.name,
      category: item.category,
      color: item.color,
      extraColors: item.extraColors ?? [],
      brand: item.brand,
      notes: item.notes,
      purchasePrice: item.purchasePrice === undefined ? "" : String(item.purchasePrice),
      pattern: normalizeGarmentPattern(item.pattern) ?? '',
      sourceUrl: item.sourceUrl ?? '',
      image: null,
    })
    setError('')
    setModalOpen(true)
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (importing || saving || loading || !readyRef.current || !userId || ownerRef.current !== userId) return
    if (!draft.name.trim()) {
      setError(t('Please enter a name for this piece.'))
      return
    }

    setSaving(true)
    setError('')

    try {
      const existing = items.find((item) => item.id === editing)
      const id = existing?.id ?? (pendingNewId.current ??= crypto.randomUUID())
      if (!userId) throw new Error(t('Sign in before saving wardrobe items.'))
      const imageKey = wardrobePhotoKeyAfterEdit(userId, id, existing?.imageKey, Boolean(draft.image))
      if (draft.image) {
        await uploadWardrobePhoto(userId, id, draft.image, async () => {
          if (ownerRef.current !== userId || !readyRef.current) throw new Error(t('Sign in before saving wardrobe items.'))
          if (existing) await assertWardrobeItemCurrent(userId,id,existing)
        })
      }

      const updated: ClothingItem = {
        id,
        name: draft.name.trim(),
        category: draft.category,
        color: draft.color,
        extraColors: [...new Set(
          draft.extraColors.filter((color) =>
            /^#[0-9a-fA-F]{6}$/.test(color),
          ),
        )].slice(0, 5),
        ...(draft.pattern ? { pattern: draft.pattern } : {}),
        ...(draft.sourceUrl ? { sourceUrl: draft.sourceUrl } : {}),
        brand: draft.brand.trim(),
        notes: draft.notes.trim(),
        imageKey,
        createdAt: existing?.createdAt ?? Date.now(),
        ...(draft.purchasePrice.trim() !== "" ? { purchasePrice: Number(draft.purchasePrice) } : {}),
      }

      await persist({ id, previous: existing ?? null, next: updated, touch: Boolean(draft.image) })
      if (ownerRef.current !== userId) return

      if (draft.image) {


        // A temporary signing error does not mean the committed save failed.
        const photoUrl = await getWardrobePhotoUrl(userId, id).catch(() => null)
        if (photoUrl && ownerRef.current === userId) {
          setPhotos((current) => ({ ...current, [id]: photoUrl }))
        }
      }

      if (ownerRef.current === userId) closeModal()
    } catch (error) {
      if (ownerRef.current === userId) setError(error instanceof WardrobePhotoOptimizationError
        ? t('This photo could not be optimized. Choose a valid JPG, PNG or WebP under 10 MB.')
        : syncError(error,'Could not save this piece. Please try again.'))
    } finally {
      if (ownerRef.current === userId) setSaving(false)
    }
  }

  function clearDisplayedPhoto(id: string) {
    setPhotos(current => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  async function handleRemoveStoredPhoto(item: ClothingItem) {
    if (!userId || ownerRef.current !== userId || loading || saving || importing || !readyRef.current) return
    if (!window.confirm(t('Remove the saved photo? The garment and product link will be kept.'))) return
    setSaving(true)
    setError('')
    try {
      await assertWardrobeItemCurrent(userId,item.id,item)
      await deleteWardrobePhoto(userId,item.id,item.imageKey)
      if (ownerRef.current !== userId) return
      clearDisplayedPhoto(item.id)
      await persist({id:item.id,previous:item,next:{...item,imageKey:REMOVED_WARDROBE_PHOTO_KEY}})
    } catch (error) {
      if (ownerRef.current === userId) setError(syncError(error,'Photo removal could not be completed. Please try again.'))
    } finally {
      if (ownerRef.current === userId) setSaving(false)
    }
  }

  async function handleDelete(item: ClothingItem) {
    if (!userId || ownerRef.current !== userId || loading || saving || !readyRef.current) return
    if (!window.confirm(t("Remove item confirmation").replace("{name}", item.name))) return
    setSaving(true)
    setError('')
    try {
      // Keep the item available for retry if its photo cannot be removed.
      await assertWardrobeItemCurrent(userId,item.id,item)
      await deleteWardrobePhoto(userId,item.id,item.imageKey)
      if (ownerRef.current !== userId) return
      clearDisplayedPhoto(item.id)
      await persist({id:item.id,previous:item,next:null})
    } catch (error) {
      if (ownerRef.current === userId) setError(syncError(error,'Could not remove this piece. Please try again.'))
    } finally {
      if (ownerRef.current === userId) setSaving(false)
    }
  }

  if (!userId && !loading) {
    return (
      <div className="page-content subpage wardrobe-page">
        <div className="wardrobe-intro">
          <h1>{t('Your wardrobe')}</h1>
          <p>{t('Sign in with the same account on both Swatchwell websites to access your existing wardrobe.')}</p>
          <a className="primary-button" href={authHref('Sign in','/wardrobe')}>{t('Sign in')} <Icon name="arrow-up-right"/></a>
        </div>
      </div>
    )
  }

  return (
    <div className="page-content subpage wardrobe-page">
      <div className="wardrobe-intro">
        <div>
          <div className="eyebrow">{t('YOUR PERSONAL COLLECTION')}</div>
          <h1>{t('My')} <em>{t('wardrobe.')}</em></h1>
          <p className="welcome-copy">
            {t('Everything you own, thoughtfully brought together.')}
          </p>
        </div>

        <div className="wardrobe-actions">
          <button type="button" className="wardrobe-sync-button" disabled={loading || refreshing || saving || importing || modalOpen} onClick={() => void reloadRef.current()}>
            <Icon name="refresh"/>{t(refreshing ? 'Refreshing wardrobe…' : 'Refresh wardrobe')}
          </button>
          <button className="primary-button wardrobe-add" disabled={loading || !userId || !wardrobeReady || saving} onClick={openNew}>
            <span className="add-symbol">+</span>{t('Add a piece')}
          </button>
        </div>
      </div>
      {accountEmail && <div className="wardrobe-account-status">
        <a href="/account">{t('Signed in as')} <strong>{accountEmail}</strong></a>
        {wardrobeReady && <span role="status">{t('Synced to your account')}</span>}
      </div>}

      <div className="wardrobe-summary">
        <div>
          <strong>{items.length.toString().padStart(2, '0')}</strong>
          <span>{t('PIECES IN YOUR WARDROBE')}</span>
        </div>
        <div>
          <strong>{new Set(items.map((item) => item.category)).size.toString().padStart(2, '0')}</strong>
          <span>{t('CATEGORIES')}</span>
        </div>
        <div>
          <strong>{new Set(
                        items.flatMap((item) => [
                          item.color.toLowerCase(),
                          ...(item.extraColors ?? []).map((color) =>
                            color.toLowerCase(),
                          ),
                        ]),
                      ).size.toString().padStart(2, '0')}</strong>
          <span>{t('UNIQUE COLOURS')}</span>
        </div>
      </div>

      <div className="wardrobe-toolbar">
        <SwatchSearch className="wardrobe-search" value={search} onValueChange={setSearch}
          placeholder={t("Search your wardrobe...")} label={t("Search wardrobe")}
          clearLabel={t("Clear search")} />

        <SwatchSelect
          value={filter}
          onValueChange={(event) => setFilter(event)}
          aria-label={t("Filter by category")}
        >
          <option value="All pieces">{t('All pieces')}</option>
          {categories.map((category) => (
            <option key={category} value={category}>{translateCategory(category, t)}</option>
          ))}
        </SwatchSelect>
      </div>

      {error && !modalOpen && <p className="wardrobe-error">{error}</p>}

      {loading || (refreshing && !items.length) ? (
        <div className="wardrobe-empty">{t('Preparing your collection...')}</div>
      ) : !wardrobeReady && items.length === 0 ? (
        <div className="wardrobe-empty" role="status">{t('Your wardrobe could not be loaded. Please refresh the page.')}</div>
      ) : visibleItems.length === 0 ? (
        <div className="wardrobe-empty">
          <div className="empty-symbol">◇</div>
          <h2>{items.length === 0 ? t('A wardrobe of your own.') : t('No pieces found.')}</h2>
          <p>
            {items.length === 0
              ? t('Start with a favourite piece. Add a photo and a few details to make it yours.')
              : t('Try another search or category, or add a new piece.')}
          </p>
          {items.length === 0 && (
            <button className="primary-button" disabled={!wardrobeReady || loading || saving} onClick={openNew}>{t('Add your first piece')} <span><Icon name="arrow-up-right"/></span></button>
          )}
        </div>
      ) : (
        <div className="wardrobe-live-grid">
          {visibleItems.map((item) => (
            <article className="wardrobe-live-card" key={item.id}>
              <div className="wardrobe-live-image">
                {photos[item.id] ? (
                  <img src={photos[item.id]} alt={item.name} loading="lazy" decoding="async" />
                ) : (
                  <div className="wardrobe-no-photo">
                    <span>SWATCHWELL</span>
                    <div style={{ backgroundColor: item.color }} />
                    <small>{t('NO IMAGE')}</small>
                  </div>
                )}
              </div>
              <div className="wardrobe-card-actions">
                <button onClick={() => openEdit(item)} aria-label={`${t('Edit')} ${item.name}`}>{t('Edit')}</button>
                <button onClick={() => handleDelete(item)} aria-label={`${t("Delete")} ${item.name}`}>×</button>
              </div>
              <div className="wardrobe-live-details">
                <div>
                  <span className="wardrobe-category">{translateCategory(item.category, t)}{normalizeGarmentPattern(item.pattern) && <> · {t(PATTERN_LABELS[normalizeGarmentPattern(item.pattern)!])}</>}</span>
                  <h3>{item.name}</h3>
                  <p>{item.brand || t('No brand added')}</p>
                </div>
                <div className="wardrobe-live-colors" aria-label={t("Garment colours")}>
                {[item.color, ...(item.extraColors ?? [])].map((color, index) => (
                  <span
                    className="wardrobe-live-color"
                    key={`${item.id}-${index}`}
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                ))}
              </div>
              </div>
              {item.notes && <p className="wardrobe-notes">{item.notes}</p>}
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="wardrobe-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !saving) closeModal()
        }}>
          <form className="wardrobe-modal" onSubmit={handleSave}>
            <div className="wardrobe-modal-header">
              <div>
                <div className="eyebrow">{editing ? t('REFINE YOUR COLLECTION') : t('ADD TO YOUR COLLECTION')}</div>
                <h2>{editing ? t('Edit your piece.') : t('A new favourite.')}</h2>
              </div>
              <button type="button" className="modal-close" aria-label={t("Close")} disabled={saving} onClick={closeModal}>×</button>
            </div>

            {!editing && (
              <div className="wardrobe-import" aria-busy={importing}>
                <div className="wardrobe-import-heading">
                  <label htmlFor="wardrobe-product-link">{t('IMPORT FROM A PRODUCT LINK')}</label>
                  <ImportHelp label={t('About link import')} text={t("Paste a product link. Where automatic access is allowed, import its details and photo. Otherwise Swatchwell can suggest details from the link itself, without contacting the shop.")} />
                </div>
                <div className="wardrobe-import-input">
                  <input id="wardrobe-product-link" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="https://…" value={productLink}
                    aria-invalid={Boolean(linkValidation && !linkOnly)} aria-describedby={linkValidation ? 'wardrobe-import-validation' : undefined}
                    disabled={importing || saving} onChange={(event) => { setProductLink(event.target.value); setPrivateUse(false); setImportNotice(null) }} />
                </div>
                {linkValidation && <ImportStatus id="wardrobe-import-validation" notice={{tone: linkOnly ? 'info' : 'error', message: linkValidation}} t={t} />}
                {importNotice && importNotice.message !== linkValidation && <ImportStatus notice={importNotice} t={t} />}
                {linkOnly ? (
                  <button type="button" className="primary-button wardrobe-import-primary" disabled={importing || saving || loading || !wardrobeReady || differentProductSource} onClick={keepProductLink}>
                    {t(linkHints ? "Use details from link only" : "Keep product link")}
                  </button>
                ) : <>
                <label className="wardrobe-private-use"><input type="checkbox" checked={privateUse} disabled={importing || saving} onChange={event => { setPrivateUse(event.target.checked); if (importNotice?.message === t(PRODUCT_IMPORT_MESSAGES.private_use_required)) setImportNotice(null) }} /><span>{t("I am importing this garment for my own lawful private use.")}</span></label>
                {requestProductSource && !privateUse && !differentProductSource && <p className="wardrobe-field-hint">{t(PRODUCT_IMPORT_MESSAGES.private_use_required)}</p>}
                <button type="button" className="primary-button wardrobe-import-primary" disabled={!requestProductSource || !isActiveImportUrl(requestProductSource) || isKnownRetailerNavigation(requestProductSource) || !privateUse || importing || saving || loading || !wardrobeReady || differentProductSource} onClick={() => void handleImport()}>
                  {importing && <span className="wardrobe-import-spinner" aria-hidden="true" />}
                  {t(importing ? 'Importing product…' : 'Import product')}
                </button>
                </>}
                {importing && <p className="wardrobe-field-hint" role="status">{t('Retrieving product details and checking the photo. Keep this editor open.')}</p>}
                <div className="wardrobe-import-actions">
                  {!linkOnly && <button type="button" className="wardrobe-import-secondary" disabled={!manualProductSource || importing || saving || loading || !wardrobeReady || differentProductSource} onClick={keepProductLink}>
                    {t("Use details from link only")}
                  </button>}
                  {requestProductSource && <a className="wardrobe-import-secondary" href={requestProductSource} target="_blank" rel="noopener noreferrer">{t("Open original product page")} <Icon name="arrow-up-right" /></a>}
                </div>
                <RetailerDirectory t={t} />
              </div>
            )}
            {draft.sourceUrl && (
              <div className="wardrobe-import-source">
                <p className="wardrobe-field-hint">{t('Product link')}: {draft.sourceUrl}</p>
                <button type="button" className="wardrobe-import-secondary" disabled={importing || saving} onClick={() => { setDraft(previous => ({ ...previous, sourceUrl: '' })); setImportNotice(null) }}>
                  {t('Remove product link')}
                </button>
              </div>
            )}

            <p className="wardrobe-field-hint">{t('Only add photos you are legally allowed to copy and keep in your private wardrobe, such as your own photos or a permitted private copy. Avoid identifiable people unless you have the appropriate rights.')}</p>
            {editingItem && !draft.image && !isRemovedWardrobePhoto(editingItem.imageKey) && (editingItem.imageKey || photos[editingItem.id]) && (
              <div className="wardrobe-stored-photo">
                {photos[editingItem.id] && <img className="wardrobe-import-preview" src={photos[editingItem.id]} alt={t('Garment photo preview')} decoding="async" />}
                <button type="button" className="wardrobe-import-secondary" disabled={importing || saving || loading}
                  onClick={() => void handleRemoveStoredPhoto(editingItem)}>
                  {t('Remove stored photo')}
                </button>
              </div>
            )}
            <label className="photo-upload" data-disabled={importing || saving}>
              {draft.image ? (
                <>
                  {imagePreview?.file === draft.image && <img ref={previewRef} className="wardrobe-import-preview" src={imagePreview.url} alt={t('Garment photo preview')} decoding="async" />}
                  <span>{draft.image.name}</span>
                </>
              ) : (
                <>
                  <Icon name="upload" className="upload-icon" />
                  <strong>{editing ? t('Choose a new photo') : t('Add a photograph')}</strong>
                  <small>{t('JPG, PNG or WEBP · Up to 10 MB')}</small>
                </>
              )}
              <input
                ref={fileRef}
                className="swatch-file-hidden"
                type="file"
                aria-label={t(editing ? "Choose a new photo" : "Add a photograph")}
                accept="image/jpeg,image/png,image/webp"
                disabled={importing || saving}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (!file) return

                  if (file.size > 10 * 1024 * 1024) {
                    setError(t('Please choose an image smaller than 10 MB.'))
                    event.target.value = ''
                    return
                  }

                  setError('')
                  setManualPhoto(file)
                  setPhotoReview(null)
                  setDraft((current) => ({ ...current, image: file }))
                }}
              />
            </label>
            {draft.image && (
              <button type="button" className="wardrobe-import-secondary" disabled={importing || saving}
                onClick={() => { setManualPhoto(null); setPhotoReview(null); setDraft(previous => ({ ...previous, image: null })); if (fileRef.current) fileRef.current.value = '' }}>
                {t("Remove selected photo")}
              </button>
            )}
            {draft.image && draft.image === manualPhoto && (
              <div>
                <p className="wardrobe-field-hint">{t("For your own or authorised photos. This check stays on your device and does not identify people or confirm a front view.")}</p>
                <button type="button" className="wardrobe-import-secondary" disabled={importing || saving || imagePreview?.file !== draft.image} onClick={checkManualPhoto}>
                  {t("Check photo quality locally")}
                </button>
                {photoReview && photoReview.file === draft.image && (
                  <div className="wardrobe-field-hint" role="status" aria-live="polite">
                    {photoReview.result.width > 0 && photoReview.result.height > 0 && <p>{photoReview.result.width} × {photoReview.result.height} px</p>}
                    {photoReview.result.dimensionQuality === 'low-resolution' && <p>{t("This photo has a low resolution. A larger original may look clearer.")}</p>}
                    <p>{t(photoReview.result.composition === 'empty' ? "The photo may be nearly empty or have very little contrast. Check that the garment is visible." :
                      photoReview.result.composition === 'edge-contact' ? "The garment may touch the image edges. Check that the entire piece is visible." :
                      photoReview.result.composition === 'centred' ? "Resolution and composition checked. Confirm that the whole garment is shown from the front without a person." :
                      photoReview.result.composition === 'unavailable' ? "This photo could not be checked locally. You can still review it yourself." :
                      "The composition could not be assessed reliably. Check the photo yourself.")}</p>
                  </div>
                )}
              </div>
            )}

            <label className="wardrobe-field">
              <span>{t('NAME *')}</span>
              <input
                required
                maxLength={70}
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder={t("e.g. Classic Oxford Shirt")}
              />
            </label>

            <div className="wardrobe-form-row">
              <label className="wardrobe-field">
                <span>{t('CATEGORY')}</span>
                <SwatchSelect
                  value={draft.category}
                  onValueChange={(event) => setDraft({ ...draft, category: event as Category })}
                >
                  {categories.map((category) => <option key={category} value={category}>{translateCategory(category, t)}</option>)}
                </SwatchSelect>
              </label>
              <label className="wardrobe-field">
                <span>{t('BRAND')}</span>
                <input
                  maxLength={50}
                  value={draft.brand}
                  onChange={(event) => setDraft({ ...draft, brand: event.target.value })}
                  placeholder={t("Brand name")}
                />
              </label>
            </div>

            <label className="wardrobe-field">
              <span>{t('PATTERN')}</span>
              <SwatchSelect value={draft.pattern} onValueChange={(event) => setDraft({ ...draft, pattern: normalizeGarmentPattern(event) ?? '' })}>
                <option value="">{t('Not specified')}</option>
                {GARMENT_PATTERNS.map((pattern) => <option key={pattern} value={pattern}>{t(PATTERN_LABELS[pattern])}</option>)}
              </SwatchSelect>
            </label>

            <label className="wardrobe-field">
              <span>{t('COLOUR')}</span>
              <div className="wardrobe-color-input">
                <input
                  type="color"
                  value={draft.color}
                  onChange={(event) => setDraft({ ...draft, color: event.target.value })}
                />
                <span>{draft.color.toUpperCase()}</span>
              </div>
            </label>

            <div className="wardrobe-field">
              <span>{t('EXTRA COLOURS (OPTIONAL)')}</span>
              <p className="wardrobe-field-hint">
                {t('Add up to five additional colours. Leave empty for a single-colour piece.')}
              </p>

              {draft.extraColors.map((color, index) => (
                <div className="wardrobe-extra-color-row" key={index}>
                  <input
                    type="color"
                    value={color}
                    aria-label={`${t("Extra colour")} ${index + 1}`}
                    onChange={(event) => {
                      const next = [...draft.extraColors]
                      next[index] = event.target.value
                      setDraft({ ...draft, extraColors: next })
                    }}
                  />
                  <span>{color.toUpperCase()}</span>
                  <button
                    type="button"
                    className="remove-extra-color"
                    onClick={() => setDraft({
                      ...draft,
                      extraColors: draft.extraColors.filter((_, i) => i !== index),
                    })}
                  >
                    {t('Remove')}
                  </button>
                </div>
              ))}

              <button
                type="button"
                className="add-extra-color"
                disabled={draft.extraColors.length >= 5}
                onClick={() => setDraft({
                  ...draft,
                  extraColors: [...draft.extraColors, '#808080'],
                })}
              >
                + {t('Add another colour')}
              </button>
            </div>

            <label className="wardrobe-field">
              <span>{t("PURCHASE PRICE (EUR, OPTIONAL)")}</span>
              <input type="number" min="0" step="0.01" value={draft.purchasePrice} onChange={(event) => setDraft({ ...draft, purchasePrice: event.target.value })} placeholder="0.00" />
              <small className="wardrobe-field-hint">{t("Used only for your private cost-per-wear insights.")}</small>
            </label>

            <label className="wardrobe-field">
              <span>{t('NOTES')}</span>
              <textarea
                rows={3}
                maxLength={300}
                value={draft.notes}
                onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                placeholder={t("Fit, material, occasion or anything worth remembering...")}
              />
            </label>

            {error && <p className="wardrobe-error" role="alert">{error}</p>}

            <div className="wardrobe-modal-footer">
              <button type="button" className="cancel-button" disabled={saving} onClick={closeModal}>{t('Cancel')}</button>
              <button type="submit" className="primary-button" disabled={saving || importing || loading || !wardrobeReady}>
                {saving ? t('Saving…') : editing ? t('Save changes') : t('Add to wardrobe')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

