import { expect, test } from "vitest";
import { cn } from "@/lib/utils";

test("cn joins class names and lets the later spacing class win", () => {
  expect(cn("px-2", "px-4")).toBe("px-4");
});
