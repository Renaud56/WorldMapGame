import * as d3 from "d3";
import { feature } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import countryMetadata from "world-countries/countries.json";
import franceDepartmentData from "./data/france-departements.json";
import franceRegionData from "./data/france-regions.json";
import { franceDepartmentCapitals, franceRegionCapitals } from "./france-data.js";
import {
  continentFormLabels,
  continentLabels,
  continentMapFocus,
  getContinentKey,
  oceanLabelPositions,
  oceanZones,
  shuffleWithoutRepeating,
  zoomPanAroundPoint,
} from "./game-data.js";

const elements = {
  form: document.querySelector("#gameForm"),
  setup: document.querySelector("#setupView"),
  playing: document.querySelector("#playingView"),
  results: document.querySelector("#resultsView"),
  continentField: document.querySelector("#continentField"),
  continentSelect: document.querySelector("#continentSelect"),
  countryChallengeFields: document.querySelector("#countryChallengeFields"),
  countryChallengeSelect: document.querySelector("#countryChallengeSelect"),
  countryScopeSelect: document.querySelector("#countryScopeSelect"),
  countryHoverField: document.querySelector("#countryHoverField"),
  showCountryHoverCheckbox: document.querySelector("#showCountryHoverCheckbox"),
  regionHoverFields: document.querySelector("#regionHoverFields"),
  showContinentHoverCheckbox: document.querySelector("#showContinentHoverCheckbox"),
  showOceanHoverCheckbox: document.querySelector("#showOceanHoverCheckbox"),
  originCountryField: document.querySelector("#originCountryField"),
  originCountrySelect: document.querySelector("#originCountrySelect"),
  franceField: document.querySelector("#franceField"),
  franceLevelSelect: document.querySelector("#franceLevelSelect"),
  capitalVisibilityField: document.querySelector("#capitalVisibilityField"),
  capitalVisibilityLabel: document.querySelector("#capitalVisibilityLabel"),
  showCapitalsCheckbox: document.querySelector("#showCapitalsCheckbox"),
  modeOptions: document.querySelector("#modeOptions"),
  count: document.querySelector("#questionCount"),
  countOutput: document.querySelector("#questionCountOutput"),
  rangeMax: document.querySelector("#rangeMax"),
  modeLabel: document.querySelector("#modeLabel"),
  questionNumber: document.querySelector("#questionNumber"),
  questionText: document.querySelector("#questionText"),
  previousQuestion: document.querySelector("#previousQuestionButton"),
  nextQuestion: document.querySelector("#nextQuestionButton"),
  feedback: document.querySelector("#feedback"),
  progressBar: document.querySelector("#progressBar"),
  score: document.querySelector("#scoreValue"),
  attempts: document.querySelector("#attemptValue"),
  quit: document.querySelector("#quitButton"),
  replay: document.querySelector("#replayButton"),
  resume: document.querySelector("#resumeButton"),
  settings: document.querySelector("#settingsButton"),
  finalScore: document.querySelector("#finalScore"),
  resultCopy: document.querySelector("#resultCopy"),
  mistakeSummary: document.querySelector("#mistakeSummary"),
  discoveryHistory: document.querySelector("#discoveryHistory"),
  discoveryTitle: document.querySelector("#discoveryHistory h2"),
  discoveryCount: document.querySelector("#discoveryCount"),
  discoveryList: document.querySelector("#discoveryList"),
  help: document.querySelector("#helpButton"),
  fullscreen: document.querySelector("#fullscreenButton"),
  hint: document.querySelector("#mapHint"),
  tooltip: document.querySelector("#tooltip"),
  svg: d3.select("#worldMap"),
  globeHelp: document.querySelector("#globeHelp"),
  globeControls: document.querySelector("#globeControls"),
  reset: document.querySelector("#mapResetButton"),
  zoomControls: document.querySelector("#zoomControls"),
  zoomOut: document.querySelector("#zoomOutButton"),
  zoomReset: document.querySelector("#zoomResetButton"),
  zoomIn: document.querySelector("#zoomInButton"),
  confetti: document.querySelector("#confettiLayer"),
};

const metadataByNumericId = new Map(
  countryMetadata.filter((country) => country.ccn3).map((country) => [country.ccn3, country]),
);

const missingAfricanCountryIds = ["132", "174", "480", "678", "690"];
const syntheticAfricanFeatures = missingAfricanCountryIds.map((numericId) => {
  const metadata = metadataByNumericId.get(numericId);
  const [latitude, longitude] = metadata.latlng;
  const ring = Array.from({ length: 17 }, (_, index) => {
    const angle = (index / 16) * Math.PI * 2;
    return [
      longitude + Math.cos(angle) * 1.2,
      latitude + Math.sin(angle) * 0.8,
    ];
  }).reverse();
  return {
    type: "Feature",
    id: Number(numericId),
    geometry: {
      type: "Polygon",
      coordinates: [ring],
    },
  };
});

const countries = [...feature(world, world.objects.countries).features, ...syntheticAfricanFeatures]
  .map((geometry) => {
    const metadata = metadataByNumericId.get(String(geometry.id).padStart(3, "0"));
    if (!metadata) return null;
    const continent = getContinentKey(metadata);
    if (!continent) return null;
    if (continent === "Africa" && !metadata.unMember) return null;
    return {
      ...geometry,
      id: metadata.cca3,
      properties: {
        englishName: metadata.name.common,
        name: metadata.translations.fra?.common || metadata.name.common,
        continent,
        coordinates: metadata.latlng,
        capital: metadata.capital?.[0] || "",
      },
    };
  })
  .filter(Boolean);

const countriesByContinent = Object.fromEntries(
  Object.keys(continentLabels).map((continent) => [
    continent,
    countries.filter((country) => country.properties.continent === continent),
  ]),
);

const regionTargets = [
  ...Object.keys(continentLabels).map((id) => ({
    id,
    label: continentLabels[id],
    type: "continent",
  })),
  ...oceanZones,
];

const franceRegions = franceRegionData.features.map((geometry) => ({
  ...geometry,
  id: geometry.properties.code,
  properties: {
    name: geometry.properties.nom,
    capital: franceRegionCapitals[geometry.properties.code],
    level: "regions",
  },
}));

const franceDepartments = franceDepartmentData.features.map((geometry) => ({
  ...geometry,
  id: geometry.properties.code,
  properties: {
    name: geometry.properties.nom,
    capital: franceDepartmentCapitals[geometry.properties.code],
    level: "departments",
  },
}));

const state = {
  view: "flat",
  mode: "regions",
  continent: "Europe",
  countryChallenge: "countries",
  countryScope: "continent",
  franceLevel: "regions",
  showFranceCapitals: false,
  showCountryNamesOnHover: false,
  showContinentNamesOnHover: false,
  showOceanNames: false,
  originCountry: "FRA",
  foundCountries: new Set(),
  foundFranceZones: new Set(),
  questions: [],
  currentIndex: 0,
  score: 0,
  attempts: 0,
  mistakes: 0,
  locked: false,
  playing: false,
  rotation: [-8, -18],
  zoom: 1,
  pan: [0, 0],
  dragging: false,
  lastQuestionOrders: new Map(),
  answeredQuestions: new Set(),
  helpLevel: 0,
  helpOffset: [1, 0],
};

