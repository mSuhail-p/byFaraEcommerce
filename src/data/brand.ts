export const brand = {
  name: "BY FARA",
  legalName: "BY FARA FZC LLC",
  description: "Explore BY FARA’s women’s pyjama sets, nightdresses, loungewear and plus-size sleepwear.",
  logo: "/images/brand/logo.webp",
  hero: "contrast-trim-pyjama-set",
  editorial: "peach-morning-lounge-set",
};

export const collections = [
  { id: "pyjama-sets", name: "Pyjama Sets", cover: "botanical-pyjama-set" },
  { id: "nightdresses", name: "Nightdresses", cover: "petal-print-nightdress" },
  { id: "loungewear", name: "Loungewear", cover: "blue-morning-lounge-set" },
  { id: "plus-size", name: "Plus-Size Collection", cover: "moonflower-pyjama-set" },
] as const;

export type CollectionId = (typeof collections)[number]["id"];
export type CollectionFilter = CollectionId | "all";
