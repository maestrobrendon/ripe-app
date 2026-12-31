import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/site-settings", () => ({ getSiteSettings: async () => ({ support: { email: "hello@getbasket.ng" } }) }));

import { sendEmail } from "./email";

const mail = { to: "a@example.com", subject: "s", html: "h", text: "t" };

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("tries once more when too many went out at once, and only then", async () => {
  const send = vi.fn().mockResolvedValueOnce(new Response("", { status: 429 })).mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", send);
  expect(await sendEmail(mail)).toBe(true);
  expect(send).toHaveBeenCalledTimes(2);

  // Anything else might have been sent, so it isn't repeated.
  const fail = vi.fn().mockResolvedValue(new Response("", { status: 500 }));
  vi.stubGlobal("fetch", fail);
  expect(await sendEmail(mail)).toBe(false);
  expect(fail).toHaveBeenCalledTimes(1);
});
