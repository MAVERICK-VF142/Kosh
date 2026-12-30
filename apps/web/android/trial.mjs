// Uses the real app on an Android emulator: saves, loses the internet, is killed, comes back, signs out.
// Run by .github/workflows/android.yml with a Kosh server on port 4100.  node trial.mjs <app.apk>
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';

const APP = 'app.kosh.money';
const EMAIL = 'me@example.com';
const PASSWORD = 'mango tractor seven';
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 26 });
const inApp = (command) => adb('shell', `run-as ${APP} sh -c '${command}'`);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(what, check, seconds = 40) {
  let last;
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(400)) {
    try {
      if ((last = await check())) return last;
    } catch (err) {
      last = err.message;
    }
  }
  throw new Error(`Waited too long: ${what} (${last})`);
}
const step = (text) => console.log(`✓ ${text}`);

let page;
async function open() {
  adb('shell', 'am', 'start', '-W', '-n', `${APP}/.MainActivity`);
  const pid = await until('the app runs', () => adb('shell', 'pidof', APP).trim());
  adb('forward', 'tcp:9444', `localabstract:webview_devtools_remote_${pid}`);
  const target = await until('its page opens', async () => (await (await fetch('http://127.0.0.1:9444/json')).json()).find((t) => t.type === 'page' && t.url.startsWith('https://localhost')));
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => ((socket.onopen = ok), (socket.onerror = no)));
  let id = 0;
  const waiting = new Map();
  socket.onmessage = (e) => {
    const m = JSON.parse(e.data);
    waiting.get(m.id)?.(m.result);
  };
  page = async (expression) => {
    const r = await new Promise((done) => {
      waiting.set(++id, done);
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
}
const root = `(document.querySelector('dialog[open]') ?? document)`;
const press = (label) =>
  until(`button ${label}`, () => page(`(() => { const b = [...${root}.querySelectorAll('button, a, label')].find((x) => (x.getAttribute('aria-label') ?? x.textContent).trim() === ${JSON.stringify(label)}); b?.click(); return Boolean(b); })()`));
const type = (label, value) =>
  until(`field ${label}`, () =>
    page(`(() => { const l = [...${root}.querySelectorAll('label')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); const i = l && document.getElementById(l.htmlFor); if (!i) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`));
const shows = (text) => until(`"${text}" on screen`, () => page(`document.body.innerText.includes(${JSON.stringify(text)})`));
async function spend(amount) {
  await press('Add a payment');
  await type('Amount', amount);
  await press('Groceries');
  await press('Save');
  await until('the sheet closes', () => page(`!document.querySelector('dialog[open]')`));
}
// The phone reaches the server through this relay, so "no internet" can also cut open connections.
let up = true;
const lines = new Set();
const relay = createServer((phone) => {
  if (!up) return phone.destroy();
  const server = connect(4100, '127.0.0.1');
  for (const [a, b] of [[phone, server], [server, phone]]) {
    lines.add(a);
    a.pipe(b);
    a.on('error', () => b.destroy());
    a.on('close', () => (lines.delete(a), b.destroy()));
  }
});
await new Promise((ready) => relay.listen(4101, '127.0.0.1', ready));
function online(yes) {
  up = yes;
  if (yes) adb('reverse', 'tcp:4100', 'tcp:4101');
  else for (const line of lines) line.destroy();
}
const files = () => inApp('ls databases 2>/dev/null || true').split(/\s+/).filter((f) => f.startsWith('kosh_'));

async function run() {
  adb('install', '-r', process.argv[2]);
  online(true);
  await open();
  await until('the first screen', () => page(`document.querySelector('form') !== null`));
  await type('Server address', 'http://localhost:4100');
  await type('Email', EMAIL);
  await type('Password', PASSWORD);
  await press('Sign in');
  await shows('Add your first account');
  step('signed in');

  await press('Add an account');
  await type('Name', 'Trialbank');
  await type('Balance now', '1000');
  await press('Add');
  await shows('Trialbank');
  await spend('100');
  await shows('₹900');
  step('saved an account and a payment');

  await sleep(1500);
  online(false);
  await spend('50');
  await shows('₹850');
  await shows('1 change is waiting');
  adb('shell', 'am', 'force-stop', APP);
  await open();
  await shows('₹850');
  step('killed without internet: opened again with everything in it');

  const names = files();
  if (!names.length) throw new Error('No database on the phone');
  for (const name of names) {
    const bytes = execFileSync('adb', ['exec-out', 'run-as', APP, 'cat', `databases/${name}`], { maxBuffer: 1 << 26 });
    for (const secret of ['SQLite format 3', 'Trialbank', 'groceries']) if (bytes.includes(secret)) throw new Error(`${name} holds readable text: ${secret}`);
  }
  step(`the phone's copy is encrypted (${names.join(', ')})`);

  online(true);
  await page(`dispatchEvent(new Event('online'))`);
  await until('the change is sent', () => page(`!document.body.innerText.includes('waiting to be saved')`));
  const api = async (path, body, token) => {
    const res = await fetch(`http://localhost:4100/api/v1${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://localhost', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.json();
  };
  const { token } = await api('/auth/login', { email: EMAIL, password: PASSWORD, deviceName: 'Check' });
  const sent = await until('both payments on the server', async () => {
    const { changes } = await api('/sync', { epoch: null, after: 0, ops: [] }, token);
    const groups = changes.filter((c) => c.kind === 'group');
    return groups.length >= 2 && groups;
  });
  if (sent.length !== 2) throw new Error(`Expected 2 payments on the server, found ${sent.length}`);
  step('back online: each payment reached the server once');

  await press('Settings');
  await press('Sign out');
  await until('signed out', () => page(`location.pathname === '/sign-in'`));
  await until('the copy is removed', () => files().length === 0);
  step('signing out removed the copy');
}

try {
  await run();
} catch (err) {
  console.error(err);
  writeFileSync('trial.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 }));
  console.error(await page?.('location.href + " " + document.body.innerText').catch(() => ''));
  console.error(adb('logcat', '-d', '-t', '400').split('\n').filter((l) => /kosh|Capacitor|sqlite|AndroidRuntime|chromium/i.test(l)).slice(-80).join('\n'));
  process.exitCode = 1;
}
process.exit();
