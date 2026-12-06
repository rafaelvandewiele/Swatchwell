import { File } from 'expo-file-system';
import { GARMENT_PATTERNS, PATTERN_LABELS, normalizeGarmentPattern, normalizeImportedProduct, readProductImportError, productImportErrorCode, PRODUCT_IMPORT_MESSAGES, normalizeProductSourceUrl, normalizePrivateImportRequestUrl, suggestProductFromLink, IMPORT_RETAILER_NAMES, photoDimensionQuality, REMOVED_WARDROBE_PHOTO_KEY, isRemovedWardrobePhoto, type GarmentPattern } from '@swatchwell/shared';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Screen from '../../components/Screen';
import { supabase } from '../../lib/supabase';


const CATEGORIES = [
  'All',
  'Shirts',
  'T-shirts',
  'Polo shirts',
  'Sweaters',
  'Knitwear',
  'Trousers',
  'Outerwear',
  'Shoes',
  'Accessories',
] as const;

type Category = Exclude<(typeof CATEGORIES)[number], 'All'>;

interface Garment {
  id: string;
  name: string;
  category: Category;
  brand: string;
  color: string;
  extraColors: string[];
  imageUri: string | null;
  imageKey: string;
  notes: string;
  createdAt: number;
  pattern?: GarmentPattern;
  sourceUrl?: string;
  purchasePrice?: number;
}

const COLOR_PALETTE: { name: string; colors: string[] }[] = [
  {
    name: 'Reds',
    colors: ['#FCE4E4', '#F5B7B1', '#E99696', '#E57373', '#D9534F', '#C0392B', '#A93226', '#7B241C'],
  },
  {
    name: 'Oranges',
    colors: ['#FDEBD0', '#FAD7A0', '#F8C471', '#F0B27A', '#E59866', '#DC7633', '#BA4A00', '#873600'],
  },
  {
    name: 'Yellows',
    colors: ['#FFF9C4', '#FFF176', '#FFEE58', '#F7DC6F', '#F4D03F', '#D4AC0D', '#B7950B', '#7D6608'],
  },
  {
    name: 'Greens',
    colors: ['#E8F5E9', '#C8E6C9', '#A5D6A7', '#81C784', '#66BB6A', '#388E3C', '#287A45', '#145A32'],
  },
  {
    name: 'Blues',
    colors: ['#E3F2FD', '#BBDEFB', '#90CAF9', '#64B5F6', '#42A5F5', '#2874A6', '#1F618D', '#154360'],
  },
  {
    name: 'Purples',
    colors: ['#F3E5F5', '#E1BEE7', '#CE93D8', '#BA68C8', '#AB47BC', '#884EA0', '#6C3483', '#4A235A'],
  },
  {
    name: 'Pinks',
    colors: ['#FCE4EC', '#F8BBD0', '#F48FB1', '#F06292', '#EC407A', '#D81B60', '#AD1457', '#880E4F'],
  },
  {
    name: 'Browns',
    colors: ['#EFEBE9', '#D7CCC8', '#BCAAA4', '#A1887F', '#8D6E63', '#795548', '#5D4037', '#3E2723'],
  },
  {
    name: 'Neutrals',
    colors: ['#FFFFFF', '#F5F5F0', '#E8E6DF', '#D6D3CA', '#B8B5AC', '#99968D', '#77776F', '#4A4A46'],
  },
  {
    name: 'Dark tones',
    colors: ['#ECEFF1', '#CFD8DC', '#90A4AE', '#607D8B', '#455A64', '#37474F', '#263238', '#17212B'],
  },
];

const EMPTY_FORM = {
  name: '',
  category: 'T-shirts' as Category,
  brand: '',
  color: '#34495E',
  extraColors: [] as string[],
  imageUri: null as string | null,
  pattern: '' as GarmentPattern | '',
  sourceUrl: '',
};

function normalizeHex(value: string): string | null {
  const hex = value.trim().startsWith('#')
    ? value.trim()
    : `#${value.trim()}`;

  return /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex.toUpperCase() : null;
}