let width = 0;
let height = 0;
let projection;
let path;
let resizeTimer;
let transitionTimer;

const svgNode = elements.svg.node();
const root = elements.svg.append("g");
const sphere = root.append("path").attr("class", "map-sphere");
const oceanLayer = root.append("g");
const graticule = root.append("path").attr("class", "graticule");
const countryLayer = root.append("g");
const franceLayer = root.append("g");
const equator = root.append("path").attr("class", "equator");
const labelLayer = root.append("g");
const helpLayer = root.append("g").attr("class", "help-layer");
const shadow = root.append("ellipse").attr("class", "globe-shadow");

function pastelForCountry(index) {
  const hue = [76, 35, 150, 195, 260, 325, 15, 110][index % 8];
  const lightness = 75 + (index % 3) * 3;
  return `hsl(${hue} 48% ${lightness}%)`;
}

function renderMap() {
  width = svgNode.clientWidth;
  height = svgNode.clientHeight;
  elements.svg.attr("viewBox", `0 0 ${width} ${height}`);

  if (state.mode === "france") {
    const zones = getFranceZones();
    const frame = [[70, 65], [width - 70, height - 45]];
    projection = d3.geoMercator().fitExtent(
      frame,
      { type: "FeatureCollection", features: zones },
    );
    centerProjectedZoom(projection, { type: "FeatureCollection", features: zones }, [
      (frame[0][0] + frame[1][0]) / 2,
      (frame[0][1] + frame[1][1]) / 2,
    ]);
    shadow.attr("display", "none");
  } else if (state.view === "globe") {
    const focus = state.mode === "countries" && state.countryScope === "continent"
      ? continentMapFocus[state.continent]
      : null;
    projection = d3.geoOrthographic()
      .translate([width / 2, height / 2 + 5])
      .rotate(state.rotation)
      .clipAngle(90)
      .precision(0.5);
    if (focus) {
      projection.fitExtent(
        [[width * 0.12, 65], [width * 0.88, height - 55]],
        focusGeometry(focus.bounds),
      );
    } else {
      projection.scale(Math.min(width, height) * 0.4);
    }
    projection.scale(projection.scale() * state.zoom);
    const radius = projection.scale();
    shadow
      .attr("cx", width / 2)
      .attr("cy", height / 2 + radius + 18)
      .attr("rx", radius * 0.72)
      .attr("ry", radius * 0.07)
      .attr("display", null);
  } else {
    const focus = state.mode === "countries" && state.countryScope === "continent"
      ? continentMapFocus[state.continent]
      : null;
    projection = d3.geoNaturalEarth1()
      .rotate(getFlatMapRotation())
      .fitExtent(
      [[35, 65], [width - 35, height - 45]],
      focus ? focusGeometry(focus.bounds) : { type: "Sphere" },
      );
    projection.scale(projection.scale() * state.zoom);
    projection.translate([
      projection.translate()[0] + state.pan[0],
      projection.translate()[1] + state.pan[1],
    ]);
    shadow.attr("display", "none");
  }

  path = d3.geoPath(projection);
  redrawPaths();
}

function focusGeometry([west, south, east, north]) {
  return {
    type: "Polygon",
    coordinates: [[
      [west, south],
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ]],
  };
}

function centerProjectedZoom(currentProjection, geometry, targetCenter) {
  currentProjection.scale(currentProjection.scale() * state.zoom);
  const bounds = d3.geoPath(currentProjection).bounds(geometry);
  const zoomedCenter = [
    (bounds[0][0] + bounds[1][0]) / 2,
    (bounds[0][1] + bounds[1][1]) / 2,
  ];
  currentProjection.translate([
    currentProjection.translate()[0] + targetCenter[0] - zoomedCenter[0] + state.pan[0],
    currentProjection.translate()[1] + targetCenter[1] - zoomedCenter[1] + state.pan[1],
  ]);
}

function redrawPaths() {
  const franceMode = state.mode === "france";
  sphere
    .attr("display", franceMode ? "none" : null)
    .attr("d", franceMode ? null : path({ type: "Sphere" }));
  graticule
    .attr("display", franceMode ? "none" : null)
    .attr("d", franceMode ? null : path(d3.geoGraticule10()));
  equator
    .attr("display", franceMode ? "none" : null)
    .attr("d", franceMode ? null : path({
      type: "LineString",
      coordinates: Array.from({ length: 37 }, (_, index) => [-180 + index * 10, 0]),
    }));
  oceanLayer.selectAll("path")
    .data(franceMode ? [] : oceanZones, (ocean) => ocean.id)
    .join("path")
    .attr("class", "ocean")
    .classed("is-interactive", state.mode === "regions")
    .attr("tabindex", state.mode === "regions" ? 0 : null)
    .attr("role", state.mode === "regions" ? "button" : null)
    .attr("aria-label", (ocean) => state.mode === "regions" ? ocean.label : null)
    .attr("d", (ocean) => path({
      type: "MultiPolygon",
      coordinates: ocean.coordinates.map((ring) => {
        const geometry = { type: "Polygon", coordinates: [ring] };
        const normalizedRing = d3.geoArea(geometry) > Math.PI * 2 ? [...ring].reverse() : ring;
        return [normalizedRing];
      }),
    }))
    .on("mouseenter", (event, zone) => {
      if (state.mode === "regions") zoneHover(event, zone, "ocean");
    })
    .on("mousemove", (event) => {
      if (state.mode === "regions") moveTooltip(event);
    })
    .on("mouseleave", zoneLeave)
    .on("click", (_, zone) => {
      if (state.mode === "regions") handleSelection(zone.id, zone.type);
    })
    .on("keydown", (event, zone) => {
      if (state.mode === "regions" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        handleSelection(zone.id, zone.type);
      }
    });

  countryLayer.selectAll("path")
    .data(franceMode ? [] : countries, (country) => country.id)
    .join("path")
    .attr("class", "country")
    .attr("fill", (_, index) => pastelForCountry(index))
    .attr("tabindex", 0)
    .attr("role", "button")
    .attr("aria-label", (country) => country.properties.name)
    .attr("d", path)
    .on("mouseenter", (event, country) => zoneHover(event, country, "country"))
    .on("mousemove", moveTooltip)
    .on("mouseleave", zoneLeave)
    .on("click", (_, country) => handleSelection(country.id, "country"))
    .on("keydown", (event, country) => {
      if (event.key === "Enter" || event.key === " ") handleSelection(country.id, "country");
    });

  const franceZones = franceMode
    ? getFranceZones()
    : [];
  franceLayer.selectAll("path")
    .data(franceZones, (zone) => zone.id)
    .join("path")
    .attr("class", "france-zone")
    .attr("fill", (_, index) => pastelForCountry(index))
    .attr("tabindex", 0)
    .attr("role", "button")
    .attr("aria-label", (zone) => `${zone.properties.name}, chef-lieu ${zone.properties.capital}`)
    .attr("d", path)
    .on("mouseenter", (event, zone) => zoneHover(event, zone, "france"))
    .on("mousemove", moveTooltip)
    .on("mouseleave", zoneLeave)
    .on("click", (_, zone) => handleSelection(zone.id, zone.properties.level))
    .on("keydown", (event, zone) => {
      if (event.key === "Enter" || event.key === " ") handleSelection(zone.id, zone.properties.level);
    });

  labelLayer.selectAll(".ocean-label")
    .data(!franceMode && state.view === "flat" && state.showOceanNames ? oceanZones : [], (ocean) => ocean.id)
    .join("text")
    .attr("class", "ocean-label")
    .attr("x", (ocean) => projection(oceanLabelPositions[ocean.id])?.[0] ?? -100)
    .attr("y", (ocean) => projection(oceanLabelPositions[ocean.id])?.[1] ?? -100)
    .text((ocean) => ocean.id === "Southern" ? "OCÉAN AUSTRAL" : ocean.label.replace("l'océan ", "").toUpperCase());

  labelLayer.selectAll(".capital-label")
    .data(franceZones.filter((zone) => shouldShowFranceLabels(zone)), (zone) => zone.id)
    .join("text")
    .attr("class", `capital-label ${state.franceLevel === "regions" ? "region-capital" : "department-capital"}`)
    .attr("x", (zone) => path.centroid(zone)[0])
    .attr("y", (zone) => path.centroid(zone)[1])
    .text((zone) => getFranceLabel(zone));

  renderCountryLabels();

  labelLayer.selectAll(".found-france-label")
    .data(franceMode && state.franceLevel !== "regions"
      ? franceZones.filter((zone) => state.foundFranceZones.has(zone.id))
      : [], (zone) => zone.id)
    .join("text")
    .attr("class", "found-france-label")
    .attr("x", (zone) => path.centroid(zone)[0])
    .attr("y", (zone) => path.centroid(zone)[1] - 4)
    .text((zone) => getFoundFranceLabel(zone));

  labelLayer.selectAll(".equator-label")
    .data(!franceMode && state.view === "flat" ? [{ id: "equator" }] : [])
    .join("text")
    .attr("class", "equator-label")
    .attr("x", projection([-135, 0])[0] - 10)
    .attr("y", projection([-135, 0])[1] - 5)
    .attr("text-anchor", "end")
    .text("ÉQUATEUR");
  renderHelp();
}

