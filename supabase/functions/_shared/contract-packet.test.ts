import {describe,it,expect} from "vitest";
import {getLegalDocument} from "../../../apps/web/src/features/legal/legal-copy";
import {buildContractPacket,contractPolicyDocument,validateContractProfile,CONTRACT_POLICY_REVISION} from "./contract-packet.mjs";
const now=Date.parse("2026-12-12T12:00:00Z");
const languages=["en","nl","fr","de"] as const;
const kinds=["terms","subscription","notice","acceptable","privacy","cookies"] as const;
const localized={en:"Fixture English",nl:"Fixture Nederlands",fr:"Fixture Français",de:"Fixture Deutsch"};
// Synthetic checksum-valid enterprise number, for isolated tests only.
const enterpriseNumber="0000000196";
const profile={name:"Synthetic test business",legalForm:"Fixture legal form",address:"Test street, Belgium",enterpriseNumber,vatStatus:"registered",vatNumber:"BE"+enterpriseNumber,email:"operator@example.invalid",phone:"+32 000 00 00 00",effectiveDate:"2026-12-12",approvalRevision:CONTRACT_POLICY_REVISION,tax:localized,paymentMethods:localized,compatibility:localized,transfers:localized,retention:localized,deviceStorage:localized};
describe("durable pre-contract packet candidate",()=>{
 it("freezes all six exact policy documents in all four languages",()=>{
   for(const language of languages)for(const kind of kinds)expect(contractPolicyDocument(kind,language)).toEqual(getLegalDocument(kind,language));
 });
 it("fails closed for missing registration, invalid checksums, absent VAT determination, future date and incomplete translations",async()=>{
   expect(validateContractProfile(profile,now)).toBe(true);
   for(const value of [null,{}, {...profile,enterpriseNumber:""},{...profile,enterpriseNumber:"0000000195"},{...profile,vatNumber:""},{...profile,vatNumber:"BE0000000295"},{...profile,vatStatus:"unknown"},{...profile,effectiveDate:"2026-12-13"},{...profile,effectiveDate:"2026-02-31"},{...profile,approvalRevision:"old"},{...profile,tax:{nl:"Fixture"}},{...profile,paymentMethods:{...localized,en:""}},{...profile,address:"TODO"},{...profile,email:"operator@example.invalid\nBcc: other@example.invalid"},{...profile,arbitrary:"value"}]){
     expect(validateContractProfile(value,now)).toBe(false);await expect(buildContractPacket(value,"nl",now)).rejects.toThrow("contract_profile_unverified");
   }
   expect(validateContractProfile({...profile,vatStatus:"not-applicable-confirmed",vatNumber:""},now)).toBe(true);
   await expect(buildContractPacket(profile,"es",now)).rejects.toThrow("contract_profile_unverified");
 });
 it("produces exact readable text and a stable content hash, never just mutable policy links",async()=>{
   const first=await buildContractPacket(profile,"nl",now);
   expect(first).toEqual(await buildContractPacket(profile,"nl",now+1000));
   expect(first.sha256).toMatch(/^[a-f0-9]{64}$/);
   expect(first.text).toContain(enterpriseNumber);expect(first.text).toContain("EUR 2,99 per maand");expect(first.text).toContain("https://swatchwell.app/withdraw");
   for(const kind of kinds)for(const section of getLegalDocument(kind,"nl").sections)expect(first.text).toContain(section.body);
   expect((await buildContractPacket({...profile,address:"Other test address, Belgium"},"nl",now)).sha256).not.toBe(first.sha256);
   expect((await buildContractPacket(profile,"fr",now)).sha256).not.toBe(first.sha256);
 });
});
