import { expect, it } from "vitest";
import { check, problemFrom } from "./claude";

const good = { type: "mini skirt", color: "blue", pattern: "solid", style: "casual", material: "unsure", note: "High waist", box: [0.2, 0.6, 0.7, 1.2] };

it("turns an answer into pieces", () => {
  const [p] = check({ pieces: [good] });
  expect(p).toMatchObject({ group: "skirt", type: "mini skirt", colorName: "blue", material: "", note: "High waist" });
  expect(p.box.y + p.box.h).toBeCloseTo(1); // kept inside the photo
});
it("drops pieces the app can't use", () => {
  const bad = [{ ...good, type: "spaceship" }, { ...good, color: "plaid" }, { ...good, box: [0.5, 0.5, 0.5, 0.5] }, { ...good, box: ["x", 0, 1, 1] }, null];
  expect(check({ pieces: bad })).toEqual([]);
  expect(() => check({})).toThrow();
});
it("tells apart why Claude didn't answer", () => {
  expect(problemFrom("You've hit your limit, resets 3pm")).toBe("limit");
  expect(problemFrom("Not logged in. Please run /login")).toBe("signed-out");
  expect(problemFrom("Overloaded")).toBe("failed");
});
