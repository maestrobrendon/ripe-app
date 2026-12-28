/*
 * The email to the people who signed up at our event on 27 December 2026:
 * their first basket is at member prices, once. Not part of the shared
 * layout (lib/email-layout.ts) because it's a letter with pictures, not a
 * receipt. How it should sound: docs/email-voice.md.
 *
 * Three looks. "auto" is the one to send: it opens light, and turns dark by
 * itself where the mail app tells us (Apple Mail and others). "light" and
 * "dark" are fixed.
 */

export type EventOfferLook = "light" | "dark" | "auto";

const ORIGIN = "https://www.getbasket.ng";
const BASKET = `${ORIGIN}/basket`;
const BODY = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Helvetica, Arial, sans-serif";
const DISPLAY = "'Arial Black', 'Arial Bold', Gadget, Arial, sans-serif";

const LOOKS = {
  light: { page: "#ffffff", band: "#ffd731", ink: "#000000", soft: "#565656", card: "#d1eafd", cardSoft: "#3f5566", line: "#a9c8e6", button: "#000000", buttonInk: "#ffffff" },
  dark: { page: "#0b1220", band: "#0b1220", ink: "#ffffff", soft: "#aab6c8", card: "#14294a", cardSoft: "#aebfd6", line: "#2b4570", button: "#ffd731", buttonInk: "#000000" },
} as const;

/** Prices from the live shop on 28 December 2026. Check them again before sending. */
export const EVENT_OFFER_PRICES: { slug: string; label: string; standard: number; member: number }[] = [
  { slug: "pineapple", label: "Pineapple", standard: 2050, member: 1550 },
  { slug: "tomato", label: "Tomatoes, 1kg", standard: 1700, member: 1200 },
  { slug: "ugu", label: "Ugu, 250g", standard: 750, member: 500 },
  { slug: "mango", label: "Mango", standard: 600, member: 450 },
  { slug: "plantain", label: "Plantain", standard: 380, member: 280 },
];

const NICE = [
  { img: "checked", title: "A person checks it", body: "Every piece is looked over before it leaves us. If something isn't right, we replace it. We don't send it and hope." },
  { img: "box", title: "It comes to you", body: "Thursday, Friday or Saturday, 9am to 5pm, depending on your area. The market will be fine without you." },
  { img: "bowl", title: "You'll know what to make", body: "There are recipes for what's in your basket, so the pineapple gets eaten, not admired." },
];

