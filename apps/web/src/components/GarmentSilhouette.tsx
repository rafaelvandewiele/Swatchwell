/** Category-specific decorative fallback, never a substitute for an uploaded product photo. */
export function GarmentSilhouette({category,color}:{category:string;color:string}) {
  const shape = (() => {
    switch(category) {
      case "Trousers": return {outline:"M36 13h68l7 124H78L70 61l-8 76H29L36 13Z",detail:"M36 25h68M70 25v36M47 29l-7 12M93 29l7 12M49 66l-5 67M91 66l5 67"};
      case "Outerwear": return {outline:"M48 13l22 10 22-10 26 15 16 103-23 4-10-73v75H39V62l-10 73-23-4L22 28Z",detail:"M48 13l-6 28 11 8-7 11 24 48 24-48-7-11 11-8-6-28M70 108v29M47 99h13M80 99h13"};
      case "Shirts": return {outline:"M48 13l22 9 22-9 24 12 18 105-23 4-12-72v75H41V62l-12 72-23-4L24 25Z",detail:"M48 13l-8 20 21 17 9-28 9 28 21-17-8-20M70 50v87M79 59h14v19H79"};
      case "Polo shirts": return {outline:"M48 13l22 9 22-9 25 12 19 41-24 12-10-20v79H38V58L28 78 4 66l19-41Z",detail:"M48 13l-8 20 21 17 9-28 9 28 21-17-8-20M70 50v21M38 124h64"};
      case "Sweaters": case "Knitwear": return {outline:"M49 13q21 13 42 0l26 14 17 103-24 6-10-72v73H40V64l-10 72-24-6L23 27Z",detail:"M49 13q3 21 21 21t21-21M41 124h58M9 118l23 6M108 124l23-6"};
      case "Shoes": return {outline:"M14 78q15-9 27-29l14 1 11 21 36 10q22 6 24 23l-2 14H12q-10-6-8-18Z",detail:"M8 105h118M45 61l17 4M39 69l17 5M33 78l17 4"};
      case "Accessories": return {outline:"M47 40h46l14 89H33L47 40Z",detail:"M54 43V31a16 16 0 0 1 32 0v12M44 117h52"};
      default: return {outline:"M48 13q22 13 44 0l25 12 19 41-24 12-10-20v79H38V58L28 78 4 66l19-41Z",detail:"M48 13q3 21 22 21t22-21M38 124h64"};
    }
  })();
  return <svg className="garment-silhouette" viewBox="0 0 140 150" fill="none" aria-hidden="true" focusable="false">
    <path d={shape.outline} fill={color} stroke="#3b3832" strokeOpacity=".36" strokeWidth="1.25" strokeLinejoin="round"/>
    <path d={shape.detail} stroke="#3b3832" strokeOpacity=".35" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}
