import { Logger } from '@nestjs/common';
import { PinoLoggerService } from '@/infrastructure/logging/pino-logger.service';

describe('PinoLoggerService', () => {
  let lines: Record<string, any>[];
  let logger: PinoLoggerService;

  beforeEach(() => {
    lines = [];
    logger = new PinoLoggerService({
      write: (line: string) => lines.push(JSON.parse(line)),
    });
  });

  it('writes JSON with the context sent by the Nest Logger', () => {
    Logger.overrideLogger(logger);
    try {
      new Logger('Orders').log('OS aberta');
      new Logger('Orders').error('Falhou', 'Error: x\n    at file.ts:1:1');
    } finally {
      Logger.overrideLogger(true);
    }

    expect(lines[0]).toMatchObject({
      level: 30,
      context: 'Orders',
      msg: 'OS aberta',
    });
    expect(lines[1]).toMatchObject({
      level: 50,
      context: 'Orders',
      msg: 'Falhou',
      stack: 'Error: x\n    at file.ts:1:1',
    });
  });

  it('accepts a stack without a context', () => {
    logger.error('Falhou', 'Error: x\n    at file.ts:1:1');
    expect(lines[0].stack).toContain('at file.ts');
    expect(lines[0].context).toBeUndefined();
  });

  it('serializes errors and objects', () => {
    logger.error(new Error('sem banco'), 'ExceptionsHandler');
    logger.warn({ code: 1 }, { extra: true }, 'Ctx');

    expect(lines[0]).toMatchObject({
      msg: 'sem banco',
      context: 'ExceptionsHandler',
      err: { type: 'Error', message: 'sem banco' },
    });
    expect(lines[1]).toMatchObject({
      level: 40,
      data: { code: 1 },
      extra: [{ extra: true }],
      context: 'Ctx',
    });
  });

  it('maps fatal and drops debug levels by default', () => {
    logger.debug('a');
    logger.verbose('b');
    logger.fatal('c');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ level: 60, msg: 'c' });
  });
});
