import { useEffect, useState } from 'react';

/** Safari sur iPad n'expose encore l'interface que sous son préfixe. */
type PrefixedDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type PrefixedElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

const currentElement = () => {
  const doc = document as PrefixedDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
};

/**
 * Le plein écran de la tablette : la barre du navigateur occupe une centaine de
 * pixels, et le plateau est un carré qui s'arrête à la hauteur de l'écran.
 *
 * Un navigateur ne l'accorde que sur un geste ; il peut aussi le refuser, et la
 * partie continue.
 */
export function useFullscreen() {
  const [isActive, setIsActive] = useState(() => currentElement() !== null);
  const root = document.documentElement as PrefixedElement;

  useEffect(() => {
    const sync = () => setIsActive(currentElement() !== null);
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  const toggle = () => {
    const doc = document as PrefixedDocument;
    const change = currentElement()
      ? (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc)
      : (root.requestFullscreen ?? root.webkitRequestFullscreen)?.call(root);
    Promise.resolve(change).catch(() => {});
  };

  return {
    isActive,
    isSupported: Boolean(root.requestFullscreen ?? root.webkitRequestFullscreen),
    toggle,
  };
}
