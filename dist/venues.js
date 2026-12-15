const places = [
  ["Ember & Dough", "Wood-fired margherita", "Pizza", "Lively", "€€", "Thin crust, a hot oven, and a few tables out front."],
  ["Lemon Yard", "Charcoal souvlaki", "Greek", "Outdoor tables", "€€", "Lemon, warm pita, and skewers served straight from the grill."],
  ["Night Noodles", "Creamy miso ramen", "Japanese", "Casual", "€€", "A small noodle bar with rich broth and counter seats."],
  ["Fig & Flour", "Handmade sage gnocchi", "Italian", "Cozy", "€€", "Soft gnocchi with brown butter in a quiet dining room."],
  ["Double Stack", "Smashed cheeseburger", "Burgers", "Casual", "€", "Crisp-edged patties, fries, and a short menu."],
  ["Salt & Lime", "Citrus ceviche", "Seafood", "Bright", "€€€", "Citrusy seafood with chili, red onion, and plenty of lime."],
  ["Green Torch", "Spicy mushroom tacos", "Mexican", "Vegetarian options", "€€", "Smoky mushrooms and punchy salsa in a soft tortilla."],
  ["Coconut Lane", "Yellow coconut curry", "Thai", "Cozy", "€€", "Fragrant coconut curry and rice in a relaxed little room."],
  ["Little Plates", "Greek meze to share", "Greek", "Groups", "€€", "Order a few small plates and pass them around."],
  ["Juniper Grill", "Steak frites", "Bistro", "Quiet", "€€€", "Rosemary steak and crisp fries at a low-lit corner table."],
  ["Tahini Table", "Herby falafel bowl", "Middle Eastern", "Vegetarian options", "€", "Falafel, bright pickles, crunchy greens, and a generous drizzle of tahini."],
  ["Orange Hour", "Negroni and olives", "Cocktail bar", "Low-lit", "€€", "A pre-dinner drink with something salty to snack on."],
  ["Basil Corner", "Margherita with fresh basil", "Pizza", "Casual", "€€", "A shared pizza in a small neighborhood kitchen."],
  ["The Lemon Skewer", "Grilled chicken and pita", "Greek", "Groups", "€", "A quick stop for skewers, pita, and cold drinks."],
  ["Broth House", "Miso noodle bowls", "Japanese", "Cozy", "€€", "A warm bowl of noodles at a handful of shared tables."],
  ["Cedar Cantina", "Mushroom street tacos", "Mexican", "Casual", "€€", "A short taco menu with a spicy mushroom filling."],
  ["Olive Steps", "Shared meze spread", "Greek", "Outdoor tables", "€€", "Little plates, cool dips, and tables along the pavement."],
  ["After Six", "Negroni aperitivo", "Cocktail bar", "Quiet", "€€", "A compact dinner-drinks spot with classic aperitifs."],
  ["Saturday Club", "Blueberry ricotta pancakes", "Brunch", "Groups", "€€", "A bright breakfast room with fluffy pancakes and shared tables."],
  ["Toast Garden", "Poached eggs on avocado toast", "Brunch", "Vegetarian options", "€€", "Sourdough toast, soft eggs, and a few seats by the window."],
  ["Red Skillet", "Tomato shakshuka", "Brunch", "Cozy", "€€", "Eggs baked in spiced tomato sauce, with bread for dipping."],
  ["Bagel Corner", "Smoked salmon bagel", "Brunch", "Casual", "€", "Seeded bagels, cream cheese, and coffee to sip outside."],
  ["Morning Fig", "Berry French toast", "Brunch", "Cozy", "€€", "Golden French toast with yogurt and fruit in a small sunny café."],
  ["Butter & Steam", "Croissant and cappuccino", "Bakery café", "Quiet", "€", "Flaky pastries with espresso at a few counter seats."],
  ["Pink Hour", "Grapefruit spritz", "Cocktail bar", "Outdoor tables", "€€", "Citrus spritzes and a few tables on the terrace."],
  ["Afterglow", "Espresso martini", "Cocktail bar", "Low-lit", "€€", "A small bar with espresso cocktails and velvet booths."],
  ["The Green Light", "Basil and lime gimlet", "Cocktail bar", "Quiet", "€€", "Herbal cocktails and a room quiet enough to talk."],
  ["Corner Tap", "Pale ale and pretzels", "Beer bar", "Lively", "€", "Local taps, salty pretzels, and a long communal table."],
  ["Little Vine", "Red wine and a cheese plate", "Wine bar", "Cozy", "€€", "A small selection of wines by the glass and cheeses to share."],
  ["Good Fizz", "Cucumber and mint fizz", "Zero-proof bar", "Groups", "€€", "A drinks list built around alcohol-free spritzes and house sodas."],
];

const extraPhotos = [0, 1, 2, 6, 8, 11];

const sampleVenues = places.map(([name, dish, cuisine, vibe, price, description], id) => ({
  id, name, dish, cuisine, vibe, price, description,
  photo: id >= 18 ? id - 6 : id < 12 ? id : extraPhotos[id - 12],
}));

