import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  GenericContainer,
  StartedTestContainer,
  Wait,
} from 'testcontainers';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
import { AlertPublisherWorker } from '../../src/alert-publisher/alert-publisher.worker';
import { ScorePushbackDto } from '../../src/common/score-pushback.dto';

describe('AlertPublisherWorker integration', () => {
  let rabbitMqContainer: StartedTestContainer;
  let rabbitmq: RabbitmqService;

  const emittedEvents: Array<{ room: string; dto: ScorePushbackDto }> = [];

  const mockRepo = {
    getSocketRoomForCollector: async (entityId: string) => `room:${entityId}`,
    persistAlert: async () => {},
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
    process.env['RABBITMQ_URL'] = rabbitUrl;

    rabbitmq = new RabbitmqService();
    await rabbitmq.onModuleInit();
  }, 60_000);

  afterAll(async () => {
    await rabbitmq?.beforeApplicationShutdown();
    await rabbitMqContainer?.stop();
  });

  it('emits ScorePushbackDto to the correct room', async () => {
    const worker = new AlertPublisherWorker(mockRepo, mockGateway, rabbitmq);

    const dto: ScorePushbackDto = {
      type:        'score_update',
      entity_type: 'account',
      entity_id:   'collector-xyz',
      scores:      { automation: 0.95, coordination: 0.8 },
      timestamp:   new Date().toISOString(),
    };

    await worker.handleAlertPush(dto);

    expect(emittedEvents).toHaveLength(1);
    expect(emittedEvents[0].room).toBe('room:collector-xyz');
    expect(emittedEvents[0].dto.scores.automation).toBe(0.95);
  });
}, 120_000);
