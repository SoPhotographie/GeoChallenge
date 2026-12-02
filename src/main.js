import "@arcgis/core/assets/esri/themes/light/main.css";

import "./style.css";

import esriConfig from "@arcgis/core/config.js";
import Map from "@arcgis/core/Map.js";
import MapView from "@arcgis/core/views/MapView.js";
import FeatureLayer from "@arcgis/core/layers/FeatureLayer.js";
import GraphicsLayer from "@arcgis/core/layers/GraphicsLayer.js";
import Graphic from "@arcgis/core/Graphic.js";
import Point from "@arcgis/core/geometry/Point.js";
import Polyline from "@arcgis/core/geometry/Polyline.js";
import * as geometryEngine from "@arcgis/core/geometry/geometryEngine.js";
import * as projection from "@arcgis/core/geometry/projection.js";
import { config } from "./config.js";

if (config.apiKey) esriConfig.apiKey = config.apiKey;

const $ = (id) => document.getElementById(id);
const ui = {
  mode: $("mode"), rounds: $("rounds"), start: $("start"), setup: $("setup"),
  game: $("game"), summary: $("summary"), loading: $("loading"),
  question: $("question"), help: $("question-help"), icon: $("question-icon"),
  feedback: $("feedback"), attempts: $("attempts"), number: $("question-number"),
  progress: $("progress-fill"), score: $("score"), round: $("round-label"),
  skip: $("skip"), quit: $("quit"), replay: $("replay")
};

const markerLayer = new GraphicsLayer({ title: "Vos propositions" });
const answerLayer = new GraphicsLayer({ title: "Réponse" });
const map = new Map({
  basemap: "arcgis/topo-vector"
  //layers: [markerLayer, answerLayer]
});
const view = new MapView({
  container: "viewDiv"
  map,
  //center: [2.4, 46.7],
  //zoom: 5,
  //constraints: { minZoom: 3 },
  //popup: { dockEnabled: true, dockOptions: { position: "bottom-right", breakpoint: false } }
});

let cities = [];
let departments = [];
let questionPool = [];
let current = null;
let questionIndex = 0;
let attempts = 0;
let score = 0;
let correct = 0;
let total = 10;
let busy = false;
let lastMode = "cities";

const cityLayer = config.citiesLayerUrl ? new FeatureLayer({ url: config.citiesLayerUrl, outFields: ["*"] }) : null;
const departmentLayer = config.departmentsLayerUrl ? new FeatureLayer({ url: config.departmentsLayerUrl, outFields: ["*"] }) : null;

function attr(feature, configured, alternatives) {
  const attrs = feature.attributes || {};
  const key = Object.keys(attrs).find(k => k.toLowerCase() === configured.toLowerCase());
  if (key) return attrs[key];
  for (const candidate of alternatives) {
    const found = Object.keys(attrs).find(k => k.toLowerCase() === candidate.toLowerCase());
    if (found) return attrs[found];
  }
  return null;
}

async function queryAll(layer, fields) {
  const all = [];
  let start = 0;
  const pageSize = 1000;
  while (true) {
    const q = layer.createQuery();
    q.where = "1=1";
    q.outFields = fields?.length ? fields : ["*"];
    q.returnGeometry = true;
    q.outSpatialReference = { wkid: 4326 };
    q.start = start;
    q.num = pageSize;
    const result = await layer.queryFeatures(q);
    all.push(...result.features);
    if (result.features.length < pageSize) break;
    start += result.features.length;
  }
  return all;
}

function cityFromFeature(f) {
  const name = attr(f, config.cityNameField, ["name", "nom_com", "libelle", "commune"]);
  const population = Number(attr(f, config.cityPopulationField, ["population", "pop", "population_totale"]));
  const g = f.geometry;

  if (!name || !g) return null;

  const point = g.type === "point" ? g : geometryEngine.centroid(g);

  if (!point) return null;

  return {
    name: String(name),
    population,
    point: point.clone(),
    geometry: point
  };
}

