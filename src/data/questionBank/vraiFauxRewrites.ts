import { CardRewrite, vraiFaux } from './cardRewrites';

/**
 * Passe « Vrai/Faux » : rétablir l'équilibre.
 *
 * Cinquante-sept cartes sur soixante-quinze répondaient « Vrai ». Une famille
 * qui joue souvent finit par le remarquer, et répond alors sans réfléchir.
 *
 * Les dix-neuf affirmations retournées ici gardent leur sujet. Aucune n'est un
 * piège de vocabulaire : chacune énonce une idée reçue ou une version plausible
 * de l'histoire, que l'explication redresse.
 */
export const VRAI_FAUX_REWRITES: CardRewrite[] = [
  /* Ado. */
  vraiFaux('his_217', 'La Première Guerre mondiale a duré plus longtemps que la Seconde.', false,
    'Quatre ans et trois mois contre six ans, de l’invasion de la Pologne à la capitulation du Japon.'),
  vraiFaux('geo_202', 'Le volcan caché sous le parc de Yellowstone est éteint pour toujours.', false,
    'Son réservoir de magma chauffe encore l’eau des geysers ; les scientifiques le surveillent de près.'),
  vraiFaux('sci_ado_editorial_109', 'Personne n’a jamais reçu deux fois le prix Nobel.', false,
    'Marie Curie l’a eu en physique puis en chimie ; sa fille Irène en a obtenu un à son tour.'),
  vraiFaux('spo_140', 'Au basket, le chronomètre continue de tourner quand le ballon sort du terrain.', false,
    'Il s’arrête à chaque interruption : quarante minutes de jeu durent souvent près de deux heures.'),
  vraiFaux('spo_199', 'Quand Nadia Comaneci obtint 10 aux Jeux de 1976, le tableau afficha fièrement « 10,00 ».', false,
    'Personne n’avait prévu une note parfaite : il a montré 1,00 devant un public médusé.'),
  vraiFaux('cin_ado_vampire_006', 'Dans Vampire Diaries, Stefan est le grand frère de Damon.', false,
    'C’est Damon l’aîné ; ils ont été transformés la même nuit, en 1864, et se disputent depuis lors.'),

  /* Adulte. */
  vraiFaux('var_boolean_007', 'Vincent van Gogh n’a vendu aucun tableau de son vivant.', false,
    '« La Vigne rouge » fut achetée à Bruxelles, en 1890, par la peintre belge Anna Boch.'),
  vraiFaux('var_boolean_006', 'Tetris a rendu son inventeur soviétique riche dès sa sortie.', false,
    'Les droits revenaient à l’État : Alexeï Pajitnov n’a touché ses premiers bénéfices qu’en 1996.'),
  vraiFaux('var_boolean_016', 'Pablo Picasso a mis au point le cubisme tout seul.', false,
    'Il travaillait avec Georges Braque, « comme deux alpinistes encordés », disait ce dernier.'),
  vraiFaux('var_boolean_017', 'L’Angleterre, berceau du football, a gagné plusieurs fois la Coupe du monde.', false,
    'Une seule, à domicile, en 1966, avec un but dont on discute encore : le ballon avait-il franchi la ligne ?'),
  vraiFaux('var_boolean_019', 'C’est Georges Lemaître, le prêtre belge, qui a inventé le nom « Big Bang ».', false,
    'Il parlait d’un « atome primitif » ; l’expression vient de Fred Hoyle, un astronome qui n’y croyait pas.'),
  vraiFaux('var_proche_boolean_014', 'La bande dessinée est surnommée le septième art.', false,
    'Le septième, c’est le cinéma ; elle est le neuvième, depuis les années 1960, avec Hergé et Franquin en vedettes.'),
  vraiFaux('var_boolean_025', 'À son ouverture en 1977, l’architecture du Centre Pompidou a fait l’unanimité.', false,
    'On l’a traité de raffinerie et de « Notre-Dame de la Tuyauterie » ; les foules, elles, vinrent tout de suite.'),
  vraiFaux('var_boolean_026', 'Léopold Ier, premier roi des Belges, est né à Bruxelles.', false,
    'C’était un prince allemand de Saxe-Cobourg ; il avait déjà refusé le trône de Grèce.'),
  vraiFaux('var_proche_boolean_002', 'Napoléon est mort en exil sur l’île d’Elbe.', false,
    'Il s’en était échappé au bout de dix mois ; c’est à Sainte-Hélène, en plein Atlantique, qu’il finit ses jours.'),
  vraiFaux('var_proche_boolean_012', 'La plus ancienne université de Belgique est celle de Bruxelles.', false,
    'Louvain ouvre en 1425 ; l’ULB n’est fondée qu’en 1834, par des libres-penseurs.'),
  vraiFaux('var_proche_boolean_015', 'Le Manneken-Pis que l’on photographie au coin de la rue est la statue d’origine.', false,
    'Volée en 1965, brisée aux chevilles puis repêchée dans un canal, l’ancienne est au musée, Grand-Place.'),
  vraiFaux('var_proche_boolean_017', 'Un club belge a déjà remporté la principale coupe d’Europe de football.', false,
    'Le Club de Bruges s’est arrêté en finale en 1978, battu par Liverpool à Wembley.'),
  vraiFaux('var_proche_boolean_018', 'Le Tour de France est toujours parti d’une ville française.', false,
    'Bruxelles a accueilli le grand départ en 2019, cinquante ans après la première victoire d’Eddy Merckx.'),
];