const KNOW = [
  ["One basket, one time.", "These prices are for your first order. After that, membership is ₦4,500 a month if you'd like to keep them."],
  ["Nothing is automatic.", "We never charge you by surprise. You confirm your basket, then pay by card, transfer or USSD."],
  ["We're off on New Year's Day.", "If your area is a Friday one, your first delivery is Friday 8 January."],
];

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** "Ada" from "ada obi"; "there" when the name isn't one we can greet with. */
export function greetingName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  if (!/^\p{L}[\p{L}'’-]{1,19}$/u.test(first)) return "there";
  return first === first.toLowerCase() || first === first.toUpperCase() ? first[0].toUpperCase() + first.slice(1).toLowerCase() : first;
}

export function eventOfferEmail({ name, look = "auto", images = `${ORIGIN}/email/event` }: { name: string; look?: EventOfferLook; images?: string | ((file: string) => string) }) {
  const src = typeof images === "function" ? images : (file: string) => `${images}/${file}`;
  const base = look === "dark" ? "dark" : "light";
  const c = LOOKS[base];
  const hi = greetingName(name);
  const subject = hi === "there" ? "Your first basket just got cheaper" : `${hi}, your first basket just got cheaper`;
  const preheader = "Member prices, already switched on. No code, nothing to claim.";

  /** A picture; in "auto", both versions, one hidden. `size` is the drawn width and height. */
  const pic = (file: string, alt: string, [w, h]: [number, number], style = "width:100%;height:auto") => {
    const one = (k: "light" | "dark", cls: string, extra: string) =>
      `<img${cls} src="${src(`${file}-${k}.png`)}" width="${w}" height="${h}" alt="${esc(alt)}" style="display:block;border:0;outline:none;max-width:${w}px;${style};font-family:${DISPLAY};font-size:22px;line-height:1.2;color:${c.ink};${extra}">`;
    if (look !== "auto") return one(base, "", "");
    return `${one("light", ' class="l"', "")}<!--[if !mso]><!--><div class="d" style="display:none;max-height:0;overflow:hidden">${one("dark", "", "")}</div><!--<![endif]-->`;
  };
  const p = (html: string, extra = "") => `<p class="ink" style="margin:0 0 16px;font-family:${BODY};font-size:17px;line-height:1.55;color:${c.ink};${extra}">${html}</p>`;
  const button = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="btn" align="center" bgcolor="${c.button}" style="border-radius:999px;background:${c.button}"><a class="btn-ink" href="${BASKET}" style="display:inline-block;padding:18px 34px;font-family:${BODY};font-size:17px;font-weight:700;line-height:1;color:${c.buttonInk};text-decoration:none;border-radius:999px">Open my basket</a></td></tr></table>`;

  const total = (k: "standard" | "member") => EVENT_OFFER_PRICES.reduce((sum, r) => sum + r[k], 0);
  const saved = total("standard") - total("member");
  const cell = `font-family:${BODY};font-size:16px;line-height:1.3;color:${c.ink}`;
  const priceRow = (r: (typeof EVENT_OFFER_PRICES)[number]) =>
    `<tr><td class="ink line" style="${cell};padding:12px 8px 12px 0;border-bottom:1px solid ${c.line}">${esc(r.label)}</td><td class="card-soft line" align="right" style="${cell};color:${c.cardSoft};padding:12px 0;border-bottom:1px solid ${c.line};white-space:nowrap"><s>${naira(r.standard)}</s></td><td class="ink line" align="right" width="84" style="${cell};font-weight:700;padding:12px 0;border-bottom:1px solid ${c.line};white-space:nowrap">${naira(r.member)}</td></tr>`;

  const nice = NICE.map(
    (n) => `<tr><td width="140" valign="middle" class="spot" style="padding:0 0 20px;width:140px">${pic(n.img, "", [140, 140])}</td><td valign="middle" class="spot-text" style="padding:0 0 20px 22px"><p class="ink" style="margin:0 0 5px;font-family:${BODY};font-size:19px;font-weight:700;line-height:1.25;color:${c.ink}">${esc(n.title)}</p><p class="soft" style="margin:0;font-family:${BODY};font-size:16px;line-height:1.5;color:${c.soft}">${esc(n.body)}</p></td></tr>`,
  ).join("");

  const d = LOOKS.dark;
  const auto = `
  @media (prefers-color-scheme: dark) {
    .page { background: ${d.page} !important; }
    .ink { color: ${d.ink} !important; }
    .soft, .soft a { color: ${d.soft} !important; }
    .card { background: ${d.card} !important; }
    .card-soft { color: ${d.cardSoft} !important; }
    .line { border-color: ${d.line} !important; }
    .btn { background: ${d.button} !important; }
    .btn-ink { color: ${d.buttonInk} !important; }
    .l { display: none !important; }
    .d { display: block !important; max-height: none !important; overflow: visible !important; }
  }`;
  const schemes = look === "auto" ? "light dark" : look;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="${schemes}">
<meta name="supported-color-schemes" content="${schemes}">
<title>${esc(subject)}</title>
<style>
  :root { color-scheme: ${schemes}; }
  @media (max-width: 520px) {
    .pad { padding-left: 22px !important; padding-right: 22px !important; }
    .card { padding: 24px 20px 20px !important; }
    .spot { width: 108px !important; }
    .spot-text { padding-left: 16px !important; }
  }${look === "auto" ? auto : ""}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:${c.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="page" bgcolor="${c.page}" style="background:${c.page}">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
    <tr><td style="font-size:0;line-height:0"><a href="${BASKET}" style="text-decoration:none">${pic("top", "BasketNG. Member prices. No membership.", [600, 264])}</a></td></tr>
    <tr><td style="font-size:0;line-height:0"><a href="${BASKET}" style="text-decoration:none">${pic("hero", "A woven basket full of mangoes, pawpaw, pineapple, plantain, tomatoes, peppers and ugu, with a hand adding one more lime.", [600, 400])}</a></td></tr>
    <tr><td class="pad" style="padding:36px 32px 8px">
      ${p(`Hi ${esc(hi)},`)}
      ${p("Thank you for signing up at our event on Sunday. We wanted to say it with fruit, but email isn't there yet.")}
      ${p("So your first basket is at member prices instead. That's close to what we pay at the market ourselves, and it's normally only for people with a membership. You don't need one.")}
      ${p("<strong>It's already switched on.</strong> If you've picked your food, the new prices are in your basket now. No code, nothing to claim.", "margin-bottom:26px")}
      ${button}
    </td></tr>
    <tr><td class="pad" style="padding:44px 32px 0">
      ${pic("same-food", "Same food. Smaller number.", [480, 88])}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px"><tr><td class="card" bgcolor="${c.card}" style="background:${c.card};border-radius:28px;padding:26px 28px 22px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td></td><td class="card-soft" align="right" style="font-family:${BODY};font-size:13px;color:${c.cardSoft};padding-bottom:4px">Normal</td><td class="ink" align="right" width="84" style="font-family:${BODY};font-size:13px;font-weight:700;color:${c.ink};padding-bottom:4px">Yours</td></tr>
          ${EVENT_OFFER_PRICES.map(priceRow).join("\n          ")}
          <tr><td class="ink" style="${cell};font-weight:700;font-size:18px;padding:16px 8px 0 0">You keep ${naira(saved)}</td><td class="card-soft" align="right" style="${cell};color:${c.cardSoft};padding-top:16px;white-space:nowrap"><s>${naira(total("standard"))}</s></td><td class="ink" align="right" width="84" style="${cell};font-weight:700;font-size:18px;padding-top:16px;white-space:nowrap">${naira(total("member"))}</td></tr>
        </table>
        <p class="card-soft" style="margin:16px 0 0;font-family:${BODY};font-size:13px;line-height:1.5;color:${c.cardSoft}">Shop prices on 28 December 2026. Delivery is extra and depends on your area.</p>
      </td></tr></table>
    </td></tr>
    <tr><td class="pad" style="padding:48px 32px 0">
      ${pic("the-rest", "The rest of it is nice too.", [480, 88])}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px">${nice}</table>
    </td></tr>
    <tr><td class="pad" style="padding:20px 32px 0">
      <p class="ink" style="margin:0 0 12px;font-family:${BODY};font-size:19px;font-weight:700;line-height:1.25;color:${c.ink}">Good to know</p>
      ${KNOW.map(([a, b]) => `<p class="soft" style="margin:0 0 10px;font-family:${BODY};font-size:15px;line-height:1.55;color:${c.soft}"><strong class="ink" style="color:${c.ink}">${esc(a)}</strong> ${esc(b)}</p>`).join("\n      ")}
      ${p("Eat well,<br>The Basket team", "margin:26px 0 26px")}
      ${button}
    </td></tr>
    <tr><td class="pad soft" style="padding:44px 32px 40px;font-family:${BODY};font-size:13px;line-height:1.6;color:${c.soft}">
      Questions? Reply to this email and a person will answer.<br>
      BasketNG &middot; Fresh fruit and veg, delivered across Lagos &middot; <a href="${ORIGIN}" style="color:${c.soft}">getbasket.ng</a><br>
      You're getting this because you signed up at our event. <a href="${ORIGIN}/account" style="color:${c.soft}">Turn off emails in your account</a>, or reply &ldquo;stop&rdquo;.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    "Member prices. No membership.",
    `Hi ${hi},`,
    "Thank you for signing up at our event on Sunday. We wanted to say it with fruit, but email isn't there yet.",
    "So your first basket is at member prices instead. That's close to what we pay at the market ourselves, and it's normally only for people with a membership. You don't need one.",
    "It's already switched on. If you've picked your food, the new prices are in your basket now. No code, nothing to claim.",
    `Open my basket: ${BASKET}`,
    `SAME FOOD. SMALLER NUMBER.\n${EVENT_OFFER_PRICES.map((r) => `${r.label}: ${naira(r.member)} (normally ${naira(r.standard)})`).join("\n")}\nTogether: ${naira(total("member"))} instead of ${naira(total("standard"))}. You keep ${naira(saved)}.\nShop prices on 28 December 2026. Delivery is extra and depends on your area.`,
    `THE REST OF IT IS NICE TOO.\n${NICE.map((n) => `${n.title}. ${n.body}`).join("\n")}`,
    `GOOD TO KNOW\n${KNOW.map(([a, b]) => `${a} ${b}`).join("\n")}`,
    "Eat well,\nThe Basket team",
    `Questions? Reply to this email and a person will answer.\nBasketNG, ${ORIGIN}\nYou're getting this because you signed up at our event. Turn off emails at ${ORIGIN}/account, or reply "stop".`,
  ].join("\n\n");

  return { subject, html, text };
}
