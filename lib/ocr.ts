"use client";

declare global { interface Window { Tesseract?: { recognize: (img: File, lang: string, opts?: { logger?: (m: { status: string; progress: number }) => void }) => Promise<{ data: { text: string } }> } } }

/** Lecture de texte dans une image, directement dans le navigateur (rien n'est envoyé ailleurs que chez le fournisseur du moteur). */
export async function loadOcr() {
  if (window.Tesseract) return window.Tesseract;
  await new Promise<void>((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    s.onload = () => res(); s.onerror = () => rej(new Error("ocr"));
    document.head.appendChild(s);
  });
  return window.Tesseract!;
}
