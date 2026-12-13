import type { Language } from "./i18n";
export const MARKETING_PATHS: readonly string[];
export type PublicMarketingMetadata={title:string;description:string;url:string;image:string;locale:string};
export function publicMarketingMetadata(path:string,language?:Language):PublicMarketingMetadata|null;
export function renderPublicMarketingHtml(html:string,path:string):string;
export function syncPublicMarketingMetadata(document:Document,path:string,language?:Language):void;
