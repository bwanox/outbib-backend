import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  it('uses the pharmacy schema client', () => {
    const client = new PrismaService();
    expect(client.pharmacy).toBeDefined();
    expect(client.syncJob).toBeDefined();
  });
});
