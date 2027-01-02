// OAuth tokens in localStorage, and the two redirect flows: PKCE (Spotify, TIDAL) and the token flow (Google).

export type Token = { access: string; refresh?: string; expires: number };
export type Pkce = {
  name: string;
  authUrl: string;
  tokenUrl: string;
  clientId: string;
  scope: string;
};

const key = (name: string) => `polyphony.${name}`;
const b64 = (bytes: ArrayBuffer | Uint8Array) =>
  new Uint8Array(bytes).toBase64({ alphabet: "base64url", omitPadding: true });
const redirectUri = () => `${location.origin}/`;

export function load(name: string): Token | null {
  return JSON.parse(localStorage.getItem(key(name)) ?? "null");
}

export function save(name: string, token: Token | null): void {
  if (token) localStorage.setItem(key(name), JSON.stringify(token));
  else localStorage.removeItem(key(name));
}

/** Go to the sign-in page. The page comes back to `location.href` after `finish()`. */
export async function authorize(p: Pkce): Promise<void> {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  const state = b64(crypto.getRandomValues(new Uint8Array(16)));
  const pending = {
    state,
    verifier,
    name: p.name,
    tokenUrl: p.tokenUrl,
    clientId: p.clientId,
    back: location.href,
  };
  sessionStorage.setItem(key("pkce"), JSON.stringify(pending));
  const query = new URLSearchParams({
    response_type: "code",
    client_id: p.clientId,
    redirect_uri: redirectUri(),
    scope: p.scope,
    code_challenge_method: "S256",
    code_challenge: challenge,
    state,
  });
  location.assign(`${p.authUrl}?${query}`);
}

/** The same for Google: a web client without a secret gets the token directly, in the fragment. */
export function authorizeToken(
  p: Pick<Pkce, "name" | "authUrl" | "clientId" | "scope">,
): void {
  const state = b64(crypto.getRandomValues(new Uint8Array(16)));
  const pending = { state, name: p.name, back: location.href };
  sessionStorage.setItem(key("pkce"), JSON.stringify(pending));
  const query = new URLSearchParams({
    response_type: "token",
    client_id: p.clientId,
    redirect_uri: redirectUri(),
    scope: p.scope,
    state,
  });
  location.assign(`${p.authUrl}?${query}`);
}

/** Finish a sign-in after the redirect back. Returns an error message, or null. */
export async function finish(): Promise<string | null> {
  const query = new URLSearchParams(
    /^#.*\bstate=/.test(location.hash)
      ? location.hash.slice(1)
      : location.search,
  );
  if (!["code", "error", "access_token"].some((k) => query.has(k))) return null;
  const pending = JSON.parse(sessionStorage.getItem(key("pkce")) ?? "null");
  sessionStorage.removeItem(key("pkce"));
  history.replaceState(null, "", pending?.back ?? "/");
  if (!pending || query.get("state") !== pending.state)
    return "Sign-in failed: the state does not match. Try again.";
  if (query.has("error")) return `Sign-in failed: ${query.get("error")}.`;
  const access = query.get("access_token");
  if (access) {
    const expires = Date.now() + Number(query.get("expires_in") ?? 0) * 1000;
    save(pending.name, { access, expires });
    return null;
  }
  try {
    const body = {
      grant_type: "authorization_code",
      client_id: pending.clientId,
      code: query.get("code") ?? "",
      redirect_uri: redirectUri(),
      code_verifier: pending.verifier,
    };
    save(pending.name, await grant(pending.tokenUrl, body));
    return null;
  } catch (error) {
    return `Sign-in failed: ${(error as Error).message}`;
  }
}

async function grant(
  tokenUrl: string,
  body: Record<string, string>,
  old?: Token,
): Promise<Token> {
  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token)
    throw new Error(`the token request failed (HTTP ${response.status}).`);
  return {
    access: data.access_token,
    refresh: data.refresh_token ?? old?.refresh,
    expires: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
}

/** Return a valid access token. Renew it with the refresh token when it expires. */
export async function token(p: Pkce): Promise<string> {
  const current = load(p.name);
  if (current && Date.now() < current.expires - 60_000) return current.access;
  if (current?.refresh) {
    try {
      const body = {
        grant_type: "refresh_token",
        refresh_token: current.refresh,
        client_id: p.clientId,
      };
      const renewed = await grant(p.tokenUrl, body, current);
      save(p.name, renewed);
      return renewed.access;
    } catch {
      // The refresh token is no longer valid: sign in again.
    }
  }
  save(p.name, null);
  throw new Error(`Your ${p.name} sign-in ended. Sign in again.`);
}
