# Phase 0 kit

[Index](README.md) · Used by: [Progress, phase 0](09-Progress.md#phase-0-decisions-and-preparation)

Everything needed to run the interviews, brief the lawyer and make the open decisions. The questions are ready to use. No interview or legal advice has happened yet.

| Part | Task | Who does it | Can start |
| --- | --- | --- | --- |
| [1. Shopper interviews](#1-shopper-interviews) | P0-03 | You or a helper | Now |
| [2. Shop owner interviews](#2-shop-owner-interviews) | P0-04 | You or a helper | Now |
| [3. Lawyer brief](#3-lawyer-brief) | P0-01, P0-05 | A lawyer | Now |
| [4. Decisions](#4-decisions) | P0-06 | You | After the shop interviews |
| [5. Sign-off](#5-sign-off) | P0-08 | You | Last |

## Rules for every interview

- Talk to adults only. Each interview takes about 25 minutes.
- Say first: "I'm learning how people shop. There are no wrong answers. You can stop at any time. May I take notes?"
- Record audio only if they agree. Write a number, not a name, in the notes. Don't take or keep their photos.
- Ask about what they **did**, not what they might do. Don't describe Pehlook until the last part.
- Ask in the language they use at home.

## 1. Shopper interviews

**Who: 15 people.** Three from each group: festive shopper, home buyer, family member who advises, vehicle buyer, and first-time smartphone user. Mix ages, budgets and Hindi and English speakers.

**About their last purchase**

1. Tell me about the last thing you bought for yourself or your home that you had to think about.
2. What were you unsure of in the shop?
3. What did you do about it? Did you measure, call someone or send a photo?
4. Who else had a say? How did they see it?
5. Have you bought something that looked different at home, or didn't fit? What did you do?
6. Have you ever left a shop without buying because you weren't sure?

**About their phone**

7. Which apps do you use when shopping? Show me the last one.
8. When did you last scan a QR code? How did it go?
9. Have you put your own photo into an app? How did you feel about it?

**Show the designs** (Home, Scan, Preview and Check Fit in [Stitch](https://stitch.google.com/projects/4943430436014831562))

10. What do you think this does?
11. Point at the preview: is this a real photo? How can you tell?
12. What does "Probably fits. Measure the door first." tell you to do?
13. What would stop you using this?
14. When did you last pay for something inside an app? What was it?

## 2. Shop owner interviews

**Who: 10 owners.** Two each from sarees and fabric, jewellery, furniture, kitchenware, and vehicles or appliances. Include shops with no website.

1. Tell me about the last customer who left without buying. Why did they leave?
2. How often do items come back? What reasons do people give?
3. How do you show an item you don't have in the shop?
4. Do you send photos on WhatsApp? Who does it, and how long does it take each day?
5. How do you keep track of stock and prices?
6. Which paid services do you use now? What do they cost each month?
7. Who in the shop would photograph an item and type its price?

**Show the designs** (Shop Items, Shop Add Item, Shop QR Tag and Shop Insights)

8. What would you use first? What would you never use?
9. How many items would you add in the first week?

**Price.** Ask about a month with 200 customer previews. Let them name each figure before you say any.

10. At what price would it be too expensive to consider?
11. At what price would it seem expensive, but still worth thinking about?
12. At what price would it be good value?
13. At what price would it be so cheap that you'd doubt it?

### Recording what you hear

Fill in one row per person, on the same day.

| No. | Group | Last problem, in their words | What they did about it | Biggest worry | Surprise | Price answers (shops) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |

**What the answers change**

| If you hear | Then |
| --- | --- |
| Fewer than 5 of 15 shoppers describe a real problem with looks, fit or matching | Rethink the main promise before building |
| A user group's problem never comes up | Change that group in [PRD section 4](01-PRD.md#4-users) |
| Several shoppers think a preview is a real photo | Make the "AI preview" label stronger |
| Fewer than 5 of 10 owners would add items themselves | Plan for staff to add the first items |
| Good-value prices are below the costs in section 4 | Change the plans or limits before setting prices |

These cut-offs are proposals. With so few people they show direction, not proof.

## 3. Lawyer brief

**What Pehlook does:** an adult scans a product and uploads their own photo, or a photo of a room. AI makes a picture of the product on them or in the room. Shops can list items and see totals, never who the shopper is.

**Please send with this brief:** the [PRD](01-PRD.md), sections 4, 11 and 13 of the [database design](05-Database-Design.md), the logo, and the draft Privacy and Terms pages.

### Name and logo

1. Can "Pehlook" and the P-eye logo be registered in India? In which classes?
2. Are there similar names, spellings or sounds that create a risk?
3. Who should own the mark, and when should we apply?

### Photos and personal data

4. Is our consent wording enough for each use: making previews, improving accuracy, style suggestions and marketing? Does sharing a preview with family need its own consent?
5. Do body or face photos need extra steps?
6. May an AI provider outside India process these photos? Which contract terms do we need?
7. Is a person's own statement that they are 18 or older enough?
8. A user may upload a photo that shows another person. What must we do?
9. In a family picture, each adult approves from their own phone. Is that record enough?

### Keeping and deleting

10. We plan these periods. Which must change?

| Data | Our plan |
| --- | --- |
| Photos of people | 90 days after last use, or until deleted |
| Generated previews | Until the user deletes them |
| Gift answers | 7 days |
| Activity log | 1 year |
| Backups | 35 days |

11. If a law needs a log kept for a year, what may we keep after someone deletes their account?

### AI pictures

12. Is a visible "AI preview" label plus embedded origin data enough? Must it stay visible when a picture is shared?
13. How fast must we act on a report about an illegal or fake picture? Who must be named as the contact?

### Selling

14. A preview may differ from the real item. What must we say, and who is responsible: Pehlook or the shop?
15. What must we show about prices, tax, refunds and automatic renewal?
16. What must we say about gold rates and jewellery prices?
17. Please write the final Privacy and Terms, in English and Hindi.

**What we need back:** a written answer to each point, the changes needed before launch, and anything that should stop us building now.

## 4. Decisions

### Prices

[System design](02-System-Design.md#6-capacity-and-cost) estimates about ₹10 of AI cost for one finished preview. These are costs, not suggested prices. Servers, support, store fees and tax come on top.

| Item | Previews | AI cost if all are used |
| --- | --- | --- |
| Free previews, one person, one month | 5 | About ₹50 |
| Free previews, 10,000 people, one month | 50,000 | About ₹5 lakh |
| Small pack | 10 | About ₹100 |
| Middle pack | 30 | About ₹300 |
| Large pack | 100 | About ₹1,000 |
| Starter shop plan, one month | 50 | About ₹500 |
| Regular shop plan, one month | 200 | About ₹2,000 |
| Busy shop plan, one month | 600 | About ₹6,000 |

The free allowance is the largest risk: it costs money every month before anyone pays.

### Decision sheet

| Decision | Your answer | Helped by |
| --- | --- | --- |
| Launch city | | Where you can visit shops yourself |
| First 10 shops | | Shop interviews |
| Price of each pack | | Costs above |
| Price of each shop plan | | Shop questions 10 to 13 |
| Free previews each month (now 5) | | Costs above |
| Who builds it, and how many people | | Budget |
| Total budget, and the point at which you stop | | – |
| Monthly limit on AI spending | | Costs above |
| First regional languages for the assistant | | Launch city |

## 5. Sign-off

P0-08 is done when every line is ticked.

- [ ] Shopper findings are recorded and the PRD is updated
- [ ] Shop findings and a price range are recorded
- [ ] The lawyer has answered every question in section 3
- [ ] The database and consent wording match the lawyer's answers
- [ ] The decision sheet is filled in
- [ ] The nine documents have been read and approved by the product owner
