import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { ann, as as asUser, bob, platform } from "./fake";

const row = "00000000-0000-4000-8000-000000000001";
const setup = fs.readFileSync(new URL("./setup.sql", import.meta.url), "utf8");

let db: PGlite;
const as = async (user: string | null, sql: string) => {
  const r = await asUser(db, user, sql);
  return r.affectedRows || r.rows.length;
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(platform);
  await db.exec(setup);
  await db.exec(setup); // safe to run twice
});

describe.each(["outfits", "closet"])("%s", (table) => {
  it("lets a person save and see their own, and nobody else's", async () => {
    await as(ann, `insert into ${table} (id, created_at, data) values ('${row}', 1, '{}')`);
    expect(await as(ann, `select * from ${table}`)).toBe(1);
    expect(await as(bob, `select * from ${table}`)).toBe(0);
    expect(await as(bob, `update ${table} set data = '{"x":1}'`)).toBe(0);
    expect(await as(bob, `delete from ${table}`)).toBe(0);
    expect(await as(ann, `select * from ${table} where data = '{}'`)).toBe(1);
  });
  it("stops people writing into, taking over or giving away rows", async () => {
    const other = row.replace(/1$/, "2");
    await expect(as(bob, `insert into ${table} (id, user_id, created_at, data) values ('${other}', '${ann}', 1, '{}')`)).rejects.toThrow(/row-level security/);
    await expect(as(bob, `insert into ${table} (id, created_at, data) values ('${row}', 1, '{}') on conflict (id) do update set data = excluded.data`)).rejects.toThrow(/row-level security/);
    await expect(as(ann, `update ${table} set user_id = '${bob}'`)).rejects.toThrow(/row-level security/);
  });
  it("is closed to visitors who aren't signed in", async () => {
    await expect(as(null, `select * from ${table}`)).rejects.toThrow(/permission denied/);
  });
});

describe("photos", () => {
  const add = (who: string | null, name: string) =>
    as(who, `insert into storage.objects (bucket_id, name) values ('photos', '${name}')`);
  it("keeps each person to their own folder", async () => {
    await add(ann, `${ann}/outfit/photo`);
    await expect(add(bob, `${ann}/outfit/other`)).rejects.toThrow(/row-level security/);
    await expect(add(ann, "loose-file")).rejects.toThrow(/row-level security/);
    await expect(add(null, `${ann}/x`)).rejects.toThrow(/row-level security/);
    expect(await as(ann, "select * from storage.objects")).toBe(1);
    expect(await as(bob, "select * from storage.objects")).toBe(0);
    expect(await as(null, "select * from storage.objects")).toBe(0);
    expect(await as(bob, "delete from storage.objects")).toBe(0);
    expect(await as(ann, "update storage.objects set name = 'x'")).toBe(0);
    expect(await as(ann, "delete from storage.objects")).toBe(1);
  });
  it("uses a private bucket", async () => {
    expect((await db.query("select public from storage.buckets")).rows).toEqual([{ public: false }]);
  });
});
