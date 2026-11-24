// Dev-server proxy (`ng serve web`). The Fastify app runs inside
// the dev server; game sockets go to a separate listener so Vite's
// own HMR socket is left alone.
const wsPort = process.env.ACQUIRE_DEV_WS_PORT ?? '4001';

export default {
  '/ws': {
    target: `http://127.0.0.1:${wsPort}`,
    ws: true,
  },
};
