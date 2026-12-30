type UserToken = { user: string; token: string };

/** Parses the `USER_TOKENS` secret: comma-separated `name=token` pairs. A name may appear more than once. */
export function parseUserTokens(raw: string | undefined): UserToken[] {
  return (raw ?? "").split(",").flatMap((pair) => {
    const at = pair.indexOf("=");
    const user = pair.slice(0, Math.max(at, 0)).trim();
    const token = pair.slice(at + 1).trim();
    return user && token ? [{ user, token }] : [];
  });
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

/** Compares two equally long digests without stopping at the first difference. */
function equal(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** The name of the user whose token the `Authorization` header carries, or null. */
export async function authenticate(header: string | null, rawTokens: string | undefined): Promise<string | null> {
  const presented = /^Bearer (.+)$/.exec(header ?? "")?.[1];
  if (presented === undefined) return null;
  const digest = await sha256(presented);
  let found: string | null = null;
  for (const { user, token } of parseUserTokens(rawTokens)) {
    if (equal(digest, await sha256(token))) found = user;
  }
  return found;
}
