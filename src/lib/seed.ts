import type {Card,Deck,Collection,InventoryItem,Shop} from './types.js';
/** Curated TCGdex snapshot; see data/provenance.json. Prices and stock are fictional. */
export const snapshotDate='2026-10-26';
export const cards:Card[]=[
  {
    "id": "sv06-128",
    "name": "Dreepy",
    "setCode": "TWM",
    "number": "128",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv06/128/low.webp",
    "copyKey": "dreepy",
    "equivKey": null,
    "basic": true,
    "regulation": "H"
  },
  {
    "id": "sv06-129",
    "name": "Drakloak",
    "setCode": "TWM",
    "number": "129",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv06/129/low.webp",
    "copyKey": "drakloak",
    "equivKey": null,
    "regulation": "H"
  },
  {
    "id": "sv06-130",
    "name": "Dragapult ex",
    "setCode": "TWM",
    "number": "130",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv06/130/low.webp",
    "copyKey": "dragapult ex",
    "equivKey": null,
    "regulation": "H"
  },
  {
    "id": "sv03-125",
    "name": "Charizard ex",
    "setCode": "OBF",
    "number": "125",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv03/125/low.webp",
    "copyKey": "charizard ex",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv03-026",
    "name": "Charmander",
    "setCode": "OBF",
    "number": "026",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv03/026/low.webp",
    "copyKey": "charmander",
    "equivKey": null,
    "basic": true,
    "regulation": "G"
  },
  {
    "id": "sv03-027",
    "name": "Charmeleon",
    "setCode": "OBF",
    "number": "027",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv03/027/low.webp",
    "copyKey": "charmeleon",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv03-164",
    "name": "Pidgeot ex",
    "setCode": "OBF",
    "number": "164",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv03/164/low.webp",
    "copyKey": "pidgeot ex",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv02-185",
    "name": "Iono",
    "setCode": "PAL",
    "number": "185",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv02/185/low.webp",
    "copyKey": "iono",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv02-172",
    "name": "Boss's Orders",
    "setCode": "PAL",
    "number": "172",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv02/172/low.webp",
    "copyKey": "boss's orders",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv01-196",
    "name": "Ultra Ball",
    "setCode": "SVI",
    "number": "196",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv01/196/low.webp",
    "copyKey": "ultra ball",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv01-181",
    "name": "Nest Ball",
    "setCode": "SVI",
    "number": "181",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv01/181/low.webp",
    "copyKey": "nest ball",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv01-191",
    "name": "Rare Candy",
    "setCode": "SVI",
    "number": "191",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv01/191/low.webp",
    "copyKey": "rare candy",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv02-188",
    "name": "Super Rod",
    "setCode": "PAL",
    "number": "188",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv02/188/low.webp",
    "copyKey": "super rod",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv04-163",
    "name": "Earthen Vessel",
    "setCode": "PAR",
    "number": "163",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv04/163/low.webp",
    "copyKey": "earthen vessel",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv04-160",
    "name": "Counter Catcher",
    "setCode": "PAR",
    "number": "160",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv04/160/low.webp",
    "copyKey": "counter catcher",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv05-144",
    "name": "Buddy-Buddy Poffin",
    "setCode": "TEF",
    "number": "144",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv05/144/low.webp",
    "copyKey": "buddy-buddy poffin",
    "equivKey": null,
    "regulation": "H"
  },
  {
    "id": "sv05-157",
    "name": "Prime Catcher",
    "setCode": "TEF",
    "number": "157",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv05/157/low.webp",
    "copyKey": "prime catcher",
    "equivKey": null,
    "aceSpec": true,
    "regulation": "H"
  },
  {
    "id": "sv06-153",
    "name": "Jamming Tower",
    "setCode": "TWM",
    "number": "153",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv06/153/low.webp",
    "copyKey": "jamming tower",
    "equivKey": null,
    "regulation": "H"
  },
  {
    "id": "sv06-162",
    "name": "Scoop Up Cyclone",
    "setCode": "TWM",
    "number": "162",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv06/162/low.webp",
    "copyKey": "scoop up cyclone",
    "equivKey": null,
    "aceSpec": true,
    "regulation": "H"
  },
  {
    "id": "sv01-198",
    "name": "Youngster",
    "setCode": "SVI",
    "number": "198",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv01/198/low.webp",
    "copyKey": "youngster",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv01-190",
    "name": "Professor's Research",
    "setCode": "SVI",
    "number": "190",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv01/190/low.webp",
    "copyKey": "professor's research",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv01-189",
    "name": "Professor's Research",
    "setCode": "SVI",
    "number": "189",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv01/189/low.webp",
    "copyKey": "professor's research",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv01-193",
    "name": "Rocky Helmet",
    "setCode": "SVI",
    "number": "193",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv01/193/low.webp",
    "copyKey": "rocky helmet",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv01-194",
    "name": "Switch",
    "setCode": "SVI",
    "number": "194",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv01/194/low.webp",
    "copyKey": "switch",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv01-195",
    "name": "Team Star Grunt",
    "setCode": "SVI",
    "number": "195",
    "category": "Trainer",
    "image": "https://assets.tcgdex.net/en/sv/sv01/195/low.webp",
    "copyKey": "team star grunt",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sve-004",
    "name": "Lightning Energy",
    "setCode": "SVE",
    "number": "004",
    "category": "Energy",
    "image": "",
    "copyKey": "lightning energy",
    "equivKey": "basic-lightning",
    "basicEnergy": true
  },
  {
    "id": "sve-005",
    "name": "Psychic Energy",
    "setCode": "SVE",
    "number": "005",
    "category": "Energy",
    "image": "",
    "copyKey": "psychic energy",
    "equivKey": "basic-psychic",
    "basicEnergy": true
  },
  {
    "id": "sve-002",
    "name": "Fire Energy",
    "setCode": "SVE",
    "number": "002",
    "category": "Energy",
    "image": "",
    "copyKey": "fire energy",
    "equivKey": "basic-fire",
    "basicEnergy": true
  },
  {
    "id": "sve-003",
    "name": "Water Energy",
    "setCode": "SVE",
    "number": "003",
    "category": "Energy",
    "image": "",
    "copyKey": "water energy",
    "equivKey": "basic-water",
    "basicEnergy": true
  },
  {
    "id": "sve-013",
    "name": "Psychic Energy",
    "setCode": "SVE",
    "number": "013",
    "category": "Energy",
    "image": "",
    "copyKey": "psychic energy",
    "equivKey": "basic-psychic",
    "basicEnergy": true
  },
  {
    "id": "sv02-060",
    "name": "Baxcalibur",
    "setCode": "PAL",
    "number": "060",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv02/060/low.webp",
    "copyKey": "baxcalibur",
    "equivKey": null,
    "regulation": "G"
  },
  {
    "id": "sv02-061",
    "name": "Chien-Pao ex",
    "setCode": "PAL",
    "number": "061",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv02/061/low.webp",
    "copyKey": "chien-pao ex",
    "equivKey": null,
    "basic": true,
    "regulation": "G"
  },
  {
    "id": "sv02-057",
    "name": "Frigibax",
    "setCode": "PAL",
    "number": "057",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv02/057/low.webp",
    "copyKey": "frigibax",
    "equivKey": null,
    "basic": true,
    "regulation": "G"
  },
  {
    "id": "sv02-059",
    "name": "Arctibax",
    "setCode": "PAL",
    "number": "059",
    "category": "Pokemon",
    "image": "https://assets.tcgdex.net/en/sv/sv02/059/low.webp",
    "copyKey": "arctibax",
    "equivKey": null,
    "regulation": "G"
  }
];
export const starterDecks:Deck[]=[
  {
    "id": "dragapult-ex",
    "name": "Dragapult ex",
    "description": "An example 60-card evolution deck. Build your board, then complete the missing singles.",
    "lines": [
      {
        "cardId": "sv06-128",
        "quantity": 4
      },
      {
        "cardId": "sv06-129",
        "quantity": 4
      },
      {
        "cardId": "sv06-130",
        "quantity": 3
      },
      {
        "cardId": "sv02-185",
        "quantity": 4
      },
      {
        "cardId": "sv02-172",
        "quantity": 3
      },
      {
        "cardId": "sv01-196",
        "quantity": 4
      },
      {
        "cardId": "sv01-181",
        "quantity": 4
      },
      {
        "cardId": "sv01-191",
        "quantity": 4
      },
      {
        "cardId": "sv02-188",
        "quantity": 2
      },
      {
        "cardId": "sv04-163",
        "quantity": 3
      },
      {
        "cardId": "sv05-144",
        "quantity": 4
      },
      {
        "cardId": "sv06-153",
        "quantity": 2
      },
      {
        "cardId": "sv05-157",
        "quantity": 1
      },
      {
        "cardId": "sv01-194",
        "quantity": 2
      },
      {
        "cardId": "sv01-190",
        "quantity": 3
      },
      {
        "cardId": "sve-002",
        "quantity": 7
      },
      {
        "cardId": "sve-005",
        "quantity": 6
      }
    ],
    "tags": [
      "Dragon",
      "Evolution",
      "Example deck"
    ],
    "color": "#8548ae",
    "unresolved": []
  },
  {
    "id": "charizard-ex",
    "name": "Charizard ex",
    "description": "A casual Fire evolution example with Rare Candy and familiar Trainer support.",
    "lines": [
      {
        "cardId": "sv03-026",
        "quantity": 4
      },
      {
        "cardId": "sv03-027",
        "quantity": 4
      },
      {
        "cardId": "sv03-125",
        "quantity": 3
      },
      {
        "cardId": "sv02-185",
        "quantity": 4
      },
      {
        "cardId": "sv02-172",
        "quantity": 3
      },
      {
        "cardId": "sv01-196",
        "quantity": 4
      },
      {
        "cardId": "sv01-181",
        "quantity": 4
      },
      {
        "cardId": "sv01-191",
        "quantity": 4
      },
      {
        "cardId": "sv02-188",
        "quantity": 2
      },
      {
        "cardId": "sv04-163",
        "quantity": 3
      },
      {
        "cardId": "sv05-144",
        "quantity": 4
      },
      {
        "cardId": "sv06-153",
        "quantity": 2
      },
      {
        "cardId": "sv05-157",
        "quantity": 1
      },
      {
        "cardId": "sv01-194",
        "quantity": 2
      },
      {
        "cardId": "sv01-190",
        "quantity": 3
      },
      {
        "cardId": "sve-002",
        "quantity": 13
      }
    ],
    "tags": [
      "Fire",
      "Evolution",
      "Example deck"
    ],
    "color": "#cb6c35",
    "unresolved": []
  },
  {
    "id": "chien-pao-ex",
    "name": "Chien-Pao ex",
    "description": "An example Water deck pairing Chien-Pao ex with the Baxcalibur evolution line.",
    "lines": [
      {
        "cardId": "sv02-057",
        "quantity": 4
      },
      {
        "cardId": "sv02-059",
        "quantity": 2
      },
      {
        "cardId": "sv02-060",
        "quantity": 3
      },
      {
        "cardId": "sv02-061",
        "quantity": 2
      },
      {
        "cardId": "sv02-185",
        "quantity": 4
      },
      {
        "cardId": "sv02-172",
        "quantity": 3
      },
      {
        "cardId": "sv01-196",
        "quantity": 4
      },
      {
        "cardId": "sv01-181",
        "quantity": 4
      },
      {
        "cardId": "sv01-191",
        "quantity": 4
      },
      {
        "cardId": "sv02-188",
        "quantity": 2
      },
      {
        "cardId": "sv04-163",
        "quantity": 3
      },
      {
        "cardId": "sv05-144",
        "quantity": 4
      },
      {
        "cardId": "sv06-153",
        "quantity": 2
      },
      {
        "cardId": "sv05-157",
        "quantity": 1
      },
      {
        "cardId": "sv01-194",
        "quantity": 2
      },
      {
        "cardId": "sv01-190",
        "quantity": 3
      },
      {
        "cardId": "sve-003",
        "quantity": 13
      }
    ],
    "tags": [
      "Water",
      "Evolution",
      "Example deck"
    ],
    "color": "#3985a1",
    "unresolved": []
  }
];
export const starterCollection:Collection={
  "sv06-128": 4,
  "sv06-129": 3,
  "sv06-130": 2,
  "sv02-185": 2,
  "sv02-172": 1,
  "sv01-196": 1,
  "sv01-181": 3,
  "sv01-191": 2,
  "sv02-188": 2,
  "sv04-163": 2,
  "sv05-144": 3,
  "sv06-153": 1,
  "sv01-194": 2,
  "sv01-190": 2,
  "sve-002": 6,
  "sve-005": 6
};
export const starterInventory:InventoryItem[]=[
  {
    "sku": "sv06-128-nm",
    "cardId": "sv06-128",
    "quantity": 12,
    "priceCents": 150,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv06-129-nm",
    "cardId": "sv06-129",
    "quantity": 12,
    "priceCents": 235,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv06-130-nm",
    "cardId": "sv06-130",
    "quantity": 12,
    "priceCents": 320,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv03-125-nm",
    "cardId": "sv03-125",
    "quantity": 12,
    "priceCents": 405,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv03-026-nm",
    "cardId": "sv03-026",
    "quantity": 12,
    "priceCents": 490,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv03-027-nm",
    "cardId": "sv03-027",
    "quantity": 12,
    "priceCents": 575,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv03-164-nm",
    "cardId": "sv03-164",
    "quantity": 12,
    "priceCents": 150,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv02-185-nm",
    "cardId": "sv02-185",
    "quantity": 12,
    "priceCents": 175,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv02-172-nm",
    "cardId": "sv02-172",
    "quantity": 12,
    "priceCents": 35,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv01-196-nm",
    "cardId": "sv01-196",
    "quantity": 1,
    "priceCents": 55,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv01-181-nm",
    "cardId": "sv01-181",
    "quantity": 12,
    "priceCents": 75,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv01-191-nm",
    "cardId": "sv01-191",
    "quantity": 12,
    "priceCents": 95,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv02-188-nm",
    "cardId": "sv02-188",
    "quantity": 12,
    "priceCents": 115,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv04-163-nm",
    "cardId": "sv04-163",
    "quantity": 12,
    "priceCents": 135,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv04-160-nm",
    "cardId": "sv04-160",
    "quantity": 12,
    "priceCents": 155,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv05-144-nm",
    "cardId": "sv05-144",
    "quantity": 12,
    "priceCents": 175,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv05-157-nm",
    "cardId": "sv05-157",
    "quantity": 0,
    "priceCents": 1800,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv06-153-nm",
    "cardId": "sv06-153",
    "quantity": 12,
    "priceCents": 55,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv06-162-nm",
    "cardId": "sv06-162",
    "quantity": 12,
    "priceCents": 1800,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv01-198-nm",
    "cardId": "sv01-198",
    "quantity": 12,
    "priceCents": 95,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv01-190-nm",
    "cardId": "sv01-190",
    "quantity": 12,
    "priceCents": 115,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv01-189-nm",
    "cardId": "sv01-189",
    "quantity": 12,
    "priceCents": 135,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv01-193-nm",
    "cardId": "sv01-193",
    "quantity": 12,
    "priceCents": 155,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv01-194-nm",
    "cardId": "sv01-194",
    "quantity": 12,
    "priceCents": 175,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv01-195-nm",
    "cardId": "sv01-195",
    "quantity": 12,
    "priceCents": 35,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sve-004-nm",
    "cardId": "sve-004",
    "quantity": 12,
    "priceCents": 15,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sve-005-nm",
    "cardId": "sve-005",
    "quantity": 12,
    "priceCents": 15,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sve-002-nm",
    "cardId": "sve-002",
    "quantity": 12,
    "priceCents": 15,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sve-003-nm",
    "cardId": "sve-003",
    "quantity": 12,
    "priceCents": 15,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sve-013-nm",
    "cardId": "sve-013",
    "quantity": 12,
    "priceCents": 15,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv02-060-nm",
    "cardId": "sv02-060",
    "quantity": 12,
    "priceCents": 150,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv02-061-nm",
    "cardId": "sv02-061",
    "quantity": 12,
    "priceCents": 235,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv02-057-nm",
    "cardId": "sv02-057",
    "quantity": 12,
    "priceCents": 320,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv02-059-nm",
    "cardId": "sv02-059",
    "quantity": 12,
    "priceCents": 405,
    "condition": "NM",
    "language": "EN"
  },
  {
    "sku": "sv01-196-lp",
    "cardId": "sv01-196",
    "quantity": 1,
    "priceCents": 40,
    "condition": "LP",
    "language": "EN"
  }
];
export const demoShop:Shop={...{
  "id": "demo",
  "name": "Evergreen Card Shop",
  "accent": "#d8f09b",
  "domain": null,
  "checkoutMode": "pull",
  "sandbox": true,
  "revision": 1,
  "updatedAt": "2026-10-26T00:00:00.000Z",
  "expiresAt": "2099-01-01T00:00:00.000Z"
},inventory:starterInventory};
