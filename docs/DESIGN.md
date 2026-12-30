# Design

*Kosh* (कोश) means treasury. The look is **Indian banknotes under a UV lamp**: the lamp a bank teller uses to see whether a note is real, where the fine engraved lines (guilloche) and the security thread light up.

## The idea

**Every account is a note.** Each gets a colour from a real rupee note and its own line pattern, generated from its ID so no two match. The lines glow, unwind once when a note appears, and slide when you touch it. The dashed thread shifts from green to blue as it moves, like the one in a real ₹500 note.

The notes are the one bold thing. Everything around them is quiet: plain surfaces, clear type, no gradients as decoration, no glass.

Two looks, chosen in Settings: **UV light** (dark, the default) and **Daylight**, for reading in the sun.

## Colour

Text pairs were calculated: at least 5.5:1 on both backgrounds. `edge`, for outlines of controls, is at least 3:1.

| Token | UV light | Daylight | Use |
| --- | --- | --- | --- |
| `ground` | `#0F1038` | `#E9EBF7` | App background |
| `surface` | `#1B1D55` | `#FFFFFF` | Lists, switches, tab bar |
| `ink` | `#F0F1FF` | `#10123F` | Text |
| `muted` | `#B0B4E3` | `#50547F` | Secondary text |
| `edge` | `#7378C4` | `#7A7FAE` | Outlines of fields and quiet buttons |
| `action` | `#FFC02E` | `#FFC02E` | Main button and current tab, text always `#10123F` |
| `in` | `#5FE3A1` | `#0B6B45` | Money in |
| `alert` | `#FF94BD` | `#A81E62` | Overdue, errors, **Check this** |

**Spending is not red.** Buying lunch isn't an error. Money out is plain `ink` with a minus sign, money in is green with a plus.

### Note colours

In daylight a note is filled with its colour. Under UV it is a dark shade of its glow, and only the lines are bright.

| Note | Daylight fill, text | UV glow |
| --- | --- | --- |
| ₹10 | `#7A4B32`, white | `#FF9E6B` |
| ₹20 | `#C9CF4A`, ink | `#E5F25A` |
| ₹50 | `#0E7490`, white | `#3FE0F0` |
| ₹100 | `#B7A6DC`, ink | `#B79CFF` |
| ₹200 | `#F4B41A`, ink | `#FFC02E` |
| ₹500 | `#5F6B66`, white | `#8CF0B4` |
| ₹2000 | `#A81E62`, white | `#FF6FB5` |

Colours are inspired by the notes. Never copy a real note's artwork, portrait or emblem.

## Type

**Anek Latin**, a variable font by the Indian foundry Ek Type, for everything, bundled with the app. It includes ₹ and equal-width figures (`tnum`), and its width axis gives contrast without a second family.

| Style | Size / line | Weight, width |
| --- | --- | --- |
| Amount, large | 44 / 48 | 600, 85 |
| Page title | 34 / 37 | 700, 118 |
| Section title | 20 / 25 | 650, 110 |
| Row, body | 16 / 24 | 450, 100 |
| Small | 14 / 20 | 450, 100 |

Turn on `tnum` for every amount. Group digits the Indian way: ₹1,00,000. Show paise only when they aren't zero.

## Layout

Left-aligned throughout, amounts right-aligned in lists. Spacing in steps of 4. Notes have 18 px corners, lists and the floating tab bar 28, buttons 16, list rows none.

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
| Check and save | Check a shared payment |
| Saved cards | Card numbers, locked with a card password |
| People | Who owes whom, history, settle up |
| Accounts | Each account; for cards the due amount, due date and limit |
| Settings | Devices, app lock, categories, remembered shops, export |

## Motion

- **A note appearing:** its lines unwind for about a second, then stop. Nothing moves on its own after that, which also saves battery.
- **Touching a note:** the lines and thread follow the finger.
- **Pulling a note from the stack:** 280 ms, follows the finger.
- **Saving:** goes back to where the person was, with a short message showing the new balance.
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
- Words sit beside or below the engraved flower, never on it. Patterns are hidden from screen readers.
- Colour never carries meaning alone.
- Every screen has loading, empty, error and offline states.
- Works from 320 px wide, with large system text, and clear of the notch and gesture bar.
- An eye button hides all amounts, for use in public.

## No popups

Decided on 30 December 2026. Every action opens its own page with its own address and a back arrow. Questions such as "Delete this payment?" are asked on the page itself. On a phone, a page for doing one thing hides the tab bar. Pages are listed in `apps/web/src/main.tsx`.
