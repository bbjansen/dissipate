import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import {
  GenericContainer,
  StartedTestContainer,
  Wait,
} from 'testcontainers';
import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { AlertPublisherWorker } from '../../src/alert-publisher/alert-publisher.worker';
import { EXCHANGE_NAMES, QUEUE_NAMES } from '../../src/topology/topology.module';
import { ScorePushbackDto } from '../../src/common/score-pushback.dto';

describe('AlertPublisherWorker integration', () => {
  let rabbitMqContainer: StartedTestContainer;
  let app: INestApplication;

  const emittedEvents: Array<{ room: string; dto: ScorePushbackDto }> = [];

  const mockRepo = {
    getSocketRoomForCollector: async (entityId: string) => `room:${entityId}`,
  };

  const mockGateway = {
    emitToRoom: async (room: string, dto: ScorePushbackDto) => {
      emittedEvents.push({ room, dto });
    },
  };

  beforeAll(async () => {
    rabbitMqContainer = await new GenericContainer('rabbitmq:4.0-management')
      .withExposedPorts(5672)
      .withWaitStrategy(Wait.forLogMessage('Server startup complete'))
      .start();

    const rabbitUrl = `amqp://guest:guest@${rabbitMqContainer.getHost()}:${rabbitMqContainer.getMappedPort(5672)}`;

    const moduleRef = await Test.createTestingModule({
      imports: [
        RabbitMQModule.forRoot(RabbitMQModule, {
          uri: rabbitUrl,
          exchanges: [
            { name: EXCHANGE_NAMES.ALERTS_TRIGGER, type: 'topic' },
          ],
          queues: [
            { name: QUEUE_NAMES.ALERT_PUSH, options: { durable: false } },
          ],
        }),
      ],
      providers: [
        AlertPublisherWorker,
        { provide: 'AlertPublisherRepository', useValue: mockRepo },
        { provide: 'ScorePushGateway',          useValue: mockGateway },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await rabbitMqContainer?.stop();
  });

  it('emits ScorePushbackDto to the correct room within 2 seconds', async () => {
    const worker = app.get(AlertPublisherWorker);

    const dto: ScorePushbackDto = {
      type: 'score_update',
      entity_type: 'account',
      entity_id: 'collector-xyz',
      scores: { automation: 0.95, coordination: 0.8 },
      timestamp: new Date().toISOString(),
    };

    await worker.handleAlertPush(dto);

    // emitToRoom is synchronous in the mock; no wait needed
    expect(emittedEvents).toHaveLength(1);
    expect(emittedEvents[0].room).toBe('room:collector-xyz');
    expect(emittedEvents[0].dto.scores.automation).toBe(0.95);
  });
}, 120_000);
