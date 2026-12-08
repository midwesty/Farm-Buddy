# Farm Buddy — roadmap and decisions

BOPware · working title **Farm Buddy** · vanilla HTML/CSS/JS, one file, JSON-style data, Three.js r128 · deploys to GitHub Pages.
**How the files work (Build 3.3 on):** no build step. `index.html` (the one place the build number lives) loads `src/boot.js`, which loads the game data from `data/*.json` (game, crops, animals, items, kitchen, people, places, text) and then the code from `src/*.js` (sim, house, life, render, services, ui, career, kitchen) — every file stamped with the build number so phones never mix old and new files. Runs from GitHub Pages (or any web address), not from a file opened directly. `build.py` only makes a single-file copy (`dist/index.html`) for testing inside the Claude chat. Tests: `test/tests.js` and `test/life_test.js` (node, sim + data, including checks that every data file is valid and listed), `test/smoke.js multi|chat` (headless browser on the real game or the chat copy). Repo: github.com/midwesty/Farm-Buddy — every build is pushed with notes; history there is the backup.

## What it is
One engine, two modes, one save format:
- **Tool (Planner):** draw your real lot, place what you'd build, get honest ranges for cost, harvest, hours and savings. No clock.
- **Career (Game):** the same plan with time running. Weather, events, preserving, skills, automation, business growth.
A plan made in the tool can go into Career **as built** (start with it) or **as a goal** (start bare, plan shows as ghosts).

## Locked decisions (Mat)
- Tone: **cozy**. Difficulty is set by the player through scenario dials, never forced harshness.
- Art: **Option B, storybook** — cel shading, ink outlines, real proportions, horizon with hills. Recipe kit of ~6 shapes; every object has a "tell"; variety from seeded parameters, not new models.
- Views: **Blueprint** (flat, measured), **Diorama** (angled), **First person** — one scene, three cameras.
- **Landscape only** for the game; the blueprint tool may be used in portrait.
- Units: **imperial default, metric toggle** (weight, volume, length, area, temperature).
- Labor valued at **$20/hr by default**, user-editable.
- Career start date: **today by default**, player can pick.
- **Time does not pass while the game is closed.** (Catch-up button later.)
- Saves: **IndexedDB** with 4 slots + autosave, versioned, export/import. localStorage only as fallback.
- Admin panel, password **Noodles77** (Settings → tap the version line 5 times).
- Audio: fully synthesized now; every sound has an id a file can replace in the Builder.
- Toasts (merged, colour-coded, tappable) + a filterable log. Decisions go to an inbox (Career), never a toast.
- Teaching "why" tips with a setting: always / new things only / off. "Why?" buttons stay when tips are off.
- Alcohol and cannabis **in from the start**. Home brewing/wine: yes. Home distilling: no (licensed business tier later). Cannabis: personal grow first, plant limit is a per-state setting the user enters; commercial is its own licence track later.
- Kids: age-gated tasks; no alcohol, cannabis, tobacco, machinery, processing (probably pressure canner too).
- Processing animals: **real effort, implied visuals** — shed, silhouettes, packaged cuts out. Pay-a-processor option is a van that drives off with them and returns cuts. Chilling capacity caps batch size.
- Household members: traits (+/−), diet as a demand profile (not a negative), farm-hours toggle, jobs, simple look editor.
- Skills: **24 skills, six families**, learn-by-doing XP for everyone (player, household, employees). Skills never drop; **reputation** with buyers can. Every skill must lower a real expense or make something sellable.
- Automation: one task engine, three control layers that unlock with scale — **chore board** → **priority grid** (RimWorld-style) → **stations and routes** (Schedule I-style clipboard). **Managers** with standing orders on top; the manager is a role anyone can hold (employee paid more, family costs hours, or you). Track **manager fill-in hours** as the bottleneck signal. The player character can be on autopilot or taken over at any time.
- Careers in Career mode: abstract job ladders with promotions, school/certs, part-time and remote, layoffs; farm skills can open jobs. No job minigames.
- Business ladder: friends/farm stand → farmers market → CSA → restaurants and small grocers → regional → national. One scaling licence now; real per-state rules slot in later as data.
- Kitchen/preserving is a **main pillar**: per-crop method recipes as real steps with equipment, consumables (lids single-use, jars reused), capacity, power, quality and shelf life. Do-it-yourself vs outsource (neighbour, rented commercial kitchen, co-packer) at every scale.
- Every scenario starts with a **normal kitchen** (fridge-freezer, 4-burner range, double sink, basic knives, two pots, sheet pans, ~20 sq ft counter).

