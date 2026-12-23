# WIRUS! Online

![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-010101?logo=socketdotio&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-3.2_(84_tests)-6E9F18?logo=vitest&logoColor=white)

Przeglądarkowa, wieloosobowa adaptacja gry karcianej **WIRUS!** zbudowana jako **TypeScript monorepo** (klient + serwer + współdzielony silnik zasad) dla **2 do 10 graczy**, zoptymalizowana pod **komputery i urządzenia mobilne**. System łączy autorytatywny serwer real-time (**Node.js + Express + Socket.IO** z serwowaniem plików statycznych klienta pod hosting typu **ct8.pl**) z responsywnym interfejsem **React + Vite** i autorskimi kartami wektorowymi SVG minimalizującymi *visual clutter*.

---

## Key Features

### Pokoje, sesje i rozgrywka real-time
- **Tworzenie pokoi i zapraszanie kodem:** Generowanie 5-znakowych, jednoznacznych kodów pokoju (bez mylących znaków `0/O/1/I/L`) oraz bezpośrednich linków zaproszeniowych (`/room/:code`).
- **Bez logowania + mobilny Auto-Reconnect:** Wystarczy nick; token sesji zapisywany w `localStorage` automatycznie przywraca gracza do pokoju i aktywnej partii po odświeżeniu strony lub wygaszeniu ekranu telefonu.
- **Zarządzanie pokojem przez hosta:** Konfigurowalny limit czasu tury (`Brak`, `30s`, `45s`, `60s`, `90s` z automatycznym odrzuceniem karty po upływie czasu), automatyczna migracja hosta po rozłączeniu założyciela oraz możliwość usunięcia gracza offline w trakcie gry (jego karty wracają na stos odrzuconych).
- **Szybki rewanż:** Ekran podsumowania po zakończeniu partii z opcjami **„Zagraj ponownie”** oraz **„Wróć do lobby”** bez utraty kodu pokoju.

### Inteligentne skalowanie talii (2–10 graczy)
- **Podgląd składu talii na żywo w lobby:** Talia skaluje się automatycznie do liczby graczy, utrzymując oryginalne proporcje organów, wirusów, szczepionek i terapii oraz limitując *Rękawicę lateksową* do 1 szt., aby przy 8–10 osobach zachować płynne tempo gry.
- **Doprecyzowane reguły silnika:**
  - Wygrana następuje przy **4 zdrowych organach** (nawet jeśli 5. organ przy karcie wielokolorowej jest zarażony).
  - Po wyczerpaniu talii stos odrzuconych jest **tasowany i dokładany pod spód** pozostałych nieużytych kart.
  - **Epidemia** wykorzystuje algorytm maksymalnego skojarzenia w grafie dwudzielnym — gracz wybiera konkretne cele dla swoich wirusów, a UI podpowiada wyłącznie ruchy gwarantujące przeniesienie maksymalnej możliwej liczby wirusów.

### Czytelny interfejs bez *visual clutter* (Desktop + Mobile)
- **Dwa przełączalne skiny kart i stołu (zapisywane w `localStorage`):**
  - **Karcianka Pop (jasny, domyślny):** papierowe karty w proporcjach `5:7` z wyraźnym czarnym konturem, twardym cieniem offsetowym, narożnikami i żywymi pastelowymi tłami dla błyskawicznej czytelności.
  - **Obsidian Foil (ciemny):** matowy ciemny karton kolekcjonerski z metalicznymi ramkami foil.
- **Kompaktowe tacki organizmów i wachlarze kart:** Każdy gracz ma dopasowaną do kart tackę z widocznymi pustymi slotami na 4–5 organów (skalującą się płynnie od pojedynku 2 osób po stół 8–10 graczy), wachlarz kart na ręce u dołu oraz dekoracyjne wachlarze kart po bokach ekranu startowego.
- **Stany organów zamiast stosów nakładanych kart:**
  - **Sterylny:** czysta karta organu w swoim kolorze.
  - **Zarażony (1 wirus):** nakładka z **teksturą popękania** (tęczowe pęknięcie, gdy wirus jest wielokolorowy).
  - **Zaszczepiony (1 szczepionka):** **lśniąca poświata i ramka `+1`** (pryzmatyczna poświata dla szczepionki wielokolorowej).
  - **Uodporniony (2 szczepionki):** **podwójne obramowanie + złota poświata + ikona tarczy z kłódką**.
