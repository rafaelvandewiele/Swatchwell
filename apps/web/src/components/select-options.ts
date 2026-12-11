export type SelectOption = {value:string;label:string;disabled:boolean};
export function moveSelectIndex(options:readonly SelectOption[],index:number,direction:1|-1):number {
  for(let next=index+direction;next>=0&&next<options.length;next+=direction)if(!options[next].disabled)return next;
  if(options[index]&&!options[index].disabled)return index;
  return direction===1?options.findIndex(option=>!option.disabled):(() => {for(let i=options.length-1;i>=0;i--)if(!options[i].disabled)return i;return -1;})();
}
function folded(value:string){return value.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase();}
export function searchSelectIndex(options:readonly SelectOption[],query:string,from:number):number{
  if(!options.length||!query.trim())return -1;
  const chars=Array.from(folded(query));
  const cycling=chars.length>1&&chars.every(char=>char===chars[0]);
  const prefix=cycling?chars[0]:chars.join("");
  const start=chars.length===1||cycling?from+1:Math.max(0,from);
  for(let i=0;i<options.length;i++){const index=(start+i+options.length)%options.length;const option=options[index];if(!option.disabled&&folded(option.label).startsWith(prefix))return index;}
  return -1;
}
