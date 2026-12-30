/** Long enough but still among the first things an attacker tries. Compared without case or symbols. */
const COMMON = new Set(
  `password12 password123 password1234 password12345 passw0rd123 passwordpassword mypassword1 mypassword123 newpassword1 changeme123
  welcome123 welcome1234 welcome12345 letmein1234 letmein12345 iloveyou12 iloveyou123 iloveyou1234 iloveyouforever qwertyuiop qwertyuiop123
  qwerty12345 qwerty123456 qwerty1234 qazwsxedcrfv 1qaz2wsx3edc 1q2w3e4r5t 1q2w3e4r5t6y zaq12wsxcde asdfghjkl123 asdfghjkl1 zxcvbnm123
  abcd123456 abc1234567 abcdefghij abcdef123456 admin12345 admin123456 administrator administrator1 superman123 batman12345 football123
  baseball123 basketball princess123 sunshine123 india12345 india123456 indian12345 bharat12345 hindustan123 jaishreeram jaishreeram123
  jaimatadi123 harharmahadev omnamahshivaya krishna123 krishna12345 ganesh12345 sairam12345 waheguru123 cricket123 cricket12345 sachin12345
  dhoni12345 virat12345 computer123 internet123 samsung123 google12345 facebook123 whatsapp123 secret12345 trustno1234 1234567890a a1234567890`
    .split(/\s+/),
);

const RUNS = ['01234567890123456789', '98765432109876543210', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm'];

/** Why a new password is too easy to guess, or null when it's fine. Length is checked separately. */
export function weakPassword(password: string, email = ''): string | null {
  const plain = password.toLowerCase().replace(/[^a-z0-9]/g, '');
  const name = email.split('@')[0]!.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (new Set(password).size < 5) return 'That password repeats too few characters. Try a few random words.';
  if (COMMON.has(plain) || RUNS.some((run) => plain.length > 5 && run.includes(plain))) {
    return 'That password is one of the first people guess. Try a few random words.';
  }
  if (name.length > 3 && plain.replace(/\d+$/, '') === name.replace(/\d+$/, '')) return "Don't use your email name as the password.";
  return null;
}