const montmartreVenues = [
  {
    id: 30, name: "Le Moulin de la Galette", dish: "Coq au vin", cuisine: "French bistro",
    vibe: "Historic windmill", description: "French classics at the historic windmill on Rue Lepic.",
    address: "83 Rue Lepic, 75018 Paris, France", photo: 9,
    website: "https://moulindelagaletteparis.com/", menu: "https://moulindelagaletteparis.com/menu/",
  },
  {
    id: 31, name: "Le Coq & Fils", dish: "Farm-raised poultry to share", cuisine: "French bistro",
    vibe: "Shared plates", description: "A Rue Lepic bistro built around French poultry and dishes for sharing.",
    address: "98 Rue Lepic, 75018 Paris, France", photo: 1,
    website: "https://lecoq-fils.com/", menu: "https://lecoq-fils.com/a-la-carte/",
  },
  {
    id: 32, name: "La Mascotte", dish: "Oysters and seafood", cuisine: "Seafood brasserie",
    vibe: "Rue des Abbesses", description: "A Montmartre brasserie with oysters, shellfish and classic French fish dishes.",
    address: "52 Rue des Abbesses, 75018 Paris, France", photo: 5,
    website: "https://la-mascotte-montmartre.com/", menu: "https://la-mascotte-montmartre.com/en/carte",
  },
  {
    id: 33, name: "La Couvée", dish: "Regional French cooking", cuisine: "French bistro",
    vibe: "Near Abbesses", description: "A neighborhood bistro drawing on dishes from different regions of France.",
    address: "32 Rue Véron, 75018 Paris, France", photo: 9,
    website: "https://lacouveemontmartre.com/", menu: "https://lacouveemontmartre.com/menu",
  },
  {
    id: 34, name: "Breizh Café Abbesses", dish: "Buckwheat galettes", cuisine: "Breton crêperie",
    vibe: "Near Abbesses", description: "Breton galettes, sweet crêpes and cider near the Mur des Je t’aime.",
    address: "93 Rue des Martyrs, 75018 Paris, France", photo: 12,
    website: "https://www.breizhcafe.com/abbesses",
  },
  {
    id: 35, name: "Café Marlette Montmartre", dish: "Pancakes and specialty coffee", cuisine: "Coffee and brunch",
    vibe: "House-baked pastries", description: "A café on Rue des Abbesses with brunch and house-baked pastries.",
    address: "45 Rue des Abbesses, 75018 Paris, France", photo: 12,
    website: "https://www.marlette.fr/nos-coffee-shops/montmartre-abbesses/",
  },
  {
    id: 36, name: "Simple Coffee Paris", dish: "Specialty coffee and brunch", cuisine: "Coffee and brunch",
    vibe: "Rue des Martyrs", description: "A specialty coffee shop with a brunch menu on the upper Rue des Martyrs.",
    address: "78 Rue des Martyrs, 75018 Paris, France", photo: 17,
    website: "https://www.simplecoffeeparis.com/",
  },
  {
    id: 37, name: "Café des Deux Moulins", dish: "Coffee and crème brûlée", cuisine: "Parisian café",
    vibe: "Seen in Amélie", description: "The Rue Lepic café featured in Amélie, with coffee, drinks and bistro dishes.",
    address: "15 Rue Lepic, 75018 Paris, France", photo: 17,
    website: "https://www.cafedesdeuxmoulins.com/", menu: "https://cafedesdeuxmoulins.fr/fr/services",
  },
  {
    id: 38, name: "Le Vrai Paris", dish: "French bistro classics", cuisine: "Parisian café",
    vibe: "Terrace", description: "A café and bistro on Rue des Abbesses with a flower-trimmed terrace.",
    address: "33 Rue des Abbesses, 75018 Paris, France", photo: 17,
    website: "https://levraiparis-bistrot.com/",
  },
];

const athensVenues = [
  { id: 39, name: "Estrella Athens", dish: "All-day brunch and pancakes", cuisine: "Brunch",
    description: "Eggs, pancakes and cocktails on the pedestrian street of Romvis.", photo: 12,
    address: "24A Romvis, Athens, Greece", website: "https://estrella.gr/en/athens-spot/" },
  { id: 40, name: "Athénée", dish: "Sunday brunch and seasonal dishes", cuisine: "All-day restaurant",
    description: "A central Athens spot for a coffee, Sunday brunch or a sit-down meal.", photo: 17,
    address: "9 Voukourestiou, Athens, Greece", website: "https://www.atheneeathens.gr/en/the-restaurant/" },
  { id: 41, name: "Ateno", dish: "Contemporary Greek cooking", cuisine: "Greek",
    description: "Greek cuisine in a neoclassical building on Aiolou.", photo: 9,
    address: "52 Aiolou, Athens, Greece", website: "https://www.atenoathens.gr/" },
  { id: 42, name: "Wagamama Athens City Center", dish: "Noodles and rice bowls", cuisine: "Asian",
    description: "Lunch and dinner at the corner of Aiolou and Kolokotroni.", photo: 2,
    address: "46 Aiolou and 62 Kolokotroni, Athens, Greece", website: "https://www.wagamama.com.gr/en/restaurants/athens/athens-city-center" },
];

export const venues = [...sampleVenues, ...[...montmartreVenues, ...athensVenues].map(place => {
  const destination = `${place.name}, ${place.address}`;
  const search = new URLSearchParams({ api: "1", query: destination });
  const route = new URLSearchParams({ api: "1", destination });
  return { ...place, maps: `https://www.google.com/maps/search/?${search}`,
    directions: `https://www.google.com/maps/dir/?${route}` };
})];
