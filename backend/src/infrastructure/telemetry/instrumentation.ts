// Precisa ser o PRIMEIRO import do main.ts: o OpenTelemetry só instrumenta os módulos
// (http, express, pg, pino...) carregados depois que ele inicia.
import { loadEnvironment } from '../../config/environment';
import { startTelemetry } from './telemetry';

// O ConfigModule só lê o .env mais tarde, na criação do AppModule
loadEnvironment();
startTelemetry();
