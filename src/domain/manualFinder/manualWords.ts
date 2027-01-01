/**
 * «Εγχειρίδιο χρήσης» όπως γράφεται σε τίτλους και ονόματα αρχείων, ανά γλώσσα. Οι κατασκευαστές το λένε με πολλούς τρόπους
 * («User and safety guide», «Οδηγός χρήσης και ασφάλειας»), γι' αυτό σε κάθε γλώσσα υπάρχουν και το «εγχειρίδιο» και ο «οδηγός».
 * «Οδηγός» σκέτος δεν αρκεί: υπάρχουν και οδηγοί αγοράς ή μεγεθών. Το όνομα της γλώσσας χρησιμεύει και στην αναγνώρισή της.
 */
const BY_LANGUAGE: Record<string, string[]> = {
  en: ['user[\\s_-]*manuals?', 'owner.?s?[\\s_-]*manual', 'operat(?:ing|ion|or.?s)[\\s_-]*(?:manual|instructions?)', 'instruction[\\s_-]*(?:manual|book|for use)', 'instructions?', 'user.?s?[\\s_-]*guide',
    'users?[\\s_-]*(?:and|&)[\\s_-]*[a-z]+[\\s_-]*(?:guide|manual)', '[a-z]+[\\s_-]*(?:and|&)[\\s_-]*user[\\s_-]*(?:guide|manual)', '(?:advanced|reference|help)[\\s_-]*(?:user[\\s_-]*)?guide', '(?:care|setup|installation|start(?:ing)?)[\\s_-]*guide'],
  el: ['εγχειρ[ιί]δι', 'οδηγ[ιί]', 'οδηγ[οό]ς[\\s_-]*(?:χρ[ηή]σ|εγκατ[αά]στασ|λειτουργ)'],
  de: ['bedienungsanleitung', 'gebrauchsanweisung', 'betriebsanleitung', 'gebrauchsanleitung', 'referenzanleitung', 'handbuch', 'benutzer[a-zäöü\\s_-]{0,25}(?:leitfaden|anleitung)'],
  fr: ['mode[\\s_-]*d.?emploi', 'notice[\\s_-]*(?:d|technique)', 'guide[\\s_-]*(?:de[\\s_-]*)?l.?utilisat', 'manuel[\\s_-]*(?:d|de l)'],
  it: ['manuale', 'istruzioni', 'guida[\\s_-]*(?:dell.?utente|all.?uso|per l.?utente|utente)'],
  es: ['instrucciones', 'gu[ií]a[\\s_-]*(?:del?[\\s_-]*)?usuario', 'manual[\\s_-]*(?:del?[\\s_-]*)?usuario'],
  pt: ['instru[cç][oõ]es', 'guia[\\s_-]*(?:do[\\s_-]*)?(?:usu[aá]rio|utilizador)', 'manual[\\s_-]*(?:do[\\s_-]*)?(?:usu[aá]rio|utilizador)'],
  nl: ['handleiding', 'gebruiksaanwijzing'],
  pl: ['instrukcja', 'podr[eę]cznik'],
  cs: ['n[aá]vod k (?:obsluze|pou[zž]it[ií])', 'p[rř][ií]ru[cč]k'],
  sk: ['n[aá]vod na', 'pr[ií]ru[cč]ka'],
  sv: ['anv[aä]ndar', 'bruksanvisning'],
  da: ['brugsanvisning', 'bruger[a-zæøå\\s_-]{0,25}(?:vejledning|manual)'],
  fi: ['k[aä]ytt[oö]ohje', 'k[aä]ytt[oö][\\s_-]{0,3}(?:ja[\\s_-]*)?[a-zäö]*opas'],
  et: ['kasutus[a-zäöüõ\\s_-]{0,20}juhend'],
  lv: ['rokasgr[aā]mat'],
  lt: ['vadov'],
  hu: ['[uú]tmutat[oó]'],
  ro: ['utilizare'],
  hr: ['upute', 'priru[cč]nik', 'vodi[cč]'],
  sl: ['navodil', 'vodnik'],
  tr: ['kullan[iı]m', 'kullan[iı]c[iı][a-zçğıöşü\\s_-]{0,20}k[iı]lavuz'],
  mt: ['gwida'],
  ga: ['treoir'],
  id: ['panduan'],
  vi: ['h[uư][oớ]ng d[aẫ]n'],
  ru: ['руководств', 'инструкци'],
  uk: ['інструкці', 'посібник'],
  bg: ['ръководств', 'упътван'],
  sr: ['упутств', 'uputstv'],
  ja: ['説明書', 'マニュアル', 'ユーザーガイド'],
  zh: ['说明书', '說明書', '手册', '手冊'],
  ko: ['설명서', '매뉴얼'],
  ar: ['دليل', 'تعليمات'],
  he: ['מדריך', 'הוראות'],
  th: ['คู่มือ'],
};
/** Ίδια σε πολλές γλώσσες: δείχνουν εγχειρίδιο, όχι γλώσσα. */
const SHARED = ['manuals?(?![a-z])', '(?<![a-z])(?:ifu|dfu|om|ug)(?![a-z])', 'manuel', 'manual de', 'n[aá]vod'];

export const MANUAL = new RegExp([...Object.values(BY_LANGUAGE).flat(), ...SHARED].join('|'), 'giu');
const PER_LANGUAGE = Object.entries(BY_LANGUAGE).map(([lang, words]) => ({ lang, re: new RegExp(words.join('|'), 'iu') }));
/** Η γλώσσα των λέξεων ενός τίτλου· null όταν καμία ή περισσότερες από μία ταιριάζουν. */
export function wordsLanguage(text: string): string | null {
  const hit = PER_LANGUAGE.filter((x) => x.re.test(text));
  return hit.length === 1 ? hit[0]!.lang : null;
}
