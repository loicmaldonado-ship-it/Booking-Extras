import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verdictVideo, TAILLE_MIN_VIDEO } from '../src/lib/casting/vraie-video.ts';

const octets = (s) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
const gros = TAILLE_MIN_VIDEO * 10;

test('selftape (16/12) : un raccourci YouTube ou une page web nommés .mp4 sont refusés', () => {
  const raccourci = '[InternetShortcut]\r\nURL=https://youtu.be/abc\r\n';
  const r1 = verdictVideo(octets(raccourci), 74);
  assert.equal(r1.ok, false);
  assert.match(r1.message, /raccourci/);
  const r2 = verdictVideo(octets('<!DOCTYPE html><html lang="fr">'), 6152);
  assert.equal(r2.ok, false);
  assert.match(r2.message, /page web/);
  assert.equal(verdictVideo(octets('bonjour tout le monde'), gros).ok, false);
});

test('selftape : les vraies vidéos passent (MP4, MOV, WebM, AVI), une vidéo vide non', () => {
  assert.deepEqual(verdictVideo(octets('\0\0\0\x20ftypisom'), gros), { ok: true });
  assert.deepEqual(verdictVideo(octets('\0\0\0\x14ftypqt  '), gros), { ok: true });
  assert.deepEqual(verdictVideo(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2]), gros), { ok: true });
  assert.deepEqual(verdictVideo(octets('RIFF\x10\0\0\0AVI LIST'), gros), { ok: true });
  assert.equal(verdictVideo(octets('\0\0\0\x20ftypisom'), 500).ok, false);
});

test('selftape : la vérification a lieu avant l’envoi de la vidéo', () => {
  const form = readFileSync(new URL('../src/components/casting/casting-upload-form.tsx', import.meta.url), 'utf8');
  const debut = form.indexOf('async function lancerVideo');
  assert.ok(form.indexOf('verifierVraieVideo(file)', debut) < form.indexOf('envoyerVideo({', debut));
});