- **Sterowanie tap/click-to-play:** Kliknięcie karty w wachlarzu automatycznie podświetla wyłącznie legalne cele na stole (obsługując również wieloetapowy wybór dla *Przeszczepu* i *Epidemii*).

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend SPA (React 19 + Vite + Custom SVG)"]
        HomeUI["Home Screen\n(Create / Join by Code & Link)"]
        LobbyUI["Lobby\n(Timer, Players, Deck Preview)"]
        BoardUI["Game Board\n(Anti-Clutter Organ States,\nTap-to-Target Flow)"]
        SessionStore["Session Persistence\n(localStorage Auto-Reconnect)"]
    end

    subgraph Server["Authoritative Server (Node.js + Express + Socket.IO)"]
        StaticSrv["Static SPA Server\n(apps/client/dist + /room/:code fallback)"]
        RoomMgr["RoomManager\n(Rooms, Host Migration, Turn Timers)"]
        SocketAPI["Socket.IO Gateway\n(websocket + polling fallback)"]
    end

    subgraph Shared["Shared Package (@wirus/shared)"]
        DeckMod["Deck Scaling\n(68 / 99 / 133 cards)"]
        RulesMod["Pure Rule Validation\n& Epidemic Max-Matching"]
        EngineMod["Immutable Game Engine\n& State Sanitization"]
    end

    HomeUI --> SocketAPI
    LobbyUI --> SocketAPI
    BoardUI --> SocketAPI
    SessionStore -. "room:reconnect" .-> SocketAPI

    SocketAPI --> RoomMgr
    RoomMgr --> EngineMod
    RoomMgr --> DeckMod
    EngineMod --> RulesMod
    BoardUI -. "Client-side target hints" .-> RulesMod
    StaticSrv -. "Serves built client" .-> Client
```

---

## Organ State Machine

```mermaid
stateDiagram-v2
    [*] --> Sterile : Zagranie organu
    Sterile --> Infected : Wirus (tekstura popękania)
    Infected --> Sterile : Szczepionka (leczenie)
    Infected --> Destroyed : 2. Wirus (3 karty na stos odrz.)
    Destroyed --> [*]

    Sterile --> Vaccinated : Szczepionka (poświata +1)
    Vaccinated --> Sterile : Wirus (zniszczenie szczepionki)
    Vaccinated --> Immunized : 2. Szczepionka (podwójna ramka + tarcza)
    Immunized --> Immunized : Odporny na wirusy, Przeszczep i Złodzieja
