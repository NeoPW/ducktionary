/** The backup server: `/api/*` with `Authorization: Bearer <access code>`. See README.md. */
import { authenticate } from "./auth.ts";
import { createBackup, listBackups, MAX_BACKUP_BYTES, readBackup } from "./backups.ts";
import { HttpError } from "./errors.ts";

/** `USER_TOKENS` is a secret (comma-separated `name=token` pairs), so it is missing until someone sets it. */
type WorkerEnv = Omit<Env, "USER_TOKENS"> & { USER_TOKENS?: string };

// Any origin may call (the web build); the access code is what protects the data.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

function respond(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

const json = (body: unknown, status = 200) => respond(JSON.stringify(body), status);

/** A whole number from the query string, within bounds. */
function numberParam(url: URL, name: string, min: number, max: number, fallback?: number): number {
  const raw = url.searchParams.get(name);
  if (raw === null && fallback !== undefined) return fallback;
  const value = /^\d{1,9}$/.test(raw ?? "") ? Number(raw) : NaN;
  if (!(value >= min && value <= max)) throw new HttpError(400, `Invalid ${name}`);
  return value;
}

async function readBody(request: Request): Promise<string> {
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BACKUP_BYTES) {
    throw new HttpError(413, "The backup is too large");
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_BACKUP_BYTES) throw new HttpError(413, "The backup is too large");
  return new TextDecoder().decode(bytes);
}

async function route(request: Request, env: WorkerEnv, user: string): Promise<Response> {
  const url = new URL(request.url);
  const { method } = request;
  if (url.pathname === "/api/me" && method === "GET") return json({ name: user });
  if (url.pathname === "/api/backups" && method === "GET") {
    return json(await listBackups(env.DB, user, numberParam(url, "limit", 1, 1000, 1000)));
  }
  if (url.pathname === "/api/backups" && method === "POST") {
    const appVersion = url.searchParams.get("appVersion") ?? "";
    if (!appVersion || appVersion.length > 32) throw new HttpError(400, "Invalid appVersion");
    const bookCount = numberParam(url, "bookCount", 0, 100_000);
    await createBackup(env.DB, user, { appVersion, bookCount, data: await readBody(request) });
    return json({ ok: true }, 201);
  }
  const id = /^\/api\/backups\/(\d{1,15})$/.exec(url.pathname)?.[1];
  if (id !== undefined && method === "GET") return respond(await readBackup(env.DB, user, Number(id)));
  throw new HttpError(404, "Not found");
}

export default {
  async fetch(request, env): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    try {
      const user = await authenticate(request.headers.get("Authorization"), env.USER_TOKENS);
      if (user === null) throw new HttpError(401, "Unauthorized");
      return await route(request, env, user);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error(error);
      return json({ error: "Internal error" }, 500);
    }
  },
} satisfies ExportedHandler<WorkerEnv>;
