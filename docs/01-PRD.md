# 1. Product requirements document (PRD)

[Index](README.md) · Next: [System design](02-System-Design.md)

## 1. Summary

Shoppers often can't tell whether a product will suit them, fit their home or work with what they own until after they buy it. Pehlook answers this in the shop, with a preview and calculated checks, and says how sure it is.

All features and product groups launch together in one app. There are no staged versions.

## 2. Problem and opportunity

| Problem | What people do today | What Pehlook does |
| --- | --- | --- |
| "How will it look on me or in my room?" | Imagine it, or ask the shopkeeper | Shows it on their own photo |
| "Will it fit, and can it get inside?" | Guess, or go home to measure | Checks saved measurements and the route in |
| "Will it work with what I have?" | Buy, try and return | Checks it against owned items |
| "What will the family say?" | Send photos on WhatsApp | Collects private votes on real previews |
| "Can I trust this picture?" | No way to know | Labels every fact and compares previews with real items |

Existing apps cover parts of this. Google, Remy and Jachega show clothes on a person; Placely and others place furniture in rooms. The research found none that joins both with in-shop scanning, real measurements and accuracy proof. That research covered public listings only.

## 3. Goals and non-goals

**Goals**

1. Give a trustworthy preview for every supported product group.
2. Answer fit, compatibility and cost questions with calculated evidence.
3. Help families decide together.
4. Let a small shop take part using only a phone.

**Non-goals**

- Taking payment for products. Buying happens in the shop or on the seller's site.
- Previews of anyone under 18.
- Advice on medicines, weapons, helmets or child car seats.
- Promising clothing size or fit from a picture.

## 4. Users

| User | Situation | Main need |
| --- | --- | --- |
| Festive shopper | Buying outfits and jewellery for a wedding | See unstitched fabric and jewellery as a finished look |
| Home buyer | Furnishing a home or kitchen | Know that it fits, works and matches |
| Family member | At home while others shop | Give an opinion without travelling |
| Vehicle buyer | Choosing a car, bike or scooter | Know that it fits the parking space |
| Shop owner | Runs a shop with no website | Show stock on the customer |
| Pehlook staff | Handle reports and quality | Review problems quickly and privately |

These profiles are assumptions to test in interviews (task P0-03).

## 5. Main journey

1. Scan a QR tag, a barcode or the product itself.
2. Confirm the details found, and fill in anything missing.
3. Use a photo of yourself or a saved space.
4. See the preview, its trust labels and what the AI guessed.
5. Compare options and run checks.
6. Ask the family, then shortlist.
7. Buy from the shop or its site.
8. Photograph the real item for a Reality Check.

## 6. Product groups

| Code | Group | Preview type | Must be exact |
| --- | --- | --- | --- |
| `clothing` | Clothing and fabric | Soft | Colour, pattern size, borders |
| `jewellery` | Jewellery | Firm | Real size, stone and metal colour |
| `wearable` | Eyewear, footwear and bags | Firm | Frame width, heel height, bag size |
| `furniture` | Furniture | Firm | Width, height, depth |
| `kitchen` | Kitchenware and utensils | Firm | Base diameter, capacity, material |
| `decor` | Home decor | Firm or surface | Size, hanging height, colour |
| `appliance` | Appliances | Firm | Size, air gap, plug, energy use |
| `vehicle` | Cars, bikes and scooters | Firm | Length, width with mirrors, height, door swing |
| `surface` | Walls, floors and fittings | Surface | Colour, tile size, area |
| `shop_fitting` | Shop fittings and equipment | Firm | Size, walkway width, power |
| `other` | Anything else | Size check only | Three dimensions |

## 7. Functional requirements

Priority: **Must** means the app can't launch without it. **Should** means it is planned for launch, and only the product owner can move it.

### 7.1 Core shopping

| ID | Feature | Done when | Priority |
| --- | --- | --- | --- |
| FR-01 | Product scanning | A shop QR tag opens the exact item. A barcode with no match falls back to a photo without an error. Inferred details say "please check". | Must |
| FR-02 | Photo and camera | On-screen guides show how to stand or frame the room. Dark, blurred or cropped photos are caught before a preview is made. | Must |
| FR-03 | AI preview | Face, body shape, skin tone and room are unchanged. A visible "AI preview" label is on every image. | Must |
| FR-04 | What the AI Guessed | Every preview lists what came from the product photo, what was measured and what was invented. | Must |
| FR-05 | Compare | Two to four previews on the same photo, with price, size and shop. Colour can change without a new photo. | Must |
| FR-06 | Favourites and store history | Every scan is kept with shop, price and date. Items can be grouped into lists. Bills and warranty dates can be saved. | Must |
| FR-07 | Shortlist and Honest No | List total is shown against a budget. Warnings about fit, budget, repair or duplicates always give a reason. | Must |
| FR-08 | Family Verdict | A shared link opens without installing the app. Votes stay hidden until each person votes. It expires after 7 days. Gift mode collects private preferences. | Must |
| FR-09 | Reality Check | The buyer compares the real item with the preview on colour, shape and fit, and is asked again after six months. | Must |
| FR-10 | Shopkeeper Mode | An owner publishes an item and prints its QR tag in under 2 minutes, using only a phone. Owners see totals, never shopper identities. | Must |

