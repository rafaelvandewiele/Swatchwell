import {useMemo,useState} from 'react';
import {StyleSheet,Text,TextInput,View} from 'react-native';
import type {GarmentWearEvent} from '@swatchwell/outfit-engine';
import type {NativeGarment} from '../lib/native-style-data';
import type {NativeOutfitWear} from '../lib/native-wear-model';
import {ChoiceGroup,NativeButton} from './NativeControls';
import GarmentPhoto from './GarmentPhoto';
import {styles as shared} from './Screen';

const PAGE_SIZE=12;
type HistoryKind='outfit'|'garment';
const missingPiece='Piece no longer in wardrobe';

export interface NativeWearRecordsProps {
  kind:HistoryKind;
  onKind:(kind:HistoryKind)=>void;
  outfits:NativeOutfitWear[];
  garments:GarmentWearEvent[];
  wardrobe:NativeGarment[];
  photos:Record<string,string>;
  disabled:boolean;
  onMove:(outfit:NativeOutfitWear)=>void;
  onRemoveOutfit:(outfit:NativeOutfitWear)=>void;
  onRemoveGarment:(event:GarmentWearEvent)=>void;
}

/** These rows describe recorded history, not inferred provenance. Missing
 * wardrobe references remain visible and never become signed-photo targets. */
