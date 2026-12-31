# Basket email voice

How Basket sounds when it writes to customers. Set in December 2026 after reading the consumer emails in the founder's inbox, mainly Misfits Market and Chowdeck.

**In one line:** a friend who knows food, writing one short, warm letter.

## What we took from others

- **Misfits Market:** one idea per email, one witty line, one big produce picture, one button. The humour is about the food, never about the reader.
- **Chowdeck:** it sounds like someone in Lagos wrote it. First names, a real sign-off, the news in the first two lines.
- **What we leave out:** countdowns, "last chance", emoji in the subject, five offers at once.

## The rules

1. **One email, one thing to do.** The same button may appear twice. A second, different button may not.
2. **Say the news first.** Someone who reads only the headline should know what they got.
3. **Short words, short sentences.** If it sounds odd read aloud, rewrite it.
4. **One small joke, then get on with it.** Dry, and about fruit, traffic or the market. Never about anyone's body, weight or money.
5. **Show the number.** "₦2,050, yours ₦1,550" beats "amazing savings". Take prices from the live shop and date them.
6. **Say the catch plainly.** Limits, fees and closed days go in the email, not in a link.
7. **Produce is the hero.** Fruit, vegetables and nice ways to eat them. Not calories, not dieting.
8. **No pressure.** We remind, we don't chase.

## Say this, not that

| Say | Not |
| --- | --- |
| Your first basket just got cheaper | 🔥 HUGE savings inside! |
| Already switched on. No code. | Activate your exclusive offer now |
| Same food. Smaller number. | Unbeatable prices on quality produce |
| If something isn't right, we replace it | We are committed to customer satisfaction |
| These prices are for your first order | Terms and conditions apply |

## The parts

- **Subject:** under 45 characters, sentence case, first name only when it reads naturally.
- **Preview line:** finishes the subject's thought. It never repeats it.
- **Headline:** two short lines, in Dr Kabel, drawn as a picture with alt text.
- **Opening:** "Hi Ada," then why we're writing.
- **Sign-off:** "Eat well, The Basket team".
- **Footer:** how to reach a person, why they got this, how to stop it.

## Light and dark

Nobody can tell from an email address who uses dark mode, so we send one email holding both looks. Apple Mail and others switch by themselves. Gmail doesn't tell us, so it shows the light one and may tint it, which is why headlines and art are pictures with their own background.

- **Light:** white page, sunburst band, sky illustrations, black button.
- **Dark:** midnight page, sunburst headline, night-sky illustrations, sunburst button.

## Illustrations

House style: `public/assets/illustrations/hero/CREDITS.txt`. Generated in ChatGPT with the homepage hero as reference, then traced to vector in VectorCraft. The dark look is the same vector with two colours changed: sky `#d1eafd` to `#14294a`, shadow `#a9c8e6` to `#0a1830`. Show only produce we sell.

First use: `src/lib/emails/event-offer.ts`.
