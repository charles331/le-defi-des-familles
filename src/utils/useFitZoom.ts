import { useLayoutEffect, useRef } from 'react';

/**
 * Donne au contenu la plus grande taille qui tienne dans son cadre.
 *
 * Un écran posé au milieu de la table se lit à un mètre et ne se fait pas défiler.
 * Une longue carte à six joueurs y perdait son quatrième choix ; à l'inverse, entre
 * deux cartes, les scores restaient minuscules à côté d'une moitié d'écran vide.
 */
const FIT_ZOOMS = [1.6, 1.5, 1.4, 1.3, 1.2, 1.1, 1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52];

export function useFitZoom(contentKey: string, enabled = true) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const content = contentRef.current;
    if (!enabled || !box || !content) return;
    const fit = () => {
      for (const zoom of FIT_ZOOMS) {
        content.style.setProperty('zoom', String(zoom));
        if (box.scrollHeight <= box.clientHeight) break;
      }
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    // On n'observe que le cadre : observer le contenu, que l'on redimensionne
    // soi-même, bouclerait.
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [contentKey, enabled]);

  return { boxRef, contentRef };
}