function departmentFromFeature(f) {
  const name = attr(f, config.departmentNameField, ["name", "nom", "libelle"]);
  const code = attr(f, config.departmentCodeField, ["code", "code_dept", "code_insee"]);
  if (!name || !f.geometry) return null;
  return { name: String(name), code: code == null ? "" : String(code), geometry: f.geometry.clone() };
}

async function loadData() {
  const tasks = [];
  if (cityLayer) tasks.push((async () => {
    await cityLayer.load();
    const features = await queryAll(cityLayer, ["*"]);
    cities = features.map(cityFromFeature).filter(c => c && Number.isFinite(c.population) && c.population >= config.minimumPopulation);
  })());
  if (departmentLayer) tasks.push((async () => {
    await departmentLayer.load();
    const features = await queryAll(departmentLayer, ["*"]);
    departments = features.map(departmentFromFeature).filter(Boolean);
  })());
  await Promise.all(tasks);
  if (cityLayer) map.add(cityLayer);
  if (departmentLayer) map.add(departmentLayer);
  ui.loading.classList.add("hidden");
  if (!cityLayer || !departmentLayer) {
    setFeedback("Configurez les deux URL de Feature Layer dans src/config.js pour activer les questions.", "warning");
  }
}

function setFeedback(message, type = "neutral") {
  ui.feedback.textContent = message;
  ui.feedback.className = `feedback ${type}`;
}

