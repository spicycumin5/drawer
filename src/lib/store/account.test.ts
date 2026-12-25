import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ann, bob, startFake } from "../../../supabase/fake";
import { toItem, blank } from "../closet";
import type { Outfit, Picture } from "../types";
import { accountStore, latestOnly } from "./account";

it("saves in order, skips replaced saves, and carries on after a failure", async () => {
  const inTurn = latestOnly();
  const done: string[] = [];
  const save = (name: string, fail = false) => async () => {
    await new Promise((r) => setTimeout(r, 5));
    if (fail) throw new Error("offline");
    done.push(name);
  };
  const first = inTurn("a", save("1"));
  await new Promise((r) => setTimeout(r, 1));
  await Promise.all([first, inTurn("a", save("2")), inTurn("a", save("3")), inTurn("b", save("other"))]);
  expect(done.filter((d) => d !== "other")).toEqual(["1", "3"]);
  await expect(inTurn("a", save("4", true))).rejects.toThrow("offline");
  await inTurn("a", save("5"));
  expect(done.at(-1)).toBe("5");
});

describe("accounts", () => {
  let fake: Awaited<ReturnType<typeof startFake>>;
  beforeAll(async () => { fake = await startFake(); });
  afterAll(() => fake.stop());

  const signIn = async (email: string) => {
    const db = createClient(fake.url, "sb_publishable_test", { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.auth.verifyOtp({ email, token: "123456", type: "email" });
    if (error) throw error;
    return { db, id: data.user!.id, store: accountStore(db, data.user!.id) };
  };
  const pic = (text: string) => new Blob([text], { type: "image/png" });
  const outfit = (): Outfit => ({
    id: crypto.randomUUID(), createdAt: 5, image: pic("photo"), width: 10, height: 20, status: "review",
    pieces: [{ ...blank, id: crypto.randomUUID(), box: null, cutout: pic("cutout"), material: "", suggested: null, removed: false }],
  });
  const textOf = async (store: { picture: (p: Picture) => Promise<Blob> }, p: Picture) => (await store.picture(p)).text();

  it("brings back an outfit and its pictures on another computer", async () => {
    const o = outfit();
    await (await signIn("ann@example.com")).store.saveOutfit(o);
    const { store } = await signIn("ann@example.com");
    const [back] = await store.loadOutfits();
    expect(back).toMatchObject({ id: o.id, createdAt: 5, width: 10, status: "review" });
    expect(await textOf(store, back.image)).toBe("photo");
    expect(await textOf(store, back.pieces[0].cutout!)).toBe("cutout");
    await store.deleteOutfit(o.id);
    expect(fake.files.size).toBe(0);
  });

  it("restores the pictures when a deletion is undone", async () => {
    const o = outfit();
    await (await signIn("ann@example.com")).store.saveOutfit(o);
    const { store } = await signIn("ann@example.com");
    const [back] = await store.loadOutfits();
    await store.deleteOutfit(o.id);
    await store.saveOutfit(back);
    const fresh = (await signIn("ann@example.com")).store;
    const [again] = await fresh.loadOutfits();
    expect(await textOf(fresh, again.image)).toBe("photo");
    expect(await textOf(fresh, again.pieces[0].cutout!)).toBe("cutout");
    await fresh.deleteOutfit(o.id);
  });

  it("gives a closet item its own picture, which outlives the outfit", async () => {
    const o = outfit();
    await (await signIn("ann@example.com")).store.saveOutfit(o);
    const { store } = await signIn("ann@example.com");
    const item = toItem((await store.loadOutfits())[0].pieces[0]);
    await store.saveItem(item);
    await store.deleteOutfit(o.id);
    const fresh = (await signIn("ann@example.com")).store;
    const [mine] = await fresh.loadCloset();
    expect(await textOf(fresh, mine.cutout!)).toBe("cutout");
    await fresh.deleteItem(item.id);
    expect(fake.files.size).toBe(0);
  });

  it("never shows one person another's things", async () => {
    const o = outfit();
    const a = await signIn("ann@example.com");
    const b = await signIn("bob@example.com");
    expect([a.id, b.id]).toEqual([ann, bob]);
    await a.store.saveOutfit(o);
    expect(await b.store.loadOutfits()).toEqual([]);
    await expect(b.store.picture({ path: `${ann}/${o.id}/photo` })).rejects.toBeTruthy();
    await expect(accountStore(b.db, ann).saveOutfit({ ...o, id: crypto.randomUUID() })).rejects.toBeTruthy();
    await accountStore(b.db, ann).deleteOutfit(o.id);
    expect(await a.store.loadOutfits()).toHaveLength(1);
    expect(fake.files.size).toBe(2);
  });
});
