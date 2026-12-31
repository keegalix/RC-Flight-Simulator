# RC flight sim

Open `RC Flight Sim.html` in Chrome. It is one self-contained file: no install, no server, works offline.

Xbox Series X controller on macOS: hold the controller's pair button until the Xbox logo flashes quickly, connect it in System Settings > Bluetooth, then press any button with the game open.

The start menu has Free Flight, Racing, Dog Fight, Missions, Settings and, in the Mac app, Quit to Desktop. Move with the arrow keys, D-pad or left stick, choose with Enter or A, go back with Esc or B.

## Aircraft

Nine planes, each with working parts. The jets fold their landing gear away after take-off and lower it again when you come in low and slow; L (or X on the controller) does it by hand. The brake button works the wheel brakes on the ground and the air brakes in the air. The F-22, SR-71 and F-14 light their afterburners near full throttle.

## Aircraft carrier

In Free Flight, set Start from to Aircraft carrier. Go to full throttle, then press R (A on the controller) and the catapult throws you off the bow. To land, come in from behind over the angled deck, keep the landing light level and touch down on the wires; they stop the plane. Miss them and you can fly off and try again. Once stopped, R or A puts you back on the catapult.

## Racing

Nine radio-control vehicles: a 4x4, a sports car, a buggy, a drift car and five classic rally cars (Audi Quattro, Lancia Stratos, Subaru Impreza, Ford RS200, Ford Focus RS).

Five tracks: Meadow Park (tarmac), Kiln Speedway (oval), Harbour Yard (concrete, made for drifting), Quarry Cross (dirt, with jumps) and Pine Ridge (gravel hill road).

- Race: first across the line after the last lap wins. 2 to 12 drivers, 1 to 20 laps, four levels of CPU driver.
- Knockout: the last car across the line each lap is out.
- Time trial: you against the clock and the ghost of your best lap.
- Drift score: points for angle and speed. Link slides to multiply them.

While you drive you see your place, the gap to every car, the car ahead and the car behind, lap and sector times, how far you are up or down on your best lap, a map and the speed. Best laps are kept for each track and car.

| | Keyboard | Xbox controller |
| --- | --- | --- |
| Throttle / brake and reverse | W / S | RT / LT |
| Steer | A D | left stick |
| Handbrake | Space | A |
| Back on the track | E | X |
| Look back | hold Q | hold RB |
| Change view | C | B |
| Horn | H | Y |
| Night vision | N | LB |
| Restart | hold R | hold View |

## Day and night

The sun rises and sets in every mode. A full day takes 10 minutes; change that, or keep one time of day, in Settings. N turns on night vision, or let it come on by itself after dark. Gunfire, missiles, flares and hot engines glow in the dark.

## Dog Fight

Choose how many opponents fly at once (1 to 8) and the CPU difficulty (Rookie, Pilot, Veteran, Ace). Everyone starts in the air, spread around the field. Paint out every opponent to win.

- Gun: put the cross on the ring. The ring turns red when the shot will land.
- Missiles: keep the target inside the dashed circle until it says Locked, then fire.
- Flares: break any lock on you, block new ones for 2.6 seconds and usually fool a missile that is close. Opponents carry them too.
- Weapons reload slowly by themselves. Stealth aircraft (F-117, F-22) take longer to lock on to.

## Missions

- Close air support (A-10 Warthog): three waves of tanks drive at your three trucks. Paint out every tank before all the trucks are painted. Dive at them with the gun, or switch to paint bombs and let go when the marker is on a tank.
- Carrier strike (F-14 Tomcat): the carrier lies 2.2 km out at sea, out of sight of the enemy base. Launch, turn round, paint out the island base, then come back and land on the ship. Your first hit makes enemy jets scramble (one on Rookie, two on the other levels), and "Enemy aircraft inbound" appears when they are detected. Fight them or outrun them: they turn back 900 m from your ship. Landing on deck during the mission cleans off the paint and reloads your weapons.

## Controls

Combat, meaning dogfights and missions:

| | Keyboard | Xbox controller, Standard profile |
| --- | --- | --- |
| Fire | Space | RT |
| Drop flares | F | LT |
| Switch weapon | Q | LB |
| Next / previous target | E / Z | RB / X |
| Recover from trouble | hold V | hold A |
| Low or high rates | G | Y |
| Change view | C | B |
| Restart | hold R | hold View |

The menu shows the controls for whatever you are about to fly.

Controller profiles are in Settings, Controller. Standard, Trigger throttle and Classic (the layout up to version 1.1) are built in. Pick any action, press the button you want, and the game saves it to a profile of your own; two actions that want the same button trade places. A profile also keeps the throttle, stick mode, elevator direction, stick softness, dead zone and vibration. Menu always pauses.

## Code

- `src/combat.js` weapons, opponents and ground targets, `src/dogfight.js` combat graphics and targeting display
- `src/missions.js` mission rules, `src/missionview.js` tanks, trucks and bombs
- `src/race.js` race rules, timing and CPU drivers, `src/drive.js` how the cars handle, `src/cars.js` car data, `src/tracks.js` the five tracks
- `src/raceview.js` cars on track and race cameras, `src/trackview.js` track scenery, `src/racehud.js` the driving overlay, `src/carmodels.js` car shapes
- `src/carrier.js` the ship, catapult and arrestor wires, `src/carrierview.js` how it looks
- `src/daynight.js` clock and colours, `src/skyview.js` sky, `src/glow.js`, `src/craftglow.js` and `src/clublights.js` lights and heat, `src/nightvision.js` night vision
- `src/kit.js` and `src/planeparts.js` shape helpers, fine detail and moving parts
- `src/controls.js` controller profiles, `src/attract.js` the aircraft flying behind the start menu
- `src/physics.js` flight model, `src/planes.js` aircraft data, `src/models.js` aircraft shapes
- `src/world.js` the field and landscape, `src/style.js` shading and palette
- `src/input.js` controller and keyboard, `src/main.js` game loop, cameras, activities, menus
- `npm install && npm run build` rebuilds the HTML file, `npm test` runs all the headless checks at the same time
