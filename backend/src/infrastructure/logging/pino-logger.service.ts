import { LoggerService } from '@nestjs/common';
import pino, { DestinationStream, Level, Logger } from 'pino';

const STACK_PATTERN = /\n\s+at /;

/**
 * Logs em JSON para o Logger do NestJS. O OpenTelemetry acrescenta trace_id e span_id a cada linha.
 * Não registra URL nem headers da requisição, que contêm tokens.
 */
export class PinoLoggerService implements LoggerService {
  private readonly logger: Logger;

  constructor(destination?: DestinationStream) {
    this.logger = destination ? pino({}, destination) : pino();
  }

  log(message: unknown, ...params: unknown[]): void {
    this.write('info', message, params);
  }

  error(message: unknown, ...params: unknown[]): void {
    this.write('error', message, params);
  }

  warn(message: unknown, ...params: unknown[]): void {
    this.write('warn', message, params);
  }

  debug(message: unknown, ...params: unknown[]): void {
    this.write('debug', message, params);
  }

  verbose(message: unknown, ...params: unknown[]): void {
    this.write('trace', message, params);
  }

  fatal(message: unknown, ...params: unknown[]): void {
    this.write('fatal', message, params);
  }

  // O Logger do NestJS chama (mensagem, ...extras, contexto); em erros, o stack vem nos extras.
  private write(level: Level, message: unknown, params: unknown[]): void {
    const extras = params.filter((param) => param !== undefined);
    const fields: Record<string, unknown> = {};

    const last = extras.at(-1);
    if (typeof last === 'string' && !STACK_PATTERN.test(last)) {
      fields.context = extras.pop();
    }
    const stackIndex = extras.findIndex(
      (extra) => typeof extra === 'string' && STACK_PATTERN.test(extra),
    );
    if (stackIndex >= 0) fields.stack = extras.splice(stackIndex, 1)[0];
    if (extras.length > 0) fields.extra = extras;

    if (message instanceof Error) {
      this.logger[level]({ ...fields, err: message }, message.message);
    } else if (typeof message === 'object' && message !== null) {
      this.logger[level]({ ...fields, data: message });
    } else {
      this.logger[level](fields, String(message));
    }
  }
}
