import { IncomingMessage } from 'http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import {
  ExpressInstrumentation,
  ExpressLayerType,
} from '@opentelemetry/instrumentation-express';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { NestInstrumentation } from '@opentelemetry/instrumentation-nestjs-core';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { PinoInstrumentation } from '@opentelemetry/instrumentation-pino';
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node';
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace';
import { UrlRedactionSpanProcessor } from './url-redaction.span-processor';

const DEFAULT_SERVICE_NAME = 'oficina-backend';
// Sem o detector "process", que enviaria o usuário do sistema e os caminhos da máquina
const DEFAULT_RESOURCE_DETECTORS = 'env,host,serviceinstance';
// Bem abaixo do terminationGracePeriodSeconds (30 s) do Kubernetes
const SHUTDOWN_TIMEOUT_MS = 5_000;
// Padrão do SDK: 10 s. As tentativas pendentes mantêm o processo vivo no encerramento.
const DEFAULT_EXPORT_TIMEOUT_MS = '3000';

let sdk: NodeSDK | undefined;

/** A telemetria é opcional: só liga quando há um destino OTLP configurado. */
export function isTelemetryEnabled(): boolean {
  return (
    Boolean(process.env.OTEL_EXPORTER_OTLP_ENDPOINT) &&
    process.env.OTEL_SDK_DISABLED !== 'true' &&
    process.env.NODE_ENV !== 'test'
  );
}

/** As probes do Kubernetes chamam /health a cada poucos segundos e só gerariam ruído. */
export function isHealthCheck(request: Pick<IncomingMessage, 'url'>): boolean {
  return /^\/health(\/ready)?\/?(\?|$)/.test(request.url ?? '');
}

export function startTelemetry(): void {
  if (sdk || !isTelemetryEnabled()) return;

  process.env.OTEL_NODE_RESOURCE_DETECTORS ||= DEFAULT_RESOURCE_DETECTORS;
  process.env.OTEL_EXPORTER_OTLP_TIMEOUT ||= DEFAULT_EXPORT_TIMEOUT_MS;

  sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME || DEFAULT_SERVICE_NAME,
    // Métricas e logs usam os exportadores OTLP padrão do SDK, configurados por OTEL_*
    spanProcessors: [
      new UrlRedactionSpanProcessor(),
      new BatchSpanProcessor({ exporter: new OTLPTraceExporter() }),
    ],
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: isHealthCheck,
        requireParentforOutgoingSpans: true,
      }),
      new ExpressInstrumentation({
        ignoreLayersType: [ExpressLayerType.MIDDLEWARE],
      }),
      new NestInstrumentation(),
      new PgInstrumentation({
        // Ignora consultas soltas; as migrations aparecem dentro do trace de boot do NestJS
        requireParentSpan: true,
        ignoreConnectSpans: true,
        // Os valores dos parâmetros podem conter dados pessoais (CPF, e-mail)
        enhancedDatabaseReporting: false,
      }),
      // fetch: FIPE e Resend
      new UndiciInstrumentation({ requireParentforSpans: true }),
      // Acrescenta trace_id/span_id aos logs e os envia por OTLP
      new PinoInstrumentation(),
      new RuntimeNodeInstrumentation(),
    ],
  });
  sdk.start();
}

/**
 * Envia o que ainda está em memória. Se o Collector estiver fora do ar, desiste após
 * SHUTDOWN_TIMEOUT_MS: a telemetria não pode impedir nem atrasar demais o encerramento.
 */
export async function shutdownTelemetry(): Promise<void> {
  if (!sdk) return;
  const current = sdk;
  sdk = undefined;

  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Sem resposta em ${SHUTDOWN_TIMEOUT_MS} ms`)),
      SHUTDOWN_TIMEOUT_MS,
    );
  });
  try {
    await Promise.race([current.shutdown(), timeout]);
  } catch (error) {
    console.error('Falha ao encerrar a telemetria', error);
  } finally {
    clearTimeout(timer);
  }
}
