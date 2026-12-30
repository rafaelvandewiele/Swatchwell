import { describe, expect, it } from "vitest";
import { ROUTES, DASHBOARD_PAGES, PUBLIC_PAGES, pageFromPath, isPublicPage, isAuthPage, isDashboardPage, readAuthLink, safeReturnPath, authHref, postAuthDestination } from "./routes";
describe("public site and legacy app routing",()=>{
  it("uses a public homepage with a separate dashboard and keeps all existing app links",()=>{
    expect(pageFromPath("/")).toBe("Home");
    expect(pageFromPath("/dashboard/")).toBe("Overview");
    for(const page of Object.keys(ROUTES) as (keyof typeof ROUTES)[]) expect(pageFromPath(ROUTES[page])).toBe(page);
    for(const page of DASHBOARD_PAGES) expect(isDashboardPage(page)).toBe(true);
    for(const page of PUBLIC_PAGES) expect(isPublicPage(page)).toBe(true);
    expect(isAuthPage(pageFromPath("/auth/callback"))).toBe(true);
    expect(pageFromPath("/account-deletion/confirm")).toBe("Confirm account deletion");
    expect(pageFromPath("/unknown")).toBe("Home");
  });
  it("restricts login destinations to known same-origin app paths",()=>{
    for(const page of DASHBOARD_PAGES) expect(safeReturnPath(ROUTES[page])).toBe(ROUTES[page]);
    for(const target of ["https://evil.example","//evil.example","/\\evil.example","/dashboard?next=https://evil.example","/account-deletion/confirm?token=secret","/auth/callback","/pricing","/login","/%2f%2fevil.example",null]) expect(safeReturnPath(target)).toBe("/dashboard");
    expect(authHref("Sign in","/weekly-planner")).toBe("/login?next=%2Fweekly-planner");
    expect(authHref("Create account","//evil.example")).toBe("/register");
  });
  it("keeps email links and recovery distinct from normal landing pages",()=>{
    const callback=(pathname:string,search="",hash="")=>readAuthLink({pathname,search,hash});
    expect(callback("/")).toEqual({callback:false,recovery:false,error:false,hasCode:false});
    expect(callback("/auth/callback","?code=x")).toEqual({callback:true,recovery:false,error:false,hasCode:true});
    expect(callback("/auth/callback","?code=x&type=recovery")).toEqual({callback:true,recovery:true,error:false,hasCode:true});
    expect(callback("/auth/callback","","#code=x&type=signup")).toEqual({callback:true,recovery:false,error:false,hasCode:true});
    expect(callback("/","#bad","#access_token=x&type=recovery").recovery).toBe(true);
    expect(callback("/auth/callback","?type=recovery").recovery).toBe(false);
    expect(callback("/auth/callback","","#error=access_denied").error).toBe(true);
    expect(callback("/pricing","?type=recovery&code=x").callback).toBe(false);
  });
  it("only sends a verified signed-in visitor to their safe destination, never interrupts recovery",()=>{
    expect(postAuthDestination("Sign in",false,false,false,"?next=/wardrobe")).toBeNull();
    expect(postAuthDestination("Sign in",true,false,false,"?next=/wardrobe")).toBe("/wardrobe");
    expect(postAuthDestination("Create account",true,false,false,"")).toBe("/dashboard");
    expect(postAuthDestination("Auth callback",true,false,false,"?next=/wardrobe")).toBe("/dashboard");
    expect(postAuthDestination("Auth callback",true,true,false,"")).toBeNull();
    expect(postAuthDestination("Auth callback",true,false,true,"")).toBeNull();
    expect(postAuthDestination("Home",true,false,false,"")).toBeNull();
    expect(postAuthDestination("Account",true,false,false,"")).toBeNull();
  });
});
