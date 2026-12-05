import { supabase } from "../../lib/supabase";
import { readShortlistRow, shortlistValues, SHORTLIST_LIMIT, type SavedShoppingItem, type ShoppingItem } from "./shopping";

const columns="id,user_id,name,category,color,extra_colors,pattern,brand,price_cents";
async function verifiedClient(accountId:string){
  const client=supabase;
  if(!client||!accountId)throw new Error("Missing account");
  const {data,error}=await client.auth.getUser();
  if(error||data.user?.id!==accountId||!data.user.email_confirmed_at)throw new Error("Account changed");
  return client;
}
export async function listShortlist(accountId:string):Promise<SavedShoppingItem[]>{
  const client=await verifiedClient(accountId);
  const {data,error}=await client.from("user_shopping_shortlist").select(columns).eq("user_id",accountId).order("updated_at",{ascending:false}).limit(SHORTLIST_LIMIT);
  if(error)throw error;
  return (data??[]).map(row=>readShortlistRow(row,accountId)).filter((row):row is SavedShoppingItem=>row!==null);
}
export async function saveShortlistItem(accountId:string,item:ShoppingItem,id?:string):Promise<SavedShoppingItem>{
  const values=shortlistValues(item);
  const client=await verifiedClient(accountId);
  const table=client.from("user_shopping_shortlist");
  const result=id
    ? await table.update({...values,updated_at:new Date().toISOString()}).eq("user_id",accountId).eq("id",id).select(columns).single()
    : await table.insert({...values,user_id:accountId}).select(columns).single();
  if(result.error)throw result.error;
  const row=readShortlistRow(result.data,accountId);
  if(!row)throw new Error("Invalid saved row");
  return row;
}
export async function deleteShortlistItem(accountId:string,id:string):Promise<void>{
  const client=await verifiedClient(accountId);
  const {data,error}=await client.from("user_shopping_shortlist").delete().eq("user_id",accountId).eq("id",id).select("id,user_id").single();
  if(error||data?.id!==id||data.user_id!==accountId)throw error??new Error("Item was not deleted");
}
