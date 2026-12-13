import { File } from 'expo-file-system';
import { GARMENT_PATTERNS, PATTERN_LABELS, normalizeGarmentPattern, normalizeImportedProduct, readProductImportError, productImportErrorCode, canSuggestProductFromImportError, PRODUCT_IMPORT_MESSAGES, productPhotoMessage, mergeImportedGarmentDetails, sameProductSourceUrl, normalizeProductSourceUrl, normalizePrivateImportRequestUrl, isActiveImportUrl, isKnownRetailerNavigation, matchesImportedProductRequest, probeImportedProductPhoto, suggestProductFromLink, IMPORT_RETAILER_NAMES, importedDetailsTone, retailerImportHelp, type ImportFeedback, photoDimensionQuality, REMOVED_WARDROBE_PHOTO_KEY, isRemovedWardrobePhoto, type GarmentPattern } from '@swatchwell/shared';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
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
import GarmentPhoto from '../../components/GarmentPhoto';
import {loadNativeWardrobePhotos} from '../../lib/wardrobe-photos';
import {useNativeStyleRefresh} from '../../lib/use-native-style-refresh';
import {SafeAreaView} from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { assertWardrobeItemCurrent, saveWardrobeMutation } from '../../lib/wardrobe-sync';
import { WardrobeSyncConflict, type WardrobeMutation } from '@swatchwell/shared';
import {buildNativeWardrobeMutation,captureNativeWardrobeDraft,type NativeWardrobeDraft} from '../../lib/native-wardrobe-details';
import { useRouter } from 'expo-router';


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
  purchasePrice: '',
  notes: '',
  priceChanged: false,
  notesChanged: false,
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

function normalizeStoredWardrobe(stored:unknown[]): Garment[] {
  return stored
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
}

function rawItem(stored:unknown[],id:string):unknown|null {
  return stored.find(entry=>entry!==null&&typeof entry==='object'&&'id' in entry&&entry.id===id)??null;
}

function serializeGarment(item:Garment) {
  return {
    id:item.id,name:item.name,category:item.category,brand:item.brand,color:item.color,
    extraColors:item.extraColors,
    ...(item.pattern?{pattern:item.pattern}:{}),
    ...(item.sourceUrl?{sourceUrl:item.sourceUrl}:{}),
    ...(item.purchasePrice!==undefined?{purchasePrice:item.purchasePrice}:{}),
    imageKey:item.imageKey,notes:item.notes,createdAt:item.createdAt,
  };
}

