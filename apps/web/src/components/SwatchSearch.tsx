import { useRef, type KeyboardEvent } from "react";
import { Icon } from "./Icon";
import "./SwatchControls.css";

type Props = {
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  clearLabel: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
};

/** A controlled, local search field with real input semantics and branded
 * actions. Enter filters rather than accidentally submitting a parent form. */
export function SwatchSearch({value,onValueChange,label,clearLabel,placeholder,disabled=false,className=""}: Props) {
  const inputRef=useRef<HTMLInputElement>(null);

  function clear(){
    if(disabled||!value)return;
    onValueChange("");
    inputRef.current?.focus({preventScroll:true});
  }
  function onKeyDown(event:KeyboardEvent<HTMLInputElement>){
    if(event.nativeEvent.isComposing||event.keyCode===229)return;
    if(event.key==="Enter")event.preventDefault();
    if(event.key==="Escape"&&value&&!disabled){
      event.preventDefault();
      event.stopPropagation();
      clear();
    }
  }

  return <div className={("swatch-search "+className).trim()} data-disabled={disabled}>
    <Icon name="search" className="swatch-search-icon"/>
    <input ref={inputRef} type="search" aria-label={label} placeholder={placeholder}
      value={value} disabled={disabled} autoComplete="off" autoCorrect="off"
      autoCapitalize="none" spellCheck={false} enterKeyHint="search"
      onChange={event=>onValueChange(event.target.value)} onKeyDown={onKeyDown}/>
    {value!==""&&<button type="button" className="swatch-search-clear"
      aria-label={clearLabel} title={clearLabel} disabled={disabled} onClick={clear}>
      <Icon name="close"/>
    </button>}
  </div>;
}
