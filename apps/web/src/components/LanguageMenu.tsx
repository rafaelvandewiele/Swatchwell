import { useEffect,useId,useRef,useState } from "react";
import { useI18n,type Language } from "../lib/i18n";
import "./LanguageMenu.css";

const LANGUAGES:readonly {code:Language;label:string}[]=[
  {code:"en",label:"English"},{code:"nl",label:"Nederlands"},{code:"fr",label:"Français"},{code:"de",label:"Deutsch"},
];
export function LanguageMenu({onChange,placement="down",className=""}:{onChange:(language:Language)=>void;placement?:"up"|"down";className?:string}){
  const {language,t}=useI18n();
  const [open,setOpen]=useState(false);
  const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const id=useId();
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false);};
    document.addEventListener("pointerdown",outside);
    return ()=>document.removeEventListener("pointerdown",outside);
  },[open]);
  return <div className={`language-menu language-menu--${placement} ${className}`} data-keep-disclosure-open="" ref={root} onBlur={event=>{if(event.relatedTarget instanceof Node&&!event.currentTarget.contains(event.relatedTarget))setOpen(false);}} onKeyDown={event=>{if(event.key==="Escape"&&open){event.stopPropagation();setOpen(false);trigger.current?.focus();}}}>
    <button className="language-menu-trigger" type="button" ref={trigger} aria-expanded={open} aria-controls={id} aria-label={t("Preferred language")+": "+(LANGUAGES.find(item=>item.code===language)?.label??language)} onClick={()=>setOpen(value=>!value)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></svg><span>{language.toUpperCase()}</span><svg className="language-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
    </button>
    <div className="language-menu-panel" id={id} hidden={!open} role="group" aria-label={t("Preferred language")}>
      {LANGUAGES.map(item=><button type="button" key={item.code} lang={item.code} aria-pressed={language===item.code} onClick={()=>{onChange(item.code);setOpen(false);trigger.current?.focus();}}><span>{item.label}</span><span className="language-code">{item.code.toUpperCase()}</span>{language===item.code&&<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m3 8 3 3 7-7"/></svg>}</button>)}
    </div>
  </div>;
}
