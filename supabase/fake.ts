// A small stand-in for Supabase, for tests only. It speaks just enough of the API for this app,
// and runs every request through the real rules in setup.sql.
import fs from "node:fs";
import http from "node:http";
import { PGlite } from "@electric-sql/pglite";

export const ann = "00000000-0000-4000-8000-00000000000a";
export const bob = "00000000-0000-4000-8000-00000000000b";
const people: Record<string, string> = { "ann@example.com": ann, "bob@example.com": bob };

// The parts of Supabase that the setup file builds on.
export const platform = `
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema public, auth, storage to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  insert into auth.users values ('${ann}'), ('${bob}');
`;

/** Runs a query the way Supabase would for this person, or for a visitor who isn't signed in. */
export const as = (db: PGlite, user: string | null, sql: string, args: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? ""]);
    await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
    return tx.query<Record<string, unknown>>(sql, args);
  });

const b64 = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64url");
function session(email: string) {
  const id = people[email];
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id, email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01" };
  return {
    access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: id, email, exp })}.${b64({ fake: 1 })}`,
    token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: email, user,
  };
}

export async function startFake(port = 0) {
  const db = new PGlite();
  await db.exec(platform);
  await db.exec(fs.readFileSync(new URL("./setup.sql", import.meta.url), "utf8"));
  const files = new Map<string, { type: string; body: Buffer }>();
  const state = { offline: false };

  const answer = async (req: http.IncomingMessage, body: Buffer): Promise<[number, unknown, string?]> => {
    const url = new URL(req.url!, "http://x");
    const path = decodeURIComponent(url.pathname);
    const json = () => JSON.parse(body.toString() || "{}");
    const claims = req.headers.authorization?.split(".")[1];
    const user: string | null = claims ? JSON.parse(Buffer.from(claims, "base64url").toString()).sub : null;
    const run = (sql: string, args?: unknown[]) => as(db, user, sql, args);

    if (path === "/auth/v1/otp")
      return people[json().email] ? [200, {}] : [422, { code: "otp_disabled", msg: "Signups not allowed for otp" }];
    if (path === "/auth/v1/verify")
      return json().token === "123456" ? [200, session(json().email)] : [403, { code: "otp_expired", msg: "Token has expired or is invalid" }];
    if (path === "/auth/v1/token") return [200, session(json().refresh_token)];
    if (path === "/auth/v1/logout") return [204, null];

    const table = path.match(/^\/rest\/v1\/(outfits|closet)$/)?.[1];
    if (table && req.method === "GET") {
      const { rows } = await run(`select id, created_at, data from ${table} order by created_at desc, id limit $1 offset $2`,
        [url.searchParams.get("limit"), url.searchParams.get("offset") ?? 0]);
      return [200, rows];
    }
    if (table && req.method === "POST") {
      const r = json();
      await run(`insert into ${table} (id, user_id, created_at, data) values ($1, $2, $3, $4)
        on conflict (id) do update set user_id = excluded.user_id, created_at = excluded.created_at, data = excluded.data`,
      [r.id, r.user_id, r.created_at, JSON.stringify(r.data)]);
      return [201, null];
    }
    if (table && req.method === "DELETE") {
      await run(`delete from ${table} where id = $1`, [url.searchParams.get("id")!.replace("eq.", "")]);
      return [204, null];
    }

    if (path === "/storage/v1/object/list/photos") {
      const { prefix } = json();
      const { rows } = await run("select name from storage.objects where starts_with(name, $1)", [`${prefix}/`]);
      return [200, rows.map((r) => ({ name: String(r.name).slice(prefix.length + 1) }))];
    }
    if (path === "/storage/v1/object/photos" && req.method === "DELETE") {
      const { rows } = await run("delete from storage.objects where name = any($1) returning name", [json().prefixes]);
      rows.forEach((r) => files.delete(String(r.name)));
      return [200, rows];
    }
    const name = path.match(/^\/storage\/v1\/object\/photos\/(.+)$/)?.[1];
    if (name && req.method === "POST") {
      const form = await new Response(new Uint8Array(body), { headers: { "content-type": req.headers["content-type"]! } }).formData();
      const file = [...form.values()].find((v) => typeof v !== "string") as File;
      await run("insert into storage.objects (bucket_id, name) values ('photos', $1)", [name]);
      files.set(name, { type: file.type, body: Buffer.from(await file.arrayBuffer()) });
      return [200, { Key: `photos/${name}`, Id: name }];
    }
    if (name && req.method === "GET") {
      const { rows } = await run("select name from storage.objects where name = $1", [name]);
      const file = files.get(name);
      return rows.length && file ? [200, file.body, file.type] : [400, { statusCode: "404", error: "not_found", message: "Object not found" }];
    }
    return [404, { message: `Not in the stand-in: ${req.method} ${path}` }];
  };

  const server = http.createServer(async (req, res) => {
    if (state.offline) return void req.socket.destroy();
    const cors = {
      "access-control-allow-origin": "*", "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*",
      "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
    };
    if (req.method === "OPTIONS") return void res.writeHead(204, cors).end();
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c);
    let out: [number, unknown, string?];
    try {
      out = await answer(req, Buffer.concat(chunks));
    } catch (e) {
      const message = String(e);
      out = /duplicate key/.test(message)
        ? [400, { statusCode: "409", error: "Duplicate", message: "The resource already exists" }]
        : [403, { code: "42501", message }];
    }
    const [status, data, type] = out;
    res.writeHead(status, { ...cors, "content-type": type ?? "application/json" });
    res.end(data === null ? undefined : type ? (data as Buffer) : JSON.stringify(data));
  });
  await new Promise<void>((r) => server.listen(port, "127.0.0.1", r));
  const at = server.address();
  return {
    url: `http://127.0.0.1:${typeof at === "object" && at ? at.port : port}`,
    db, files, state,
    stop: async () => { server.closeAllConnections(); server.close(); await db.close(); },
  };
}
