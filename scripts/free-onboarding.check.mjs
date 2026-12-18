import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const web = 'http://127.0.0.1:4173';
const api = 'http://127.0.0.1:54321';
const mailbox = 'http://127.0.0.1:54324';
const { chromium } = createRequire(process.env.SWATCHWELL_BROWSER_RUNTIME)('playwright');
const vite = resolve(createRequire(resolve('apps/web/package.json')).resolve('vite/package.json'), '../bin/vite.js');
const server = spawn(process.execPath, [vite, 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
  cwd: resolve('apps/web'), stdio: 'ignore',
});
let browser;
let stage = 'starting local preview';
async function until(read) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const value = await read();
    if (value) return value;
    await delay(200);
  }
  throw Error('deadline reached');
}
async function verificationLink(email) {
  const target = new URL('/view/latest.html', mailbox);
  target.searchParams.set('query', 'to:' + email);
  return until(async () => {
    const reply = await fetch(target, {redirect:'error'});
    if (reply.status === 404) return null;
    assert.equal(reply.status, 200);
    const html = await reply.text();
    const links = [...html.matchAll(/href=["']([^"']+)["']/gi)].map(match => match[1].replaceAll('&amp;', '&'));
    const link = links.map(value => new URL(value, mailbox)).find(url => url.origin === api && url.pathname === '/auth/v1/verify');
    assert.ok(link && link.searchParams.get('type') === 'signup');
    return link.href;
  });
}
try {
  await until(async () => {
    if (server.exitCode !== null) throw Error('preview exited');
    try { return (await fetch(web)).ok; } catch { return false; }
  });
  browser = await chromium.launch({headless:true});
  const context = await browser.newContext({locale:'en-GB', serviceWorkers:'block'});
  await context.route('**/*', route => {
    const origin = new URL(route.request().url()).origin;
    return [web, api].includes(origin) ? route.continue() : route.abort();
  });
  await context.addInitScript(() => localStorage.setItem('swatchwell-language-preference','en'));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.name));
  page.setDefaultTimeout(20000);
  const piece = 'Onboarding Oxford shirt';
  const accounts = Array.from({length:2}, () => ({
    email:'free-' + randomUUID() + '@example.com', password:'Local-' + randomUUID() + '!',
  }));
  async function accountPage(user) {
    await page.goto(web + '/account');
    await page.getByText(user.email, {exact:true}).waitFor();
    await page.getByText('Plan: Free', {exact:true}).waitFor();
  }
  async function signOut() {
    await page.getByRole('button', {name:'Sign out', exact:true}).click();
    await page.waitForURL(url => !url.pathname.startsWith('/account'));
  }
  for (const [index, user] of accounts.entries()) {
    stage = 'registering free account ' + (index + 1);
    await page.goto(web + '/register');
    await page.getByLabel('First name', {exact:true}).fill('Test');
    await page.getByLabel('Surname', {exact:true}).fill('Account');
    await page.getByLabel('Email address', {exact:true}).fill(user.email);
    await page.getByLabel('Password', {exact:true}).fill(user.password);
    await page.getByRole('button', {name:'Create account',exact:true}).click();
    await page.getByText('Registration received. Check your email to verify your account.', {exact:true}).waitFor();
    stage = 'confirming local email and opening free account ' + (index + 1);
    await page.goto(await verificationLink(user.email));
    await page.waitForURL(url => url.origin === web && url.pathname === '/dashboard');
    await accountPage(user);
    stage = 'checking wardrobe of free account ' + (index + 1);
    await page.goto(web + '/wardrobe');
    const empty = page.getByRole('button',{name:'Add your first piece'});
    await empty.waitFor();
    assert.equal(await page.getByText(piece,{exact:true}).count(), 0);
    if (index === 0) {
      await empty.click();
      await page.getByPlaceholder('e.g. Classic Oxford Shirt').fill(piece);
      await page.getByRole('button',{name:'Add to wardrobe',exact:true}).click();
      await page.locator('.wardrobe-live-card').getByText(piece,{exact:true}).waitFor();
      await page.reload();
      await page.locator('.wardrobe-live-card').getByText(piece,{exact:true}).waitFor();
    }
    await accountPage(user);
    stage = 'signing out of free account ' + (index + 1);
    await signOut();
  }
  stage = 'signing back into the first account';
  await page.goto(web + '/login?next=%2Fwardrobe');
  await page.getByLabel('Email address',{exact:true}).fill(accounts[0].email);
  await page.getByLabel('Password',{exact:true}).fill(accounts[0].password);
  await page.locator('form').getByRole('button',{name:'Sign in',exact:true}).click();
  await page.waitForURL(url => url.pathname === '/wardrobe');
  await page.locator('.wardrobe-live-card').getByText(piece,{exact:true}).waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS two browser signups, local email confirmation, Free plans, wardrobe save/reload, account switch and return sign-in');
} catch {
  // Browser errors and URLs may contain a single-use verification token.
  console.error('Free onboarding failed while ' + stage);
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } finally { server.kill(); }
}