## More locked decisions (after Build 1 testing)
- **Accessibility is a standing rule for every BOPware game.** Every build must keep passing the accessibility checks in the test circuit.
- **Disclaimer:** "made for fun, not advice" on first launch, in Settings → About, and at the foot of the Ledger.
- **Day model:** time runs continuously; sleeping in a bed skips to morning (Valheim); working late costs tiredness; optional setting "Hold at 4 AM until I sleep" for Schedule I-style play.
- **Morning almanac** every game day (yesterday's harvest, meals, spending, spoilage; today's weather and jobs; one real-almanac tip). Alerts in three levels: toasts, inbox (decisions), and a "Needs attention" panel with suggested next jobs, each tappable.
- **Real almanac (tool side):** "this week" planting/starting/harvest/preserve guidance from frost dates and crop timing, plus local climate history (statewide first, ZIP later).
- **Needs:** four per person — Fed, Rested, Comfort, Morale. Fun and time off feed Morale (no separate Fun need). Home quality (space per person, beds, temperature, cleanliness, decor) feeds Comfort. Moodlets, light and funny. Employees: Morale only. Cozy default never punishes hard; hardcore makes needs strict. No thirst meter.
- **Eating:** meals come from the pantry automatically; groceries are auto-bought at store prices when stores run short. In first person you can pick what you eat from the fridge. **Players set eating preferences / designate stores** (what gets eaten first, what's off-limits, e.g. "save the jam for winter").
- **Time controls:** pause, 1×, 2×, 4×, 16× (1× ≈ 1 real second per game minute), auto-pause on important events.
- **NPC portrait strip** with activity icons; tap to select, Follow camera, Take control / Release.
- **House:** template floor plan from house size; drag walls to resize (costs money per sq ft; existing house free in the tool, additions priced); wall-mounted things move with walls.
- **Freezers / powered items:** for now the whole lot has power; anything can go anywhere. Without a roof over it, a freezer warns, wears faster and can break. Carport / lean-to roof item. Power lines and a real grid → roadmap.
- **Backups:** GitHub repo (Mat links GitHub at claude.ai → Settings → Connectors, starting with this project) so every build is pushed with history.

## Build 7.5 — done (the phone in your hand)
- **Option (Settings → Hands-on jobs → "Hold the phone up in your hand"):** in first person the farm phone comes up in your hand like a real phone: the panel becomes a phone screen with a notch and big app icons for Crew, Jobs, Schedule, Hire, Gear, Sell, Projects and Town, your hand raises a phone in 3D, and the world stays visible beside it. Off by default; menus work the same either way (keyboard, controller and screen reader included).

## To check and decide when Mat tests (saved Dec 7)
- Kitchen looks dark early in the day: add a kitchen light that turns on during batches?
- Carrying: the house offers the first load something needs (feed, then the produce crate, then water). Add a chooser?
- Phone held sideways: hands sit low behind the buttons; the tool bar sits under the family portraits. Cramped?
- Do the simple-shape hands and tools hold up next to the rest of the art?
- Eggs: backyard eggs cost about $3.37 a dozen to produce vs $2.32 at the store. Raise the farm-stand egg price so eggs feel rewarding?

## Build 7.4 — done (carrying, feedback, kitchen stations in 3D)
- **Carry things in first person:** a hay bale from the hay shed or barn to the grazers, a feed sack from the house or a shed to the coop, a crate of produce from the house to the farm stand, an armload of firewood from the woodpile to the house (cozy night), a bucket of water from a rain barrel to a pen or bed. You only see "Pick up…" when something somewhere needs it. Heavy loads slow your walk; delivering does the job about 40% faster. Press with nothing in sight (or leave first person) to put it back.
- **Feedback where you work:** "+3.2 lb tomato", "+6 eggs", "Watered ✓" float up from the spot, with a burst of leaves, splashes, dust or hay (just the text with Reduce motion).
- **Kitchen stations in 3D:** doing a batch by hand in first person walks you to the real sink, counter and stove for each station; produce sits on the counter and disappears as you prep, jars fill to the line and get their lids, the canner or pot steams on the stove. The step panel docks at the bottom so you can see your kitchen.

## Build 7.3 — done (first-person feel, Schedule I style)
- **Your hands and tools on screen:** an arm in your shirt color and skin tone holding the current tool: hands, harvest basket (fills up as the pantry does), watering can (tips and pours), hoe, trowel and seed packet, pail and feed scoop, fishing rod, splitting maul. Tools swing when you work, with a sound for each (pluck, pour, chop).
- **Hotbar:** 8 slots. Keys 1–8, the mouse wheel, D-pad left/right, or tap. The right tool comes out on its own when you start a job (Settings can turn that off). V changes the view.
- **Aim at what you work on:** a crosshair in the middle, a floating prompt ("F: Water: beans", or "A" on a controller), and a gold ring on the ground around the target. Do job works on what you're looking at first, then the nearest job.
- **Feel:** footsteps (soft on grass, wooden indoors), a gentle head bob and hand sway (off with Reduce motion). The prompt is read out for screen readers.

## Build 7.2 — done (farm pets, more real data)
- **Farm dog and barn cat** (Town tab → Farm pets): adopt from the shelter, name them, pick a color. The dog follows you around (in first person too) and counts as half a guardian dog against foxes, coyotes and the like; the cat keeps mice out of the feed (without one, mice now and then cost $15–40). Walk up and press Act to pet them. Food and a yearly vet visit cost money; everyone's mood gets a lift.
- **Real data, second pass:** BLS October 2026 prices for eggs ($2.32/dozen), milk, tomatoes, potatoes, lettuce, strawberries and meat; laying hens 150–260 eggs a year and a quarter pound of feed a day; meat chickens about 10 lb of feed to market (extension sources noted in the data).

## Build 7.1 — done (town: neighbors, county fair, growing up)
- **Phone → Town tab.** Five neighbors with names, stories and friendship (stranger → neighbor → friend → close friend). Bring them something (♥ marks what they love); help when they stop by asking a favor; friendships fade if you never visit.
- **What friends do:** June bakes and talks up your stand (reputation); Earl sells hay 20% cheaper; Rosa buys two dozen eggs a week for her taquería; Pete sharpens your tools twice a year; the Brooks teens pitch in when you're behind (close friends).
- **County fair, August 10–16:** enter your best vegetable, fruit, canned goods, dozen eggs, honey and handcrafts ($5 a class). Judging on the 16th by quality plus skill: blue $50, red $25, white $10, reputation, a mood boost and a ribbon list.
- **Growing up:** everyone has an age and a birthday. Kids become teens at 13 (and start helping), adults at 18, elders at 67. At 18 they choose: stay and farm (with a part-time town job) or head out into the world.

## Build 7 — done (hands-on first person, gamepad, weather)
**Mat's decisions:** ask "By hand / Quick" and remember per job; modest rewards (about 10–20%); animal processing stays off-screen; gamepad now (a tester couldn't use a controller); any order.
- **Hands-on jobs** (walk up in first person and press Do job, or "by hand" on a bed/pen panel): pick only the ripe ones (or dig the good potatoes and leave the rotten), pull weeds not seedlings, water every dry patch, plant at the marked spacing, collect eggs (lift the broody hen). Faster by about 10–20%, better quality on the harvest, extra skill, a good mood.
- **Kitchen stations** (Kitchen → Batches waiting → by hand): the stations follow the batch's real steps: wash; shuck, shell, snap, peel or cut; blanch and count the minutes; add the acid; fill jars to the headspace line (overfilling is a mistake); rims and lids; keep a rolling boil or hold the pressure gauge (a drop restarts the timing, as the tested guides say). Better quality and fewer failed seals.
- **Fishing by hand** (pick the spot for the time of day, wait and set the hook, reel with the right tension or the line snaps), **splitting firewood** (easy rounds, then wedge-and-maul the knotty one), **milking by hand** (top, then down), and **running the market stall** yourself on market day (find what each customer wants and make the right change: more shoppers and reputation).
- **No timers anywhere.** One-button mode does the next right thing with one press. Every spot has a spoken label. Settings: ask / always by hand / always quick.
- **Gamepad:** standard controllers. First person: walk, look, A do job, X jump, RT sprint, Y phone. Overhead: pan, rotate, zoom, A picks what's under the center circle, X build menu. Menus: D-pad/stick moves between buttons, A presses, B back, LB/RB tabs. LB/RB time speed, Start pause, View changes view. Dead zone, look speed and invert in Settings, with the full button list.
- **Weather events** (Settings: normal / wild / off): severe storms (flatten tall crops, power blips), hail (uncovered beds lose about half), heat waves (beds dry fast, hens lay less without shade and water), dry spells (no rain for weeks), blizzards (roads close: no commute or market) and cold snaps. A warning a day or two ahead, prep jobs (cover the beds, shade and water, bed down for the cold) and a forecast line in the almanac.

