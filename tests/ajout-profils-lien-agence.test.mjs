import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../src/lib/casting/agents-actions.ts',import.meta.url),'utf8');
const corps=src.slice(src.indexOf('export async function ajouterProfilsParLiens'));
test('ajout par liens : accès au projet vérifié, agent et rôle du même projet, 10 liens max, page lue par lirePage', ()=>{
  assert.match(corps,/checkProjetAccess\(projetId\)/);
  assert.match(corps,/from\("casting_agents"\)\.select\("id"\)\.eq\("id", lienAgentId\)\.eq\("projet_id", projetId\)/);
  assert.match(corps,/from\("casting_roles"\)\.select\("id"\)\.eq\("id", roleId\)\.eq\("projet_id", projetId\)/);
  assert.match(corps,/liens\.length > 10/);
  assert.match(corps,/await lirePage\(lien\)/);
});

import ts from 'typescript';
const fn=src.slice(src.indexOf('function nomDepuisPage'),src.indexOf('export type ResultatAjoutLien'));
const nomDepuisPage=new Function(ts.transpile(fn)+'; return nomDepuisPage;')();
test('nom lu sur la page : le nom de l’agence en premier est écarté, le nom présent dans le lien est préféré', ()=>{
  const url='https://www.agence-exemple.test/artiste.cfm/123_1-jeanne_fictive.html';
  assert.deepEqual(nomDepuisPage({titre:'AGENCEX | Jeanne Fictive',entetes:['AGENCEX','Jeanne Fictive','Informations casting'],site:'AGENCEX'},url),{prenom:'Jeanne',nom:'Fictive'});
  assert.deepEqual(nomDepuisPage({titre:'Jeanne Fictive - AGENCEX',entetes:[],site:null},url),{prenom:'Jeanne',nom:'Fictive'});
  assert.equal(nomDepuisPage({titre:'AGENCEX',entetes:['AGENCEX'],site:'AGENCEX'},url),null);
});
