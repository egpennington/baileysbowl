// Ingredient categories for the Personal Cupboard.
// Classification is plain JavaScript keyword matching: no AI request is made.
// Manual choices are stored separately and always win over the automatic category.

import { normalize } from "./cupboard.js"

export const CATEGORIES_KEY = "baileysbowl-cupboard-categories"
export const UNCATEGORIZED = "other"

// Display order. Each keyword matches a whole word or phrase (plural "s"/"es" allowed).
// When several keywords match, the longest (most specific) wins: "rice vinegar" -> vinegar.
export const CATEGORIES = [
    {
        id: "meat",
        label: "Meat, poultry & seafood",
        keywords: [
            "beef", "steak", "ground beef", "brisket", "short rib", "pork", "pork belly", "bacon", "ham",
            "prosciutto", "pancetta", "sausage", "chorizo", "salami", "pepperoni", "hot dog", "spam", "lamb",
            "mutton", "goat", "veal", "venison", "bison", "chicken", "chicken breast", "chicken thigh",
            "turkey", "duck", "fish", "salmon", "tuna", "cod", "halibut", "tilapia", "trout", "mackerel",
            "sardine", "anchovy", "anchovies", "pollock", "catfish", "snapper", "shrimp", "prawn", "crab",
            "lobster", "scallop", "clam", "mussel", "oyster", "squid", "calamari", "octopus", "meatball",
            "ground pork", "ground turkey", "rib", "loin", "fish cake",
        ],
    },
    {
        id: "plant",
        label: "Eggs & plant proteins",
        keywords: [
            "egg", "eggs", "egg white", "egg yolk", "tofu", "firm tofu", "silken tofu", "tempeh", "seitan",
            "edamame", "lentil", "chickpea", "garbanzo", "bean", "black bean", "kidney bean", "pinto bean",
            "navy bean", "cannellini", "white bean", "refried bean", "split pea", "textured vegetable protein",
            "peanut", "almond", "walnut", "cashew", "pecan", "pistachio", "hazelnut", "pine nut", "nut",
            "mixed nuts", "chia seed", "flax seed", "flaxseed", "sunflower seed", "pumpkin seed", "hemp seed",
        ],
    },
    {
        id: "veg",
        label: "Vegetables",
        keywords: [
            "onion", "red onion", "green onion", "scallion", "shallot", "leek", "garlic", "ginger", "carrot",
            "celery", "potato", "sweet potato", "yam", "tomato", "cherry tomato", "bell pepper", "jalapeno",
            "jalapeño", "chili", "chile", "serrano", "poblano", "habanero", "cucumber", "zucchini", "squash",
            "butternut squash", "pumpkin", "eggplant", "broccoli", "cauliflower", "riced cauliflower",
            "cabbage", "napa cabbage", "bok choy", "kale", "spinach", "lettuce", "romaine", "arugula", "chard",
            "collard", "mushroom", "shiitake", "corn", "pea", "green bean", "snap pea", "snow pea",
            "asparagus", "artichoke", "beet", "radish", "daikon", "turnip", "parsnip", "okra", "brussels sprout",
            "bean sprout", "sprout", "water chestnut", "bamboo shoot", "kimchi", "seaweed", "nori", "olive",
            "avocado", "fennel", "salad", "greens", "mixed vegetables", "frozen vegetables",
        ],
    },
    {
        id: "fruit",
        label: "Fruits",
        keywords: [
            "apple", "banana", "orange", "lemon", "lime", "grapefruit", "mandarin", "clementine", "pear",
            "peach", "plum", "apricot", "nectarine", "cherry", "cherries", "grape", "strawberry",
            "strawberries", "blueberry", "blueberries", "raspberry", "raspberries", "blackberry",
            "blackberries", "berries", "cranberry", "cranberries", "mango", "pineapple", "papaya", "kiwi",
            "melon", "watermelon", "cantaloupe", "coconut", "pomegranate", "fig", "date", "raisin",
            "dried fruit", "fruit", "persimmon", "asian pear", "lemon juice", "lime juice",
        ],
    },
    {
        id: "grains",
        label: "Rice, grains & pasta",
        keywords: [
            "rice", "white rice", "brown rice", "jasmine rice", "basmati", "sushi rice", "sticky rice",
            "pasta", "spaghetti", "penne", "macaroni", "fettuccine", "linguine", "lasagna", "orzo", "noodle",
            "egg noodle", "rice noodle", "ramen", "udon", "soba", "glass noodle", "vermicelli", "couscous",
            "quinoa", "barley", "oat", "oats", "oatmeal", "farro", "bulgur", "polenta", "grits", "cornmeal",
            "bread", "tortilla", "pita", "naan", "bun", "roll", "bagel", "cracker", "breadcrumb", "panko",
            "cereal", "rice cake", "tteok", "dumpling wrapper", "wonton wrapper",
        ],
    },
    {
        id: "dairy",
        label: "Dairy & cheese",
        keywords: [
            "milk", "whole milk", "buttermilk", "cream", "heavy cream", "whipping cream", "half and half",
            "sour cream", "cream cheese", "butter", "ghee", "yogurt", "greek yogurt", "cheese", "cheddar",
            "mozzarella", "parmesan", "feta", "ricotta", "cottage cheese", "goat cheese", "swiss", "provolone",
            "monterey jack", "pepper jack", "gouda", "brie", "blue cheese", "american cheese", "queso",
            "coconut milk", "almond milk", "oat milk", "soy milk",
        ],
    },
    {
        id: "sauces",
        label: "Sauces & condiments",
        keywords: [
            "sauce", "soy sauce", "fish sauce", "oyster sauce", "hoisin", "teriyaki", "sriracha", "hot sauce",
            "gochujang", "gochugaru paste", "doenjang", "miso", "ketchup", "mustard", "dijon", "mayonnaise",
            "mayo", "relish", "salsa", "pesto", "tahini", "peanut butter", "jam", "jelly", "honey",
            "maple syrup", "syrup", "worcestershire", "barbecue sauce", "bbq sauce", "tomato paste",
            "tomato sauce", "marinara", "curry paste", "chili paste", "chili crisp", "broth", "stock",
            "bouillon", "dressing", "ranch", "pickle", "furikake", "mirin", "cooking wine", "sake", "wine",
            "salsa verde", "enchilada sauce", "alfredo",
            "chili sauce", "sweet chili sauce", "black bean sauce", "chicken stock", "chicken broth",
            "beef stock", "beef broth", "vegetable stock", "vegetable broth", "bone broth",
            "chicken bouillon", "rice wine", "shaoxing wine",
        ],
    },
    {
        id: "oils",
        label: "Oils & vinegars",
        keywords: [
            "oil", "olive oil", "extra virgin olive oil", "vegetable oil", "canola oil", "sesame oil",
            "coconut oil", "avocado oil", "peanut oil", "cooking spray", "vinegar", "rice vinegar",
            "apple cider vinegar", "balsamic", "balsamic vinegar", "red wine vinegar", "white vinegar",
        ],
    },
    {
        id: "spices",
        label: "Herbs & spices",
        keywords: [
            "salt", "sea salt", "kosher salt", "pepper", "black pepper", "white pepper", "peppercorn",
            "red pepper flakes", "chili flakes", "chili powder", "gochugaru", "paprika", "smoked paprika",
            "cayenne", "cumin", "coriander", "turmeric", "curry powder", "garam masala", "cinnamon",
            "nutmeg", "clove", "cloves", "cardamom", "allspice", "star anise", "five spice", "fennel seed",
            "mustard seed", "sesame seed", "bay leaf", "bay leaves", "oregano", "oregeno", "basil", "thyme",
            "rosemary", "sage", "parsley", "cilantro", "dill", "mint", "chive", "tarragon", "marjoram",
            "italian seasoning", "seasoning", "taco seasoning", "garlic powder", "onion powder",
            "ground ginger", "msg", "herb", "spice", "lemongrass", "saffron", "za'atar", "sumac",
            "everything bagel seasoning", "dried herbs",
        ],
    },
    {
        id: "baking",
        label: "Baking ingredients",
        keywords: [
            "flour", "all purpose flour", "bread flour", "cake flour", "almond flour", "rice flour",
            "cornstarch", "corn starch", "potato starch", "tapioca", "sugar", "brown sugar", "powdered sugar",
            "baking soda", "baking powder", "yeast", "vanilla", "vanilla extract", "extract", "cocoa",
            "cocoa powder", "chocolate", "chocolate chips", "gelatin", "molasses", "condensed milk",
            "evaporated milk", "shortening", "sprinkles", "food coloring", "pancake mix", "cake mix",
        ],
    },
    {
        id: UNCATEGORIZED,
        label: "Miscellaneous / Uncategorized",
        keywords: [],
    },
]

