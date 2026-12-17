// The world: the real map of the game, 8 x 8 km, made in editor.html.
// See docs/map-format.md (format 3). Its ground is in regions/.
Game.defineMap("world", {
  "version": 3,
  "name": "world",
  "size": 8192,
  "cell": 4,
  "region": 1024,
  "step": 0.05,
  "spawn": {
    "x": 650.7,
    "z": -502.1,
    "yaw": 0
  },
  "regions": [
    "0_0",
    "0_1",
    "0_2",
    "0_3",
    "0_4",
    "0_5",
    "0_6",
    "0_7",
    "1_0",
    "1_1",
    "1_2",
    "1_3",
    "1_4",
    "1_5",
    "1_6",
    "1_7",
    "2_0",
    "2_1",
    "2_7",
    "3_0",
    "3_1",
    "3_7",
    "4_0",
    "4_1",
    "4_3",
    "4_7",
    "5_0",
    "5_1",
    "5_7",
    "6_0",
    "6_1",
    "6_7",
    "7_0",
    "7_1",
    "7_2",
    "7_3",
    "7_4",
    "7_5",
    "7_6",
    "7_7"
  ],
  "paths": [
    {
      "id": "r1",
      "kind": "track",
      "width": 2.6,
      "points": [
        [
          0,
          0
        ],
        [
          180,
          -150
        ],
        [
          380,
          -330
        ],
        [
          540,
          -470
        ],
        [
          610,
          -508
        ],
        [
          662,
          -512
        ],
        [
          720,
          -508
        ],
        [
          800,
          -470
        ]
      ]
    }
  ],
  "waters": [],
  "objects": [
    {
      "id": "o1",
      "type": "well",
      "x": 662,
      "z": -499,
      "rotY": 0.4,
      "scale": 1,
      "seed": 9174265,
      "params": {}
    },
    {
      "id": "o2",
      "type": "house",
      "x": 640,
      "z": -488,
      "rotY": 2,
      "scale": 1,
      "seed": 614732574,
      "params": {
        "w": 6,
        "d": 5,
        "wallH": 3,
        "roofH": 2.4,
        "roof": "shingles",
        "lit": true
      }
    },
    {
      "id": "o3",
      "type": "house",
      "x": 683,
      "z": -487,
      "rotY": -2.1,
      "scale": 1,
      "seed": 62754637,
      "params": {
        "w": 5.6,
        "d": 4.8,
        "wallH": 2.9,
        "roofH": 2.3,
        "roof": "thatch",
        "lit": true
      }
    },
    {
      "id": "o4",
      "type": "house",
      "x": 661,
      "z": -482,
      "rotY": 3.1,
      "scale": 1,
      "seed": 853806347,
      "params": {
        "w": 5.2,
        "d": 4.4,
        "wallH": 2.7,
        "roofH": 2.1,
        "roof": "thatch",
        "lit": false
      }
    },
    {
      "id": "o5",
      "type": "house",
      "x": 633,
      "z": -523,
      "rotY": 0.6,
      "scale": 1,
      "seed": 845237207,
      "params": {
        "w": 6.6,
        "d": 5.2,
        "wallH": 3.1,
        "roofH": 2.6,
        "roof": "thatch",
        "lit": true
      }
    },
    {
      "id": "o6",
      "type": "hovel",
      "x": 690,
      "z": -523,
      "rotY": -0.5,
      "scale": 1,
      "seed": 794585951,
      "params": {
        "w": 4.6,
        "d": 3.8,
        "lit": true
      }
    },
    {
      "id": "o7",
      "type": "hovel",
      "x": 620,
      "z": -497,
      "rotY": 2.4,
      "scale": 1,
      "seed": 831018601,
      "params": {
        "w": 4.6,
        "d": 3.8,
        "lit": true
      }
    },
    {
      "id": "o8",
      "type": "barn",
      "x": 661,
      "z": -530,
      "rotY": 0.1,
      "scale": 1,
      "seed": 185198601,
      "params": {}
    },
    {
      "id": "o9",
      "type": "haystack",
      "x": 675,
      "z": -536,
      "rotY": 0.3,
      "scale": 1,
      "seed": 935315060,
      "params": {}
    },
    {
      "id": "o10",
      "type": "cart",
      "x": 649,
      "z": -531,
      "rotY": -0.8,
      "scale": 1,
      "seed": 156373858,
      "params": {}
    },
    {
      "id": "o11",
      "type": "firewood",
      "x": 626,
      "z": -516,
      "rotY": 1.2,
      "scale": 1,
      "seed": 381329844,
      "params": {}
    },
    {
      "id": "o12",
      "type": "barrel",
      "x": 646,
      "z": -482,
      "rotY": 0.3,
      "scale": 1,
      "seed": 226547586,
      "params": {}
    },
    {
      "id": "o13",
      "type": "barrel",
      "x": 647.2,
      "z": -482.6,
      "rotY": 2.1,
      "scale": 1,
      "seed": 388869066,
      "params": {}
    },
    {
      "id": "o14",
      "type": "crate",
      "x": 645,
      "z": -481,
      "rotY": 0.5,
      "scale": 1,
      "seed": 77605601,
      "params": {}
    },
    {
      "id": "o15",
      "type": "barrel",
      "x": 688,
      "z": -481,
      "rotY": 1,
      "scale": 1,
      "seed": 861475714,
      "params": {}
    },
    {
      "id": "o16",
      "type": "crate",
      "x": 696,
      "z": -520,
      "rotY": 0.2,
      "scale": 1,
      "seed": 803426303,
      "params": {}
    },
    {
      "id": "o17",
      "type": "fence",
      "x": 699,
      "z": -529,
      "rotY": 1.6,
      "scale": 1,
      "seed": 764372956,
      "params": {
        "length": 9
      }
    },
    {
      "id": "o18",
      "type": "fence",
      "x": 694.5,
      "z": -533.5,
      "rotY": 0,
      "scale": 1,
      "seed": 141418229,
      "params": {
        "length": 9
      }
    },
    {
      "id": "o19",
      "type": "signpost",
      "x": 606,
      "z": -503,
      "rotY": -1.1,
      "scale": 1,
      "seed": 535177980,
      "params": {}
    },
    {
      "id": "o20",
      "type": "stump",
      "x": 614,
      "z": -484,
      "rotY": 0,
      "scale": 1,
      "seed": 242155989,
      "params": {}
    },
    {
      "id": "o21",
      "type": "broadleaf",
      "x": 700,
      "z": -478,
      "rotY": 0.7,
      "scale": 1,
      "seed": 932838632,
      "params": {}
    },
    {
      "id": "o22",
      "type": "alder",
      "x": 612,
      "z": -528,
      "rotY": 0,
      "scale": 1,
      "seed": 905666439,
      "params": {}
    },
    {
      "id": "o23",
      "type": "bush",
      "x": 703,
      "z": -497,
      "rotY": 0,
      "scale": 1,
      "seed": 102578007,
      "params": {
        "r": 0.8
      }
    },
    {
      "id": "o24",
      "type": "bush",
      "x": 625,
      "z": -478,
      "rotY": 0,
      "scale": 1,
      "seed": 938895421,
      "params": {
        "r": 0.8
      }
    },
    {
      "id": "o25",
      "type": "field",
      "x": 728,
      "z": -535,
      "rotY": 0.4,
      "scale": 1,
      "seed": 15216673,
      "params": {}
    }
  ],
  "people": [
    {
      "id": "p1",
      "x": 652,
      "z": -505,
      "rotY": 0,
      "name": "Wat"
    },
    {
      "id": "p2",
      "x": 676,
      "z": -526,
      "rotY": 0,
      "name": "Hob"
    }
  ],
  "mixes": [
    {
      "pine": 1
    },
    {
      "alder": 0.1,
      "broadleaf": 0.3,
      "pine": 0.6
    }
  ]
});