### 7.2 Style and occasions

| ID | Feature | Done when | Priority |
| --- | --- | --- | --- |
| FR-11 | Fabric to Finished | Works from one flat fabric photo and a garment style. Pattern size is kept. Metres are a range with "confirm with your tailor". | Must |
| FR-12 | Jewellery and gold price | Shown at true size when measurements are known, else "size not to scale". Weight, purity, rate, making charge and tax are listed separately. | Must |
| FR-13 | Eyewear, footwear and bags | Shown at true size when measurements are known. | Must |
| FR-14 | Complete outfits | Clothing, footwear, jewellery and bag in one preview. Changing one keeps the rest. | Should |
| FR-15 | Whole Occasion | Each adult approves their own photo from their own phone, and can withdraw. | Should |
| FR-16 | True Colour | With the reference card, shows daylight, tube light, warm light and shade. Without it, says "colour may differ". | Should |
| FR-17 | Matching accessories | Suggests scanned items first, then nearby shops. | Should |
| FR-18 | Style recommendations | Opt-in only. The user can see why, and reset. | Should |
| FR-19 | Old Gold, New Design | Gives several redesign ideas and a brief that says a jeweller must inspect the piece. | Should |

### 7.3 Home, vehicle and shop

| ID | Feature | Done when | Priority |
| --- | --- | --- | --- |
| FR-20 | Furniture and dimensions | Real width, height and depth appear beside the picture. | Must |
| FR-21 | Any Item | Any object can be saved from two photos and three typed dimensions. | Must |
| FR-22 | My Spaces | A space is measured once, reused for every item, and works offline. | Must |
| FR-23 | Works With Mine | Covers pan and hob, lid and pot, mattress and bed, cover and vehicle, item and storage. Shows its evidence. | Must |
| FR-24 | Way Home | Tests door, corridor, stairs, lift and car boot, and names the tightest point. | Must |
| FR-25 | Open and Use | Shows doors, drawers and recliners open, with the walking space left. | Should |
| FR-26 | Right Size for Us | Asks up to four questions, then gives a size range and the reason. | Should |
| FR-27 | Real Cost | Gives yearly and total cost. Every assumption can be changed. | Should |
| FR-28 | Parking Fit | Checks space, gate, height and open doors separately for the exact variant. | Should |
| FR-29 | Safe at Home | Lists things to check, with reasons. Never says an item is safe. | Should |
| FR-30 | Walls and floors | Pattern follows the room's perspective. Shows quantity with a range for waste. | Should |
| FR-31 | Arrangements and Make Space | Saves two or three layouts. An old item can be removed from the picture. | Should |
| FR-32 | People in the Room | Uses stated heights, and compares them with seat height and depth. | Should |
| FR-33 | Three Years Later | Always labelled an illustration, never a prediction. | Should |
| FR-34 | Match My Set | Shows the closest matches and their differences, or says none is good enough. | Should |
| FR-35 | Shop Planner | Places fittings in a measured shop and shows walkway widths. | Should |
| FR-36 | Real-time AR | Shows items live where the phone supports it, else opens the photo preview. | Should |

### 7.4 Shopping help and platform

| ID | Feature | Done when | Priority |
| --- | --- | --- | --- |
| FR-37 | Shopping assistant | Understands typed or spoken Hindi, English and regional languages. Suggests only listed items. | Should |
| FR-38 | Store inventory | Shows stock at partner shops with the last update time. | Should |
| FR-39 | Price comparison | Shows other prices and the date checked. Similar items are never shown as the same. | Should |
| FR-40 | Accounts and consent | Sign-in with Google, or with a code sent by email. No password. iPhones also offer Apple. Each use of a photo has separate, withdrawable consent. | Must |
| FR-41 | Data control | A photo, preview or whole account can be deleted from one screen. Data can be exported. | Must |
| FR-42 | Credits and plans | Free monthly previews, paid packs and shop plans. Paid previews never expire. Declined or failed previews cost nothing. | Must |

