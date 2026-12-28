# OverByte at Sparkathon 2.0

**29 December 2026, 9 AM–1 PM · Track: Waste Management Solutions**

> **One line:** Before you buy fresh, check next door. OverByte helps kitchens use the food nearby before they buy more.

Slides: [overbyte-pitch-slides.pdf](overbyte-pitch-slides.pdf) (works offline).

## Before you leave

- [ ] Registration is confirmed for both of you. The poster says school students, teams of 2–4.
- [ ] Call the coordinator (number is on the poster): are products built before the event allowed? How long is the pitch? Is there a projector?
- [ ] Run `npm run demo` on the exact laptop you will carry. It needs no internet, except for live Gemini answers.
- [ ] Record the demo once on your phone as a backup.
- [ ] Charger, HDMI adapter, and this page on both phones.

## What changed in the product

| Weak spot for this theme | Now |
|---|---|
| Kitchens found surplus only after it was left over | Tomorrow’s List checks nearby kitchens before buying fresh |
| Only the seller said food was collected | On my way → arrived → 4-digit pickup code |
| Location meant typing latitude and longitude | “Use my location” button |
| Adding stock had many fields | Short form, with the rest under “More details” |
| It showed money and stock, not carbon | A Net Zero Impact page and a dashboard summary |
| "Saves the planet" could not be checked | Food carbon minus the return trip, with the method shown |
| Any sale looked green | A red warning when a pickup emits more than it saves |
| Unsold food had no route | Sell → donate → compost → landfill last |
| Expired food could be handled loosely | Expired stock cannot be sold or donated |
| One product created an alert per sale | One alert until the situation changes |
| Only businesses could take part | Customers reserve a cooked bowl without an account |
| People had to work out what to press | Every screen shows the next step, and a helper answers questions |
| Loading was empty time | A true water fact and a small "what if" idea |

## 3-minute pitch

**Speaker 1, slides 1–3 (45 s)**
"The world wasted 1.05 billion tonnes of food in 2022, and 28% came from food service. All the carbon used to grow, cool and move that food was wasted too.

Here is an example. At 9 in the morning a café buys 8 kilos of fresh chicken. At 9 at night, a restaurant nearby has 7 kilos left over. Nobody did anything wrong. They found out too late.

The real problem is timing. Most surplus apps sell leftovers. We connect kitchens before they buy."

**Speaker 2, slide 4 and live demo (80 s)**: follow the steps below.

**Speaker 1, slides 5–7 (30 s)**
"We also check that the trip is worth it. Chicken nearby saves about 73 kilos of carbon. Potatoes 59 kilometres away would do more harm than good, so we skip them. And we count a saving only after a pickup code proves the food changed hands. And if no kitchen needs it, the food becomes a bowl that someone hungry can reserve."

**Speaker 2, slides 8–9 (25 s)**
"Buy less. Share nearby. Donate what is safe. Compost the rest. We want to start with ten kitchens in one town for 30 days. Success is less surplus every month, not more sales. Before you buy fresh, check next door. Thank you."

## Demo steps

Run `npm run demo` and open **http://localhost:3000** in a full-screen window. Two phones sit next to each other, already signed in, with the steps on the left. When one side acts, the other updates within about 2 seconds. **Start over** resets everything.

**Kitchen to kitchen (60 s)**

1. **Left (kitchen):** "7.6 kilos of chicken has no plans. The food says so itself." Press **Offer it**, then **Offer it nearby** at the bottom.
2. **Right (café):** press **Check my list**. "The café is short of 8 kilos. The kitchen next door has 7.6." Press **Pour 7.6 kg to me**. Let the jars finish moving.
3. **Right:** press **See my pickup**, **On my way**, then **I’ve arrived**. A 4-digit code is showing.
4. **Left:** open **Pickups**, press **Enter the code**, type it, press **Hand it over**. "Only now is the carbon counted."

**Kitchen to customer (30 s)**

5. On the left of the screen, press **Kitchen to customer**. "Still spare? The kitchen cooks it into bowls."
6. **Right:** swipe to the tomato rice bowl, press **Reserve ₹60**, type a first name, reserve. "No account, no app."
7. **Left:** open **Pickups**, then **Bowls**. The order is there. Type the customer’s code and hand it over. The customer’s screen says "Enjoy. You are its next home."

**The bigger picture (20 s):** on the kitchen’s phone, open **Me**, then **The bigger picture**. Scroll to the three jars and press **Today**, **Move a little**, **Our goal**. Say "30% back is our goal, not a result."

**If a judge asks for more:** press the tomato at the top and type a question. Or press **Brainstorm it** on the "Did you know?" card.

Numbers move slightly with the time of day. Read them from the screen.

**If time is short:** do steps 1, 2, 5 and 6 only.
**If there is no internet:** everything works. The helper answers from its built-in guide instead of Gemini.
**If the demo fails:** stay on slide 4 and explain the picture.

## Questions judges may ask

