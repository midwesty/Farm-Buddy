// ================= FARM BUDDY DATA (Build 1) =================
// Every number is a planning estimate. conf: "est" = researched-from-general-knowledge
// placeholder awaiting a sourced pass; "low" = rough, verify before trusting.
var FB_DATA = (function () {
  var D = { version: 1, build: 1 };

  D.meta = {
    laborRateDefault: 20,
    taxRateDefault: 0.2,
    weeksPerYear: 52,
    surplusValueFactor: 0.25, // surplus beyond household need counted at 25% (gifts, swaps, some spoilage)
    skillYieldFactor: { beginner: 0.6, novice: 0.75, competent: 0.9, expert: 1.0 },
    skillLaborFactor: { beginner: 1.6, novice: 1.3, competent: 1.1, expert: 1.0 },
    note: "All prices are rough US national averages, conf est/low. Regional prices arrive in a later build."
  };

  // ---------- preservation methods (Build 2 fills step recipes) ----------
  D.methods = {
    fresh:      { name: "Eat fresh", why: "Best flavor, no work, but only lasts days to weeks." },
    root_cellar:{ name: "Root cellar", why: "Cool, dark, humid storage keeps roots and squash for months with no power." },
    dry_store:  { name: "Dry storage", why: "Cured onions, garlic and dry beans keep for months in a dry, airy spot." },
    freeze:     { name: "Freeze", why: "Fast and keeps most nutrients. Most vegetables need blanching first or they lose quality quickly. Costs freezer space and power." },
    can_wb:     { name: "Water-bath canning", why: "Only safe for high-acid foods (fruit, pickles, acidified tomatoes). Shelf-stable, no power to store." },
    can_p:      { name: "Pressure canning", why: "Required for low-acid foods like carrots, beans, meat and broth. The higher temperature is what makes it safe." },
    dehydrate:  { name: "Dehydrate", why: "Removes water so food keeps for months in jars. Great for herbs, peppers and fruit." },
    ferment:    { name: "Ferment", why: "Salt and time turn cabbage, cucumbers and more into sauerkraut and pickles. Little equipment." },
    freeze_dry: { name: "Freeze-dry", why: "Keeps for years and stays light, but the machine is expensive and power-hungry." }
  };

  // ---------- crops ----------
  // kind: bed (yield lb per sqft per season) | plant (per plant per year, bed-planted) |
  //       tree | bush | vine (per plant per year once bearing)
  // row: id, name, family, cat, kind, yLo, yHi, sqftPerPlant, daysToMaturity, price$/lb,
  //      laborHrs (per 100 sqft per season for bed; per plant per year otherwise),
  //      startCost ($ per sqft for bed, $ per plant otherwise), water in/wk, yearsToBear, methods, color, shape
  var C = [
    ["tomato","Tomato","nightshade","veg","bed",1.0,2.0,4,75,2.00,6,0.15,1.5,0,"freeze,can_wb,dehydrate,fresh","#d94a36","staked"],
    ["potato","Potato","nightshade","veg","bed",0.5,1.0,1,100,0.90,3,0.25,1,0,"root_cellar,can_p,freeze","#c9a46a","bush"],
    ["pepper","Bell pepper","nightshade","veg","bed",0.3,0.7,2,70,2.50,4,0.15,1.25,0,"freeze,dehydrate,ferment,can_wb","#3f9a3a","bush"],
    ["hotpepper","Hot pepper","nightshade","veg","bed",0.2,0.5,2,80,4.00,4,0.15,1.25,0,"dehydrate,ferment,freeze,can_wb","#e0482f","bush"],
    ["eggplant","Eggplant","nightshade","veg","bed",0.4,0.8,4,75,2.00,4,0.15,1.25,0,"freeze,dehydrate","#6b3f8a","bush"],
    ["onion","Onion","allium","veg","bed",0.5,1.0,0.11,110,1.20,4,0.15,1,0,"dry_store,freeze,dehydrate","#d9c27a","spike"],
    ["garlic","Garlic","allium","veg","bed",0.25,0.5,0.25,240,5.00,3,0.6,0.75,0,"dry_store,dehydrate,ferment","#efe7d2","spike"],
    ["leek","Leek","allium","veg","bed",0.4,0.8,0.25,120,3.00,4,0.15,1,0,"freeze,root_cellar","#9fc27a","spike"],
    ["carrot","Carrot","umbellifer","veg","bed",0.5,1.0,0.06,70,1.00,4,0.05,1,0,"root_cellar,can_p,freeze,ferment","#ec8a2c","fern"],
    ["celery","Celery","umbellifer","veg","bed",0.5,1.0,0.5,120,1.50,6,0.1,1.5,0,"freeze,dehydrate","#9cc77a","spike"],
    ["parsnip","Parsnip","umbellifer","veg","bed",0.4,0.8,0.11,120,2.50,3,0.05,1,0,"root_cellar,freeze","#eadfb8","fern"],
    ["cabbage","Cabbage","brassica","veg","bed",0.5,1.0,2.25,80,0.80,3,0.08,1.25,0,"ferment,root_cellar,freeze","#9ccb84","head"],
    ["kale","Kale","brassica","veg","bed",0.3,0.6,1.5,60,3.00,4,0.08,1,0,"freeze,dehydrate","#4f8a4a","leafy"],
    ["broccoli","Broccoli","brassica","veg","bed",0.2,0.4,2.25,70,2.50,4,0.1,1.25,0,"freeze","#3f7a3e","head"],
    ["cauliflower","Cauliflower","brassica","veg","bed",0.3,0.5,2.25,75,2.50,5,0.1,1.25,0,"freeze,ferment","#efeadb","head"],
    ["radish","Radish","brassica","veg","bed",0.3,0.5,0.06,30,2.00,2,0.05,1,0,"fresh,ferment","#d94a6a","leafy"],
    ["turnip","Turnip","brassica","veg","bed",0.4,0.8,0.25,50,1.50,3,0.05,1,0,"root_cellar,ferment","#d8c6e0","leafy"],
    ["spinach","Spinach","amaranth","veg","bed",0.2,0.4,0.11,45,4.00,4,0.1,1,0,"freeze","#3f8a46","leafy"],
    ["chard","Swiss chard","amaranth","veg","bed",0.4,0.8,1,55,3.00,3,0.08,1,0,"freeze","#c94a4a","leafy"],
    ["beet","Beet","amaranth","veg","bed",0.4,0.8,0.11,60,1.50,3,0.08,1,0,"root_cellar,can_p,ferment","#8a2a4a","leafy"],
    ["lettuce","Lettuce","aster","veg","bed",0.3,0.6,0.44,50,2.00,4,0.08,1,0,"fresh","#a8d68a","head"],
    ["greenbean","Green bean","legume","veg","bed",0.3,0.6,0.25,55,2.50,5,0.12,1,0,"freeze,can_p,ferment","#5aa04a","bush"],
    ["peas","Peas","legume","veg","bed",0.1,0.25,0.11,60,4.00,6,0.12,1,0,"freeze,can_p,dry_store","#7cbf5a","vine"],
    ["drybean","Dry beans","legume","veg","bed",0.05,0.12,0.25,95,1.60,3,0.1,0.75,0,"dry_store,can_p","#a8743a","bush"],
    ["zucchini","Zucchini","cucurbit","veg","bed",1.0,2.0,9,50,1.80,3,0.05,1.5,0,"freeze,dehydrate","#3f7a3a","sprawl"],
    ["cucumber","Cucumber","cucurbit","veg","bed",0.6,1.2,2,55,1.50,4,0.05,1.5,0,"ferment,can_wb","#4f8a3a","vine"],
    ["wintersquash","Winter squash","cucurbit","veg","bed",0.4,0.8,16,100,1.50,2,0.04,1,0,"root_cellar,can_p,freeze","#d98a3a","sprawl"],
    ["pumpkin","Pumpkin","cucurbit","veg","bed",0.4,0.8,20,110,0.80,2,0.04,1,0,"root_cellar,can_p,freeze","#e8862a","sprawl"],
    ["watermelon","Watermelon","cucurbit","veg","bed",0.6,1.2,20,85,0.50,2,0.04,1.5,0,"fresh","#3f8a4a","sprawl"],
    ["cantaloupe","Cantaloupe","cucurbit","veg","bed",0.4,0.8,12,85,1.00,2,0.04,1.25,0,"freeze","#d9b06a","sprawl"],
    ["sweetcorn","Sweet corn","grass","veg","bed",0.15,0.3,1,80,1.20,3,0.05,1.5,0,"freeze,can_p","#e8d25a","stalk"],
    ["sweetpotato","Sweet potato","morningglory","veg","bed",0.5,1.0,1.5,110,1.30,3,0.2,1,0,"root_cellar,can_p,freeze","#b8603a","sprawl"],
    ["okra","Okra","mallow","veg","bed",0.2,0.4,1.5,60,3.50,5,0.1,1,0,"freeze,can_wb,ferment","#5a9a4a","stalk"],
    ["basil","Basil","mint","herb","bed",0.1,0.25,0.5,60,15.00,6,0.2,1,0,"dehydrate,freeze","#4fa04a","leafy"],
    ["herbs","Culinary herbs","mixed","herb","bed",0.1,0.2,0.5,75,12.00,5,0.25,0.75,0,"dehydrate,freeze","#6aa86a","leafy"],
    ["strawberry","Strawberry","rose","fruit","bed",0.4,0.8,1,60,3.50,6,0.4,1,1,"freeze,can_wb,dehydrate,freeze_dry","#d9363a","leafy"],
    ["asparagus","Asparagus","asparagus","veg","bed",0.1,0.2,1.5,0,4.00,3,0.5,1,3,"freeze,can_p","#6a9a4a","fern"],
    ["rhubarb","Rhubarb","knotweed","veg","bed",0.3,0.6,9,0,4.00,1,0.8,1,2,"freeze,can_wb","#c9405a","leafy"],
    ["fieldcorn","Field corn (feed)","grass","grain","bed",0.15,0.3,1,110,0.15,1,0.02,1,0,"dry_store","#e0c24a","stalk"],
    ["wheat","Wheat","grass","grain","bed",0.05,0.1,0.03,240,0.25,1.5,0.02,0.75,0,"dry_store","#d9bf7a","grain"],
    ["oats","Oats","grass","grain","bed",0.04,0.08,0.03,100,0.20,1,0.02,0.75,0,"dry_store","#cdbf8a","grain"],
    ["fieldpeas","Field peas (feed)","legume","grain","bed",0.05,0.1,0.1,90,0.25,1,0.03,0.75,0,"dry_store","#9ab86a","vine"],
    ["hay","Hay / pasture","grass","grain","bed",0.09,0.18,0.1,60,0.08,0.3,0.01,0.75,0,"dry_store","#b8c27a","grain"],
    ["cannabis","Cannabis","hemp","special","plant",0.25,1.0,16,120,2000,4,10,1.5,0,"dehydrate","#4f8a3a","bushTall"],
    ["mushroom","Mushroom logs","fungus","special","plant",1,2,1,365,8.00,0.5,15,0,1,"dehydrate,freeze","#c8b49a","log"],
    ["apple","Apple tree (dwarf)","rose","fruit","tree",50,150,100,0,1.80,4,40,1,4,"root_cellar,can_wb,dehydrate,freeze","#cf4333","tree"],
    ["peach","Peach tree","rose","fruit","tree",50,150,100,0,2.00,4,40,1,3,"can_wb,freeze,dehydrate","#f0a060","tree"],
    ["pear","Pear tree","rose","fruit","tree",50,150,100,0,1.80,3,40,1,4,"can_wb,dehydrate,root_cellar","#c8c25a","tree"],
    ["cherry","Cherry tree","rose","fruit","tree",20,50,100,0,5.00,4,40,1,4,"freeze,can_wb,dehydrate","#a8203a","tree"],
    ["plum","Plum tree","rose","fruit","tree",30,80,100,0,2.50,3,40,1,4,"can_wb,dehydrate,freeze","#6a3a7a","tree"],
    ["fig","Fig tree","mulberry","fruit","tree",15,40,64,0,4.00,2,35,1,2,"dehydrate,freeze,can_wb","#7a4a5a","tree"],
    ["blueberry","Blueberry bush","heath","fruit","bush",5,10,16,0,5.00,1,25,1,3,"freeze,can_wb,dehydrate,freeze_dry","#3a4a9a","shrub"],
    ["raspberry","Raspberry canes","rose","fruit","bush",1,2,4,0,7.00,0.5,8,1,2,"freeze,can_wb","#c8304a","shrub"],
    ["blackberry","Blackberry","rose","fruit","bush",5,10,9,0,6.00,1,12,1,2,"freeze,can_wb","#2a1a3a","shrub"],
    ["elderberry","Elderberry","adoxa","fruit","bush",10,15,25,0,8.00,1,20,1,2,"freeze,dehydrate,can_wb","#3a2a4a","shrub"],
    ["grape","Grape vine","grape","fruit","vine",10,20,50,0,2.50,2,20,1,3,"can_wb,dehydrate,ferment,freeze","#6a3a7a","trellis"],
    ["hops","Hops","hemp","special","vine",0.5,2,25,0,20.00,2,8,1,2,"dehydrate","#8ab84a","trellis"]
  ];
  D.crops = {};
  C.forEach(function (r) {
    D.crops[r[0]] = { id: r[0], name: r[1], family: r[2], cat: r[3], kind: r[4], yLo: r[5], yHi: r[6],
      sqftPerPlant: r[7], dtm: r[8], price: r[9], labor: r[10], startCost: r[11], water: r[12],
      yearsToBear: r[13], methods: r[14].split(","), color: r[15], shape: r[16], conf: "est" };
  });
  // ---------- growing behaviour (Build 2) ----------
  // pick: "multi" = keeps producing for weeks once ripe; default "once" = one harvest
  "tomato pepper hotpepper eggplant kale chard spinach greenbean peas zucchini cucumber okra basil herbs strawberry raspberry blackberry blueberry mushroom".split(" ").forEach(function (k) { D.crops[k].pick = "multi"; });
  // tender: killed by frost and only grows in the frost-free season
  "tomato pepper hotpepper eggplant greenbean drybean zucchini cucumber wintersquash pumpkin watermelon cantaloupe sweetcorn sweetpotato okra basil fieldcorn cannabis".split(" ").forEach(function (k) { D.crops[k].tender = true; });
  // days a fresh harvest keeps in a normal kitchen (counter or fridge) before it spoils
  var KEEP = { tomato:7, potato:150, pepper:14, hotpepper:14, eggplant:7, onion:120, garlic:150, leek:30, carrot:60, celery:21, parsnip:60, cabbage:60, kale:7, broccoli:7, cauliflower:14,
    radish:14, turnip:60, spinach:6, chard:7, beet:60, lettuce:7, greenbean:7, peas:5, drybean:365, zucchini:10, cucumber:7, wintersquash:120, pumpkin:90, watermelon:14, cantaloupe:7,
    sweetcorn:3, sweetpotato:120, okra:4, basil:5, herbs:7, strawberry:4, asparagus:4, rhubarb:14, fieldcorn:365, wheat:365, oats:365, fieldpeas:365, hay:365, cannabis:365, mushroom:7,
    apple:60, peach:5, pear:30, cherry:7, plum:7, fig:3, blueberry:10, raspberry:3, blackberry:3, elderberry:5, grape:10, hops:365 };
  Object.keys(KEEP).forEach(function (k) { D.crops[k].keep = KEEP[k]; });
  // perennial harvest windows, days after last frost [start, end]
  var WIN = { strawberry:[30, 60], asparagus:[-10, 40], rhubarb:[0, 60], apple:[120, 170], peach:[90, 120], pear:[110, 150], cherry:[50, 75], plum:[90, 120], fig:[100, 150],
    blueberry:[60, 100], raspberry:[60, 110], blackberry:[70, 110], elderberry:[90, 120], grape:[110, 150], hops:[110, 135], mushroom:[0, 170] };
  Object.keys(WIN).forEach(function (k) { D.crops[k].win = WIN[k]; });
  // shelf life of animal products and what groceries cost per demand bucket
  D.keepProducts = { eggs:35, meat:4, meatFrozen:180, dairy:10, sweet:9999, goods:9999, fish:3 };
  D.bucketPrice = { veg:2.0, fruit:2.2, herb:12, eggs:0.30, meat:4.5, dairy:4.5, sweet:4.0 };
  // skill experience (minutes of practice) needed for each level
  D.xpLevels = { beginner:0, novice:600, competent:3000, expert:12000 };
  D.taskSkill = { preserve:"preserving", water:"gardening", weed:"gardening", plant:"gardening", harvest:"gardening", feed:"animalcare", eggs:"animalcare", process:"processing", honey:"beekeeping", shear:"animalcare" };
  D.taskNames = { preserve:"Preserve food", water:"Water", weed:"Weed", plant:"Plant", harvest:"Harvest", feed:"Feed and water", eggs:"Collect eggs", process:"Process", honey:"Harvest honey", shear:"Shear" };
  D.moods = {
    homegrown:{ text:"Ate a homegrown meal", val:8, hrs:6 }, firstPick:{ text:"First harvest of the year", val:12, hrs:24 },
    frost:{ text:"Frost got the crops", val:-10, hrs:36 }, lateNight:{ text:"Stayed up way too late", val:-12, hrs:14 },
    overworked:{ text:"Worked past their farm hours", val:-8, hrs:12 }, rainDay:{ text:"Rain did the watering", val:4, hrs:10 },
    storeFood:{ text:"Store-bought everything again", val:-3, hrs:6 }, hungry:{ text:"Skipped a meal", val:-10, hrs:8 },
    freeTime:{ text:"Had some time off", val:6, hrs:8 }, newSkill:{ text:"Got better at something", val:10, hrs:24 },
    spoiled:{ text:"Threw out spoiled food", val:-4, hrs:12 }, eggs:{ text:"Fresh eggs for breakfast", val:5, hrs:8 },
    putFoodBy:{ text:"Put food by for winter", val:8, hrs:24 }
  };
  D.seasonTips = [
    [-999, -56, "Plan beds and order seeds. Onions and leeks get started indoors about 10 weeks before last frost."],
    [-56, -42, "Start tomatoes, peppers and eggplant indoors, 6 to 8 weeks before last frost."],
    [-42, -21, "Peas, spinach and onion sets can go out once the soil can be worked."],
    [-21, 0, "Cool crops go out now: lettuce, kale, cabbage, carrots, radishes. Hold the tomatoes."],
    [0, 21, "Frost should be behind you. Plant tomatoes, peppers, beans, squash and corn."],
    [21, 75, "Water deeply in the morning, mulch to keep weeds down, and pick beans and zucchini often so they keep coming."],
    [75, 9999, "Summer harvest is on. Pick daily and plan what you'll preserve."]
  ];
  D.fallTips = [
    [-30, 0, "First frost is close. Pick tender crops, cure squash and onions, and cover anything you want to keep going."],
    [0, 45, "After frost: clear beds into the compost, plant garlic for next year, and mulch the strawberries."],
    [45, 9999, "Winter: hens lay less in short days, beds rest, and it's a good time to plan next year."]
  ];
  D.crops.cannabis.legalNote = "Home-grow rules and plant limits vary by state, and some states allow none. Set your legal plant limit in Household.";
  D.crops.cannabis.minAge = 21; D.crops.hops.minAge = 0;

  // ---------- animals ----------
  // perYr products are per animal per year (or per batch animal); feedLbDay per animal;
  // laborMin per animal per day; baseMin per group per day
  D.animals = {
    layer:   { name:"Laying hen", tier:1, group:"poultry", cost:25, feedLbDay:0.25, feedPrice:0.30, laborMin:1.5, baseMin:10, products:{ eggs:[200,280], manureLb:45 }, house:"coop", years:3, minAge:5 },
    broiler: { name:"Meat chicken", tier:1, group:"poultry", cost:4, batchWeeks:8, feedLbTotal:12, feedPrice:0.32, laborHrsTotal:0.15, processHrs:0.5, processFee:5, products:{ meatLb:[3,4] }, house:"broilertractor", minAge:8, process:true },
    rooster: { name:"Rooster", tier:1, group:"poultry", cost:10, feedLbDay:0.28, feedPrice:0.30, laborMin:0.5, baseMin:0, products:{ }, house:"coop", note:"Protects the flock and makes eggs fertile. Some towns ban roosters.", minAge:8 },
    quail:   { name:"Quail", tier:1, group:"poultry", cost:4, feedLbDay:0.06, feedPrice:0.40, laborMin:0.5, baseMin:5, products:{ quailEggs:[200,300] }, house:"hutch", minAge:5 },
    duck:    { name:"Duck", tier:1, group:"poultry", cost:12, feedLbDay:0.35, feedPrice:0.30, laborMin:2, baseMin:10, products:{ duckEggs:[150,250] }, house:"duckhouse", minAge:5 },
    rabbit:  { name:"Rabbit (breeding doe)", tier:1, group:"small", cost:40, feedLbDay:0.35, feedPrice:0.28, laborMin:5, baseMin:5, processHrs:0.35, processFee:6, products:{ meatLb:[40,80], manureLb:100 }, house:"hutch", minAge:8, process:true },
    bee:     { name:"Bee colony", tier:1, group:"bees", cost:180, feedLbDay:0, feedPrice:0, laborMin:3.5, baseMin:0, products:{ honeyLb:[30,60], waxLb:[1,2] }, house:"beehive", minAge:12 },
    goose:   { name:"Goose", tier:2, group:"poultry", cost:15, feedLbDay:0.4, feedPrice:0.30, laborMin:2, baseMin:5, products:{ meatLb:[8,12], gooseEggs:[30,50] }, house:"duckhouse", minAge:10, process:true },
    turkey:  { name:"Turkey", tier:2, group:"poultry", cost:10, batchWeeks:20, feedLbTotal:75, feedPrice:0.32, laborHrsTotal:1.5, processHrs:1, processFee:20, products:{ meatLb:[12,20] }, house:"broilertractor", minAge:10, process:true },
    guinea:  { name:"Guinea fowl", tier:2, group:"poultry", cost:8, feedLbDay:0.2, feedPrice:0.30, laborMin:0.5, baseMin:0, products:{ guineaEggs:[80,100] }, house:"coop", note:"Eats ticks and bugs, and is loud about strangers.", minAge:5 },
    goatdairy:{ name:"Dairy goat", tier:2, group:"goat", cost:300, feedLbDay:5, feedPrice:0.15, laborMin:30, baseMin:10, products:{ milkGal:[150,250] }, house:"goatshed", minAge:10 },
    goatmeat:{ name:"Meat goat", tier:2, group:"goat", cost:250, feedLbDay:4, feedPrice:0.13, laborMin:5, baseMin:10, processHrs:2, processFee:75, products:{ meatLb:[25,40] }, house:"goatshed", minAge:10, process:true },
    pig:     { name:"Pig (feeder)", tier:2, group:"pig", cost:100, batchWeeks:26, feedLbTotal:700, feedPrice:0.25, laborHrsTotal:20, processHrs:6, processFee:250, products:{ meatLb:[120,150] }, house:"pigpen", minAge:12, process:true },
    sheep:   { name:"Sheep", tier:2, group:"sheep", cost:250, feedLbDay:4, feedPrice:0.13, laborMin:5, baseMin:10, processHrs:2, processFee:85, products:{ meatLb:[35,50], woolLb:[6,10] }, house:"goatshed", minAge:10 },
    catfish: { name:"Pond fish (stocked)", tier:2, group:"fish", cost:0.75, feedLbDay:0.01, feedPrice:0.60, laborMin:0.05, baseMin:10, products:{ fishLb:[0.5,1] }, house:"pond", minAge:8, note:"For now a pond is farmed like a crop. A full fishing system is on the roadmap." },
    beef:    { name:"Beef steer", tier:3, group:"cattle", cost:1200, feedLbDay:25, feedPrice:0.08, laborMin:15, baseMin:10, processHrs:0, processFee:900, products:{ meatLb:[400,550] }, house:"barn", minAge:14, process:true },
    dairycow:{ name:"Dairy cow", tier:3, group:"cattle", cost:1800, feedLbDay:40, feedPrice:0.09, laborMin:60, baseMin:10, products:{ milkGal:[1500,2500] }, house:"barn", minAge:12 },
    alpaca:  { name:"Alpaca", tier:3, group:"camelid", cost:1000, feedLbDay:3, feedPrice:0.13, laborMin:5, baseMin:10, products:{ fiberLb:[5,10] }, house:"goatshed", minAge:8 },
    llama:   { name:"Llama", tier:3, group:"camelid", cost:900, feedLbDay:5, feedPrice:0.13, laborMin:5, baseMin:5, products:{ fiberLb:[3,6] }, house:"goatshed", note:"Guards sheep and goats against coyotes.", minAge:8 },
    emu:     { name:"Emu", tier:3, group:"ratite", cost:300, feedLbDay:1.5, feedPrice:0.35, laborMin:3, baseMin:5, products:{ emuEggs:[10,30] }, house:"goatshed", minAge:14 },
    donkey:  { name:"Donkey (guardian)", tier:3, group:"equine", cost:800, feedLbDay:10, feedPrice:0.10, laborMin:10, baseMin:5, products:{ }, house:"barn", minAge:10 },
    lgd:     { name:"Livestock guardian dog", tier:2, group:"dog", cost:800, feedLbDay:2, feedPrice:1.0, laborMin:10, baseMin:0, products:{ }, house:null, minAge:5 },
    barncat: { name:"Barn cat", tier:1, group:"cat", cost:0, feedLbDay:0.12, feedPrice:1.5, laborMin:2, baseMin:0, products:{ }, house:null, note:"Keeps mice out of the feed.", minAge:3 }
  };
  Object.keys(D.animals).forEach(function (k) { D.animals[k].id = k; D.animals[k].conf = "est"; });

  // product -> grocery price and which demand bucket it fills
  D.products = {
    eggs:{ name:"Eggs", unit:"each", price:0.30, bucket:"eggs" },
    quailEggs:{ name:"Quail eggs", unit:"each", price:0.07, bucket:"eggs", eggEq:0.2 },
    duckEggs:{ name:"Duck eggs", unit:"each", price:0.60, bucket:"eggs", eggEq:1.4 },
    gooseEggs:{ name:"Goose eggs", unit:"each", price:1.50, bucket:"eggs", eggEq:3 },
    guineaEggs:{ name:"Guinea eggs", unit:"each", price:0.30, bucket:"eggs", eggEq:0.7 },
    emuEggs:{ name:"Emu eggs", unit:"each", price:30, bucket:"eggs", eggEq:10 },
    meatLb:{ name:"Meat", unit:"lb", price:4.5, bucket:"meat" },
    milkGal:{ name:"Milk", unit:"gal", price:4.5, bucket:"dairy" },
    honeyLb:{ name:"Honey", unit:"lb", price:10, bucket:"sweet" },
    waxLb:{ name:"Beeswax", unit:"lb", price:10, bucket:"goods" },
    woolLb:{ name:"Wool", unit:"lb", price:8, bucket:"goods" },
    fiberLb:{ name:"Alpaca fiber", unit:"lb", price:40, bucket:"goods" },
    fishLb:{ name:"Fish", unit:"lb", price:8, bucket:"meat" },
    manureLb:{ name:"Manure (compost)", unit:"lb", price:0.02, bucket:"soil" }
  };
  // per-person yearly demand by bucket (rough US averages; conf low)
  D.demand = {
    veg:{ lb:300, label:"Vegetables" }, fruit:{ lb:150, label:"Fruit" }, herb:{ lb:3, label:"Herbs" },
    eggs:{ n:280, label:"Eggs" }, meat:{ lb:200, label:"Meat" }, dairy:{ gal:30, label:"Milk" },
    sweet:{ lb:25, label:"Sweeteners" }, grain:{ lb:0, label:"Feed grain" }, special:{ lb:0, label:"Special" },
    goods:{ n:0, label:"Goods" }, soil:{ n:0, label:"Soil" }
  };

  // ---------- placeable items ----------
  // cat, w,d (ft), cost, kwhYr, galYr, cap (capacity info), hrsSavedWk, holds (crop kinds / animal houses)
  D.items = {
    house:        { name:"House", cat:"structure", w:30, d:24, cost:0, existing:true, resizable:true, h:10 },
    garage:       { name:"Garage", cat:"structure", w:20, d:22, cost:0, existing:true, resizable:true, h:9 },
    shed:         { name:"Garden shed", cat:"structure", w:8, d:10, cost:2500, h:8 },
    driveway:     { name:"Driveway", cat:"ground", w:10, d:40, cost:0, existing:true, resizable:true, flat:true },
    patio:        { name:"Patio", cat:"ground", w:12, d:12, cost:0, existing:true, resizable:true, flat:true },
    path:         { name:"Stone path", cat:"ground", w:3, d:10, cost:60, resizable:true, flat:true },
    tree_existing:{ name:"Existing shade tree", cat:"structure", w:16, d:16, cost:0, existing:true, h:25, shade:true },
    bed48:        { name:"Raised bed 4x8", cat:"bed", w:4, d:8, cost:180, holds:"bed", note:"Lumber plus about 0.8 cubic yards of soil." },
    bed412:       { name:"Raised bed 4x12", cat:"bed", w:4, d:12, cost:250, holds:"bed" },
    row420:       { name:"In-ground bed 4x20", cat:"bed", w:4, d:20, cost:60, holds:"bed", note:"Cheapest per square foot, more weeding." },
    pot:          { name:"Large container", cat:"bed", w:2, d:2, cost:35, holds:"bed" },
    greenhouse:   { name:"Greenhouse 10x12", cat:"bed", w:10, d:12, cost:1800, holds:"bed", h:8, note:"Extends your season at both ends." },
    fieldplot:    { name:"Field plot 20x50", cat:"bed", w:20, d:50, cost:150, holds:"bed", note:"For grain, feed crops and hay." },
    fruittree:    { name:"Fruit tree spot", cat:"orchard", w:10, d:10, cost:0, holds:"tree" },
    berrybush:    { name:"Berry bush spot", cat:"orchard", w:4, d:4, cost:0, holds:"bush" },
    trellis:      { name:"Vine trellis 4x20", cat:"orchard", w:4, d:20, cost:150, holds:"vine", capPlants:4 },
    coop:         { name:"Chicken coop + run", cat:"animal", w:8, d:12, cost:650, houses:"coop", cap:8, note:"About 4 sq ft per bird inside and 10 in the run." },
    broilertractor:{ name:"Broiler tractor", cat:"animal", w:10, d:12, cost:300, houses:"broilertractor", cap:25, note:"A bottomless pen you drag to fresh grass daily." },
    hutch:        { name:"Rabbit / quail hutch", cat:"animal", w:6, d:3, cost:300, houses:"hutch", cap:6 },
    duckhouse:    { name:"Duck house + pool", cat:"animal", w:8, d:10, cost:400, houses:"duckhouse", cap:6 },
    beehive:      { name:"Beehive", cat:"animal", w:2, d:2, cost:150, houses:"beehive", cap:1 },
    goatshed:     { name:"Goat / sheep shed + pen", cat:"animal", w:20, d:30, cost:1800, houses:"goatshed", cap:4 },
    pigpen:       { name:"Pig pen", cat:"animal", w:16, d:16, cost:600, houses:"pigpen", cap:2 },
    pond:         { name:"Pond 20x30", cat:"animal", w:20, d:30, cost:1500, houses:"pond", cap:150, flat:true },
    barn:         { name:"Small barn + paddock", cat:"animal", w:40, d:60, cost:12000, houses:"barn", cap:3 },
    rainbarrel:   { name:"Rain barrel 55 gal", cat:"water", w:2, d:2, cost:100, storeGal:55 },
    ibc:          { name:"IBC tote 275 gal", cat:"water", w:4, d:4, cost:200, storeGal:275 },
    cistern:      { name:"Cistern 1500 gal", cat:"water", w:7, d:7, cost:2000, storeGal:1500 },
    compost:      { name:"Compost bin", cat:"misc", w:4, d:4, cost:100 },
    compost3:     { name:"3-bay compost", cat:"misc", w:12, d:4, cost:300 },
    freezer7:     { name:"Chest freezer 7 cu ft", cat:"storage", w:3, d:2.5, cost:250, kwhYr:220, cuft:7 },
    freezer15:    { name:"Chest freezer 15 cu ft", cat:"storage", w:5, d:2.5, cost:500, kwhYr:320, cuft:15 },
    freezer20:    { name:"Upright freezer 20 cu ft", cat:"storage", w:3, d:3, cost:900, kwhYr:450, cuft:20 },
    rootcellar:   { name:"Root cellar", cat:"storage", w:8, d:10, cost:3000, dryCuft:300, cool:true },
    solar4:       { name:"Solar array 4 kW", cat:"power", w:16, d:10, cost:10000, kwhYrMake:5000 },
    woodpile:     { name:"Woodpile", cat:"misc", w:8, d:3, cost:0 }
  };
  // ---------- Build 3: inside the house ----------
  // inside:true = must go inside the house; wall:true = snaps its back to the nearest wall
  Object.assign(D.items, {
    fridge:     { name:"Refrigerator", cat:"kitchen", w:3, d:2.5, cost:900, inside:true, wall:true, kwhYr:450, fridgeCuft:14, cuft:4, h:6, note:"14 cu ft of fridge and a 4 cu ft freezer on top." },
    range:      { name:"Range and oven", cat:"kitchen", w:2.5, d:2.2, cost:700, inside:true, wall:true, burners:4, oven:true, h:3 },
    sink2:      { name:"Double sink", cat:"kitchen", w:3, d:2.2, cost:300, inside:true, wall:true, basins:2, h:3 },
    sink1:      { name:"Single sink", cat:"kitchen", w:2, d:2.2, cost:180, inside:true, wall:true, basins:1, h:3 },
    utilsink:   { name:"Utility sink", cat:"kitchen", w:2.5, d:2, cost:250, inside:true, wall:true, basins:1, deep:true, h:3, note:"Deep enough for a big batch of greens or a stockpot." },
    counter:    { name:"Counter, 4 ft", cat:"kitchen", w:4, d:2.2, cost:350, inside:true, wall:true, counterSqft:8, dryCuft:6, h:3, note:"Prep space on top, cabinet storage underneath." },
    island:     { name:"Kitchen island", cat:"kitchen", w:6, d:3, cost:900, inside:true, counterSqft:18, dryCuft:10, h:3 },
    dishwasher: { name:"Dishwasher", cat:"kitchen", w:2, d:2.2, cost:550, inside:true, wall:true, kwhYr:270, dish:true, h:3, note:"Washing reusable containers becomes almost free." },
    dehydrator: { name:"Dehydrator", cat:"kitchen", w:1.5, d:1.5, cost:80, inside:true, dryLoadLb:5, kwh:5, h:1.2, note:"Sits on the floor or a counter. Dries about 5 lb of fresh food per load, overnight." },
    sealer:     { name:"Vacuum sealer", cat:"kitchen", w:1.5, d:1, cost:90, inside:true, sealer:true, h:0.6, note:"Better freezer life and packs tighter." },
    shelves:    { name:"Pantry shelving", cat:"kitchen", w:4, d:1.5, cost:120, inside:true, wall:true, dryCuft:20, h:6, note:"Dry storage for cured crops, dried food and supplies." },
    bed2:       { name:"Double bed", cat:"furniture", w:5, d:7, cost:600, inside:true, wall:true, sleeps:2, comfort:6, h:2 },
    bed1:       { name:"Single bed", cat:"furniture", w:3.5, d:7, cost:350, inside:true, wall:true, sleeps:1, comfort:4, h:2 },
    bunk:       { name:"Bunk beds", cat:"furniture", w:3.5, d:7, cost:500, inside:true, wall:true, sleeps:2, comfort:3, h:5.5 },
    sofa:       { name:"Sofa", cat:"furniture", w:7, d:3, cost:700, inside:true, wall:true, seats:3, comfort:5, h:2.6 },
    table:      { name:"Dining table and chairs", cat:"furniture", w:5, d:7, cost:500, inside:true, seats:6, table:true, comfort:4, h:2.5 },
    bookshelf:  { name:"Bookshelf", cat:"furniture", w:3, d:1.2, cost:150, inside:true, wall:true, decor:2, h:6 },
    rug:        { name:"Rug", cat:"furniture", w:5, d:7, cost:120, inside:true, decor:2, flat:true },
    plant:      { name:"House plant", cat:"furniture", w:1.5, d:1.5, cost:40, inside:true, decor:1, h:3 },
    tv:         { name:"TV and stand", cat:"furniture", w:4, d:1.5, cost:450, inside:true, wall:true, decor:2, fun:true, h:4, kwhYr:120 },
    carport:    { name:"Carport / lean-to roof", cat:"structure", w:12, d:20, cost:1500, h:9, covers:true, note:"Keeps weather off anything under it, like a porch freezer." }
  });
  // freezers may go inside the house too, and wherever they go they want a roof
  ["freezer7", "freezer15", "freezer20"].forEach(function (k) { D.items[k].canInside = true; D.items[k].needsRoof = true; });
  ["shed", "garage", "carport", "barn"].forEach(function (k) { D.items[k].shelter = true; });
  Object.keys(D.items).forEach(function (k) { D.items[k].id = k; D.items[k].conf = D.items[k].conf || "est"; });
  D.houseCostSqft = 150; // building onto the house, per added sq ft (rough US average; varies a lot)

  // ---------- kitchen kit: equipment you own (not placed) and supplies you use up ----------
  D.kit = {
    knives:    { name:"Basic knife set", cost:40, starter:1, prep:1.0 },
    chefknife: { name:"Good chef's knife", cost:60, prep:0.9, note:"Sharp knives make prep about 10% faster." },
    board:     { name:"Cutting board", cost:20, starter:1 },
    pot4:      { name:"4 qt pot", cost:25, starter:1, potLb:0 },
    pot8:      { name:"8 qt pot", cost:35, starter:1, potLb:2, note:"Blanches about 2 lb at a time." },
    stockpot:  { name:"16 qt stockpot", cost:45, potLb:4, note:"Blanches about 4 lb at a time." },
    blancher:  { name:"Blancher pot with basket", cost:40, potLb:3, fastBlanch:0.8, note:"Lift the whole batch out at once: blanching goes about 20% faster." },
    sheetpan:  { name:"Sheet pan", cost:12, starter:2, tray:1, note:"For tray-freezing and oven-drying. More pans, bigger batches." },
    colander:  { name:"Colander", cost:15, starter:1 },
    spinner:   { name:"Salad spinner", cost:25, dryFast:0.5, note:"Drying blanched food goes twice as fast." },
    mandoline: { name:"Mandoline slicer", cost:30, prep:0.8, note:"Even slices, faster: about 20% less prep." },
    processor: { name:"Food processor", cost:100, prep:0.65, note:"Chops and slices fast: about 35% less prep." }
  };
  D.supplies = {
    zipbag:   { name:"Zipper bags (quart)", cost:0.12, per:1, holdLb:1, reuse:false, starter:30, cuftPerLb:0.045, quality:0, life:1.0 },
    freezebag:{ name:"Heavy freezer bags (quart)", cost:0.22, per:1, holdLb:1, reuse:false, cuftPerLb:0.042, quality:3, life:1.15 },
    tub:      { name:"Plastic tubs", cost:2.5, per:1, holdLb:1.5, reuse:true, starter:4, cuftPerLb:0.055, quality:2, life:1.1 },
    silicone: { name:"Silicone bags", cost:9, per:1, holdLb:1, reuse:true, cuftPerLb:0.045, quality:3, life:1.15 },
    jar:      { name:"Freezer-safe jars (pint)", cost:1.5, per:1, holdLb:1, reuse:true, cuftPerLb:0.065, quality:4, life:1.2, note:"Wide mouth, straight sides, leave headspace. Fill them to the top and they crack." },
    vacbag:   { name:"Vacuum sealer bags", cost:0.35, per:1, holdLb:1, reuse:false, needs:"sealer", cuftPerLb:0.032, quality:8, life:1.6 }
  };
  // how much space a pound takes, by form (cu ft per lb)
  D.vol = { fresh:0.05, eggs:0.0025, meat:0.03, dairy:0.15, dried:0.015, cured:0.04, loose:0.06 };
  // starter storage before any shelving: kitchen cabinets
  D.cabinetCuft = 10;

  // ---------- preserving: prep and blanch times by crop ----------
  // prep = active minutes per lb to wash, trim, peel or cut; blanch = minutes in boiling water before freezing
  // (blanch times follow common tested home-freezing guidance; confirmed against the USDA/NCHFP tables in the data pass)
  var PREP = {
    greenbean:[3,3], peas:[6,1.5], sweetcorn:[3,4], broccoli:[2.5,3], cauliflower:[2.5,3], carrot:[2.5,2], kale:[2,2], chard:[2,2],
    spinach:[2,2], cabbage:[2,1.5], zucchini:[1.5,3], okra:[2,3], asparagus:[2,3], beet:[3,0], parsnip:[2.5,2], turnip:[2.5,2],
    pepper:[1.5,0], hotpepper:[1.5,0], tomato:[0.5,0], onion:[2,0], leek:[2,0], celery:[2,3], eggplant:[2,4], basil:[2,0], herbs:[2,0],
    strawberry:[1.2,0], blueberry:[0.6,0], raspberry:[0.6,0], blackberry:[0.6,0], elderberry:[2,0], cherry:[2,0], peach:[3,0], plum:[2,0],
    apple:[2.5,0], pear:[2.5,0], grape:[1,0], fig:[1.5,0], rhubarb:[1.5,0], wintersquash:[3,0], pumpkin:[3,0], sweetpotato:[3,0], potato:[3,4],
    cucumber:[1.5,0], cantaloupe:[2,0], watermelon:[2,0], mushroom:[1.5,0], lettuce:[1,0], radish:[1,0], garlic:[3,0]
  };
  Object.keys(PREP).forEach(function (k) { if (D.crops[k]) { D.crops[k].prepMin = PREP[k][0]; D.crops[k].blanch = PREP[k][1]; } });
  // which crops actually need blanching to freeze well (vegetables with active enzymes)
  "greenbean peas sweetcorn broccoli cauliflower carrot kale chard spinach cabbage zucchini okra asparagus parsnip turnip celery eggplant potato".split(" ").forEach(function (k) { D.crops[k].needsBlanch = true; });
  // crops that cure and then keep for months in cool dry storage
  "onion garlic wintersquash pumpkin potato sweetpotato drybean".split(" ").forEach(function (k) { D.crops[k].cures = true; });
  // crops that keep best on the counter rather than the fridge
  "tomato wintersquash pumpkin potato sweetpotato onion garlic watermelon".split(" ").forEach(function (k) { D.crops[k].counter = true; });
  D.freezeMonths = { proper:10, tray:10, raw:3, rawFruit:8, meat:6 };
  D.dryYield = { veg:0.1, fruit:0.18, herb:0.15, special:0.25 };
  D.outsource = {
    neighbor:  { name:"A neighbor, for a share", share:1/3, rate:0, wait:"their next free day", quality:80, note:"They keep a third of what they put up. Good neighbors are worth more than money." },
    helper:    { name:"Hired help in your kitchen", rate:18, quality:82, note:"Paid by the hour, uses your kitchen and supplies." },
    community: { name:"Community kitchen", rate:25, speed:0.5, travelHrs:1, quality:88, note:"Rented by the hour with big commercial equipment. You still do the work, faster, plus the drive." },
    copacker:  { name:"Co-packer", perLb:1.5, minLb:100, days:14, quality:85, note:"Send produce, get finished frozen goods back in about two weeks. Minimum 100 lb." }
  };
  D.homeQuality = { sqftPerPersonGood:600, decorCap:12 };

  D.itemCats = [
    ["bed","Beds"],["orchard","Orchard"],["animal","Animals"],["kitchen","Kitchen (inside)"],["furniture","Furniture (inside)"],["storage","Storage"],
    ["water","Water"],["power","Power"],["structure","Buildings"],["ground","Ground"],["misc","Misc"]
  ];

  // ---------- starter kitchen (every scenario) ----------
  D.kitchenStarter = [
    { id:"fridge", name:"Refrigerator with freezer", cuft:4, kwhYr:450 },
    { id:"range", name:"Standard 4-burner range and oven", burners:4 },
    { id:"sink", name:"Double kitchen sink", basins:2 },
    { id:"counter", name:"Counter space", sqft:20 },
    { id:"knives", name:"Basic knife set" },
    { id:"board", name:"Cutting board" },
    { id:"pots", name:"Two cooking pots (4 and 8 qt)" },
    { id:"sheetpans", name:"Two sheet pans" }
  ];

  // ---------- skills (24, six families) ----------
  D.skillFamilies = ["Growing","Animals","Kitchen","Making","Building","Business"];
  D.skills = [
    ["gardening","Gardening","Growing","Bigger, better harvests"],
    ["orchard","Orchard care","Growing","Healthier trees and bushes"],
    ["seedsaving","Seed saving","Growing","Free seed every year"],
    ["soil","Soil and compost","Growing","Richer beds, less fertilizer to buy"],
    ["animalcare","Animal care","Animals","Healthier, more productive animals"],
    ["vetcare","Vet care","Animals","Fewer vet bills"],
    ["beekeeping","Beekeeping","Animals","More honey, fewer lost hives"],
    ["processing","Processing","Animals","Faster, cleaner home processing"],
    ["cooking","Cooking","Kitchen","Less food wasted, cheaper meals"],
    ["preserving","Preserving","Kitchen","Faster batches, longer shelf life"],
    ["brewing","Brewing and fermenting","Kitchen","Better batches, fewer spoiled"],
    ["dairy","Dairy and cheesemaking","Kitchen","Turns milk into cheese and butter"],
    ["sewing","Sewing and mending","Making","Lower clothing costs"],
    ["fiber","Fiber arts","Making","Yarn and knits from your own fiber"],
    ["soapcandle","Soap and candles","Making","Lower household goods costs"],
    ["leather","Leatherwork","Making","Uses hides you'd otherwise toss"],
    ["woodworking","Woodworking","Building","Build coops and beds for less"],
    ["mechanics","Mechanics and repair","Building","Equipment lasts longer"],
    ["electrical","Electrical and plumbing","Building","Install solar, pumps and lines yourself"],
    ["foraging","Foraging, fishing and hunting","Building","Free food from the land around you"],
    ["trading","Trading","Business","Better prices buying and selling"],
    ["sales","Sales and marketing","Business","More customers, higher prices"],
    ["bookkeeping","Bookkeeping","Business","Fewer costly mistakes"],
    ["management","Management and teaching","Business","Helpers work and learn faster"]
  ].map(function (r) { return { id:r[0], name:r[1], family:r[2], pays:r[3] }; });
  D.skillLevels = ["beginner","novice","competent","expert"];

  // ---------- household ----------
  D.ageGroups = { adult:{ name:"Adult", eat:1.0 }, teen:{ name:"Teen", eat:1.1 }, child:{ name:"Child", eat:0.6 }, elder:{ name:"Elder", eat:0.8 } };
  D.diets = {
    omnivore:{ name:"Eats everything", no:[] },
    pescatarian:{ name:"Pescatarian", no:["meatNotFish"] },
    vegetarian:{ name:"Vegetarian", no:["meat"] },
    vegan:{ name:"Vegan", no:["meat","eggs","dairy","sweetHoney"] }
  };
  D.appetites = { light:0.8, normal:1.0, big:1.25 };
  D.traits = [
    ["greenthumb","Green thumb","Learns gardening faster",1],["handy","Handy","Learns building faster",1],
    ["earlyriser","Early riser","+2 farm hours a week",1],["animalwhisperer","Animal whisperer","Learns animal care faster",1],
    ["thrifty","Thrifty","Learns trading faster",1],["patient","Patient","Learns preserving faster",1],
    ["picky","Picky eater","Eats less of what you grow",-1],["squeamish","Squeamish","Won't process animals",-1],
    ["beeallergy","Bee allergy","Can't work with bees",-1],["badback","Bad back","Heavy jobs take longer",-1],
    ["nightowl","Night owl","Mornings are slow",-1],["bigeater","Big eater","Eats 25% more",-1]
  ].map(function (r) { return { id:r[0], name:r[1], desc:r[2], sign:r[3] }; });
  D.looks = {
    skin:["#f6d5b8","#e8b892","#c98e64","#a06a44","#6e4a32","#4a3224"],
    hair:["#2a1f1a","#5a3a22","#a8743a","#d9b46a","#b8452a","#9a9a9a","#efe7d2"],
    shirt:["#b8453a","#5f7a9a","#6e8b5a","#d9a640","#8a5a8a","#efe2c8","#3a3a3a"],
    pants:["#4a5a7a","#5a4a3a","#3a3a3a","#7a6a4a","#6a7a5a"],
    hat:["none","cap","straw","beanie"]
  };
  D.careers = [ // used fully in Career mode (Build 3)
    { id:"retail", name:"Retail", pay:[14,22] }, { id:"trades", name:"Skilled trades", pay:[22,40] },
    { id:"office", name:"Office", pay:[20,40] }, { id:"health", name:"Healthcare", pay:[18,50] },
    { id:"teaching", name:"Teaching", pay:[22,38] }, { id:"remote", name:"Remote tech", pay:[30,70] }
  ];

  // ---------- household living costs per year (rough US, conf low) ----------
  D.budget = {
    housing:{ label:"Mortgage or rent", perHouse:18000 },
    utilitiesBase:{ label:"Utilities (base)", perHouse:2400, perPerson:500 },
    groceriesFood:{ label:"Groceries", perPerson:3000 },
    clothing:{ label:"Clothing", perPerson:700 },
    household:{ label:"Household goods", perHouse:900 },
    transport:{ label:"Transportation", perHouse:9000 },
    health:{ label:"Health care", perPerson:2500 },
    other:{ label:"Everything else", perHouse:5000 }
  };
  D.waterRate = 0.008; // $ per gallon municipal, conf low

  // ---------- climate by state (ZIP prefix -> state). conf low: statewide averages hide big local swings ----------
  // [state, zone, lastFrostDOY, firstFrostDOY, rainIn, elecCentsKwh, sunKwhPerKwYr]
  var ST = [
    ["AL","8a",80,315,56,15,1350],["AK","4a",150,250,17,24,800],["AZ","9b",50,335,10,14,1700],["AR","7b",90,305,50,12,1350],
    ["CA","9b",45,335,22,30,1550],["CO","5b",130,280,17,15,1500],["CT","6b",115,290,48,28,1150],["DE","7b",105,300,45,16,1250],
    ["DC","7b",95,305,41,17,1250],["FL","10a",45,345,54,15,1400],["GA","8a",80,315,50,14,1350],["HI","11a",0,365,63,40,1450],
    ["ID","6a",130,280,19,11,1350],["IL","6a",110,290,39,16,1200],["IN","6a",110,290,42,15,1200],["IA","5b",115,285,35,14,1250],
    ["KS","6b",105,295,29,14,1450],["KY","6b",105,295,48,13,1200],["LA","9a",65,330,60,13,1350],["ME","5a",135,270,46,25,1150],
    ["MD","7a",105,300,44,17,1250],["MA","6b",120,285,47,28,1150],["MI","5b",130,280,33,19,1100],["MN","4b",135,270,30,15,1200],
    ["MS","8a",80,315,57,14,1350],["MO","6b",100,295,42,13,1300],["MT","5a",140,265,15,12,1300],["NE","5b",115,285,25,12,1400],
    ["NV","7b",95,300,10,13,1650],["NH","5b",135,275,45,24,1150],["NJ","7a",110,295,47,19,1200],["NM","7a",110,295,14,15,1700],
    ["NY","6a",120,285,42,23,1100],["NC","7b",95,305,47,14,1350],["ND","4a",140,265,19,12,1250],["OH","6a",115,290,39,15,1150],
    ["OK","7a",95,305,36,13,1450],["OR","8b",105,300,40,14,1200],["PA","6b",115,290,42,17,1150],["RI","6b",115,290,47,28,1150],
    ["SC","8a",85,315,48,14,1350],["SD","5a",130,275,20,13,1300],["TN","7a",95,300,52,13,1300],["TX","8b",75,320,30,15,1500],
    ["UT","6b",125,280,12,11,1500],["VT","5a",140,270,42,21,1100],["VA","7a",105,300,44,15,1250],["WA","7b",105,300,38,12,1100],
    ["WV","6b",115,290,44,14,1150],["WI","5a",130,275,33,17,1150],["WY","5a",145,265,13,12,1450],["PR","13a",0,365,60,25,1500]
  ];
  D.states = {};
  ST.forEach(function (r) { D.states[r[0]] = { id:r[0], zone:r[1], lastFrost:r[2], firstFrost:r[3], rainIn:r[4], elec:r[5]/100, solar:r[6], conf:"low" }; });
  // ZIP 3-digit prefix ranges -> state
  D.zip3 = [
    [6,9,"PR"],[10,27,"MA"],[28,29,"RI"],[30,38,"NH"],[39,49,"ME"],[50,59,"VT"],[60,69,"CT"],[70,89,"NJ"],
    [100,149,"NY"],[150,196,"PA"],[197,199,"DE"],[200,205,"DC"],[206,219,"MD"],[220,246,"VA"],[247,268,"WV"],
    [270,289,"NC"],[290,299,"SC"],[300,319,"GA"],[320,349,"FL"],[350,369,"AL"],[370,385,"TN"],[386,397,"MS"],
    [398,399,"GA"],[400,427,"KY"],[430,458,"OH"],[460,479,"IN"],[480,499,"MI"],[500,528,"IA"],[530,549,"WI"],
    [550,567,"MN"],[569,569,"DC"],[570,577,"SD"],[580,588,"ND"],[590,599,"MT"],[600,629,"IL"],[630,658,"MO"],
    [660,679,"KS"],[680,693,"NE"],[700,714,"LA"],[716,729,"AR"],[730,749,"OK"],[750,799,"TX"],[800,816,"CO"],
    [820,831,"WY"],[832,838,"ID"],[840,847,"UT"],[850,865,"AZ"],[870,884,"NM"],[885,885,"TX"],[889,898,"NV"],
    [900,961,"CA"],[967,968,"HI"],[970,979,"OR"],[980,994,"WA"],[995,999,"AK"]
  ];

  // ---------- teaching tips (shown per tips setting) ----------
  D.tips = {
    lot: "Measure your real yard: width and depth in feet, then drag corners to match its shape. Point the north arrow the right way, since sun direction decides where gardens do best.",
    place: "Tap a spot to move the outline, then tap Place. Red means it overlaps something or sits outside your lot.",
    bed: "Tap a bed to choose what grows in it. Yields shown are ranges: a rough year, a typical year, and a great year.",
    ledger: "Cash savings is what you stop spending at the store. Economic profit also subtracts the value of your time, which is where many farms quietly lose money.",
    household: "Each person eats, may work a job, and may give hours to the farm. Take-home pay per hour is usually well below the paycheck rate once taxes and commuting come out.",
    surplus: "Food beyond what your household eats is only counted at a quarter of its value, since much of it gets given away, swapped or spoils. Preserving it (Build 2) changes that.",
    journal: "Log what really happened: pounds harvested, money spent, hours worked. Farm Buddy compares it to the plan so you learn where your numbers are off.",
    animals: "Animals need housing first. Place a coop, hutch or shed, then tap it to choose who lives there.",
    trees: "Trees and bushes take years before their first real harvest. Planting them early is the cheapest head start you can buy."
  };

  // ---------- sounds (ids map to synth recipes; a file can replace any id later) ----------
  D.sounds = {
    ui_tap:{ synth:"blip", f:660, d:0.05, ch:"ui" }, ui_open:{ synth:"blip", f:520, f2:780, d:0.09, ch:"ui" },
    ui_close:{ synth:"blip", f:700, f2:440, d:0.08, ch:"ui" }, place:{ synth:"thunk", f:180, d:0.18, ch:"sfx", cap:"Thunk: placed" },
    remove:{ synth:"thunk", f:120, d:0.14, ch:"sfx", cap:"Thud: removed" }, error:{ synth:"buzz", f:150, d:0.18, ch:"ui", cap:"Buzz: can't do that" },
    toast:{ synth:"chime", f:880, d:0.25, ch:"ui" }, save:{ synth:"chime", f:660, f2:990, d:0.3, ch:"ui", cap:"Chime: saved" },
    coin:{ synth:"chime", f:1320, f2:1760, d:0.2, ch:"sfx", cap:"Coins clink" }, hen:{ synth:"cluck", f:520, d:0.12, ch:"sfx", cap:"Hen clucks" },
    plant:{ synth:"rustle", d:0.25, ch:"sfx", cap:"Soil rustles" }, jump:{ synth:"blip", f:300, f2:520, d:0.12, ch:"sfx", cap:"Hop" },
    bird:{ synth:"none", ch:"amb", cap:"Birdsong" }, sizzle:{ synth:"rustle", d:0.4, ch:"sfx", cap:"Pot bubbling" }, seal:{ synth:"buzz", f:220, d:0.35, ch:"sfx", cap:"Vacuum sealer whirs" }
  };

  D.disclaimer = "Farm Buddy is a game, made for fun. Its numbers are rough estimates, not advice. Don't use it to make financial, investment, legal, food-safety or farming decisions. Real yields, prices, laws and costs vary a lot by place and year. Check with qualified sources before you spend money or preserve food for real.";
  D.keyActions = [
    ["act","Do the nearest job","f"],
    ["walkF","Walk forward","w"],["walkB","Walk back","s"],["walkL","Step left","a"],["walkR","Step right","d"],
    ["sprint","Sprint","shift"],["jump","Jump"," "],["turnL","Turn / rotate left","q"],["turnR","Turn / rotate right","e"],
    ["zoomIn","Zoom in","="],["zoomOut","Zoom out","-"],["rotate","Rotate item","r"],["place","Place item","enter"]
  ];
  return D;
})();
if (typeof module !== "undefined") module.exports = FB_DATA;