```

---

## Deck Scaling Matrix (2–10 Players)

Skład talii wyznaczany automatycznie przez `getDeckProfile(playerCount)` w `packages/shared/src/deck.ts`:

| Parametr | Klasyczna (2–6 graczy) | Rozszerzona ~1.5× (7–8 graczy) | Duża ~2× (9–10 graczy) |
| :--- | :---: | :---: | :---: |
| **Łącznie kart** | **68** | **99** | **133** |
| **Organy (kolorowe + joker)** | 5×4 + 1 = **21** | 7×4 + 2 = **30** | 10×4 + 2 = **42** |
| **Wirusy (kolorowe + joker)** | 4×4 + 1 = **17** | 6×4 + 2 = **26** | 8×4 + 2 = **34** |
| **Szczepionki (kolorowe + joker)** | 4×4 + 4 = **20** | 6×4 + 5 = **29** | 8×4 + 7 = **39** |
| **Przeszczep** | 3 | 4 | 6 |
| **Złodziej organów** | 3 | 4 | 6 |
| **Epidemia** | 2 | 3 | 3 |
| **Rękawica lateksowa** | 1 | 1 | 1 |
| **Błąd lekarski** | 1 | 2 | 2 |

---

## Realtime Protocol & HTTP API

Serwer wysyła do każdego gracza indywidualny, zsanetyzowany stan (`ClientGameState`) — żaden klient nie otrzymuje w sieci zawartości rąk rywali ani kolejności kart w talii.

| Kanał / Endpoint | Kierunek | Opis |
| :--- | :--- | :--- |
| `GET /api/health` | HTTP | Status serwera oraz liczba aktywnych pokoi |
| `GET /` & `GET /room/:code` | HTTP | Serwowanie zbudowanego klienta React SPA (z fallbackiem pod linki zaproszeniowe) |
| `room:create` | Client → Server | Utworzenie pokoju, zwraca 5-znakowy kod i `sessionToken` |
| `room:join` | Client → Server | Dołączenie do pokoju w lobby po kodzie i nicku |
| `room:reconnect` | Client → Server | Przywrócenie sesji po odświeżeniu lub uśpieniu telefonu |
| `room:update_settings` | Client → Server | Zmiana limitu czasu tury (tylko host w lobby) |
| `room:start` | Client → Server | Start rozgrywki (2–10 połączonych graczy, tylko host) |
| `room:kick` | Client → Server | Usunięcie gracza w lobby lub gracza **offline** w trakcie gry |
| `room:rematch` / `room:return_to_lobby` | Client → Server | Szybki rewanż lub powrót do lobby po wygranej |
| `room:leave` | Client → Server | Dobrowolne opuszczenie pokoju (i oddanie kart na stos odrzuconych) |
| `game:play_card` | Client → Server | Zagranie karty (organ, wirus, szczepionka lub jedna z 5 terapii) |
| `game:discard` | Client → Server | Odrzucenie 1–3 kart z ręki i dobranie nowych |
| `room:state` | Server → Client | Rozgłoszenie zaktualizowanego, zsanetyzowanego stanu pokoju |

---

## Tech Stack

| Warstwa | Technologie |
| :--- | :--- |
| **Shared Engine (`@wirus/shared`)** | TypeScript 5.8 (pure ESM, zero zależności runtime), Vitest 3.2 |
| **Backend (`@wirus/server`)** | Node.js 20+, Express 4.21, Socket.IO 4.8 (`websocket` + `polling`), CORS, `tsx` (dev), Vitest + `socket.io-client` (testy integracyjne) |
| **Frontend (`@wirus/client`)** | React 19, Vite 6, TypeScript 5.8, Socket.IO Client 4.8, autorskie SVG + czysty CSS (zero natywnych binariów buildowych — pełna zgodność z FreeBSD / ct8.pl), React Testing Library + jsdom |
| **Monorepo** | `npm workspaces` (kompatybilne również z `pnpm workspaces`) |

---

## Project Structure

```text
wirus/
├── .gitignore
├── .npmrc
├── package.json                                  # Root npm workspaces & skrypty dev/build/start/test
├── pnpm-workspace.yaml                           # Kompatybilność z pnpm workspaces
├── tsconfig.base.json                            # Wspólna konfiguracja ścisłego TypeScriptu
├── README.md
├── packages/
│   └── shared/
│       ├── package.json                          # @wirus/shared
│       └── src/
│           ├── types.ts                          # Kontrakty kart, stanu gry, pokoju i payloadów akcji
│           ├── labels.ts                         # Polskie nazwy i opisy organów oraz terapii
│           ├── deck.ts                           # Skalowanie talii (68/99/133), generator i Fisher-Yates
│           ├── rules.ts                          # Czyste reguły, legalne cele i max-matching dla Epidemii
│           ├── engine.ts                         # Niezmienniczy silnik gry, tasowanie pod spód, sanityzacja
│           ├── deck.test.ts                      # Testy jednostkowe talii i skalowania
│           ├── rules.test.ts                     # Testy reguł i edge case'ów wielokolorowych
│           └── engine.test.ts                    # Testy każdej akcji gry i warunków wygranej
└── apps/
    ├── server/
    │   ├── package.json                          # @wirus/server
    │   └── src/
    │       ├── roomManager.ts                    # Pokoje, reconnect, migracja hosta, timer tury, kick offline
    │       ├── app.ts                            # Fabryka Express + Socket.IO + serwowanie statycznego klienta
    │       ├── index.ts                          # Punkt wejścia produkcyjnego serwera HTTP
    │       ├── roomManager.test.ts               # Testy jednostkowe zarządzania pokojami i timerów
    │       └── socketServer.test.ts              # Testy integracyjne Socket.IO end-to-end
    └── client/
        ├── package.json                          # @wirus/client
        ├── vite.config.ts                        # Konfiguracja Vite + proxy /socket.io i /api w dev
        ├── vitest.config.ts                      # Środowisko jsdom dla testów UI
        ├── index.html
        └── src/
            ├── main.tsx                          # Punkt wejścia React
            ├── App.tsx                           # Połączenie Socket.IO, auto-reconnect i routing stanów
            ├── styles.css                        # Podwójny system skinów (Karcianka Pop / Obsidian Foil), RWD mobile
            ├── lib/
            │   ├── socket.ts                     # Singleton klienta Socket.IO
            │   ├── session.ts                    # Persystencja sesji w localStorage i linki /room/:code
            │   ├── theme.ts                      # Persystencja wybranego skina kart (pop / foil)
            │   ├── interaction.ts                # Maszyna stanów wyboru kart, Przeszczepu i Epidemii
            │   ├── session.test.ts               # Testy sesji i parsowania URL
            │   ├── theme.test.ts                 # Testy przełączania i zapisu skinów
            │   └── interaction.test.ts           # Testy przepływu interakcji UI
            └── components/
                ├── CardVisual.tsx                # Karty 5:7 SVG (narożniki, popękanie, poświata, tarcza)
                ├── SkinToggle.tsx                # Przełącznik skinów Karcianka Pop / Obsidian Foil
                ├── HomeScreen.tsx                # Ekran startowy z wachlarzami kart na marginesach
                ├── LobbyScreen.tsx               # Poczekalnia z kodem, timerem i podglądem talii
                ├── GameBoard.tsx                 # Stół z kompaktowymi tackami (2–10 graczy) i wachlarzem ręki
                ├── RulesModal.tsx                # Skrót zasad i legenda stanów organów
                ├── CardVisual.test.tsx           # Testy kart SVG i wizualnych nakładek stanów organów
                └── Screens.test.tsx              # Testy ekranu startowego (z wachlarzami) i lobby