**Could selling surplus make people produce more waste?**
Yes, that is a real risk. A 2025 Berkeley study, [reported here](https://alumni.berkeley.edu/california-magazine/2025-fall-winter/lost-leftovers/), suggests shops may overproduce when they know leftovers will sell. That is why we start before buying: the list replaces a planned purchase and says what not to buy. We would measure surplus per kitchen, which should fall.

**Why not live GPS tracking?**
Clear steps and a code are simpler and more private, and the code proves the handover. A moving map does not. For deliveries, we would connect to an existing delivery company.

**Why would a kitchen share what it needs?**
Others see only the product, amount and distance. The name appears only when an order is made.

**Will this work with only a few kitchens?**
Stock, expiry and waste tracking are useful to the first kitchen alone. Sharing works best when kitchens are close, so we start with one town.

**How do you calculate carbon?**
Weight × a published global average for that food, minus a return trip in a diesel van. Chicken is 9.87 kg CO₂e per kg. The trip is 0.25 kg per km, with 30% added because roads are not straight. The 30% is our own assumption.

**Is it accurate for Kerala?**
No, it is an estimate from global averages. Next step: Indian food data. We leave out foods we cannot estimate instead of guessing.

**Does selling surplus always save that much?**
Only if the buyer would otherwise have bought fresh food. We state that on the page.

**Does cutting food waste really cut diarrhoea and cholera?**
It is one part. [WHO](https://www.who.int/tools/compendium-on-health-and-environment/solid-waste) says uncollected waste pollutes and can block drains, and standing water favours cholera. But unsafe water, toilets and hygiene are the main causes. We found no study that puts a number on food waste alone.

**Where does "10% in, 30% back" come from?**
It is our goal, not a result. It breaks even if treatment costs fall by 10%. WHO estimates about US$14 back per US$1 for [basic sanitation](https://www.who.int/news-room/fact-sheets/detail/sanitation), which shows prevention can pay, but not that ours will. We would test it first: two similar wards, weigh the waste, compare clinic visits.

**Does it need a POS (billing machine)?**
No. Stock, sales and forecasts work by hand from the first minute. A POS connection is not built yet; it would be an optional extra.

**Is it really AI?**
The helper chat uses Google Gemini. The forecasts use clear rules, not a trained model. Every alert can explain its reason. With enough pilot data we could train and test a model.

**Is the food safe?**
Expired food cannot be listed or donated. Sellers record storage and expiry. Food-safety checks and seller verification must be agreed before a real launch.

**How is this different from Too Good To Go or Replate?**
They mainly sell surplus meals to consumers. We start earlier: ingredients between businesses, before the next purchase. Only what is still spare becomes a bowl for a customer.

**Is it legal to sell cooked bowls to the public?**
The kitchen needs its own FSSAI licence or registration, and it stays responsible for the food. OverByte makes it state veg or non-veg and allergens, and stops pickup before any ingredient's use-by time. We would check licences before a real launch. That check is not built yet.

**Where do the water facts come from?**
The same study as our carbon numbers (Poore & Nemecek 2018, via Our World in Data). For example, 1 kg of rice takes about 2,248 litres of fresh water, so 1 g takes about 2.2 litres. They are global averages.

**How will you earn money?**
Idea to test: free to join, with a small fee on completed sales. A later paid plan could provide waste and carbon reports.

**Do you have users?**
Answer truthfully. If none: "This is a working prototype with example data. Our next step is a 30-day pilot."

**What if nobody nearby needs the food?**
Donate it while it is safe, then compost. Compost keeps food out of landfill, but we claim no food-carbon saving for it.

## Do not say

- "We are the first" or "the only one". Say "we did not find one in our research".
- "Exact carbon" or "certified carbon credits". Say "estimated".
- "Trained AI model".
- "OverByte cuts cholera" or "gives 30% back". Say "our goal is".
- "Connects to your POS". Not built yet.
- That the demo businesses are real customers.
- Seller saving + buyer saving. It is the same food.

## Best ideas for after tomorrow

1. **Shared pickup:** combine nearby orders into one trip. This directly improves the net-carbon number.
2. **Verified donation partners:** only registered organisations, with a receipt.
3. **Monthly waste report:** one page a hotel could use for its own records.

## Sources

- [UNEP Food Waste Index 2024](https://www.unep.org/resources/publication/unep-food-waste-index-report-2024): 1.05 billion tonnes in 2022; 60% households, 28% food service, 12% retail.
- [Food emissions by product](https://ourworldindata.org/grapher/ghg-per-kg-poore): Poore & Nemecek 2018, via Our World in Data.
- [India's Solid Waste Management Rules 2026](https://pib.gov.in/PressReleasePage.aspx?PRID=2219676): in force from 1 April 2026; large waste generators have wet-waste duties.
- [Kerala's 2050 carbon-neutral target](https://www.onmanorama.com/news/kerala/2025/08/09/kerala-chief-minister-carbon-neutrality-2050.amp.html).
- [Hotel food-waste business case](https://sdg.iisd.org/news/hotel-study-makes-business-case-for-achieving-sdg-12-3/): about $7 saved per $1 invested on average, across 42 sites.
- [FSSAI surplus food rules, 2019](https://www.fssai.gov.in/upload/uploadfiles/files/Press_Release_Gazette_Notification_Surplus_Food_06_08_2019.pdf).
- Similar apps: [Replate](https://thenodmag.com/content/replate-startup-hyderabad-bengaluru-food-wastage-sustainability), [Fozo](https://www.deccanherald.com/india/karnataka/bengaluru/give-surplus-food-a-second-chance-how-this-app-is-fighting-food-waste-4264172) (reported to be expanding toward business groceries, so watch this one), [Good to Grab](https://thebetterindia.com/398332/good-to-grab-food-waste-solution-sustainability-landfills-app-hyderabad).
- [Water by product](https://ourworldindata.org/grapher/water-withdrawals-per-kg-poore): Poore & Nemecek 2018, via Our World in Data.
- Pickup factor: UK Government 2025 average diesel van, about 0.25 kg CO₂e per km, read through a secondary database.
