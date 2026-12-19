import { handle } from '../../lib/api.js';
import { cfStore } from '../../lib/cf-store.js';

export const onRequest = ({ request, env }) => handle(request, env, cfStore(env));
