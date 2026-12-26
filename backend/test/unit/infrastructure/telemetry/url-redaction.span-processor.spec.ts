import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from '@opentelemetry/sdk-trace';
import {
  UrlRedactionSpanProcessor,
  redactUrl,
} from '@/infrastructure/telemetry/url-redaction.span-processor';

const TOKEN = 'jfNjP36wP8xb2RRdq2oCmlRtvSIxzjMnjlGOT7vAkk3SdY5S';

describe('redactUrl', () => {
  it.each([
    [
      `/work-order-approvals/${TOKEN}/approve`,
      '/work-order-approvals/REDACTED/approve',
    ],
    [
      `/Work-Order-Approvals/${TOKEN}/reject?x=1`,
      '/Work-Order-Approvals/REDACTED/reject?REDACTED',
    ],
    [`/work-order-approvals/${TOKEN}`, '/work-order-approvals/REDACTED'],
    [
      `https://api.example.com/work-order-approvals/${TOKEN}/approve`,
      'https://api.example.com/work-order-approvals/REDACTED/approve',
    ],
    ['/users?search=39053344705', '/users?REDACTED'],
    ['/work-orders/123/status', '/work-orders/123/status'],
  ])('redacts %s', (url, expected) => {
    expect(redactUrl(url)).toBe(expected);
  });
});

describe('UrlRedactionSpanProcessor', () => {
  it('redacts every URL attribute before the span is exported', async () => {
    const exporter = new InMemorySpanExporter();
    const provider = new TracerProvider({
      spanProcessors: [
        new UrlRedactionSpanProcessor(),
        new SimpleSpanProcessor({ exporter }),
      ],
    });
    const path = `/work-order-approvals/${TOKEN}/approve`;

    const span = provider.getTracer('test').startSpan('GET', {
      attributes: { 'url.path': path, 'url.query': 'cpf=39053344705' },
    });
    // Atributo incluído depois do início, como faz a instrumentação do NestJS
    span.setAttribute('url.full', `${path}?cpf=39053344705`);
    span.setAttribute('http.route', '/work-order-approvals/:token/:decision');
    span.end();

    const [exported] = exporter.getFinishedSpans();
    expect(exported.attributes).toEqual({
      'url.path': '/work-order-approvals/REDACTED/approve',
      'url.query': 'REDACTED',
      'url.full': '/work-order-approvals/REDACTED/approve?REDACTED',
      'http.route': '/work-order-approvals/:token/:decision',
    });
    await provider.shutdown();
  });
});
