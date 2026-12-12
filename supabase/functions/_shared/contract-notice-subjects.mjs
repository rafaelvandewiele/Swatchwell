// Exact subjects of the frozen, server-generated contract notices.
export const precontractSubjects={en:"Swatchwell Premium — pre-contract information",nl:"Swatchwell Premium — precontractuele informatie",fr:"Swatchwell Premium — informations précontractuelles",de:"Swatchwell Premium — vorvertragliche Informationen"};
export const confirmationSubjects=["Swatchwell Premium — contract confirmation","Swatchwell Premium — contractbevestiging","Swatchwell Premium — confirmation du contrat","Swatchwell Premium — Vertragsbestätigung"];
export const isContractNoticeSubject=value=>typeof value==="string"&&(Object.values(precontractSubjects).includes(value)||confirmationSubjects.includes(value));
