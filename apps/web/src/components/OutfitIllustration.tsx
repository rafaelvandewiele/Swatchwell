import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../lib/i18n";
import "./OutfitIllustration.css";
import { recolourShirtInset } from "./garment-tint";

export type Garment = 'upper' | 'shirt' | 'trousers';
export type GarmentSvgs = Partial<Record<Garment, string>>;

const GARMENT_ASSETS: Record<Garment, string> = {
  upper: '/garments/bovenstuk.svg.gz',
  shirt: '/garments/shirt.svg.gz',
  trousers: '/garments/broek.svg.gz',
};

async function loadVector(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Unable to load garment vector: ${path}`);
  const compressed = await response.arrayBuffer();
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

export function GarmentPreview({ garment, colour, vectors, shirtColour }: { garment: Garment; colour: string; vectors: GarmentSvgs; shirtColour?:string }) {
  const { t } = useI18n();
  const svg = vectors[garment];
  // Render each supplied vector as its own image document. This isolates its
  // viewBox and intrinsic dimensions from the other garment previews.
  const imageSource = useMemo(() => {
    const markup = svg
      ?.replace(
        /(<path d=")([\s\S]*)(m-?[\d.e+-]+-?[\d.e+-]+h[\d.e+-]+v[\d.e+-]+h-[\d.e+-]+z)(" fill="#fff")/,
        '$1$2$4',
      )
      .replace(/fill=(["'])#fff\1/gi, `fill="${colour}"`)
      .replace(/fill:\s*#fff/gi, `fill:${colour}`);
    const artwork = markup && garment==="upper" && shirtColour ? recolourShirtInset(markup,shirtColour) : markup;
    return artwork
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(artwork)}`
      : undefined;
  }, [svg, colour, garment, shirtColour]);

  return (
    <div className={`colour-combination-garment colour-combination-garment--${garment}`}>
      {imageSource ? (
        <div className="colour-combination-vector">
          <img src={imageSource} alt={t(garment === 'upper' ? 'Upper layer' : garment === 'shirt' ? 'Shirt' : 'Trousers')} />
        </div>
      ) : (
        <div className="colour-combination-vector-loading" style={{ backgroundColor: colour }} aria-hidden="true" />
      )}
    </div>
  );
}

// Both the public demo and the private colour studio use these exact supplied SVGs.
export function useGarmentVectors() {
  const [vectors, setVectors] = useState<GarmentSvgs>({});
  const [illustrationsLoading, setIllustrationsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void Promise.all((Object.entries(GARMENT_ASSETS) as [Garment, string][]).map(async ([garment, path]) => {
      try {
        const svg = await loadVector(path);
        if (active) setVectors((current) => ({ ...current, [garment]: svg }));
      } catch (error) {
        console.error(error);
      }
    })).then(() => { if (active) setIllustrationsLoading(false); });
    return () => { active = false; };
  }, []);

  return { vectors, illustrationsLoading };
}

type OutfitColours = Record<Garment, { hex: string }>;

export function LayeredOutfitIllustration({ colours, vectors, loading }: {
  colours: OutfitColours; vectors: GarmentSvgs; loading: boolean;
}) {
  const { t } = useI18n();
  if (!vectors.upper || !vectors.shirt || !vectors.trousers) {
    return <p className="complete-outfit-status" role="status">{t(loading ? 'Loading outfit illustration...' : 'Illustration unavailable. Your selected colours are shown below.')}</p>;
  }
  return <div className="complete-outfit-stage" aria-hidden="true">
    {(['trousers', 'upper', 'shirt'] as const).map(garment => <div key={garment} className={`complete-outfit-layer complete-outfit-layer--${garment}`}>
      <GarmentPreview garment={garment} colour={colours[garment].hex} vectors={vectors} shirtColour={garment==="upper"?colours.shirt.hex:undefined} />
    </div>)}
  </div>;
}
