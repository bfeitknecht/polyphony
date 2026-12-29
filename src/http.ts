/** An API error. `body` is the parsed JSON body, if there is one. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: any,
  ) {
    const detail =
      body?.error?.message ??
      body?.errors?.[0]?.detail ??
      body?.error_description;
    super(`HTTP ${status}${detail ? `: ${detail}` : ""}`);
  }
}

/** Send an authorized request and return the JSON body (null if empty). Retry short 429 waits. */
export async function call(
  url: string,
  token: string,
  init: RequestInit = {},
): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    const wait = Number(response.headers.get("Retry-After") ?? 2);
    if (response.status === 429 && attempt < 3 && wait <= 30) {
      await new Promise((done) => setTimeout(done, wait * 1000));
      continue;
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new HttpError(response.status, body);
    return body;
  }
}
