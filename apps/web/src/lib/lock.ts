import { App } from '@capacitor/app';
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { isApp } from './api';
import { store } from './store';

const AWAY = 60_000;
const on = () => isApp && localStorage.getItem('lock') === '1';
export const lockOn = store(on());
export const locked = store(on());

let left = 0;
if (isApp) {
  void App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) left = Date.now();
    else if (on() && left && Date.now() - left > AWAY) locked.set(true);
  });
}

const ask = (reason: string) =>
  BiometricAuth.authenticate({ androidTitle: 'Kosh', reason, allowDeviceCredential: true, cancelTitle: 'Cancel' }).catch(() => {
    throw new Error("That didn't work. Use the fingerprint, face or PIN that opens this phone.");
  });

export async function unlock() {
  await ask('Unlock your money');
  locked.set(false);
}
export async function setLock(next: boolean) {
  if (next && !(await BiometricAuth.checkBiometry()).deviceIsSecure) throw new Error('Set a screen lock on this phone first.');
  await ask(next ? 'Turn on the lock' : 'Turn off the lock');
  localStorage.setItem('lock', next ? '1' : '0');
  lockOn.set(next);
}
