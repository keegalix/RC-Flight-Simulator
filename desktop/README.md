# RC Flight Sim for Mac

The desktop edition of the game, packaged with Electron and electron-builder for Apple Silicon and signed ad hoc.

## Build the .dmg

On the Mac (needs Node 22.12 or newer):

```bash
npm ci && npm run build   # in the main folder: builds the game
cd desktop
npm ci
npm run dist              # → dist/RC Flight Sim-1.3.1-arm64.dmg
```

Open the `.dmg` and drag RC Flight Sim to Applications. The build isn't signed with an Apple Developer ID, so on any other Mac macOS will block the first launch until it is allowed in System Settings ▸ Privacy & Security.

## Change the game

The game itself is in `../src`. After editing it, run `npm run build` in the folder above, then `npm run dist` here. `npm run dev` opens the app without packaging it.
