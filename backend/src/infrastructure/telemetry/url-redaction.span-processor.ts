import type { Span, SpanProcessor } from '@opentelemetry/sdk-trace';

const REDACTED = 'REDACTED';
const PATH_ATTRIBUTES = ['url.path', 'url.full', 'http.url', 'http.target'];
const QUERY_ATTRIBUTE = 'url.query';

/**
 * Remove dados sensíveis de uma URL:
 * - o token de /work-order-approvals/:token/:decision, que é a credencial para aprovar o orçamento;
 * - a query string, em que as buscas podem trazer CPF, CNPJ ou nome.
 */
export function redactUrl(url: string): string {
  return url
    .replace(/(\/work-order-approvals\/)[^/?#]+/gi, `$1${REDACTED}`)
    .replace(/\?.*$/s, `?${REDACTED}`);
}

/**
 * Aplica redactUrl a todos os spans. É um processador, e não um hook do HttpInstrumentation,
 * porque a instrumentação do NestJS também grava a URL completa em seus próprios spans.
 */
export class UrlRedactionSpanProcessor implements SpanProcessor {
  onStart(): void {}

  // onEnding: o span ainda aceita alterações e já tem todos os atributos
  onEnding(span: Span): void {
    for (const key of PATH_ATTRIBUTES) {
      const value = span.attributes[key];
      if (typeof value === 'string') span.setAttribute(key, redactUrl(value));
    }
    if (span.attributes[QUERY_ATTRIBUTE] !== undefined) {
      span.setAttribute(QUERY_ATTRIBUTE, REDACTED);
    }
  }

  onEnd(): void {}

  async forceFlush(): Promise<void> {}

  async shutdown(): Promise<void> {}
}
