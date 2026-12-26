import { NodeSDK } from '@opentelemetry/sdk-node';
import {
  isHealthCheck,
  isTelemetryEnabled,
  shutdownTelemetry,
  startTelemetry,
} from '@/infrastructure/telemetry/telemetry';
import { TelemetryShutdownService } from '@/infrastructure/telemetry/telemetry-shutdown.service';

describe('telemetry', () => {
  const originalEnv = process.env;
  let start: jest.SpyInstance;
  let shutdown: jest.SpyInstance;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'production',
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:4318',
      OTEL_METRICS_EXPORTER: 'none',
    };
    delete process.env.OTEL_SDK_DISABLED;
    start = jest.spyOn(NodeSDK.prototype, 'start').mockImplementation();
    shutdown = jest
      .spyOn(NodeSDK.prototype, 'shutdown')
      .mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await shutdownTelemetry();
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  it('is disabled without an OTLP endpoint', () => {
    delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
    expect(isTelemetryEnabled()).toBe(false);
    startTelemetry();
    expect(start).not.toHaveBeenCalled();
  });

  it('is disabled by OTEL_SDK_DISABLED and in tests', () => {
    process.env.OTEL_SDK_DISABLED = 'true';
    expect(isTelemetryEnabled()).toBe(false);
    delete process.env.OTEL_SDK_DISABLED;
    process.env.NODE_ENV = 'test';
    expect(isTelemetryEnabled()).toBe(false);
  });

  it('starts once and flushes when the application shuts down', async () => {
    startTelemetry();
    startTelemetry();
    expect(start).toHaveBeenCalledTimes(1);

    await new TelemetryShutdownService().onApplicationShutdown();
    expect(shutdown).toHaveBeenCalledTimes(1);
  });

  it('does not block the shutdown when the collector is unavailable', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    shutdown.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    startTelemetry();

    await expect(shutdownTelemetry()).resolves.toBeUndefined();
    expect(consoleError).toHaveBeenCalled();
  });

  it('gives up when the collector does not answer in time', async () => {
    jest.useFakeTimers();
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    shutdown.mockReturnValueOnce(new Promise(() => undefined));
    startTelemetry();

    const result = shutdownTelemetry();
    await jest.advanceTimersByTimeAsync(5_000);
    await expect(result).resolves.toBeUndefined();
    expect(consoleError).toHaveBeenCalled();
    jest.useRealTimers();
  });

  it.each([
    ['/health', true],
    ['/health/ready', true],
    ['/health?x=1', true],
    ['/healthy', false],
    ['/work-orders', false],
  ])('recognizes health checks: %s', (url, expected) => {
    expect(isHealthCheck({ url })).toBe(expected);
  });
});