function shuffle(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startGame() {
  lastMode = ui.mode.value;
  const source = lastMode === "cities" ? cities : departments;
  if (!source.length) {
    setFeedback(lastMode === "cities"
      ? "Aucune ville chargée. Vérifiez la couche des villes et ses champs."
      : "Aucun département chargé. Vérifiez la couche des départements.", "warning");
    return;
  }
  total = Number(ui.rounds.value);
  questionPool = shuffle(source).slice(0, Math.min(total, source.length));
  total = questionPool.length;
  questionIndex = 0;
  score = 0;
  correct = 0;
  ui.score.textContent = "0 pts";
  ui.round.textContent = "Partie en cours";
  ui.setup.classList.add("hidden");
  ui.summary.classList.add("hidden");
  ui.game.classList.remove("hidden");
  nextQuestion();
}

function nextQuestion() {
  if (questionIndex >= total) return finishGame();
  current = questionPool[questionIndex];
  attempts = 0;
  busy = false;
  markerLayer.removeAll();
  answerLayer.removeAll();
  ui.question.textContent = current.name;
  ui.icon.textContent = lastMode === "cities" ? "⌖" : "▱";
  ui.help.textContent = lastMode === "cities"
    ? "Clique à moins de 5 km de cette ville."
    : "Clique à l'intérieur des limites de ce département.";
  ui.attempts.textContent = "0 essai";
  ui.number.textContent = `QUESTION ${questionIndex + 1} / ${total}`;
  ui.progress.style.width = `${(questionIndex / total) * 100}%`;
  setFeedback("À toi de jouer : clique sur la carte.", "neutral");
}

function updateAttempts() {
  ui.attempts.textContent = `${attempts} essai${attempts > 1 ? "s" : ""}`;
}

function addMarker(point, color = "#ef8c45") {
  markerLayer.add(new Graphic({
    geometry: point,
    symbol: { type: "simple-marker", style: "circle", color, size: 12, outline: { color: "#fff", width: 2 } }
  }));
}

function addAnswerMarker(point) {
  answerLayer.add(new Graphic({
    geometry: point,
    symbol: { type: "simple-marker", style: "diamond", color: "#22a06b", size: 14, outline: { color: "#fff", width: 2 } }
  }));
}

async function checkCity(point) {
  // geodesicDistance renvoie une distance en kilomètres pour deux points WGS84.
  const target = new Point({
    longitude: current.point.longitude,
    latitude: current.point.latitude,
    spatialReference: { wkid: 4326 }
  });
  const clickWgs84 = point.spatialReference.wkid === 4326
    ? point
    : await projection.project(point, { wkid: 4326 });
  const km = geometryEngine.geodesicDistance(clickWgs84, target, "kilometers");
  if (km <= 5) {
    addAnswerMarker(target);
    win();
  } else {
    setFeedback(`Pas encore ! Tu es à ${km.toFixed(1).replace(".", ",")} km de ${current.name}. Réessaie.`, "warning");
  }
}

async function checkDepartment(point) {
  const inside = geometryEngine.contains(current.geometry, point);
  if (inside) {
    win();
    return;
  }
  // Pour une distance en km, reprojeter le polygone et le point dans une projection métrique.
  // Lambert-93 est adapté à la métropole. Pour les territoires ultramarins, les géométries
  // doivent être calculées dans une projection locale appropriée (voir README).
  await projection.load();
  const targetWkid = config.departmentDistanceWkid;
  const projectedPolygon = current.geometry.spatialReference.wkid === targetWkid
    ? current.geometry
    : projection.project(current.geometry, { wkid: targetWkid });
  const projectedPoint = point.spatialReference.wkid === targetWkid
    ? point
    : projection.project(point, { wkid: targetWkid });
  if (!projectedPolygon || !projectedPoint) {
    setFeedback("Impossible de calculer la distance avec la projection configurée.", "warning");
    return;
  }
  const meters = geometryEngine.distance(projectedPolygon, projectedPoint, "meters");
  setFeedback(`Ce n'est pas le bon département. Le plus proche bord de ${current.name} est à ${(meters / 1000).toFixed(1).replace(".", ",")} km. Réessaie.`, "warning");
}

function win() {
  correct++;
  const earned = Math.max(50, 100 - attempts * 15);
  score += earned;
  ui.score.textContent = `${score} pts`;
  setFeedback(`Bonne réponse ! +${earned} points.`, "success");
  busy = true;
  questionIndex++;
  setTimeout(nextQuestion, 1300);
}

async function handleMapClick(event) {
  if (!current || busy || ui.game.classList.contains("hidden")) return;
  const point = event.mapPoint;
  if (!point) return;
  attempts++;
  updateAttempts();
  addMarker(point);
  busy = true;
  try {
    if (lastMode === "cities") await checkCity(point);
    else await checkDepartment(point);
  } catch (error) {
    console.error(error);
    setFeedback("Une erreur est survenue pendant la vérification. Vérifiez les géométries et les projections des couches.", "warning");
  } finally {
    if (current && !ui.feedback.classList.contains("success")) busy = false;
  }
}

function skipQuestion() {
  if (!current || busy) return;
  setFeedback(`Question passée. La bonne réponse était ${current.name}.`, "warning");
  questionIndex++;
  busy = true;
  setTimeout(nextQuestion, 900);
}

function finishGame() {
  current = null;
  ui.game.classList.add("hidden");
  ui.summary.classList.remove("hidden");
  ui.progress.style.width = "100%";
  $("final-score").textContent = `${score} points`;
  $("final-detail").textContent = `${correct} bonne(s) réponse(s) sur ${total}.`;
  ui.round.textContent = "Partie terminée";
  const bestKey = `geo-challenge-best-${lastMode}`;
  const best = Math.max(score, Number(localStorage.getItem(bestKey) || 0));
  localStorage.setItem(bestKey, String(best));
}

function quitGame() {
  current = null;
  ui.game.classList.add("hidden");
  ui.summary.classList.add("hidden");
  ui.setup.classList.remove("hidden");
  ui.round.textContent = "En attente";
  markerLayer.removeAll();
  answerLayer.removeAll();
}

ui.start.addEventListener("click", startGame);
ui.replay.addEventListener("click", startGame);
ui.skip.addEventListener("click", skipQuestion);
ui.quit.addEventListener("click", quitGame);
view.on("click", handleMapClick);

view.when().then(loadData).catch(error => {
  console.error(error);
  ui.loading.textContent = "Impossible de charger la carte ArcGIS. Vérifiez votre connexion ou votre clé API.";
  setFeedback("Erreur de chargement ArcGIS.", "warning");
});