function moveTooltip(event) {
  const bounds = svgNode.getBoundingClientRect();
  elements.tooltip.style.left = `${event.clientX - bounds.left}px`;
  elements.tooltip.style.top = `${event.clientY - bounds.top}px`;
}

function zoneHover(event, zone, kind) {
  if (state.dragging) return;
  if (state.mode === "regions" && kind === "country") {
    const continent = zone.properties.continent;
    countryLayer.selectAll(".country")
      .classed("is-hovered", (country) => country.properties.continent === continent);
    if (!state.showContinentNamesOnHover) {
      elements.tooltip.hidden = true;
      return;
    }
    elements.tooltip.textContent = continentFormLabels[continent];
  } else if (state.mode === "regions" && kind === "ocean" && !state.showOceanNames) {
    d3.select(event.currentTarget).classed("is-hovered", true);
    elements.tooltip.hidden = true;
    return;
  } else {
    d3.select(event.currentTarget).classed("is-hovered", true);
    if (kind === "country" && state.playing && state.mode === "countries"
      && !state.showCountryNamesOnHover) {
      elements.tooltip.hidden = true;
      return;
    } else if (kind === "france" && state.playing && state.mode === "france"
      && state.franceLevel !== "regions") {
      if (!state.showFranceCapitals) {
        elements.tooltip.hidden = true;
        return;
      }
      elements.tooltip.textContent = state.franceLevel === "departments"
        ? `Chef-lieu : ${zone.properties.capital}`
        : zone.properties.name;
    } else if (kind === "france" && state.mode === "france"
      && state.franceLevel === "regions" && !state.showFranceCapitals) {
      elements.tooltip.hidden = true;
      return;
    } else {
      elements.tooltip.textContent = kind === "country"
        ? zone.properties.name
        : kind === "france"
          ? `${zone.properties.name} · Chef-lieu : ${zone.properties.capital}`
          : zone.label;
    }
  }
  elements.tooltip.hidden = false;
  moveTooltip(event);
}

function zoneLeave() {
  countryLayer.selectAll(".country").classed("is-hovered", false);
  oceanLayer.selectAll(".ocean").classed("is-hovered", false);
  franceLayer.selectAll(".france-zone").classed("is-hovered", false);
  elements.tooltip.hidden = true;
}

function currentTarget() {
  return state.questions[state.currentIndex];
}

function selectionKey(country) {
  return {
    id: country.id,
    type: "country",
    continent: country.properties.continent,
  };
}

function isCorrectSelection(selectedId, selectedType) {
  const target = currentTarget();
  if (!target) return false;
  if (target.type === "continent") {
    const country = countries.find((item) => item.id === selectedId);
    return selectedType === "country" && country?.properties.continent === target.id;
  }
  if (target.type === "capitals" || target.type === "departmentNumbers") {
    return selectedType === "departments" && selectedId === target.id;
  }
  if (target.type === "countryCapital") {
    return selectedType === "country" && selectedId === target.id;
  }
  return selectedType === target.type && selectedId === target.id;
}

function handleSelection(selectedId, selectedType) {
  if (!state.playing || state.locked || state.dragging) return;
  if (selectedType === "ocean" && state.mode !== "regions") return;
  state.attempts += 1;
  elements.attempts.textContent = String(state.attempts);

  if (!isCorrectSelection(selectedId, selectedType)) {
    state.mistakes += 1;
    showFeedback(`Pas encore — cherche ${currentTarget().label}. Tu peux réessayer !`, "error");
    flashWrongSelection(selectedId, selectedType);
    saveCurrentGame();
    return;
  }

  state.locked = true;
  state.helpLevel = 0;
  updateHelpButton();
  renderHelp();
  state.score += 1;
  state.answeredQuestions.add(state.currentIndex);
  elements.score.textContent = String(state.score);
  showFeedback("Exactement ! Super travail 🌟", "success");
  markCorrect(selectedId, selectedType);
  saveCurrentGame();
  celebrate();
  transitionTimer = window.setTimeout(nextQuestion, 1350);
}

function markCorrect(selectedId, selectedType) {
  const target = currentTarget();
  if (target.type === "continent") {
    countryLayer.selectAll(".country").classed("is-correct", (country) =>
      country.properties.continent === target.id);
  } else if (selectedType === "country") {
    countryLayer.selectAll(".country").classed("is-correct", (country) => country.id === selectedId);
    if (state.mode === "countries") {
      state.foundCountries.add(selectedId);
      redrawCountryLabels();
    }
  } else if (target.type === "regions" || target.type === "departments"
    || target.type === "capitals" || target.type === "departmentNumbers") {
    franceLayer.selectAll(".france-zone").classed("is-correct", (zone) => zone.id === selectedId);
    if (state.mode === "france" && target.type !== "regions") {
      state.foundFranceZones.add(selectedId);
      redrawFoundFranceLabels();
      renderDiscoveryHistory();
    }
  } else {
    oceanLayer.selectAll(".ocean").classed("is-correct", (ocean) => ocean.id === selectedId);
  }
  renderDiscoveryHistory();
}

