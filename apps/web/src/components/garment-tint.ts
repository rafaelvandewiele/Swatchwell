// Separate lower opening in the supplied blazer vector: this is visible shirt.
const SHIRT_INSET = 'm582 1476-157-0.023c15-16 26-31 35-50 31-66 41-144 50-216l19 123c10 49 23 103 53 144';
export function recolourShirtInset(markup:string, shirtColour:string) {
  if(!/^#[0-9a-f]{6}$/i.test(shirtColour))return markup;
  const start='<path d="'+SHIRT_INSET+'" fill="';
  const at=markup.indexOf(start);
  if(at<0)return markup;
  const fillStart=at+start.length;
  const end=markup.indexOf('"',fillStart);
  if(end<0||!/^#[0-9a-f]{6}$/i.test(markup.slice(fillStart,end)))return markup;
  return markup.slice(0,fillStart)+shirtColour+markup.slice(end);
}
