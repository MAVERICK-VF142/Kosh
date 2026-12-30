/** "kosh.example.com" → "https://kosh.example.com". Null when it can't be a safe server address. */
export function cleanServer(input: string): string | null {
  const text = input.trim();
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
    return url.protocol === 'https:' && url.hostname.includes('.') && !url.username ? url.origin : null;
  } catch {
    return null;
  }
}

/** Takes an invite or reset link apart: https://server/join#code. */
export function readLink(input: string): { server: string; kind: 'join' | 'reset'; code: string } | null {
  try {
    const url = new URL(input.trim());
    const kind = /^\/(join|reset)$/.exec(url.pathname)?.[1] as 'join' | 'reset' | undefined;
    const code = url.hash.slice(1);
    return kind && /^[\w-]{20,100}$/.test(code) ? { server: url.origin, kind, code } : null;
  } catch {
    return null;
  }
}
