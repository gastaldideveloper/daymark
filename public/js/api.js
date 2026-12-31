export class UnauthorizedError extends Error {}

/** GET senza corpo, POST con corpo. Se la sessione è finita, torna al login. */
export async function api(path, body) {
  const res = await fetch(path, body === undefined ? undefined : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 401 && path !== "/api/login") {
    location.replace("/login");
    throw new UnauthorizedError();
  }
  if (!res.ok) {
    const retryMinutes = Math.ceil(Number(res.headers.get("Retry-After")) / 60) || 1;
    throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status, retryMinutes });
  }
  return res.json();
}
