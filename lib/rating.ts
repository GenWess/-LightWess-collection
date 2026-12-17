/** Notes sur 5 par demi-étoiles : affichage à la française (3,5) et mot associé. */
export const RATING_WORDS: Record<string, string> = {
  "0.5": "Nul", "1": "Très mauvais", "1.5": "Mauvais", "2": "Bof", "2.5": "Moyen",
  "3": "Correct", "3.5": "Bien", "4": "Très bien", "4.5": "Excellent", "5": "Chef-d'œuvre",
};
export const fmtNote = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ","));
export const ratingWord = (v: number) => RATING_WORDS[String(v)] ?? "";
