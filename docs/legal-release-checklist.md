# Swatchwell public-site legal release checklist

**Status: draft, not approved for commercial publication.** The policy texts are tailored to the source reviewed on 5 December 2026; they are not a certification of compliance or a legal opinion. The authorised adult operator must complete the following, and confirm Belgian/EU applicability with qualified counsel or a relevant adviser. Do not merge this draft as final policies merely because the build passes. No legal entity, address, telephone, tax number, region, provider retention period or customer-support address was guessed.

## 1. Operator and tax
- Fill `apps/web/src/features/legal/operator-details.ts` with legal name/form, establishment/registered address, enterprise number, applicable VAT identification or verified non-applicability, working support/legal email and telephone, privacy contact (and DPO if applicable), effective date, and verified tax treatment. Keep proof of registration and tax status. Verify business disclosures on Stripe invoices and checkout, not just the site.
- Determine total consumer-facing price including applicable taxes; the source currently charges EUR 2.99 monthly via Stripe. Verify applicable VAT/OSS and displayed total with the operator/accountant. Verify no hidden fees or unsupported guarantees.
- Decide countries served, eligibility/parental authorisation process, and legal capacity rules. Confirm that translated terms communicate the same offer. Do not treat the GDPR age-of-consent rule as universal contractual capacity.

## 2. Consumer contract and withdrawal
- Confirm portal cancellation at period end, payment retries, entitlement, receipts/invoices, contact routes and complaint handling in test mode. Account deletion must not silently leave a recurring subscription.
- **Mandatory release blocker:** implement the online withdrawal function required for distance contracts concluded online (Directive 2011/83/EU art. 11a as amended by Directive (EU) 2023/2673, application from 19 June 2026; see Belgian implementation/guidance). Display an unambiguous entry point, continuously accessible during the relevant period, including for consumers who cannot sign in. Collect/confirm name, contract identification and electronic acknowledgement destination; provide a distinct confirmation action; send prompt durable acknowledgement containing the submitted statement and date/time. Store submission evidence securely, validate input, prevent abuse without impeding rights, and process eligible refunds. Do NOT substitute a mailto, Stripe cancellation button or fake form. Add its actual URL to the policy only after verification.
- Review early-performance request/consent and disclosures separately from terms acceptance. Do not waive withdrawal on activation. If no valid express request and disclosures, do not deduct a proportionate amount. Test 14-day deadline, extensions where information absent, 14-day refund window, original payment method, duplicate charges and cancellation/re-subscription.
- Ensure legally required pre-contract information and an explicit payment-obligation confirmation; deliver contract/terms/version and withdrawal information on a durable medium. Confirm copy, prices, any changes and acknowledgement records. Do not assume a Stripe receipt alone is sufficient.
- Confirm applicable statutory digital-service conformity, necessary updates, price reduction/termination and consumer mediation arrangements. Do not refer to the discontinued EU ODR platform as a current dispute channel.

## 3. GDPR and security
- Map actual data flow for web and mobile, verified collection fields, service communications, account/wardrobe data, wear history, travel plans, shopping list, profiles and import URLs/quotas. Verify no user data is sent to unlisted vendors, and that photo-derived colour processing is appropriately disclosed.
- Confirm controller/processor roles and actual DPA/subprocessor lists for Cloudflare, Supabase, Stripe and Resend; record hosting/data-processing locations, international transfers, adequacy or SCC safeguards/necessary measures and access to copies. Fill regions and transfers fields.
- Document and implement justified retention schedules for active/deleted accounts, backups, logs, emails, import quota and deletion-request rows, payment/invoice/tax records, and support. Do not confuse a 30-minute link expiry with deletion. Verify data export/access, correction, restriction, objection, erasure, identity verification and one-month response procedure. Verify deletion for storage, account, billing and device-scoped cache; test cross-account isolation and stale sessions.
- Review lawful bases and balancing tests, children's data and any profiling. Verify RLS, private storage, secrets, access, incident handling, breach notification and minimisation. Confirm no unverified compliance or security marketing claims.

