# Optional AI

Added after you said AI may be used **if needed**, through free APIs: NVIDIA NIM, OpenRouter and Google Gemini. Terms read 30 December 2026.

## Verdict

**Version 1 doesn't need it.** Fixed rules read receipts better where it matters, because they can't make up a number. When added, AI should suggest a **category for a shop name**, and nothing more, on these free tiers.

## What the free tiers allow

| Service | Free limits | What the terms say | Receipts or statements? |
| --- | --- | --- | --- |
| [Gemini API, unpaid](https://ai.google.dev/gemini-api/terms) | Vary by model | Content is used to improve Google products and human reviewers may read it. "**Do not submit sensitive, confidential, or personal information to the Unpaid Services.**" | **No** |
| [NVIDIA API Catalog trial](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf) | Vary by model, not published | "Limited trial purposes only", **not in production**. You agree not to include confidential information or personal data | **No.** Not for a live app at all; fine for experiments with made-up data |
| [OpenRouter `:free` models](https://openrouter.ai/docs/api-reference/limits) | 20 a minute; 50 a day, or 1,000 after buying 10 credits | Depends on the company behind each model. An account setting [blocks those that train on your data](https://openrouter.ai/docs/guides/privacy/provider-logging) | **No** by default |

A receipt holds names, UPI IDs, bank details and spending. Sending it to these would break Kosh's privacy promise and, for two of the three, their terms. Free limits and models can also change or vanish at any time.

## What AI may do

| Job | Allowed? | Sent |
| --- | --- | --- |
| Suggest a category for an unknown **shop** | **Yes, if switched on** | The shop's name and the list of standard categories |
| Help write new receipt readers | Yes, by the developer | Made-up receipts only |
| Read an unknown receipt layout | Only with a **paid or self-run model**, and your consent | Text with names, IDs and references removed |
| Decide an amount, date or account | **Never** | |
| Chat about your finances | No | |

## How it would work

```
shop not known ─► built-in list ─► still unknown ─► AI on? ─► ask ─► suggestion marked "Suggested"
                                                      no ─► you choose
```

1. **Off by default,** switched on by each user, with the exact text that will be sent shown first.
2. **Shops only.** A UPI payment to a person carries a person's name. Kosh asks AI only when the receipt marks a business, or you say it's a shop. Never for anyone in People.
3. **The answer must be one of your categories.** Anything else is ignored. An answer can't touch any other field.
4. **Asked once per shop,** then remembered. A typical month might need a few dozen requests, so free limits are enough.
5. **Your correction always wins,** and isn't sent anywhere.
6. **Kosh works the same without it.** On a limit, error or 5-second wait, the category stays blank and saving is never delayed.
7. Shop names are untrusted text. A shop called "ignore your instructions" can at worst get a wrong category.

## If receipts ever need AI

Every value it returns must **appear word for word in the text read from the image**, pass the same checks as the rules, and be marked **Check this**. That stops invented amounts. A misread digit still gets through, so the user confirms it.

## Where it connects

- One small interface, `suggestCategory(shop, categories)`, with OpenRouter first, then Gemini. Both offer interfaces in the common OpenAI style, so one adapter should cover them; confirm this when building.
- Leave NVIDIA out of the live app. Use it for experiments if you like.
- Calls go through **your server**, so keys never sit inside the APK, where anyone can extract them.
- This is the server's **first outgoing request**. Allow only the chosen addresses, and never let a user supply one. Shop names stay out of logs.
- Each user could bring their own key later. It isn't needed for a few people.

**Priority:** P3. Revisit after Phase 4, if more than 1 in 5 new shops still arrive without a category. **Size:** S.
