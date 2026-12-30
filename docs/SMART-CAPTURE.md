# Smart capture

> **As built, 30 December 2026.** `SharedPlugin.java` reads pictures with ML Kit's Latin model on the phone and never copies them. The reader is `packages/core/src/read-payment.ts` and the matching is `apps/web/src/lib/capture.ts`. There is one careful general reader, not one per app. ₹ is recognised by its shape (`RupeeSign.java`), because the text reader writes 7, 1 or nothing for it. The BHIM and Samsung Wallet layouts in its tests follow real screenshots with made-up details; the others are invented, so no accuracy is claimed yet. Every capture is checked by the person before it's saved. ML Kit itself may send Google usage statistics, never the picture.

You pay, tap **Share** in the UPI app and pick Kosh. A filled-in sheet opens. You tap **Save**.

## Steps

```
Share ─► get text ─► find fields ─► match account ─► check duplicate ─► confirm ─► save
         image: ML Kit                & category                        sheet      (offline ok)
         text: as is
```

Everything before saving happens on the phone, without internet.

## 1. Get the text

Android gives Kosh text or an image. Images go through ML Kit with the Latin script model, and the plugin's copy of the image is deleted once it has been read. Several images shared together become several captures. Of a PDF, the first page is read the same way. A picture without a background is tried again on white and on black. "Read a screenshot" on the add page opens the phone's own picker, for apps whose share list doesn't show Kosh.

The website has no share target in v1. It has a **Paste payment text** box using the same parser.

## 2. Find the fields

One reader per known app layout, then a general reader if none fits. Each is a pure function in `packages/core`: text in, fields and confidence out.

| Field | How it's found |
| --- | --- |
| Amount | Number with ₹, Rs or INR, in the main position for that layout |
| Direction | "Paid to", "Sent to", "debited" / "Received from", "credited" |
| Status | "Successful", "Pending", "Failed" |
| Other side | Name and UPI ID after "To" or "From" |
| Date and time | The receipt's own date; the share time only as a marked guess |
| Reference | The 12-digit UPI reference (also called UTR or RRN), and the app's own transaction ID |
| Your account | Bank name and last four digits |

### Traps to handle

- **₹ read as a digit.** Text recognition can turn `₹500` into `2500` or `7500`. If no ₹ was recognised beside the amount, compare it with the amount in words when present. Otherwise mark the amount **Check this** and require a tap on it.
- **Failed and pending payments.** Failed: nothing to save, and Kosh says so. Pending: held until you confirm it went through.
- **Other numbers on screen**: cashback, balance, phone numbers, ads.
- **Indian number format**: `1,00,000.00`.
- **OTP messages**: refused and not stored.
- **Payment requests**: a request isn't a payment.

## 3. Match account and category

- **Account:** last four digits or UPI ID, from `account_hints`. If there's no match, the sheet asks and remembers the answer.
- **Person or shop:** if the other side is someone in People, Kosh asks whether it's lending, repayment or an expense.
- **Category:** the last one you chose for that shop, then a small built-in list of common Indian merchants, then blank.

Learning is a plain lookup table you can view and edit. No AI model is involved.

## 4. Check for duplicates

| Case | Result |
| --- | --- |
| Same reference, same direction | "Already saved", with a link to the entry |
| Same reference, one debit and one credit, both your accounts | Merged into one transfer |
| No reference; same amount and account within 10 minutes | Asks: same payment or a new one? |

The server checks references again when the entry syncs.

## 5. Confirm

```
┌──────────────────────────────┐
│ Paid                         │
│ ₹249.50                      │
│ Sharma General Store         │
│                              │
│ From       HDFC 4821       › │
│ Category   Groceries       › │
│ When       Today, 6:42 pm  › │
│                              │
│ Split     Lent     Transfer  │
│                              │
│ [           Save           ] │
└──────────────────────────────┘
```

Uncertain fields say **Check this** and have an outline, so colour isn't the only signal. Closing the sheet keeps the capture under **Needs you** on Home.

Saving without the sheet can become an optional setting once the parser has proven itself on real receipts. It would apply only when amount, direction, date, reference and account were all certain.

## Testing

The layouts above are assumptions until checked against real receipts, so **sample receipts are needed before the parser is written**: about five for each app you use, covering paid, received, failed, a person, a shop and a card.

- Real receipts stay on your computer in `samples/`, which git ignores.
- Tests use the recognised text with names, UPI IDs, account digits and references replaced.
- Each parser bug adds a failing test before the fix.
- Reported separately: amounts right, amounts wrong but flagged, amounts **wrong and not flagged**. The last must be zero.

## Later: automatic capture

Reading payment notifications would remove the share step. It needs notification access, which also exposes OTPs and private messages, and which Android restricts for sideloaded apps. If added, it will be off by default and limited to apps you pick.
