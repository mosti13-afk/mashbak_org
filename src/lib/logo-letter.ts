/** Size of the fallback letter in a company logo tile, on the member text scale (12, 16, 20, 28) and never a fraction of the tile. */
export const logoLetterSize = (tile: number) => (tile >= 72 ? 28 : tile >= 56 ? 20 : tile >= 40 ? 16 : 12);
