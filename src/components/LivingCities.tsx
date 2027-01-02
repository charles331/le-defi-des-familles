import React, { useEffect, useRef } from 'react';
import { CitiesView } from '../data/citiesBoard';
import { CITIES_ART } from '../data/citiesLayout';

/** Huit images par seconde : l'allure d'une maquette animée à la main, et huit dessins au lieu de soixante. */
const FRAME_MS = 125;
/** Sur un téléphone, deux boucles puis le repos : la batterie se joue à l'arrêt. */
const PHONE_FRAMES = CITIES_ART.frames * 2;

/**
 * Ce qui vit sur le plateau des villes : grande roue, bateaux, moulin, passants (ADR 0019).
 *
 * Le fond est rendu sans eux, donc ils se dessinent même quand rien ne doit bouger. Sur la tablette,
 * la boucle tourne tant qu'on regarde le plateau ; ailleurs, elle se réveille à chaque `wakeKey`.
 */
export const LivingCities: React.FC<{
  view: CitiesView;
  isContinuous: boolean;
  isStill: boolean;
  wakeKey: string;
}> = ({ view, isContinuous, isStill, wakeKey }) => {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const sheets = useRef<HTMLImageElement[]>([]);
  const { size: [width, height], moving } = CITIES_ART.views[view];

  const draw = (frame: number) => {
    moving.forEach((item, index) => {
      const sheet = sheets.current[index];
      const context = canvases.current[index]?.getContext('2d');
      if (!context || !sheet?.complete || sheet.naturalWidth === 0) return;
      context.clearRect(0, 0, item.width, item.height);
      context.drawImage(
        sheet,
        (frame % CITIES_ART.columns) * item.width, Math.floor(frame / CITIES_ART.columns) * item.height,
        item.width, item.height, 0, 0, item.width, item.height,
      );
    });
  };

  useEffect(() => {
    const loaded = moving.map(item => {
      const sheet = new Image();
      sheet.onload = () => draw(0);
      sheet.src = `${CITIES_ART.folder}/${item.name}-${view}.webp`;
      return sheet;
    });
    sheets.current = loaded;
    return () => loaded.forEach(sheet => { sheet.onload = null; });
  }, [view]);

  useEffect(() => {
    if (isStill) return;
    let frame = 0;
    const timer = setInterval(() => {
      if (document.hidden) return;
      frame += 1;
      draw(frame % CITIES_ART.frames);
      if (!isContinuous && frame >= PHONE_FRAMES) clearInterval(timer);
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [view, isContinuous, isStill, isContinuous ? '' : wakeKey]);

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {moving.map((item, index) => (
        <canvas
          key={`${view}_${item.name}`}
          ref={element => { canvases.current[index] = element; }}
          width={item.width}
          height={item.height}
          className="absolute"
          style={{
            left: `${(item.x / width) * 100}%`,
            top: `${(item.y / height) * 100}%`,
            width: `${(item.width / width) * 100}%`,
            height: `${(item.height / height) * 100}%`,
          }}
        />
      ))}
    </div>
  );
};