## Build 6.1 — done (the extras list)
- **Freeze dryer** ($2,900): about 10 lb a load, a day and a half per cycle, uses power; food keeps for decades in mylar bags with oxygen absorbers; worth more per pound; sells under cottage food rules.
- **Root cellar** ($4,500): new cold storage (80 cu ft, no power). Potatoes, carrots, parsnips, beets, turnips, cabbage, apples, pears and leeks keep 2–5 months.
- **Smokehouse** ($900): dry-cure with salt and curing salt for a week, then smoke to 150°F inside. Pork, poultry, any meat, and fish fillets.
- **Heritage breeds that raise their own young:** heritage turkeys (toms, broody hens, poults) and heritage pigs (sows farrow litters with a boar).
- **Hive splits:** a strong hive gets crowded in spring; split it within about 12 days or half the bees swarm off and honey is halved. The split fills an empty hive, or sells as a starter colony.
- **Fishing:** fish your pond (stocked catfish plus wild bluegill) or take a half-day lake trip (needs a $25 license): bites depend on dawn/dusk, season, weather, skill and tackle. Catch and keep (fillets in the fridge) or catch and release. Wild fish can't be sold.
- **Fun things:** piano, guitar, game table, reading chair; outside: fire pit (evenings, burns a little firewood), porch swing, hammock, swing set, picnic table, horseshoe pit, gazebo. Using them lifts morale; people use them on their own in free time; outdoor fun makes home nicer.
- **Projects** (phone → Projects): plan the garden, sharpen tools (faster garden work all season), build a bookshelf, birdhouses, mend clothes, sew a quilt, knit from your own wool, make soap, pour beeswax candles, cut deadfall for firewood, clean saved seed (cheaper seed order). Needs a workbench/workshop, a craft table, or the kitchen. A weekly winter nudge.
- **Bigger catalog:** hoop house 20x48, potting shed with grow lights, deluxe walk-in coop (16 birds), gambrel barn (8 animals, 600 bales), pole barn (400 bales), workshop, workbench, 8 kW solar.
- **Altitude from your ZIP or location** (Lot panel; looks it up online only when tapped). **GPS lot measuring:** walk the corners, mark each, and the lot becomes that shape.
- **Data editor** (Admin → Data editor): every data file and table, edit entries with checks, copy an entry as a new one, delete, download or copy the changed file for the repo. Edits stay on the device until reset.
- **Sourced data, first pass:** egg, milk, tomato, potato and lettuce prices from BLS 2026 averages (eggs now about $2.27 a dozen at the store, so homegrown eggs save less than before but sell well at the stand); blanching times checked against the NCHFP freezing guide.

