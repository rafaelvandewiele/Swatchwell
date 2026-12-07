/** Keep the raw cloud value, not its recomputed display representation. */
export interface ColourSnapshot {
  owner:string;
  revision:string|null;
  value:unknown;
}
export class ColourSyncConflict extends Error {
  constructor(){super('The cloud colour profile changed.');this.name='ColourSyncConflict';}
}

function canonical(value:unknown):string|undefined {
  return JSON.stringify(value,(_key,entry:unknown)=>
    entry!==null&&typeof entry==='object'&&!Array.isArray(entry)
      ?Object.fromEntries(Object.entries(entry).sort(([a],[b])=>a<b?-1:a>b?1:0))
      :entry);
}
function same(left:unknown,right:unknown):boolean{return canonical(left)===canonical(right);}

export function readColourSnapshot(owner:string,row:unknown):ColourSnapshot {
  if(!owner)throw new Error('Missing account.');
  if(row===null)return {owner,revision:null,value:null};
  if(typeof row!=='object'||Array.isArray(row)||!('user_id' in row)||row.user_id!==owner||
    !('updated_at' in row)||typeof row.updated_at!=='string'||!Number.isFinite(Date.parse(row.updated_at))||
    !('color_profile' in row)||row.color_profile===undefined)throw new Error('Invalid cloud colour profile.');
  // JSON round trip detaches the raw JSONB value from the display/draft.
  return {owner,revision:row.updated_at,value:JSON.parse(JSON.stringify(row.color_profile))};
}

export interface ColourStore {
  read():Promise<ColourSnapshot>;
  write(snapshot:ColourSnapshot,next:unknown,revision:string):Promise<ColourSnapshot|null>;
}

/** One conditional write. A definitive conflict or uncertain response never
 * becomes an unconditional update or an automatic retry. */
export async function commitColourChange(store:ColourStore,expected:ColourSnapshot,next:unknown):Promise<ColourSnapshot>{
  const latest=await store.read();
  if(latest.owner!==expected.owner||
     (expected.revision!==null&&latest.revision===null)||
     !same(latest.value,expected.value))throw new ColourSyncConflict();
  if(same(latest.value,next))return latest;
  const previous=latest.revision===null?0:Date.parse(latest.revision);
  if(!Number.isFinite(previous))throw new Error('Invalid cloud revision.');
  const revision=new Date(Math.max(Date.now(),previous+1)).toISOString();
  const confirmed=await store.write(latest,next,revision);
  if(confirmed===null)throw new ColourSyncConflict();
  if(confirmed.owner!==expected.owner||confirmed.revision===null||
    Date.parse(confirmed.revision)!==Date.parse(revision)||!same(confirmed.value,next)){
    throw new Error('The colour change could not be confirmed.');
  }
  return confirmed;
}

