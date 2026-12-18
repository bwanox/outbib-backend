import { Test, TestingModule } from '@nestjs/testing';
import { CalendarService } from './calendar.service';
import { PrismaService } from '../prisma/prisma.service';
import { DateTime } from 'luxon';

describe('CalendarService - deleted reminder persistence', () => {
  let service: CalendarService;
  let prisma: any;

  const userId = 'test-user-id';
  const now = DateTime.now().setZone('UTC');
  const today = now.startOf('day');
  const tomorrow = today.plus({ days: 1 });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CalendarService,
        {
          provide: PrismaService,
          useValue: {
            calendarOccurrence: {
              findMany: jest.fn(),
              upsert: jest.fn(),
              findUnique: jest.fn(),
              update: jest.fn(),
            },
            scheduleSource: {
              findMany: jest.fn(),
              findUnique: jest.fn(),
              update: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<CalendarService>(CalendarService);
    prisma = module.get(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should NOT return occurrences from soft-deleted reminders after reload', async () => {
    // Arrange: A deleted reminder (soft-deleted source) with an existing occurrence
    const sourceId = 'source-1';
    const occurrenceId = 'occ-1';
    const scheduledAt = today.toJSDate();

    // Mock: calendarOccurrence.findMany returns empty array when correct filter is applied
    // (simulating Prisma filtering out occurrences from deleted sources)
    prisma.calendarOccurrence.findMany.mockImplementation((args: any) => {
      if (args?.where?.source?.deletedAt === null) {
        return Promise.resolve([]);
      }
      return Promise.resolve([
        {
          id: occurrenceId,
          userId,
          sourceId,
          scheduledAt,
          timezone: 'UTC',
          status: 'SCHEDULED',
          source: {
            id: sourceId,
            userId,
            type: 'NOTE',
            status: 'CANCELLED',
            title: 'Deleted Reminder',
            notes: null,
            timezone: 'UTC',
            scheduledAt,
            deletedAt: new Date(), // SOFT DELETED!
          },
        },
      ]);
    });

    // Mock: scheduleSource.findMany returns NO sources (because deletedAt is not null)
    prisma.scheduleSource.findMany.mockResolvedValue([]);

    // Act: Get calendar day for today
    const result = await service.getDay(userId, today.toISODate(), 'UTC');

    // Assert: The where clause should filter by source.deletedAt: null
    const findManyCall = prisma.calendarOccurrence.findMany.mock.calls[0][0];
    expect(findManyCall.where).toMatchObject({
      userId,
      scheduledAt: { gte: expect.any(Date), lte: expect.any(Date) },
      source: { deletedAt: null },
    });

    // Assert: Should return NO items because the source is deleted (filtered by query)
    expect(result.items).toHaveLength(0);
  });

  it('should return occurrences from ACTIVE reminders', async () => {
    // Arrange: An active reminder with an existing occurrence
    const sourceId = 'source-2';
    const occurrenceId = 'occ-2';
    const scheduledAt = today.toJSDate();

    prisma.calendarOccurrence.findMany.mockResolvedValue([
      {
        id: occurrenceId,
        userId,
        sourceId,
        scheduledAt,
        timezone: 'UTC',
        status: 'SCHEDULED',
        source: {
          id: sourceId,
          userId,
          type: 'NOTE',
          status: 'ACTIVE',
          title: 'Active Reminder',
          notes: null,
          timezone: 'UTC',
          scheduledAt,
          deletedAt: null,
        },
      },
    ]);

    prisma.scheduleSource.findMany.mockResolvedValue([]);

    // Act
    const result = await service.getDay(userId, today.toISODate(), 'UTC');

    // Assert: Should return the occurrence
    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe('Active Reminder');
  });

  it('should return occurrences from SNOOZED reminders', async () => {
    // Arrange: A snoozed reminder with an existing occurrence
    const sourceId = 'source-3';
    const occurrenceId = 'occ-3';
    const scheduledAt = today.toJSDate();

    prisma.calendarOccurrence.findMany.mockResolvedValue([
      {
        id: occurrenceId,
        userId,
        sourceId,
        scheduledAt,
        timezone: 'UTC',
        status: 'SCHEDULED',
        source: {
          id: sourceId,
          userId,
          type: 'NOTE',
          status: 'SNOOZED',
          title: 'Snoozed Reminder',
          notes: null,
          timezone: 'UTC',
          scheduledAt,
          deletedAt: null,
        },
      },
    ]);

    prisma.scheduleSource.findMany.mockResolvedValue([]);

    // Act
    const result = await service.getDay(userId, today.toISODate(), 'UTC');

    // Assert: Should return the occurrence
    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe('Snoozed Reminder');
  });
});
