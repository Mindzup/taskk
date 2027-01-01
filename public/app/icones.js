// Les icônes de l'app, celle d'office d'abord. Fichier écrit par `npm run version` d'après marque.json : ne pas le modifier à la main.
export const ICONES = [
  {
    "id": "rond-coche",
    "nom": "Rond coché",
    "i180": "/icone-rond-coche-180-c6260496.png",
    "i512": "/icone-rond-coche-512-ac11bc3f.png",
    "manifeste": "/manifeste-rond-coche-d19736d9.webmanifest"
  },
  {
    "id": "blanc-liste",
    "nom": "Liste, fond clair",
    "i180": "/icone-blanc-liste-180-4bcd61ef.png",
    "i512": "/icone-blanc-liste-512-90bb7a27.png",
    "manifeste": "/manifeste-blanc-liste-11361ed5.webmanifest"
  },
  {
    "id": "blanc-rond",
    "nom": "Coche, fond clair",
    "i180": "/icone-blanc-rond-180-d0c4a444.png",
    "i512": "/icone-blanc-rond-512-ba0dd949.png",
    "manifeste": "/manifeste-blanc-rond-c8723527.webmanifest"
  },
  {
    "id": "noir-rond",
    "nom": "Coche, fond noir",
    "i180": "/icone-noir-rond-180-6d5eec30.png",
    "i512": "/icone-noir-rond-512-e6300cf2.png",
    "manifeste": "/manifeste-noir-rond-9a739277.webmanifest"
  },
  {
    "id": "noir-liste",
    "nom": "Liste, fond noir",
    "i180": "/icone-noir-liste-180-abc8f48e.png",
    "i512": "/icone-noir-liste-512-b4366e27.png",
    "manifeste": "/manifeste-noir-liste-aa401b2d.webmanifest"
  }
];
export const iconeValide = (v) => ICONES.some((i) => i.id === v);
