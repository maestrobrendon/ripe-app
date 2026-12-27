import { describe, expect, it } from "vitest";
import { SETTING_SCHEMAS } from "./site-settings-schema";
import { currentPerks } from "./plan-copy";

describe("support WhatsApp number", () => {
  const read = (whatsapp: string) => SETTING_SCHEMAS.support.safeParse({ whatsapp, email: "hello@getbasket.ng" });

  it("saves a local number the way wa.me links need it", () => {
    for (const raw of ["0803 123 4567", "08031234567", "+234 803 123 4567", "2348031234567"]) expect(read(raw).data?.whatsapp, raw).toBe("2348031234567");
  });

  it("refuses something that isn't a phone number", () => {
    for (const raw of ["", "hello", "12345"]) expect(read(raw).success, raw).toBe(false);
  });
});

describe("plan perks", () => {
  it("never promises paying on arrival", () => {
    expect(currentPerks(["Confirm in a tap and pay when it arrives. Nothing is charged automatically", "Member prices"])).toEqual(["Confirm and pay in a tap. Nothing is charged automatically", "Member prices"]);
  });
});
