import type React from 'react';
import { Film, Globe, Landmark, Microscope, Music, Palette, Trophy, Utensils } from 'lucide-react';
import { CategoryId } from '../types';

/** L'icône de chaque catégorie : la même sur les cases, dans la légende et sur les emblèmes. */
export const CATEGORY_ICONS: Record<CategoryId, React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>> = {
  histoire: Landmark,
  geographie: Globe,
  cinema: Film,
  sciences: Microscope,
  art: Palette,
  sports: Trophy,
  popculture: Music,
  gastronomie: Utensils
};
