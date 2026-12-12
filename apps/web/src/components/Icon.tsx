import type { SVGProps } from "react";

const paths = {
  "arrow-up-right": "M7 17 17 7M7 7h10v10",
  "arrow-right": "M4 12h15m-6-6 6 6-6 6",
  "arrow-left": "M20 12H5m6-6-6 6 6 6",
  menu: "M4 7h16M4 12h16M4 17h16",
  refresh: "M20 5v6h-6M4 19v-6h6M4 10a8 8 0 0 1 13.7-5.7L20 11M4 13l2.3 6.7A8 8 0 0 0 20 14",
  close: "m6 6 12 12M18 6 6 18",
  search: "M16.5 16.5 21 21M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  upload: "M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4",
  overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  wardrobe: "M12 5a2.5 2.5 0 1 1 2.5 2.5c-1.6 0-2.5 1-2.5 2.5l8.4 4.8a1.8 1.8 0 0 1-.9 3.2h-15a1.8 1.8 0 0 1-.9-3.2L12 10",
  palette: "M12 3a9 9 0 1 0 0 18h1.5a1.8 1.8 0 0 0 1.3-3.1 1.5 1.5 0 0 1 1.1-2.6H18a3 3 0 0 0 3-3c0-5.1-4-9.3-9-9.3ZM7 11h.01M10 7h.01M15 7h.01M18 11h.01",
  outfits: "m8 4 4 2 4-2 5 4-3 5-2-1v9H8v-9l-2 1-3-5 5-4Z",
  calendar: "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h2m4 0h2m-8 4h2m4 0h2",
  chart: "M4 3v17h17M8 16v-5m5 5V7m5 9V4",
  travel: "M5 8h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM9 8V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M8 8v13m8-13v13",
  shopping: "M4 8h16l1 13H3L4 8ZM8 9V6a4 4 0 0 1 8 0v3",
  profiles: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2",
  history: "M3 12a9 9 0 1 1 2.5 6.2M3 4v8h8m1-5v5l3 2",
  combinations: "m12 3 9 9-9 9-9-9 9-9ZM12 3v18M3 12h18",
  settings: "M10 3h4l.6 3a6 6 0 0 1 1.7 1l2.9-1 2 3.4-2.3 2a7 7 0 0 1 0 2l2.3 2-2 3.5-2.9-1a6 6 0 0 1-1.7 1l-.6 3h-4l-.6-3a6 6 0 0 1-1.7-1l-2.9 1-2-3.5 2.3-2a7 7 0 0 1 0-2l-2.3-2 2-3.4 2.9 1a6 6 0 0 1 1.7-1L10 3Zm5 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  lock: "M6 11h12v10H6zM9 11V7a3 3 0 1 1 6 0v4",
} as const;

export type IconName = keyof typeof paths;
export function Icon({name, className = "", ...props}: SVGProps<SVGSVGElement> & {name: IconName}) {
  return <svg {...props} className={("ui-icon " + className).trim()} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[name]}/></svg>;
}
