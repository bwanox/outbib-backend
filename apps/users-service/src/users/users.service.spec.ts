import { UsersService } from './users.service';

jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));

describe('profile projection', () => {
  it('replaces a placeholder email when registration arrives after account metadata', async () => {
    let record: any;
    const prisma = { userProfile: { upsert: async ({ create, update }: any) => {
      record = record ? { ...record, ...update } : create;
      return record;
    } } };
    const service = new UsersService(prisma as any);
    await service.setAccountMetadata('synthetic-id', { status: 'disabled' });
    await service.upsertProfile('synthetic-id', 'person@example.test', { role: 'user' });
    expect(record.email).toBe('person@example.test');
    expect(record.status).toBe('disabled');
  });

  it('forwards measurement fields into the persisted profile', async () => {
    let record: any;
    const prisma = { userProfile: { upsert: async ({ create, update }: any) => {
      record = record ? { ...record, ...update } : create;
      return record;
    } } };
    const service = new UsersService(prisma as any);
    await service.upsertProfile('synthetic-id', 'person@example.test', { heightCm: 172, weightKg: 68.5 });
    expect(record).toMatchObject({
      id: 'synthetic-id',
      email: 'person@example.test',
      heightCm: 172,
      weightKg: 68.5,
    });
  });
});
