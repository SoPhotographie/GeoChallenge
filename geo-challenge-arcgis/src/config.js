// Configuration du prototype.
// Collez ici les URL REST de vos Feature Layers ArcGIS Online.
// Chaque URL doit pointer vers une couche (ex. .../FeatureServer/0).
export const config = {
  // Facultatif pour un fond de carte ArcGIS premium / quotas maîtrisés.
  // Créez une API key dans ArcGIS Developers et définissez VITE_ARCGIS_API_KEY
  apiKey: import.meta.env.VITE_ARCGIS_API_KEY || "",

  // URL publique ou accessible à l'utilisateur de la couche des villes.
  // Champs attendus : nom (ou NAME), population (ou POPULATION), longitude/latitude
  // OU géométrie ponctuelle. Ajustez les noms de champs ci-dessous.
  citiesLayerUrl: "",
  cityNameField: "nom",
  cityPopulationField: "population",
  minimumPopulation: 20000,

  // Couche polygonale des départements, y compris les territoires ultramarins
  // si votre source les contient.
  departmentsLayerUrl: "",
  departmentNameField: "nom",
  departmentCodeField: "code",

  // WKID utilisé pour les calculs planaires de distance des polygones.
  // Lambert-93 convient à la métropole ; pour les DOM-TOM, préférez des
  // géométries dans leur projection locale ou une mesure géodésique adaptée.
  departmentDistanceWkid: 2154
};