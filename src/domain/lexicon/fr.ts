import type { Lexicon } from './types';

/** Γαλλικά. Λείπουν επίτηδες λέξεις που σε άλλη γλώσσα σημαίνουν κάτι άλλο: «four» (τέσσερα), «lit» (αναμμένο),
 * «bureau», «moto» (τηλέφωνα Motorola)· μπαίνουν μόνο ως φράσεις («four encastrable»). */
export const fr: Lexicon = {
  receipt: {
    document: ['RECU', 'FACTURE', 'TVA', 'TICKET', 'MONTANT', 'TTC', 'SIRET'],
    total: ['MONTANT'],
    partialWord: ['HT', 'SOUS'],
    tax: ['TVA'],
    company: ['SA', 'SARL', 'SAS', 'SASU', 'EURL'],
    notStore: ['FACTU', 'TICKET', 'SIRET', 'SIREN'],
    notStoreWord: ['RECU', 'DATE', 'TEL', 'RCS'],
    street: ['RUE', 'AVENUE', 'BOULEVARD', 'PLACE', 'ROUTE', 'CHEMIN', 'CEDEX'],
    serial: ['(?<![A-Z])(?:N\\S{0,2}|NUMERO)\\s*(?:DE\\s+)?SERIE'],
  },
  categories: {
    kitchen: ['refrigerateur', 'frigo', 'congelateur', 'cuisiniere', 'four encastrable', 'four electrique', 'four a micro-ondes', 'micro-ondes', 'micro ondes', 'plaque de cuisson', 'plaque a induction', 'table de cuisson', 'hotte', 'lave-vaisselle', 'lave vaisselle', 'cafetiere', 'machine a cafe', 'bouilloire', 'grille-pain', 'grille pain', 'mixeur', 'robot de cuisine', 'friteuse'],
    laundry: ['lave-linge', 'lave linge', 'machine a laver', 'seche-linge', 'seche linge', 'fer a repasser', 'centrale vapeur', 'aspirateur', 'nettoyeur vapeur'],
    av: ['televiseur', 'television', 'barre de son', 'enceinte bluetooth', 'haut-parleur', 'casque audio', 'ecouteurs', 'videoprojecteur', 'appareil photo', 'decodeur'],
    computing: ['ordinateur', 'telephone portable', 'tablette', 'imprimante', 'moniteur', 'clavier', 'souris', 'routeur'],
    climate: ['climatiseur', 'climatisation', 'deshumidificateur', 'chauffe-eau', 'chaudiere', 'radiateur', 'convecteur', 'ventilateur', 'pompe a chaleur', 'thermostat'],
    tools: ['perceuse', 'visseuse', 'ponceuse', 'scie', 'meuleuse', 'tondeuse a gazon', 'nettoyeur haute pression', 'tronconneuse', 'taille-haie', 'tournevis', 'lampe torche', 'lampe frontale'],
    care: ['rasoir', 'seche-cheveux', 'brosse a dents', 'epilateur', 'tensiometre', 'pese-personne', 'thermometre', 'lisseur'],
    kids: ['poussette', 'siege auto', 'jouet', 'console de jeux', 'babyphone'],
    smart: ['prise connectee', 'maison connectee', 'sonnette', 'alarme', 'detecteur', 'capteur', 'camera de surveillance', 'interphone'],
    vehicle: ['voiture', 'velo', 'trottinette', 'motocyclette', 'vehicule'],
    furniture: ['meuble', 'armoire', 'cadre de lit', 'lit bebe', 'sommier', 'chaise', 'etagere', 'commode', 'canape', 'notice de montage'],
  },
  groups: {
    large: ['refrigerateur', 'frigo', 'congelateur', 'lave-linge', 'lave linge', 'machine a laver', 'seche-linge', 'seche linge', 'lave-vaisselle', 'lave vaisselle', 'cuisiniere', 'four encastrable', 'four electrique', 'climatiseur', 'chauffe-eau', 'chaudiere', 'pompe a chaleur'],
    electronics: ['televiseur', 'television', 'telephone', 'ordinateur', 'tablette', 'moniteur', 'imprimante', 'routeur', 'console de jeux', 'appareil photo', 'casque audio', 'ecouteurs', 'enceinte', 'barre de son', 'videoprojecteur', 'montre connectee'],
    unpowered: ['meuble', 'armoire', 'cadre de lit', 'lit bebe', 'sommier', 'chaise', 'etagere', 'commode', 'canape', 'poussette', 'siege auto'],
  },
  cooling: ['refrigerateur', 'frigo', 'congelateur', 'climatis', 'deshumidificateur', 'pompe a chaleur'],
  lamps: ['lampe', 'ampoule', 'luminaire'],
};
