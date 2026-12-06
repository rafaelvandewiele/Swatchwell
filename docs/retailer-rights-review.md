# Retailer content rights and visual analysis — release checklist

**Status, 6 December 2026: no retailer usage grants verified.** A supported-domain list is a technical security control, not a licence. The importer denies all unreviewed sources and manual entry is available. Do not reactivate it based solely on a user's request, retailer product availability, an affiliate programme, a publicly accessible API, a permissive robots.txt, or the absence of a machine-readable opt-out.

## Operator review before each permission is entered

Keep the actual permission evidence in a private operator record; only a non-sensitive reference belongs in the code. Review and record:

- Rights holder/licensor and their authority, exact approved product/API/CDN URLs, territory, commercial usage and duration; renewal and revocation contacts.
- Permission for automated requests and extraction/storage of limited product facts, including terms, applicable database rights, robots instructions, rate limits and rights reservations.
- Separate permission for copying product photos, serving those bytes to a Swatchwell user, storing them in their private cloud wardrobe, showing them there and creating any necessary renditions; attribution and removal conditions.
- Separate permission for any visual quality assurance, test fixtures or local automated image analysis. Do not assume that a photo display licence permits AI training, QA copies or data mining.
- Where identifiable people appear, assess applicable GDPR lawful basis, purpose limitation, data minimisation, transparency, portrait rights, storage/processor locations and retention. Avoid photos of people whenever an authorised garment-only photo is available. Do not identify people, infer protected characteristics, build biometric templates or train models on retailer images.
- Check every redirect, API and CDN URL against both technical and rights scope. The current grant format is exact-URL and purpose-specific, with expiry. A broad agreement needs an explicit reviewed implementation, not a wildcard exception.
- Document deletion/withdrawal and complaint handling, notify affected users about availability changes, and review whether advertised or paid features need updates/remedies under applicable consumer rules. Do not present this checklist as legal certification.

## Prior usage and data handling

Past photo audits included encoded contact sheets in CI logs, and prior imports may have copied images into private wardrobes. Identify affected runs and review retention/removal of image-bearing logs and backups. Inventory provenance and rights of existing wardrobe photos without exposing customer content unnecessarily; obtain operator approval and an appropriate process before removing individual customer files. Do not indiscriminately delete wardrobe data. Do not use any existing copied image as a training or visual QA fixture without separate approval. Maintain a rights complaint/removal contact and document handling of requests.

## Vision release gate

1. Use synthetic, self-created or explicitly licensed fixtures only. Preserve licence/provenance records and avoid people when possible.
2. Review a proposed local inference library and model weights, model provenance and licence conditions. A software licence alone does not authorise the source photos. No new paid API, remote inference, uploads, training or persistent image dataset by default.
3. Prove image-level garment/model/mannequin/view classification on lawfully obtained diverse fixtures before claiming correctness. Composition checks are not person detection. Treat uncertain results as uncertain; never invent image rights or guarantee model-free output.
4. Require the separately reviewed analysis permission and processing assessment before production visual inference. Keep inputs in memory where feasible and retain only necessary results; never log raw pixels or base64. Existing private photo persistence requires its own permission.
5. Run deterministic tests for denial, expiry, revocation, redirects, separate purposes, malformed responses, uncertainty and exact colour variant. Only re-enable live QA for expressly approved assets. Re-check the GDPR, EU AI Act and relevant copyright/terms obligations with qualified advice before launch.

Legal sources (not a legal opinion): Directive 2001/29/EC arts. 2, 5; Directive (EU) 2019/790 art. 4 and recital 18; Regulation (EU) 2016/679 arts. 5, 6, 25; Regulation (EU) 2024/1689 (AI Act); Belgian FPS Economy guidance. Links and reviewed retailer terms are in [wardrobe-product-import.md](wardrobe-product-import.md).
