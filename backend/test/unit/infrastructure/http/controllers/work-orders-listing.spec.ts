import { BadRequestException } from '@nestjs/common';
import { ListWorkOrdersQueryDto } from '@/infrastructure/http/dtos/list-work-orders-query.dto';
import { AppValidationPipe } from '@/infrastructure/http/pipes/app-validation.pipe';

describe('ListWorkOrdersQueryDto includeClosed', () => {
  const parse = (query: Record<string, string>) =>
    new AppValidationPipe().transform(query, {
      type: 'query',
      metatype: ListWorkOrdersQueryDto,
    }) as Promise<ListWorkOrdersQueryDto>;

  it.each([
    ['true', true],
    ['false', false],
  ])('reads %s from the query string', async (raw, expected) => {
    expect((await parse({ includeClosed: raw })).includeClosed).toBe(expected);
  });

  it('is optional', async () => {
    expect((await parse({})).includeClosed).toBeUndefined();
  });

  it('rejects other values', async () => {
    await expect(parse({ includeClosed: 'talvez' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
