import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

/** A navigation disclosure, not an ARIA application menu: links and buttons retain native keyboard behavior. */
export function NavigationDisclosure({label, children, className = ""}: {label: string; children: ReactNode; className?: string}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    }
    const desktop = window.matchMedia("(min-width: 821px)");
    const resize = (event: MediaQueryListEvent) => { if (event.matches) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    desktop.addEventListener("change", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      desktop.removeEventListener("change", resize);
    };
  }, [open]);

  return <div ref={root} className={("navigation-disclosure " + className).trim()} onBlur={event => {
    if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button ref={trigger} className="disclosure-trigger" type="button" aria-label={label} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}>
      <Icon name={open ? "close" : "menu"}/>
    </button>
    <div id={panelId} className="disclosure-panel" hidden={!open} onClick={event => {
      if (event.target instanceof Element && event.target.closest("a,button") && !event.target.closest("[data-keep-disclosure-open]")) {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>{children}</div>
  </div>;
}