## 8. Trust rules

Every fact carries one label. A `yes` is allowed only when every deciding fact is measured or confirmed.

| Label | Source | Example wording |
| --- | --- | --- |
| `measured` | Tape measure, or phone scan confirmed by tape | "Fits, with 4 cm to spare" |
| `confirmed` | Maker, shop or official label | "Works, according to the maker" |
| `estimated` | Phone scan or AI reading alone | "Probably fits. Measure the door first." |
| `unknown` | Missing or conflicting | "We can't tell. Ask for the depth." |

## 9. Non-functional requirements

All numbers are proposed targets.

| ID | Area | Target |
| --- | --- | --- |
| NFR-01 | Preview speed | 80% ready within 20 seconds, 95% within 45 seconds |
| NFR-02 | API speed | 95% of normal requests under 300 ms at the server |
| NFR-03 | Availability | 99.5% a month for core features |
| NFR-04 | Preview accuracy | At least 80% rated true to the product, for each group |
| NFR-05 | Check accuracy | At most 1 wrong `yes` in 100 tests, for each check |
| NFR-06 | Privacy | Photos encrypted, private, and never used for training without separate consent |
| NFR-07 | Deletion | Photos gone from live systems within 24 hours, and from backups within 35 days |
| NFR-08 | AI labelling | Visible label and embedded origin data on every generated image |
| NFR-09 | Accessibility | WCAG 2.2 AA, with screen reader support. **Approved exception:** five text colours keep the supplied design's lower contrast, and change only when a user turns on higher contrast. See [UI/UX section 5](08-UI-UX-Design.md#5-contrast) |
| NFR-10 | Devices | Android 10 and later, iOS 16 and later, usable on a 4 GB phone |
| NFR-11 | Offline | Saved spaces, lists and size checks work without internet |
| NFR-12 | Languages | English and Hindi in full at launch; other languages for the assistant |

## 10. Rules and compliance

A lawyer must confirm each point before launch (task P0-05).

| Topic | Planning assumption | Source |
| --- | --- | --- |
| AI labels | In force since 20 February 2026: clear label and permanent origin data on AI images | [Law firm summary](https://www.hlc.com/en/publications/india-introduces-mandatory-labelling-for-ai-and-3hour-takedown-for-illegal-content) |
| Personal data | Main duties apply from 13 May 2027 | [Bar and Bench](https://www.barandbench.com/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025) |
| Children | Verifiable parental consent under 18, so the app is for adults only | [ORF](https://www.orfonline.org/expert-speak/dpdp-rules-and-the-future-of-child-data-safety) |
| Retention | Some data and logs may need keeping for a year, which must be squared with NFR-07 | Same as personal data |

## 11. Business model

| Income | How it works |
| --- | --- |
| Shop plans | Monthly fee with an included number of previews started from the shop's QR tags |
| Preview packs | Five free previews a month, then paid packs through the app stores. Unused free previews expire each month; paid previews never expire |
| Affiliate commission | On online purchases, always disclosed |
| Brand partnerships | Never affect accuracy scores, warnings or votes |

Estimated AI cost is about ₹10 per finished preview. See [System design](02-System-Design.md#6-capacity-and-cost).

## 12. Success measures

| Measure | Definition |
| --- | --- |
| **Main:** true purchases | Purchases whose buyer rated the real item as matching its preview |
| Completion | Scans that reach a finished preview |
| Decision rate | Previews that end in bought, shortlisted or rejected |
| Reality Check rate | Buyers who finish the first check. Proposed target: 15% |
| Shop activity | Shops still adding or updating items after three months |
| Cost per purchase | AI cost divided by recorded purchases |

## 13. Risks

| Risk | Effect | Response |
| --- | --- | --- |
| Previews misrepresent products | Lost trust, complaints | Accuracy gate before launch; decline when unsure |
| Everything launches at once | Longer, costlier build; one weak group can delay launch | Shared preview methods; weekly accuracy reports for each group |
| Google or others copy features | Weaker position | Local shops, fabric, families and Reality Check data |
| Shops don't add items | Little to scan | Set up their first items; show them results |
| Photo misuse | Harm to people | Consent, upload checks, reports and permanent labels |
| Costs exceed income | Losses | Limits, shop-paid previews and cheaper models for drafts |

## 14. Open questions

- [ ] Which city and shops should be signed up before launch?
- [ ] Will shops pay, and how much?
- [ ] Is Pehlook free to use as a trademark in India?
- [ ] Is a patent search worthwhile for Reality Check and Way Home?
- [ ] Which regional languages come first for the assistant?
