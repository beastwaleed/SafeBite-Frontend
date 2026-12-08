/**
 * Product Sub-Type / Food-Type Matcher
 * Ensures "Compare product" only shows genuinely comparable products
 * (e.g. Jam vs Jam, not Jam vs Chilli Garlic Sauce) even when a backend
 * category groups multiple food types together.
 */

const SUBTYPE_GROUPS: Array<{ key: string; label: string; keywords: string[] }> = [
  {
    key: "jam",
    label: "Jam & Spreads",
    keywords: ["jam", "jams", "jelly", "jellies", "marmalade", "preserve", "preserves"],
  },
  {
    key: "sauce_ketchup",
    label: "Sauces & Condiments",
    keywords: [
      "sauce",
      "sauces",
      "ketchup",
      "catsup",
      "chilli",
      "chili",
      "garlic",
      "imli",
      "chutney",
      "mayo",
      "mayonnaise",
      "mustard",
      "vinegar",
      "soy",
    ],
  },
  {
    key: "canned_fruit",
    label: "Canned Fruit",
    keywords: ["cocktail", "pineapple", "peach", "peaches", "lychee", "cherry"],
  },
  {
    key: "tea",
    label: "Tea",
    keywords: ["tea", "chai", "matcha", "kahwa"],
  },
  {
    key: "coffee",
    label: "Coffee",
    keywords: ["coffee", "espresso", "cappuccino", "latte", "mocha"],
  },
  {
    key: "milk",
    label: "Milk",
    keywords: ["milk", "dairy milk", "uht", "milkpack", "olpers"],
  },
  {
    key: "juice",
    label: "Juices & Nectars",
    keywords: ["juice", "juices", "nectar", "squash", "sharbat", "drink"],
  },
  {
    key: "soda",
    label: "Carbonated Drinks",
    keywords: [
      "cola",
      "soda",
      "fizz",
      "carbonated",
      "sparkling",
      "lemonade",
      "sprite",
      "pepsi",
      "coke",
      "fanta",
      "mirinda",
      "7up",
      "dew",
    ],
  },
  {
    key: "chocolate",
    label: "Chocolates",
    keywords: ["chocolate", "chocolates", "cocoa", "truffle", "praline", "fudge"],
  },
  {
    key: "candy",
    label: "Candies & Sweets",
    keywords: ["candy", "candies", "toffee", "lollipop", "gum", "mint", "drops", "jellybean"],
  },
  {
    key: "biscuit",
    label: "Biscuits & Cookies",
    keywords: ["biscuit", "biscuits", "cookie", "cookies", "wafer", "wafers", "cracker", "rusk"],
  },
  {
    key: "bread",
    label: "Bread & Bakery",
    keywords: ["bread", "bun", "buns", "loaf", "toast", "cake", "pastry", "croissant"],
  },
  {
    key: "chips",
    label: "Chips & Snacks",
    keywords: ["chips", "crisps", "snack", "snacks", "nimko", "popcorn", "puff", "puffs", "crisp"],
  },
  {
    key: "noodles",
    label: "Noodles & Pasta",
    keywords: ["noodle", "noodles", "pasta", "macaroni", "spaghetti", "vermicelli", "ramen"],
  },
  {
    key: "oil_ghee",
    label: "Edible Oils & Ghee",
    keywords: ["oil", "ghee", "butter", "margarine", "banaspati"],
  },
  {
    key: "honey",
    label: "Honey",
    keywords: ["honey", "shehad"],
  },
  {
    key: "sweetener",
    label: "Sweeteners & Sugar",
    keywords: ["sugar", "sweetener", "stevia", "jaggery", "gur", "syrup"],
  },
  {
    key: "formula",
    label: "Infant Formula",
    keywords: ["formula", "infant", "lactogen", "similac", "enfamil", "pediasure", "morinaga"],
  },
  {
    key: "baby_cereal",
    label: "Baby Food & Cereal",
    keywords: ["cerelac", "cereal", "puree", "porridge"],
  },
  {
    key: "pickle",
    label: "Pickles",
    keywords: ["pickle", "pickles", "achar"],
  },
  {
    key: "flour",
    label: "Flour & Atta",
    keywords: ["flour", "atta", "maida", "suji", "besan"],
  },
  {
    key: "rice",
    label: "Rice",
    keywords: ["rice", "basmati", "sella"],
  },
  {
    key: "pulses",
    label: "Pulses & Lentils",
    keywords: ["dal", "daal", "lentil", "lentils", "chickpea", "chana", "beans", "lobia", "moong", "masoor"],
  },
  {
    key: "spice",
    label: "Spices & Masalas",
    keywords: ["spice", "spices", "masala", "turmeric", "haldi", "mirch", "pepper", "salt", "cumin", "zeera"],
  },
];

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "pack",
  "packet",
  "box",
  "bottle",
  "jar",
  "tin",
  "can",
  "pure",
  "fresh",
  "classic",
  "original",
  "special",
  "natural",
  "premium",
]);

export function detectProductSubType(
  productName?: string | null
): { key: string; label: string } | null {
  if (!productName) return null;
  const lower = productName.toLowerCase();
  const tokens = lower.split(/[^a-z0-9]+/).filter(Boolean);

  for (const group of SUBTYPE_GROUPS) {
    for (const kw of group.keywords) {
      if (kw.includes(" ")) {
        if (lower.includes(kw)) {
          return { key: group.key, label: group.label };
        }
      } else if (tokens.includes(kw)) {
        return { key: group.key, label: group.label };
      }
    }
  }
  return null;
}

/**
 * Returns true if `candidateName` belongs to the same food sub-type as `sourceName`.
 */
export function isRelatedComparisonProduct(
  sourceName?: string | null,
  candidateName?: string | null
): boolean {
  if (!sourceName || !candidateName) return true;

  const sourceType = detectProductSubType(sourceName);
  const candidateType = detectProductSubType(candidateName);

  if (sourceType && candidateType) {
    return sourceType.key === candidateType.key;
  }

  // If source has a clear sub-type (e.g. "jam") and candidate doesn't match that sub-type,
  // exclude unrelated products in the same broad category.
  if (sourceType && !candidateType) {
    return false;
  }

  // Fallback: share at least one meaningful word
  const srcTokens = sourceName
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  const candTokens = new Set(
    candidateName
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
  );

  if (srcTokens.length === 0 || candTokens.size === 0) return true;
  return srcTokens.some((t) => candTokens.has(t));
}
