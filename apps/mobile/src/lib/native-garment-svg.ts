import {isValidHex,normalizeHex} from '@swatchwell/color-engine';
import {
  NATIVE_GARMENT_COLOUR_TOKEN,NATIVE_GARMENT_NAMESPACE_TOKEN,NATIVE_GARMENT_TEMPLATES,
} from './native-garment-templates';

export type NativeGarmentRole=keyof typeof NATIVE_GARMENT_TEMPLATES;
export type NativeCombinationColours=Readonly<Record<NativeGarmentRole,Readonly<{hex:string}>>>;

function checkedNamespace(namespace:string):string {
  if(typeof namespace!=='string'||!/^[A-Za-z_][A-Za-z0-9_-]{0,95}$/.test(namespace)) {
    throw new Error('Garment SVG namespace must be a short XML-safe identifier.');
  }
  return namespace;
}

function garmentMarkup(role:NativeGarmentRole,hex:string,namespace:string):string {
  if(role!=='upper'&&role!=='shirt'&&role!=='trousers')throw new Error('Unknown garment SVG role.');
  if(typeof hex!=='string'||!isValidHex(hex))throw new Error('Garment SVG colour must be a valid HEX colour.');
  return NATIVE_GARMENT_TEMPLATES[role].innerXml
    .replaceAll(NATIVE_GARMENT_COLOUR_TOKEN,normalizeHex(hex))
    .replaceAll(NATIVE_GARMENT_NAMESPACE_TOKEN,namespace+'-'+role);
}

function svgDocument(viewBox:string,content:string):string {
  // The source's uncoloured paths are black details, including shapes that are
  // partly covered by later tinted paths. Keep the original paint order intact.
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"'
    +' width="100%" height="100%" viewBox="'+viewBox+'" preserveAspectRatio="xMidYMid meet" fill="#000000">\n'
    +content+'\n</svg>';
}

/** Local, trusted artwork only. No fetching, decompression, or arbitrary XML. */
export function renderNativeGarmentSvg(role:NativeGarmentRole,hex:string,namespace:string):string {
  return svgDocument('0 0 2000 2000',garmentMarkup(role,hex,checkedNamespace(namespace)));
}

/** Match ColorCombinations.css's 240:635 stage and calibrated layer placement. */
export function renderNativeCombinationSvg(colours:NativeCombinationColours,namespace:string):string {
  const prefix=checkedNamespace(namespace);
  const trousers=garmentMarkup('trousers',colours.trousers.hex,prefix);
  const upper=garmentMarkup('upper',colours.upper.hex,prefix).replace(
    '<path d="m582 1476-157-0.023c15-16 26-31 35-50 31-66 41-144 50-216l19 123c10 49 23 103 53 144" fill="'+normalizeHex(colours.upper.hex)+'"',
    '<path d="m582 1476-157-0.023c15-16 26-31 35-50 31-66 41-144 50-216l19 123c10 49 23 103 53 144" fill="'+normalizeHex(colours.shirt.hex)+'"',
  );
  const shirt=garmentMarkup('shirt',colours.shirt.hex,prefix);
  return svgDocument('0 0 240 635',
    '<defs>\n'
    +'<clipPath id="'+prefix+'-canvas" clipPathUnits="userSpaceOnUse"><rect x="0" y="0" width="240" height="635"/></clipPath>\n'
    +'<clipPath id="'+prefix+'-shirt-window" clipPathUnits="userSpaceOnUse">'
    +'<polygon points="102.6,9.8075 144.8,9.8075 149.2,21.0075 121.6,153.0075 101.6,21.0075"/>'
    +'</clipPath>\n</defs>\n'
    +'<g clip-path="url(#'+prefix+'-canvas)">\n'
    +'<g transform="translate(-80 245.11) scale(0.2)">\n'+trousers+'\n</g>\n'
    +'<g transform="translate(-80 -47.9425) scale(0.2)">\n'+upper+'\n</g>\n'
    // Clip in the root coordinate space before the shirt's source transform.
    // It must paint in front, through the blazer's lapel opening.
    +'<g clip-path="url(#'+prefix+'-shirt-window)">\n'
    +'<g transform="translate(-80 -66.9925) scale(0.2)">\n'+shirt+'\n</g>\n</g>\n</g>');
}
