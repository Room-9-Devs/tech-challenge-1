// Primeiro import: o OpenTelemetry precisa iniciar antes dos módulos que ele instrumenta
import './infrastructure/telemetry/instrumentation';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { DomainExceptionFilter } from './infrastructure/http/filters/domain-exception.filter';
import { AppValidationPipe } from './infrastructure/http/pipes/app-validation.pipe';
import { RepairSeedService } from './infrastructure/database/typeorm/seeds/repair.seed';
import { ProductSeedService } from './infrastructure/database/typeorm/seeds/product.seed';
import { EventTypeSeedService } from './infrastructure/database/seeds/event-type.seed';
import { PinoLoggerService } from './infrastructure/logging/pino-logger.service';
import { isTelemetryEnabled } from './infrastructure/telemetry/telemetry';

process.on('unhandledRejection', (reason) => {
  new Logger('Process').error(
    `Unhandled rejection: ${reason instanceof Error ? reason.stack : String(reason)}`,
  );
});

async function bootstrap() {
  // JSON em produção ou com a telemetria ligada; no desenvolvimento, o log colorido do NestJS
  const structuredLogs =
    process.env.NODE_ENV === 'production' || isTelemetryEnabled();
  const app = await NestFactory.create(
    AppModule,
    structuredLogs ? { logger: new PinoLoggerService() } : {},
  );

  app.useGlobalPipes(new AppValidationPipe());
  app.getHttpAdapter().getInstance().set('query parser', 'extended');

  // Atrás do Gateway/LB, o IP real vem em X-Forwarded-For (usado no rate limit do login).
  // TRUST_PROXY=<número de proxies confiáveis>; sem valor, não confia em nenhum.
  const trustProxy = Number(process.env.TRUST_PROXY);
  if (trustProxy > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustProxy);
  }

  // Encerramento limpo (SIGTERM) nos rollouts e no scale-down do Kubernetes
  app.enableShutdownHooks();

  app.useGlobalFilters(new DomainExceptionFilter());

  const config = new DocumentBuilder()
    .setTitle('API da Oficina Mecânica')
    .setDescription(
      'API da oficina mecânica: autenticação JWT, usuários (clientes e funcionários), permissões, ' +
        'veículos, tipos de reparo/serviço, produtos e estoque, ordens de serviço com orçamento e ' +
        'aprovação por e-mail, estatísticas de tempo de execução e histórico de eventos.',
    )
    .setVersion('1.0.0')
    .addTag('Autenticação', 'Login, renovação de token, logout e troca de senha')
    .addTag('Usuários', 'Cadastro e consulta de clientes e funcionários')
    .addTag('Permissões', 'Roles disponíveis e troca de role de um usuário')
    .addTag('Tipos de Reparo/Serviço', 'Catálogo de serviços oferecidos pela oficina')
    .addTag('Produtos', 'Catálogo de peças e insumos')
    .addTag('Estoque', 'Saldo por produto e movimentações de entrada, saída e ajuste')
    .addTag('Veículos', 'Veículos dos clientes e consulta de preços na tabela FIPE')
    .addTag('Ordens de Serviço', 'Abertura, itens do orçamento, status e confirmação de pagamento')
    .addTag('Estatísticas', 'Indicadores das ordens de serviço por período, incluindo tempos médios de execução')
    .addTag('Aprovação de Orçamento', 'Páginas abertas pelo link enviado ao cliente por e-mail')
    .addTag('Eventos', 'Histórico de auditoria por entidade')
    .addTag('Tipos de Evento', 'Catálogo dos tipos de evento registrados no histórico')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Informe o token JWT de acesso.',
        in: 'header',
      },
      'access-token',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  const port = process.env.PORT || 3000;
  await app.get(RepairSeedService).run();

  const productSeedService = app.get(ProductSeedService);
  await productSeedService.run();
  await app.get(EventTypeSeedService).run();

  await app.listen(port);

  const logger = new Logger('Bootstrap');
  logger.log(`Application is running on: http://localhost:${port}`);
  logger.log(`Swagger documentation: http://localhost:${port}/docs`);
}

bootstrap();
