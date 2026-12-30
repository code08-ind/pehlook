# 8. Design doc (UI/UX)

[Index](README.md) · Previous: [Frontend design](07-Frontend-Design.md) · Next: [Progress](09-Progress.md)

This is the visual contract for the mobile app, website, shop dashboard and staff tools. It copies five supplied designs, apart from the spacing exception in section 1.

## 1. The fidelity rule

1. The five reference images are the source of truth. If this document and an image disagree, the image wins and this document is corrected.
2. Colours, font, shapes, spacing, icons, shadows and layout are copied, not reinterpreted.
3. Only the content changes: Pehlook's words, products and photos replace the lesson content.
4. No new colour, font, corner size, shadow or component style may be added. Anything the images don't show is built from parts they do show, and listed in [section 13](#13-what-the-images-do-not-show).
5. A screen copies one reference set. The two sets are never mixed on one screen.
6. **Exception, decided on 28 December 2026:** components never overlap, gaps are always even, and buttons are never joined, even where an image shows otherwise. See sections [7.3](#73-no-overlaps-and-even-gaps) and [8.4](#84-button-groups).

### 1.1 Reference images

| ID | Image | Shows | Set |
| --- | --- | --- | --- |
| R1 | [ref-1-lilac-mobile](design-references/ref-1-lilac-mobile.webp) | Home, detail and calendar screens | Lilac |
| R2 | [ref-2-glass-mobile](design-references/ref-2-glass-mobile.webp) | Task list, video call and chat screens | Glass |
| R3 | [ref-3-glass-chart](design-references/ref-3-glass-chart.webp) | Mobile chart screen | Glass |
| R4 | [ref-4-glass-web](design-references/ref-4-glass-web.webp) | Web dashboard | Glass |
| R5 | [ref-5-glass-cards](design-references/ref-5-glass-cards.webp) | Progress panel and gradient cards | Glass |

![Lilac set](design-references/ref-1-lilac-mobile.webp)

![Glass set, web](design-references/ref-4-glass-web.webp)

### 1.2 How the values were measured

| Value | Method | Certainty |
| --- | --- | --- |
| Flat colours | Median of pixels sampled from the images | High. Image compression can shift a value by 1 to 3 |
| Gradients | Sampled at both ends | High at the ends, estimated between them |
| Font | Compared with nine similar fonts. Urbanist Medium scored highest, with a best match of 0.96 | High |
| Mobile sizes | Phone frames are 512 × 1,108 pixels, which is a 375 × 812 screen at 1.365 | High. Rounded to whole units |
| Web sizes | Frame is 1,774 pixels wide and is **assumed** to be a 1,440 design | Medium. Proportions are exact; the base width is an assumption |
| Corner sizes | Measured from the image edges | About ±2 |

If the original Figma files are available, their values replace these.

**Licence:** on 28 December 2026 the product owner confirmed that the designs are licensed for this use. The licence document itself has not been added to the project.

## 2. Two style sets

The images contain two related styles. R1 differs from R2 to R5 in colour and shape, so both are recorded.

| | Lilac set (R1) | Glass set (R2 to R5) |
| --- | --- | --- |
| Mood | Muted, calm, editorial | Light, airy, frosted |
| Background | Warm stone, or flat lilac | Soft gradient from periwinkle to cream |
| Accents | Lilac, dusty rose, mint | Periwinkle, pink, coral, orchid |
| Buttons | Full circles and pills | Separate rounded squares |
| Black | `#131313`, flat | `#000000`, with a soft inner glow |
| Used for | Browsing products, spaces, lists and dates | Tasks, camera, chat, charts, and everything on the web |

[Section 10](#10-screen-map) gives every screen its set. The product owner approved this split on 28 December 2026.

## 3. Colour: Lilac set

### 3.1 Surfaces

| Token | Value | Used for |
| --- | --- | --- |
| `lilac.stone` | `#E4E5E0` | Home and calendar background |
| `lilac.stone-raised` | `#EFEFEB` | Quiet card, such as "Free Time" |
| `lilac.white` | `#FFFFFF` | Calendar header, progress sheet, round buttons on detail screens |
| `lilac.day` | `#F8F8F6` | Unselected day pill |
| `lilac.500` | `#BBB3CA` | Main card, detail list panel |
| `lilac.300` | `#D2CADF` | Card inner panel, list row, detail header |
| `lilac.tab` | `#E0DCE6` | Unselected tab |
| `rose.500` | `#CB9CA5` | Rose card, rose icon circle |
| `rose.300` | `#D7B4B9` | Rose card inner panel |
| `rose.200` | `#DBC8CA` | Rose list row |
| `mint.500` | `#9ECCC8` | Mint icon circle |
| `mint.200` | `#C2D6CF` | Mint list row |

### 3.2 Text and lines

| Token | Value | Used for |
| --- | --- | --- |
| `lilac.ink` | `#131313` | Titles, numbers, icons, selected fills |
| `lilac.on-ink` | `#FFFFFF` | Text and icons on black |
| `lilac.quiet` | `#565752` | Greeting and small text on stone or white |
| `lilac.quiet-on-card` | `#3F374D` | Description on a lilac card |
| `lilac.label` | `#625B6C` | Small labels, such as "Pages" |
| `lilac.chip-border` | `#C8C9C4` | Filter chip outline |
| `lilac.divider` | `#C1B9CC` | Thin vertical lines inside cards |
| `lilac.dash` | `#D6D4D0` | Dotted calendar lines |

The home screen in R1 darkens toward its right side. That is shading in the presentation picture and is not built; the real background is flat `lilac.stone`.

## 4. Colour: Glass set

### 4.1 Page backgrounds

| Token | Value | Used for |
| --- | --- | --- |
| `glass.app` | Top `#ECE8F9`, middle `#EFECF4`, bottom `#F2EFE5` | Mobile screens, top to bottom |
| `glass.chat` | Top `#EFEAF8`, middle `#EEE4E8`, bottom `#F8E8E6` | Chat screens, top to bottom |
| `glass.web` | Left `#ECEAF8`, centre `#EFEDEC`, bottom right `#F3EEE7` | Web frame, at about 135° |
| `glass.brand` | Top `#E5E5FC`, middle `#FFEDF3`, bottom `#F2EFE5` | Opening, onboarding and login, top to bottom |
| `glass.canvas` | Left `#F1CAD7`, centre `#F3DCDD`, right `#F7D9DA` | Area around the web frame |

```css
--glass-app: linear-gradient(180deg, #ECE8F9 0%, #EFECF4 45%, #F2EFE5 100%);
--glass-chat: linear-gradient(180deg, #EFEAF8 0%, #EEE4E8 50%, #F8E8E6 100%);
--glass-web: linear-gradient(135deg, #ECEAF8 0%, #EFEDEC 60%, #F3EEE7 100%);
--glass-canvas: linear-gradient(90deg, #F1CAD7 0%, #F3DCDD 50%, #F7D9DA 100%);
```

### 4.2 Surfaces and accents

| Token | Value | Used for |
| --- | --- | --- |
| `glass.panel` | `#F8F8FA` | Web cards and unselected navigation |
| `glass.panel-warm` | `#FAF7F8` | Web right column |
| `glass.row` | `#F7F4FA` | Mobile list rows and icon buttons |
| `glass.white` | `#FFFFFF` | Open row, inner panel, menus, icon tiles |
| `glass.bubble` | `#FDFDFD` | Received message, and attachment chips |
| `peri.500` | `#C2C1FF` | Chart colour 1, progress ring |
| `coral.500` | `#FFB2B8` | Chart colour 2 |
| `pink.500` | `#FEB3CF` | Chart colour 3 |
| `red.alert` | `#F85757` | End-call button |
| `red.dot` | `#DC493A` | Notification dot |
| `green.live` | `#2ABD1A` | "Live" status |
| `glass.track` | `#E0E0E0` | Thin progress bar background |
| `glass.rail` | `#EEEDF0` | Chart range slider background |

### 4.3 Gradients

All card gradients run from top left to bottom right.

| Token | From | To | Used for |
| --- | --- | --- | --- |
| `grad.pink` | `#FFEDF3` | `#FFC0D5` | Card 1 |
| `grad.peri` | `#E5E5FC` | `#D3D6FE` | Card 2 |
| `grad.coral` | `#FEDFE3` | `#FFCFD1` | Card 3 |
| `grad.orchid` | `#FFEAFA` | `#FEC2F4` | Card 4 |
| `grad.bar-peri` | `#D6D9FE` | `#C1C3FF` | Thick progress bar, left to right |
| `grad.bar-pink` | `#FFCCDD` | `#FEB6CE` | Thick progress bar, left to right |
| `grad.tile-peri` | `#DFE2FE` | `#DBDBFB` | Finished icon tile |
| `grad.tile-pink` | `#FEE3E3` | `#FFCED3` | Locked icon tile |
| `grad.sub` | `#F6F2FF` | `#FFEEED` | Panel inside an open row, top to bottom |
| `grad.callout` | `#FFEDF3` | `#FFC0D5` | Chart callout, top to bottom |
| `grad.promo` | `#050505` | `#303030` | Black message card, top to bottom |

Progress bar backgrounds are `#F6F7FF` for periwinkle and `#FFF6F9` for pink.

### 4.4 Text

| Token | Value | Used for |
| --- | --- | --- |
| `glass.ink` | `#000000` | All main text and icons |
| `glass.on-ink` | `#FFFFFF` | Text and icons on black |
| `glass.quiet` | `#979799` | Web subtitles |
| `glass.time` | `#939393` | Message times |

## 5. Contrast

These ratios are calculated from the exact colours above. The usual accessibility minimum is 4.5 for normal text and 3 for large text and icons.

| Pair | Ratio | Normal text |
| --- | --- | --- |
| Lilac ink on stone | 14.67 | Pass |
| Lilac ink on lilac card | 9.21 | Pass |
| Lilac ink on rose card | 7.82 | Pass |
| White on lilac black | 18.58 | Pass |
| Quiet text on stone | 5.76 | Pass |
| Description on lilac card | 5.58 | Pass |
| Glass ink on panel | 19.80 | Pass |
| Glass ink on the strongest pink | 13.75 | Pass |
| Glass ink on the strongest periwinkle | 12.52 | Pass |
| Label on light lilac | 4.10 | **Below** |
| White icon on red | 3.23 | Icon only: pass |
| Message time on white | 3.07 | **Below** |
| Grey subtitle on panel | 2.75 | **Below** |
| White text on the rose camera view | 2.40 | **Below** |
| Green status on chat background | 2.12 | **Below** |

The colours stay exact, as required. To protect people who can't read the five weak pairs:

- They never carry the only copy of important information. Prices, trust labels, warnings and errors always use ink.
- When a phone or browser asks for higher contrast, these five switch to ink, or gain a dark backing over photos. Everyone else sees the exact design.
- **Decided on 28 December 2026:** the product owner keeps the exact colours. The default design therefore doesn't fully meet WCAG 2.2 AA, and [NFR-09](01-PRD.md#9-non-functional-requirements) records this as an exception.

## 6. Type

### 6.1 Font

**Urbanist**, by Corey Hu, free under the SIL Open Font License. Use weight 500 (Medium) for almost everything, and 400 (Regular) for quiet text and the large figures on Glass screens. Never use bold, except the one highlighted phrase shown in R1 ("Free Time").

Urbanist has **no Hindi letters and no ₹ symbol**. Both use **Poppins** 500, a round geometric font under the same licence. Set it as the fallback, so each missing character changes automatically:

```css
font-family: "Urbanist", "Poppins", sans-serif;
```

React Native doesn't mix fonts this way on every system, so the shared `Text` component applies Poppins to ₹ and Hindi text itself.

### 6.2 Mobile sizes

| Style | Lilac: size / line | Glass: size / line | Used for |
| --- | --- | --- | --- |
| Display | 48 / 50 | 34 / 40 | Screen title |
| Large number | 48 / 50 | 40 / 44 | Main result |
| Number | 40 / 44 | – | Card figures |
| Event figure | 32 / 38 | – | Figures on an event card |
| Title | 28 / 34 | 25 / 30 | Card or header title |
| Heading | 20 / 26 | 23 / 28 | Event, row or person name |
| Row | 16 / 20 | 20 / 26 | List item |
| Body | 14 / 20 | 15 / 18 | Description, message |
| Label | 12 / 16 | 14 / 18 | Labels, chips, times |
| Caption | – | 12 / 16 | Small line in the chart callout |

### 6.3 Web sizes, at 1,440 wide

| Style | Size / line | Used for |
| --- | --- | --- |
| Display | 46 / 54 | "Good morning, Ethan" position |
| Big number | 40 / 44 | Percentages, callout |
| Title | 28 / 34 | Card titles |
| Body | 16 / 22 | Navigation, names, legends |
| Gradient card title | 26 / 32 | Titles on gradient cards |
| Quiet | 14 / 20 | Subtitles |
| Caption | 12 / 16 | Small line in the chart callout |
| Label | 14 / 18 | Axis, dates, buttons |

Letter spacing is 0. Text is left-aligned, except buttons and chat headers. Hindi uses the same sizes with 20% more line height, so its marks aren't cut.

## 7. Space and layout

### 7.1 Mobile (375 wide)

| Item | Value |
| --- | --- |
| Side margin | 16 |
| Gap between round buttons, chips or tabs | 4 |
| Gap between list rows | 12 |
| Card padding | 24 left, 20 top in Lilac; 8 to 20 in Glass |
| Inner panel inset | 4 |
| Floating bottom bar | 22 above the bottom edge |

### 7.2 Web (1,440 wide)

| Item | Value |
| --- | --- |
| Frame corners | 32 |
| Left rail | 60 wide, starting 30 from the left edge |
| Content start | 122 from the left edge |
| Right margin | 30 |
| Gap between cards | 11 |
| Main column and right column | 902 and 375 |
| Lower cards | Two equal cards of 446 |
| Card padding | 20 |

| Browser width | Layout |
| --- | --- |
| 1,200 and above | As R4 |
| 768 to 1,199 | Right column moves below the main column |
| Below 768 | One column, using the matching mobile Glass parts |

### 7.3 No overlaps and even gaps

This rule comes before the reference images.

| Rule | Detail |
| --- | --- |
| Nothing covers text, a picture or a control | Buttons on a card have their own clear space beside the picture |
| The bottom bar has its own space | At rest, at least 16 clear above it. When a list scrolls, items fade into the page colour before they reach the bar |
| Gaps in a group are equal | 12 between stacked cards and rows on Home and Checks, and 8 between sub-rows |
| Items in a group line up | Icon tiles share one left edge, including the selected row |
| Content clears its container | At least 16 between text and the bottom edge of a card |
| Side margins are equal | 16 left and right on any phone width. Only a sideways-scrolling row may run off, and it runs to the screen edge |

## 8. Shape and surface

### 8.1 Corners

| Part | Lilac | Glass mobile | Glass web |
| --- | --- | --- | --- |
| Icon button | Full circle | 20 | 20 |
| Main card | 32 | 28 | 24 |
| Inner panel | 28 | 24 | 20 |
| List row | Full pill | 28 | – |
| Chip or tab | Full pill | 14 | 14 |
| Icon tile | Full circle | 16 | – |
| Message bubble | – | 18 | – |
| Black button | Full pill | 14 | 14 |
| Bottom sheet | 32 | – | – |

Glass corners are smooth "squircles". Use continuous corners on iPhone, and the shared path component on Android and web.

### 8.2 Black surfaces

- **Lilac:** flat `#131313`.
- **Glass:** `#000000` with a soft grey glow inside the edge, from about `#313131` at the edge to pure black 14 units in, and a 1-unit white outline.

```css
.black-glass {
  background: #000;
  border: 1px solid #fff;
  box-shadow: inset 0 0 14px rgba(255, 255, 255, 0.2);
}
```

React Native draws this as an SVG layer, because inner shadows differ between systems. Compare it with R4's "Dashboard" button.

### 8.3 Frosted surfaces

- Glass rows and buttons are pale translucent white with a 1-unit `#FFFFFF` outline.
- The Lilac bottom bar blurs what is behind it under 40% white, with a thin white outline around each round button.
- Camera buttons blur the picture under black: 16% for the two on top, 33% for the controls below. Icons on them are white. Measured from R2.
- Chips and bell tiles on gradient cards are 60% white. Measured from R5.
- Older phones that can't blur smoothly use solid `glass.row` or `lilac.300`.
- Cards inside the app have no drop shadow. The large shadows in the images belong to the presentation.

### 8.4 Button groups

Buttons that sit together are **separate**: each has its own shape, with an equal 8 gap showing the page behind. The images join them into one shape with curved notches. That is not copied. The product owner decided this on 28 December 2026.

| Group | Direction | Button size | Gap |
| --- | --- | --- | --- |
| Search and alerts | Across | 56 × 56 mobile, 60 × 60 web | 8 |
| Week, Month, Year | Across | 76 × 56 mobile, 81 × 52 web | 8 |
| Camera controls | Across | 56 × 56 | 8 |
| Web top navigation | Across | 126 × 60 | 8 |
| Web left rail | Down | 60 × 60 | 8 |
| Message field and send button | Across | Field 57 high, button 54 | 8 |

- Each button keeps the corners in section 8.1 and its own thin outline.
- The selected button changes to black glass. It keeps the same size and position, so nothing moves or overlaps.
- The red alert dot sits beside the bell without touching it.
- Build all of these from one `ButtonGroup` component, which sets the gap in one place.

## 9. Components

Sizes are in mobile units unless marked web.

### 9.1 Lilac set

| Component | Exact look | Pehlook use | Copy from |
| --- | --- | --- | --- |
| Round button | 56 circle, white, 24 icon | Back, share, more, add | R1, middle |
| Outline button | 40 circle, thin outline, no fill | "More" inside a card | R1, left |
| Profile photo | 56 circle | Profile on Home | R1, left |
| Filter chip | 40 high pill, thin outline, text and small ✕ | Product group, shop, price | R1, left |
| Filter button | 40 white circle | Open filters | R1, left |
| Feature card | 343 × 281, `lilac.500`; title, two-line text, inner panel in `lilac.300` with staggered figures, picture at right, 40 black arrow button | Latest product or preview | R1, left |
| Coloured row | 64 high pill, 58 icon circle, title and one line of text | Recent items, spaces, lists | R1, left |
| Bottom bar | Floating and centred; one 100 × 56 black pill and two 56 frosted circles | Home, Scan, Menu | R1, left and right |
| Detail header | `lilac.300`, large picture bleeding off the right edge, small label above a 48 title | Product photo and name | R1, middle |
| Tabs | Three equal 40 high pills; selected is black | Details, Checks, Offers | R1, middle |
| Detail row | 64 high pill in `lilac.300` on a `lilac.500` panel; round icon, title, one line, value at right | Checks and facts | R1, middle |
| Summary sheet | White, full width, 168 high; cut-out picture left, label, 48 figure and text right | Trust summary | R1, middle |
| Date header | White block, month with arrow, round add button | Reminders | R1, right |
| Day pill | 48 × 64; selected is black with white text | Choose a date | R1, right |
| Event card | Rose or lilac, with inner panel and staggered figures | Reality Check, warranty, delivery | R1, right |
| Quiet card | `lilac.stone-raised`, thin coloured arcs, centred text | Empty state | R1, right |

**Staggered figures** are part of the look: the first figure sits top left, and the second sits lower and to the right, with thin vertical lines between them.

### 9.2 Glass set

| Component | Exact look | Pehlook use | Copy from |
| --- | --- | --- | --- |
| Profile header | 54 rounded photo with white outline, name 22, small line 14, separate search and alert buttons | Top of task screens | R2, left |
| Expanding row | 67 high; 48 icon tile, title 22, arrow. Opens to white with an inner gradient panel | Groups of checks, consents, settings | R2, left |
| Status tile | Periwinkle with tick, pink with lock, or ring with percentage | Done, not available, in progress | R2, left |
| Sub-row | 48 white icon tile and 20 text; selected is black glass | One check or setting | R2, left |
| Camera screen | Full-bleed picture, centred title and small line, two frosted buttons on top, separate controls below with 8 gaps, red last button | Scan, guided photo, AR | R2, middle |
| Message | Received is white; sent is black glass; name left, time right; 40 rounded photo beside it | Assistant, family comments | R2, right |
| Action message | Black gradient card, text left, photos right, white full-width button | Product or vote inside a chat | R2, right |
| Attachment chip | 37 high white chip with icon and text | Photo, Voice, Link, List | R2, right |
| Message field | 57 high white field, then an 8 gap and a separate 54 black-glass send button | Ask the assistant | R2, right |
| Chart | See [section 9.3](#93-chart) | Cost over time, shop totals | R3, R4 |
| Gradient card | Two-line title, one line of text, bell tile top right, white date chip bottom left, black button with arrow bottom right | Offers, items to compare, shop items | R4, R5 |
| Thick progress | 44 high bar with gradient fill, label left, value right | Budget used, plan used | R4, R5 |
| Person row | Rounded photo, name, thin 8 high black bar, 40 figure | Vote results, top items | R4 |
| Drop-down | White, 14 corners, text and arrow | Time range | R4, R5 |

### 9.3 Chart

| Part | Exact look |
| --- | --- |
| Area | Thin vertical lines, not a solid fill, fading toward the bottom |
| Main line | 2 thick, `peri.500`, softly curved |
| Selected range | Line and vertical lines change to `pink.500` |
| Second line | 2 thick, `coral.500`, no fill |
| Point | 8 pink dot with white outline |
| Callout | `grad.callout`, 18 corners, 40 figure and one small line |
| Range slider | `glass.rail` with a black handle that has a small white mark at each end |
| Axis | Month names only; no grid and no vertical axis |
| Legend | 12 rounded squares with 16 text |
| Range buttons | Separate Week, Month and Year buttons, with 8 gaps |

Each chart also has a table view for screen readers.

### 9.4 Icons and pictures

- Icons are thin outlines: 24 in size, 1.5 thick, with rounded ends. The selected web item uses a solid icon.
- Use one icon family for everything: Hugeicons Free (MIT licence), copied into `packages/tokens/src/icons.ts`. It matches R2 and R4 side by side. Home (R1's rounded square with two lines), filter, wave, question mark and more dots are drawn to match.
- Lilac rows use small 3D objects in their icon circles, as in R1.
- Product cut-outs take the place of the 3D artwork. They sit at the right and run off the edge.
- The lesson artwork, logo and portrait photos in the images are **not** reused. Pehlook has its own approved logo, a P whose bowl is an open eye, and still needs licensed photos.

### 9.5 States

| State | Look |
| --- | --- |
| Pressed | Scale to 97% for 120 ms |
| Focus | 2 black outline, with a 2 gap |
| Disabled | 40% opacity |
| Loading | The same shapes in `lilac.300` or `glass.panel`, with a slow fade |
| Error | Pink status tile and ink text |
| Moving between screens | 200 to 250 ms. Off when the phone asks for less motion |

## 10. Screen map

Every screen copies the layout of one reference screen.

### 10.1 Mobile

| Pehlook screen | Set | Copies | How the content maps |
| --- | --- | --- | --- |
| Home | Lilac | R1 left | Greeting; "Your Saved Looks"; filters; latest item as feature card; recent scans as rows |
| Product | Lilac | R1 middle | Product group; name; photo; tabs; facts and checks as rows; trust summary sheet |
| Spaces | Lilac | R1 left | Latest space as feature card; others as rows |
| Lists | Lilac | R1 left | Shortlist as feature card, with total and budget |
| Reminders and history | Lilac | R1 right | Dates; Reality Checks, warranties and scans as events |
| Menu | Lilac | R1 left | Coloured rows: Spaces, Lists, Checks, Assistant, Shopkeeper Mode, Profile |
| Scan, photo guide, AR | Glass | R2 middle | Live camera; title; flash, gallery, link and close controls |
| Preview result | Glass | R2 middle | The preview is the full picture; controls are colour, light, swap and share |
| Checks | Glass | R2 left | Groups as expanding rows; each check as a sub-row |
| Check result, Real Cost | Glass | R3 | Answer in the callout; cost by month in the chart |
| Compare | Glass | R5 | Two to four gradient cards |
| Assistant | Glass | R2 right | Chat with product cards |
| Family Verdict | Glass | R2 right | Chat for comments; person rows from R4 for votes |
| Reality Check | Glass | R5 | Three thick progress bars for colour, shape and fit |
| Opening, onboarding, login, new account, signed out | Brand | – | Logo on a periwinkle, pink and warm grey gradient; Glass buttons and cards |
| Settings, feedback, sign out, delete account | Glass | R2 left | Rows; the delete button is pink and "Keep my account" is black |
| Consent, profile, credits | Glass | R2 left | Expanding rows |

### 10.2 Web

All web pages use the Glass set and copy R4.

| Page | Top navigation | Left rail | Content |
| --- | --- | --- | --- |
| Shop dashboard | Dashboard, Items, Insights, Plan | Home, insights, dates, items, messages, settings | Previews chart; plan used; top items; gradient cards for items needing attention |
| Staff tools | Reports, Shops, People, Accuracy, Costs, System | The same rail | Accuracy chart; open reports; groups by score; shops to verify |
| Public website | Home, How it works, For shops, Prices, Help | None | Large greeting title, gradient feature cards, app buttons |
| QR product page | None | None | One product as a gradient card, with an "Open in app" button |
| Vote and gift pages | None | None | Gradient cards to choose from, then person rows for results |

## 11. App structure

```mermaid
flowchart TD
  H[Home] --> P[Product]
  S[Scan] --> P
  M[Menu] --> SP[Spaces]
  M --> L[Lists]
  M --> A[Assistant]
  M --> K[Shopkeeper Mode]
  M --> ME[Profile]
  P --> V[Preview]
  P --> C[Checks]
  SP --> C
  V --> CO[Compare]
  C --> CO
  CO --> L
  L --> F[Family Verdict]
  L --> R[Reality Check]
```

The bottom bar has exactly three items, as in R1: **Home**, **Scan** and **Menu**. The selected item is the wide black pill. The calendar icon in R1 becomes a scan icon in the same line style, and reminders open from Home.

Each feature appears only where it helps:

| Product group | Actions shown on the product screen |
| --- | --- |
| Clothing, wearable | See it on me, Complete outfit, Compare |
| Fabric | See it stitched, True Colour, Metres needed |
| Jewellery | See it on me, Price breakdown, Redesign old gold |
| Furniture | See it at home, Way Home, Open and Use |
| Kitchen | Works With Mine, Fits my cabinet, Right Size |
| Decor, surface | See it at home, True Colour, Quantity needed |
| Appliance | Fits with door open, Real Cost, Way Home |
| Vehicle | Parking Fit, Real Cost, Right Size |
| Shop fitting | Plan my shop, Real Cost |
| Other | Does it fit? |

The remaining actions, such as Three Years Later and Safe at Home, sit under the "more" button.

## 12. Trust labels and answers

These use only colours and shapes from the images. The word is always ink, so meaning never depends on colour.

| Meaning | Tile | Icon | Word |
| --- | --- | --- | --- |
| `measured` | Periwinkle | Ruler | Measured |
| `confirmed` | Periwinkle | Tick | Confirmed by maker, or by shop |
| `estimated` | White | Wave (~) | Estimated |
| `unknown` | White | Dash (–) | Not known |
| `yes` | Periwinkle | Tick | Fits, or Works |
| `unsure` | White | Question mark | We can't say yet |
| `no` | Pink | Cross | Doesn't fit, or Won't work |

On Lilac screens the same icons sit in the round icon circle: mint for good, `lilac.500` for unsure, and rose for no.

The "AI preview" mark is a black pill with white text at the bottom left of every generated picture. It is part of the image file.

## 13. What the images do not show

These are built only from existing parts. Each needs approval before it is coded.

| Missing | Proposed source |
| --- | --- |
| Dark theme | **Not designed.** R4 shows a sun and moon switch but no dark screen. Launch is light only, and the switch is hidden until a dark design is supplied |
| Text fields and forms | Message field from R2 |
| Pressed, focus, disabled and loading states | Section 9.5, using existing colours |
| Pop-up questions | Summary sheet from R1 on Lilac, white panel from R5 on Glass, over 33% black. The safe answer is black and comes first; a deleting answer is pink. **Approved 30 December 2026** |
| Errors | Pink status tile from R2 |
| Large web tables | White inner panel from R5, with person rows from R4 |
| Before and after slider | Range slider from R3, below the picture so it covers nothing, with a thin white line where the two pictures meet. **Approved 30 December 2026** |
| Tablet layouts | Web breakpoints in section 7.2 |
| Hindi screens | Same layouts, with Poppins |

## 14. Words

Use short, everyday sentences. Write Hindi separately with a native speaker instead of translating word for word.

| Situation | Write | Avoid |
| --- | --- | --- |
| Dark photo | "This photo is too dark. Move near a window and try again." | "Image quality validation failed" |
| Declined | "We couldn't show this pattern accurately, so we stopped. You haven't used a preview." | "Generation error" |
| Estimated fit | "It will probably fit. Measure the door before you buy." | "Fits!" |
| Safety | "Check these three things if a toddler lives here." | "Safe for children" |
| Duplicate | "You already own something similar. Compare them?" | "Don't buy this" |
| Waiting | "Making your preview. You can leave this screen." | "Processing…" |
| Deleting | "Delete this photo and the 3 previews made from it? This can't be undone." | "Are you sure?" |

## 15. Sensitive moments and first use

| Moment | Design |
| --- | --- |
| First photo | One screen says what the photo is used for, how long it is kept and how to delete it. Consent to improve accuracy is separate and off |
| Body and skin | Never comment on the body. Never slim, lighten or smooth |
| Family voting | The owner can hide names and remove comments |
| Whole Occasion | Shows who has approved. Nobody appears before they agree |
| Out of credits | Checks, lists and spaces stay free. No countdowns or pressure |
| Paid links | "We may earn a commission" sits beside the link |
| Product colours | Pastel gradients never sit behind or over a product when its colour is being judged. That area is plain white |

**First use:** choose a language, try a sample room and sofa without signing in, sign in with Google or an email code and declare adult age, give photo consent when the first photo is needed, then offer to measure a space after the first furniture scan.

## 16. Design tests

### 16.1 Match with the images

| Check | Pass mark |
| --- | --- |
| Each reference screen is first rebuilt with its original text and compared by overlay | Position within 2 units, flat colours within 3 per channel. Changes required by sections [7.3](#73-no-overlaps-and-even-gaps) and [8.4](#84-button-groups) are allowed |
| Every colour in the code comes from sections 3 and 4 | An automatic check finds no others |
| Every font is Urbanist, or Poppins for ₹ and Hindi | An automatic check finds no others |
| Black glass, button groups and chart lines | Approved side by side by the product owner. **Approved 30 December 2026** |
| Later changes | Automatic screenshot comparison on each pull request |

### 16.2 Tests with people

| Test | People | Pass mark (proposed) |
| --- | --- | --- |
| Scan to preview without help | 8 shoppers | 7 of 8 finish |
| Meaning of the four trust labels | 8 shoppers | 7 of 8 explain them correctly |
| Preview or real photo? | 8 shoppers | All know it is an AI preview |
| Publish a shop item | 5 shop owners | All finish in under 2 minutes |
| Hindi version | 8 Hindi readers | No main screen misunderstood |
| Screen reader | 3 blind or low-vision users | Journeys 1, 2 and 7 finished |

Include first-time smartphone users, older adults and people with different skin tones and body shapes.

## 17. Open design decisions

- [ ] Can the original Figma files be supplied, to replace measured values?
- [x] Who will design the Pehlook logo? The P-eye logo was approved on 28 December 2026.
- [ ] Is the P-eye logo free to register as a trademark?
