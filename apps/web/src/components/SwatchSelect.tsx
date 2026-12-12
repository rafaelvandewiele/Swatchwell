import { Children, isValidElement, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { moveSelectIndex, searchSelectIndex, type SelectOption } from "./select-options";
import "./SwatchControls.css";

type OptionProps = { value?: string | number; disabled?: boolean; children?: ReactNode };
type Props = {
  value: string | number;
  onValueChange: (value: string) => void | Promise<void>;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
};
type Position = { left: number; width: number; top?: number; bottom?: number; maxHeight: number };
function optionText(node: ReactNode): string {
  return Children.toArray(node).map(child => typeof child === "string" || typeof child === "number" ? String(child) : isValidElement<{children?: ReactNode}>(child) ? optionText(child.props.children) : "").join("");
}
function readOptions(children: ReactNode): SelectOption[] {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement<OptionProps>(child) || child.type !== "option") return [];
    const label = optionText(child.props.children);
    return [{ value: String(child.props.value ?? label), label, disabled: !!child.props.disabled }];
  });
}

/** Controlled select-only combobox. The actual list is rendered in a portal
 * so modal scroll containers and OS-native menus cannot clip or restyle it.
 * Options are text-only, never HTML. Retains keyboard and screen-reader access. */
export function SwatchSelect({value, onValueChange, children, disabled=false, className="", "aria-label": ariaLabel, "aria-labelledby": labelledBy}: Props) {
  const options = readOptions(children);
  const selectedIndex = options.findIndex(option => option.value === String(value));
  const selected = options[selectedIndex];
  const firstEnabled = options.findIndex(option => !option.disabled);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState<Position|null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const typing = useRef({text:"",at:0});
  const listId = useId();
  const visible = open && !disabled && firstEnabled !== -1 && !!position;
  const activeIndex = options[active] && !options[active].disabled ? active : firstEnabled;

  const close = useCallback(() => { setOpen(false); typing.current={text:"",at:0}; }, []);
  const measure = useCallback(() => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return false;
    const viewport = window.visualViewport;
    const viewHeight = viewport?.height ?? window.innerHeight;
    const viewTop = viewport?.offsetTop ?? 0;
    const viewWidth = viewport?.width ?? window.innerWidth;
    const viewLeft = viewport?.offsetLeft ?? 0;
    if (rect.bottom <= viewTop || rect.top >= viewTop+viewHeight) {close();return false;}
    const below = viewTop + viewHeight - rect.bottom - 12;
    const above = rect.top - viewTop - 12;
    const upward = below < 220 && above > below;
    const width = Math.min(Math.max(0, viewWidth-16), Math.max(rect.width, 180));
    const left = Math.max(viewLeft+8, Math.min(rect.left, viewLeft+viewWidth-width-8));
    const next: Position = {left,width,maxHeight:Math.max(32, Math.min(320, upward?above:below)), ...(upward?{bottom:window.innerHeight-rect.top+5}:{top:rect.bottom+5})};
    setPosition(previous => previous && previous.left===next.left && previous.width===next.width && previous.maxHeight===next.maxHeight && previous.top===next.top && previous.bottom===next.bottom ? previous : next);
    return true;
  },[close]);
  function show(index=selectedIndex) {
    if (disabled || firstEnabled===-1) return;
    setActive(index>=0&&!options[index]?.disabled?index:firstEnabled);
    if (measure()) setOpen(true);
  }
  function choose(index: number) {
    const option=options[index];
    if (disabled || !option || option.disabled) return;
    close();
    if (option.value!==String(value)) void onValueChange(option.value);
    trigger.current?.focus({preventScroll:true});
  }
  useEffect(()=>{
    if (!visible) return;
    const outside=(event:PointerEvent)=>{
      if(event.target instanceof Node && !trigger.current?.contains(event.target) && !menu.current?.contains(event.target)) close();
    };
    const update=()=>measure();
    const blur=()=>close();
    document.addEventListener("pointerdown",outside,true);
    window.addEventListener("resize",update);
    window.addEventListener("scroll",update,true);
    window.addEventListener("blur",blur);
    window.visualViewport?.addEventListener("resize",update);
    window.visualViewport?.addEventListener("scroll",update);
    return ()=>{
      document.removeEventListener("pointerdown",outside,true);
      window.removeEventListener("resize",update);
      window.removeEventListener("scroll",update,true);
      window.removeEventListener("blur",blur);
      window.visualViewport?.removeEventListener("resize",update);
      window.visualViewport?.removeEventListener("scroll",update);
    };
  },[visible,measure,close]);
  useEffect(()=>{
    if (!visible) return;
    const list=menu.current;
    const item=list?.children[activeIndex] as HTMLElement|undefined;
    if(!list||!item) return;
    const top=item.offsetTop, bottom=top+item.offsetHeight;
    if(top<list.scrollTop) list.scrollTop=top;
    else if(bottom>list.scrollTop+list.clientHeight) list.scrollTop=bottom-list.clientHeight;
  },[visible,activeIndex]);
  // A disabled control must not reopen when an asynchronous save finishes.
  if(disabled&&open) setOpen(false);

  function keyDown(event:KeyboardEvent<HTMLButtonElement>) {
    if(disabled || firstEnabled===-1) return;
    const key=event.key;
    if(key==="Escape" && visible){event.preventDefault();event.stopPropagation();close();return;}
    if(key==="Tab"){close();return;}
    if(key==="Enter" || key===" " && (!visible || !typing.current.text || Date.now()-typing.current.at>=700)){
      event.preventDefault();
      if(visible) choose(activeIndex); else show();
      return;
    }
    if(["ArrowDown","ArrowUp","Home","End"].includes(key)){
      event.preventDefault();
      const direction=key==="ArrowUp"||key==="End"?-1:1;
      const origin=key==="Home"?-1:key==="End"?options.length:visible?activeIndex:selectedIndex;
      const next=moveSelectIndex(options,origin,direction);
      if(visible)setActive(next);else show(next);
      return;
    }
    if(key.length===1 && !event.altKey && !event.ctrlKey && !event.metaKey){
      event.preventDefault();
      const now=Date.now();
      const prefix=now-typing.current.at<700?typing.current.text+key:key;
      typing.current={text:prefix,at:now};
      const next=searchSelectIndex(options,prefix,visible?activeIndex:selectedIndex);
      if(next!==-1){if(visible)setActive(next);else show(next);}
    }
  }
  return <>
    <button ref={trigger} id={listId+"-trigger"} type="button" className={("swatch-select "+className).trim()}
      role="combobox" aria-label={ariaLabel} aria-labelledby={labelledBy} aria-haspopup="listbox"
      aria-expanded={visible} aria-controls={visible?listId:undefined}
      aria-activedescendant={visible&&activeIndex>=0?listId+"-"+activeIndex:undefined}
      disabled={disabled||firstEnabled===-1} onClick={()=>visible?close():show()} onKeyDown={keyDown}
      onBlur={event=>{if(event.relatedTarget instanceof Node && !menu.current?.contains(event.relatedTarget))close();}}>
      <span className="swatch-select-label">{selected?.label??""}</span>
      <svg className="swatch-select-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
    {visible&&position&&createPortal(<div ref={menu} className="swatch-select-list" role="listbox" id={listId} aria-label={ariaLabel} aria-labelledby={labelledBy??(!ariaLabel?listId+"-trigger":undefined)} style={position}>
      {options.map((option,index)=><div key={index+":"+option.value} id={listId+"-"+index} role="option"
        aria-selected={index===selectedIndex} aria-disabled={option.disabled||undefined} data-active={index===activeIndex}
        className="swatch-select-option" onPointerDown={event=>{if(event.pointerType==="mouse")event.preventDefault();}}
        onPointerMove={event=>{if(event.pointerType==="mouse"&&!option.disabled)setActive(index);}} onClick={()=>choose(index)}>
        <span>{option.label}</span>{index===selectedIndex&&<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8 3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>}
      </div>)}
    </div>,document.body)}
  </>;
}
