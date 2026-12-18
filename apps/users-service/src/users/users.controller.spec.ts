import { UsersController } from './users.controller';

describe('UsersController profile projection', () => {
  const req = {
    user: {
      sub: 'synthetic-id',
      email: 'person@example.test',
      role: 'user',
      status: 'active',
    },
  };

  it('returns persisted measurements from GET /me', async () => {
    const service = {
      getProfile: async () => ({
        id: 'synthetic-id',
        email: 'person@example.test',
        firstName: 'Synthetic',
        lastName: 'Person',
        heightCm: 172,
        weightKg: 68.5,
        role: 'user',
        status: 'active',
      }),
    };
    const controller = new UsersController(service as any);

    const me = await controller.me(req);

    expect(me.heightCm).toBe(172);
    expect(me.weightKg).toBe(68.5);
  });

  it('forwards measurements on PATCH /me and returns them', async () => {
    const upsertProfile = jest.fn(async (_id: string, _email: string, dto: any) => ({
      id: 'synthetic-id',
      email: 'person@example.test',
      ...dto,
    }));
    const controller = new UsersController({ upsertProfile } as any);

    const me = await controller.updateMe(req, { heightCm: 172, weightKg: 68.5 });

    expect(upsertProfile).toHaveBeenCalledWith('synthetic-id', 'person@example.test', {
      heightCm: 172,
      weightKg: 68.5,
    });
    expect(me.heightCm).toBe(172);
    expect(me.weightKg).toBe(68.5);
  });
});