export default function NativeWearRecords(props:NativeWearRecordsProps){
  // Root-owned selection can change after an uncertain save, as well as from
  // the tabs. Either path starts with an unfiltered first page of that kind.
  return <WearRecordsContent key={props.kind} {...props}/>;
}
function WearRecordsContent({kind,onKind,outfits,garments,wardrobe,photos,disabled,onMove,onRemoveOutfit,onRemoveGarment}:NativeWearRecordsProps){
  const [search,setSearch]=useState('');
  const [limit,setLimit]=useState(PAGE_SIZE);
  const byId=useMemo(()=>new Map(wardrobe.map(garment=>[garment.item.id,garment])),[wardrobe]);
  const query=search.trim().toLowerCase();
  const itemSearch=useMemo(()=>new Map(wardrobe.map(garment=>[
    garment.item.id,[garment.item.id,garment.item.name,garment.categoryLabel,garment.brand].join(' ').toLowerCase(),
  ])),[wardrobe]);
  const visibleOutfits=useMemo(()=>outfits.filter(outfit=>!query||[
    outfit.outfit_name??'',outfit.worn_on,
    ...outfit.item_ids.map(id=>itemSearch.get(id)??missingPiece+' '+id),
  ].join(' ').toLowerCase().includes(query)).sort((a,b)=>
    b.worn_on.localeCompare(a.worn_on)||(b.created_at??'').localeCompare(a.created_at??'')||b.id.localeCompare(a.id)),[outfits,itemSearch,query]);
  const visibleGarments=useMemo(()=>garments.filter(event=>!query||[
    event.worn_on,itemSearch.get(event.item_id)??missingPiece+' '+event.item_id,
  ].join(' ').toLowerCase().includes(query)).sort((a,b)=>
    b.worn_on.localeCompare(a.worn_on)||b.id.localeCompare(a.id)),[garments,itemSearch,query]);
  const total=kind==='outfit'?visibleOutfits.length:visibleGarments.length;
  const unfilteredTotal=kind==='outfit'?outfits.length:garments.length;
  const recordLabel=kind==='outfit'?'outfit':'garment';

  function changeSearch(value:string){setSearch(value);setLimit(PAGE_SIZE);}
  function pieceDescription(id:string,index:number){
    const garment=byId.get(id);
    return <View key={id+':'+index} style={styles.pieceDescription}>
      <Text style={styles.pieceName}>{garment?.item.name??missingPiece}</Text>
      {garment?<Text style={styles.detail}>{garment.categoryLabel}</Text>:
        <Text selectable accessibilityLabel={'Item identifier '+id} style={styles.detail}>Item ID: {id}</Text>}
    </View>;
  }

  return <>
    <View style={shared.card}>
      <Text accessibilityRole="header" style={shared.cardTitle}>Your recorded wear</Text>
      <ChoiceGroup<HistoryKind> label="History" value={kind} onChange={onKind} options={[
        {value:'outfit',label:'Outfits ('+outfits.length+')'},
        {value:'garment',label:'Garments ('+garments.length+')'},
      ]}/>
      <Text style={shared.body}>{kind==='outfit'
        ?'Outfit records keep their saved names. Piece names and photos reflect your current wardrobe.'
        :'Each row records one garment on one day. Several outfits can share the same garment wear record.'}</Text>
      <Text style={styles.label}>Search records</Text>
      <TextInput accessibilityLabel="Search wear records by date, name or category" placeholder="Date, name or category"
        value={search} onChangeText={changeSearch} autoCapitalize="none" autoCorrect={false} returnKeyType="search"
        maxLength={200} style={styles.search}/>
      {search.length>0&&<NativeButton secondary label="Clear search" onPress={()=>changeSearch('')}/>}
      <Text accessibilityLiveRegion="polite" style={styles.detail}>{total} {recordLabel} {total===1?'record':'records'}{query?' found':''} · newest first</Text>
    </View>

    {total===0?<View style={shared.card}>
      <Text style={shared.body}>{unfilteredTotal>0
        ?'No records match this search. Try another date, name or category.'
        :kind==='outfit'?'Your outfit history will appear here when you record an outfit as worn.':'No garment wear records have been added yet.'}</Text>
    </View>:kind==='outfit'?visibleOutfits.slice(0,limit).map(outfit=>{
      const title=outfit.outfit_name?.trim()||'Recorded outfit';
      // Bound the thumbnail count while retaining every stored reference below.
      const owned=outfit.item_ids.flatMap(id=>{const garment=byId.get(id);return garment?[garment]:[];}).slice(0,4);
      return <View key={outfit.id} style={shared.card}>
        <Text style={styles.date}>Worn on {outfit.worn_on}</Text>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{outfit.item_ids.length} recorded {outfit.item_ids.length===1?'piece':'pieces'}</Text>
        {owned.length>0&&<View style={styles.photos}>{owned.map((garment,index)=><GarmentPhoto key={garment.item.id+':'+index}
          url={photos[garment.item.id]} color={garment.item.color} label={garment.categoryLabel} style={styles.photo}/>)}</View>}
        <View style={styles.pieces}>{outfit.item_ids.map(pieceDescription)}</View>
        <View style={styles.actions}>
          <NativeButton secondary style={styles.action} label="Change date" disabled={disabled} onPress={()=>onMove(outfit)}
            accessibilityLabel={'Change date for '+title+', worn on '+outfit.worn_on}/>
          <NativeButton secondary style={styles.action} label="Delete record" disabled={disabled} onPress={()=>onRemoveOutfit(outfit)}
            accessibilityLabel={'Delete outfit record '+title+', worn on '+outfit.worn_on}/>
        </View>
      </View>;
    }):visibleGarments.slice(0,limit).map(event=>{
      const garment=byId.get(event.item_id);
      const name=garment?.item.name??missingPiece;
      return <View key={event.id} style={shared.card}>
        <Text style={styles.date}>Worn on {event.worn_on}</Text>
        <View style={styles.garment}>
          {garment&&<GarmentPhoto url={photos[garment.item.id]} color={garment.item.color} label={garment.categoryLabel}/>}
          <View style={styles.garmentCopy}>
            <Text accessibilityRole="header" style={styles.title}>{name}</Text>
            {garment?<Text style={styles.detail}>{garment.categoryLabel}</Text>:
              <Text selectable accessibilityLabel={'Item identifier '+event.item_id} style={styles.detail}>Item ID: {event.item_id}</Text>}
            <Text style={styles.detail}>One garment · one recorded day</Text>
          </View>
        </View>
        <NativeButton secondary label="Delete garment record" disabled={disabled} onPress={()=>onRemoveGarment(event)}
          accessibilityLabel={'Delete garment wear record for '+name+(garment?'':', item identifier '+event.item_id)+', worn on '+event.worn_on}/>
      </View>;
    })}

    {total>0&&<View style={styles.footer}>
      <Text style={styles.detail}>Showing {Math.min(limit,total)} of {total} {recordLabel} records.</Text>
      {limit<total&&<NativeButton secondary label={'Show '+Math.min(PAGE_SIZE,total-limit)+' more '+recordLabel+' records'} onPress={()=>setLimit(value=>value+PAGE_SIZE)}/>}
    </View>}
  </>;
}

const styles=StyleSheet.create({
  label:{fontSize:12,fontWeight:'600',color:'#756B5C'},
  search:{minHeight:46,borderWidth:1,borderColor:'#DED9CE',borderRadius:6,paddingHorizontal:12,paddingVertical:11,color:'#243247',backgroundColor:'#FFFEFA',fontSize:14},
  title:{fontSize:18,lineHeight:25,fontWeight:'500',color:'#243247',flexShrink:1},
  date:{fontSize:12,lineHeight:18,fontWeight:'600',color:'#756B5C'},
  detail:{fontSize:12,lineHeight:18,color:'#696B64',flexShrink:1},
  photos:{flexDirection:'row',flexWrap:'wrap',gap:8},
  photo:{width:58,height:66},
  pieces:{gap:8},
  pieceDescription:{gap:2},
  pieceName:{fontSize:14,lineHeight:20,color:'#243247',fontWeight:'500'},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:8},
  action:{flexGrow:1,flexBasis:120},
  garment:{flexDirection:'row',alignItems:'center',gap:12},
  garmentCopy:{flex:1,minWidth:0,gap:5},
  footer:{gap:10},
});
