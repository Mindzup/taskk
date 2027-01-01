// Les villes proposées pour choisir un fuseau : « fuseau|pays|villes », la première ville donne son nom au fuseau. Les noms de fuseau sont
// ceux que connaissent aussi les appareils anciens (Asia/Calcutta). On cherche par ville ou par pays, en français, sans accent.
import { nomSur } from "./fuseau.js";
import { normaliser } from "./regles.js";

const LISTE = `Europe/Paris|France|Paris,Lyon,Marseille,Toulouse,Bordeaux,Lille,Nantes,Nice,Strasbourg,Ajaccio
Europe/Brussels|Belgique|Bruxelles,Liège,Anvers
Europe/Zurich|Suisse|Genève,Zurich,Lausanne,Berne
Europe/Luxembourg|Luxembourg|Luxembourg
Europe/Monaco|Monaco|Monaco
Europe/Andorra|Andorre|Andorre-la-Vieille
Europe/Madrid|Espagne|Madrid,Barcelone,Valence,Séville,Malaga,Palma,Ibiza
Atlantic/Canary|Espagne, Canaries|Tenerife,Las Palmas
Europe/Lisbon|Portugal|Lisbonne,Porto,Faro
Atlantic/Madeira|Portugal, Madère|Funchal
Atlantic/Azores|Portugal, Açores|Ponta Delgada
Europe/Rome|Italie|Rome,Milan,Naples,Florence,Venise,Palerme
Europe/Malta|Malte|La Valette
Europe/London|Royaume-Uni|Londres,Édimbourg,Manchester
Europe/Dublin|Irlande|Dublin
Europe/Berlin|Allemagne|Berlin,Munich,Hambourg,Francfort
Europe/Amsterdam|Pays-Bas|Amsterdam,Rotterdam
Europe/Vienna|Autriche|Vienne
Europe/Copenhagen|Danemark|Copenhague
Europe/Stockholm|Suède|Stockholm
Europe/Oslo|Norvège|Oslo
Europe/Helsinki|Finlande|Helsinki
Atlantic/Reykjavik|Islande|Reykjavik
Europe/Tallinn|Estonie|Tallinn
Europe/Riga|Lettonie|Riga
Europe/Vilnius|Lituanie|Vilnius
Europe/Warsaw|Pologne|Varsovie,Cracovie
Europe/Prague|Tchéquie|Prague
Europe/Bratislava|Slovaquie|Bratislava
Europe/Budapest|Hongrie|Budapest
Europe/Ljubljana|Slovénie|Ljubljana
Europe/Zagreb|Croatie|Zagreb,Split,Dubrovnik
Europe/Sarajevo|Bosnie-Herzégovine|Sarajevo
Europe/Belgrade|Serbie|Belgrade
Europe/Podgorica|Monténégro|Podgorica
Europe/Tirane|Albanie|Tirana
Europe/Skopje|Macédoine du Nord|Skopje
Europe/Athens|Grèce|Athènes,Thessalonique
Europe/Sofia|Bulgarie|Sofia,Bansko
Europe/Bucharest|Roumanie|Bucarest
Europe/Chisinau|Moldavie|Chisinau
Europe/Kiev|Ukraine|Kiev,Lviv,Odessa
Europe/Minsk|Biélorussie|Minsk
Europe/Moscow|Russie|Moscou,Saint-Pétersbourg
Asia/Yekaterinburg|Russie|Ekaterinbourg
Asia/Novosibirsk|Russie|Novossibirsk
Asia/Vladivostok|Russie|Vladivostok
Europe/Istanbul|Turquie|Istanbul,Ankara,Antalya
Asia/Nicosia|Chypre|Nicosie,Limassol,Paphos
Asia/Tbilisi|Géorgie|Tbilissi,Batoumi
Asia/Yerevan|Arménie|Erevan
Asia/Baku|Azerbaïdjan|Bakou
Africa/Casablanca|Maroc|Casablanca,Marrakech,Rabat,Tanger,Agadir
Africa/Algiers|Algérie|Alger,Oran
Africa/Tunis|Tunisie|Tunis,Djerba
Africa/Tripoli|Libye|Tripoli
Africa/Cairo|Égypte|Le Caire,Alexandrie
Africa/Dakar|Sénégal|Dakar
Africa/Abidjan|Côte d’Ivoire|Abidjan
Africa/Bamako|Mali|Bamako
Africa/Ouagadougou|Burkina Faso|Ouagadougou
Africa/Conakry|Guinée|Conakry
Africa/Nouakchott|Mauritanie|Nouakchott
Africa/Accra|Ghana|Accra
Africa/Lome|Togo|Lomé
Atlantic/Cape_Verde|Cap-Vert|Praia
Africa/Porto-Novo|Bénin|Cotonou
Africa/Niamey|Niger|Niamey
Africa/Lagos|Nigeria|Lagos
Africa/Douala|Cameroun|Douala,Yaoundé
Africa/Libreville|Gabon|Libreville
Africa/Brazzaville|Congo|Brazzaville,Pointe-Noire
Africa/Kinshasa|RD Congo|Kinshasa
Africa/Lubumbashi|RD Congo|Lubumbashi
Africa/Ndjamena|Tchad|N’Djamena
Africa/Bangui|Centrafrique|Bangui
Africa/Luanda|Angola|Luanda
Africa/Kigali|Rwanda|Kigali
Africa/Bujumbura|Burundi|Bujumbura
Africa/Johannesburg|Afrique du Sud|Le Cap,Johannesburg,Durban
Africa/Windhoek|Namibie|Windhoek
Africa/Gaborone|Botswana|Gaborone
Africa/Harare|Zimbabwe|Harare
Africa/Lusaka|Zambie|Lusaka
Africa/Maputo|Mozambique|Maputo
Africa/Nairobi|Kenya|Nairobi
Africa/Kampala|Ouganda|Kampala
Africa/Dar_es_Salaam|Tanzanie|Dar es Salaam,Zanzibar
Africa/Addis_Ababa|Éthiopie|Addis-Abeba
Africa/Djibouti|Djibouti|Djibouti
Africa/Khartoum|Soudan|Khartoum
Indian/Antananarivo|Madagascar|Antananarivo,Nosy Be
Indian/Comoro|Comores|Moroni
Indian/Mayotte|France, Mayotte|Mamoudzou
Indian/Reunion|France, La Réunion|Saint-Denis,Saint-Pierre
Indian/Mauritius|Maurice|Port-Louis,Grand Baie
Indian/Mahe|Seychelles|Victoria
Indian/Maldives|Maldives|Malé
Asia/Dubai|Émirats arabes unis|Dubaï,Abou Dabi
Asia/Qatar|Qatar|Doha
Asia/Bahrain|Bahreïn|Manama
Asia/Kuwait|Koweït|Koweït
Asia/Riyadh|Arabie saoudite|Riyad,Djeddah
Asia/Muscat|Oman|Mascate
Asia/Beirut|Liban|Beyrouth
Asia/Jerusalem|Israël|Tel Aviv,Jérusalem
Asia/Hebron|Palestine|Hébron,Ramallah
Asia/Gaza|Palestine|Gaza
Asia/Amman|Jordanie|Amman
Asia/Damascus|Syrie|Damas
Asia/Baghdad|Irak|Bagdad,Erbil
Asia/Tehran|Iran|Téhéran
Asia/Kabul|Afghanistan|Kaboul
Asia/Karachi|Pakistan|Karachi,Islamabad,Lahore
Asia/Tashkent|Ouzbékistan|Tachkent,Samarcande
Asia/Almaty|Kazakhstan|Almaty,Astana
Asia/Bishkek|Kirghizistan|Bichkek
Asia/Calcutta|Inde|Delhi,Mumbai,Goa,Bangalore,Calcutta,Chennai,Pondichéry
Asia/Colombo|Sri Lanka|Colombo
Asia/Katmandu|Népal|Katmandou
Asia/Thimphu|Bhoutan|Thimphou
Asia/Dacca|Bangladesh|Dacca
Asia/Rangoon|Birmanie|Rangoun
Asia/Bangkok|Thaïlande|Bangkok,Chiang Mai,Phuket,Koh Samui,Koh Phangan,Pattaya
Asia/Saigon|Vietnam|Hô Chi Minh-Ville,Hanoï,Da Nang
Asia/Phnom_Penh|Cambodge|Phnom Penh,Siem Reap
Asia/Vientiane|Laos|Vientiane,Luang Prabang
Asia/Jakarta|Indonésie|Jakarta,Yogyakarta
Asia/Makassar|Indonésie|Bali,Lombok,Denpasar,Canggu,Ubud
Asia/Jayapura|Indonésie|Jayapura
Asia/Singapore|Singapour|Singapour
Asia/Kuala_Lumpur|Malaisie|Kuala Lumpur,Penang
Asia/Manila|Philippines|Manille,Cebu
Asia/Hong_Kong|Hong Kong|Hong Kong
Asia/Macau|Macao|Macao
Asia/Shanghai|Chine|Shanghai,Pékin,Shenzhen,Canton
Asia/Taipei|Taïwan|Taipei
Asia/Seoul|Corée du Sud|Séoul
Asia/Tokyo|Japon|Tokyo,Osaka,Kyoto
Asia/Ulaanbaatar|Mongolie|Oulan-Bator
Australia/Perth|Australie|Perth
Australia/Eucla|Australie|Eucla
Australia/Darwin|Australie|Darwin
Australia/Adelaide|Australie|Adélaïde
Australia/Brisbane|Australie|Brisbane,Gold Coast,Cairns
Australia/Sydney|Australie|Sydney,Melbourne,Canberra
Australia/Hobart|Australie|Hobart
Australia/Lord_Howe|Australie|Lord Howe
Pacific/Auckland|Nouvelle-Zélande|Auckland,Wellington,Christchurch
Pacific/Chatham|Nouvelle-Zélande|Îles Chatham
Pacific/Noumea|France, Nouvelle-Calédonie|Nouméa
Pacific/Wallis|France, Wallis-et-Futuna|Wallis
Pacific/Tahiti|France, Polynésie|Tahiti,Papeete,Bora-Bora,Moorea
Pacific/Marquesas|France, Polynésie|Marquises
Pacific/Gambier|France, Polynésie|Gambier
Pacific/Fiji|Fidji|Suva
Pacific/Efate|Vanuatu|Port-Vila
Pacific/Port_Moresby|Papouasie-Nouvelle-Guinée|Port Moresby
Pacific/Guam|Guam|Guam
Pacific/Apia|Samoa|Apia
Pacific/Tongatapu|Tonga|Nuku’alofa
Pacific/Kiritimati|Kiribati|Kiritimati
Pacific/Pago_Pago|Samoa américaines|Pago Pago
Pacific/Honolulu|États-Unis, Hawaï|Honolulu
America/Anchorage|États-Unis, Alaska|Anchorage
America/Los_Angeles|États-Unis|Los Angeles,San Francisco,Seattle,Las Vegas,San Diego,Portland
America/Denver|États-Unis|Denver,Salt Lake City
America/Phoenix|États-Unis|Phoenix
America/Chicago|États-Unis|Chicago,Houston,Dallas,Austin,La Nouvelle-Orléans,Nashville
America/New_York|États-Unis|New York,Miami,Washington,Boston,Atlanta,Orlando,Philadelphie
America/Toronto|Canada|Montréal,Québec,Ottawa,Toronto
America/Halifax|Canada|Halifax,Moncton
America/St_Johns|Canada|Saint-Jean de Terre-Neuve
America/Winnipeg|Canada|Winnipeg
America/Regina|Canada|Regina
America/Edmonton|Canada|Calgary,Edmonton
America/Vancouver|Canada|Vancouver,Victoria
America/Whitehorse|Canada|Whitehorse
America/Miquelon|France|Saint-Pierre-et-Miquelon
America/Mexico_City|Mexique|Mexico,Guadalajara
America/Cancun|Mexique|Cancún,Playa del Carmen,Tulum
America/Tijuana|Mexique|Tijuana
America/Mazatlan|Mexique|Mazatlán
America/Guatemala|Guatemala|Guatemala
America/El_Salvador|Salvador|San Salvador
America/Tegucigalpa|Honduras|Tegucigalpa
America/Managua|Nicaragua|Managua
America/Costa_Rica|Costa Rica|San José
America/Panama|Panama|Panama
America/Havana|Cuba|La Havane
America/Jamaica|Jamaïque|Kingston
America/Port-au-Prince|Haïti|Port-au-Prince
America/Santo_Domingo|République dominicaine|Saint-Domingue,Punta Cana
America/Puerto_Rico|Porto Rico|San Juan
America/Guadeloupe|France, Guadeloupe|Pointe-à-Pitre,Basse-Terre
America/Martinique|France, Martinique|Fort-de-France
America/Marigot|France|Saint-Martin
America/St_Barthelemy|France|Saint-Barthélemy
America/Cayenne|France, Guyane|Cayenne,Kourou
America/Barbados|Barbade|Bridgetown
America/Curacao|Curaçao|Willemstad
America/Bogota|Colombie|Bogota,Medellín,Carthagène
America/Caracas|Venezuela|Caracas
America/Guayaquil|Équateur|Quito,Guayaquil
Pacific/Galapagos|Équateur|Galápagos
America/Lima|Pérou|Lima,Cuzco
America/La_Paz|Bolivie|La Paz
America/Santiago|Chili|Santiago,Valparaíso
America/Punta_Arenas|Chili|Punta Arenas
Pacific/Easter|Chili|Île de Pâques
America/Asuncion|Paraguay|Asunción
America/Buenos_Aires|Argentine|Buenos Aires,Mendoza
America/Montevideo|Uruguay|Montevideo
America/Sao_Paulo|Brésil|São Paulo,Rio de Janeiro,Florianópolis,Brasilia
America/Bahia|Brésil|Salvador de Bahia
America/Fortaleza|Brésil|Fortaleza
America/Recife|Brésil|Recife
America/Manaus|Brésil|Manaus
America/Noronha|Brésil|Fernando de Noronha
America/Godthab|Groenland|Nuuk`;
export const VILLES = LISTE.split("\n").flatMap((l) => { const [fuseau, pays, villes] = l.split("|"); return villes.split(",").map((ville, k) => ({ ville, pays, fuseau, tete: k === 0, cle: ` ${normaliser(ville)} ${normaliser(pays)}` })); });

