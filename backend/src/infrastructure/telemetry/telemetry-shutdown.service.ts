import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { shutdownTelemetry } from './telemetry';

// Roda depois que o servidor HTTP fechou, então inclui os spans das últimas requisições.
@Injectable()
export class TelemetryShutdownService implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await shutdownTelemetry();
  }
}
