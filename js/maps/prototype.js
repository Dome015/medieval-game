// The prototype map as editable data (see docs/map-format.md).
// Generated once from the v4 hand-placed layout; from here on it is
// authored data — edit it with editor.html and save over this file
// (editor exports the same JSON; wrap it as below to bundle it).
Game.maps = Game.maps || {};
Game.maps.prototype = {
 "version": 1,
 "name": "The Road to the Village",
 "spawn": {
  "x": 4.45,
  "z": 40,
  "yaw": 0
 },
 "slowAreas": [
  { "x": 17, "z": 4, "radius": 5.5, "factor": 0.55, "label": "pond (wading)" }
 ],
 "paths": [
  {
   "width": 2.2,
   "points": [
    [
     3.39,
     9
    ],
    [
     8,
     7.5
    ],
    [
     11.2,
     5.2
    ]
   ]
  },
  {
   "width": 2.4,
   "points": [
    [
     2,
     -24
    ],
    [
     7.5,
     -22
    ],
    [
     11.5,
     -20.5
    ]
   ]
  },
  {
   "width": 2.2,
   "points": [
    [
     -1,
     -34.5
    ],
    [
     -3.2,
     -32.8
    ],
    [
     -8.2,
     -31.8
    ],
    [
     -12.2,
     -33.4
    ],
    [
     -13.4,
     -36.5
    ],
    [
     -14.1,
     -38.4
    ]
   ]
  },
  {
   "width": 2,
   "points": [
    [
     2.74,
     2
    ],
    [
     -7,
     2.6
    ],
    [
     -15,
     2
    ],
    [
     -21.5,
     2
    ]
   ]
  },
  {
   "width": 1.8,
   "points": [
    [
     4.3,
     24
    ],
    [
     -7,
     24.5
    ],
    [
     -16,
     24
    ]
   ]
  }
 ],
 "objects": [
  {
   "id": "house-1",
   "type": "house",
   "x": -10.5,
   "z": -25,
   "rotY": 0.55,
   "scale": 1,
   "seed": 459442034,
   "params": {
    "w": 6,
    "d": 5,
    "wallH": 3,
    "roofH": 2.4,
    "roof": "thatch",
    "lit": true
   }
  },
  {
   "id": "house-2",
   "type": "house",
   "x": 7.5,
   "z": -31,
   "rotY": -0.45,
   "scale": 1,
   "seed": 685425767,
   "params": {
    "w": 5.4,
    "d": 4.6,
    "wallH": 2.8,
    "roofH": 2.2,
    "roof": "shingles",
    "lit": true
   }
  },
  {
   "id": "house-3",
   "type": "house",
   "x": -7,
   "z": -38.5,
   "rotY": 0.18,
   "scale": 1,
   "seed": 682527153,
   "params": {
    "w": 7,
    "d": 5.4,
    "wallH": 3.2,
    "roofH": 2.7,
    "roof": "thatch",
    "lit": false
   }
  },
  {
   "id": "house-4",
   "type": "house",
   "x": -13,
   "z": -13,
   "rotY": 0.95,
   "scale": 1,
   "seed": 837420486,
   "params": {
    "w": 5.2,
    "d": 4.4,
    "wallH": 2.7,
    "roofH": 2.1,
    "roof": "thatch",
    "lit": true
   }
  },
  {
   "id": "house-5",
   "type": "house",
   "x": 13.5,
   "z": -37,
   "rotY": -0.35,
   "scale": 1,
   "seed": 592577610,
   "params": {
    "w": 5.8,
    "d": 4.8,
    "wallH": 2.9,
    "roofH": 2.3,
    "roof": "shingles",
    "lit": true
   }
  },
  {
   "id": "chapel-6",
   "type": "chapel",
   "x": -16,
   "z": -43,
   "rotY": 0.4,
   "scale": 1,
   "seed": 590037939,
   "params": {}
  },
  {
   "id": "barn-7",
   "type": "barn",
   "x": 14.5,
   "z": -19.5,
   "rotY": -0.55,
   "scale": 1,
   "seed": 555637123,
   "params": {}
  },
  {
   "id": "stall-8",
   "type": "stall",
   "x": -5.2,
   "z": -27.5,
   "rotY": 0.85,
   "scale": 1,
   "seed": 178591114,
   "params": {}
  },
  {
   "id": "camp-9",
   "type": "camp",
   "x": -24,
   "z": 2,
   "rotY": 0.7,
   "scale": 1,
   "seed": 622892629,
   "params": {}
  },
  {
   "id": "tower-10",
   "type": "tower",
   "x": -31,
   "z": -27,
   "rotY": 0,
   "scale": 1,
   "seed": 566525761,
   "params": {}
  },
  {
   "id": "stones-11",
   "type": "stones",
   "x": -20,
   "z": 24,
   "rotY": 0,
   "scale": 1,
   "seed": 64650172,
   "params": {}
  },
  {
   "id": "dock-12",
   "type": "dock",
   "x": 13.9,
   "z": 5,
   "rotY": 0,
   "scale": 1,
   "seed": 493873505,
   "params": {}
  },
  {
   "id": "field-13",
   "type": "field",
   "x": 23,
   "z": 25,
   "rotY": -0.16,
   "scale": 1,
   "seed": 165688950,
   "params": {}
  },
  {
   "id": "well-14",
   "type": "well",
   "x": 3.6,
   "z": -26.5,
   "rotY": 0.4,
   "scale": 1,
   "seed": 678038115,
   "params": {}
  },
  {
   "id": "cart-15",
   "type": "cart",
   "x": 11.5,
   "z": -26,
   "rotY": -0.7,
   "scale": 1,
   "seed": 56523808,
   "params": {}
  },
  {
   "id": "barrel-16",
   "type": "barrel",
   "x": -6.2,
   "z": -21.8,
   "rotY": 0.344,
   "scale": 1,
   "seed": 483669334,
   "params": {}
  },
  {
   "id": "barrel-17",
   "type": "barrel",
   "x": -5.5,
   "z": -22.4,
   "rotY": 2.505,
   "scale": 1,
   "seed": 975286589,
   "params": {}
  },
  {
   "id": "barrel-18",
   "type": "barrel",
   "x": 4.6,
   "z": -35.2,
   "rotY": 0.245,
   "scale": 1,
   "seed": 155890754,
   "params": {}
  },
  {
   "id": "crate-19",
   "type": "crate",
   "x": -6.8,
   "z": -22.6,
   "rotY": 0.4,
   "scale": 1,
   "seed": 896691672,
   "params": {}
  },
  {
   "id": "crate-20",
   "type": "crate",
   "x": 5.3,
   "z": -34.6,
   "rotY": 0.9,
   "scale": 1,
   "seed": 235240255,
   "params": {}
  },
  {
   "id": "crate-21",
   "type": "crate",
   "x": -3.4,
   "z": -34.8,
   "rotY": 0.2,
   "scale": 1,
   "seed": 922856391,
   "params": {}
  },
  {
   "id": "firewood-22",
   "type": "firewood",
   "x": -2.6,
   "z": -37.5,
   "rotY": 0.18,
   "scale": 1,
   "seed": 821388587,
   "params": {}
  },
  {
   "id": "signpost-23",
   "type": "signpost",
   "x": 7.7,
   "z": 27,
   "rotY": 0.35,
   "scale": 1,
   "seed": 554676019,
   "params": {}
  },
  {
   "id": "pine-24",
   "type": "pine",
   "x": -32.68,
   "z": -39.9,
   "rotY": 1.687,
   "scale": 1,
   "seed": 399158366,
   "params": {}
  },
  {
   "id": "pine-25",
   "type": "pine",
   "x": -35.5,
   "z": 33.12,
   "rotY": 5.28,
   "scale": 1,
   "seed": 395552136,
   "params": {}
  },
  {
   "id": "pine-26",
   "type": "pine",
   "x": -44.82,
   "z": -25.29,
   "rotY": 4.498,
   "scale": 1,
   "seed": 197089123,
   "params": {}
  },
  {
   "id": "pine-27",
   "type": "pine",
   "x": 35.92,
   "z": -5.48,
   "rotY": 4.084,
   "scale": 1,
   "seed": 526160940,
   "params": {}
  },
  {
   "id": "pine-28",
   "type": "pine",
   "x": -27.26,
   "z": -44.65,
   "rotY": 4.52,
   "scale": 1,
   "seed": 19285896,
   "params": {}
  },
  {
   "id": "pine-29",
   "type": "pine",
   "x": -32.72,
   "z": 12.78,
   "rotY": 0.136,
   "scale": 1,
   "seed": 320655354,
   "params": {}
  },
  {
   "id": "broadleaf-30",
   "type": "broadleaf",
   "x": 17.77,
   "z": -9.11,
   "rotY": 5.849,
   "scale": 1,
   "seed": 777514461,
   "params": {}
  },
  {
   "id": "pine-31",
   "type": "pine",
   "x": -35.08,
   "z": -43.39,
   "rotY": 0.613,
   "scale": 1,
   "seed": 387286076,
   "params": {}
  },
  {
   "id": "broadleaf-32",
   "type": "broadleaf",
   "x": -21.01,
   "z": -21.92,
   "rotY": 5.193,
   "scale": 1,
   "seed": 4779050,
   "params": {}
  },
  {
   "id": "pine-33",
   "type": "pine",
   "x": 32.01,
   "z": -40.1,
   "rotY": 2.27,
   "scale": 1,
   "seed": 847646626,
   "params": {}
  },
  {
   "id": "pine-34",
   "type": "pine",
   "x": 32.83,
   "z": -3.33,
   "rotY": 2.449,
   "scale": 1,
   "seed": 860691804,
   "params": {}
  },
  {
   "id": "pine-35",
   "type": "pine",
   "x": -42.44,
   "z": -3.76,
   "rotY": 2.834,
   "scale": 1,
   "seed": 27935090,
   "params": {}
  },
  {
   "id": "pine-36",
   "type": "pine",
   "x": 30,
   "z": 44.5,
   "rotY": 4.485,
   "scale": 1,
   "seed": 655373660,
   "params": {}
  },
  {
   "id": "broadleaf-37",
   "type": "broadleaf",
   "x": 44.83,
   "z": -42.81,
   "rotY": 0.876,
   "scale": 1,
   "seed": 812032359,
   "params": {}
  },
  {
   "id": "pine-38",
   "type": "pine",
   "x": 41.31,
   "z": -32.17,
   "rotY": 1.104,
   "scale": 1,
   "seed": 969255422,
   "params": {}
  },
  {
   "id": "pine-39",
   "type": "pine",
   "x": -45.1,
   "z": 38.45,
   "rotY": 5.279,
   "scale": 1,
   "seed": 762637030,
   "params": {}
  },
  {
   "id": "pine-40",
   "type": "pine",
   "x": -30.17,
   "z": 8.05,
   "rotY": 2.709,
   "scale": 1,
   "seed": 997694409,
   "params": {}
  },
  {
   "id": "pine-41",
   "type": "pine",
   "x": -29.61,
   "z": 14.42,
   "rotY": 4.301,
   "scale": 1,
   "seed": 826287565,
   "params": {}
  },
  {
   "id": "broadleaf-42",
   "type": "broadleaf",
   "x": -23.71,
   "z": -22.28,
   "rotY": 2.234,
   "scale": 1,
   "seed": 668433925,
   "params": {}
  },
  {
   "id": "broadleaf-43",
   "type": "broadleaf",
   "x": 18,
   "z": -11.65,
   "rotY": 1.447,
   "scale": 1,
   "seed": 86957594,
   "params": {}
  },
  {
   "id": "pine-44",
   "type": "pine",
   "x": 41.86,
   "z": -41.56,
   "rotY": 4.125,
   "scale": 1,
   "seed": 16881538,
   "params": {}
  },
  {
   "id": "broadleaf-45",
   "type": "broadleaf",
   "x": -7.42,
   "z": 32.33,
   "rotY": 5.633,
   "scale": 1,
   "seed": 267079280,
   "params": {}
  },
  {
   "id": "pine-46",
   "type": "pine",
   "x": -41.84,
   "z": -38.77,
   "rotY": 1.94,
   "scale": 1,
   "seed": 440465878,
   "params": {}
  },
  {
   "id": "pine-47",
   "type": "pine",
   "x": -17.59,
   "z": 10.86,
   "rotY": 0.282,
   "scale": 1,
   "seed": 712629780,
   "params": {}
  },
  {
   "id": "pine-48",
   "type": "pine",
   "x": 36.37,
   "z": 12.77,
   "rotY": 1.87,
   "scale": 1,
   "seed": 371576034,
   "params": {}
  },
  {
   "id": "pine-49",
   "type": "pine",
   "x": 37.1,
   "z": -11.79,
   "rotY": 0.77,
   "scale": 1,
   "seed": 491887131,
   "params": {}
  },
  {
   "id": "pine-50",
   "type": "pine",
   "x": 29.72,
   "z": 41.42,
   "rotY": 0.243,
   "scale": 1,
   "seed": 641245753,
   "params": {}
  },
  {
   "id": "broadleaf-51",
   "type": "broadleaf",
   "x": 29.19,
   "z": -2.65,
   "rotY": 3.697,
   "scale": 1,
   "seed": 449856617,
   "params": {}
  },
  {
   "id": "pine-52",
   "type": "pine",
   "x": 44.03,
   "z": -4.07,
   "rotY": 3.381,
   "scale": 1,
   "seed": 127536065,
   "params": {}
  },
  {
   "id": "pine-53",
   "type": "pine",
   "x": 34.51,
   "z": 13.88,
   "rotY": 5.474,
   "scale": 1,
   "seed": 586349177,
   "params": {}
  },
  {
   "id": "pine-54",
   "type": "pine",
   "x": 29.98,
   "z": -17.07,
   "rotY": 1.402,
   "scale": 1,
   "seed": 569524441,
   "params": {}
  },
  {
   "id": "pine-55",
   "type": "pine",
   "x": 27.11,
   "z": 10.01,
   "rotY": 4.145,
   "scale": 1,
   "seed": 717614907,
   "params": {}
  },
  {
   "id": "broadleaf-56",
   "type": "broadleaf",
   "x": 32.94,
   "z": 3.25,
   "rotY": 3.358,
   "scale": 1,
   "seed": 554321553,
   "params": {}
  },
  {
   "id": "pine-57",
   "type": "pine",
   "x": 29.93,
   "z": -16.83,
   "rotY": 5.656,
   "scale": 1,
   "seed": 441300988,
   "params": {}
  },
  {
   "id": "pine-58",
   "type": "pine",
   "x": 30.61,
   "z": -6.81,
   "rotY": 3.95,
   "scale": 1,
   "seed": 567862858,
   "params": {}
  },
  {
   "id": "pine-59",
   "type": "pine",
   "x": 8.83,
   "z": -47.27,
   "rotY": 1.673,
   "scale": 1,
   "seed": 994583213,
   "params": {}
  },
  {
   "id": "pine-60",
   "type": "pine",
   "x": -31.51,
   "z": 21.84,
   "rotY": 4.144,
   "scale": 1,
   "seed": 240992483,
   "params": {}
  },
  {
   "id": "broadleaf-61",
   "type": "broadleaf",
   "x": -22.43,
   "z": 33.79,
   "rotY": 0.898,
   "scale": 1,
   "seed": 919901461,
   "params": {}
  },
  {
   "id": "broadleaf-62",
   "type": "broadleaf",
   "x": -16.67,
   "z": 44.4,
   "rotY": 2.3,
   "scale": 1,
   "seed": 538843892,
   "params": {}
  },
  {
   "id": "broadleaf-63",
   "type": "broadleaf",
   "x": 38.16,
   "z": 41.51,
   "rotY": 2.62,
   "scale": 1,
   "seed": 869935151,
   "params": {}
  },
  {
   "id": "broadleaf-64",
   "type": "broadleaf",
   "x": 11.16,
   "z": 35.56,
   "rotY": 4.575,
   "scale": 1,
   "seed": 856753571,
   "params": {}
  },
  {
   "id": "broadleaf-65",
   "type": "broadleaf",
   "x": -5.06,
   "z": 15.42,
   "rotY": 4.581,
   "scale": 1,
   "seed": 295351795,
   "params": {}
  },
  {
   "id": "pine-66",
   "type": "pine",
   "x": 39.57,
   "z": -19.55,
   "rotY": 4.169,
   "scale": 1,
   "seed": 315444267,
   "params": {}
  },
  {
   "id": "pine-67",
   "type": "pine",
   "x": 40.48,
   "z": -34.26,
   "rotY": 2.912,
   "scale": 1,
   "seed": 431859207,
   "params": {}
  },
  {
   "id": "pine-68",
   "type": "pine",
   "x": 39.51,
   "z": -26.84,
   "rotY": 2.569,
   "scale": 1,
   "seed": 6460707,
   "params": {}
  },
  {
   "id": "broadleaf-69",
   "type": "broadleaf",
   "x": -4.73,
   "z": 37.41,
   "rotY": 5.092,
   "scale": 1,
   "seed": 371020809,
   "params": {}
  },
  {
   "id": "pine-70",
   "type": "pine",
   "x": 18.7,
   "z": 46.03,
   "rotY": 4.259,
   "scale": 1,
   "seed": 725432769,
   "params": {}
  },
  {
   "id": "pine-71",
   "type": "pine",
   "x": -36.93,
   "z": -37.75,
   "rotY": 0.663,
   "scale": 1,
   "seed": 103339418,
   "params": {}
  },
  {
   "id": "broadleaf-72",
   "type": "broadleaf",
   "x": 31.75,
   "z": -31.93,
   "rotY": 2.597,
   "scale": 1,
   "seed": 646834915,
   "params": {}
  },
  {
   "id": "pine-73",
   "type": "pine",
   "x": -34.83,
   "z": -19.5,
   "rotY": 5.108,
   "scale": 1,
   "seed": 174837947,
   "params": {}
  },
  {
   "id": "pine-74",
   "type": "pine",
   "x": 16.91,
   "z": 13.76,
   "rotY": 0.942,
   "scale": 1,
   "seed": 799951534,
   "params": {}
  },
  {
   "id": "pine-75",
   "type": "pine",
   "x": -41.38,
   "z": 6.71,
   "rotY": 2.652,
   "scale": 1,
   "seed": 135094122,
   "params": {}
  },
  {
   "id": "pine-76",
   "type": "pine",
   "x": -40.73,
   "z": -39.36,
   "rotY": 4.13,
   "scale": 1,
   "seed": 273577621,
   "params": {}
  },
  {
   "id": "pine-77",
   "type": "pine",
   "x": -38.77,
   "z": -44.21,
   "rotY": 3.812,
   "scale": 1,
   "seed": 70615458,
   "params": {}
  },
  {
   "id": "pine-78",
   "type": "pine",
   "x": -32.9,
   "z": 39.39,
   "rotY": 1.354,
   "scale": 1,
   "seed": 188121682,
   "params": {}
  },
  {
   "id": "broadleaf-79",
   "type": "broadleaf",
   "x": -6.5,
   "z": 34,
   "rotY": 2.89,
   "scale": 1,
   "seed": 177395991,
   "params": {}
  },
  {
   "id": "broadleaf-80",
   "type": "broadleaf",
   "x": 11,
   "z": 26,
   "rotY": 5.425,
   "scale": 1,
   "seed": 834596974,
   "params": {}
  },
  {
   "id": "pine-81",
   "type": "pine",
   "x": -9,
   "z": 12,
   "rotY": 0,
   "scale": 1,
   "seed": 903401745,
   "params": {}
  },
  {
   "id": "broadleaf-82",
   "type": "broadleaf",
   "x": 12.5,
   "z": -8,
   "rotY": 6.217,
   "scale": 1,
   "seed": 99290317,
   "params": {}
  },
  {
   "id": "rock-83",
   "type": "rock",
   "x": -43.92,
   "z": -42.56,
   "rotY": 0.58,
   "scale": 1,
   "seed": 146737886,
   "params": {
    "r": 0.95
   }
  },
  {
   "id": "rock-84",
   "type": "rock",
   "x": -42.45,
   "z": 38.13,
   "rotY": 0.955,
   "scale": 1,
   "seed": 543952762,
   "params": {
    "r": 1.04
   }
  },
  {
   "id": "rock-85",
   "type": "rock",
   "x": -38.45,
   "z": -41.97,
   "rotY": 2.16,
   "scale": 1,
   "seed": 794712327,
   "params": {
    "r": 0.51
   }
  },
  {
   "id": "rock-86",
   "type": "rock",
   "x": -36.53,
   "z": -16.25,
   "rotY": 1.282,
   "scale": 1,
   "seed": 287248574,
   "params": {
    "r": 0.94
   }
  },
  {
   "id": "rock-87",
   "type": "rock",
   "x": 37.14,
   "z": 26.11,
   "rotY": 2.56,
   "scale": 1,
   "seed": 427189671,
   "params": {
    "r": 0.85
   }
  },
  {
   "id": "rock-88",
   "type": "rock",
   "x": -0.25,
   "z": 44.92,
   "rotY": 0.623,
   "scale": 1,
   "seed": 824216748,
   "params": {
    "r": 1.15
   }
  },
  {
   "id": "rock-89",
   "type": "rock",
   "x": 28.29,
   "z": -1.53,
   "rotY": 0.769,
   "scale": 1,
   "seed": 767203535,
   "params": {
    "r": 0.86
   }
  },
  {
   "id": "rock-90",
   "type": "rock",
   "x": 9.72,
   "z": -1.72,
   "rotY": 0.422,
   "scale": 1,
   "seed": 767770976,
   "params": {
    "r": 1.17
   }
  },
  {
   "id": "rock-91",
   "type": "rock",
   "x": -7.4,
   "z": 45.72,
   "rotY": 2.242,
   "scale": 1,
   "seed": 747467025,
   "params": {
    "r": 1.04
   }
  },
  {
   "id": "rock-92",
   "type": "rock",
   "x": 4.96,
   "z": -21.1,
   "rotY": 2.761,
   "scale": 1,
   "seed": 718898198,
   "params": {
    "r": 0.71
   }
  },
  {
   "id": "rock-93",
   "type": "rock",
   "x": -1.26,
   "z": 19.87,
   "rotY": 0.943,
   "scale": 1,
   "seed": 238219985,
   "params": {
    "r": 0.67
   }
  },
  {
   "id": "rock-94",
   "type": "rock",
   "x": -42.29,
   "z": -21.82,
   "rotY": 0.509,
   "scale": 1,
   "seed": 341193436,
   "params": {
    "r": 0.78
   }
  },
  {
   "id": "rock-95",
   "type": "rock",
   "x": 43.41,
   "z": 17.7,
   "rotY": 0.371,
   "scale": 1,
   "seed": 60913846,
   "params": {
    "r": 0.9
   }
  },
  {
   "id": "rock-96",
   "type": "rock",
   "x": 12.57,
   "z": -7.12,
   "rotY": 2.516,
   "scale": 1,
   "seed": 644807122,
   "params": {
    "r": 0.65
   }
  },
  {
   "id": "rock-97",
   "type": "rock",
   "x": -35.33,
   "z": 18.93,
   "rotY": 2.864,
   "scale": 1,
   "seed": 902555492,
   "params": {
    "r": 0.86
   }
  },
  {
   "id": "rock-98",
   "type": "rock",
   "x": -29.06,
   "z": 38.12,
   "rotY": 1.889,
   "scale": 1,
   "seed": 293500168,
   "params": {
    "r": 0.81
   }
  },
  {
   "id": "rock-99",
   "type": "rock",
   "x": -20.38,
   "z": 42.05,
   "rotY": 2.273,
   "scale": 1,
   "seed": 674094862,
   "params": {
    "r": 0.73
   }
  },
  {
   "id": "rock-100",
   "type": "rock",
   "x": 25.25,
   "z": -33.94,
   "rotY": 0.369,
   "scale": 1,
   "seed": 22581128,
   "params": {
    "r": 0.97
   }
  },
  {
   "id": "rock-101",
   "type": "rock",
   "x": 22.36,
   "z": 3.94,
   "rotY": 1.914,
   "scale": 1,
   "seed": 478165721,
   "params": {
    "r": 0.38
   }
  },
  {
   "id": "rock-102",
   "type": "rock",
   "x": 22.01,
   "z": 6.88,
   "rotY": 1.126,
   "scale": 1,
   "seed": 32187148,
   "params": {
    "r": 0.48
   }
  },
  {
   "id": "rock-103",
   "type": "rock",
   "x": 17.79,
   "z": 9.34,
   "rotY": 2.158,
   "scale": 1,
   "seed": 121105288,
   "params": {
    "r": 0.6
   }
  },
  {
   "id": "rock-104",
   "type": "rock",
   "x": 12.58,
   "z": 7.87,
   "rotY": 2.982,
   "scale": 1,
   "seed": 546659351,
   "params": {
    "r": 0.72
   }
  },
  {
   "id": "rock-105",
   "type": "rock",
   "x": 11.32,
   "z": 3.58,
   "rotY": 1.125,
   "scale": 1,
   "seed": 830159944,
   "params": {
    "r": 0.69
   }
  },
  {
   "id": "rock-106",
   "type": "rock",
   "x": 11.88,
   "z": 0.98,
   "rotY": 1.004,
   "scale": 1,
   "seed": 535711459,
   "params": {
    "r": 0.38
   }
  },
  {
   "id": "rock-107",
   "type": "rock",
   "x": 16.33,
   "z": -1.74,
   "rotY": 1.681,
   "scale": 1,
   "seed": 440144252,
   "params": {
    "r": 0.64
   }
  },
  {
   "id": "rock-108",
   "type": "rock",
   "x": 20.38,
   "z": -0.91,
   "rotY": 0.134,
   "scale": 1,
   "seed": 485688192,
   "params": {
    "r": 0.48
   }
  },
  {
   "id": "bush-109",
   "type": "bush",
   "x": 31.9,
   "z": -25.51,
   "rotY": 2.867,
   "scale": 1,
   "seed": 308337075,
   "params": {
    "r": 0.87
   }
  },
  {
   "id": "bush-110",
   "type": "bush",
   "x": 40.08,
   "z": -11.02,
   "rotY": 2.718,
   "scale": 1,
   "seed": 767404345,
   "params": {
    "r": 0.55
   }
  },
  {
   "id": "bush-111",
   "type": "bush",
   "x": 38.39,
   "z": -11.54,
   "rotY": 2.288,
   "scale": 1,
   "seed": 209871250,
   "params": {
    "r": 0.95
   }
  },
  {
   "id": "bush-112",
   "type": "bush",
   "x": 41.35,
   "z": 18.86,
   "rotY": 0.635,
   "scale": 1,
   "seed": 485971678,
   "params": {
    "r": 0.59
   }
  },
  {
   "id": "bush-113",
   "type": "bush",
   "x": 38.84,
   "z": 1.35,
   "rotY": 1.677,
   "scale": 1,
   "seed": 133849024,
   "params": {
    "r": 0.55
   }
  },
  {
   "id": "bush-114",
   "type": "bush",
   "x": -43.31,
   "z": 31.84,
   "rotY": 1.521,
   "scale": 1,
   "seed": 893137729,
   "params": {
    "r": 0.75
   }
  },
  {
   "id": "bush-115",
   "type": "bush",
   "x": -6.75,
   "z": 20.04,
   "rotY": 0.931,
   "scale": 1,
   "seed": 173705196,
   "params": {
    "r": 0.96
   }
  },
  {
   "id": "bush-116",
   "type": "bush",
   "x": -33.88,
   "z": -13.28,
   "rotY": 0.104,
   "scale": 1,
   "seed": 223409060,
   "params": {
    "r": 0.72
   }
  },
  {
   "id": "bush-117",
   "type": "bush",
   "x": 36.74,
   "z": 26.47,
   "rotY": 0.962,
   "scale": 1,
   "seed": 891110104,
   "params": {
    "r": 1.05
   }
  },
  {
   "id": "bush-118",
   "type": "bush",
   "x": 36.28,
   "z": -25.12,
   "rotY": 0.439,
   "scale": 1,
   "seed": 998748886,
   "params": {
    "r": 0.71
   }
  },
  {
   "id": "bush-119",
   "type": "bush",
   "x": -17.72,
   "z": 32.57,
   "rotY": 0.961,
   "scale": 1,
   "seed": 475338296,
   "params": {
    "r": 0.68
   }
  },
  {
   "id": "bush-120",
   "type": "bush",
   "x": -3.45,
   "z": 19.68,
   "rotY": 2.083,
   "scale": 1,
   "seed": 576659605,
   "params": {
    "r": 0.84
   }
  },
  {
   "id": "bush-121",
   "type": "bush",
   "x": 37.62,
   "z": -26.36,
   "rotY": 1.633,
   "scale": 1,
   "seed": 203723251,
   "params": {
    "r": 0.78
   }
  },
  {
   "id": "bush-122",
   "type": "bush",
   "x": 32.49,
   "z": -14.8,
   "rotY": 1.168,
   "scale": 1,
   "seed": 869228154,
   "params": {
    "r": 0.58
   }
  },
  {
   "id": "bush-123",
   "type": "bush",
   "x": 36.8,
   "z": 20.27,
   "rotY": 1.876,
   "scale": 1,
   "seed": 325592848,
   "params": {
    "r": 0.67
   }
  },
  {
   "id": "bush-124",
   "type": "bush",
   "x": -21.05,
   "z": 33.43,
   "rotY": 2.402,
   "scale": 1,
   "seed": 649864166,
   "params": {
    "r": 0.91
   }
  },
  {
   "id": "bush-125",
   "type": "bush",
   "x": -27.49,
   "z": -18.68,
   "rotY": 1.804,
   "scale": 1,
   "seed": 613465422,
   "params": {
    "r": 0.83
   }
  },
  {
   "id": "bush-126",
   "type": "bush",
   "x": -31.92,
   "z": -40.82,
   "rotY": 2.74,
   "scale": 1,
   "seed": 392164607,
   "params": {
    "r": 0.97
   }
  },
  {
   "id": "bush-127",
   "type": "bush",
   "x": 33.48,
   "z": 36.42,
   "rotY": 0.414,
   "scale": 1,
   "seed": 472000958,
   "params": {
    "r": 0.75
   }
  },
  {
   "id": "bush-128",
   "type": "bush",
   "x": -20.57,
   "z": 41.19,
   "rotY": 1.069,
   "scale": 1,
   "seed": 482979996,
   "params": {
    "r": 0.59
   }
  },
  {
   "id": "bush-129",
   "type": "bush",
   "x": 43.1,
   "z": -36.25,
   "rotY": 1.803,
   "scale": 1,
   "seed": 683017648,
   "params": {
    "r": 0.82
   }
  },
  {
   "id": "bush-130",
   "type": "bush",
   "x": 40.42,
   "z": -0.59,
   "rotY": 0.936,
   "scale": 1,
   "seed": 97833224,
   "params": {
    "r": 0.85
   }
  },
  {
   "id": "bush-131",
   "type": "bush",
   "x": 32.19,
   "z": 7.51,
   "rotY": 1.317,
   "scale": 1,
   "seed": 256136378,
   "params": {
    "r": 0.62
   }
  },
  {
   "id": "bush-132",
   "type": "bush",
   "x": 35.25,
   "z": 12.33,
   "rotY": 1.001,
   "scale": 1,
   "seed": 988458398,
   "params": {
    "r": 0.61
   }
  },
  {
   "id": "bush-133",
   "type": "bush",
   "x": 25.63,
   "z": 3.25,
   "rotY": 0.35,
   "scale": 1,
   "seed": 29202314,
   "params": {
    "r": 0.72
   }
  },
  {
   "id": "fence-134",
   "type": "fence",
   "x": -0.01,
   "z": 13.4,
   "rotY": 1.641,
   "scale": 1,
   "seed": 519252508,
   "params": {
    "length": 9.2
   }
  },
  {
   "id": "fence-135",
   "type": "fence",
   "x": -0.77,
   "z": 4.2,
   "rotY": 1.665,
   "scale": 1,
   "seed": 898114866,
   "params": {
    "length": 9.2
   }
  },
  {
   "id": "fence-136",
   "type": "fence",
   "x": -1.29,
   "z": -1.2,
   "rotY": 1.677,
   "scale": 1,
   "seed": 353859664,
   "params": {
    "length": 1.6
   }
  },
  {
   "id": "fence-137",
   "type": "fence",
   "x": 4.05,
   "z": -18.6,
   "rotY": 1.695,
   "scale": 1,
   "seed": 53377190,
   "params": {
    "length": 9.3
   }
  },
  {
   "id": "fence-138",
   "type": "fence",
   "x": 3.05,
   "z": -26.6,
   "rotY": 1.695,
   "scale": 1,
   "seed": 525146481,
   "params": {
    "length": 6.9
   }
  }
 ]
};