function flashWrongSelection(selectedId, selectedType) {
  const franceSelection = selectedType === "regions" || selectedType === "departments";
  const layer = franceSelection ? franceLayer : selectedType === "country" ? countryLayer : oceanLayer;
  const selector = franceSelection ? ".france-zone" : selectedType === "country" ? ".country" : ".ocean";
  const selection = layer.selectAll(selector)
    .filter((item) => item.id === selectedId);
  selection.classed("is-wrong", true);
  window.setTimeout(() => selection.classed("is-wrong", false), 500);
}

function showFeedback(message, style = "") {
  elements.feedback.className = `feedback ${style}`;
  elements.feedback.innerHTML = `<span>${message}</span>`;
}

function availableTargets() {
  if (state.mode === "france") {
    const zones = getFranceZones();
    return zones.map((zone) => ({
      id: zone.id,
      label: state.franceLevel === "capitals"
        ? zone.properties.capital
        : state.franceLevel === "departmentNumbers"
          ? zone.id
          : zone.properties.name,
      type: state.franceLevel,
      capital: zone.properties.capital,
    }));
  }
  if (state.mode === "countries") {
    const playableCountries = state.countryScope === "world"
      ? countries.filter((country) => country.properties.capital || state.countryChallenge === "countries")
      : countriesByContinent[state.continent].filter((country) =>
        country.properties.capital || state.countryChallenge === "countries"
      );
    return playableCountries.map((country) => ({
      id: country.id,
      label: state.countryChallenge === "capitals"
        ? country.properties.capital
        : country.properties.name,
      type: state.countryChallenge === "capitals" ? "countryCapital" : "country",
    }));
  }
  return regionTargets;
}

function getSelectedMode() {
  return elements.form.elements.mode.value;
}

function updateCountControl(resetValue = true) {
  state.mode = getSelectedMode();
  state.continent = elements.continentSelect.value;
  state.countryChallenge = elements.countryChallengeSelect.value;
  state.countryScope = elements.countryScopeSelect.value;
  state.franceLevel = elements.franceLevelSelect.value;
  state.showFranceCapitals = elements.showCapitalsCheckbox.checked;
  state.showCountryNamesOnHover = elements.showCountryHoverCheckbox.checked;
  state.showContinentNamesOnHover = elements.showContinentHoverCheckbox.checked;
  state.showOceanNames = elements.showOceanHoverCheckbox.checked;
  state.originCountry = elements.originCountrySelect.value;
  const maximum = availableTargets().length;
  elements.countryChallengeFields.hidden = state.mode !== "countries";
  elements.continentField.hidden = state.mode !== "countries" || state.countryScope === "world";
  elements.countryHoverField.hidden = state.mode !== "countries";
  elements.regionHoverFields.hidden = state.mode !== "regions";
  elements.originCountryField.hidden = state.mode === "france";
  elements.franceField.hidden = state.mode !== "france";
  elements.capitalVisibilityField.hidden = state.mode !== "france"
    && state.franceLevel !== "regions";
  elements.capitalVisibilityField.hidden = state.mode !== "france";
  elements.modeOptions.hidden = false;
  elements.capitalVisibilityLabel.textContent = state.franceLevel === "departments"
    ? "Noms des chefs-lieux sur la carte"
    : state.franceLevel === "regions"
      ? "Noms des chefs-lieux de région sur la carte"
      : "Noms des départements sur la carte";
  elements.count.max = String(maximum);
  if (resetValue || Number(elements.count.value) > maximum) {
    elements.count.value = String(maximum);
  }
  document.querySelector('[data-view="globe"]').disabled = state.mode === "france";
  elements.countOutput.textContent = `${elements.count.value} / ${maximum}`;
  elements.rangeMax.textContent = String(maximum);
  updateRangeFill();
}

function focusSelectedContinent() {
  if (state.mode === "countries" && state.countryScope === "continent") {
    const [longitude, latitude] = continentMapFocus[state.continent].center;
    state.rotation = [-longitude, -latitude];
  } else if (state.mode === "regions") {
    state.rotation = getWorldRotation();
  } else if (state.mode === "countries") {
    state.rotation = getWorldRotation();
  } else {
    state.rotation = [-8, -18];
  }
}

function updateRangeFill() {
  const percentage = ((Number(elements.count.value) - 1) / Math.max(1, Number(elements.count.max) - 1)) * 100;
  elements.count.style.setProperty("--range-fill", `${percentage}%`);
  elements.countOutput.textContent = `${elements.count.value} / ${elements.count.max}`;
}

function startGame() {
  updateCountControl(false);
  resetMapCamera();
  state.foundCountries.clear();
  state.foundFranceZones.clear();
  renderDiscoveryHistory();
  focusSelectedContinent();
  renderMap();
  const count = Number(elements.count.value);
  const questionKey = `${state.mode}:${state.continent}:${state.countryChallenge}:${state.countryScope}:${state.franceLevel}:${count}`;
  const previousOrder = state.lastQuestionOrders.get(questionKey) || [];
  state.questions = shuffleWithoutRepeating(availableTargets(), previousOrder, count);
  state.lastQuestionOrders.set(questionKey, state.questions.map((question) => question.id));
  state.currentIndex = 0;
  state.score = 0;
  state.attempts = 0;
  state.mistakes = 0;
  state.answeredQuestions.clear();
  window.clearTimeout(transitionTimer);
  state.locked = false;
  state.playing = true;
  elements.setup.hidden = true;
  elements.results.hidden = true;
  elements.playing.hidden = false;
  elements.score.textContent = "0";
  elements.attempts.textContent = "0";
  elements.modeLabel.textContent = state.mode === "regions"
    ? "Continents & océans"
    : state.mode === "countries"
      ? getCountryModeLabel()
      : `France — ${state.franceLevel === "regions"
        ? "régions"
        : state.franceLevel === "capitals"
          ? "chefs-lieux"
          : state.franceLevel === "departmentNumbers"
            ? "numéros de département"
            : "départements"}`;
  elements.hint.textContent = "Clique sur la bonne zone pour répondre";
  displayQuestion();
  saveCurrentGame();
  scrollToMobileGame();
}

