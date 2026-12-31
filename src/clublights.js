// Lights that come on after dark at the club and in the village: runway edges, lamp posts and lit windows.
import * as THREE from 'three';
const WARM = [1, 0.72, 0.4], WHITE = [1, 0.9, 0.7], hash = i => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };

export function clubLights(homes, height) {
  const lamps = [], posts = [], poles = [[-17, 27.5, 4.6], [15, 28, 4.6], [22, 40.5, 5]], lamp = (x, y, z, reach, c, k, size) => lamps.push([x, y, z, reach, c[0] * k, c[1] * k, c[2] * k, size]); // [x, y, z, how far it lights, colour, halo size]
  for (let x = -75; x <= 75; x += 15) for (const z of [-7, 7]) { posts.push([x, z]); lamp(x, 0.2, z, 3, WHITE, 0.36, 0.5); }
  for (let i = -2; i <= 2; i++) for (const [x, c] of [[-76.2, [0.15, 1, 0.45]], [76.2, [1, 0.14, 0.08]]]) { posts.push([x, i * 2.6]); lamp(x, 0.2, i * 2.6, 0, c, 1, 0.6); } // green where you come in, red at the far end
  for (const [x, z, h] of poles) lamp(x, h, z, 15, WARM, 0.8, 1.1);
  lamp(-30, 2.4, 35.9, 11, WARM, 0.75, 0.8); lamp(-24, 5.35, 13, 5.5, WHITE, 0.8, 0.5);
  lamp(28, height(28, -400) + 30.2, -400, 0, [1, 0.12, 0.06], 1, 2.4); lamp(-235, height(-235, -215) + 6.2, -208.4, 17, WARM, 0.8, 1.6);
  const P = [], C = [], quad = (x, y, z, w, h, ry, lz, k) => { const c = Math.cos(ry), s = Math.sin(ry), p = (a, b) => [x + a * c + lz * s, y + b, z - a * s + lz * c], q = [p(-w, -h), p(w, -h), p(w, h), p(-w, h)]; for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i]); C.push(1 * k, 0.6 * k, 0.24 * k); } };
  quad(-30.4, 1.6, 36.92, 1.5, 0.55, 0, 0, 0.95); quad(-34, 1.6, 36.92, 1, 0.55, 0, 0, 0.8);
  homes.forEach(([x, y, z, ry], n) => { for (const lz of [-3.54, 3.54]) for (const a of [-2.5, 0, 2.5]) { const k = hash(n * 7 + a * 1.3 + lz); if (k > 0.3) quad(x + a * Math.cos(ry), y + 2.4, z - a * Math.sin(ry), 0.62, 0.7, ry, lz, 0.55 + k * 0.45); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const windows = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false })); windows.visible = false; return { lamps, posts, poles, windows };
}
