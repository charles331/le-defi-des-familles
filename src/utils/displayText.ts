/**
 * Le texte d'une carte, prêt à être composé : espaces insécables devant la
 * ponctuation double. Sans elles, un « ? » ou un « » » passait seul à la ligne.
 * La banque n'est pas touchée : c'est une affaire d'affichage.
 */
export function typeset(text: string): string {
  return text.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
}

/**
 * Une explication, sans le « Le saviez-vous ? » que porte déjà son encadré : une
 * carte sur quatre commence par ces mots, et l'écran les affichait deux fois.
 */
export function typesetExplanation(text: string): string {
  const trimmed = text.replace(/^\s*le saviez-vous\s*\?\s*/i, '');
  return typeset(trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : text);
}