function displayQuestion() {
  const target = currentTarget();
  state.helpLevel = 0;
  state.helpOffset = [(Math.random() * 2 - 1), (Math.random() * 2 - 1)];
  updateHelpButton();
  const label = target.label;
  const prompt = document.querySelector(".question-card > p");
  elements.questionNumber.textContent = `Question ${state.currentIndex + 1} sur ${state.questions.length}`;
  elements.questionText.textContent = target.type === "continent" || target.type === "ocean"
    ? `${label} ?`
    : label;
  prompt.textContent = target.type === "country"
    ? "Trouve ce pays…"
    : target.type === "countryCapital"
      ? "Dans quel pays se trouve cette capitale ?"
    : target.type === "departments"
      ? "Trouve ce département…"
      : target.type === "capitals"
        ? "Dans quel département se trouve ce chef-lieu ?"
      : target.type === "departmentNumbers"
        ? "Trouve le département portant ce numéro…"
      : target.type === "regions"
        ? "Trouve cette région…"
        : "Où se trouve…";
  elements.progressBar.style.width = `${(state.currentIndex / state.questions.length) * 100}%`;
  const answered = state.answeredQuestions.has(state.currentIndex);
  showFeedback(answered ? "Question déjà réussie ✔" : "Choisis une zone sur la carte", answered ? "success" : "");
  countryLayer.selectAll(".country")
    .classed("is-correct", false)
    .classed("is-muted", state.mode === "countries" && state.continent
      && state.countryScope === "continent"
      ? (country) => country.properties.continent !== state.continent
      : false);
  oceanLayer.selectAll(".ocean").classed("is-correct", false);
  franceLayer.selectAll(".france-zone").classed("is-correct", false).classed("is-hovered", false);
  state.locked = answered;
  updateHelpButton();
  elements.previousQuestion.disabled = state.currentIndex === 0;
  elements.nextQuestion.textContent = state.currentIndex === state.questions.length - 1
    ? "Terminer →"
    : "Suivante →";
  if (answered && state.mode === "countries") {
    countryLayer.selectAll(".country")
      .classed("is-correct", (country) => country.id === target.id);
  } else if (answered) {
    markCorrect(target.id, target.type);
  }
  renderDiscoveryHistory();
}

function nextQuestion(manual = false) {
  window.clearTimeout(transitionTimer);
  if (manual && state.currentIndex === state.questions.length - 1) {
    finishGame();
    return;
  }
  state.currentIndex += 1;
  if (state.currentIndex >= state.questions.length) {
    finishGame();
    return;
  }
  displayQuestion();
  saveCurrentGame();
}

function cycleHelp() {
  if (!state.playing || state.locked) return;
  state.helpLevel = (state.helpLevel + 1) % 3;
  updateHelpButton();
  renderHelp();
}

function updateHelpButton() {
  elements.help.disabled = state.locked;
  elements.help.textContent = state.helpLevel === 0
    ? "💡 Un indice large"
    : state.helpLevel === 1
      ? "💡 Préciser l’indice"
      : "↺ Masquer l’indice";
}

function renderHelp() {
  helpLayer.selectAll("*").remove();
  if (!state.playing || state.helpLevel === 0) return;
  const target = currentTarget();
  const geometry = targetGeometry(target);
  if (!geometry) return;
  const center = projection(d3.geoCentroid(geometry));
  if (!center || center.some((value) => !Number.isFinite(value))) return;
  const radius = Math.min(width, height) * (state.helpLevel === 1 ? 0.24 : 0.1);
  const offsetDistance = radius * (state.helpLevel === 1 ? 0.55 : 0.3);
  const offsetX = state.helpOffset[0] * offsetDistance;
  const offsetY = state.helpOffset[1] * offsetDistance;
  helpLayer.append("circle")
    .attr("class", `help-zone help-level-${state.helpLevel}`)
    .attr("cx", center[0] + offsetX)
    .attr("cy", center[1] + offsetY)
    .attr("r", radius);
}

function targetGeometry(target) {
  if (!target) return null;
  if (target.type === "continent") {
    return {
      type: "FeatureCollection",
      features: countries.filter((country) => country.properties.continent === target.id),
    };
  }
  if (target.type === "ocean") {
    const ocean = oceanZones.find((item) => item.id === target.id);
    return ocean ? { type: "MultiPolygon", coordinates: ocean.coordinates.map((ring) => [ring]) } : null;
  }
  if (target.type === "country" || target.type === "countryCapital") {
    return countries.find((country) => country.id === target.id) || null;
  }
  if (target.type === "regions") return franceRegions.find((region) => region.id === target.id) || null;
  return franceDepartments.find((department) => department.id === target.id) || null;
}

function previousQuestion() {
  window.clearTimeout(transitionTimer);
  if (state.currentIndex === 0) return;
  state.currentIndex -= 1;
  displayQuestion();
  saveCurrentGame();
}

function finishGame() {
  window.clearTimeout(transitionTimer);
  state.playing = false;
  state.locked = false;
  elements.playing.hidden = true;
  elements.results.hidden = false;
  elements.finalScore.textContent = `${state.score} / ${state.questions.length}`;
  elements.progressBar.style.width = "100%";
  elements.resultCopy.textContent = state.mistakes === 0
    ? "Sans aucune erreur : tu es un vrai expert du globe !"
    : state.mistakes <= 3
      ? "Belle exploration, tu connais déjà très bien la planète."
      : "Chaque essai t’aide à mieux connaître le monde. Continue !";
  elements.mistakeSummary.textContent = `${state.mistakes} tentative${state.mistakes > 1 ? "s" : ""} à corriger — ${state.attempts} clic${state.attempts > 1 ? "s" : ""} au total.`;
  elements.hint.textContent = "Continue à explorer librement";
  countryLayer.selectAll(".country").classed("is-correct", false).classed("is-muted", false);
  oceanLayer.selectAll(".ocean").classed("is-correct", false);
  franceLayer.selectAll(".france-zone").classed("is-correct", false);
  removeSavedGame(state.mode);
  celebrate(72);
}

function showSetup() {
  saveCurrentGame();
  window.clearTimeout(transitionTimer);
  state.playing = false;
  state.locked = false;
  elements.setup.hidden = false;
  elements.playing.hidden = true;
  elements.results.hidden = true;
  elements.hint.textContent = "Survole une zone puis clique pour répondre";
  countryLayer.selectAll(".country").classed("is-correct", false).classed("is-muted", false);
  oceanLayer.selectAll(".ocean").classed("is-correct", false);
  franceLayer.selectAll(".france-zone").classed("is-correct", false);
  state.foundCountries.clear();
  state.foundFranceZones.clear();
  redrawCountryLabels();
  redrawFoundFranceLabels();
  renderDiscoveryHistory();
  updateResumeButton();
}

function gameStorageKey(mode) {
  return `atlas-game-${mode}`;
}

function saveCurrentGame() {
  if (!state.playing || state.questions.length === 0) return;
  const snapshot = {
    mode: state.mode,
    continent: state.continent,
    countryChallenge: state.countryChallenge,
    countryScope: state.countryScope,
    franceLevel: state.franceLevel,
    showFranceCapitals: state.showFranceCapitals,
    showCountryNamesOnHover: state.showCountryNamesOnHover,
    questions: state.questions,
    currentIndex: state.currentIndex,
    score: state.score,
    attempts: state.attempts,
    mistakes: state.mistakes,
    answeredQuestions: [...state.answeredQuestions],
    foundCountries: [...state.foundCountries],
    foundFranceZones: [...state.foundFranceZones],
  };
  localStorage.setItem(gameStorageKey(state.mode), JSON.stringify(snapshot));
}

function loadSavedGame(mode) {
  const raw = localStorage.getItem(gameStorageKey(mode));
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    return saved.mode === mode && Array.isArray(saved.questions) ? saved : null;
  } catch {
    localStorage.removeItem(gameStorageKey(mode));
    return null;
  }
}

function removeSavedGame(mode) {
  localStorage.removeItem(gameStorageKey(mode));
  updateResumeButton();
}

function updateResumeButton() {
  const mode = getSelectedMode();
  elements.resume.hidden = !loadSavedGame(mode);
}

