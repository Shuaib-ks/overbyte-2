# OverByte, A to Z

**The aim: zero wasted food.** Every kilo gets a next home before it spoils, and landfill is the last resort.

This is a plan, not a list of finished features. **[Now]** works today. **[Later]** is not built yet.

## 1. The big picture

Today each kitchen handles its leftovers alone. OverByte links the whole local chain:

| Who | Gives | Gets |
|---|---|---|
| Restaurants, hotels, bakeries, shops | Surplus food, early | Money back, less waste |
| Other food businesses nearby | A quick yes | Cheaper ingredients |
| Donation partners | Safe collection for people | Regular food, planned ahead |
| Hungry people nearby | A reservation, no account | A cheap, fresh bowl |
| Compost or biogas partners | A home for food nobody can eat | Clean, sorted material |
| Whoever collects | One useful trip | A clear stop list |

**Main idea: Tomorrow’s List. "Before you buy fresh, check next door."**

Food waste is mostly a timing problem. One kitchen buys fresh in the morning; another has the same food left over that night. OverByte connects them before the purchase.

1. **Buy less:** the list shows what you are short of, and what you already have enough of. **[Now]**
2. **Share nearby:** spare food from kitchens within 25 km fills the list first. **[Now]**
3. **Donate:** while it is still safe. Recording **[Now]**, partner accounts **[Later]**
4. **Compost:** when it can no longer be eaten. Recording **[Now]**, partner accounts **[Later]**
5. **Feed someone:** the kitchen cooks what is spare into bowls, and anyone nearby reserves one. **[Now]**
6. **Landfill:** only when every other step has failed.

This matches the order in the US EPA's [Wasted Food Scale](https://epa.gov/sustainable-management-food/wasted-food-scale): prevent, then donate, then feed animals or compost, with landfill among the worst.

**The bigger picture.** Uncollected waste can block drains and foul water, which helps illness spread. Goal: move 10% of treatment money to stopping waste and save 30% back for clean water. This is a goal to test in one ward, not a result. In the app: Me → The bigger picture. **[Now]** as an explainer, **[Later]** as a pilot.

## 2. One kilo's journey

| Step | What happens | Status |
|---|---|---|
| A. Join | Business name, type, email, password | [Now] |
| B. Set location | One tap: "Use my location" | [Now] |
| C. Add stock | Product, quantity, price, use-by | [Now] |
| D. Record sales | OverByte learns daily demand | [Now] |
| E. Plan tomorrow | "You are short of 8 kg chicken. Don’t buy rice." | [Now] |
| F. Ask nearby | Kitchens see the amount and distance, not the name | [Now] |
| G. Offer | The other kitchen approves its quantity and price | [Now] |
| H. Check the trip | Offers that emit more than they save are skipped | [Now] |
| I. Reserve | Stock is held, so it cannot be sold twice | [Now] |
| J. Collect | On my way → arrived → collected | [Now] |
| K. Prove it | Buyer shows a 4-digit code; seller enters it | [Now] |
| L. Count it | Kilos and net carbon are added after handover | [Now] |
| M. Cook bowls | Spare stock becomes meals for the public | [Now] |
| N. Learn | "You had extra chicken three weeks running" | [Later] |

## 3. How we connect people

**Start tiny.** One town, about ten food businesses, one donation partner and one compost partner. Distance matters: a [UCLA summary](https://anderson-review.ucla.edu/how-to-price-soon-to-expire-food-to-attract-the-most-merchants-and-consumers) of surplus-food research expected smaller gains in Seattle, where travel times and seller costs are higher.

**Be useful alone.** Stock, expiry and waste tracking help the first business on day one, before anyone else joins.

**Let members bring members. [Later]** A seller sends a listing link on WhatsApp to a business they already know. That business joins to reserve it.

**Alert people, don't make them search.** [Food Rescue Hero](https://solve.mit.edu/solutions/50308) in the US alerts nearby volunteers and the first to accept gets the trip. It reports 200,000 completed rescues with only 1% missed. That is its own figure, but it shows the pattern can work.

## 4. Travel and tracking

| Option | Good | Problem |
|---|---|---|
| **Status steps + handover code** | Simple, private, works in a demo | Shows progress, not a moving dot |
| **Shared pickup** | Cuts carbon and cost | Needs several nearby orders |
| **Live GPS map** | Looks impressive | Phone must stay open; needs a secure site, map service and consent |
| **Delivery company** | No drivers needed | Fees; needs an account and agreement |

**Built:** status steps and code. **Next:** shared pickup, then a delivery company. [Porter](https://porter.in/api-integrations) already offers price quotes, tracking and delivery codes to other apps, so OverByte should not build its own delivery fleet.

**Why sharing trips matters.** Two shops are 3 km from a café and 1 km from each other. Two separate van trips emit about 3.9 kg CO₂e. One loop emits about 2.3 kg: roughly 42% less, using the app's own distance rule.

## 5. Friction to remove

| What gets in the way | Fix | Status |
|---|---|---|
| Typing latitude and longitude | "Use my location" button | [Now] |
| No location means no distance or net carbon | Asked for during setup | [Now] |
| Many fields to add stock | Short form; the rest under "More details" | [Now] |
| Searching for surplus | The list finds it for you | [Now] |
| Seller alone says the food was collected | Pickup code | [Now] |
| Reaching people who have not joined | WhatsApp share link | [Later] |
| No donation or compost accounts | Partner accounts | [Later] |
| No password reset or staff logins | Add both before a real pilot | [Later] |
| English only | Malayalam | [Later] |

## 6. Trust and safety

- Expired food can never be sold or donated. **[Now]**
- Bowls must state veg, egg or non-veg, and allergens. Pickup must end before any ingredient expires. **[Now]**
- Kitchens selling bowls need their own FSSAI licence or registration. Checking it is **[Later]**.
- Businesses add their 14-digit FSSAI number. We check it by hand on the official [FoSCoS](https://foscos.fssai.gov.in) site before showing "verified". **[Later]**
- Donation partners must be registered surplus-food organisations. **[Later]**
- Only an approximate location is shared, never live tracking without consent.

## 7. The hard question

**Could a surplus market make people waste more?** A 2025 Berkeley study [reported here](https://alumni.berkeley.edu/california-magazine/2025-fall-winter/lost-leftovers/) suggests it can: shops may overproduce because they know leftovers will sell.

**Our answer:** prevention comes first. Tomorrow’s List replaces a planned purchase and says what not to buy. Next, if the same surplus keeps returning, it should say "order less". Success means *less surplus every month*, not more sales. This is a strong answer for a judge.

## 8. Money

- Free to join, list and donate.
- Test a small fee on completed sales.
- Later: paid waste and carbon reports for larger hotels.

Nothing here has been tested with paying customers yet.

## 9. Growth

| Stage | Goal | Move on when |
|---|---|---|
| First 30 days | 10 businesses, 1 town | Most listings find a home before expiry |
| 3 months | Shared pickups, 3 partners | Waste per business is falling |
| 1 year | Several Kerala towns | Each town works without our help |

**Four numbers to watch:** kilos rescued, % kept from landfill, net carbon, and surplus per business (this should fall).

## 10. The closing line

> "Before you buy fresh, check next door. Every kilo gets a next home."

## What we could not confirm

- No reliable figure for food waste from Kochi hotels.
- No proof yet that local businesses will pay or join. Ask two or three owners before the pitch if you can.
