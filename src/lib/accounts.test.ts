import { expect, it } from "vitest";
import { explain } from "./accounts";

it("explains sign-in problems with or without an error code", () => {
  const uninvited = /hasn't been invited/;
  expect(explain({ code: "otp_disabled", message: "" })).toMatch(uninvited);
  expect(explain({ message: "Signups not allowed for otp" })).toMatch(uninvited);
  expect(explain({ message: "Token has expired or is invalid" })).toMatch(/wrong or has expired/);
  expect(explain({ status: 429, message: "" })).toMatch(/Too many/);
  expect(explain({ message: "Failed to fetch" })).toMatch(/connection/);
});