function resumeGame() {
  const saved = loadSavedGame(getSelectedMode());
  if (!saved) return;
  document.querySelector(`input[name="mode"][value="${saved.mode}"]`).checked = true;
  elements.continentSelect.value = saved.continent;
  elements.countryChallengeSelect.value = saved.countryChallenge || "countries";
  elements.countryScopeSelect.value = saved.countryScope || "continent";
  elements.franceLevelSelect.value = saved.franceLevel;
  elements.showCapitalsCheckbox.checked = saved.showFranceCapitals;
  elements.showCountryHoverCheckbox.checked = saved.showCountryNamesOnHover;
  updateCountControl(false);
  resetMapCamera();
  state.questions = saved.questions;
  state.currentIndex = saved.currentIndex;
  state.score = saved.score;
  state.attempts = saved.attempts;
  state.mistakes = saved.mistakes;
  state.answeredQuestions = new Set(saved.answeredQuestions);
  state.foundCountries = new Set(saved.foundCountries);
  state.foundFranceZones = new Set(saved.foundFranceZones || []);
  state.playing = true;
  elements.setup.hidden = true;
  elements.results.hidden = true;
  elements.playing.hidden = false;
  elements.score.textContent = String(state.score);
  elements.attempts.textContent = String(state.attempts);
  elements.modeLabel.textContent = state.mode === "regions"
    ? "Continents & océans"
    : state.mode === "countries"
      ? getCountryModeLabel()
      : `France — ${state.franceLevel === "regions"
        ? "régions"
        : state.franceLevel === "capitals"
          ? "chefs-lieux"
          : state.franceLevel === "departmentNumbers"
            ? "numéros de département"
            : "départements"}`;
  focusSelectedContinent();
  renderMap();
  displayQuestion();
  scrollToMobileGame();
}

