// Vzhled tanků. Klíč = id z konfigurace. Místo build() lze později načíst GLB
// z public/models/ – stačí, aby výsledek měl uzly hull / turret / gun / barrel.
import * as vosa from './vosa.js';
import * as nemecko from './nemecko.js';
import * as sssr from './sssr.js';
import * as usa from './usa.js';
import * as condor from './condor.js';
import * as britanie from './britanie.js';
import * as doplnky from './doplnky.js';
import * as cesko from './cesko.js';
import * as obri from './obri.js';
import * as premium from './premium.js';
export const MODELS = { ...nemecko, ...sssr, ...usa, ...condor, ...britanie, ...doplnky, vosa, ...cesko, ...obri, ...premium };
