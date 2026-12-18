import { PharmaciesService } from './pharmacies.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { GooglePlacesProvider } from './providers/google-places.provider';
import { ConfigService } from '@nestjs/config';

const createRedisMock = () => ({
  get: jest.fn(),
  set: jest.fn(),
  keys: jest.fn(),
  del: jest.fn(),
});

describe('PharmaciesService cache behavior', () => {
  it('keeps nearby results distinct for nearby but different coordinates', async () => {
    const values = new Map<string, string>();
    const redis = { get: jest.fn(async (key: string) => values.get(key) ?? null), set: jest.fn(async (key: string, value: string) => { values.set(key, value); }) };
    const prisma = { pharmacy: { findMany: jest.fn().mockResolvedValue([{ id: 'a', lat: 0, lng: 0 }]) } } as unknown as PrismaService;
    const service = new PharmaciesService(prisma, { redis } as unknown as RedisService, {} as GooglePlacesProvider, {} as ConfigService);
    expect((await service.nearby({ lat: 0, lng: 0, radiusMeters: 30 }) as any).count).toBe(1);
    expect((await service.nearby({ lat: 0.0004, lng: 0, radiusMeters: 30 }) as any).count).toBe(0);
    expect([...values.keys()].every((key) => key.startsWith('pharmacies:nearby:v2:'))).toBe(true);
  });
  it('flushes list, nearby and detail caches after a city sync', async () => {
    const redis = createRedisMock();
    const cachedKeys: Record<string, string[]> = {
      'pharmacies:*:rabat*': ['pharmacies:list:rabat:1:20::'],
      'pharmacies:nearby:*': ['pharmacies:nearby:v2:33.5:-7.6:3000:30'],
      'pharmacies:detail:*': ['pharmacies:detail:abc'],
    };
    redis.keys.mockImplementation(async (pattern: string) => cachedKeys[pattern] ?? []);

    const prisma = {
      syncJob: {
        create: jest.fn().mockResolvedValue({ id: 'job-1' }),
        update: jest.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;
    const mapsProvider = {
      fetchCityPharmacies: jest.fn().mockResolvedValue({ items: [], fetchedCount: 0 }),
    } as unknown as GooglePlacesProvider;
    const configService = { get: jest.fn() } as unknown as ConfigService;

    const service = new PharmaciesService(prisma, { redis } as unknown as RedisService, mapsProvider, configService);

    await service.sync({ city: 'Rabat' });

    expect(redis.keys).toHaveBeenCalledWith('pharmacies:*:rabat*');
    expect(redis.keys).toHaveBeenCalledWith('pharmacies:nearby:*');
    expect(redis.keys).toHaveBeenCalledWith('pharmacies:detail:*');
    expect(redis.del).toHaveBeenCalledTimes(3);
  });
  it('returns cached list when available', async () => {
    const prisma = {
      pharmacy: {
        count: jest.fn(),
        findMany: jest.fn(),
      },
    } as unknown as PrismaService;

    const redis = createRedisMock();
    redis.get.mockResolvedValue(JSON.stringify({ items: [], total: 0, page: 1, limit: 20 }));

    const redisService = { redis } as unknown as RedisService;
    const mapsProvider = {} as GooglePlacesProvider;
    const configService = { get: jest.fn().mockReturnValue('false') } as unknown as ConfigService;

    const service = new PharmaciesService(prisma, redisService, mapsProvider, configService);

    const result = await service.list({ city: 'Rabat' });

    expect(result.total).toBe(0);
    expect(prisma.pharmacy.count).not.toHaveBeenCalled();
  });

  it('writes list cache on miss', async () => {
    const prisma = {
      pharmacy: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([{ id: '1', name: 'Pharmacy' }]),
      },
    } as unknown as PrismaService;

    const redis = createRedisMock();
    redis.get.mockResolvedValue(null);

    const redisService = { redis } as unknown as RedisService;
    const mapsProvider = {} as GooglePlacesProvider;
    const configService = { get: jest.fn().mockReturnValue('false') } as unknown as ConfigService;

    const service = new PharmaciesService(prisma, redisService, mapsProvider, configService);

    const result = await service.list({ city: 'Rabat' });

    expect(result.total).toBe(1);
    expect(redis.set).toHaveBeenCalled();
  });
});
