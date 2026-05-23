import { createClient } from 'redis';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

const buildClient = (name) => {
  const client = createClient({
    url: redisUrl,
    socket: {
      reconnectStrategy: (retries) => Math.min(retries * 100, 3000)
    }
  });

  client.on('connect', () => {
    console.log(`[redis] ${name} connecting`);
  });

  client.on('ready', () => {
    console.log(`[redis] ${name} ready`);
  });

  client.on('reconnecting', () => {
    console.warn(`[redis] ${name} reconnecting`);
  });

  client.on('error', (error) => {
    console.error(`[redis] ${name} error:`, error?.message || error?.code || String(error));
  });

  return client;
};

export const redisClient = buildClient('client');
export const redisPubClient = buildClient('pub');
export const redisSubClient = buildClient('sub');

let connectPromise;

export const connectRedis = async () => {
  if (!connectPromise) {
    connectPromise = Promise.all([
      redisClient.connect(),
      redisPubClient.connect(),
      redisSubClient.connect()
    ]);
  }

  try {
    await Promise.race([
      connectPromise,
      new Promise((_, reject) => {
        const timeout = setTimeout(() => reject(new Error(`Redis connection timed out for ${redisUrl}`)), 10000);
        timeout.unref?.();
      })
    ]);
  } catch (error) {
    connectPromise = null;
    throw error;
  }

  return { redisClient, redisPubClient, redisSubClient };
};

export const disconnectRedis = async () => {
  await Promise.allSettled([
    redisSubClient.quit(),
    redisPubClient.quit(),
    redisClient.quit()
  ]);
};

export default redisClient;