## 4. Cookies and device storage
- Inspect fresh browser profiles on production and preview (public home, language selection, auth, logged-in app, checkout and billing portal). Inspect actual Set-Cookie headers, Local Storage, Session Storage, IndexedDB, third-party network calls, Cloudflare analytics/security settings and native AsyncStorage. Record name/provider/purpose/category/expiry, cleanup, and actual enabled configuration. Do not assume repository source proves live provider behaviour.
- Limit lifetime of necessary cookies and other storage. Review persistent language preference and legacy caches. Only exempt storage that qualifies as strictly necessary under Belgian rules; non-essential analytics/marketing must remain off until valid opt-in, with equally easy refusal and withdrawal. Implement preference controls if needed. Fill deviceStorage with the verified inventory.
- Review retailer terms and permissions for any imported images/metadata. Do not promise universal imports or affiliate partnerships.

## 5. Final review and publication
- Verify actual policy content and all four translations (EN/NL/FR/DE), remove drafting/implementation instructions from effective consumer copy, fill all required fields and set the real effective date. Set LEGAL_REVIEW_COMPLETE only after sign-off. Remove draft noindex headers for the six legal pages only when approved; optionally add their URLs to sitemap. Verify mobile layout, accessibility, links, navigation, auth/Stripe flows, and contractual/legal review. Consider applicable European Accessibility Act obligations and exemptions with the operator.
- Source references (accessed for December 2026 review): GDPR arts 5, 6, 12–14, 15–22, 44–49, 77: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- Belgian mandatory identification: https://economie.fgov.be/nl/themas/online/elektronische-handel/verkoop-internet/bedrijfswebsite-en-accounts-op
- Belgian withdrawal guidance: https://economie.fgov.be/nl/themas/verkoop/reglementering/herroepingstermijnen/herroepingsrecht-bij-aankoop
- Online withdrawal function: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32023L2673
- Digital service guarantee: https://economie.fgov.be/nl/themas/consumentenbescherming/garantie-uw-rechten-als
- Belgian cookie rules: https://www.gegevensbeschermingsautoriteit.be/professioneel/thema-s/internet/cookies
- Belgian authority: https://www.gegevensbeschermingsautoriteit.be/
- Consumer mediation: https://consumentenombudsdienst.be/

This checklist is a release gate, not evidence that the underlying controls are already implemented. Do not make live changes to billing or data providers as part of this copy-only PR.

## Current-base reconciliation (7 December)
- Preserves the current production hero photo, vector arrows, responsive navigation disclosure, both domains and current browser security headers. New editorial colour layout uses a separate CSS class. The existing sitemap remains restricted to approved marketing routes.
- The previously operator-confirmed name, address and contact from #29 are copied into the private draft's central fields. Legal form, enterprise number, VAT status, phone, processing/retention and tax fields remain unresolved. No final legal approval is implied; the draft readiness flag remains false. No publication or production deployment is authorized by this rebase.
- Actual automatic product photo collection is blocked until source rights are reviewed; copy must not imply broad live importer coverage. Billing UI #88 is live; backend #42/#43 passed isolated synthetic-provider integration in #90 but are not released. The withdrawal intake remains a separate disabled draft #45.

## Draft visibility and verification
- The offline header check explicitly distinguishes the five approved indexable marketing routes from public legal drafts and withdrawal intake. For each existing draft/intake route it requires noindex, no-store and no-referrer on both production origins, including trailing slashes. Update this check deliberately if legal policies are later approved for indexing.
- Noindex is not access control. Do not expose private operator-review information in an unrestricted preview merely because it is non-indexed. A test-only preview must use synthetic operator details and both withdrawal feature flags must stay disabled; keep the actual confirmed details in the review branch.
- The expanded homepage now states that link suggestions are derived from readable URL text and that automatic retrieval from unreviewed shops remains paused. Do not advertise rights-gated imports as operational.