export default function WardrobeScreen() {
  const router=useRouter();
  const rawWardrobe=useRef<unknown[]>([]);
  const editDraft=useRef<(NativeWardrobeDraft&{createdAt:number})|null>(null);
  const initialForm=useRef(EMPTY_FORM);
  const [accountEmail,setAccountEmail]=useState('');
  const [loadError,setLoadError]=useState(false);
  const loadVersion = useRef(0);
  const importVersion = useRef(0);
  const ownerRef = useRef<string | null>(null);
  const [productLink, setProductLink] = useState('');
  const [privateUse, setPrivateUse] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<ImportFeedback | null>(null);
  const [retailerQuery, setRetailerQuery] = useState('');
  const [retailerHelp, setRetailerHelp] = useState<string | null>(null);
  const [showAllRetailers, setShowAllRetailers] = useState(false);
  const matchingRetailers = IMPORT_RETAILER_NAMES.filter(name => name.toLowerCase().includes(retailerQuery.trim().toLowerCase()));
  const [showRetailers, setShowRetailers] = useState(false);
  const manualProductSource = normalizeProductSourceUrl(productLink);
  const originalProductUrl = normalizePrivateImportRequestUrl(productLink);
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
  const differentProductSource=Boolean(form.sourceUrl&&!sameProductSourceUrl(form.sourceUrl,manualProductSource));
  const canAutoImport=Boolean(originalProductUrl&&isActiveImportUrl(originalProductUrl)&&!isKnownRetailerNavigation(originalProductUrl));
  const linkOnly=Boolean(manualProductSource&&!differentProductSource&&!canAutoImport);
  const linkHints=linkOnly?suggestProductFromLink(productLink):null;
  const linkValidation=productLink.trim()?(!manualProductSource?PRODUCT_IMPORT_MESSAGES.invalid_url:differentProductSource?"This link is different from the saved product link. Remove the saved link before importing another garment.":!originalProductUrl?"This link contains an unrecognised product selector. Use local link details or open the original page.":!isActiveImportUrl(originalProductUrl)?"Automatic import is unavailable for this link. Use link details or enter the garment manually.":isKnownRetailerNavigation(originalProductUrl)?PRODUCT_IMPORT_MESSAGES.not_a_product:""):"";
  const [formError,setFormError]=useState('');
  const editingItem = items.find(item => item.id === editingId);
  const [localPhotoInfo, setLocalPhotoInfo] = useState<{ uri: string; width: number; height: number; mimeType?:string } | null>(null);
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
        rawWardrobe.current = [];
        setAccountEmail('');
        setLoadError(false);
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
        rawWardrobe.current = [];
        setAccountEmail('');
        setLoadError(false);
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
      rawWardrobe.current = [];
      editDraft.current = null;
      readyRef.current = false;
      loadVersion.current += 1;
      authListener?.data.subscription.unsubscribe();
    };
  }, []);

  useNativeStyleRefresh(currentUserId,loadItems,loading||modalVisible||saving||importing);

  async function loadItems() {
    const client = supabase;
    const requestVersion = ++loadVersion.current;
    const isCurrent = () => requestVersion === loadVersion.current;

    try {
      if (!client) throw new Error('Supabase is not configured.');
      readyRef.current = false;
      setWardrobeReady(false);
      setLoading(true);
      setLoadError(false);

      const {data:sessionData,error:sessionError}=await client.auth.getSession();
      if(sessionError)throw sessionError;
      const { data: { user }, error: userError } = sessionData.session?await client.auth.getUser():{data:{user:null},error:null};
      if (userError) throw userError;
      if (!isCurrent()) return;

      if (!user || !user.email_confirmed_at) {
        ownerRef.current = null;
        rawWardrobe.current = [];
        setAccountEmail('');
        setLoadError(false);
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
        rawWardrobe.current = [];
        setItems([]);
        setPhotoUrls({});
        resetImport();
        setModalVisible(false);
        setEditingId(null);
        setForm(EMPTY_FORM);
      }
      setCurrentUserId(user.id);
      setAccountEmail(user.email??'');

      const { data, error } = await client
        .from('user_style_data')
        .select('wardrobe')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) throw error;
      if (!isCurrent()) return;

      if(data&&!Array.isArray(data.wardrobe))throw new Error('Invalid cloud wardrobe.');
      const stored:unknown[] = data?.wardrobe ?? [];
      const garments = normalizeStoredWardrobe(stored);

      const urls=await loadNativeWardrobePhotos(user.id,garments);

      if (!isCurrent()) return;

      const { data: { user: latestUser } } = await client.auth.getUser();
      if (!isCurrent() || latestUser?.id !== user.id || !latestUser.email_confirmed_at || ownerRef.current!==user.id) return;

      rawWardrobe.current=stored;
      setItems(garments);
      setPhotoUrls(urls);
      readyRef.current = true;
      setWardrobeReady(true);
    } catch {
      if (isCurrent()) {
        setLoadError(true);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }

  async function persistChange(expectedUserId:string|null,change:WardrobeMutation,isCurrent:()=>boolean):Promise<unknown[]|null> {
    try {
      if(!expectedUserId||!readyRef.current||ownerRef.current!==expectedUserId||!isCurrent())throw new Error('Wardrobe is not loaded.');
      const merged=await saveWardrobeMutation(expectedUserId,change);
      if(ownerRef.current!==expectedUserId||!isCurrent())return null;
      rawWardrobe.current=merged;
      setItems(normalizeStoredWardrobe(merged));
      return merged;
    } catch(error) {
      if(ownerRef.current===expectedUserId&&isCurrent())Alert.alert('Save error',error instanceof WardrobeSyncConflict
        ? 'This garment changed on another device. Close the editor and refresh before trying again.'
        : 'Your cloud changes could not be saved. Please try again.');
      return null;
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
        item.notes.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.pattern ? PATTERN_LABELS[item.pattern].toLowerCase().includes(query) : false);

      return matchesCategory && matchesSearch;
    });
  }, [items, selectedCategory, search]);

  function resetImport() {
    editDraft.current=null;
    initialForm.current=EMPTY_FORM;
    setFormError('');
    importVersion.current += 1;
    setImporting(false);
    setImportNotice(null);
    setProductLink('');
    setPrivateUse(false);
    setShowRetailers(false);
    setRetailerQuery('');
    setRetailerHelp(null);
    setShowAllRetailers(false);
    setLocalPhotoInfo(null);
  }

  function closeModal() {
    resetImport();
    setModalVisible(false);
    setForm(EMPTY_FORM);
    setEditingId(null);
  }

  function requestCloseModal(){
    if(saving)return;
    if(JSON.stringify(form)===JSON.stringify(initialForm.current)&&!productLink.trim()){
      closeModal();return;
    }
    const draft=editDraft.current,generation=importVersion.current;
    Alert.alert('Discard changes?','Your unsaved garment changes will be lost.',[
      {text:'Keep editing',style:'cancel'},
      {text:'Discard',style:'destructive',onPress:()=>{
        if(editDraft.current===draft&&importVersion.current===generation)closeModal();
      }},
    ]);
  }

  function applyLinkHints(source:string) {
    const hints=suggestProductFromLink(productLink);
    setForm(previous=>{
      if(previous.sourceUrl&&!sameProductSourceUrl(previous.sourceUrl,source))return previous;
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
    if(form.sourceUrl&&!sameProductSourceUrl(form.sourceUrl,source)){setImportNotice({tone:'error',message:'This link is different from the saved product link. Remove the saved link before importing another garment.'});return;}
    setImportNotice({tone:'info',message:applyLinkHints(source)});
  }

  async function importProduct() {
    if (!supabase || !currentUserId || ownerRef.current !== currentUserId || !readyRef.current || loading || !productLink.trim() || importing || saving) return;
    const source=normalizeProductSourceUrl(productLink);
    if (!source) {
      setImportNotice({tone:'error',message:PRODUCT_IMPORT_MESSAGES.invalid_url});
      return;
    }
    const requestUrl=normalizePrivateImportRequestUrl(productLink);
    if(!requestUrl){setImportNotice({tone:'error',message:'This link contains an unrecognised product selector. Use local link details or open the original page.'});return;}
    if(!isActiveImportUrl(requestUrl)){setImportNotice({tone:'error',message:PRODUCT_IMPORT_MESSAGES.unsupported_retailer});return;}
    if(isKnownRetailerNavigation(requestUrl)){setImportNotice({tone:'error',message:PRODUCT_IMPORT_MESSAGES.not_a_product});return;}
    if(!privateUse){setImportNotice({tone:'error',message:PRODUCT_IMPORT_MESSAGES.private_use_required});return;}
    if(form.sourceUrl&&!sameProductSourceUrl(form.sourceUrl,source)){setImportNotice({tone:'error',message:'This link is different from the saved product link. Remove the saved link before importing another garment.'});return;}
    const before=form;
    const owner = currentUserId;
    const generation = ++importVersion.current;
    const current = () => generation === importVersion.current && ownerRef.current === owner;
    setImporting(true);
    setImportNotice(null);
    try {
      const { data: raw, error } = await supabase.functions.invoke<unknown>('import-wardrobe-product', { body: { url: requestUrl,purpose:"private-wardrobe-v1",privateUse:true,includePhoto:true,allowIndependentSource:true } });
      if (error) throw new Error(await readProductImportError(error));
      const data = normalizeImportedProduct(raw);
      if (!data) throw new Error('import_failed');
      if (!matchesImportedProductRequest(requestUrl,raw)) throw new Error('not_a_product');
      if (!current()) return;
      const colors = data.colors;
      const checkedPhoto=await probeImportedProductPhoto(data.image,uri=>Image.getSize(uri));
      if(!current())return;
      const photo=checkedPhoto?.uri??null;
      const photoStatus=checkedPhoto?'imported':data.image?'quality_rejected':data.photoStatus;
      setForm(previous=>{
        const details=mergeImportedGarmentDetails(before,previous,data,CATEGORIES.includes(data.category as Category)&&data.category!=="All"?data.category as Category:undefined);
        return {...details,imageUri:previous.imageUri&&localPhotoInfo?.uri===previous.imageUri?previous.imageUri:photo??(sameProductSourceUrl(previous.sourceUrl,data.sourceUrl)?previous.imageUri:null)};
      });
      setImportNotice({tone:importedDetailsTone(Boolean(photo), colors.length>0, Boolean(data.category)), message:[
        'Review the imported details before saving. Colours and patterns are estimates.',
        data.matchedSourceUrl ? 'The product was matched to the same article at another shop. Review the photo and details.' : '',
        !colors.length ? 'No colour was detected; select it manually.' : '',
        !data.category ? 'Select the correct category.' : '',
        !photo ? productPhotoMessage(photoStatus) : before.imageUri&&localPhotoInfo?.uri===before.imageUri ? 'Your selected photo was kept.' : checkedPhoto ? 'Imported photo resolution: '+checkedPhoto.dimensions.width+' × '+checkedPhoto.dimensions.height+' px.' : '',
      ].filter(Boolean).join(' ')});
    } catch (error) {
      if (current()) {
        const code = productImportErrorCode(error instanceof Error ? error.message : '');
        if (canSuggestProductFromImportError(code))
          setImportNotice({tone:'error',message:PRODUCT_IMPORT_MESSAGES[code],detail:applyLinkHints(source)});
        else setImportNotice({tone:'error',message:PRODUCT_IMPORT_MESSAGES[code]});
      }
    } finally {
      if (current()) setImporting(false);
    }
  }

  function openNewItem() {
    if (!currentUserId || ownerRef.current!==currentUserId || !wardrobeReady || !readyRef.current || loading || saving) return;
    resetImport();
    const createdAt=Date.now();
    const id=`${createdAt}-${Math.random().toString(36).slice(2,8)}`;
    editDraft.current={...captureNativeWardrobeDraft(currentUserId,id,null),createdAt};
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalVisible(true);
  }

  function openEditItem(item: Garment) {
    if (!currentUserId || ownerRef.current!==currentUserId || !wardrobeReady || !readyRef.current || loading || saving) return;
    const previous=rawItem(rawWardrobe.current,item.id);
    if(!previous)return;
    resetImport();
    const draft=captureNativeWardrobeDraft(currentUserId,item.id,previous);
    editDraft.current={...draft,createdAt:item.createdAt};
    setEditingId(item.id);
    const nextForm:typeof EMPTY_FORM={
      name: item.name,
      category: item.category,
      brand: item.brand,
      color: item.color,
      extraColors: [...item.extraColors],
      pattern: item.pattern ?? '',
      sourceUrl: item.sourceUrl ?? '',
      imageUri: photoUrls[item.id] ?? null,
      purchasePrice: draft.priceText,
      notes: draft.notesText,
      priceChanged: false,
      notesChanged: false,
    };
    initialForm.current=nextForm;
    setForm(nextForm);
    setModalVisible(true);
  }

  function updateForm<K extends keyof typeof EMPTY_FORM>(
    key: K,
    value: (typeof EMPTY_FORM)[K],
  ) {
    setFormError('');
    setForm((current) => ({ ...current, [key]: value,
      ...(key==='purchasePrice'?{priceChanged:true}:{}),
      ...(key==='notes'?{notesChanged:true}:{}),
    }));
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
    try{
      // The system image picker grants access to the selected image, not the
      // entire media library. Do not request broad library access for photos.
      const result=await ImagePicker.launchImageLibraryAsync({
        mediaTypes:['images'],allowsEditing:false,quality:1,exif:false,
      });
      if(!current()||result.canceled||!result.assets[0])return;
      const asset=result.assets[0];
      if(asset.fileSize!==undefined&&asset.fileSize>10*1024*1024){
        Alert.alert('Photo too large','Choose an image under 10 MB.');return;
      }
      const mimeType=asset.mimeType==='image/jpg'?'image/jpeg':asset.mimeType;
      if(mimeType&&!['image/jpeg','image/png','image/webp','image/heic'].includes(mimeType)){
        Alert.alert('Unsupported photo','Choose a JPEG, PNG, WebP or HEIC image.');return;
      }
      setLocalPhotoInfo({uri:asset.uri,width:asset.width,height:asset.height,mimeType:mimeType??undefined});
      updateForm('imageUri',asset.uri);
    }catch{if(current())Alert.alert('Photo unavailable','The selected photo could not be opened. Please try again.');}

  }

  async function saveItem() {
    if (importing || saving || loading || !readyRef.current || !currentUserId || ownerRef.current !== currentUserId) return;
    const expectedUserId = currentUserId;
    const draft=editDraft.current;
    if(!draft||draft.ownerId!==expectedUserId||(editingId!==null&&draft.id!==editingId))return;
    const isCurrent=()=>ownerRef.current===expectedUserId&&editDraft.current===draft;
    setFormError('');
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

    const id=draft.id;
    const garment:Garment={
      id,name,category:form.category,brand:form.brand.trim(),color:mainColor,
      extraColors:extraColors.filter((color):color is string=>Boolean(color)),
      pattern:form.pattern||undefined,sourceUrl:form.sourceUrl||undefined,
      imageUri:null,imageKey:typeof draft.previous?.imageKey==='string'?draft.previous.imageKey:'',
      notes:form.notes,createdAt:draft.createdAt,
    };
    let change:WardrobeMutation;
    try {
      change=buildNativeWardrobeMutation(draft,serializeGarment(garment),form);
    }catch(error){
      setFormError(error instanceof Error?error.message:'Review the purchase price and notes.');
      return;
    }

    setSaving(true);
    try {
      const client = supabase;
      if (!client) throw new Error('Supabase is not configured.');

      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!user || !user.email_confirmed_at || user.id !== expectedUserId || !isCurrent()) {
        if(isCurrent())setSaving(false);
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
          if(photoFile.size>10*1024*1024)throw new Error('Choose a photo under 10 MB.');
          fileData = await photoFile.arrayBuffer();
          const extension = form.imageUri.split('?')[0].split('.').pop()?.toLowerCase();
          contentType = localPhotoInfo?.mimeType ?? (extension === 'png' ? 'image/png' :
            extension === 'webp' ? 'image/webp' :
            extension === 'heic' ? 'image/heic' : 'image/jpeg');
        }
        if (fileData.byteLength > 10 * 1024 * 1024) throw new Error('Choose a photo under 10 MB.');
        if(!isCurrent())return;

        // A new draft also requires absence before uploading to its retained ID.
        await assertWardrobeItemCurrent(expectedUserId,id,draft.previous);
        if(!isCurrent())return;
        const path = `${user.id}/${id}`;
        const { error: uploadError } = await client.storage
          .from('wardrobe-photos')
          .upload(path, fileData, { upsert: true, contentType });

        if (uploadError) throw uploadError;
        change={...change,next:{...(change.next as Record<string,unknown>),imageKey:path},touch:true};
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The garment photo could not be uploaded.';
      if(isCurrent()){
        Alert.alert('Photo upload failed', message);
        setSaving(false);
      }
      return;
    }

    if(!isCurrent())return;
    const saved=await persistChange(expectedUserId,change,isCurrent);
    if(!isCurrent())return;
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
    const draft=editDraft.current;
    if(!draft||draft.ownerId!==owner||draft.id!==item.id||draft.previous===null)return;
    const isCurrent=()=>ownerRef.current===owner&&importVersion.current===generation&&editDraft.current===draft;
    const change:WardrobeMutation={id:item.id,previous:draft.previous,next:{...draft.previous,imageKey:REMOVED_WARDROBE_PHOTO_KEY}};
    Alert.alert('Remove stored photo','Remove the saved photo? The garment and product link will be kept.',[
      {text:'Cancel',style:'cancel'},
      {text:'Remove photo',style:'destructive',onPress:()=>{void (async()=>{
        const client=supabase;
        if(!client||ownerRef.current!==owner||importVersion.current!==generation||editDraft.current!==draft||!readyRef.current)return;
        setSaving(true);
        try {
          await assertWardrobeItemCurrent(owner,item.id,draft.previous);
          if(ownerRef.current!==owner||importVersion.current!==generation||editDraft.current!==draft)return;
          const {error}=await client.storage.from('wardrobe-photos').remove([owner+'/'+item.id]);
          if(error)throw error;
          if(ownerRef.current!==owner||importVersion.current!==generation||editDraft.current!==draft)return;
          setPhotoUrls(current=>{const next={...current};delete next[item.id];return next;});
          setLocalPhotoInfo(null);
          setForm(previous=>({...previous,imageUri:null}));
          const saved=await persistChange(owner,change,isCurrent);
          if(saved&&isCurrent()){
            // Rebase only onto the acknowledged local photo change, never a later refresh.
            const previous=rawItem(saved,item.id);
            if(previous){
              setSaving(false);
              initialForm.current={...initialForm.current,imageUri:null};
              editDraft.current={...captureNativeWardrobeDraft(owner,item.id,previous),createdAt:draft.createdAt};
            }
            void loadItems();
          }
        }catch(error){
          if(isCurrent())Alert.alert('Photo removal failed',error instanceof WardrobeSyncConflict
            ?'This garment changed on another device. Close the editor and refresh before trying again.'
            :'Photo removal could not be completed. Please try again.');
        }finally{if(isCurrent())setSaving(false);}
      })();}}
    ]);
  }

  function deleteItem(item: Garment) {
    if (!currentUserId || !readyRef.current || loading || saving) return;
    const owner = currentUserId;
    const generation=importVersion.current;
    const isCurrent=()=>ownerRef.current===owner&&importVersion.current===generation;
    const draft=editDraft.current;
    const previous=draft?.ownerId===owner&&draft.id===item.id?draft.previous:rawItem(rawWardrobe.current,item.id);
    if(!previous)return;
    const snapshot=captureNativeWardrobeDraft(owner,item.id,previous);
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
              if (!client || ownerRef.current !== owner || importVersion.current!==generation || !readyRef.current) return;
              setSaving(true);
              try {
                await assertWardrobeItemCurrent(owner,item.id,snapshot.previous);
                if(ownerRef.current!==owner||importVersion.current!==generation)return;
                const {error:photoError} = await client.storage.from('wardrobe-photos').remove([`${owner}/${item.id}`]);
                if (photoError) throw photoError;
                if (ownerRef.current !== owner || importVersion.current!==generation) return;
                setPhotoUrls((current) => {
                  const next = { ...current };
                  delete next[item.id];
                  return next;
                });
                const saved=await persistChange(owner,{id:item.id,previous:snapshot.previous,next:null},isCurrent);
                if(saved&&isCurrent()&&editDraft.current?.id===item.id){setSaving(false);closeModal();}
              } catch(error) {
                if(isCurrent())Alert.alert('Delete failed',error instanceof WardrobeSyncConflict
                  ?'This garment changed on another device. Close the editor and refresh before trying again.'
                  :'Could not remove this piece. Please try again.');
              } finally {
                if(isCurrent())setSaving(false);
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
        onRefresh={currentUserId&&!saving&&!importing&&!modalVisible?()=>void loadItems():undefined}
        refreshing={Boolean(currentUserId&&loading)}
      >
        {accountEmail!==''&&<View style={styles.syncRow}>
          <Text style={styles.syncAccount}>Signed in as {accountEmail}</Text>
          <Pressable accessibilityRole="button" disabled={loading||saving||importing||modalVisible} onPress={()=>void loadItems()} style={styles.syncButton}>
            <Text style={styles.syncButtonText}>{loading?'Refreshing…':'Refresh wardrobe'}</Text>
          </Pressable>
        </View>}
        {loadError&&<View style={styles.emptyCard}><Text accessibilityRole="alert" style={styles.syncError}>Your cloud wardrobe could not be loaded. {items.length?'Showing your last confirmed collection.':'Refresh and try again.'}</Text><Pressable accessibilityRole="button" style={styles.syncButton} disabled={loading||saving} onPress={()=>void loadItems()}><Text style={styles.syncButtonText}>Retry</Text></Pressable></View>}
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
          <Text style={styles.addButtonText}>+ Add garment</Text>
        </Pressable>

        <TextInput
          style={styles.search}
          placeholder="Search clothes, brands or notes..."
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

        {loading&&items.length===0 ? (
          <Text style={styles.emptyText}>Loading wardrobe...</Text>
        ) : !currentUserId ? (
          <View style={styles.emptyCard}><Text style={styles.emptyTitle}>Sign in to your existing account</Text><Text style={styles.emptyText}>Use the same Swatchwell account to access your wardrobe on both websites and the app.</Text><Pressable style={styles.emptyButton} onPress={()=>router.navigate('/(tabs)/account')}><Text style={styles.emptyButtonText}>Sign in</Text></Pressable></View>
        ) : !wardrobeReady&&items.length===0 ? (
          <Text style={styles.emptyText}>Your wardrobe is unavailable. Refresh to try again.</Text>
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
                style={({pressed})=>[styles.garmentCard,pressed&&styles.garmentPressed]}
                accessibilityRole="button"
                accessibilityLabel={'Edit '+item.name}
                disabled={loading||saving||!wardrobeReady}
                onPress={() => openEditItem(item)}
                onLongPress={() => deleteItem(item)}
              >
                <GarmentPhoto url={photoUrls[item.id]} color={item.color} label={item.category} style={styles.garmentImage}/>
                <View style={styles.garmentInfo}>
                  <Text style={styles.garmentName}>
                    {item.name}
                  </Text>
                  <Text style={styles.garmentCategory}>{item.category}{item.pattern ? ' · ' + PATTERN_LABELS[item.pattern] : ''}</Text>
                  {item.brand ? (
                    <Text style={styles.garmentBrand} numberOfLines={1}>
                      {item.brand}
                    </Text>
                  ) : null}
                  {item.notes?<Text style={styles.garmentNotes} numberOfLines={2}>{item.notes}</Text>:null}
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
        onRequestClose={requestCloseModal}
      >
        <SafeAreaView style={styles.modalBackground} edges={['top','bottom','left','right']}>
        <KeyboardAvoidingView
          style={styles.modalBackground}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.modalHeader}>
              <View style={styles.modalHeading}>
                <Text style={styles.modalEyebrow}>YOUR COLLECTION</Text>
                <Text style={styles.modalTitle}>
                  {editingId ? 'Edit garment' : 'New garment'}
                </Text>
              </View>
              <Pressable style={styles.closeEditorButton} accessibilityRole="button" accessibilityLabel="Close garment editor" disabled={saving} onPress={requestCloseModal}>
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            {!editingId && (
              <>
                <Text style={styles.fieldLabel}>IMPORT FROM A PRODUCT LINK</Text>
                <TextInput style={[styles.input, Boolean(linkValidation && !linkOnly) && styles.importInputError]} value={productLink} onChangeText={(value) => { setProductLink(value); setPrivateUse(false); setImportNotice(null); }}
                  keyboardType="url" autoCapitalize="none" autoCorrect={false} editable={!importing && !saving} placeholder="https://…" accessibilityLabel="Product link" />
                {linkValidation ? <View accessibilityLiveRegion={linkOnly?"polite":"assertive"} style={[styles.importFeedback,linkOnly?styles.importFeedbackInfo:styles.importFeedbackError]}><Text style={linkOnly?styles.importFeedbackInfoText:styles.importFeedbackErrorText}>{linkValidation}</Text></View> : null}
                {importNotice && importNotice.message !== linkValidation ? <View accessibilityLiveRegion={importNotice.tone==='error'?'assertive':'polite'} style={[styles.importFeedback,importNotice.tone==='error'?styles.importFeedbackError:importNotice.tone==='warning'?styles.importFeedbackWarning:importNotice.tone==='success'?styles.importFeedbackSuccess:styles.importFeedbackInfo]}>
                  <Text style={[styles.importFeedbackTitle,importNotice.tone==='error'?styles.importFeedbackErrorText:importNotice.tone==='warning'?styles.importFeedbackWarningText:importNotice.tone==='success'?styles.importFeedbackSuccessText:styles.importFeedbackInfoText]}>{({error:'Import failed',warning:'Imported with missing details',success:'Product details imported',info:'Link details only'})[importNotice.tone]}</Text>
                  <Text style={importNotice.tone==='error'?styles.importFeedbackErrorText:importNotice.tone==='warning'?styles.importFeedbackWarningText:importNotice.tone==='success'?styles.importFeedbackSuccessText:styles.importFeedbackInfoText}>{importNotice.message}</Text>
                  {importNotice.detail ? <Text style={styles.importFeedbackErrorText}>{importNotice.detail}</Text> : null}
                </View> : null}
                {linkOnly ? <Pressable accessibilityRole="button" disabled={importing||saving||loading||!wardrobeReady||differentProductSource} style={[styles.addButton,(importing||saving||loading||!wardrobeReady||differentProductSource)&&styles.importSecondaryDisabled]} onPress={keepProductLink}>
                  <Text style={styles.addButtonText}>{linkHints?"Use details from link only":"Keep product link"}</Text>
                </Pressable> : <>
                <Pressable accessibilityRole="checkbox" accessibilityState={{checked:privateUse,disabled:importing||saving}} disabled={importing||saving} onPress={()=>setPrivateUse(value=>!value)} style={{flexDirection:'row',alignItems:'center',gap:8}}>
                  <View style={{width:18,height:18,borderWidth:1,borderColor:'#9A968A',borderRadius:3,alignItems:'center',justifyContent:'center'}}>
                    {privateUse&&<View style={{width:10,height:10,borderRadius:1,backgroundColor:'#404A3D'}} />}
                  </View>
                  <Text style={[styles.helperText,{flex:1}]}>I am importing this garment for my own lawful private use.</Text>
                </Pressable>
                <Pressable accessibilityRole="button" style={[styles.addButton,(!originalProductUrl || !isActiveImportUrl(originalProductUrl) || isKnownRetailerNavigation(originalProductUrl) || !privateUse || importing || saving || loading || !wardrobeReady || differentProductSource)&&styles.importSecondaryDisabled]} disabled={!originalProductUrl || !isActiveImportUrl(originalProductUrl) || isKnownRetailerNavigation(originalProductUrl) || !privateUse || importing || saving || loading || !wardrobeReady || differentProductSource} onPress={() => void importProduct()}>
                  <Text style={styles.addButtonText}>{importing ? 'Importing product…' : 'Import product'}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={!manualProductSource || importing || saving || loading || !wardrobeReady || differentProductSource} onPress={keepProductLink}>
                  <Text style={[styles.importSecondaryText,(!manualProductSource || importing || saving || loading || !wardrobeReady || differentProductSource)&&styles.importSecondaryDisabled]}>Use details from link only</Text>
                </Pressable>
                </>}
                <Text style={styles.helperText}>Paste a product link. Where automatic access is allowed, import its details and photo. Otherwise Swatchwell can suggest details from the link itself, without contacting the shop.</Text>
                {!linkOnly && <Text style={styles.helperText}>Choose Import product to retrieve details and a product photo when available. Check the result before saving.</Text>}
                {importing && <Text accessibilityLiveRegion="polite" style={styles.helperText}>Retrieving product details and checking the photo. Keep this editor open.</Text>}
                {originalProductUrl && <Pressable accessibilityRole="link" disabled={importing || saving} accessibilityState={{disabled:importing || saving}} onPress={() => void Linking.openURL(originalProductUrl).catch(() => Alert.alert('Could not open product page', 'Open the link in your browser.'))}>
                  <Text style={[styles.importSecondaryText,(importing || saving)&&styles.importSecondaryDisabled]}>Open original product page</Text>
                </Pressable>}

                <Pressable accessibilityRole="button" accessibilityState={{expanded: showRetailers}} onPress={() => setShowRetailers(value => !value)}>
                  <Text style={styles.importSecondaryText}>Recognised shops ({IMPORT_RETAILER_NAMES.length}) {showRetailers ? '−' : '+'}</Text>
                </Pressable>
                {showRetailers && <View style={styles.retailerDirectory}>
                  <Text style={styles.helperText}>Shop notes are based on previous checks, not real-time availability. An import can vary by product.</Text>
                  <TextInput style={styles.input} placeholder="Find a shop" accessibilityLabel="Find a shop" value={retailerQuery} onChangeText={value=>{setRetailerQuery(value);setShowAllRetailers(false);setRetailerHelp(null);}} autoCorrect={false} />
                  {(showAllRetailers?matchingRetailers:matchingRetailers.slice(0,12)).map(name=><View key={name}>
                    <View style={styles.retailerHelpRow}>
                      <Text style={styles.retailerDirectoryText}>{name}</Text>
                      <Pressable accessibilityRole="button" accessibilityLabel={name+': import information'} accessibilityState={{expanded:retailerHelp===name}} hitSlop={8} style={styles.retailerHelpButton} onPress={()=>setRetailerHelp(previous=>previous===name?null:name)}><Text style={styles.retailerDirectoryText}>?</Text></Pressable>
                    </View>
                    {retailerHelp===name&&<Text accessibilityLiveRegion="polite" style={styles.retailerHelpText}>{retailerImportHelp(name)}</Text>}
                  </View>)}
                  {!matchingRetailers.length&&<Text style={styles.helperText}>No matching shops.</Text>}
                  {matchingRetailers.length>12&&<Pressable accessibilityRole="button" onPress={()=>{setShowAllRetailers(value=>!value);setRetailerHelp(null);}}><Text style={styles.importSecondaryText}>{showAllRetailers?'Show fewer shops':'Show all shops ('+matchingRetailers.length+')'}</Text></Pressable>}
                </View>}
              </>
            )}
            {form.sourceUrl ? <View>
              <Text style={styles.helperText}>Product link: {form.sourceUrl}</Text>
              <Pressable accessibilityRole="button" disabled={importing || saving} onPress={() => { setForm(previous => ({ ...previous, sourceUrl: '' })); setImportNotice(null); }}>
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

            <Text style={styles.fieldLabel}>PURCHASE PRICE (EUR, OPTIONAL)</Text>
            <TextInput
              style={styles.input}
              value={form.purchasePrice}
              onChangeText={value=>updateForm('purchasePrice',value)}
              accessibilityLabel="Purchase price in euros, optional"
              accessibilityHint="Leave blank if unknown. Zero is a valid price."
              keyboardType="decimal-pad"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!importing&&!saving&&!loading}
              placeholder="e.g. 29.95"
              placeholderTextColor="#99968D"
            />
            <Text style={styles.fieldHint}>Used for your private cost-per-wear insights. You can use a comma or a dot for decimals.</Text>
            {!form.priceChanged&&editDraft.current?.priceNeedsReview&&<Text style={styles.fieldHint}>
              Your saved price uses an older format. It will be kept as it is unless you change or clear it.
            </Text>}
            {(form.purchasePrice!==''||(!form.priceChanged&&editDraft.current?.priceNeedsReview))&&<Pressable
              accessibilityRole="button" disabled={importing||saving||loading}
              style={styles.clearDetail} onPress={()=>updateForm('purchasePrice','')}>
              <Text style={styles.importSecondaryText}>Clear price</Text>
            </Pressable>}

            <Text style={styles.fieldLabel}>NOTES (OPTIONAL)</Text>
            <TextInput
              style={[styles.input,styles.notesInput]}
              value={form.notes}
              onChangeText={value=>updateForm('notes',value)}
              accessibilityLabel="Garment notes, optional"
              accessibilityHint="Fit, material, occasion or care details. Up to 300 characters."
              multiline
              editable={!importing&&!saving&&!loading}
              placeholder="Fit, material, occasion or anything worth remembering…"
              placeholderTextColor="#99968D"
            />
            <Text style={styles.fieldHint}>{form.notes.length} / 300 characters</Text>
            {!form.notesChanged&&editDraft.current?.notesNeedReview&&<>
              <Text style={styles.fieldHint}>Your saved notes exceed the current limit or use an older format. They will be kept unless you edit or clear them.</Text>
              <Pressable accessibilityRole="button" disabled={importing||saving||loading}
                style={styles.clearDetail} onPress={()=>updateForm('notes','')}>
                <Text style={styles.importSecondaryText}>Clear saved notes</Text>
              </Pressable>
            </>}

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

            {formError!==''&&<Text accessibilityRole="alert" style={styles.syncError}>{formError}</Text>}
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
                    deleteItem(item);
                  }
                }}
              >
                <Text style={styles.deleteButtonText}>Delete garment</Text>
              </Pressable>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

    </>
  );
}

