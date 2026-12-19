import { handle } from '../../lib/api.js';
import { cfStore } from '../../lib/cf-store.js';

// /u/* : photos uploaded through the editor (stored in R2)
export const onRequest = ({ request, env }) => handle(request, env, cfStore(env));