## Build 6 — done (business: selling what the farm makes)
**Mat's decisions:** start by giving extras to neighbors (goodwill, favors back) or a roadside stand with an honor box; the farmers market unlocks with a vendor spot and insurance. Food rules modeled simply by product type (rules vary by state). Fair prices that move with the season, plus reputation. Grocers, restaurants and a CSA now; national distribution later. You or anyone you assign sells; a market day is a half-day trip with a truck or rented van.
- **Phone → Sell tab:** reputation, sales by channel, every homegrown product with where it can go and why not, a "Sell extras" switch (also on Pantry rows), and how many days of food the family keeps first (default a week).
- **Food rules by type:** produce, eggs, honey and fiber sell anywhere. Jams, pickles, water-bath canned fruit, ferments and dried goods need the cottage food registration. Pressure-canned food, homemade cheese/butter/yogurt and home-butchered red meat never sell. Home-processed poultry sells direct with a business license (the small-producer exemption). Processor-packaged meat needs a meat sales license, insurance and a chest freezer for sales. Raw milk is farm-stand only. Unsafe or questionable jars and store-bought food never sell.
- **Neighbors:** give extras every few days; goodwill raises reputation and neighbors sometimes return the favor (a pie, help with chores, a dozen eggs, a borrowed tiller, gardening tips, word of mouth).
- **Farm stand** ($250, Build menu): restocked every morning (a 15-minute chore), shoppers by reputation, season and weather, money in the honor box (now and then it comes up short).
- **Saturday farmers market** (May–Oct, 7–noon): someone free (or who you pick) loads the truck or a rented van ($45) and is away for the half day; booth fee $25; more shoppers and better prices; the seller's sales skill brings more customers.
- **Grocers and restaurants:** a co-op, bistro, diner and bakery with weekly wants; Wednesday deliveries at about 60% of retail; three short deliveries and they drop you. Needs a business license, insurance and some reputation.
- **CSA:** pick how many members to aim for; sign-ups January to April pay up front ($25 a box × 20 weeks); boxes packed Thursdays from mid-May; light boxes cost reputation and fewer members renew.
- **Prices:** each product's value × a direct-sale premium × the season (tomatoes cheapest July–September, eggs cheapest in the spring flush) × quality. **Licenses** renew every January (optional). A used pickup ($6,500) ends van rentals.

## Build 5 — done (automation: the farm phone)
**Mat's decisions:** a phone app instead of a clipboard, with scheduling and hiring tabs. Assign work from menus, lists or the map in all three views, without walking to the person. Hired help sits idle unless you or a manager gives them work. One manager by default (you, family or a hire), more as the crew grows. Family leaves for work and school, with holidays. Hired workers get the shift you pick, overnight included. Payroll is wages plus about 10% for taxes and insurance. A live-in farmhand (room and board, cheaper). All the chore gear.
- **Phone** (rail button, person card, any pen or bed panel, and a 📱 button in first person):
  - **Crew:** everyone, what they're doing, their morale, the manager, payroll.
  - **Jobs:** every waiting job with a "who does it" picker; "Give work" for one person; **standing orders** (who, which jobs, anywhere or at chosen places).
  - **Schedule:** shifts (early, day, evening, overnight +15%), workdays, family schedules, vacation days (10 a year), upcoming holidays.
  - **Hire:** a weekly job board (skills, traits, asking wage), commuter or live-in.
  - **Gear:** tools.
