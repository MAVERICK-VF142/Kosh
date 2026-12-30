// Uses the real app on an Android emulator: saves, loses the internet, is killed, comes back, signs out.
// Run by .github/workflows/android.yml with a Kosh server on port 4100.  node trial.mjs <test.apk> <release.apk>
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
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
const press = (label) =>
  until(`button ${label}`, () => page(`(() => { const b = [...document.querySelectorAll('button, a, label')].find((x) => (x.getAttribute('aria-label') ?? x.textContent).trim() === ${JSON.stringify(label)}); b?.click(); return Boolean(b); })()`));
const type = (label, value) =>
  until(`field ${label}`, () =>
    page(`(() => { const l = [...document.querySelectorAll('label')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); const i = l && document.getElementById(l.htmlFor); if (!i) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`));
const shows = (text) => until(`"${text}" on screen`, () => page(`document.body.innerText.includes(${JSON.stringify(text)})`));
async function spend(amount) {
  await press('Add a payment');
  await type('Amount', amount);
  await press('Groceries');
  await press('Save');
  await until('the page closes', () => page(`location.pathname !== '/add'`));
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

/** Checks that nothing in the phone's copies can be read. */
function encrypted(count) {
  const names = files();
  if (names.filter((n) => n.endsWith('SQLite.db')).length !== count) throw new Error(`Expected ${count} on the phone: ${names}`);
  for (const name of names) {
    const bytes = execFileSync('adb', ['exec-out', 'run-as', APP, 'cat', `databases/${name}`], { maxBuffer: 1 << 26 });
    for (const secret of ['SQLite format 3', 'Trialbank', 'Jointbank', 'groceries']) if (bytes.includes(secret)) throw new Error(`${name} holds readable text: ${secret}`);
  }
  return names;
}

const message = 'Sent Rs.75.50 From HDFC Bank A/C *4821 To SHARMA STORE On 30/12/26 Ref 636412345678';
const quote = (s) => `'${s}'`;
const share = (extras, type) => adb('shell', 'am', 'start', '-W', '-n', `${APP}/.MainActivity`, '-a', 'android.intent.action.SEND', '-t', type, ...extras);

/** Draws a receipt, [text, size, left, text on the right], and shares it like another app would. */
async function sharePicture(name, back, ink, rows) {
  const drawn = await page(`(() => { const c = document.createElement('canvas'); c.width = 1080; c.height = 1700; const p = c.getContext('2d'); p.fillStyle = '${back}'; p.fillRect(0, 0, 1080, 1700); p.fillStyle = '${ink}';
    ${JSON.stringify(rows)}.reduce((y, [t, size, x, right]) => { p.font = size + 'px sans-serif'; p.textAlign = 'left'; p.fillText(t, x, y + size); if (right) { p.textAlign = 'right'; p.fillText(right, 1010, y + size); } return y + size * 2; }, 60);
    return c.toDataURL('image/png').split(',')[1]; })()`);
  await shareFile(`${name}.png`, Buffer.from(drawn, 'base64'), 'Pictures', 'images/media', 'image/png');
}
async function shareFile(name, bytes, folder, list, type) {
  writeFileSync(name, bytes);
  adb('push', name, `/sdcard/${folder}/${name}`);
  adb('shell', 'content call --method scan_volume --uri content://media --arg external_primary');
  const id = await until('Android knows the file', () => /_id=(\d+)/.exec(adb('shell', `content query --uri content://media/external/${list} --projection _id --where "_display_name='${name}'"`))?.[1]);
  // The share menu lets Kosh open the file. `am` does that only for the address in -d.
  const address = `content://media/external/${list}/${id}`;
  share(['-d', address, '--eu', 'android.intent.extra.STREAM', address, '--grant-read-uri-permission'], type);
}
/** The smallest PDF with these lines on it. */
function pdf(lines) {
  const drawing = `BT /F 22 Tf 60 760 Td 40 TL ${lines.map((l) => `(${l}) Tj T*`).join(' ')} ET`;
  const parts = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F 5 0 R >> >> >>', `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let file = '%PDF-1.4\n';
  const starts = parts.map((p, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${p}\nendobj\n`;
    return at;
  });
  return Buffer.from(`${file}xref\n0 6\n0000000000 65535 f \n${starts.map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${file.length}\n%%EOF\n`, 'latin1');
}

/** The release version is shrunk, which can remove code only it needs. It can't be driven, so look at its screen. */
async function openRelease(apk) {
  adb('uninstall', APP);
  adb('install', apk);
  adb('logcat', '-c');
  share(['--es', 'android.intent.extra.TEXT', quote('hello')], 'text/plain');
  await until('the release version shows its first screen', () => {
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
    return adb('shell', 'cat', '/sdcard/ui.xml').includes('Sign in to Kosh');
  }, 60);
  // Android names the app that crashed on the line after. Its own tools, like the one above, sometimes crash too.
  // Reading pictures uses code that shrinking once removed, and only this version is shrunk.
  await shareFile('receipt.png', readFileSync('receipt.png'), 'Pictures', 'images/media', 'image/png');
  try {
    await until('the release version reads a picture', () => {
      adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
      return adb('shell', 'cat', '/sdcard/ui.xml').includes('Your shared payment is waiting');
    }, 60);
  } catch (err) {
    console.log(adb('logcat', '-d', '-s', 'Kosh:*').slice(0, 6000));
    throw err;
  }
  // The emulator sometimes drops its connection for a moment here, so this asks again. The log stays on the phone.
  const log = await until('the log', () => adb('logcat', '-d'), 60);
  await until('the release version is still running', () => adb('shell', 'pidof', APP).trim());
  const crash = log.split('\n').filter((l) => l.includes(`Process: ${APP}`) || /Fatal signal .*kosh|Unable to load plugin|is not implemented/.test(l));
  if (crash.length) throw new Error(crash.join('\n'));
  step('the release version opens');
}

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

  // Shared before there is an account: it must ask for one, then open the payment.
  share(['--es', 'android.intent.extra.TEXT', quote(message)], 'text/plain');
  await shows('Kosh read your payment');
  await type('Name', 'Trialbank');
  await type('Balance now', '1000');
  await press('Add');
  await shows('Check and save');
  await press("Don't save this one");
  await press('Home');
  await shows('Trialbank');
  share(['--es', 'android.intent.extra.TEXT', quote('hello')], 'text/plain');
  await shows('Nothing to save');
  await press('Back');
  await until('the page closes', () => page(`location.pathname !== '/unread'`));
  step('sharing always answers, with no account yet or no payment in it');
  await spend('100');
  await shows('₹900');
  step('saved an account and a payment');

  await press('Activity');
  await press('Insights');
  await shows('Where it went');
  await until('the charts are drawn', () => page(`document.querySelectorAll('[aria-label="Choose a month"] button').length === 6 && document.querySelector('main svg path').getAttribute('d').length > 5`));
  await press('Back');
  await press('Home');
  step('insights shows its charts');

  await sleep(1500);
  online(false);
  await spend('50');
  await shows('₹850');
  await shows('1 change is waiting');
  adb('shell', 'am', 'force-stop', APP);
  await open();
  await shows('₹850');
  step('killed without internet: opened again with everything in it');

  step(`the phone's copy is encrypted (${encrypted(1).join(', ')})`);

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

  share(['--es', 'android.intent.extra.TEXT', quote(message)], 'text/plain');
  await shows('Check and save');
  await until('the amount is filled in', () => page(`document.querySelector('main input[inputmode=decimal]').value === '75.50'`));
  await press('Groceries');
  await press('Save');
  await shows('₹774.50');
  share(['--es', 'android.intent.extra.TEXT', quote(message)], 'text/plain');
  await shows('Already saved');
  await press('Back');
  step('a shared message fills in the page, once');

  await press('Accounts');
  await until('the saved cards link', () => page(`(() => { const a = [...document.querySelectorAll('main a')].find((x) => x.textContent.includes('Saved cards')); a?.click(); return Boolean(a); })()`));
  await press('Add a card');
  for (const [label, value] of [['Name for this card', 'Trialcard'], ['Card number', '4111 1111 1111 1111'], ['Expiry', '09/29'], ['Name on the card', 'TEST PERSON'], ['Make a card password', 'silver kettle four'], ['Card password again', 'silver kettle four']]) await type(label, value);
  await press('Save card');
  await until('the card is listed', () => page(`location.pathname === '/cards' && document.body.innerText.includes('Trialcard')`));
  await page(`document.querySelector('main ul a').click()`);
  await type('Card password', 'silver kettle four');
  await press('Show card details');
  await shows('4111 1111 1111 1111');
  step('a card is locked and opened again');
  await press('Home');

  await sharePicture('receipt', '#fff', '#111', [['To Tea Stall', 60, 90], ['₹24.50', 130, 90], ['Completed', 44, 90], ['30 Dec 2026, 6:42 pm', 44, 90], ['HDFC Bank 4821', 44, 90], ['UPI transaction ID', 40, 90], ['636498765432', 44, 90]]);
  await shows('Check and save');
  const read = await page(`[...document.querySelectorAll('main input')].map((i) => i.value).join(' | ')`);
  console.log(`  read from the picture: ${read}`);
  const typed = () => page(`document.querySelector('main input[inputmode=decimal]').value`);
  if ((await typed()) === '') {
    console.log('  the amount was unclear, so it asks');
    await press('₹24.50');
  }
  if ((await typed()) !== '24.50' || !read.includes('Tea Stall') || !read.includes('2026-12-30')) throw new Error('The picture was read wrong');
  await press("Don't save this one");
  step('a shared picture is read on the phone');

  // Like Samsung Wallet: light on black, in the middle, with the phone's own clock on top.
  await sharePicture('wallet', '#000', '#eee', [['21:01', 36, 60], ['Receipt', 54, 170], ['SHARMA STORE', 48, 380], ['******1234@okaxis', 34, 390], ['HDFC BANK', 34, 450], ['30 DEC 2026, 18:42:20', 34, 370], ['₹1,140.00', 110, 300], ['Sent', 46, 490], ['Sent from:', 44, 70, 'State Bank of India'], ['Transaction ID:', 44, 70, '715210000001'], ['Notes:', 44, 70, 'UPI']]);
  await shows('Check and save');
  const wallet = await page(`[...document.querySelectorAll('main input')].map((i) => i.value).join(' | ')`);
  console.log(`  read from the wallet picture: ${wallet}`);
  if ((await typed()) === '') {
    console.log('  the amount was unclear, so it asks');
    await press('₹1,140');
  }
  if ((await typed()).replace(',', '').replace(/\.00$/, '') !== '1140' || !wallet.includes('SHARMA STORE') || !wallet.includes('2026-12-30')) throw new Error(`The wallet picture was read wrong: ${wallet} (${await typed()})`);
  await press("Don't save this one");
  step('a receipt like Samsung Wallet is read on the phone');

  const opened = async (what, shop) => {
    await shows('Check and save');
    await until(`${what} is read`, () => page(`[...document.querySelectorAll('main input')].some((i) => i.value === ${JSON.stringify(shop)})`));
    await press("Don't save this one");
    step(`${what} is read on the phone`);
  };
  await sharePicture('clear', 'transparent', '#eee', [['Receipt', 54, 170], ['CLEAR STORE', 48, 380], ['test.shop@okaxis', 34, 390], ['30 DEC 2026, 18:42:20', 34, 370], ['₹1,140.00', 110, 300], ['Sent', 46, 490], ['Transaction ID:', 44, 70, '715210000002']]);
  await opened('light text on no background', 'CLEAR STORE');
  await shareFile('bill.pdf', pdf(['Payment successful', 'Paid to', 'PAPER STORE', 'Rs. 1,140.00', '30 Dec 2026, 06:42 pm', 'UPI Ref No: 715210000003']), 'Download', 'file', 'application/pdf');
  await opened('a PDF receipt', 'PAPER STORE');

  await sharePicture('blank', '#fff', '#fff', [['nothing', 40, 90]]);
  await shows('What arrived: a picture of 1080 by 1700');
  await press('Back');
  await until('the page closes', () => page(`location.pathname !== '/unread'`));
  step('a picture with no writing says so');

  await press('Home');
  await press('Add a payment');
  await press('Read a screenshot');
  const spot = await until("the phone's own picker shows the receipt", () => {
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
    return /text="clear\.png"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(adb('shell', 'cat', '/sdcard/ui.xml'));
  }, 60);
  const [left, top, right, bottom] = spot.slice(1).map(Number);
  await sleep(1000); // it's still sliding in
  adb('shell', 'input', 'tap', String((left + right) >> 1), String((top + bottom) >> 1));
  await opened('a receipt picked inside Kosh', 'CLEAR STORE');

  // The family's book is a second encrypted copy. Both must open again without internet.
  await press('Home');
  await press('Settings');
  await press('Open: family');
  await type('Name of the family book', 'Kitchen');
  await press('Start a family book');
  await shows('Add the first family account');
  await press('Add an account');
  await type('Name', 'Jointbank');
  await type('Balance now', '700');
  await press('Add');
  await shows('₹700');
  await sleep(1500);
  online(false);
  await spend('50');
  await shows('₹650');
  adb('shell', 'am', 'force-stop', APP);
  await open();
  await shows('₹650');
  await press('Mine');
  await shows('Trialbank');
  if (await page(`document.body.innerText.includes('Jointbank')`)) throw new Error("The family's account shows in the person's own book");
  encrypted(2);
  online(true);
  await press('Kitchen');
  await until('the family payment is sent', () => page(`(dispatchEvent(new Event('online')), document.body.innerText.includes('Jointbank') && !document.body.innerText.includes('waiting to be saved'))`));
  await press('Mine');
  step('the family book is kept apart, encrypted, and works without internet');

  // A payment that repeats every week makes one alarm, and signing out removes it.
  const alarms = () => (adb('shell', 'dumpsys', 'alarm').match(/^\s*tag=\S*TimedNotificationPublisher/gm) ?? []).length;
  const weekly = async () => {
    await press('Home');
    await press('Add a payment');
    await type('Amount', '10');
    await press('Groceries');
    await page(`[...document.querySelectorAll('main button')].find((b) => b.textContent.includes('note or repeat')).click()`);
    await until('the repeat choice', () => page(`(() => { const s = [...document.querySelectorAll('main select')].find((x) => [...x.options].some((o) => o.value === 'week')); if (!s) return false;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'week'); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`));
    await press('Save');
    await shows('Coming up');
  };
  await weekly();
  adb('shell', 'pm', 'grant', APP, 'android.permission.POST_NOTIFICATIONS');
  const before = alarms();
  await press('Settings');
  await press('Turn on: reminders');
  await until('an alarm is set', () => alarms() > before);
  step('a repeating payment sets a reminder');

  const own = alarms();
  await press('Home');
  await press('Kitchen');
  await shows('Jointbank');
  await weekly();
  await until('an alarm for the family is set', () => alarms() > own);
  await press('Settings');
  step("the family's repeating payment sets one too");

  await press('Sign out');
  await until('signed out', () => page(`location.pathname === '/sign-in'`));
  await until('the copy is removed', () => files().length === 0);
  await until('the reminder is removed', () => alarms() === before);
  step('signing out removed the copy and the reminders');
}

try {
  await run();
  page = undefined;
  await openRelease(process.argv[3]);
} catch (err) {
  console.error(err);
  writeFileSync('trial.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 }));
  console.error(await page?.('location.href + " " + document.body.innerText').catch(() => ''));
  console.error(adb('logcat', '-d', '-t', '400').split('\n').filter((l) => /kosh|Capacitor|sqlite|AndroidRuntime|chromium/i.test(l)).slice(-80).join('\n'));
  process.exitCode = 1;
}
process.exit();
