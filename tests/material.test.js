import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PIN_HEIGHT } from '../src/game/constants';

test('el GLB conserva els pivots de Rapier, les cotes, la veta i els colors', async () => {
  const bytes = await readFile(new URL('../models/material.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
  for (const [name, bottom, top] of [['Bitlla', 0, PIN_HEIGHT], ['Bitllot', -.12, .16], ['Anella', 0, .023]]) {
    const mesh = scene.getObjectByName(name);
    expect(mesh.position.length()).toBe(0);
    const geo = mesh.geometry;
    geo.computeBoundingBox();
    expect(geo.boundingBox.min.y).toBeCloseTo(bottom, 5);
    expect(geo.boundingBox.max.y).toBeCloseTo(top, 5);
    const { uv, position, color } = geo.attributes;
    expect(uv.count).toBe(position.count);
    expect(color.count).toBe(position.count);
    let error = 0, alpha = 1;
    for (let i = 0; i < position.count; i++) {
      const v = (position.getY(i) - bottom) / (top - bottom);
      error = Math.max(error, Math.abs(uv.getY(i) + v - 1));
      alpha = Math.min(alpha, color.getW(i));
    }
    expect(error).toBeLessThan(.0001);
    expect(alpha).toBe(1);
  }
});

test('la tanca de Vilanova conserva els tres components i els colors de Blender', async () => {
  const bytes = await readFile(new URL('../models/entorn.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
  for (const name of ['Muntant', 'Passama', 'Plaques']) {
    const { geometry } = scene.getObjectByName(name);
    const { color, position } = geometry.attributes;
    expect(position.count).toBeGreaterThan(0);
    expect(color.count).toBe(position.count);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox.isEmpty()).toBe(false);
  }
});
