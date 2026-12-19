export const continentLabels = {
  Europe: "l'Europe",
  Africa: "l'Afrique",
  Asia: "l'Asie",
  "North America": "l'Amérique du Nord",
  "South America": "l'Amérique du Sud",
  Oceania: "l'Océanie",
  Antarctica: "l'Antarctique",
};

export const continentFormLabels = {
  Europe: "Europe",
  Africa: "Afrique",
  Asia: "Asie",
  "North America": "Amérique du Nord",
  "South America": "Amérique du Sud",
  Oceania: "Océanie",
  Antarctica: "Antarctique",
};

export const continentMapFocus = {
  Europe: {
    center: [15, 52],
    bounds: [-25, 34, 45, 72],
  },
  Africa: {
    center: [18, 3],
    bounds: [-20, -36, 55, 38],
  },
  Asia: {
    center: [92, 28],
    bounds: [40, -12, 165, 70],
  },
  "North America": {
    center: [-104, 42],
    bounds: [-170, 5, -50, 80],
  },
  "South America": {
    center: [-60, -18],
    bounds: [-85, -58, -30, 15],
  },
  Oceania: {
    center: [145, -25],
    bounds: [105, -50, 180, 8],
  },
  Antarctica: {
    center: [0, -82],
    bounds: [-180, -90, 180, -60],
  },
};

export const oceanZones = [
  {
    id: "Pacific",
    label: "l'océan Pacifique",
    type: "ocean",
    color: "#8fcce3",
    coordinates: [
      [[-180, 70], [-105, 70], [-76, 48], [-82, 10], [-105, -30], [-150, -58], [-180, -60], [-180, 70]],
      [[120, 70], [180, 70], [180, -60], [145, -55], [120, -30], [130, 0], [120, 35], [120, 70]],
    ],
  },
  {
    id: "Atlantic",
    label: "l'océan Atlantique",
    type: "ocean",
    color: "#9ed3e5",
    coordinates: [
      [[-83, 72], [-45, 68], [-12, 62], [22, 55], [15, 30], [18, -5], [10, -38], [-15, -55], [-55, -48], [-73, -20], [-60, 5], [-85, 30], [-83, 72]],
    ],
  },
  {
    id: "Indian",
    label: "l'océan Indien",
    type: "ocean",
    color: "#9ad5dd",
    coordinates: [
      [[20, 32], [70, 28], [105, 18], [121, -5], [120, -38], [80, -58], [35, -48], [20, -28], [20, 32]],
    ],
  },
  {
    id: "Arctic",
    label: "l'océan Arctique",
    type: "ocean",
    color: "#b6e0ed",
    coordinates: [
      [[-180, 67], [-110, 62], [-45, 66], [25, 66], [105, 64], [180, 67], [180, 90], [-180, 90], [-180, 67]],
    ],
  },
  {
    id: "Southern",
    label: "l'océan Austral",
    type: "ocean",
    color: "#acd6e8",
    coordinates: [
      [[-180, -53], [-100, -58], [-30, -59], [50, -58], [125, -55], [180, -53], [180, -90], [-180, -90], [-180, -53]],
    ],
  },
];

export const oceanLabelPositions = {
  Pacific: [-135, 4],
  Atlantic: [-34, 0],
  Indian: [77, -20],
  Arctic: [0, 78],
  Southern: [20, -68],
};

export function getContinentKey(country) {
  if (country.region === "Europe") return "Europe";
  if (country.region === "Africa") return "Africa";
  if (country.region === "Asia") return "Asia";
  if (country.region === "Oceania") return "Oceania";
  if (country.region === "Antarctic") return "Antarctica";
  if (country.region === "Americas") {
    return country.subregion === "South America" ? "South America" : "North America";
  }
  return null;
}

export function zoomPanAroundPoint(pan, fromPoint, toPoint, zoomRatio, center) {
  return [
    toPoint[0] - center[0] - zoomRatio * (fromPoint[0] - pan[0] - center[0]),
    toPoint[1] - center[1] - zoomRatio * (fromPoint[1] - pan[1] - center[1]),
  ];
}

export function shuffle(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

export function shuffleWithoutRepeating(items, previousIds = [], limit = items.length) {
  const shuffled = shuffle(items);
  const result = shuffled.slice(0, limit);
  const repeated = result.length === previousIds.length
    && result.every((item, index) => item.id === previousIds[index]);
  if (repeated && result.length > 1) result.push(result.shift());
  if (repeated && result.length === 1 && shuffled.length > 1) {
    result[0] = shuffled.find((item) => item.id !== previousIds[0]);
  }
  return result;
}
