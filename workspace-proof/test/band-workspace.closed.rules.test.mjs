// The band permissions again, this time against the production file that closes the original app's 21 collections
// (production/firestore.r968-closed.rules): closing them must not change anything the band app allows or refuses.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
process.env.OOT_RULES_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'production', 'firestore.r968-closed.rules');
await import('./band-workspace.rules.test.mjs');
