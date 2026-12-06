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


## Practical route to authorised feeds (6 December 2026)

- Charles Tyrwhitt's [official EU partnership page](https://www.charlestyrwhitt.com/eu/en_IE/affiliate-programme-new/affiliate-programme.html) lists Belgium, a product feed and approval before participation. This is a credible contact route, not a licence for Swatchwell. Ask the operator to obtain explicit approval for private wardrobe storage, display, retention after a product disappears and optional local image analysis.
- [Scotch & Soda's partner page](https://www.scotchandsoda.com/de-de/pages/affiliates) advertises a regularly updated data feed for accepted partners. Confirm the applicable EU territory, permitted app surfaces and rights separately.
- [Awin's image-use guidance](https://success.awin.com/s/article/Can-I-use-any-images-from-the-advertiser-s-website?language=en_US) limits ordinary partner permissions to approved platform materials and advises seeking additional consent for other website imagery. Neither an account nor an accepted affiliate application automatically grants perpetual private-cloud storage or analysis rights. No accounts, agreements, paid services or outbound messages have been created.
- The [CJEU C-433/20 judgment](https://curia.europa.eu/jcms/jcms/p1_3690148/en/) recognises private copying in cloud storage under conditions; the [Belgian FPS Economy guidance](https://economie.fgov.be/en/themes/intellectual-property/intellectual-property-rights/copyright-and-related-rights/copyright/use-protected-works/private-copying-and) limits private copying to natural persons acting privately. Do not infer either that all private cloud copies are unlawful or that a commercial automated importer is automatically covered. Obtain an assessment of this particular user-directed workflow.

### Model candidate, not approved for deployment

[Google MediaPipe Object Detector](https://developers.google.com/edge/mediapipe/solutions/vision/object_detector), EfficientDet-Lite0, is an on-device candidate. The published documentation identifies COCO training and 80 classes, including person. The [community model card](https://huggingface.co/litert-community/MediaPipe-ObjectDetector-EfficientDet-Lite0) lists Apache-2.0 and upstream provenance, but that is not an independent verification of all training-source rights or suitability for garments. A COCO person detector is not a mannequin/front-view detector; cropped bodies, mannequins, logos and rear views can be missed. Do not download or integrate weights until the exact upstream licence, provenance, dependencies, processing basis and authorised evaluation fixtures have been reviewed. Do not describe a negative detection as proof that an image is model-free.

### Availability and existing customers

The public site and wardrobe editor must state that automatic import is currently paused. Preserve manual links and authorised uploads. The importer is not currently listed among the Premium-only features, but that alone does not determine contractual obligations to existing customers. Review the actual advertised terms when users purchased and communicate material changes, remedies and termination rights where applicable. See [FPS Economy digital-service guarantees](https://economie.fgov.be/en/themes/consumer-protection/guarantee/guarantee-rules-digital) and [Directive (EU) 2019/770, Article 19](https://eur-lex.europa.eu/legal-content/en/ALL/?uri=CELEX%3A32019L0770). Do not alter live billing or promise a refund automatically. The live legal pages still contain draft placeholders; operator review and the pending legal/withdrawal work are separate release blockers.

### Local user-selected photos

The web editor offers an explicit, local composition and resolution check on manually selected files. It does not process a retailer-imported photo automatically, upload pixels for the check or change original image bytes. It is advisory, not person/garment/view detection. Mobile displays selected image dimensions and avoids requesting cropping or reduced quality; platform pickers can still transform an asset. Setting exif:false avoids returning EXIF as a separate picker result; it is not a guarantee of metadata removal from uploaded bytes. Warn users not to include sensitive metadata or identifiable people where they lack rights. Existing storage/retention and legal-page reviews remain open.
