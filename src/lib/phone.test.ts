import { describe, expect, it } from "vitest";
import { isCompletePhone, normalizePhone } from "./phone";

describe("phone numbers", () => {
  it("stores every way of writing a Nigerian mobile the same", () => {
    for (const raw of ["08031234567", "0803 123 4567", "+234 803 123 4567", "2348031234567", "8031234567", "+234 0803 123 4567", "23408031234567"]) {
      expect(normalizePhone(raw), raw).toBe("+2348031234567");
      expect(isCompletePhone(raw), raw).toBe(true);
    }
  });

  it("refuses numbers with digits missing or too many at sign-up", () => {
    for (const raw of ["0803123456", "080312345678", "+234803123456", "1234567", "12345678901", "hello"]) expect(isCompletePhone(raw), raw).toBe(false);
  });

  it("still accepts a foreign number", () => {
    expect(isCompletePhone("+44 7911 123456")).toBe(true);
  });
});
