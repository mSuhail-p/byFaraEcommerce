type PhotoColour = {
  swatch: string;
  photoIndices: readonly number[];
};

// Catalogue colour names matched to the ordered, verified gallery photos.
export const productColours: Record<string, Record<string, PhotoColour>> = {
  "rose-bear-pyjama-set": {
    "Rose Pink": { swatch: "#bb7c80", photoIndices: [0, 1] },
  },
  "ribbon-stripe-pyjama-set": {
    "Pastel Pink Stripes": { swatch: "#dab0ab", photoIndices: [0, 1] },
  },
  "gathered-nightdress": {
    "Blush Pink": { swatch: "#cfaaa8", photoIndices: [2] },
    "Muted Blue": { swatch: "#9da9b4", photoIndices: [1] },
    "Soft Cream": { swatch: "#e7dfc3", photoIndices: [0] },
  },
  "weekend-nightdress": {
    "Sage Green": { swatch: "#a0ab98", photoIndices: [1] },
    "Soft Peach": { swatch: "#d6a89a", photoIndices: [0] },
    "Warm Beige": { swatch: "#c2a88f", photoIndices: [2] },
  },
  "veranda-nightdress": {
    "Olive Green": { swatch: "#858265", photoIndices: [0] },
    "Rose Pink": { swatch: "#bc8589", photoIndices: [1] },
    "Soft Mint Green": { swatch: "#a6b6a4", photoIndices: [2] },
  },
  "blue-morning-lounge-set": {
    "Light Blue": { swatch: "#a9bacb", photoIndices: [0, 1] },
  },
  "peach-morning-lounge-set": {
    "Peach Blush": { swatch: "#dcb6a1", photoIndices: [0, 1] },
  },
};
