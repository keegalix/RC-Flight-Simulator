// Shared look: matte two-tone shading, flat facets, a small warm palette. No surface textures, no reflections.
import * as THREE from 'three';
const N = 64, d = new Uint8Array(N * 4);
for (let i = 0; i < N; i++) { const x = i / (N - 1), s = Math.min(1, Math.max(0, (x - 0.5) / 0.09)), k = (s * s * (3 - 2 * s)) * (0.8 + 0.2 * Math.min(1, Math.max(0, (x - 0.6) / 0.35))); d.fill(Math.round(k * 255), i * 4, i * 4 + 4); }
const ramp = new THREE.DataTexture(d, N, 1); ramp.minFilter = ramp.magFilter = THREE.LinearFilter; ramp.needsUpdate = true;
export const toon = o => new THREE.MeshToonMaterial({ gradientMap: ramp, ...o });
export const facet = g => { const q = g.index ? g.toNonIndexed() : g; q.computeVertexNormals(); return q; };
export const PAL = { cream: '#f3e8d0', mustard: '#dba034', orange: '#cf5a2c', teal: '#2f5658', blue: '#4f7f8f', ink: '#2e2b2b', sage: '#8f9f6d', haze: '#f1dcb8' };