// Decode bounded server-provided image data without relying on browser-only APIs.
function decodeImportedPhoto(base64: string): ArrayBuffer {
  if (base64.length > 2700000 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new Error('Invalid imported photo.');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const size = base64.length / 4 * 3 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
  if (size > 2000000) throw new Error('Imported photo is too large.');
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (let i = 0; i < base64.length; i += 4) {
    const n = (alphabet.indexOf(base64[i]) << 18) | (alphabet.indexOf(base64[i+1]) << 12) | (Math.max(0, alphabet.indexOf(base64[i+2])) << 6) | Math.max(0, alphabet.indexOf(base64[i+3]));
    if (offset < size) bytes[offset++] = n >> 16;
    if (offset < size) bytes[offset++] = n >> 8;
    if (offset < size) bytes[offset++] = n;
  }
  return bytes.buffer;
}

export default function WardrobeScreen() {
  const loadVersion = useRef(0);
  const importVersion = useRef(0);
  const ownerRef = useRef<string | null>(null);
  const [productLink, setProductLink] = useState('');
  const [privateUse, setPrivateUse] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState('');
  const [showRetailers, setShowRetailers] = useState(false);
  const manualProductSource = normalizeProductSourceUrl(productLink);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<Garment[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] =
    useState<(typeof CATEGORIES)[number]>('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [wardrobeReady, setWardrobeReady] = useState(false);
  const readyRef = useRef(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const editingItem = items.find(item => item.id === editingId);
  const [localPhotoInfo, setLocalPhotoInfo] = useState<{ uri: string; width: number; height: number } | null>(null);
  const [colorPickerTarget, setColorPickerTarget] = useState<'main' | number | null>(null);

  useEffect(() => {
    let active = true;

    async function refresh() {
      await loadItems();
    }

    void refresh();

    const client = supabase;
    const authListener = client?.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      if (event === 'SIGNED_OUT') {
        readyRef.current = false;
        setWardrobeReady(false);
        ownerRef.current = null;
        resetImport();
        setSaving(false);
        loadVersion.current += 1;
        setItems([]);
        setPhotoUrls({});
        setCurrentUserId(null);
        setLoading(false);
        setModalVisible(false);
        setEditingId(null);
        setForm(EMPTY_FORM);
        return;
      }

      if (event === 'SIGNED_IN' && ownerRef.current !== session?.user.id) {
        readyRef.current = false;
        setWardrobeReady(false);
        ownerRef.current = null;
        resetImport();
        setSaving(false);
        loadVersion.current += 1;
        setItems([]);
        setPhotoUrls({});
        setCurrentUserId(null);
        setLoading(true);
        setModalVisible(false);
        setEditingId(null);
        setForm(EMPTY_FORM);
        setTimeout(() => {
          if (active) void loadItems();
        }, 0);
      }
    });
    return () => {
      active = false;
      importVersion.current += 1;
      ownerRef.current = null;
      readyRef.current = false;
      loadVersion.current += 1;
      authListener?.data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!currentUserId || !supabase) return;

    const channel = supabase
      .channel(`mobile-wardrobe-${currentUserId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_style_data',
          filter: `user_id=eq.${currentUserId}`,
        },
        () => {
          void loadItems();
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [currentUserId]);

  async function loadItems() {
    const client = supabase;
    const requestVersion = ++loadVersion.current;
    const isCurrent = () => requestVersion === loadVersion.current;

    try {
      if (!client) throw new Error('Supabase is not configured.');
      readyRef.current = false;
      setWardrobeReady(false);
      setLoading(true);

      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!isCurrent()) return;

      if (!user || !user.email_confirmed_at) {
        ownerRef.current = null;
        resetImport();
        setModalVisible(false);
        setEditingId(null);
        setForm(EMPTY_FORM);
        setItems([]);
        setPhotoUrls({});
        setCurrentUserId(null);
        return;
      }

      if (ownerRef.current !== user.id) {
        ownerRef.current = user.id;
        setItems([]);
        setPhotoUrls({});
        resetImport();
        setModalVisible(false);
        setEditingId(null);
        setForm(EMPTY_FORM);
      }
      setCurrentUserId(user.id);

      const { data, error } = await client
        .from('user_style_data')
        .select('wardrobe')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) throw error;
      if (!isCurrent()) return;

      const stored = Array.isArray(data?.wardrobe) ? data.wardrobe : [];
      const garments: Garment[] = stored
        .filter((entry: unknown) => entry !== null && typeof entry === 'object')
        .map((entry: any) => ({
          id: String(entry.id ?? ''),
          name: String(entry.name ?? ''),
          category: entry.category as Category,
          brand: String(entry.brand ?? ''),
          color: String(entry.color ?? '#34495E'),
          extraColors: Array.isArray(entry.extraColors) ? entry.extraColors : [],
          pattern: normalizeGarmentPattern(entry.pattern),
          sourceUrl: typeof entry.sourceUrl === 'string' ? entry.sourceUrl : undefined,
          purchasePrice: typeof entry.purchasePrice === 'number' ? entry.purchasePrice : undefined,
          imageUri: null,
          imageKey: String(entry.imageKey ?? ''),
          notes: String(entry.notes ?? ''),
          createdAt: Number(entry.createdAt ?? Date.now()),
        }))
        .filter((entry) => entry.id && entry.name);

      const urls: Record<string, string> = {};
      await Promise.all(garments.map(async (item) => {
        if (isRemovedWardrobePhoto(item.imageKey)) return;
        const path = `${user.id}/${item.id}`;
        const { data: signed, error: photoError } = await client.storage
          .from('wardrobe-photos')
          .createSignedUrl(path, 3600);

        if (!photoError && signed?.signedUrl) {
          urls[item.id] = signed.signedUrl;
        }
      }));

      if (!isCurrent()) return;

      const { data: { user: latestUser } } = await client.auth.getUser();
      if (!isCurrent() || latestUser?.id !== user.id) return;

      setItems(garments);
      setPhotoUrls(urls);
      readyRef.current = true;
      setWardrobeReady(true);
    } catch {
      if (isCurrent()) {
        Alert.alert('Storage error', 'Your cloud wardrobe could not be loaded.');
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }

  async function persistItems(nextItems: Garment[], expectedUserId = currentUserId): Promise<boolean> {
    const client = supabase;

    try {
      if (!client || !readyRef.current) throw new Error('Wardrobe is not loaded.');

      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!user || !user.email_confirmed_at || !readyRef.current || !expectedUserId || user.id !== expectedUserId || ownerRef.current !== expectedUserId) {
        Alert.alert('Sign in required', 'Sign in to save your wardrobe.');
        return false;
      }

      const wardrobe = nextItems.map((item) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        brand: item.brand,
        color: item.color,
        extraColors: item.extraColors,
        ...(item.pattern ? { pattern: item.pattern } : {}),
        ...(item.sourceUrl ? { sourceUrl: item.sourceUrl } : {}),
        ...(item.purchasePrice !== undefined ? { purchasePrice: item.purchasePrice } : {}),
        imageKey: item.imageKey,
        notes: item.notes,
        createdAt: item.createdAt,
      }));
      const { data: updated, error: updateError } = await client
        .from('user_style_data')
        .update({ wardrobe, updated_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .select('user_id')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) {
        const { error: insertError } = await client
          .from('user_style_data')
          .insert({ user_id: user.id, wardrobe });
        if (insertError && insertError.code === '23505') {
          const { error: retryError } = await client
            .from('user_style_data')
            .update({ wardrobe, updated_at: new Date().toISOString() })
            .eq('user_id', user.id);
          if (retryError) throw retryError;
        } else if (insertError) {
          throw insertError;
        }
      }
      if (ownerRef.current !== expectedUserId) return false;
      setItems(nextItems);
      return true;
    } catch {
      if (ownerRef.current === expectedUserId) Alert.alert('Save error', 'Your cloud changes could not be saved. Please try again.');
      return false;
    }
  }

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesCategory =
        selectedCategory === 'All' || item.category === selectedCategory;

      const query = search.trim().toLowerCase();
      const matchesSearch =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.brand.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.pattern ? PATTERN_LABELS[item.pattern].toLowerCase().includes(query) : false);

      return matchesCategory && matchesSearch;
    });
  }, [items, selectedCategory, search]);

  function resetImport() {
    importVersion.current += 1;
    setImporting(false);
    setImportNotice('');
    setProductLink('');
    setPrivateUse(false);
    setShowRetailers(false);
    setLocalPhotoInfo(null);
  }

  function closeModal() {
    resetImport();
    setModalVisible(false);
    setForm(EMPTY_FORM);
    setEditingId(null);
  }

  function applyLinkHints(source:string) {
    const hints=suggestProductFromLink(productLink);
    setForm(previous=>{
      if(previous.sourceUrl&&previous.sourceUrl!==source)return previous;
      const blank=!previous.name.trim();
      return {...previous,sourceUrl:source,
        name:blank&&hints?hints.name:previous.name,
        brand:previous.brand||hints?.brand||'',
        category:blank&&previous.category===EMPTY_FORM.category&&hints?hints.category:previous.category,
        color:blank&&previous.color===EMPTY_FORM.color&&!previous.extraColors.length?hints?.color??previous.color:previous.color,
        pattern:previous.pattern||hints?.pattern||''
      };
    });
    return hints?'Suggestions are based only on the text of the link, not on the shop page. Review all details and add a lawful photo.':
      'Product link saved. No reliable garment details could be inferred from the link; enter them manually.';
  }

  function keepProductLink() {
    if (!currentUserId || ownerRef.current !== currentUserId || !readyRef.current || loading || importing || saving) return;
    const source = normalizeProductSourceUrl(productLink);
    if (!source) return;
    if(form.sourceUrl&&form.sourceUrl!==source){setImportNotice('This link is different from the saved product link. Remove the saved link before importing another garment.');return;}
    setImportNotice(applyLinkHints(source));
  }

  async function importProduct() {
    if (!supabase || !currentUserId || ownerRef.current !== currentUserId || !readyRef.current || loading || !productLink.trim() || importing || saving) return;
    const source=normalizeProductSourceUrl(productLink);
    if (!source) {
      setImportNotice(PRODUCT_IMPORT_MESSAGES.invalid_url);
      return;
    }
    const requestUrl=normalizePrivateImportRequestUrl(productLink);
    if(!requestUrl){setImportNotice('This link contains an unrecognised product selector. Use local link details or open the original page.');return;}
    if(!privateUse){setImportNotice(PRODUCT_IMPORT_MESSAGES.private_use_required);return;}
    if(form.sourceUrl&&form.sourceUrl!==source){setImportNotice('This link is different from the saved product link. Remove the saved link before importing another garment.');return;}
    const owner = currentUserId;
    const generation = ++importVersion.current;
    const current = () => generation === importVersion.current && ownerRef.current === owner;
    setImporting(true);
    setImportNotice('');
    try {
      const { data: raw, error } = await supabase.functions.invoke<unknown>('import-wardrobe-product', { body: { url: requestUrl,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true } });
      if (error) throw new Error(await readProductImportError(error));
      const data = normalizeImportedProduct(raw);
      if (!data) throw new Error('import_failed');
      if (!current()) return;
      const colors = data.colors;
      const photo = data.image && ['image/jpeg', 'image/png', 'image/webp'].includes(data.image.contentType) && typeof data.image.base64 === 'string' && data.image.base64.length <= 2700000
        ? 'data:' + data.image.contentType + ';base64,' + data.image.base64 : null;
      setForm((previous) => ({
        ...previous,
        name: data.name,
        brand: data.brand,
        category: CATEGORIES.includes(data.category as Category) && data.category !== 'All' ? data.category as Category : previous.category,
        color: colors[0] ?? previous.color,
        extraColors: colors.slice(1, 6),
        pattern: normalizeGarmentPattern(data.pattern) ?? '',
        sourceUrl: data.sourceUrl,
        imageUri: photo ?? (previous.sourceUrl && previous.sourceUrl !== data.sourceUrl ? null : previous.imageUri),
      }));
      setImportNotice([
        'Review the imported details before saving. Colours and patterns are estimates.',
        !colors.length ? 'No colour was detected; select it manually.' : '',
        !data.category ? 'Select the correct category.' : '',
        !photo ? 'No photo was available; you can choose one manually.' : '',
      ].filter(Boolean).join(' '));
    } catch (error) {
      if (current()) {
        const code = productImportErrorCode(error instanceof Error ? error.message : '');
        if (['rights_not_verified','unsupported_retailer','retailer_unavailable','not_a_product','import_unavailable','daily_limit','rate_limited'].includes(code))
          setImportNotice(PRODUCT_IMPORT_MESSAGES[code]+' '+applyLinkHints(source));
        else setImportNotice(PRODUCT_IMPORT_MESSAGES[code]);
      }
    } finally {
      if (current()) setImporting(false);
    }
  }

  function openNewItem() {
    if (!wardrobeReady || !readyRef.current || loading || saving) return;
    resetImport();
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalVisible(true);
  }

  function openEditItem(item: Garment) {
    if (!wardrobeReady || !readyRef.current || loading || saving) return;
    resetImport();
    setEditingId(item.id);
    setForm({
      name: item.name,
      category: item.category,
      brand: item.brand,
      color: item.color,
      extraColors: [...item.extraColors],
      pattern: item.pattern ?? '',
      sourceUrl: item.sourceUrl ?? '',
      imageUri: photoUrls[item.id] ?? null,
    });
    setModalVisible(true);
  }

  function updateForm<K extends keyof typeof EMPTY_FORM>(
    key: K,
    value: (typeof EMPTY_FORM)[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function addExtraColor() {
    if (form.extraColors.length >= 5) return;
    updateForm('extraColors', [...form.extraColors, '#A8A58B']);
  }

  function updateExtraColor(index: number, value: string) {
    const next = [...form.extraColors];
    next[index] = value;
    updateForm('extraColors', next);
  }

  function selectPaletteColor(color: string) {
    if (colorPickerTarget === 'main') {
      updateForm('color', color);
    } else if (typeof colorPickerTarget === 'number') {
      updateExtraColor(colorPickerTarget, color);
    }

    setColorPickerTarget(null);
  }

  function removeExtraColor(index: number) {
    updateForm(
      'extraColors',
      form.extraColors.filter((_, i) => i !== index),
    );
  }

  async function choosePhoto() {
    if (!currentUserId || ownerRef.current !== currentUserId || !readyRef.current || importing || saving || loading) return;
    const owner = currentUserId;
    const generation = importVersion.current;
    const current = () => ownerRef.current === owner && importVersion.current === generation;
    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!current()) return;
    if (!permission.granted) {
      Alert.alert(
        'Permission required',
        'Allow photo library access to add garment photos.',
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
      exif: false,
    });

    if (!current() || result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setLocalPhotoInfo({ uri: asset.uri, width: asset.width, height: asset.height });
    updateForm('imageUri', asset.uri);
  }

  async function saveItem() {
    if (importing || saving || loading || !readyRef.current || !currentUserId || ownerRef.current !== currentUserId) return;
    const expectedUserId = currentUserId;
    const name = form.name.trim();
    const mainColor = normalizeHex(form.color);
    const extraColors = form.extraColors.map(normalizeHex);

    if (!name) {
      Alert.alert('Missing name', 'Give your garment a name first.');
      return;
    }

    if (!mainColor) {
      Alert.alert('Invalid color', 'Enter a valid HEX color, for example #34495E.');
      return;
    }

    if (extraColors.some((color) => !color)) {
      Alert.alert('Invalid color', 'Check the HEX values of your extra colors.');
      return;
    }

    const id = editingId ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const existingItem = items.find((item) => item.id === id);
    let imageKey = existingItem?.imageKey ?? '';

    setSaving(true);
    try {
      const client = supabase;
      if (!client) throw new Error('Supabase is not configured.');

      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!user || !user.email_confirmed_at || user.id !== expectedUserId || ownerRef.current !== expectedUserId) {
        setSaving(false);
        return;
      }

      // Never re-upload a cached signed cloud preview as a new local file.
      const selectedPhotoIsNew = Boolean(form.imageUri) &&
        (form.imageUri?.startsWith('data:') || localPhotoInfo?.uri === form.imageUri);

      if (selectedPhotoIsNew && form.imageUri) {
        let fileData: ArrayBuffer;
        let contentType: string;
        const imported = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(form.imageUri);
        if (imported) {
          contentType = imported[1];
          fileData = decodeImportedPhoto(imported[2]);
        } else {
          const photoFile = new File(form.imageUri);
          if (!photoFile.exists) throw new Error('The selected photo could not be found on this device.');
          fileData = await photoFile.arrayBuffer();
          const extension = form.imageUri.split('?')[0].split('.').pop()?.toLowerCase();
          contentType = extension === 'png' ? 'image/png' :
            extension === 'webp' ? 'image/webp' :
            extension === 'heic' ? 'image/heic' : 'image/jpeg';
        }
        if (fileData.byteLength > 10 * 1024 * 1024) throw new Error('Choose a photo under 10 MB.');
        if (ownerRef.current !== expectedUserId) { setSaving(false); return; }

        const path = `${user.id}/${id}`;
        const { error: uploadError } = await client.storage
          .from('wardrobe-photos')
          .upload(path, fileData, { upsert: true, contentType });

        if (uploadError) throw uploadError;
        imageKey = path;
      }
    } catch (error) {
      console.error('Swatchwell garment photo upload failed:', error);
      const message = error instanceof Error ? error.message : String(error);
      if (ownerRef.current === expectedUserId) {
        Alert.alert('Photo upload failed', message);
        setSaving(false);
      }
      return;
    }

    const garment: Garment = {
      id,
      name,
      category: form.category,
      brand: form.brand.trim(),
      color: mainColor,
      extraColors: extraColors.filter((color): color is string => Boolean(color)),
      pattern: form.pattern || undefined,
      sourceUrl: form.sourceUrl || undefined,
      purchasePrice: existingItem?.purchasePrice,
      imageUri: null,
      imageKey,
      notes: items.find((item) => item.id === editingId)?.notes ?? '',
      createdAt: editingId
        ? items.find((item) => item.id === editingId)?.createdAt ?? Date.now()
        : Date.now(),
    };

    const nextItems = editingId
      ? items.map((item) => item.id === editingId ? garment : item)
      : [garment, ...items];

    const saved = await persistItems(nextItems, expectedUserId);
    if (ownerRef.current !== expectedUserId) return;
    setSaving(false);
    if (saved) {
      closeModal();
      void loadItems();
    }
  }

  function removeStoredPhoto(item: Garment) {
    if (!currentUserId || ownerRef.current !== currentUserId || !readyRef.current || loading || saving || importing) return;
    const owner=currentUserId;
    const generation=importVersion.current;
    Alert.alert('Remove stored photo','Remove the saved photo? The garment and product link will be kept.',[
      {text:'Cancel',style:'cancel'},
      {text:'Remove photo',style:'destructive',onPress:()=>{void (async()=>{
        const client=supabase;
        if(!client||ownerRef.current!==owner||importVersion.current!==generation||!readyRef.current)return;
        setSaving(true);
        try {
          const {error}=await client.storage.from('wardrobe-photos').remove([owner+'/'+item.id]);
          if(error)throw error;
          if(ownerRef.current!==owner)return;
          setPhotoUrls(current=>{const next={...current};delete next[item.id];return next;});
          setLocalPhotoInfo(null);
          setForm(previous=>({...previous,imageUri:null}));
          const saved=await persistItems(items.map(entry=>entry.id===item.id?{...entry,imageKey:REMOVED_WARDROBE_PHOTO_KEY,imageUri:null}:entry),owner);
          if(saved&&ownerRef.current===owner)void loadItems();
        }catch{
          if(ownerRef.current===owner)Alert.alert('Photo removal failed','Photo removal could not be completed. Please try again.');
        }finally{if(ownerRef.current===owner)setSaving(false);}
      })();}}
    ]);
  }

  function deleteItem(item: Garment) {
    if (!currentUserId || !readyRef.current || loading || saving) return;
    const owner = currentUserId;
    Alert.alert(
      'Delete garment',
      `Remove "${item.name}" from your wardrobe?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const client = supabase;
              if (!client || ownerRef.current !== owner || !readyRef.current) return;
              setSaving(true);
              try {
                const {error:photoError} = await client.storage.from('wardrobe-photos').remove([`${owner}/${item.id}`]);
                if (photoError) throw photoError;
                if (ownerRef.current !== owner) return;
                if (ownerRef.current !== owner) return;
                setPhotoUrls((current) => {
                  const next = { ...current };
                  delete next[item.id];
                  return next;
                });
                await persistItems(items.filter((entry) => entry.id !== item.id), owner);
              } catch {
                if(ownerRef.current===owner)Alert.alert('Delete failed','Could not remove this piece. Please try again.');
              } finally {
                if (ownerRef.current === owner) setSaving(false);
              }
            })();
          },
        },
      ],
    );
  }

  return (
    <>
      <Screen
        eyebrow="Your collection"
        title="Wardrobe"
        subtitle="Your clothes, colours and combinations in one place."
      >
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{items.length}</Text>
            <Text style={styles.statLabel}>GARMENTS</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>
              {new Set(items.flatMap((item) => [item.color, ...item.extraColors])).size}
            </Text>
            <Text style={styles.statLabel}>COLOURS</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>
              {new Set(items.map((item) => item.category)).size}
            </Text>
            <Text style={styles.statLabel}>CATEGORIES</Text>
          </View>
        </View>

        <Pressable style={styles.addButton} disabled={loading || !currentUserId || !wardrobeReady || saving} onPress={openNewItem}>
          <Text style={styles.addButtonText}>＋  Add garment</Text>
        </Pressable>

        <TextInput
          style={styles.search}
          placeholder="Search your wardrobe..."
          placeholderTextColor="#99968D"
          value={search}
          onChangeText={setSearch}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryList}
        >
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <Pressable
                key={category}
                onPress={() => setSelectedCategory(category)}
                style={[styles.categoryChip, active && styles.categoryChipActive]}
              >
                <Text style={[styles.categoryText, active && styles.categoryTextActive]}>
                  {category}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>
            {selectedCategory === 'All' ? 'All garments' : selectedCategory}
          </Text>
          <Text style={styles.count}>{filteredItems.length} ITEMS</Text>
        </View>

        {loading ? (
          <Text style={styles.emptyText}>Loading wardrobe...</Text>
        ) : filteredItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              {items.length === 0 ? 'Your wardrobe starts here' : 'No garments found'}
            </Text>
            <Text style={styles.emptyText}>
              {items.length === 0
                ? 'Add your first garment to start building your collection.'
                : 'Try another search or category.'}
            </Text>
            {items.length === 0 && (
              <Pressable disabled={!wardrobeReady || loading || saving} onPress={openNewItem} style={styles.emptyButton}>
                <Text style={styles.emptyButtonText}>Add your first garment</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.grid}>
            {filteredItems.map((item) => (
              <Pressable
                key={item.id}
                style={styles.garmentCard}
                onPress={() => openEditItem(item)}
                onLongPress={() => deleteItem(item)}
              >
                {photoUrls[item.id] ? (
                  <Image source={{ uri: photoUrls[item.id] }} style={styles.garmentImage} />
                ) : (
                  <View style={[styles.garmentImage, styles.imagePlaceholder]}>
                    <View
                      style={[
                        styles.placeholderSwatch,
                        { backgroundColor: item.color },
                      ]}
                    />
                  </View>
                )}
                <View style={styles.garmentInfo}>
                  <Text style={styles.garmentName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.garmentCategory}>{item.category}{item.pattern ? ' · ' + PATTERN_LABELS[item.pattern] : ''}</Text>
                  {item.brand ? (
                    <Text style={styles.garmentBrand} numberOfLines={1}>
                      {item.brand}
                    </Text>
                  ) : null}
                  <View style={styles.swatches}>
                    {[item.color, ...item.extraColors].map((color, index) => (
                      <View
                        key={`${item.id}-${index}`}
                        style={[styles.swatch, { backgroundColor: color }]}
                      />
                    ))}
                  </View>
                </View>
                <Text style={styles.editHint}>EDIT</Text>
              </Pressable>
            ))}
          </View>
        )}

        <Text style={styles.helperText}>
          Tap a garment to edit it. Press and hold to delete it.
        </Text>
      </Screen>

      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => { if (!saving) closeModal(); }}
      >
        <KeyboardAvoidingView
          style={styles.modalBackground}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalEyebrow}>YOUR COLLECTION</Text>
                <Text style={styles.modalTitle}>
                  {editingId ? 'Edit garment' : 'New garment'}
                </Text>
              </View>
              <Pressable disabled={saving} onPress={closeModal}>
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            {!editingId && (
              <>
                <Text style={styles.fieldLabel}>IMPORT FROM A PRODUCT LINK</Text>
                <TextInput style={styles.input} value={productLink} onChangeText={(value) => { setProductLink(value); setPrivateUse(false); setImportNotice(''); }}
                  keyboardType="url" autoCapitalize="none" autoCorrect={false} editable={!importing && !saving} placeholder="https://…" />
                <Pressable accessibilityRole="checkbox" accessibilityState={{checked:privateUse,disabled:importing||saving}} disabled={importing||saving} onPress={()=>setPrivateUse(value=>!value)}>
                  <Text style={styles.helperText}>{privateUse?'☑':'☐'} I am importing this garment for my own lawful private use.</Text>
                </Pressable>
                <Pressable style={styles.addButton} disabled={!manualProductSource || !privateUse || importing || saving || loading || !wardrobeReady} onPress={() => void importProduct()}>
                  <Text style={styles.addButtonText}>{importing ? 'Importing product…' : 'Import product'}</Text>
                </Pressable>
                <Text style={styles.helperText}>Paste a product link. Where automatic access is allowed, import its details and photo. Otherwise Swatchwell can suggest details from the link itself, without contacting the shop.</Text>
                <Text style={styles.helperText}>Automatic shop imports are currently unavailable for unreviewed sources. Local link suggestions and manual photos remain available.</Text>
                <Pressable accessibilityRole="button" disabled={!manualProductSource || importing || saving || loading || !wardrobeReady || (!!form.sourceUrl && form.sourceUrl !== manualProductSource)} onPress={keepProductLink}>
                  <Text style={[styles.importSecondaryText, (!manualProductSource || importing || saving || loading || !wardrobeReady || (!!form.sourceUrl && form.sourceUrl !== manualProductSource)) && styles.importSecondaryDisabled]}>Use details from link only</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityState={{expanded: showRetailers}} onPress={() => setShowRetailers(value => !value)}>
                  <Text style={styles.importSecondaryText}>Recognised shops ({IMPORT_RETAILER_NAMES.length}) {showRetailers ? '−' : '+'}</Text>
                </Pressable>
                {showRetailers && <View style={styles.retailerDirectory}>
                  <Text style={styles.helperText}>Recognised shops are not necessarily authorised for automatic import. You can always keep the link and add the item manually.</Text>
                  <Text style={styles.retailerDirectoryText}>{IMPORT_RETAILER_NAMES.join(' · ')}</Text>
                </View>}
                {importNotice ? <Text accessibilityLiveRegion="polite" style={styles.helperText}>{importNotice}</Text> : null}
              </>
            )}
            {form.sourceUrl ? <View>
              <Text style={styles.helperText}>Product link: {form.sourceUrl}</Text>
              <Pressable accessibilityRole="button" disabled={importing || saving} onPress={() => { setForm(previous => ({ ...previous, sourceUrl: '' })); setImportNotice(''); }}>
                <Text style={[styles.importSecondaryText, (importing || saving) && styles.importSecondaryDisabled]}>Remove product link</Text>
              </Pressable>
            </View> : null}

            <Text style={styles.fieldLabel}>GARMENT NAME *</Text>
            <TextInput
              style={styles.input}
              value={form.name}
              onChangeText={(value) => updateForm('name', value)}
              placeholder="e.g. White Oxford shirt"
              placeholderTextColor="#99968D"
            />

            <Text style={styles.fieldLabel}>CATEGORY *</Text>
            <View style={styles.categoryOptions}>
              {CATEGORIES.filter((category) => category !== 'All').map((category) => (
                <Pressable
                  key={category}
                  onPress={() => updateForm('category', category)}
                  style={[
                    styles.optionChip,
                    form.category === category && styles.optionChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.optionText,
                      form.category === category && styles.optionTextActive,
                    ]}
                  >
                    {category}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.fieldLabel}>BRAND</Text>
            <TextInput
              style={styles.input}
              value={form.brand}
              onChangeText={(value) => updateForm('brand', value)}
              placeholder="e.g. Ralph Lauren"
              placeholderTextColor="#99968D"
            />

            <Text style={styles.fieldLabel}>PATTERN</Text>
            <View style={styles.categoryOptions}>
              {(['', ...GARMENT_PATTERNS] as const).map((pattern) => (
                <Pressable key={pattern || 'unknown'} onPress={() => updateForm('pattern', pattern)}
                  style={[styles.optionChip, form.pattern === pattern && styles.optionChipActive]}>
                  <Text style={[styles.optionText, form.pattern === pattern && styles.optionTextActive]}>
                    {pattern ? PATTERN_LABELS[pattern] : 'Not specified'}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.fieldLabel}>MAIN COLOUR *</Text>
            <View style={styles.colorInputRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose main colour"
                onPress={() => setColorPickerTarget('main')}
                style={[
                  styles.colorPreview,
                  { backgroundColor: normalizeHex(form.color) ?? '#FFFFFF' },
                ]}
              />
              <TextInput
                style={[styles.input, styles.colorInput]}
                value={form.color}
                onChangeText={(value) => updateForm('color', value)}
                placeholder="#34495E"
                autoCapitalize="characters"
                maxLength={7}
              />
            </View>

            <View style={styles.extraHeader}>
              <Text style={styles.fieldLabel}>EXTRA COLOURS</Text>
              <Text style={styles.optional}>OPTIONAL · MAX 5</Text>
            </View>

            {form.extraColors.map((color, index) => (
              <View key={index} style={styles.colorInputRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Choose extra colour ${index + 1}`}
                  onPress={() => setColorPickerTarget(index)}
                  style={[
                    styles.colorPreview,
                    { backgroundColor: normalizeHex(color) ?? '#FFFFFF' },
                  ]}
                />
                <TextInput
                  style={[styles.input, styles.colorInput]}
                  value={color}
                  onChangeText={(value) => updateExtraColor(index, value)}
                  placeholder="#A8A58B"
                  autoCapitalize="characters"
                  maxLength={7}
                />
                <Pressable
                  style={styles.removeColorButton}
                  onPress={() => removeExtraColor(index)}
                >
                  <Text style={styles.removeColorText}>−</Text>
                </Pressable>
              </View>
            ))}

            {form.extraColors.length < 5 && (
              <Pressable style={styles.addColorButton} onPress={addExtraColor}>
                <Text style={styles.addColorText}>＋  Add another colour</Text>
              </Pressable>
            )}


            {colorPickerTarget !== null && (
              <View style={styles.inlineColorPicker}>
                <View style={styles.colorPickerHeader}>
                  <View>
                    <Text style={styles.modalEyebrow}>SWATCHWELL COLOUR SELECTOR</Text>
                    <Text style={styles.colorPickerTitle}>Choose a colour</Text>
                  </View>
                  <Pressable onPress={() => setColorPickerTarget(null)}>
                    <Text style={styles.closeButton}>✕</Text>
                  </Pressable>
                </View>

                <ScrollView
                  style={styles.colorPickerScroll}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  {COLOR_PALETTE.map((family) => (
                    <View key={family.name} style={styles.paletteFamily}>
                      <Text style={styles.paletteFamilyTitle}>{family.name}</Text>
                      <View style={styles.paletteGrid}>
                        {family.colors.map((color) => {
                          const currentColor =
                            colorPickerTarget === 'main'
                              ? form.color
                              : form.extraColors[colorPickerTarget];

                          const selected =
                            normalizeHex(currentColor ?? '') === color;

                          return (
                            <Pressable
                              key={color}
                              accessibilityRole="button"
                              accessibilityLabel={`Select ${color}`}
                              onPress={() => selectPaletteColor(color)}
                              style={[
                                styles.paletteSwatch,
                                { backgroundColor: color },
                                selected && styles.paletteSwatchSelected,
                              ]}
                            >
                              {selected && (
                                <Text style={styles.paletteCheck}>✓</Text>
                              )}
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            <Text style={styles.fieldLabel}>GARMENT PHOTO</Text>
            <Text style={styles.helperText}>Only add photos you are legally allowed to copy and keep in your private wardrobe, such as your own photos or a permitted private copy. Avoid identifiable people unless you have the appropriate rights.</Text>
            <Pressable style={styles.photoButton} disabled={importing || saving || loading} onPress={choosePhoto}>
              {form.imageUri ? (
                <Image source={{ uri: form.imageUri }} style={styles.photoPreview} />
              ) : (
                <Text style={styles.photoButtonText}>＋  Choose a photo</Text>
              )}
            </Pressable>
            {editingItem && !isRemovedWardrobePhoto(editingItem.imageKey) && !!(editingItem.imageKey || photoUrls[editingItem.id]) &&
              (!localPhotoInfo || localPhotoInfo.uri !== form.imageUri) && (
                <Pressable accessibilityRole="button" disabled={importing || saving || loading}
                  onPress={() => removeStoredPhoto(editingItem)}>
                  <Text style={styles.importSecondaryText}>Remove stored photo</Text>
                </Pressable>
              )}
            {localPhotoInfo && localPhotoInfo.uri === form.imageUri && (
              <View>
                {photoDimensionQuality(localPhotoInfo.width, localPhotoInfo.height) !== 'unknown' && <Text style={styles.helperText}>{localPhotoInfo.width} × {localPhotoInfo.height} px</Text>}
                {photoDimensionQuality(localPhotoInfo.width, localPhotoInfo.height) === 'low-resolution' && <Text style={styles.helperText}>This photo has a low resolution. A larger original may look clearer.</Text>}
                <Text style={styles.helperText}>Check that the entire garment is shown from the front without a person.</Text>
                <Pressable accessibilityRole="button" disabled={importing || saving} onPress={() => { setLocalPhotoInfo(null); updateForm('imageUri', editingId ? photoUrls[editingId] ?? null : null); }}>
                  <Text style={styles.importSecondaryText}>Remove selected photo</Text>
                </Pressable>
              </View>
            )}

            <Pressable style={styles.saveButton} disabled={importing || saving || loading || !wardrobeReady} onPress={saveItem}>
              <Text style={styles.saveButtonText}>
                {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add to wardrobe'}
              </Text>
            </Pressable>

            {editingId && (
              <Pressable
                style={styles.deleteButton}
                disabled={importing || saving || loading}
                onPress={() => {
                  const item = items.find((entry) => entry.id === editingId);
                  if (item) {
                    setModalVisible(false);
                    deleteItem(item);
                  }
                }}
              >
                <Text style={styles.deleteButtonText}>Delete garment</Text>
              </Pressable>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

    </>
  );
}

const styles = StyleSheet.create({
  statsRow: {
    flexDirection: 'row',
    gap: 9,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFEFA',
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
    borderColor: '#ECE9E1',
    gap: 5,
  },
  statNumber: {
    color: '#243B53',
    fontSize: 25,
    fontWeight: '600',
  },
  statLabel: {
    color: '#969184',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1,
  },
  addButton: {
    backgroundColor: '#243B53',
    borderRadius: 13,
    padding: 16,
    alignItems: 'center',
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  search: {
    backgroundColor: '#FFFEFA',
    borderWidth: 1,
    borderColor: '#ECE9E1',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 13,
    color: '#243B53',
    fontSize: 14,
  },
  categoryList: {
    gap: 8,
    paddingRight: 20,
  },
  categoryChip: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E3E0D7',
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: '#FFFEFA',
  },
  categoryChipActive: {
    backgroundColor: '#243B53',
    borderColor: '#243B53',
  },
  categoryText: {
    color: '#77776F',
    fontSize: 11,
    fontWeight: '500',
  },
  categoryTextActive: {
    color: '#FFFFFF',
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  listTitle: {
    color: '#243B53',
    fontSize: 20,
    fontWeight: '600',
  },
  count: {
    color: '#969184',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
  },
  grid: {
    gap: 12,
  },
  garmentCard: {
    backgroundColor: '#FFFEFA',
    borderRadius: 16,
    padding: 11,
    borderWidth: 1,
    borderColor: '#ECE9E1',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  garmentImage: {
    width: 83,
    height: 93,
    borderRadius: 11,
  },
  imagePlaceholder: {
    backgroundColor: '#F0EEE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderSwatch: {
    width: 38,
    height: 38,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  garmentInfo: {
    flex: 1,
    gap: 4,
  },
  garmentName: {
    color: '#243B53',
    fontSize: 14,
    fontWeight: '600',
  },
  garmentCategory: {
    color: '#77776F',
    fontSize: 11,
  },
  garmentBrand: {
    color: '#969184',
    fontSize: 10,
  },
  swatches: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 5,
  },
  swatch: {
    width: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E5E1D8',
  },
  editHint: {
    color: '#AAA69B',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1,
  },
  emptyCard: {
    backgroundColor: '#FFFEFA',
    borderRadius: 17,
    padding: 25,
    borderWidth: 1,
    borderColor: '#ECE9E1',
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    color: '#243B53',
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyText: {
    color: '#77776F',
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
  },
  emptyButton: {
    backgroundColor: '#243B53',
    borderRadius: 11,
    paddingHorizontal: 17,
    paddingVertical: 12,
    marginTop: 5,
  },
  emptyButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  importSecondaryText: {
    color: '#474236',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    textDecorationLine: 'underline',
    paddingVertical: 5,
  },
  importSecondaryDisabled: { opacity: 0.45 },
  retailerDirectory: { padding: 12, borderWidth: 1, borderColor: '#dedbd4', borderRadius: 8, gap: 8 },
  retailerDirectoryText: { color: '#777165', fontSize: 11, lineHeight: 17 },
  helperText: {
    color: '#969184',
    fontSize: 10,
    textAlign: 'center',
  },
  modalBackground: {
    flex: 1,
    backgroundColor: '#F7F6F1',
  },
  modalContent: {
    paddingHorizontal: 22,
    paddingTop: 25,
    paddingBottom: 45,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalEyebrow: {
    color: '#969184',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  modalTitle: {
    color: '#243B53',
    fontSize: 29,
    fontWeight: '600',
    marginTop: 5,
  },
  closeButton: {
    color: '#243B53',
    fontSize: 22,
    padding: 8,
  },
  fieldLabel: {
    color: '#77776F',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.4,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#FFFEFA',
    borderWidth: 1,
    borderColor: '#E8E4DA',
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: '#243B53',
    fontSize: 14,
  },
  categoryOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  optionChip: {
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#E3E0D7',
    backgroundColor: '#FFFEFA',
  },
  optionChipActive: {
    backgroundColor: '#243B53',
    borderColor: '#243B53',
  },
  optionText: {
    color: '#77776F',
    fontSize: 11,
  },
  optionTextActive: {
    color: '#FFFFFF',
  },
  colorInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  colorPreview: {
    width: 35,
    height: 35,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E1D8',
  },
  colorInput: {
    flex: 1,
  },
  extraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  optional: {
    color: '#AAA69B',
    fontSize: 8,
    fontWeight: '600',
    letterSpacing: 1,
  },
  removeColorButton: {
    width: 35,
    height: 35,
    borderRadius: 10,
    backgroundColor: '#EEEAE1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeColorText: {
    color: '#243B53',
    fontSize: 22,
  },
  addColorButton: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#C9C4B8',
    alignItems: 'center',
  },
  addColorText: {
    color: '#596D7E',
    fontSize: 12,
    fontWeight: '600',
  },
  photoButton: {
    height: 130,
    backgroundColor: '#FFFEFA',
    borderWidth: 1,
    borderColor: '#E8E4DA',
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoButtonText: {
    color: '#596D7E',
    fontSize: 13,
    fontWeight: '600',
  },
  photoPreview: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  saveButton: {
    backgroundColor: '#243B53',
    borderRadius: 13,
    padding: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  deleteButton: {
    padding: 14,
    alignItems: 'center',
  },
  deleteButtonText: {
    color: '#A64B45',
    fontSize: 12,
    fontWeight: '600',
  },

  inlineColorPicker: {
    backgroundColor: '#F7F6F1',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E0D7',
    padding: 15,
    marginBottom: 18,
    maxHeight: 390,
  },
  colorPickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(25, 34, 42, 0.48)',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 35,
  },
  colorPickerPanel: {
    backgroundColor: '#F7F6F1',
    borderRadius: 22,
    padding: 20,
    maxHeight: '90%',
  },
  colorPickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  colorPickerTitle: {
    color: '#243B53',
    fontSize: 25,
    fontWeight: '600',
    marginTop: 5,
  },
  colorPickerDescription: {
    color: '#77776F',
    fontSize: 12,
    lineHeight: 19,
    marginTop: 10,
    marginBottom: 15,
  },
  colorPickerScroll: {
    flexGrow: 0,
  },
  paletteFamily: {
    marginBottom: 17,
  },
  paletteFamilyTitle: {
    color: '#243B53',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
  },
  paletteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  paletteSwatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: 'rgba(36, 59, 83, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paletteSwatchSelected: {
    borderWidth: 3,
    borderColor: '#243B53',
  },
  paletteCheck: {
    color: '#243B53',
    fontSize: 15,
    fontWeight: '800',
    textShadowColor: '#FFFFFF',
    textShadowRadius: 3,
  },
  colorPickerCancel: {
    marginTop: 14,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#EAE7DE',
    alignItems: 'center',
  },
  colorPickerCancelText: {
    color: '#243B53',
    fontSize: 13,
    fontWeight: '600',
  },
});
