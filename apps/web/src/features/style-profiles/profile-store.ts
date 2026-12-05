import { supabase } from "../../lib/supabase";
import { normalizeProfileInput,normalizeProfileRow,type ProfileInput,type StyleProfile } from "./profiles";

const columns="id,user_id,name,is_default,preferred_categories,preferred_colours,formality,excluded_item_ids";
async function verifiedClient(accountId:string){
 const client=supabase;
 if(!client||!accountId)throw new Error("Missing account");
 const {data,error}=await client.auth.getUser();
 if(error||data.user?.id!==accountId||!data.user.email_confirmed_at)throw new Error("Account changed");
 return client;
}
export async function listStyleProfiles(accountId:string):Promise<StyleProfile[]>{
 const client=await verifiedClient(accountId);
 const {data,error}=await client.from("user_style_profiles").select(columns).eq("user_id",accountId).order("created_at",{ascending:true});
 if(error)throw error;
 return (data??[]).map(row=>normalizeProfileRow(row,accountId)).filter((row):row is StyleProfile=>row!==null);
}
export async function saveStyleProfile(accountId:string,draft:ProfileInput,id:string|null):Promise<StyleProfile>{
 const value=normalizeProfileInput(draft);
 if(!value)throw new Error("Invalid profile");
 const client=await verifiedClient(accountId);
 const {data,error}=await client.rpc("save_my_style_profile",{
   p_account_id:accountId,p_id:id,p_name:value.name,p_is_default:value.is_default,p_preferred_categories:value.preferred_categories,
   p_preferred_colours:value.preferred_colours,p_formality:value.formality,p_excluded_item_ids:value.excluded_item_ids,
 }).single();
 if(error)throw error;
 const saved=normalizeProfileRow(data,accountId);
 if(!saved)throw new Error("Invalid saved profile");
 return saved;
}
export async function deleteStyleProfile(accountId:string,id:string):Promise<void>{
 const client=await verifiedClient(accountId);
 const {data,error}=await client.from("user_style_profiles").delete().eq("user_id",accountId).eq("id",id).select("id,user_id").single();
 if(error||data?.id!==id||data.user_id!==accountId)throw error??new Error("Profile was not deleted");
}
