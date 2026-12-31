// Vehicle definitions: 1/5 scale radio-control cars. Metres, kilograms, newtons. Body axes: +x right, +y up, -z forward, centre of gravity at the origin.
// axle: front and rear z. track: half the width between the wheels. drive: share of the power that goes to the front.
// spring: how far the car sinks on its springs at rest. grip: how well the tyres hold on each surface. tail: rear grip compared with the front.
// slide: grip left once a tyre is sliding. peak: slip angle where a tyre holds best
export const CARS = [
  {
    id: 'crawler', name: 'Ridgeback', kind: '4x4', blurb: 'Tall, heavy and driven on all four wheels. Climbs and digs out of anything, but leans hard in fast corners.',
    stats: { Speed: 2, Grip: 3, 'Off road': 5 },
    mass: 14, size: [0.27, 0.24, 0.5], axle: [-0.3, 0.3], track: 0.215, wheel: 0.105, cg: 0.2, spring: 0.05, travel: 0.13,
    power: 2100, push: 150, top: 19.5, drag: 0.11, brake: 0.95, drive: 0.5, steer: 0.56, roll: 0.5,
    grip: { tarmac: 1.02, concrete: 1.0, gravel: 0.98, dirt: 0.98, grass: 0.88 }, tail: 1.05, slide: 0.86, peak: 0.16, down: 0.02,
    sound: { type: 'engine', base: 46, top: 170 }, gears: 4, eye: [0, 0.2, -0.13],
  },
  {
    id: 'sport', name: 'Vento GT', kind: 'Sports car', blurb: 'Low, wide and by far the fastest on tarmac. The wing presses it down at speed. Keep it off the grass.',
    stats: { Speed: 5, Grip: 5, 'Off road': 1 },
    mass: 11, size: [0.25, 0.13, 0.52], axle: [-0.31, 0.29], track: 0.21, wheel: 0.074, cg: 0.1, spring: 0.013, travel: 0.045,
    power: 3300, push: 135, top: 28, drag: 0.1, brake: 1.25, drive: 0.25, steer: 0.46, roll: 0.3,
    grip: { tarmac: 1.38, concrete: 1.3, gravel: 0.66, dirt: 0.7, grass: 0.5 }, tail: 1.08, slide: 0.8, peak: 0.12, down: 0.075,
    sound: { type: 'engine', base: 78, top: 330 }, gears: 6, eye: [0, 0.14, -0.17],
  },
  {
    id: 'buggy', name: 'Dune Hopper', kind: 'Buggy', blurb: 'Light, with long-travel springs that soak up jumps. Quick on dirt and gravel, playful everywhere.',
    stats: { Speed: 3, Grip: 3, 'Off road': 4 },
    mass: 8.5, size: [0.26, 0.17, 0.46], axle: [-0.29, 0.25], track: 0.22, wheel: 0.092, cg: 0.13, spring: 0.045, travel: 0.13,
    power: 1900, push: 105, top: 22.5, drag: 0.075, brake: 1.0, drive: 0.35, steer: 0.52, roll: 0.35,
    grip: { tarmac: 1.12, concrete: 1.1, gravel: 0.98, dirt: 1.05, grass: 0.82 }, tail: 1.04, slide: 0.88, peak: 0.16, down: 0.03,
    sound: { type: 'engine', base: 66, top: 260 }, gears: 4, eye: [0, 0.16, -0.1],
  },
  {
    id: 'drift', name: 'Kaido 86', kind: 'Drift car', blurb: 'Rear-wheel drive, a big steering angle and tyres that let go gently. Flick it in, then steer with the throttle.',
    stats: { Speed: 4, Grip: 2, 'Off road': 1 },
    mass: 10.5, size: [0.24, 0.15, 0.5], axle: [-0.3, 0.28], track: 0.2, wheel: 0.078, cg: 0.11, spring: 0.016, travel: 0.055,
    power: 2900, push: 150, top: 24, drag: 0.09, brake: 1.0, drive: 0, steer: 0.86, roll: 0.35,
    grip: { tarmac: 1.12, concrete: 1.02, gravel: 0.66, dirt: 0.7, grass: 0.5 }, tail: 0.93, slide: 0.9, peak: 0.15, down: 0.03, drifts: true,
    sound: { type: 'engine', base: 70, top: 290 }, gears: 5, eye: [0, 0.15, -0.17],
  },
  // rally cars: at their best on gravel and dirt, and a step behind the Vento GT on tarmac
  {
    id: 'quattro', name: 'Audi Quattro', kind: 'Rally car', blurb: 'The heavy one that brought four-wheel drive to rallying. It pulls out of gravel like a tractor, but runs wide on tarmac if you rush it.',
    stats: { Speed: 4, Grip: 3, 'Off road': 5 },
    mass: 12.5, size: [0.24, 0.18, 0.5], axle: [-0.3, 0.28], track: 0.2, wheel: 0.082, cg: 0.135, spring: 0.028, travel: 0.09,
    power: 3000, push: 165, top: 25, drag: 0.1, brake: 1.12, drive: 0.5, steer: 0.5, roll: 0.42,
    grip: { tarmac: 1.17, concrete: 1.14, gravel: 1.13, dirt: 1.14, grass: 0.84 }, tail: 1.14, slide: 0.88, peak: 0.15, down: 0.045,
    sound: { type: 'engine', base: 58, top: 255 }, gears: 5, eye: [0, 0.155, -0.17],
  },
  {
    id: 'stratos', name: 'Lancia Stratos', kind: 'Rally car', blurb: 'A tiny wedge with the engine in the middle and power to the rear wheels. It turns in an instant, and bites if you are clumsy.',
    stats: { Speed: 4, Grip: 3, 'Off road': 4 },
    mass: 9.5, size: [0.235, 0.13, 0.43], axle: [-0.235, 0.235], track: 0.198, wheel: 0.08, cg: 0.112, spring: 0.029, travel: 0.095,
    power: 2950, push: 130, top: 25.5, drag: 0.085, brake: 1.2, drive: 0, steer: 0.6, roll: 0.34,
    grip: { tarmac: 1.24, concrete: 1.19, gravel: 1.12, dirt: 1.15, grass: 0.72 }, tail: 1.06, slide: 0.86, peak: 0.13, down: 0.04,
    sound: { type: 'engine', base: 84, top: 345 }, gears: 5, eye: [0, 0.128, -0.12],
  },
  {
    id: 'impreza', name: 'Subaru Impreza', kind: 'Rally car', blurb: 'Even power to all four wheels and no bad habits. Quick on everything, and the easiest rally car to trust.',
    stats: { Speed: 4, Grip: 4, 'Off road': 5 },
    mass: 11.3, size: [0.24, 0.18, 0.5], axle: [-0.3, 0.28], track: 0.2, wheel: 0.082, cg: 0.128, spring: 0.026, travel: 0.09,
    power: 3000, push: 150, top: 25.3, drag: 0.095, brake: 1.2, drive: 0.45, steer: 0.52, roll: 0.38,
    grip: { tarmac: 1.23, concrete: 1.19, gravel: 1.1, dirt: 1.11, grass: 0.8 }, tail: 1.1, slide: 0.88, peak: 0.14, down: 0.05,
    sound: { type: 'engine', base: 52, top: 225 }, gears: 6, eye: [0, 0.165, -0.15],
  },
  {
    id: 'rs200', name: 'Ford RS200', kind: 'Rally car', blurb: 'Light, short and wildly powerful, with the engine behind you. Be gentle with the throttle until it points straight.',
    stats: { Speed: 5, Grip: 3, 'Off road': 5 },
    mass: 10, size: [0.24, 0.175, 0.46], axle: [-0.29, 0.29], track: 0.2, wheel: 0.082, cg: 0.122, spring: 0.028, travel: 0.092,
    power: 3500, push: 170, top: 26.3, drag: 0.095, brake: 1.16, drive: 0.36, steer: 0.52, roll: 0.37,
    grip: { tarmac: 1.2, concrete: 1.16, gravel: 1.08, dirt: 1.09, grass: 0.78 }, tail: 1.01, slide: 0.85, peak: 0.14, down: 0.05,
    sound: { type: 'engine', base: 72, top: 305 }, gears: 5, eye: [0, 0.16, -0.17],
  },
  {
    id: 'focus', name: 'Ford Focus RS', kind: 'Rally car', blurb: 'Wide, planted and calm at any speed. The quickest rally car on tarmac, and barely slower when the road turns to stones.',
    stats: { Speed: 4, Grip: 5, 'Off road': 4 },
    mass: 11.8, size: [0.25, 0.19, 0.475], axle: [-0.31, 0.29], track: 0.208, wheel: 0.084, cg: 0.124, spring: 0.024, travel: 0.085,
    power: 3150, push: 158, top: 25.8, drag: 0.1, brake: 1.22, drive: 0.42, steer: 0.5, roll: 0.34,
    grip: { tarmac: 1.29, concrete: 1.24, gravel: 1.07, dirt: 1.08, grass: 0.76 }, tail: 1.08, slide: 0.86, peak: 0.135, down: 0.06,
    sound: { type: 'engine', base: 64, top: 275 }, gears: 6, eye: [0, 0.178, -0.17],
  },
];
export const PAINTS = [['orange', 'Orange', '#d2572a'], ['teal', 'Teal', '#2f7f86'], ['mustard', 'Mustard', '#e0a531'], ['cream', 'Cream', '#efe3c8'], ['navy', 'Navy', '#34466b'], ['red', 'Red', '#b4302a'], ['green', 'Green', '#5c8a4a'], ['plum', 'Plum', '#7a4668'], ['sky', 'Sky blue', '#6fa9bf'], ['graphite', 'Graphite', '#45484d'], ['pink', 'Pink', '#dc8f93'], ['lime', 'Lime', '#b3bf45']];
export const DRIVERS = ['Marlow', 'Sato', 'Bianchi', 'Okafor', 'Lindqvist', 'Reyes', 'Dube', 'Novak', 'Hart', 'Kaur', 'Moreau'];
