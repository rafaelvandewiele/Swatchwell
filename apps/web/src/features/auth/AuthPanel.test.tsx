import { describe,expect,it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "../../lib/i18n";
import AuthPanel,{type AuthMode} from "./AuthPanel";
import type { AuthCallbackFeedback } from "../../lib/auth-callback";
const render=(mode:AuthMode,accountId:string|null=null,returnPath="/weekly-planner",callbackFeedback?:AuthCallbackFeedback)=>renderToStaticMarkup(createElement(I18nProvider,{children:createElement(AuthPanel,{mode,accountId,returnPath,onLanguage:()=>{},callbackFeedback})}));
describe("dedicated authentication pages",()=>{
  it("uses a full-page login and retains the internal return route",()=>{
    const html=render("login");
    expect(html).toContain('class="site-shell auth-page"');
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain('aria-modal');
    expect(html).toContain("Welcome back");
    expect(html).toContain("<h2>Your style, all in one place.</h2>");
    expect(html).toContain('src="/logo.png"');
    expect(html).not.toContain('src="/logo-full.svg"');
    expect(html).toContain("Swatchwell — Tomorrow&#x27;s outfit starts today.");
    expect(html).toContain('class="brand-lockup-slogan"');
    expect(html).toContain('autoComplete="current-password"');
    expect(html).toContain('href="/register?next=%2Fweekly-planner"');
    expect(html).toContain('href="/forgot-password?next=%2Fweekly-planner"');
  });
  it("renders registration and password reset as independent pages",()=>{
    const register=render("register"),forgot=render("forgot");
    expect(register).toContain("Create your account");
    expect(register).toContain("First name");
    expect(register).toContain("Surname");
    expect(register).toContain('autoComplete="new-password"');
    expect(forgot).toContain("Reset your password");
    expect(forgot).toContain("Send reset link");
    expect(forgot).not.toContain('type="password"');
  });
  it("does not present a password-update form for an invalid callback",()=>{
    const html=render("callback");
    expect(html).toContain("This email link is invalid or has expired. Sign in, or request a new password reset link if needed.");
    expect(html).toContain('class="auth-error" role="alert"');
    expect(html).not.toContain('type="password"');
    expect(html).toContain('href="/forgot-password"');
  });
  it("shows a neutral status while a valid callback is being completed",()=>{
    const html=render("callback",null,"/weekly-planner","pending");
    expect(html).toContain("Checking your email confirmation…");
    expect(html).toContain('class="auth-message" role="status"');
    expect(html).not.toContain('role="alert"');
  });
  it("renders the new password form only for the explicit recovery mode",()=>{
    const html=render("update","account");
    expect(html).toContain("Choose a new password");
    expect(html).toContain('autoComplete="new-password"');
    expect(html).not.toContain('type="email"');
    expect(html).not.toContain('href="/register?');
  });
  it("keeps account settings and sign-out available on a separate account page",()=>{
    const html=render("account","account");
    expect(html).toContain("Your account");
    expect(html).toContain('href="/settings"');
    expect(html).toContain("Sign out");
  });
});
