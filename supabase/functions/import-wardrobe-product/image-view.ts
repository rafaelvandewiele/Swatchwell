// Best-effort photo classification using only retailer-supplied image evidence.
// No image recognition model, extra network requests, or paid dependency.
type PhotoDescription = { score: number; onBody: boolean };

function words(value: string) {
  return value.replace(/([a-z0-9])([A-Z])/g, "$1 $2").normalize("NFD")
    .replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function describe(value: string) {
  const text = words(value);
  // Remove explicit absence phrases before testing for a visible mannequin/model.
  // "Ghost mannequin" is the hollow, invisible-form product photography style.
  const absence = /\b(?:ghost ?mannequin|invisible (?:mannequin|model)|(?:no|without|off|sans|zonder|ohne|senza|sin) (?:a |an |any )?(?:visible )?(?:models?|modelos?|modello|modella|mannequins?|persons?|paspop|etalagepop|manichino|maniqui)|(?:model|mannequin|person) free|modelvrij|model ?less|mannequin ?less|off ?body|off ?figure|niet gedragen|non indossato|non porte(?:e|s|es)?)\b/g;
  const without = absence.test(text);
  absence.lastIndex = 0;
  const remainder = text.replace(absence, " ");
  // Published outfit captions can describe another garment without naming a
  // model. Deprioritize these styled views, not ordinary material combinations.
  // This is caption evidence of a non-isolated presentation, not person detection.
  const styling = /\b(?:gecombineerd met|gestyled met|styled with|paired with|combined with|associe(?:e|s|es)? a|combine(?:e|s|es)? avec|superpose(?:e|s|es)? a)(?: [a-z0-9]+){0,7} (?:jeans?|spijkerbroek(?:en)?|broek(?:en)?|broeken?|trui(?:en)?|t shirts?|shirts?|hemden?|overhemden?|sweaters?|hoodies?|trousers?|pants|sneakers?|schoenen|laarzen|boots?|rokken?|skirts?|pantalons?|pulls?|chemises?|chaussures?|bottes?|jupes?)\b/g;
  const styledOutfit = [...remainder.matchAll(styling)].some(match =>
    !/\b(?:niet|not|never|nooit|non|pas|sans etre) $/.test(remainder.slice(0, match.index)));
  const onBody = styledOutfit || /\b(?:models?|modelos?|modella|modelle|modelled|modeled|modeling|modelling|mannequins?|paspop|etalagepop|schaufensterpuppe|manichino|maniqui|on ?model|on ?body|on ?figure|half ?body|upper ?body|lower ?body|full ?body|body ?shot|worn by|worn with|worn over|wearing|on a person|on a human|sur mannequin|su manichino|gedragen door|gedragen met|gedragen over|op (?:een )?(?:model|paspop)|porte(?:e|s|es)? (?:par|sur|avec)|getragen von|lifestyle|editorial|lookbook|draagfoto)\b/.test(remainder);
  const isolated = without || /\b(?:flat ?lay|flat ?shot|flat|pack ?shot|still ?life|product ?shot|studio product|garment only|clothing only|produktfotografie|produktfotos|foto producto|producto aislado|foto prodotto|prodotto isolato|ghost|cut ?out|isolated|lay ?down|laid flat|product ?only|stand ?alone|hanger|hanging|folded|gevouwen|vrijstaand|platliggend|productfoto|freisteller|freigestellt|liegend|gefaltet|a plat|detoure|plie|steso|piegato)\b/.test(remainder);
  const folded = /\b(?:folded|gevouwen|gefaltet|plie|piegato)\b/.test(text);
  return { onBody, isolated, folded };
}

// Preserve existing hard exclusions for non-product and partial-detail assets.
// Photo labels are compared separately; ordinary garment names such as
// "Open Collar Shirt" and "front pocket" are not detail shots by themselves.
export function classifyPhoto(filename: string, sku: string | undefined, descriptions: readonly string[], primaryUniqlo = false, requireViewEvidence = false): PhotoDescription {
  const stem = filename.replace(/\.[a-z0-9]+$/i, "");
  const file = words(sku && stem.toLowerCase().startsWith(sku.toLowerCase()) ? stem.slice(sku.length) : stem);
  const has = (pattern: RegExp) => pattern.test(file);
  const hints = descriptions.slice(0, 8).map(value => value.slice(0, 400));
  // Exclude explicit underside/sole-only views, not ordinary shoe names
  // containing "sole" or "outsole" as a construction detail.
  const underside = /\b(?:(?:outsole|sole|underside|bottom) (?:only|view|shot|photo)|view of (?:the )?(?:outsole|sole|underside)|onderaanzicht|vue de la semelle|vista de la suela|sohlenansicht)\b/;
  if (underside.test(file) || hints.some(value => underside.test(words(value)))) {
    return { score: -100, onBody: false };
  }
  if (has(/\b(?:swatch|swatches|chip|placeholder|icon|banner|spinner|loading|size ?guide|thumbnail|thumb|detail|details|close ?up|macro|feature|features|zoom|preview|sample|colour ?tile|color ?tile|colour ?selector|color ?selector|lqip|blur|blurred|low ?res|low resolution|pixelated|cropped)\b/) ||
      (requireViewEvidence && has(/\b(?:sw|swch|swtch|colou?r|fabric|texture|material|pattern|tile|close|crop)\b/)) ||
      (sku && has(/\b(?:collar|cuff|fabric|texture|logo)\b/)) ||
      (!sku && /(?:^|[_-])(?:logo|swatch|collar|cuff|fabric|texture)(?:[_-]\d+)?$/i.test(stem)) ||
      hints.some(value => /\b(?:swatch(?:es)?|colour chip|color chip|colour selected|color selected|(?:select|choose) (?:a )?colou?r|colou?r (?:option|selector|tile)|fabric (?:sample|texture|detail)|material sample|brand logo|placeholder|lqip|close ?up|macro (?:photo|shot|view)|detail (?:photo|shot|view)|detailfoto|detail van het artikel|detailansicht|vue de detail|size (?:guide|chart))\b/.test(words(value)))) {
    return { score: -100, onBody: false };
  }
  const descriptionsOfPhoto = [file, ...hints].map(describe);
  // Conflicting labels fail conservatively: a visible-model indication wins
  // over a generic packshot label, except for explicit absence phrases above.
  const onBody = descriptionsOfPhoto.some(value => value.onBody);
  // Charles Tyrwhitt's exact-SKU gallery explicitly uses FULL_04 for
  // its studio full-garment shot, separate from MODEL_* and DETAIL_* views.
  // Limit this naming rule to the retailer's exact-article classifier.
  // A generic filename containing "full" is not model-free evidence.
  const tyrwhittFull = requireViewEvidence && !!sku && /^full(?: \d+)?$/.test(file);
  const isolated = !onBody && (primaryUniqlo || tyrwhittFull || descriptionsOfPhoto.some(value => value.isolated));
  const folded = descriptionsOfPhoto.some(value => value.folded);
  if (onBody && has(/\b(?:suit|tie|styled|lifestyle)\b/) && sku && has(/\bmodel\b/)) {
    return { score: -100, onBody: true };
  }
  const hintWords = hints.map(words);
  const rear = has(/\b(?:back|rear|side|profile|three quarter|3 4|achterkant|zijkant|ruckansicht|seitenansicht|dos)\b/) ||
    hintWords.some(value => /\b(?:back view|rear view|side view|side profile|view from (?:the )?(?:back|side)|achteraanzicht|zijaanzicht|achterkant|zijkant|ruckansicht|seitenansicht|vue (?:de dos|de cote|de profil)|presente(?:e|s|es)? de profil|vista (?:posteriore|laterale|trasera))\b/.test(value));
  const front = !rear && (has(/\b(?:front|face|frontal|voorkant|voorzijde|vorderansicht|fronte)\b/) ||
    hintWords.some(value => /\b(?:front view|front shot|front photo|frontal|front facing|view from (?:the )?front|vooraanzicht|voorkant|voorzijde|vue de face|vorderansicht|frontalansicht|vista frontale|vista frontal|vista de frente|vista anteriore)\b/.test(value) || /^(?:front|face|fronte)$/.test(value)));
  // A "front" label alone does not establish that the garment is unworn.
  // Prefer every explicitly standalone view over an unverified front.
  // Within standalone views, unfolded frontal and full views come first;
  // an unverified front still ranks above a labelled on-body photograph.
  // Charles Tyrwhitt colour tiles can share the exact article number and
  // have no explicit SWATCH suffix. A bare SKU or numbered opaque asset
  // is not sufficient product-view evidence for that retailer.
  const recognisedView = front || rear || isolated || onBody || has(/\b(?:product|still ?life|full ?length|full ?view|hero)\b/);
  if (requireViewEvidence && !recognisedView) return {score:-100,onBody:false};
  const viewScore = folded ? 8 : front ? 30 : rear ? 0 : 20;
  const score = onBody ? viewScore : isolated ? 200 + viewScore : 100 + viewScore;
  return { score, onBody };
}
