import { createApi } from './api.js';
import { sqlPersistence } from './persistence.js';

export default {
  fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    return createApi(sqlPersistence(env.DB), {
      mock: env.GLF_MOCK_DATA === 'true',
      adminPassword: env.GLF_ADMIN_PASSWORD,
      collectorKey: env.GLF_COLLECTOR_KEY,
      secure: true,
      eagleReward: env.GLF_EAGLE_REWARD === undefined ? undefined : Number(env.GLF_EAGLE_REWARD),
    })(request);
  },
};