function scrollToMobileGame() {
  if (!window.matchMedia("(max-width: 760px)").matches) return;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderDiscoveryHistory() {
  const visible = state.playing;
  elements.discoveryHistory.hidden = !visible;
  if (!visible) return;
  elements.discoveryTitle.textContent = getDiscoveryTitle();
  const discoveries = [...state.answeredQuestions]
    .sort((a, b) => a - b)
    .map((index) => state.questions[index])
    .filter(Boolean);
  elements.discoveryCount.textContent = String(discoveries.length);
  elements.discoveryList.replaceChildren(...discoveries.map((question) => {
    const item = document.createElement("li");
    const code = document.createElement("strong");
    const name = document.createElement("span");
    const { prefix, suffix } = getDiscoveryText(question);
    code.textContent = prefix;
    name.textContent = suffix;
    item.append(code, name);
    return item;
  }));
}

function getDiscoveryTitle() {
  if (state.mode === "regions") return "Zones trouvées";
  if (state.mode === "countries") {
    return state.countryChallenge === "capitals" ? "Capitales trouvées" : "Pays trouvés";
  }
  return state.franceLevel === "departmentNumbers"
    ? "Départements trouvés"
    : state.franceLevel === "capitals"
      ? "Chefs-lieux trouvés"
      : state.franceLevel === "regions"
        ? "Régions trouvées"
        : "Départements trouvés";
}

function getDiscoveryText(question) {
  if (question.type === "countryCapital") {
    const country = countries.find((item) => item.id === question.id);
    return { prefix: question.label, suffix: country?.properties.name || "" };
  }
  if (question.type === "departmentNumbers") {
    const department = franceDepartments.find((item) => item.id === question.id);
    return { prefix: question.label, suffix: department?.properties.name || "" };
  }
  if (question.type === "capitals") {
    const department = franceDepartments.find((item) => item.id === question.id);
    return { prefix: question.label, suffix: department?.properties.name || "" };
  }
  return { prefix: question.label, suffix: "" };
}

function celebrate(amount = 44) {
  const bounds = elements.svg.node().getBoundingClientRect();
  for (let index = 0; index < amount; index += 1) {
    const piece = document.createElement("i");
    piece.className = "confetti";
    piece.style.left = `${bounds.left + bounds.width * (0.25 + Math.random() * 0.5)}px`;
    piece.style.top = `${bounds.top + bounds.height * (0.18 + Math.random() * 0.24)}px`;
    piece.style.background = ["#7188ef", "#f6bd5e", "#78ca9e", "#e9849b", "#8ecfea"][index % 5];
    piece.style.setProperty("--drift", `${(Math.random() - 0.5) * 210}px`);
    piece.style.setProperty("--spin", `${Math.random() * 760 - 380}deg`);
    piece.style.animationDelay = `${Math.random() * 180}ms`;
    piece.style.animationDuration = `${1150 + Math.random() * 450}ms`;
    elements.confetti.append(piece);
    window.setTimeout(() => piece.remove(), 1800);
  }
}

function setView(view) {
  if (state.mode === "france" && view === "globe") return;
  state.view = view;
  document.querySelectorAll(".view-button").forEach((button) => {
    const active = button.dataset.view === view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  elements.globeHelp.hidden = view !== "globe" || state.mode === "france";
  elements.globeControls.hidden = view !== "globe" || state.mode === "france";
  svgNode.classList.toggle("is-pannable", view !== "globe" && state.zoom > 1);
  renderMap();
}

function getMapPoint(clientX, clientY) {
  const bounds = svgNode.getBoundingClientRect();
  return [
    (clientX - bounds.left) * width / bounds.width,
    (clientY - bounds.top) * height / bounds.height,
  ];
}

function getFlatZoomCenter() {
  if (state.mode === "france") {
    return [width / 2, (65 + height - 45) / 2];
  }
  const translate = projection.translate();
  return [translate[0] - state.pan[0], translate[1] - state.pan[1]];
}

function setZoom(zoom, focalPoint = [width / 2, height / 2], zoomOrigin = null) {
  const nextZoom = Math.max(0.75, Math.min(10, Math.round(zoom * 100) / 100));
  const previousZoom = zoomOrigin?.zoom ?? state.zoom;
  const previousPan = zoomOrigin?.pan ?? [...state.pan];
  const previousFocalPoint = zoomOrigin?.point ?? focalPoint;
  if (state.view !== "globe" && previousZoom > 0) {
    state.pan = zoomPanAroundPoint(
      previousPan,
      previousFocalPoint,
      focalPoint,
      nextZoom / previousZoom,
      getFlatZoomCenter(),
    );
  }
  state.zoom = nextZoom;
  if (state.zoom <= 1) state.pan = [0, 0];
  elements.zoomReset.textContent = `${Math.round(state.zoom * 100)} %`;
  elements.zoomOut.disabled = state.zoom <= 0.75;
  elements.zoomIn.disabled = state.zoom >= 10;
  svgNode.classList.toggle("is-pannable", state.view !== "globe" && state.zoom > 1);
  renderMap();
  if (state.view !== "globe") {
    const limits = getFlatPanLimits();
    const constrainedPan = [
      Math.max(limits.minX, Math.min(limits.maxX, state.pan[0])),
      Math.max(limits.minY, Math.min(limits.maxY, state.pan[1])),
    ];
    if (constrainedPan[0] !== state.pan[0] || constrainedPan[1] !== state.pan[1]) {
      state.pan = constrainedPan;
      renderMap();
    }
  }
}

function resetMapCamera() {
  state.zoom = 1;
  state.pan = [0, 0];
  elements.zoomReset.textContent = "100 %";
  elements.zoomOut.disabled = false;
  elements.zoomIn.disabled = false;
  svgNode.classList.remove("is-pannable");
}

function rotateGlobe(direction, step = 8) {
  if (state.view !== "globe") return;

  const movement = {
    up: [0, step],
    down: [0, -step],
    left: [-step, 0],
    right: [step, 0],
  }[direction];

  if (!movement) return;
  state.rotation = [
    state.rotation[0] + movement[0],
    Math.max(-70, Math.min(70, state.rotation[1] + movement[1])),
  ];
  projection.rotate(state.rotation);
  redrawPaths();
}

function recenterMap() {
  state.pan = [0, 0];
  focusSelectedContinent();
  renderMap();
}

function getWorldRotation() {
  const country = countries.find((item) => item.id === state.originCountry);
  if (!country?.properties.coordinates) return [-8, -18];
  const [latitude, longitude] = country.properties.coordinates;
  return [-longitude, -latitude];
}

function getFlatMapRotation() {
  if (state.mode === "countries" && state.countryScope === "continent") return [0, 0, 0];
  const country = countries.find((item) => item.id === state.originCountry);
  if (!country?.properties.coordinates) return [0, 0, 0];
  return [-country.properties.coordinates[1], 0, 0];
}

function getCountryModeLabel() {
  const challenge = state.countryChallenge === "capitals" ? "Capitales" : "Pays";
  const scope = state.countryScope === "world"
    ? "monde entier"
    : continentFormLabels[state.continent];
  return `${challenge} — ${scope}`;
}

function populateOriginCountries() {
  const previousCountry = localStorage.getItem("atlas-origin-country");
  const options = [...countries]
    .sort((a, b) => a.properties.name.localeCompare(b.properties.name, "fr"))
    .map((country) => {
      const option = document.createElement("option");
      option.value = country.id;
      option.textContent = country.properties.name;
      return option;
    });
  elements.originCountrySelect.append(...options);
  elements.originCountrySelect.value = countries.some((country) => country.id === previousCountry)
    ? previousCountry
    : "FRA";
  state.originCountry = elements.originCountrySelect.value;
}

function bindGlobeDrag() {
  let startRotation = null;
  let startPoint = null;
  let startPan = null;
  elements.svg.call(d3.drag()
    .on("start", (event) => {
      const canPanFlat = state.view !== "globe" && state.zoom > 1;
      if (event.sourceEvent?.touches?.length > 1) {
        startPoint = null;
        startPan = null;
        return;
      }
      if (state.view !== "globe" && !canPanFlat) return;
      startRotation = state.view === "globe" ? [...state.rotation] : null;
      startPan = canPanFlat ? [...state.pan] : null;
      startPoint = [event.x, event.y];
      elements.tooltip.hidden = true;
      zoneLeave();
    })
    .on("drag", (event) => {
      if (event.sourceEvent?.touches?.length > 1) {
        startPoint = null;
        startPan = null;
        return;
      }
      if (!startPoint) return;
      const deltaX = event.x - startPoint[0];
      const deltaY = event.y - startPoint[1];
      if (Math.abs(deltaX) + Math.abs(deltaY) < 3) return;
      state.dragging = true;
      if (state.view !== "globe") {
        const limits = getFlatPanLimits();
        state.pan = [
          Math.max(limits.minX, Math.min(limits.maxX, startPan[0] + deltaX)),
          Math.max(limits.minY, Math.min(limits.maxY, startPan[1] + deltaY)),
        ];
        renderMap();
        return;
      }
      const sensitivity = 0.35;
      state.rotation = [
        startRotation[0] + deltaX * sensitivity,
        Math.max(-70, Math.min(70, startRotation[1] - deltaY * sensitivity)),
      ];
      projection.rotate(state.rotation);
      redrawPaths();
    })
    .on("end", () => {
      if (!state.dragging) {
        startPoint = null;
        startPan = null;
        return;
      }
      window.setTimeout(() => { state.dragging = false; }, 30);
      startPoint = null;
      startPan = null;
    }));
}

function getFlatPanLimits() {
  let geometry = { type: "Sphere" };
  if (state.mode === "france") {
    geometry = { type: "FeatureCollection", features: getFranceZones() };
  } else if (state.mode === "countries" && state.countryScope === "continent") {
    geometry = focusGeometry(continentMapFocus[state.continent].bounds);
  }

  const bounds = path.bounds(geometry);
  const unshiftedBounds = [
    [bounds[0][0] - state.pan[0], bounds[0][1] - state.pan[1]],
    [bounds[1][0] - state.pan[0], bounds[1][1] - state.pan[1]],
  ];
  const padding = 24;
  return {
    minX: padding - unshiftedBounds[1][0],
    maxX: width - padding - unshiftedBounds[0][0],
    minY: padding - unshiftedBounds[1][1],
    maxY: height - padding - unshiftedBounds[0][1],
  };
}

elements.form.addEventListener("change", (event) => {
  if (event.target.name === "mode" || event.target === elements.continentSelect
    || event.target === elements.franceLevelSelect
    || event.target === elements.showCapitalsCheckbox
    || event.target === elements.showCountryHoverCheckbox
    || event.target === elements.showContinentHoverCheckbox
    || event.target === elements.showOceanHoverCheckbox
    || event.target === elements.countryChallengeSelect
    || event.target === elements.countryScopeSelect) {
    updateCountControl();
    if (event.target.name === "mode" || event.target === elements.franceLevelSelect
      || event.target === elements.continentSelect || event.target === elements.countryScopeSelect) {
      resetMapCamera();
    }
    updateResumeButton();
    if (state.mode === "france") setView("flat");
    focusSelectedContinent();
    renderMap();
  }
});
document.querySelector(".brand").addEventListener("click", (event) => {
  event.preventDefault();
  saveCurrentGame();
  showSetup();
  if (window.matchMedia("(max-width: 760px)").matches) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});
elements.originCountrySelect.addEventListener("change", () => {
  state.originCountry = elements.originCountrySelect.value;
  localStorage.setItem("atlas-origin-country", state.originCountry);
  const origin = countries.find((country) => country.id === state.originCountry);
  if (origin && state.mode === "countries" && state.countryScope === "continent") {
    elements.continentSelect.value = origin.properties.continent;
    updateCountControl();
  }
  state.pan = [0, 0];
  focusSelectedContinent();
  renderMap();
});

function getFranceZones() {
  return state.franceLevel === "regions" ? franceRegions : franceDepartments;
}

function redrawCountryLabels() {
  renderCountryLabels();
}

function renderCountryLabels() {
  const selection = labelLayer.selectAll(".country-label")
    .data(state.mode === "countries"
      ? countries.filter((country) => state.foundCountries.has(country.id))
      : [], (country) => country.id)
    .join("g")
    .attr("class", "country-label");

  selection.selectAll("line")
    .data((country) => [country])
    .join("line")
    .attr("class", "country-label-link");
  selection.selectAll("circle")
    .data((country) => [country])
    .join("circle")
    .attr("class", "country-label-anchor")
    .attr("r", 1.8);
  selection.selectAll("text")
    .data((country) => [country])
    .join("text")
    .attr("text-anchor", "middle")
    .attr("data-full-text", (country) => state.countryChallenge === "capitals"
      ? country.properties.capital
      : country.properties.name)
    .text(function labelText() {
      return d3.select(this).attr("data-full-text");
    });
  spreadMapLabels(selection, 18);
}

function spreadMapLabels(selection, gap = 12) {
  const placed = [];
  selection.each(function labelPosition() {
    const element = d3.select(this);
    const country = element.datum();
    const mainlandFrance = state.view === "flat" && country.id === "FRA"
      ? projection([
        country.properties.coordinates[1],
        country.properties.coordinates[0],
      ])
      : null;
    const [baseX, baseY] = mainlandFrance || path.centroid(country);
    if (!Number.isFinite(baseX) || !Number.isFinite(baseY)) {
      element.attr("display", "none");
      return;
    }
    element.attr("display", null);
    const textElement = element.select("text");
    const fullText = textElement.attr("data-full-text");
    const displayText = fullText.length > 22 ? fullText.slice(0, 21) + "…" : fullText;
    textElement.attr("data-full-text", fullText).text(displayText);
    textElement.selectAll("title").data([fullText]).join("title").text((text) => text);
    const estimatedWidth = Math.min(105, Math.max(18, displayText.length * 4.8));
    const height = 11;
    const offsets = [[0, 0]];
    for (let radius = 1; radius <= 5; radius += 1) {
      for (let angle = 0; angle < 12; angle += 1) {
        const radians = (angle / 12) * Math.PI * 2;
        offsets.push([
          Math.cos(radians) * radius * 14,
          Math.sin(radians) * radius * 9,
        ]);
      }
    }
    const position = offsets.map(([x, y]) => [baseX + x, baseY + y])
      .find(([x, y]) => placed.every((box) =>
        x + estimatedWidth / 2 + gap < box.x - box.width / 2
        || x - estimatedWidth / 2 - gap > box.x + box.width / 2
        || y + height / 2 + gap < box.y - box.height / 2
        || y - height / 2 - gap > box.y + box.height / 2
      )) || [baseX, baseY];
    element.attr("transform", `translate(${position[0]} ${position[1]})`);
    element.select("line")
      .attr("x1", baseX - position[0])
      .attr("y1", baseY - position[1])
      .attr("x2", 0)
      .attr("y2", 0)
      .attr("display", position[0] === baseX && position[1] === baseY ? "none" : null);
    element.select("circle")
      .attr("cx", baseX - position[0])
      .attr("cy", baseY - position[1])
      .attr("display", position[0] === baseX && position[1] === baseY ? "none" : null);
    placed.push({ x: position[0], y: position[1], width: estimatedWidth, height });
  });
}

function redrawFoundFranceLabels() {
  const zones = state.mode === "france" && state.franceLevel !== "regions"
    ? franceDepartments.filter((zone) => state.foundFranceZones.has(zone.id))
    : [];
  labelLayer.selectAll(".found-france-label")
    .data(zones, (zone) => zone.id)
    .join("text")
    .attr("class", "found-france-label")
    .attr("x", (zone) => path.centroid(zone)[0])
    .attr("y", (zone) => path.centroid(zone)[1] - 4)
    .text((zone) => getFoundFranceLabel(zone));
}

function getFoundFranceLabel(zone) {
  return state.franceLevel === "departmentNumbers" ? zone.id : zone.properties.name;
}

function shouldShowFranceLabels() {
  return state.showFranceCapitals;
}

function getFranceLabel(zone) {
  if (state.franceLevel === "regions" || state.franceLevel === "departments") {
    return zone.properties.capital;
  }
  return zone.properties.name;
}
elements.count.addEventListener("input", updateRangeFill);
elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  startGame();
});
elements.quit.addEventListener("click", showSetup);
elements.settings.addEventListener("click", showSetup);
elements.replay.addEventListener("click", startGame);
elements.resume.addEventListener("click", resumeGame);
elements.previousQuestion.addEventListener("click", previousQuestion);
elements.nextQuestion.addEventListener("click", () => nextQuestion(true));
elements.help.addEventListener("click", cycleHelp);
elements.fullscreen.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen();
    }
  } catch {
    showFeedback("Le mode plein écran n’est pas disponible ici.", "error");
  }
});
document.querySelectorAll(".view-button").forEach((button) =>
  button.addEventListener("click", () => setView(button.dataset.view)));
