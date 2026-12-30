# Design

*Kosh* (कोश) means treasury. The look comes from **Indian banknotes**: their colours and the fine engraved line patterns called guilloche.

## The idea

**Every account is a note.** Each gets a colour from a real rupee note and its own line pattern, generated from its ID so no two match. Home opens with these notes stacked like cash in a wallet. Tap one to pull it out.

That stack is the one bold thing. Everything else is quiet: plain surfaces, clear type, no gradients, no glass, no glow.

Structure on Home (balances, then dues, then recent activity) leans on [Monarch's dashboard](https://21st.dev/ref/live-screen-monarch/da0ca0c1f9dd41bb).

## Colour

Text and background pairs below were calculated to be at least 5:1.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `ground` | `#E6EAE8` | `#10261F` | App background |
| `surface` | `#FFFFFF` | `#1A342C` | Sheets, lists |
| `ink` | `#14312D` | `#EAF0ED` | Text |
| `muted` | `#50665F` | `#9DB3AA` | Secondary text |
| `action` | `#F4B41A` | `#F4B41A` | Main button, text always `#14312D` |
| `in` | `#0B6B45` | `#63CF9B` | Money in |
| `alert` | `#A81E62` | `#F58DBE` | Overdue, errors, **Check this** |

**Spending is not red.** Buying lunch isn't an error. Money out is plain `ink` with a minus sign, money in is green with a plus.

### Note colours

| Note | Fill | Text |
| --- | --- | --- |
| ₹10 | `#7A4B32` | white |
| ₹20 | `#C9CF4A` | ink |
| ₹50 | `#0E7490` | white |
| ₹100 | `#B7A6DC` | ink |
| ₹200 | `#F4B41A` | ink |
| ₹500 | `#5F6B66` | white |
| ₹2000 | `#A81E62` | white |

Colours are inspired by the notes. Never copy a real note's artwork, portrait or emblem.

## Type

**Anek Latin**, a variable font by the Indian foundry Ek Type, for everything, bundled with the app. It includes ₹ and equal-width figures (`tnum`), and its width axis gives contrast without a second family.

| Style | Size / line | Weight, width |
| --- | --- | --- |
| Amount, large | 44 / 48 | 600, 85 |
| Title | 24 / 30 | 600, 100 |
| Row, body | 16 / 24 | 450, 100 |
| Small | 14 / 20 | 450, 100 |

Turn on `tnum` for every amount. Group digits the Indian way: ₹1,00,000. Show paise only when they aren't zero.

## Layout

Left-aligned throughout, amounts right-aligned in lists. Spacing in steps of 4. Notes have 14 px corners, sheets 20, buttons 12, list rows none.

```
┌──────────────────────────┐   Tabs
│ December             (●) │   Home · Activity · People · Accounts
│ ┌──────────────────────┐ │   with an Add button in the middle
│ │ Cash          ₹2,340 │ │
│ ├──────────────────────┤ │   Desktop
│ │ SBI          ₹18,200 │ │   Tabs become a left rail; notes sit on
│ ├──────────────────────┤ │   the left, activity on the right
│ │ HDFC  ~~~~~~~~~~~~~  │ │
│ │ ₹64,120    ~~~~~~~~  │ │
│ └──────────────────────┘ │
│ Needs you                │
│ Card bill ₹8,450   5 Jan │
│ Aman owes ₹800    3 days │
│                          │
│ In ₹52,000  Out ₹31,480  │
│ ▇▇▇▇▇▇▇▇▇▇▇▇▇▇           │
│                          │
│ Today                    │
│ Sharma Store     −₹249.50│
│ [Home][Act](+)[Ppl][Acc] │
└──────────────────────────┘
```

| Screen | Purpose |
| --- | --- |
| Home | Where the money is, what needs you, recent entries |
| Activity | All entries by day, search, filters, spending by category |
| Add | Amount pad first, then account and category |
| Capture sheet | Check a shared payment |
| People | Who owes whom, history, settle up |
| Accounts | Each account; for cards the due amount, due date and limit |
| Settings | Devices, app lock, categories, remembered shops, export |

## Motion

- **Pulling a note from the stack:** 280 ms, follows the finger.
- **Saving a capture:** the sheet folds down into its account's note, which shows the new balance. This is the signature moment.
- Everything else is 150–200 ms and only answers a tap. With reduced motion on, use a simple fade.

## Wording

Plain verbs, sentence case. A button keeps its name through the flow: **Save** leads to "Saved".

| Moment | Text |
| --- | --- |
| No accounts | Add your first account to see your money here. |
| Shared twice | Already saved on 12 Dec. View entry |
| Couldn't read | No amount found in this image. Type it in, or share the payment text. |
| Offline | Saved on this phone. It will sync when you're online. |
| Failed payment | This payment failed, so there's nothing to save. |

## Always

- Touch targets at least 48 px, visible keyboard focus, labels on every icon.
- Line patterns stay faint behind text and are hidden from screen readers.
- Colour never carries meaning alone.
- Every screen has loading, empty, error and offline states.
- Works from 320 px wide, with large system text, and clear of the notch and gesture bar.
- An eye button hides all amounts, for use in public.
