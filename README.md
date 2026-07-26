# PlanDeCoupe — prototype V1

## Ouvrir l'application
Le plus simple est d'ouvrir `index.html` dans un navigateur moderne.

Pour que l'installation hors ligne fonctionne correctement, servez le dossier avec un petit serveur local :

### Sur Mac ou Windows avec Python
1. Ouvrez un terminal dans le dossier.
2. Exécutez :
   `python3 -m http.server 8000`
3. Ouvrez :
   `http://localhost:8000`

## Fonctionnalités incluses
- Panneaux et planches
- Pouces, décimales et fractions
- Épaisseur de lame
- Rotation autorisée
- Blocage de rotation lorsqu'un grain est indiqué
- Plan visuel
- Taux de perte estimé
- Sauvegarde locale
- Impression / PDF

## Limite actuelle
L'algorithme est une première heuristique. Il produit un bon plan rapidement, mais ne garantit pas encore l'optimum mathématique absolu.
