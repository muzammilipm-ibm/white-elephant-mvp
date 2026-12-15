# White Elephant

A local-first, party-ready web app for running an office or holiday gift exchange.

Add participants and gifts, select the next player, and track every unwrap and steal from a single dashboard. The app is designed for in-person play and supports offline use after a production build is loaded in a supported browser.

## Features

- Add and remove participants and gifts before the exchange starts
- Select players with an animated in-app wheel or a manual physical-wheel picker
- Open wrapped gifts or steal unlocked gifts
- Lock gifts after three steals
- Automatically advance turns to displaced gift owners
- Prevent immediate steal-backs
- Track gift ownership, participant status, steal counts, and exchange activity
- Undo the latest action
- Search and filter participants and gifts
- Run in fullscreen presentation mode
- Play optional celebration sounds
- Save event progress locally in the browser
- Export and restore validated JSON backups
- Load a 12-person demo event
- Work offline in production with a service worker

## How to Play

1. Add all participants and gifts.
2. Pick the next giftless participant with **Spin the wheel** or **Pick manually**.
3. Open a wrapped gift or steal an unlocked gift.
4. If a gift is stolen, the displaced owner takes the next turn.
5. A player cannot immediately steal back the same gift.
6. A gift becomes locked after three steals.
7. The exchange ends when every participant has a gift.

## Tech Stack

- React 19
- TypeScript
- Vite 7
- Tailwind CSS 4
- Vitest
- Lucide React
- Browser `localStorage`
- Production service worker caching

## Getting Started

### Prerequisites

- Node.js 22.12 or newer
- npm

### Install

```bash
npm install
```

### Run Locally

```bash
npm run dev
```

Open the local URL printed by Vite.

### Build

```bash
npm run build
```

### Preview the Production Build

```bash
npm run preview
```

Use the production preview to test offline behavior. Do not open `index.html` directly through `file://`.

### Tests

```bash
npm test
```

On Windows, if PowerShell blocks npm scripts, use `npm.cmd` instead.

## Data and Privacy

The app has no backend, accounts, analytics, or remote synchronization. Event state is saved in this browser under the `white-elephant.event.v1` local-storage key.

Use **Export backup** to download all participants, gifts, and exchange progress as JSON. Use **Restore a backup** to continue that event on another browser or device.

Browser storage is device-, browser-, and origin-specific. Clearing site data or using private browsing can remove the saved event, so keep an exported backup outside the browser.

If saved data is malformed or browser storage is unavailable, the app enters recovery mode and does not overwrite unreadable saved data. Import a valid backup or explicitly start a new/demo event to leave recovery mode.

Backup files must pass state validation and cannot exceed 2 MB.

## Offline Behavior

The service worker caches the production app shell, JavaScript, CSS, and icon after the first successful load over localhost or HTTPS.

- Load and keep the production app open long enough for the service worker to install.
- Verify an offline reload before an event.
- Use the app from its origin root, `/`, rather than a subdirectory.
- Clearing the browser cache or site data removes offline assets and stored event data.
- Offline mode is not multi-device synchronization.

## Project Structure

```text
src/
  App.tsx                  Main dashboard and host interface
  features/
    event.ts               Event rules and state transformations
  services/
    storage.ts             Browser storage and backup handling
  main.tsx                 React entry point and PWA registration
  styles.css               Application theme and responsive layout
public/
  sw.js                    Production offline service worker
tests/                     Vitest test directory
```

## Scripts

| Command           | Purpose                                  |
| ----------------- | ---------------------------------------- |
| `npm run dev`     | Start the Vite development server        |
| `npm run build`   | Type-check and create a production build |
| `npm run preview` | Preview the production build             |
| `npm test`        | Run the Vitest suite                     |