```

---

## Getting Started

### Prerequisites

- **Node.js 20+** oraz **npm 10+**

### 1. Instalacja zależności

```bash
npm install
```

### 2. Tryb deweloperski (hot-reload)

Uruchamia równolegle kompilację w trybie watch `@wirus/shared`, serwer `@wirus/server` (port `3001`) oraz klienta Vite `@wirus/client` (port `5173` z proxy na `/socket.io` i `/api`):

```bash
npm run dev
```

Otwórz w przeglądarce: `http://localhost:5173` (możesz otworzyć 2+ karty lub okno incognito, aby przetestować grę wieloosobową lokalnie).

### 3. Build i uruchomienie produkcyjne (1 proces Node)

```bash
npm run build
npm start
```

Serwer uruchomi się domyślnie na `http://0.0.0.0:3001` (konfigurowalne przez zmienną `PORT`), serwując zarówno API Socket.IO, jak i zbudowaną aplikację React z `apps/client/dist`.

---

## Deployment na ct8.pl (FreeBSD)

Projekt został zaprojektowany specjalnie pod bezproblemowe wdrożenie na **ct8.pl**:
- Wszystkie zależności runtime serwera są w **100% czystym JS** (zero natywnych modułów C++ problematycznych na FreeBSD).
- Pojedynczy proces Node serwuje API, Socket.IO oraz zbudowane pliki statyczne klienta (wraz ze wsparciem ścieżek `/room/:code`).
- Socket.IO obsługuje zarówno **WebSocket**, jak i automatyczny fallback na **HTTP long-polling**.

### Zalecana konfiguracja na ct8.pl (Typ strony: `proxy` — pełne WebSockets)

1. W panelu Devil / przez `devil`:
   - Zarezerwuj wolny port TCP: `devil port add tcp random` (np. `12345`).
   - Skonfiguruj domenę jako proxy na ten port: `devil www add twoja-domena.ct8.pl proxy localhost 12345`.
2. Na serwerze sklonuj repozytorium, zainstaluj zależności i zbuduj projekt:

   ```bash
   git clone <URL_REPOZYTORIUM> ~/wirus
   cd ~/wirus
   npm install
   npm run build
   ```

3. Uruchom serwer na przydzielonym porcie (np. w `screen`, `tmux` lub przez cron `@reboot`):

   ```bash
   PORT=12345 HOST=127.0.0.1 node apps/server/dist/index.js
   ```

| Zmienna środowiskowa | Domyślnie | Opis |
| :--- | :--- | :--- |
| `PORT` | `3001` | Port HTTP/Socket.IO (wymagany przez hosting / proxy) |
| `HOST` | `0.0.0.0` | Interfejs nasłuchu (`127.0.0.1` dla proxy na ct8.pl) |
| `CLIENT_DIST_DIR` | `../../client/dist` | Opcjonalna własna ścieżka do zbudowanego klienta |
| `CORS_ORIGIN` | `true` | Dozwolony origin CORS |

---

## Testing & Typechecking (TDD)

Cały projekt powstał w metodyce **TDD** — każda funkcja silnika, akcja serwera oraz kluczowe mechanizmy UI posiadają pokrycie testami jednostkowymi i integracyjnymi (**84 testy**):

- **Wszystkie testy w monorepo (`@wirus/shared` + `@wirus/server` + `@wirus/client`):**

  ```bash
  npm test
  ```

- **Weryfikacja typów TypeScript we wszystkich pakietach:**

  ```bash
  npm run typecheck
  ```