const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id))
export const isCategory = (id) => CATEGORY_IDS.has(id)
export const categoryLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label ?? CATEGORIES.at(-1).label

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

// Pre-compile keyword patterns once: whole word/phrase, optional plural ending.
const RULES = CATEGORIES.flatMap((category, order) =>
    category.keywords.map((keyword) => ({
        id: category.id,
        order,
        length: keyword.length,
        pattern: new RegExp(`(^|[^\\p{L}\\p{N}])${escape(keyword)}(s|es)?(?=$|[^\\p{L}\\p{N}])`, "u"),
    }))
)

// Automatic category for an ingredient name. Unknown names are Uncategorized.
export function autoCategory(name) {
    const text = normalize(name)
    let best = null
    for (const rule of RULES) {
        if (!rule.pattern.test(text)) continue
        if (!best || rule.length > best.length || (rule.length === best.length && rule.order < best.order)) {
            best = rule
        }
    }
    return best ? best.id : UNCATEGORIZED
}

// Manual choice (keyed by normalized name) wins; otherwise the automatic category.
export function categoryOf(name, overrides = {}) {
    const manual = overrides[normalize(name)]
    return isCategory(manual) ? manual : autoCategory(name)
}

// Record a category choice. Choosing the automatic category removes the manual entry,
// so overrides only hold real differences. Never mutates the input.
export function setCategory(overrides, name, categoryId) {
    const key = normalize(name)
    const next = { ...overrides }
    if (!isCategory(categoryId) || categoryId === autoCategory(name)) delete next[key]
    else next[key] = categoryId
    return next
}

