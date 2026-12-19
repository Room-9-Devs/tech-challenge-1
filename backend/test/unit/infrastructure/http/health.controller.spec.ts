import { ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { HealthController } from '@/infrastructure/http/controllers/health.controller';

describe('HealthController', () => {
  const buildController = (query: jest.Mock) =>
    new HealthController({ query } as unknown as DataSource);

  it('live responde ok sem consultar o banco', () => {
    const query = jest.fn();
    expect(buildController(query).live()).toEqual({ status: 'ok' });
    expect(query).not.toHaveBeenCalled();
  });

  it('ready responde ok quando o banco está acessível', async () => {
    const query = jest.fn().mockResolvedValue([{ '?column?': 1 }]);
    await expect(buildController(query).ready()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('ready responde 503 quando o banco não está acessível', async () => {
    const query = jest.fn().mockRejectedValue(new Error('connection refused'));
    await expect(buildController(query).ready()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
