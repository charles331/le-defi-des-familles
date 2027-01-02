import { useLayoutEffect, useRef } from 'react';

/**
 * Donne au contenu la plus grande taille qui tienne dans son cadre.
 *
 * Un écran posé au milieu de la table se lit à un mètre et ne se fait pas défiler.
 * Une longue carte à six joueurs y perdait son quatrième choix ; à l'inverse, entre
 * deux cartes, les scores restaient minuscules à côté d'une moitié d'écran vide.
 */
const FIT_ZOOMS = [1.6, 1.5, 1.4, 1.3, 1.2, 1.1, 1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52];

/** En deçà, mieux vaut un prénom coupé qu'un écran illisible de loin. */
const MIN_ZOOM_FOR_NAMES = 0.84;

/** Un prénom (`data-fit`) est-il coupé ? Coupé, il prend moins de place, et le zoom semblait bon. */
const hasCutName = (content: HTMLElement) =>
  Array.from(content.querySelectorAll<HTMLElement>('[data-fit]'))
    .some(name => name.scrollWidth > name.clientWidth + 1 || name.scrollHeight > name.clientHeight + 1);

export function useFitZoom(contentKey: string, enabled = true) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const content = contentRef.current;
    if (!enabled || !box || !content) return;
    // Chaque essai force une mise en page : on cherche par moitiés, et le premier
    // rappel de l'observateur, à cadre inchangé, ne refait rien.
    let width = -1;
    let height = -1;
    const fit = () => {
      if (box.clientWidth === width && box.clientHeight === height) return;
      width = box.clientWidth;
      height = box.clientHeight;
      let low = 0;
      let high = FIT_ZOOMS.length - 1;
      while (low < high) {
        const middle = (low + high) >> 1;
        content.style.setProperty('zoom', String(FIT_ZOOMS[middle]));
        const isReadable = FIT_ZOOMS[middle] <= MIN_ZOOM_FOR_NAMES || !hasCutName(content);
        if (isReadable && box.scrollHeight <= box.clientHeight) high = middle; else low = middle + 1;
      }
      content.style.setProperty('zoom', String(FIT_ZOOMS[low]));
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
