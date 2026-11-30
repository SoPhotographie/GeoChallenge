# Géo Challenge France — prototype ArcGIS

Prototype Vite + ArcGIS Maps SDK for JavaScript. Deux modes :
- Villes : clic accepté à 5 km ou moins du point de référence.
- Départements : clic accepté à l'intérieur du polygone ; sinon distance au polygone.

## 1. Prérequis

- Node.js 20 ou plus récent
- Un compte ArcGIS Online avec le droit de publier des couches d'entités hébergées
- Deux Feature Layers accessibles par l'application (publics, ou accessibles via une authentification configurée)

## 2. Préparer les couches dans ArcGIS Online

Publiez deux couches d'entités hébergées depuis des GeoJSON, shapefiles ou fichiers de géodatabase.

### Couche des villes

Une entité ponctuelle par ville, avec au minimum :
- `nom` : nom de la ville
- `population` : population (numérique)
- géométrie : point représentatif de la ville (idéalement coordonnées du centre ou de la mairie)

Le jeu filtre par défaut `population >= 20000`. Le seuil est modifiable dans `src/config.js`.

### Couche des départements

Une entité polygonale par département / collectivité, avec :
- `nom` : nom affiché
- `code` : code département ou territoire
- géométrie : polygone du territoire

Pour le périmètre « France entière », vérifiez que la source inclut bien les départements et collectivités ultramarins que vous souhaitez faire jouer. La notion de département ne recouvre pas exactement tous les territoires ultramarins : adaptez la couche à votre périmètre.

Dans ArcGIS Online : Contenu > Nouvel élément > votre fichier > publier en tant que couche d'entités hébergée. La documentation Esri détaille la publication depuis GeoJSON :
https://doc.arcgis.com/fr/arcgis-online/manage-data/publish-features.htm

## 3. Configurer le prototype

Copiez les URL REST des couches (format généralement `https://servicesX.arcgis.com/.../arcgis/rest/services/Nom/FeatureServer/0`) dans `src/config.js` :

```js
citiesLayerUrl: "URL_DE_LA_COUCHE_VILLES",
departmentsLayerUrl: "URL_DE_LA_COUCHE_DEPARTEMENTS",
```

Vérifiez les noms des champs dans `src/config.js` :
- `cityNameField`
- `cityPopulationField`
- `departmentNameField`
- `departmentCodeField`

Les noms de champs ArcGIS sont souvent normalisés en majuscules ou sans accents ; la recherche de champ du prototype ne tient pas compte de la casse.

### API key et authentification

Le fond de carte utilise `arcgis/topographic`. Pour un usage durable, créez une API key dans ArcGIS Developers et ajoutez-la dans `.env` à partir de `.env.example`.

Une API key ne donne pas accès à des couches privées. Pour des Feature Layers privés, il faudra ajouter une authentification OAuth ArcGIS Online (application enregistrée) ou rendre les couches accessibles aux utilisateurs visés. Ne placez jamais un mot de passe ou un secret utilisateur dans le code source.

## 4. Installer et lancer

```bash
npm install
cp .env.example .env
# renseignez VITE_ARCGIS_API_KEY si nécessaire
npm run dev
```

Ouvrez l'adresse locale affichée par Vite.

Pour générer le site :
```bash
npm run build
npm run preview
```

Le contenu final à publier se trouve dans `dist/`.

## 5. Règles et limites du prototype

- Les villes sont validées par distance géodésique à vol d'oiseau (seuil inclusif de 5 km).
- Les départements sont validés par inclusion du point dans le polygone.
- Si le clic est à l'extérieur, le prototype calcule une distance planaire après projection en EPSG:2154 (Lambert-93). Cette projection est adaptée à la métropole, pas à l'ensemble des DOM-TOM. Pour une mesure correcte partout, il faudra utiliser une projection locale par territoire ou calculer la distance géodésique au contour.
- La couche départementale doit contenir les géométries nécessaires à la vérification. Si les géométries sont complexes, la couche peut être volumineuse.
- Les données sont interrogées au démarrage et conservées en mémoire pendant la session. Le prototype charge les pages de 1 000 entités.
- Le score est local à la partie. Le meilleur score est enregistré dans `localStorage` par mode.
- L'application est un prototype pédagogique, pas un service de quiz multi-utilisateurs.

## 6. Évolutions recommandées

1. Authentification OAuth ArcGIS Online pour les couches privées.
2. Calcul géodésique des distances aux départements avec stratégie de projection adaptée à chaque territoire.
3. Gestion des territoires ultramarins et des cas particuliers (collectivités, Corse, métropole).
4. Mode entraînement, indices, difficulté, classement et sauvegarde des parties.
5. Contrôle de qualité des points de villes (coordonnées de mairie plutôt que centroïdes de communes si souhaité).
