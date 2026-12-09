// Le module des aptitudes est pur (aucune dépendance) : les tests qui simulent les imports d'une action serveur
// le fournissent tel quel, au lieu d'un faux module vide.
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/lib/figurants/aptitudes.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
export const aptitudes = {};
new Function('require', 'exports', code)(() => ({}), aptitudes);