- **Rules:** hired help only does standing orders, jobs handed to them, or what the manager assigns; with nobody managing, you get a daily "on the clock with nothing assigned" nudge. Family still picks up any chore within their farm hours. Jobs handed to someone stay theirs.
- **Managers:** every hour they hand open jobs to idle hired help, up to what their management skill allows (2 people at beginner, about 8 at expert), and they jump in themselves when 6 or more jobs are overdue. Managing builds the management skill. A second manager is allowed per 6 crew.
- **Payroll** every Friday: hours × wage, overnight bonus, time and a half past 40 hours, plus 10% for employer taxes and insurance. Hired help quits after 5 days of low morale.
- **Live-in farmhand:** about half the cash wage, needs a free bed (another bed in the house or a **farmhand cabin**, $9,000), eats from the pantry, sleeps at the farm, counts toward how crowded the house feels.
- **Holidays and breaks:** common job holidays (New Year's, Memorial Day, July 4th, Labor Day, Thanksgiving and the day after, Christmas Eve and Day); school also gets MLK Day, Presidents' Day, summer (June to mid-August), winter break and a spring break week. Vacation days for family with jobs.
- **Gear:**
  - **Pens:** automatic waterer (faster feeding), heated waterer (no ice chore), 3-day gravity feeder, rollaway nest boxes (half the egg time), hay feeder, milking machine (a third of the time).
  - **Beds:** a sprinkler on a timer (no hand-watering).
  - **Tools:** wheel hoe (weeding 40% faster), broadfork, walk-behind tiller (adults and teens only), garden wagon, paddock mower, yard lights (overnight shifts work at full speed outdoors), egg washer.

## Build 4.1 — done (walking paths, quieter messages)
- **Walking paths:** people walk around walls, buildings, beds and the fence, through doorways and the gate (2 ft grid, A* search, rebuilt when the layout changes).
- **Messages:** a setting for how chatty the game is (everything / skip routine news when sped up (default) / only warnings and decisions). The bell only counts warnings and problems. A repeated message counts up (×3) instead of piling up in the log.
- Tests now check that every code file parses, after a single stray comment stopped the game from loading in testing.

## Build 4 — done (animals in depth)
**Mat's decisions:** breeding is a big part of the game. Processing is never graphic: the van takes animals and brings back packaged meat; doing it yourself happens inside a processing shed (with a feather plucker as its own machine), which shows it's working and then puts out a whole carcass like you'd buy. Cutting meat up in the kitchen can be shown. Animals, pets and people can get sick and die (not graphic), with a setting for whether animals can die. Predators and crop pests are part of it (thorough, balance later), with chores and later upgrades that prevent them. Pasture, hay, scraps and growing feed are gameplay.
**Stage A, done: herds, breeding, milk.**
- **Every animal is an individual** with a name (rename any of them), sex, age, and status. **Pets** are never sold or processed. Animals can be sold (young ones for less). Babies are drawn small.
- **Breeding** (on or off per pen):
  - **Birds:** with a rooster, drake or gander around, hens go broody in spring and summer and hatch their own clutch (chickens 21 days, ducks 28, geese 30). Or put fertile eggs in the **incubator** ($120, 24 eggs). Incubator chicks need a **brooder** ($60).
  - **Mammals:** rabbits 31 days, goats about 5 months, sheep about 5 months, cows about 9 months, alpacas and llamas about 11 months. Litter sizes and fall breeding seasons follow common figures.
  - No male? Book **stud service** (goats $50, sheep $60, a cow's AI visit $70) or buy a male.
  - Meat chickens, big turkeys, feeder pigs and steers don't breed, and the game explains why.
- **Milk comes after birth.** A doe or cow is in milk for about 10 months and needs milking twice a day. Too many missed milkings and she dries up. Bought dairy animals arrive in milk.
- **Dairy in the kitchen:** yogurt (overnight), soft cheese (cheese kit, about a day), aged farmhouse cheddar (cheese press, 2 months of aging), and butter. Yields and prices are typical.
**Stage B, done: health and threats.**
- **Health:** each animal has health that goes up with food and care and down when it goes unfed, its water stays frozen, its bedding is dirty, or the pen is crowded.
- **Sickness:** sickness is more likely when health is low. Each group has its own common illnesses (poultry: coccidiosis, respiratory, mites, bumblefoot; rabbits: snuffles, GI stasis; goats and sheep: barber pole worms, hoof rot, bloat; cattle: mastitis, pinkeye; camelids: worms). You decide: treat at home (cost and a chore), call the vet (more money, faster), or wait and watch.
- **Old age** comes with each kind's lifespan.
- **People** catch a bug now and then, mostly in winter and when run down, and spend 2–3 days in bed.
- **Settings:** animals can die (on by default), trouble level (gentle, normal, tough), predators on/off, pests on/off.
- **Predators by state:** fox, raccoon, hawk, owl, opossum, rat snake, weasel, coyote, loose dog, bobcat, plus black bear and wolf where they live. They leave **signs first** (tracks, feathers, a hawk circling) with ideas for fixing it, then come back.
- **Defenses:** lock up at dusk (a chore), an automatic coop door ($180, no chore), hardware cloth ($120), a covered run ($90), a motion light ($35), fence type (wood, field fence with hot wire, 8 ft deer fence, priced by perimeter), electric poultry netting ($280), a guardian dog, a donkey or llama with goats and sheep, and roosters and guineas sounding the alarm. Predators take eggs, young first, or an animal; with deaths off they only hurt.
- **Crop pests:** tomato hornworms, cabbage worms, squash bugs, cucumber beetles, potato beetles, Japanese beetles, aphids, slugs (worse after rain; ducks help), birds on ripe fruit, deer and wild rabbits. Each shows up with its real sign and fix, grows daily, eats into the harvest, and makes a "pick off pests" chore. Fixes: row cover ($12), bird netting ($15), Bt ($12, caterpillars), insecticidal soap ($9), ladybugs ($25 a season), better fences. Row covers and nets show on the beds.
**Stage C, done: processing and feed.**
- **Processing:** mark animals in their pen (never pets), then do it yourselves or book the van.
  - **Doing it yourselves** happens at the **processing shed** ($1,200), which hides the hard part. Someone carries the animals in, the shed rattles and puffs steam from its vent while it works, and whole birds or carcasses come out (typical dressed weights). The **feather plucker** ($450) spins and makes poultry more than twice as fast. "Cut and wrap ourselves" adds kitchen time. Covers poultry, rabbits, goats and sheep.
  - **The mobile processor's van** drives up to the gate on the booked day, loads the animals, and brings back packaged meat the next day. Pigs and cattle go to the locker and come back in about 10 days. Fees are per head plus a call-out.
  - Batch animals (meat chickens) get their next batch of chicks automatically.
  - Young ones born on the farm and grown out for meat (cockerels, rabbit kits, ram lambs, buck kids, drakes) show up as a decision: keep, sell or process.
- **Canning meat:** chicken or rabbit (pints 75 / quarts 90 min), meat chunks (same), and bone broth (20 / 25 min), all pressure canner, from USDA tested recipes.
- **Pasture:** a paddock ($450, resizable) grows grass by season, stops in hard frost, and slows in heat. Grazers (goats, sheep, cattle, alpacas, llamas, donkeys) eat it instead of bought feed, up to 80%. Overgrazing slows regrowth and wears on health. With two or more paddocks there's a "move to fresh pasture" chore. Realistic numbers: a goat needs about 6,000 sq ft to live on grass alone.
- **Hay:** $6 a bale in summer, $10 in winter. A hay shed ($1,400) holds 300 bales and a barn 200; the 40 on a tarp slowly spoil. Grazers eat stored hay before bought feed, and your own hay crop gets baled into the stack.
- **Kitchen scraps** (a share of every harvest) feed chickens and pigs first.

**Not yet:** a heritage turkey and pig breeding herd, a cow-calf herd, hive splitting, DIY processing of pigs and cattle, a rendered root cellar and smokehouse, a full fishing system.

## Build 3.5 — done (home life, winter, canning)
**Stage A, done: home actions and radio.** The action button follows what's in reach (Eat, Sleep/Nap, Relax, Radio, Start seeds, or the nearest chore). The person card has Eat now, Relax, Nap/Sleep and Radio. Radio: 7 made-up stations with synthesized music, Morale for everyone at home, captions.
**Stage B, done: winter.**
- **Seeds:** the seed catalog (in Chores) is open November to mid-March and is 20% cheaper than buying at planting time. Crops that do better from transplants get a "start seeds indoors" chore 4 to 10 weeks before the last frost (common extension-service ranges). A grow-light shelf ($180) gives full-strength seedlings, a windowsill gives leggy ones, and no seedlings means buying plants at the garden center. Seedlings go in with a head start.
- **Tender crops wait about 10 days past the average last frost.** A light frost (30–32°F) sets them back; a hard freeze kills them.
- **Animals in winter:** water freezes overnight, so "break ice" becomes a morning chore. Skip it and they lay less the next day. Bedding gets changed weekly ($6 of straw). Short days already cut egg laying.
- **Firewood and the wood stove:** woodpiles hold 2 cords and the stack you see shows how much is left. Buy wood split ($300 a cord) or as logs to split yourself ($200 a cord, about 8 hours a cord, teens and adults only). The wood stove ($2,500 installed) burns wood on cold days, cuts the heating bill (estimate about $0.20 per heating degree day for 1,500 sq ft), and warms everyone up in the evening.
- **Cold frames ($120) and greenhouses** keep cold-hardy greens growing through winter (half speed, on days above 25°F inside) and can be planted in fall.
- Sample farm now has a seed shelf, a wood stove and a cold frame of spinach.
**Stage C, done: canning and fermenting.**
- **Tested recipes only (USDA Complete Guide, 2015 revision, via NCHFP):** 20 canning recipes (crushed tomatoes with lemon juice; green beans, carrots, potatoes, beets, corn, peas, squash cubes, sweet potatoes, okra and asparagus in the pressure canner; apple slices, applesauce, peaches, pears, cherries, plums, berries, jam and quick dill pickles in the water bath) and 2 ferments (sauerkraut, about 4 weeks; fermented dill pickles, about 3 weeks). Each recipe has real times for pints and quarts, headspace, acid, and steps with the why.
- **Altitude** (Lot panel, typed in for now, with a hint on finding yours): water-bath time goes up 5 minutes per altitude band; pressure goes from 10 to 15 lb on a weighted gauge above 1,000 ft, and from 11 to 15 lb on a dial gauge. If altitude isn't set, the game assumes under 1,000 ft and says so.
- **Gear:** water-bath canner $40, pressure canner $150 (dial) or $330 (weighted), canning tools $15, fermenting crock $60. Jars ($1.10–1.50, reusable, in use while they hold food) and flat lids ($0.35, single use). About 2% of jars don't seal; those go in the fridge to eat that week.
- **Safety: game vs tool.** In Career, "Do it my way (not recommended)" lets you water-bath low-acid food, skip the acid, halve the time, reuse lids, or go light on salt. You get a clear warning, and the jars are marked unsafe or questionable (Zomboid-style, nothing hidden). Meals never eat them. You can toss them, or eat some anyway: unsafe means two days sick in bed, questionable is a 35% chance of a day in bed. The planning tool only offers tested methods.

**Not yet:** canning meat and broth (comes with the animals build), jelly from juice, salsa, relish, pressure-canned tomato products, freeze-drying, root cellar, steam canners.

## Build 3.3.1 — done (Career fixes from playtest)
- Walking in first person no longer turns autopilot off. Before, switching people while walking could leave someone stuck with autopilot off (not eating, not going to work); older saves are repaired on load.
- While you're in control you still live your life: a "time to eat" reminder at meals (tap to eat), you grab a snack if you're starving, and a heads-up before work with a "stay home today (no pay)" option; otherwise you leave 30 minutes later and the camera follows you.
- Real-feeling temperatures: overnight lows follow the year from your hardiness zone and frost dates (Springfield: about 22°F in January, 40°F at the frost dates, low 60s in July), with warm and cold spells. Snow only when it's actually below freezing.
- Career "Today's date" (Lot panel) moves the calendar and updates the weather and the garden plan right away; beds go back into the plan whenever the spring window is open, not only on one exact day.

## Build 3.3 — done (Files split back up)
Game data moved out of code into readable JSON files (one record per line, so you can read and edit them on GitHub); no build step; build-number stamping on every file; friendly message if a file is missing or has a typo; data checks in the test circuit; plain messages no longer block taps on the farm. Plus the 3.2.1 fixes: Jump/Sprint/Do job fire on touch so they work while holding the joystick, jump onto and over low furniture and garden beds, camera buttons fold away behind a small toggle, the walking hint goes away, furniture can be tapped in the Inside view.

## Decisions for Build 3.2 / 3.5 (Mat)
- Walls are fully editable; **windows are placed by the player**. Start with a small functional set of building pieces, then **expand the building catalog** so people can make their place fancy or match their real house (more window/door styles, flooring, paint, trim, stairs, porches, decks, fireplaces, second floors).
- **Canning safety — game vs tool.** In the game you're allowed to make unsafe food (wrong method, not enough time, skipped headspace), but you get a clear warning before you do it, and the jar is marked plainly as questionable/bad, Zomboid-style — nothing hidden for you to "discover" by getting sick. In the planning tool, only methods and times from tested sources are offered.
- **Altitude:** the player types it in for now (with a hint on how to look it up, since most people don't know theirs). Automate from ZIP/GPS later.

## Build 3.2 — done (House polish)
Inside walls are no longer locked to the template: **Edit inside walls, doors and windows** (house inspector) opens a tool bar — Draw wall (drag across the floor; ends snap to a nearby wall so a quick drag splits a room, live ✓/✗ preview with length and price), Remove (inside walls, doorways, windows, extra outside doors — you always keep one way in), Doorway (on any wall; outside walls get a real door), Window (outside walls), Name rooms (pick a kind and a name; rooms are found automatically from the walls), Done/Esc · prices: inside wall about $30/ft, doorway $150, window $300 — charged in Career, shown in the tool · walls can't go through furniture · room names float in the Inside view · the front door sits in the middle of the longest clear front wall, with a porch · **first person collision**: you can't walk through house walls, furniture, trees or fences; doorways and the fence gate are open; sprinting can't tunnel through · **a furnished house can turn** (Rotate on the house turns everything inside with it, if it fits on the lot) · resizing the house reshapes the walls · saves v4 (older saves get walls built from their rooms).

## Build 3 — done (Interior and kitchen)
House interior from a template (living room and kitchen at the front, bedrooms and bath at the back, bedroom count adjustable) with walls, doorways, a wood floor and a lamp · Inside view (roof off, walls cut low) from the view bar; first person walks in the front door · drag the outside walls to resize the house (things against that wall slide with it; additions priced at about $150/sq ft — charged in Career, priced in the tool); number-box resizing scales everything with the house; a furnished house can move but not turn yet · 18 inside items (fridge, range, sinks, utility sink, counters, island, dishwasher, dehydrator, vacuum sealer, pantry shelving, beds, bunks, sofa, table, bookshelf, rug, plant, TV) with wall-mounted items snapping to the nearest wall · every plan starts with a furnished normal house: fridge with top freezer, range, double sink, counter, table, sofa, rug and a bed for everyone · storage limits: fridge, freezer and dry storage in cubic feet; food goes to the right place and overflows to the counter (spoils faster) with a warning · Kitchen panel: storage bars, stations (basins, burners, oven, counter space, dishwasher, sealer, dehydrators), a step-by-step batch planner (wash, trim, boil, blanch in pot-sized batches, ice bath, dry, tray-freeze, pack and label; or toss it in raw; or dry in the oven or dehydrator; or cure), with hands-on minutes, waiting time, supplies, power, output label, quality, shelf life and space · equipment (pots, stockpot, blancher, sheet pans, spinner, mandoline, food processor, chef's knife) and supplies (zipper bags, freezer bags, tubs, silicone bags, freezer-safe jars, vacuum bags; reusables come back when the food is eaten) to buy · Career: batches go on the chore list for whoever you pick, skill "Preserving" grows, quality depends on method, container and skill; drying and curing wait out their hours; outsourcing to a neighbor (keeps a third), hired help, a community kitchen (your time, faster, plus the drive) or a co-packer (100 lb minimum, two weeks) · funny-but-true labels ("Freezer-burn-in-waiting green bean brick") · freezers without a roof wear out and can break (red tag, fix for $120, overflow thaws); carport item covers them; garages and sheds count too · power cost for everything you add · home score (room per person, beds, seats, table, decor, a TV) drives Comfort · Ledger preserving plan: best method per crop, hours per 10 lb, freezer space needed, and an optional "count preserving my extra food" that values preserved surplus near full price, limited by your storage · saves v3 (older saves get a furnished house).

## Build 2 — done (Time and people)
Career mode from the title (sample farm, your saved plan, or a bare quarter acre; comfortable/normal/tight money; start today, at spring, or any date) · clock with pause/1×/2×/4×/16× (1 game minute per real second at 1×), P and [ ] keys · day and night lighting from real day length, glowing windows, rain and snow · daily weather and frost from your climate · crops: planting windows (tender vs hardy), growth stages you can see, one-time vs keep-picking harvests, frost kills tender crops, perennials and trees bear in their season and only after their establishment years · animals: daily feeding, eggs that slow in short winter days, milk, honey in late summer, shearing in spring, batch meat birds that ask to be processed (pay the van / do it yourselves / wait a week) · people: four needs (Fed, Rested, Comfort, Morale), moodlets, sleep schedules, jobs with commutes and paychecks, school for kids, three meals a day from the pantry (packed lunch at work/school), groceries bought automatically when short · chores generated each day, done by whoever is free (or assigned per job type), with farm minutes per person, age and trait limits, and skill XP that levels people up · pantry with shelf life, spoilage, eating order and per-item Eat first / Normal / Save · morning almanac with yesterday's numbers, weather, overdue jobs and a seasonal tip · Needs attention panel and decisions inbox · portrait strip with activity, tap for the person panel (needs bars, moods, skills, Follow, Walk as them, Autopilot, give them a job next) · first person in Career = you are that person; "Do job" works on the nearest job · sleep until 6 AM, optional Hold at 4 AM · career money: living costs, feed, fees, paychecks; buying things costs money, selling gives half back · saves v2 (v1 tool saves still load).
Balancing notes: hunger was too fast in the first pass (people hit 0 overnight); now about 100 points a day against three 40-point meals. Chore minutes are derived from the same labour estimates the Ledger uses, so the game and the plan agree.

## Build 1.5 — done
Disclaimer · accessibility settings (text and button size to 200%, high contrast, reduce motion, thicker ink outlines, sound captions, simplified numbers, on-screen camera buttons, mirrored one-handed layout, first-person field of view, rebindable keys) · Farm list (text version of the whole farm, select anything) · Exact spot placement by typing feet · keyboard play for everything (arrows nudge items, pan the view or walk) · focus management, modal focus trap, skip link, announced messages, ✓/✗ and icons so nothing relies on colour · touch: one finger pans, two fingers pinch-zoom and twist-rotate; mouse: left-drag pans, right/Ctrl-drag rotates, wheel zooms at the cursor · double-tap to fly to anything · panels expand to full screen and sections collapse (both remembered) · joystick hides when a panel is open · walk/jog by stick distance, sprint, jump, snap turns · accessibility checks added to the test circuit (every control named, every field labelled).

## Build 1 — done
Lot drawing (rectangle, draggable corners, add/remove corners, edge lengths, north arrow) · ZIP → state climate with overrides · 36 placeable items with storybook recipes · 57 crops, 23 animals · beds/trees/bushes/trellises take crops, houses take animals with capacity and batches · drip toggle · household with jobs, take-home pay, traits, looks, diets, cannabis limit, living budget · Ledger (rough/typical/great year, Year 1 vs established, food vs need with surplus at 25%, costs, water and rain catch, power and solar, pantry runway, five-year table, "what if I worked less") · Journal (track real results vs plan) · saves (IndexedDB, 4 slots + autosave, copy/download/import/paste, storage meter, persist request) · settings · log · admin (tests, sample farm, fills, data editor, toasts, sounds and file replacement, save dump/wipe, cheats flag) · synthesized audio · toasts and tips · landscape HUD, portrait blueprint mode · in-page test circuit.

## Next builds (re-ordered after testing)
- **Next: Build 3.5 — Fermenting and canning** (water bath and pressure canning with tested-recipe safety rules), then freeze-drying. House interior (kitchen, pantry, cellar, garage as working rooms), station recipes for every crop × method with real steps from tested sources (USDA home canning guide / NCHFP), equipment tiers and capacity, consumables, freezer and shelf space limits, spoilage clocks, outsourcing options. Surplus value comes from what you actually preserve.
- **Career layer** (folded into the builds above and after): seasons, weather from the climate, events, skill XP, scenarios and difficulty dials, career ladders, "as built / as a goal" import from the tool.
- **Build 4 — Animals deep.** Daily care, laying seasonality (shorter days, coop lights), processing flow, predators by region, feed grown vs bought.
- ~~Build 5 — Automation~~ done.
- ~~Build 6 — Business~~ done. Later: national distribution, regional prices, real rules by state.
- **Build 7 — First person hands-on.** Picking, shucking, canning by hand, Schedule I-style.

## Known limits (next to address)
- Walls are straight and on a 1 ft grid, one storey, one wall style. Changing the bedroom count resets the inside walls to a fresh layout.
- New rooms you draw don't get a doorway automatically (a tip reminds you).
- People in Career walk in straight lines, so they can still cut through walls; only first person collides (pathfinding comes with automation).
- Blanch times, prep minutes and freezer life are from common home-freezing guidance and need checking against the USDA/NCHFP tables in the data pass.
- Weather comes from statewide averages; events (storms, hail, heat, blizzards) are by month, not yet by region.
- Animal health, predators, and breeding are not simulated yet (Build 4).
- Employees, managers and the priority grid come with automation (Build 5).

## Roadmap ideas (agreed, not scheduled)
- **ZIP-level climate** (not statewide), regional prices, utility rates by ZIP.
- **Shade map** from house, trees and fences through the seasons.
- "This week" almanac for real users; push reminders.
- Soil health per bed (rotation, compost); seed saving with plants adapting to your yard.
- Pests and predators by region; fencing answers.
- Plan A vs Plan B side by side; undo history.
- Real regulations by ZIP: zoning, rooster bans, HOA, cottage food, meat sales, cannabis, business licences.
- Builder app: edit all data, recipes, sounds and music.
- **More winter things to do:** building and repair projects, cooking and baking from storage, crafts and skills (sewing, woodworking), heat lamps and heated waterers, cutting your own firewood from trees, more winter fun.
- **Fun and morale things:** a **radio** object with a station list to pick music (helps Morale, maybe chores go faster with music); expand fun items in general (games, books, instruments, porch swing, fire pit, hammock, pets) that feed Morale and other stats.

## Data honesty — what needs a sourced pass
Every number in Build 1 is marked `conf: est` or `low`. Before anyone trusts the tool for real money, replace with sourced ranges:
1. **Crop yields and labour hours** per sq ft — labour estimates vary widely between sources; verify first.
2. Grocery prices: eggs, milk, meat, tomatoes, potatoes, lettuce and strawberries done from BLS Oct 2026 averages; layer and broiler feed and egg rates from extension sources (Build 7.2). Still to do: the rest of the crops (BLS stopped publishing many), feed prices, regional variation. Worth knowing: Maryland Extension puts the backyard cost of a dozen eggs around $3.37 without labor, above the store's $2.32, so eggs are a hobby or a sales item more than a savings item.
3. State climate table (zone, frost dates, rain, power, solar) → move to ZIP level.
4. Household budget defaults (BLS Consumer Expenditure Survey).
5. Animal production, feed and labour figures (extension services).
6. Federal home-brewing limits and state cannabis home-grow rules.

## Engineering rules (carried from other BOPware games)
- One function owns each shared truth (footprints come from `Sim.dims` everywhere: ghost, placement, labels, frames).
- Every command a player needs has a button; the test circuit checks both directions.
- No double-firing taps: one delegated click handler, never touchstart + click.
- Continuous input is latched and cleared on window blur.
- Prompts explain the action, not the vocabulary.
- Every save is version-stamped; old saves migrate or are refused with a reason.
