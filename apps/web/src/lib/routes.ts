// Use relative routes: public site and application share either approved production
// origin. Authentication callbacks and billing returns must preserve the initiating origin.
export const ROUTES = {
  "Home": "/",
  "Product": "/product",
  "Solutions": "/solutions",
  "Resources": "/resources",
  "Pricing": "/pricing",
  "Sign in": "/login",
  "Create account": "/register",
  "Forgot password": "/forgot-password",
  "Auth callback": "/auth/callback",
  "Account": "/account",
  "Overview": "/dashboard",
  "My wardrobe": "/wardrobe",
  "Color analysis": "/color-analysis",
  "Outfits": "/outfits",
  "Weekly planner": "/weekly-planner",
  "Wardrobe insights": "/wardrobe-insights",
  "Travel capsule": "/travel-capsule",
  "Shopping check": "/shopping-check",
  "Style profiles": "/style-profiles",
  "Outfit history": "/outfit-history",
  "Colour combinations": "/colour-combinations",
  "Settings": "/settings",
  "Privacy policy": "/privacy",
  "Terms and conditions": "/terms",
  "Cookie policy": "/cookies",
  "Subscription policy": "/subscription-policy",
  "Acceptable use policy": "/acceptable-use",
  "Legal notice": "/legal-notice",
  "Withdraw contract": "/withdraw",
  "Confirm account deletion": "/account-deletion/confirm",
} as const;
export type Page = keyof typeof ROUTES;
export const PUBLIC_PAGES = ["Home","Product","Solutions","Resources","Pricing","Privacy policy","Terms and conditions","Cookie policy","Subscription policy","Acceptable use policy","Legal notice","Withdraw contract"] as const;
export type PublicPage = typeof PUBLIC_PAGES[number];
export const AUTH_PAGES = ["Sign in","Create account","Forgot password","Auth callback","Account"] as const;
export type AuthPage = typeof AUTH_PAGES[number];
export const DASHBOARD_PAGES = ["Overview","My wardrobe","Color analysis","Outfits","Weekly planner","Wardrobe insights","Travel capsule","Shopping check","Style profiles","Outfit history","Colour combinations","Settings"] as const;
export type DashboardPage = typeof DASHBOARD_PAGES[number];

export function isPublicPage(page: Page): page is PublicPage {
  return (PUBLIC_PAGES as readonly Page[]).includes(page);
}
export function isAuthPage(page: Page): page is AuthPage {
  return (AUTH_PAGES as readonly Page[]).includes(page);
}
export function isDashboardPage(page: Page): page is DashboardPage {
  return (DASHBOARD_PAGES as readonly Page[]).includes(page);
}
export function pageFromPath(pathname: string): Page {
  const path = pathname.replace(/\/+$/, "") || "/";
  return (Object.keys(ROUTES) as Page[]).find(page => ROUTES[page] === path) ?? "Home";
}
export interface AuthLinkInfo { callback: boolean; recovery: boolean; error: boolean; hasCode: boolean; }
export function readAuthLink(location: {pathname:string;search:string;hash:string}): AuthLinkInfo {
  const query = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.replace(/^#/, ""));
  const has = (key: string) => query.has(key) || fragment.has(key);
  const hasCode = has("code");
  const error = has("error") || has("error_code") || has("error_description");
  const type = query.get("type") ?? fragment.get("type");
  const credential = hasCode || has("access_token") || has("token_hash");
  const path = pageFromPath(location.pathname);
  // Retain compatibility with older email links pointing to the root.
  const callback = path === "Auth callback" ||
    (path === "Home" && (credential || error || type === "recovery"));
  return {callback,recovery:callback && type === "recovery" && credential,error:callback && error,hasCode:callback && hasCode};
}
/** A return destination is a literal internal application route, never an
 * arbitrary URL, query string, account-deletion link, or auth endpoint. */
export function safeReturnPath(value: string | null | undefined): string {
  return DASHBOARD_PAGES.some(page => ROUTES[page] === value) ? value! : ROUTES.Overview;
}
export function returnPathFromSearch(search: string): string {
  return safeReturnPath(new URLSearchParams(search).get("next"));
}
export function authHref(page: "Sign in" | "Create account" | "Forgot password", returnPath?: string): string {
  const next = safeReturnPath(returnPath);
  return ROUTES[page] + (next === ROUTES.Overview ? "" : "?next=" + encodeURIComponent(next));
}
export function postAuthDestination(page: Page, authenticated: boolean, recovery: boolean, callbackError: boolean, search: string): string | null {
  if (!authenticated || recovery || (page === "Auth callback" && callbackError)) return null;
  if (page === "Auth callback") return ROUTES.Overview;
  if (page === "Sign in" || page === "Create account" || page === "Forgot password") return returnPathFromSearch(search);
  return null;
}
