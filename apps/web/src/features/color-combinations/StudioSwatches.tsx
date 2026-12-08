import type { CSSProperties } from "react";
import { useI18n } from "../../lib/i18n";
import type { GarmentColour } from "./color-combinations";
import "./StudioSwatches.css";

export function StudioSwatches({label, options, selected, onSelect, showName=false}: {
  label:string; options:GarmentColour[]; selected:GarmentColour; onSelect:(hex:string)=>void; showName?:boolean;
}) {
  const {t}=useI18n();
  return <div className="studio-choice">
    <div className="studio-choice-heading"><strong>{label}</strong>{showName&&<span>{t(selected.name)} · {selected.hex}</span>}</div>
    <div className="studio-swatches" role="group" aria-label={label}>{options.map(colour=>
      <button key={colour.hex} type="button" className="studio-swatch" title={t(colour.name)} aria-label={t(colour.name)} aria-pressed={selected.hex===colour.hex} style={{"--studio-colour":colour.hex} as CSSProperties} onClick={()=>onSelect(colour.hex)}/>
    )}</div>
  </div>;
}