export function removeCategory(overrides, name) {
    const key = normalize(name)
    if (!(key in overrides)) return overrides
    const next = { ...overrides }
    delete next[key]
    return next
}

// Group cupboard items by category in display order, sorted alphabetically within each.
// Each entry keeps its index in the cupboard array so edit/delete stay exact.
export function groupByCategory(cupboard, overrides = {}) {
    const groups = new Map(CATEGORIES.map((c) => [c.id, []]))
    cupboard.forEach((name, index) => groups.get(categoryOf(name, overrides)).push({ name, index }))
    return CATEGORIES.map((c) => ({
        ...c,
        items: groups.get(c.id).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
    }))
}

// Load defensively: bad data gives no overrides (everything falls back to automatic).
export function loadCategories(storage = globalThis.localStorage) {
    let parsed
    try {
        parsed = JSON.parse(storage.getItem(CATEGORIES_KEY) ?? "{}")
    } catch {
        return {}
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {}
    return Object.fromEntries(Object.entries(parsed).filter(([, id]) => isCategory(id)))
}

export function saveCategories(overrides, storage = globalThis.localStorage) {
    try {
        storage.setItem(CATEGORIES_KEY, JSON.stringify(overrides))
    } catch {
        // Storage unavailable: choices still work for this session.
    }
}

// Case-insensitive "contains" search used by both ingredient lists.
export function matchesSearch(name, query) {
    const q = normalize(query)
    return !q || normalize(name).includes(q)
}
