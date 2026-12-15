# Klio

Client personnel Infomaniak kDrive 120 Hz pour iOS 27 — cœur Rust (`klio-core`) + interface native SwiftUI.

## Architecture

- **`klio-core/`** : Cœur Rust compilé en bibliothèque statique iOS (`KlioCoreFFI.xcframework` via UniFFI) :
  - Client HTTP/2 Infomaniak kDrive v2 & v3 complet (navigation, recherche multi-cibles et croisement de tags `ET`/`OU`, mutations avec annulation `POST /cancel`, partages/liens publics/boîtes de dépôt, commentaires, versions, statistiques, administration, corbeille, réveil automatique sur `503`).
  - Cache persistant `redb` (Stale-While-Revalidate instantané au lancement).
  - Cache de miniatures 2 niveaux (RAM LRU + disque) sans recompression, exploitant `/preview` haute résolution pour les photos et `400×400` max API pour les vidéos.
  - Proxy HTTP `127.0.0.1` avec gestion `206 Partial Content` (Range) et parseur MP4/MOV `moov` natif pour la durée et la résolution.
  - Gestionnaire de transferts chunkés et streaming direct.
- **`Klio/`** : Frontend SwiftUI iOS 27 ProMotion 120 Hz :
  - Barre d'onglets **Accueil**, **Favoris**, **Tags**, **Réglages**.
  - Modes Grille (2/3/4 colonnes) et Liste avec préchargement anticipé et décodage `ImageIO` hors thread principal.
  - Visionneuse plein écran virtualisée (`LazyHStack`) avec zoom photo `1×–6×`, GIF animés et lecteur vidéo `AVPlayerLayer` + PiP + AirPlay.

## SideStore

Ajoutez la source suivante dans SideStore (actualisée automatiquement à chaque push sur `main`) :

```text
https://raw.githubusercontent.com/Leboxis/Klio/main/source.json
```

## Configuration au premier lancement

1. Ouvrez **Klio** sur iPhone.
2. Le numéro de Drive **`871043`** est pré-rempli (modifiable dans **Réglages**).
3. Collez votre jeton d'API Infomaniak kDrive (stocké dans le Trousseau iOS).
