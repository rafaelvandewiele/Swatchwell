export type WithdrawalLanguage="en"|"nl"|"fr"|"de";
export type WithdrawalPayload={id:string;language:WithdrawalLanguage;name:string;contract:string;email:string;confirmed:true};
export const withdrawalCopy:Record<WithdrawalLanguage,Record<"title"|"link"|"intro"|"name"|"contract"|"hint"|"email"|"review"|"confirm"|"back"|"statement"|"received"|"sent"|"pending"|"retry"|"download"|"ref"|"time"|"error"|"invalid"|"draft"|"privacy"|"busy"|"note"|"useAccount"|"accountUnavailable"|"accountChanged"|"accountChangedAfterSubmit"|"subject",string>>;
export function validateWithdrawal(value:unknown):WithdrawalPayload|null;
export function receiptText(payload:WithdrawalPayload,submittedAt:string,copy:typeof withdrawalCopy):string;