// Deux noms pour le même fuseau (Asia/Calcutta et Asia/Kolkata) : le système dit que c'est le même, quand il le sait.
const canon = (z) => { try { return new Intl.DateTimeFormat("en", { timeZone: z }).resolvedOptions().timeZone; } catch { return z; } }, noms = new Map(); let parCanon = null;
export function nomFuseau(z) {
  const x = nomSur(z); if (noms.has(x)) return noms.get(x); let v = VILLES.find((y) => y.fuseau === x);
  if (!v) { parCanon ||= new Map(VILLES.filter((y) => y.tete).map((y) => [canon(y.fuseau), y])); v = parCanon.get(canon(x)); }
  const nom = v ? v.ville : x.split("/").pop().replace(/_/g, " "); noms.set(x, nom); return nom;
}
// « l'heure de Dubaï », « d'Abidjan », « du Caire ».
const MUET = /^(?:Halifax|Helsinki|Honolulu|Harare|Hobart|Hébron|Hanoï)$/;
export const deVille = (n) => (/^Le /.test(n) ? "du " + n.slice(3) : /^Île /.test(n) ? "de l’" + n : /^Îles /.test(n) ? "des " + n : /^Les /.test(n) ? "des " + n.slice(4) : /^[AEIOUYÀÂÉÈÊÎÔÛ]/i.test(n) && !/^(?:Ya|Yo)/.test(n) || MUET.test(n) ? "d’" + n : "de " + n);

// Chercher : chaque mot doit commencer un mot de la ville ou du pays. D'abord les villes qui commencent ainsi, puis les pays.
export function chercherVille(texte, max = 60) {
  const q = normaliser(texte), mots = q.split(" ").filter(Boolean); if (!mots.length) return [];
  const rang = (v) => (normaliser(v.ville).startsWith(q) ? 0 : 1);
  return VILLES.filter((v) => mots.every((m) => v.cle.includes(" " + m))).sort((a, b) => rang(a) - rang(b)).slice(0, max);
}
export const villesRangees = () => [...VILLES].sort((a, b) => a.ville.localeCompare(b.ville, "fr"));
