// Vercel Node Web Handler: no .listen(), no local disk writes.
import server from '../server.js';
const app = server.createApplication({ cloud: true });
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/$/, '');
    const direct = pathname.startsWith('/api/') ? pathname.slice(5) : '';
    // Vercel may retain the original pathname or supply the rewritten endpoint.
    const endpoint = server.routes.has(direct) ? direct : url.searchParams.get('route') || '';
    return app.api(request, endpoint);
  }
};
