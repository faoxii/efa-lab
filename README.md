# EFA Lab

Simulateur 3D de la maquette « Module Amplificateur Opérationnel » (IG2I), pour réviser les TP et le CTP d'EFA2.
On câble à la souris, on règle le GBF, et l'oscilloscope affiche ce que donnerait le montage.

Le type de câble suit les prises choisies : Dupont (barrette à barrette), banane, BNC, cordon BNC vers 2 bananes (rouge puis noire) et pointe de touche pour le multimètre. Toute autre combinaison est refusée, avec la barrette à utiliser à la place.

Clic sur un câble : le retirer, le déplacer, changer sa couleur ou la valeur du composant. On peut aussi glisser une fiche vers une autre prise. Ctrl+Z annule, Ctrl+Maj+Z refait. L'onglet Bode exporte un classeur Excel : une feuille à compléter et un corrigé avec ses graphiques (pas de corrigé pendant un CTP blanc).

## Lancer

```bash
npm install
npm run dev
```

`npm run build` produit deux versions dans `dist/` :

- `efa-lab.html` : un seul fichier, qui s'ouvre par double-clic sans serveur ;
- `index.html` et `assets/` : la version du site. Un petit chargeur (`loader.js`) télécharge le code en morceaux et recommence ceux qui sont coupés en route.
`npm test` vérifie le solveur et les réponses de toutes les leçons.

## Organisation

- `src/engine/circuit.js` : solveur (analyse nodale, saturation, slew rate, produit gain-bande)
- `src/engine/acquire.js` : signaux, acquisition déclenchée, mesures, Bode
- `src/engine/meas.js` : mesures et fonctions Math de l'oscilloscope
- `src/engine/bench.js` : passage du câblage au circuit, alertes
- `src/engine/lessons.js` : leçons, solutions et réponses attendues
- `src/engine/real.js` : composants imparfaits, bruit et 50 Hz, reproductibles à partir d'un numéro
- `src/engine/exam.js` : mode panne, tirage et correction du CTP blanc
- `src/engine/ltspice.js` : export du montage en schéma LTspice (`.asc`, AOP `UniversalOpAmp2` comme au TP3)
- `src/layout.js` : géométrie de la maquette et des instruments
- `src/faces/` : façades interactives (AL 936N, 33220A, 34401A, DSO-X 2004A), partagées entre la 3D et les panneaux
- `src/scene/`, `src/ui/` : banc 3D et panneaux

## Ce qui est supposé

- **Alimentation ELC AL 936N** : modes Separate, Tracking, Series, Parallel et Standby, limitation de courant et AUX 2 à 15 V, d'après la notice.
- **Façades** : redessinées d'après photos. Les touches sans rôle dans les TP (Mod, Sweep, dB…) sont visibles mais affichent « non simulée ».
- **Oscilloscope** : façade, menus et mesures d'après le guide d'utilisation DSO-X 2000. Les libellés français sont repris des photos quand ils y figurent, traduits du manuel sinon. Les fonctions non simulées (FFT, bus série, voies logiques, déclenchements autres que Front…) sont grisées ou affichent un message.
- **Phase à l'oscilloscope** : convention du manuel, positive quand la source 2 est en retard. C'est le signe opposé de l'onglet Bode.
- **Modes d'acquisition** : ils réduisent le bruit quand les composants réels sont activés ; sinon ils ne changent que l'aspect de la trace.
- **Multimètre** : entrée I = shunt de 0,1 Ω, entrées Sense à haute impédance (Ω 4 fils).
- **Balance** : vert = borne (1) et blanc = borne (2), à vérifier sur la vraie. Prises jack de la maquette non simulées.
- **Export LTspice** : contrôlé en relisant le fichier et en comparant au solveur, pas encore ouvert dans LTspice.
- **Potentiomètres** : la barrette seule est prise comme curseur, d'après la photo. À vérifier sur la vraie maquette.
- **Cellule de pesée** : calée sur les relevés du TP1 (R0 = 1 kΩ ; sous 10 V, 1,192 mV à vide puis 53,5 µV par rondelle).
- **Composants** : valeurs choisies dans les séries normalisées E6, E12 et E24. Parfaits par défaut ; réels au choix (résistances ±1 % ou ±5 %, condensateurs ±10 %).
- **Saturation** : 1,5 V sous l'alimentation (1,2 V pour l'OP27), ordre de grandeur des datasheets. Le mode « LTspice du TP3 » sature à ±15 V.
- **Défauts des AOP** : décalage, courant de polarisation et réjection du mode commun typiques (µA741 et OP27 lus dans les datasheets du cours, TL071 en ordre de grandeur), GBW et slew rate à ±10 %.
- **Bruit et 50 Hz** : ordres de grandeur choisis (bruit de 1,2 % d'une division, secteur couplé par 0,5 pF aux entrées), pas mesurés sur le vrai banc.
- **CTP blanc** : thèmes de la liste « Méthodes à connaître pour le CTP ». Barème, durée et énoncés inventés. Le câblage est jugé sur son fonctionnement, pas sur les barrettes utilisées.
- **Courbe de Bode simulée et export LTspice** : toujours avec les valeurs marquées, sans défaut ni panne.

## Téléphone

Trois onglets : Banc, Leçon, Mesures. Sur le banc, un doigt déplace la vue, deux doigts zooment et tournent. Glisser ne règle rien : il faut toucher un potentiomètre, un bouton ou un câble pour agir dessus ; les boutons du haut cadrent la maquette ou un appareil, même au milieu d'un câble.