const styles = StyleSheet.create({
  modalHeading:{flex:1,minWidth:0},
  closeEditorButton:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},
  garmentNotes:{fontSize:12,lineHeight:17,color:'#696B64'},
  fieldHint:{fontSize:12,lineHeight:18,color:'#696B64'},
  notesInput:{minHeight:100,textAlignVertical:'top'},
  clearDetail:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:6},
  syncRow:{gap:8,flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between'},
  syncAccount:{flex:1,fontSize:12,color:'#696B64'},
  syncButton:{paddingHorizontal:12,minHeight:44,justifyContent:'center',borderWidth:1,borderColor:'#DED9CE',borderRadius:6},
  syncButtonText:{fontSize:12,color:'#243247',fontWeight:'500'},
  syncError:{fontSize:12,color:'#A33B35',lineHeight:18},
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
  garmentPressed:{backgroundColor:'#EEEAE2'},
  garmentCard: {
    backgroundColor: '#FFFEFA',
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
    borderColor: '#ECE9E1',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  garmentImage: {
    width: 92,
    height: 104,
    borderRadius: 6,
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
    flex: 1,minWidth:0,
    gap: 4,
  },
  garmentName: {
    color: '#243B53',
    fontSize: 14,
    fontWeight: '600',
  },
  garmentCategory: {
    color: '#77776F',
    fontSize: 12,
  },
  garmentBrand: {
    color: '#969184',
    fontSize: 11,
  },
  swatches: {
    flexDirection: 'row',flexWrap:'wrap',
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
  retailerDirectoryText: { color: '#514b3f', fontSize: 12, lineHeight: 18 },
  retailerHelpRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 3 },
  retailerHelpButton: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: '#c9c0af', justifyContent: 'center', alignItems: 'center' },
  retailerHelpText: { color: '#39372f', backgroundColor: '#fffefa', borderColor: '#c9c0af', borderWidth: 1, borderRadius: 6, padding: 10, fontSize: 12, lineHeight: 18 },
  importInputError: { borderColor: '#aa3930' },
  importFeedback: { padding: 12, gap: 5, borderWidth: 1, borderRadius: 8 },
  importFeedbackTitle: { fontWeight: '700' },
  importFeedbackError: { backgroundColor:'#fff0ee', borderColor:'#e2a39b' },
  importFeedbackErrorText: { color:'#922b24', fontSize:12, lineHeight:18 },
  importFeedbackWarning: { backgroundColor:'#fff6e3', borderColor:'#dfc58e' },
  importFeedbackWarningText: { color:'#79500e', fontSize:12, lineHeight:18 },
  importFeedbackSuccess: { backgroundColor:'#eef5eb', borderColor:'#b6cdb1' },
  importFeedbackSuccessText: { color:'#36573d', fontSize:12, lineHeight:18 },
  importFeedbackInfo: { backgroundColor:'#f0f3f6', borderColor:'#c5cdd7' },
  importFeedbackInfoText: { color:'#424e60', fontSize:12, lineHeight:18 },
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
    color: '#696B64',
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
