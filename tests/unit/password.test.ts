import { describe, expect, test } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

describe("password hashing", () => {
  test("hashes and verifies matching passwords", async () => {
    const hash = await hashPassword("HostelFlow#2026");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("HostelFlow#2026", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  test("rejects malformed hashes safely", async () => {
    expect(await verifyPassword("anything", "plain-text")).toBe(false);
    expect(await verifyPassword("anything", "scrypt$abc$def")).toBe(false);
  });
});
