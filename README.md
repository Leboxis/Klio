# Klio

Client personnel Infomaniak kDrive 120 Hz — cœur Rust (`klio-core`) + interface **React Native (Expo SDK 58)** & **SwipeUI** (`lucide-react-native`, Uniwind, Reanimated, FlashList).

## Architecture

- **`klio-core/`** : Cœur Rust compilé en bibliothèque statique iOS (`KlioCoreFFI.xcframework` via UniFFI) et exposé via un pont JSON-RPC + proxy HTTP localhost :
  - Client HTTP/2 Infomaniak kDrive v2 & v3 complet (navigation, recherche multi-cibles et croisement de tags `ET`/`OU`, mutations avec annulation `POST /cancel`, liens publics, commentaires, versions, statistiques, administration, corbeille, réveil automatique sur `503`).
  - Cache persistant `redb` (Stale-While-Revalidate instantané au lancement).
  - Cache de miniatures 2 niveaux (RAM LRU + disque) servi sur `/thumb/{file_id}` pour un affichage direct `expo-image` sans sérialisation base64.
  - Proxy HTTP `127.0.0.1` avec gestion `206 Partial Content` (Range) et parseur MP4/MOV `moov` natif.
- **`modules/klio-core/`** : Module natif Expo local (`KlioCoreModule`) reliant `KlioCoreFFI.xcframework` à React Native (zéro SwiftUI).
- **`app/` & `src/` & `components/swipeui/`** : Interface React Native + Expo Router + SwipeUI (thème Cupertino calibré neutre clair/sombre + bleu cobalt kDrive) :
  - Barre d'onglets flottante translucide **Accueil**, **Favoris**, **Tags**, **Réglages**.
  - Modes Grille (`2×` / `3×` / `4×`) et Liste virtualisés via `FlashList`, sélection multiple, recherche instantanée, et barre d'annulation (Undo).
  - Visionneuse plein écran swipeable (zoom photo, GIF animés, lecteur `expo-video` avec PiP et streaming 206 Range).
  - Inspecteur de fichier complet (liens publics, tags, versions, commentaires, détails techniques), gestionnaire de transferts, corbeille et statistiques stockage (`UsageMeter` & `MetricCard`).

## SideStore

Ajoutez la source suivante dans SideStore (actualisée automatiquement à chaque push sur `main`) :

```text
https://raw.githubusercontent.com/Leboxis/Klio/main/source.json
```

## Développement local

```bash
npm install
npm run typecheck
cargo test --manifest-path klio-core/Cargo.toml
python3 -m unittest discover -s scripts -p 'test_*.py'
```
