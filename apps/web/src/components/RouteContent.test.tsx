import { lazy, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe,expect,it } from "vitest";
import { RouteContent } from "./RouteContent";

const Pending=lazy(()=>new Promise<{default:ComponentType}>(()=>{}));

describe("route content loading boundary",()=>{
  it("renders a ready feature without an extra loading message",()=>{
    const html=renderToStaticMarkup(<RouteContent language="en"><p>Feature ready</p></RouteContent>);
    expect(html).toContain("Feature ready");
    expect(html).not.toContain("Loading this page");
  });
  it("uses a localized status while a feature chunk is unresolved",()=>{
    const html=renderToStaticMarkup(<RouteContent language="nl"><Pending/></RouteContent>);
    expect(html).toContain('role="status"');
    expect(html).toContain("Deze pagina wordt geladen");
  });
});