elements.reset.addEventListener("click", () => {
  recenterMap();
});
elements.zoomOut.addEventListener("click", () => setZoom(state.zoom - 0.25));
elements.zoomIn.addEventListener("click", () => setZoom(state.zoom + 0.25));
elements.zoomReset.addEventListener("click", () => setZoom(1));
svgNode.addEventListener("wheel", (event) => {
  event.preventDefault();
  setZoom(
    state.zoom + (event.deltaY < 0 ? 0.15 : -0.15),
    getMapPoint(event.clientX, event.clientY),
  );
}, { passive: false });
bindPinchZoom();

function bindPinchZoom() {
  let startDistance = null;
  let startZoom = 1;
  let startOrigin = null;
  const distance = (touches) => Math.hypot(
    touches[0].clientX - touches[1].clientX,
    touches[0].clientY - touches[1].clientY,
  );
  const midpoint = (touches) => getMapPoint(
    (touches[0].clientX + touches[1].clientX) / 2,
    (touches[0].clientY + touches[1].clientY) / 2,
  );
  svgNode.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 2) return;
    event.preventDefault();
    startDistance = distance(event.touches);
    startZoom = state.zoom;
    startOrigin = {
      zoom: state.zoom,
      pan: [...state.pan],
      point: midpoint(event.touches),
    };
    state.dragging = true;
  }, { passive: false });
  svgNode.addEventListener("touchmove", (event) => {
    if (event.touches.length !== 2 || !startDistance) return;
    event.preventDefault();
    setZoom(
      startZoom * distance(event.touches) / startDistance,
      midpoint(event.touches),
      startOrigin,
    );
  }, { passive: false });
  svgNode.addEventListener("touchend", (event) => {
    if (event.touches.length < 2) {
      startDistance = null;
      startOrigin = null;
    }
    window.setTimeout(() => { state.dragging = false; }, 30);
  });
  svgNode.addEventListener("touchcancel", () => {
    startDistance = null;
    startOrigin = null;
    state.dragging = false;
  });
}
elements.globeControls.querySelectorAll("[data-direction]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.direction === "reset") {
      recenterMap();
    } else {
      rotateGlobe(button.dataset.direction);
    }
  });
});
window.addEventListener("keydown", (event) => {
  if (state.view !== "globe" || ["INPUT", "SELECT"].includes(event.target.tagName)) return;
  const direction = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
  }[event.key];
  if (!direction) return;
  event.preventDefault();
  rotateGlobe(direction);
});
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(renderMap, 100);
});

if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.warn("L’installation hors ligne est indisponible.", error);
  });
}

bindGlobeDrag();
populateOriginCountries();
updateCountControl();
resetMapCamera();
focusSelectedContinent();
updateResumeButton();
renderMap();
