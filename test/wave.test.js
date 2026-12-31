import assert from "node:assert/strict";
import { test } from "node:test";
import { lens } from "../public/js/wave.js";

test("l'onda è massima al centro, cala con la distanza e si spegne senza scatti", () => {
  assert.equal(lens(0).scale, 1.15);
  assert.equal(lens(0).push, 0);
  const scales = [0, 0.5, 1, 1.5, 2.09].map((d) => lens(d).scale);
  assert.deepEqual(scales, [...scales].sort((a, b) => b - a));
  assert.ok(lens(2.09).scale < 1.001 && lens(2.09).push < 0.01);
  assert.deepEqual(lens(4), { scale: 1, push: 0 });
});

test("le caselle vicine non si sovrappongono a quella ingrandita", () => {
  // Posizioni in caselle; la larghezza a riposo è 0,82.
  for (let from = 0; from < 3; from++) {
    const [a, b] = [lens(from), lens(from + 1)];
    const distance = from + 1 + b.push - (from + a.push);
    assert.ok(distance >= (0.82 * (a.scale + b.scale)) / 2 - 0.02, `tra ${from} e ${from + 1}: ${distance}`);
  }
});
