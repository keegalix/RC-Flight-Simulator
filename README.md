<div align="center">

<img src="desktop/build/icon.png" width="180" alt="RC Flight Sim app icon">

# RC Flight Sim

**Dogfight RC jets, drift RC cars, land on an aircraft carrier.**<br>
A single-player flying and racing game that fits in one HTML file.

![Version](https://img.shields.io/github/package-json/v/keegalix/RC-Flight-Simulator?label=version&color=c04a1e)
[![License: MIT](https://img.shields.io/badge/license-MIT-e0a030)](LICENSE)
![Made with Three.js](https://img.shields.io/badge/made%20with-Three.js-2f5658)
![Xbox controller supported](https://img.shields.io/badge/controller-Xbox-7f9f4c)
![Plays offline](https://img.shields.io/badge/plays-offline-7f9f4c)

[**Play**](#play) ·
[Controls](#controls) ·
[Game modes](#game-modes) ·
[Build it yourself](#build-it-yourself)

<img src="docs/images/hero.jpg" alt="A twin-tailed jet with its afterburners lit, firing orange paintballs over farmland towards a bay">

</div>

## The game

Take off from the club field in a gentle trainer that levels itself when you let go, or skip ahead to the jets. When you have had enough of the sky, drive.

- **Nine aircraft**, from a trainer and a glider to the F-22, SR-71, A-10 and F-14, with folding landing gear, air brakes and afterburners.
- **Nine cars and five tracks**, against up to 11 computer drivers or the ghost of your own best lap.
- **An aircraft carrier** with a catapult, an angled deck and arrestor wires.
- **Paintball dogfights** against one to eight opponents, with guns, missiles and flares.
- **Two missions**: defend a convoy in an A-10, or strike an island base from the carrier in an F-14.
- **Day and night.** The sun rises and sets while you play, and there is night vision for after dark.
- **Fly it like a real RC pilot**, watching from the ground, or switch to the chase, on-board or fly-by camera.
- **Help when you want it**, from self-levelling wings to none at all.

<table>
<tr>
<td width="50%"><img src="docs/images/racing.jpg" alt="Eight radio-control cars leaving the start line of a dirt track under three green lights"><br><b>Race</b> on tarmac, concrete, dirt and gravel.</td>
<td width="50%"><img src="docs/images/carrier.jpg" alt="An F-14 waiting on the catapult of an aircraft carrier at sunrise"><br><b>Launch</b> from the carrier's catapult.</td>
</tr>
<tr>
<td><img src="docs/images/drift-night.jpg" alt="A drift car sliding past spectators at night with its headlights on"><br><b>Drift</b> at Harbour Yard after dark.</td>
<td><img src="docs/images/mission.jpg" alt="An A-10 flying low over farmland with two blue tanks marked ahead"><br><b>Defend</b> three trucks from waves of tanks.</td>
</tr>
</table>

## Play

**In the browser.** Open [`RC Flight Sim.html`](RC%20Flight%20Sim.html), click **Download raw file**, then open the downloaded file in Chrome. There is nothing to install, and it works offline.

**As a Mac app.** Look for a `.dmg` on the [Releases page](https://github.com/keegalix/RC-Flight-Simulator/releases), or [build it yourself](#build-it-yourself). It needs Apple Silicon and macOS 13 or later. The app is not notarized by Apple, so macOS may block it the first time. If it does, go to **System Settings → Privacy & Security** and click **Open Anyway**.

**With an Xbox controller.** Hold the controller's pair button until the logo flashes quickly, connect it in your Bluetooth settings, then press any button with the game open.

## Controls

These are the keyboard keys and the Standard controller profile. The menu shows the controls for whatever you are about to fly or drive. `Esc`, or Menu on the controller, pauses the game. You can change almost any controller button under **Settings → Controller** and save the layout as your own profile.

### Free flight

| Action | Keyboard | Xbox controller |
| --- | --- | --- |
| Throttle | `W` `S` | Left stick up and down |
| Rudder | `A` `D` | Left stick left and right |
| Climb, dive and roll | Arrow keys | Right stick |
| Launch from the carrier | `R` | `A` |
| Wheel brakes, or air brakes in flight | `B` | `LT` |
| Landing gear | `L` | `X` |
| Flaps | `F` | `RB` |
| Smoke | `X` | `RT` |
| Start in the air | `T` | `Y` |
| Low or high rates | `G` | `LB` |
| Recover from trouble | Hold `Space` | Hold `A` |
| Change view | `C` | `B` |
| Night vision | `N` | Press the left stick |
| Reset | Hold `R` | Hold View |

### Dogfights and missions

You fly the same way as in free flight.

| Action | Keyboard | Xbox controller |
| --- | --- | --- |
| Fire | `Space` | `RT` |
| Drop flares | `F` | `LT` |
| Switch weapon | `Q` | `LB` |
| Next or previous target | `E` or `Z` | `RB` or `X` |
| Recover from trouble | Hold `V` | Hold `A` |
| Low or high rates | `G` | `Y` |
| Change view | `C` | `B` |
| Night vision | `N` | D-pad up |
| Restart | Hold `R` | Hold View |

### Driving

| Action | Keyboard | Xbox controller |
| --- | --- | --- |
| Accelerate | `W` | `RT` |
| Brake, reverse | `S` | `LT` |
| Steer | `A` `D` | Left stick |
| Handbrake | `Space` | `A` |
| Back on the track | `E` | `X` |
| Look back | Hold `Q` | Hold `RB` |
| Horn | `H` | `Y` |
| Change view | `C` | `B` |
| Night vision | `N` | `LB` |
| Restart | Hold `R` | Hold View |

## Game modes

### Free flight

Fly as you like, race through rings, pop balloons or practise spot landings. Set **Start from** to **Aircraft carrier** to fly from the ship: go to full throttle, then launch. To land, come in from behind over the angled deck and touch down on the wires.

| Aircraft | Type |
| --- | --- |
| Skylark 40 | High-wing trainer |
| Vortex 3D | Aerobatic plane |
| Aura 2600 | Electric sailplane |
| Comet 70 | Ducted-fan jet |
| F-22 Raptor | Stealth fighter |
| F-117 Nighthawk | Stealth jet |
| SR-71 Blackbird | High-speed reconnaissance jet |
| A-10 Warthog | Straight-wing attack jet |
| F-14 Tomcat | Swing-wing interceptor |

### Racing

- **Race:** first across the line after the last lap wins, with 2 to 12 drivers and 1 to 20 laps.
- **Knockout:** the last car across the line each lap is out.
- **Time trial:** you against the clock and the ghost of your best lap.
- **Drift score:** points for angle and speed. Link slides to multiply them.

| Track | Surface |
| --- | --- |
| Meadow Park | Tarmac circuit |
| Kiln Speedway | Banked oval |
| Harbour Yard | Concrete, made for drifting |
| Quarry Cross | Dirt, with jumps |
| Pine Ridge | Gravel hill road |

The cars are a 4x4, a sports car, a buggy, a drift car and five classic rally cars.

### Dog Fight

Paint out every opponent to win. The gun's ring turns red when a shot will land. For a missile, keep the target inside the dashed circle until it says Locked. Flares break a lock, but your opponents carry them too. There are four levels, from Rookie to Ace.

### Missions

- **Close air support:** three waves of tanks drive at your three trucks. Stop them with the A-10's paintball gun and paint bombs.
- **Carrier strike:** launch an F-14, paint out the enemy island base, deal with the jets that scramble, and land back on the ship.

<img src="docs/images/launch.jpg" alt="An F-14 just after launch, low over the sea with both afterburners lit">

## Build it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer, and Git.

```sh
git clone https://github.com/keegalix/RC-Flight-Simulator.git
cd RC-Flight-Simulator
npm ci
npm run build   # writes RC Flight Sim.html
npm test        # runs the headless checks, in about a minute
```

To run the Mac app from there:

```sh
cd desktop
npm ci
npm run dev     # opens the app
npm run dist    # makes a .dmg in desktop/dist
```

### How it is made

The game is written in plain JavaScript and drawn with [Three.js](https://threejs.org), bundled by [esbuild](https://esbuild.github.io) and packaged for the Mac with [Electron](https://www.electronjs.org). The landscape, models and sounds are all made in code, so there are no 3D model, texture or audio files. The flight model, race rules, combat and missions run without graphics, which is how the tests check them in plain Node.

| Files in [`src`](src) | What is in them |
| --- | --- |
| `main.js`, `page.html` | Game loop, cameras, activities and menus |
| `physics.js`, `planes.js`, `models.js`, `planeparts.js` | Flight model, aircraft data and aircraft shapes |
| `drive.js`, `cars.js`, `carmodels.js` | Car handling, car data and car shapes |
| `race.js`, `tracks.js`, `raceview.js`, `trackview.js`, `racehud.js` | Race rules, computer drivers, tracks and the driving display |
| `combat.js`, `dogfight.js` | Weapons, opponents and the targeting display |
| `missions.js`, `missionview.js` | Mission rules, tanks, trucks and bombs |
| `carrier.js`, `carrierview.js` | The ship, its catapult and its wires |
| `world.js`, `daynight.js`, `skyview.js`, `nightvision.js` | Landscape, clock, sky and night vision |
| `glow.js`, `craftglow.js`, `clublights.js` | Lights and heat |
| `input.js`, `controls.js` | Controller, keyboard and controller profiles |
| `audio.js` | Synthesized sound |
| `kit.js`, `style.js`, `attract.js` | Shape helpers, colours and the aircraft behind the start menu |

### Contributing

Bug reports, ideas and pull requests are welcome. For a bug, [open an issue](https://github.com/keegalix/RC-Flight-Simulator/issues) with your computer, browser and what you were doing. Before you send a pull request, run `npm test`, then `npm run build` so the HTML file matches the source.

## License

RC Flight Sim is released under the [MIT License](LICENSE), so you can play it, change it and share it. It includes [Three.js](https://github.com/mrdoob/three.js), also under the MIT License. The interface uses the [Barlow](https://github.com/jpt/barlow) typeface, which has its own [SIL Open Font License](https://openfontlicense.org).

Some aircraft and cars are named after real ones. The game is not affiliated with or endorsed by their makers.

<div align="center"><br>Made by khkstudios</div>
