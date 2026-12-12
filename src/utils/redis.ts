import { createClient, RedisClientType } from 'redis';

// Initialize the strongly-typed client
export const redisClient: RedisClientType = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379',
});

export const connectRedis = async () => {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }
};

export const invalidateCacheByPrefix = async (
  prefix: string,
): Promise<void> => {
  if (!redisClient.isOpen) {
    return;
  }

  try {
    const keys = await redisClient.keys(`${prefix}*`);
    if (keys.length > 0) {
      await redisClient.del(keys);
    }
  } catch (err) {
    console.error('Redis Cache Invalidation Error', err);
  }
};

redisClient.on('error', (err) => console.error('Redis Client Error', err));
