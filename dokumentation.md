# GRIZZL – Echtzeit-Multiplayer-Zeichen- & Ratespiel

**GRIZZL** ist ein browserbasiertes Echtzeit-Multiplayer-Spiel (inspiriert von *Skribbl.io*), das vollständig in **TypeScript** entwickelt wurde. Ziel des Projekts war es, eine skalierbare Client-Server-Architektur mit eigener WebSocket-Kommunikation, zustandsbasierter Spiellogik und einer latenzarmen HTML5-Canvas-Engine ohne externe Spiel-Frameworks umzusetzen.

---

## Inhaltsverzeichnis

1. [Funktionen](#funktionen)
2. [Technologie-Stack](#technologie-stack)
3. [Softwarearchitektur](#softwarearchitektur)
4. [Technische Highlights](#technische-highlights)
5. [Projektstruktur](#projektstruktur)
6. [Installation & Lokaler Start](#installation--lokaler-start)

---

## Funktionen

* **Lobby- & Matchmaking-System:**
  * Erstellung öffentlicher und privater Lobbys mit dynamischer Sichtbarkeitsumschaltung.
  * *Quickplay*-Funktion für den direkten Beitritt in laufende oder wartende öffentliche Runden.
  * Paginierter *Lobby-Browser* mit Live-Status, Spieleranzahl und Direktbeitritt per Lobby-Code.
  * Automatische Host-Migration, falls der Lobby-Ersteller das Spiel verlässt, sowie Kick-Funktion.
* **Echtzeit-Zeichenengine (HTML5 Canvas):**
  * Glatte Pinselstriche durch quadratische Bézier-Interpolation und High-Frequency-Pointer-Events.
  * Farbpalette, vier Pinselgrößen sowie serverseitig synchronisiertes **Undo**, **Redo** und **Clear**.
* **Rundenbasierter Spielablauf:**
  * Mehrstufiger Spielzyklus (*Warteraum → Wortauswahl → Zeichnen → Auflösung → Siegerehrung*).
  * Zeitabhängige Punktevergabe für Ratende (schnelleres Erraten bringt mehr Punkte) sowie Bonuspunkte für den Zeichner pro richtigem Tipp.
  * Intelligente Tippfehler-Erkennung (*„ist nah dran!“*), ohne das gesuchte Wort im Chat preiszugeben.
* **Integrierter Lobby-Chat:**
  * Echtzeit-Nachrichten mit automatischer Filterung von Lösungswörtern und Schreibschutz für den aktuellen Zeichner.

---

## Technologie-Stack

| Bereich | Technologien | Einsatzzweck |
| :--- | :--- | :--- |
| **Sprache** | TypeScript (ES2022+) | Durchgängige Typsicherheit, Interfaces, Generics und Namespaces auf Client & Server |
| **Frontend** | HTML5 Canvas API, TypeScript, CSS3 | Hardwarenahes 2D-Rendering, DOM-Manipulation, Design-Tokens & responsive Grid-Layouts |
| **Backend** | Node.js, WebSockets | Event- und Request/Response-Kommunikation, Raumverwaltung & autoritative Spiellogik |
| **Bundling** | Vite / TypeScript Compiler | Schnelle Entwicklungsumgebung und modulare Builds |

---

## Softwarearchitektur

Das Projekt folgt einer **modularen Registry-Architektur**, die auf Server- und Client-Seite symmetrisch aufgebaut ist.

```text
┌─────────────────────────────────────────────────────────────┐
│                        Lobby / App                          │
│  ┌───────────────────────────────────────────────────────┐  │
│  │                       Registry                        │  │
│  │  ┌─────────┐  ┌─────────┐  ┌──────────┐  ┌─────────┐  │  │
│  │  │  Lobby  │  │  Game   │  │  Canvas  │  │  Chat   │  │  │
│  │  └─────────┘  └─────────┘  └──────────┘  └─────────┘  │  │
│  └───────────────────────────────────────────────────────┘  │
│                             │                               │
│                    Channel / Network                        │
└─────────────────────────────┼───────────────────────────────┘
                              │ WebSocket (Events & Requests)
                              ▼
                     Verbundene Clients
```

* **Entkoppelte Module (`Registry.Module`):** Kernbereiche wie `Lobby`, `Game`, `Canvas` und `Chat` sind als eigenständige Module gekapselt. Sie kommunizieren über definierte Schnittstellen und verfügen über einen einheitlichen Lebenszyklus (`destroy()`), um Speicherlecks und verwaiste Timer beim Verlassen einer Lobby zuverlässig zu verhindern.
* **Deklaratives Netzwerk- & Validierungsprotokoll:** Eingehende Client-Aktionen werden über typsichere `Handler`-Verträge definiert. Jede Aktion besitzt integrierte **Cooldowns (Rate-Limiting)** sowie **Regelwerke** (Typprüfung, Längenbegrenzung, Regex-Validierung), bevor die eigentliche Spiellogik erreicht wird.
* **Server-Autorität:** Alle spielkritischen Zustände (aktuelles Wort, verbleibende Zeit, Punktestände, Zeichenberechtigung und Strich-Historie) werden ausschließlich auf dem Server verwaltet und validiert, um Manipulationen durch Clients auszuschließen.

---

## Technische Highlights

### 1. Latenzarme Canvas-Synchronisation & Strich-Glättung
* **Auflösungsunabhängige Koordinaten:** Alle Maus- und Touch-Koordinaten werden auf den Wertebereich `[0, 1]` normalisiert und mit fester Präzision gerundet. Dadurch wird das Bild auf jeder Bildschirmgröße verzerrungsfrei dargestellt.
* **Kurven-Interpolation:** Statt roher Linien zwischen Einzelpunkten berechnet der Renderer Mittelpunkte und zeichnet quadratische Bézierkurven (`quadraticCurveTo`). Über `getCoalescedEvents()` werden auch schnelle Mausbewegungen präzise erfasst.
* **Chunk-Batching:** Während des Zeichnens werden Punkte in kompakten Paketen (`continued` / `done`) gebündelt und über `requestAnimationFrame` getaktet übertragen, statt für jedes Pixel-Event ein eigenes Netzwerkpaket zu senden.
* **Undo/Redo-Konsistenz:** Der Server führt separate Undo- und Redo-Stacks (`_undo`, `_redo`). Wird nach einem Undo ein neuer Strich begonnen, verwirft der Server den veralteten Redo-Verlauf und synchronisiert den Status (`canvas:state` / `canvas:sync`) mit allen Clients.

### 2. Spiel-State-Machine & Wort-Matching
* **Deterministische Phasensteuerung:** Das `Game`-Modul steuert die Phasen `waiting`, `choosing`, `drawing` und `ending` über serverseitige Timer. Verlässt der Zeichner oder ein Ratender laufend die Lobby, passt sich die Zugreihenfolge dynamisch an, ohne den Rundenindex zu verschieben.
* **Levenshtein-Distanz für knappe Tipps:** Bei Wörtern ab vier Buchstaben berechnet der Server die Editierdistanz zwischen Eingabe und Lösungswort. Beträgt die Abweichung genau ein Zeichen, erhält ausschließlich der ratende Spieler eine private Meldung (*„ist close!“*).
* **Dynamisches Punktesystem:** Die Punktzahl skaliert linear mit der verbleibenden Rundenzeit. Erraten alle Mitspieler das Wort vor Ablauf der Zeit, wird die Runde sofort beendet und aufgelöst.

---

## Projektstruktur

```text
├── src/                        # Server-Logik (Node.js & TypeScript)
│   ├── canvas/                 # Server-seitige Strichverwaltung, Undo/Redo & Validierung
│   ├── chat/                   # Nachrichtenverarbeitung & Systemmeldungen
│   ├── game/                   # Spiel-State-Machine, Punktesystem & Wortauswahl
│   ├── lobby/                  # Lobby-Verwaltung, Matchmaking & Public-Listing
│   ├── network/                # WebSocket-Channels, Session- & Action-Handler
│   └── registry.ts             # Modul-Container & Lebenszyklusverwaltung
├── client/                     # Client-Anwendung (TypeScript)
│   └── src/
│       ├── canvas/             # 2D-Renderer, Pointer-Handling & Chunk-Batching
│       ├── chat/               # Chat-UI & Nachrichten-Rendering
│       ├── game/               # Timer, Wortauswahl-Overlay & Siegerehrung
│       ├── lobby/              # Lobby-Browser, Pagination & Spielerliste
│       └── ui/                 # Toast-Benachrichtigungen & Statusanzeigen
└── public/                     # Statische Assets & CSS-Architektur
    ├── index.html
    └── styles/
        ├── tokens.css          # Design-Tokens (Farben, Schatten, Schriftarten)
        ├── base.css            # Globale Basisstile & Status-Badges
        ├── lobby.css           # Karten-Layout, Lobby-Browser & Ranglisten
        └── game.css            # Spielfeld-Grid, Canvas-Toolbar & Overlays
```

---

## Installation & Lokaler Start

### Voraussetzungen
* **Node.js** (Version 18 oder höher)
* **pnpm**

### Schritte

1. **Repository klonen & Abhängigkeiten installieren:**
   ```bash
   git clone <repository-url>
   cd grizzl
   pnpm install
   ```

2. **Server und Client starten:**
   ```bash
   pnpm run dev
   ```

3. **Im Browser öffnen:**
   Die Anwendung ist anschließend unter `http://localhost:5173` (bzw. dem im Terminal angezeigten Port) erreichbar. Zum Testen des Multiplayer-Modus können einfach mehrere Browser-Tabs geöffnet werden.