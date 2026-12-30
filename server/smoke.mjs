// Checks a running backup server: npm run smoke -- <url> <token A> <token B>
// Use two throwaway users: A ends up with 30 test backups, and their older backups are pruned away.
const [base, tokenA, tokenB] = process.argv.slice(2);
if (!base || !tokenA || !tokenB) {
  console.error("Usage: npm run smoke -- <url> <token A> <token B>   (two throwaway users)");
  process.exit(2);
}

let failed = false;
function check(name, ok, detail) {
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` — ${JSON.stringify(detail)?.slice(0, 200)}`}`);
  if (!ok) failed = true;
}

async function call(token, path, body) {
  const response = await fetch(new URL(path, base), {
    method: body === undefined ? "GET" : "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body,
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: response.status, text, json };
}
const upload = (token, body, bookCount = 1) =>
  call(token, `/api/backups?appVersion=smoke&bookCount=${bookCount}`, body);

const [a, b] = [await call(tokenA, "/api/me"), await call(tokenB, "/api/me")];
check("both codes sign in, as different users", a.json?.name && b.json?.name && a.json.name !== b.json.name, [a, b]);
if (failed) process.exit(1);
// Uploading pushes out older backups, so never run against someone's real ones.
for (const [name, token] of [[a.json.name, tokenA], [b.json.name, tokenB]]) {
  const { json } = await call(token, "/api/backups");
  if (!Array.isArray(json) || json.some((backup) => backup.appVersion !== "smoke")) {
    console.error(`✗ ${name} has real backups (or they can't be listed) — use throwaway users.`);
    process.exit(1);
  }
}

for (const path of ["/api/me", "/api/backups", "/api/backups/1"]) {
  check(`no code: 401 on ${path}`, (await call(null, path)).status === 401);
  check(`wrong code: 401 on ${path}`, (await call("wrong", path)).status === 401);
}
check("no code: upload refused", (await upload(null, "{}")).status === 401);

// Just under 5 MB, with emoji so chunk borders and multi-byte characters get exercised.
const filler = "aé🪿".repeat(745_000);
const big = JSON.stringify({ filler });
const bigUpload = await upload(tokenA, big, 7);
check(`a ${(Buffer.byteLength(big) / 1024 / 1024).toFixed(2)} MB backup uploads`, bigUpload.status === 201, bigUpload);
const [newest] = (await call(tokenA, "/api/backups?limit=1")).json ?? [];
check("it is listed with its details", newest?.bookCount === 7 && newest?.appVersion === "smoke", newest);
check("it comes back unchanged", (await call(tokenA, `/api/backups/${newest?.id}`)).text === big);
check("too large: 413", (await upload(tokenA, "x".repeat(5 * 1024 * 1024 + 1))).status === 413);
check("empty: 400", (await upload(tokenA, "")).status === 400);
check("bad book count: 400", (await upload(tokenA, "{}", "-1")).status === 400);

check("B can't read A's backup", (await call(tokenB, `/api/backups/${newest?.id}`)).status === 404);
const bList = (await call(tokenB, "/api/backups")).json;
check("B's list doesn't show it", Array.isArray(bList) && !bList.some((x) => x.id === newest?.id), bList);

const bUpload = await upload(tokenB, "{}");
check("B can upload", bUpload.status === 201, bUpload);
const [bNewest] = (await call(tokenB, "/api/backups?limit=1")).json ?? [];
for (let i = 0; i < 31; i++) await upload(tokenA, `{"i":${i}}`);
const list = (await call(tokenA, "/api/backups")).json;
check("only the newest 30 are kept, newest first", list?.length === 30 && list[0].id > list[29].id, list?.length);
check("the pruned backup is gone", (await call(tokenA, `/api/backups/${newest?.id}`)).status === 404);
check("A's pruning leaves B's backup alone", (await call(tokenB, `/api/backups/${bNewest?.id}`)).text === "{}");

process.exit(failed ? 1 : 0);
