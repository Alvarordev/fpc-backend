import {
  ArgumentsHost,
  Body,
  CanActivate,
  Catch,
  Controller,
  ExecutionContext,
  Get,
  HttpCode,
  Injectable,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import * as Joi from 'joi';
import { Public } from '../../shared/decorators/public.decorator';
import {
  correction,
  rejection,
  parse,
  revisionSchema,
  validateReferral,
} from './campaign-input';
import { CampaignsService } from './campaigns.service';
import { reasons } from './prospects.dto';

@Injectable()
export class CampaignGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const token = process.env.CAMPAIGNS_API_TOKEN;
    const auth = context.switchToHttp().getRequest<Request>()
      .headers.authorization;
    const hash = (s: string) => createHash('sha256').update(s).digest();
    if (
      !token ||
      token.trim().length < 32 ||
      !auth ||
      !timingSafeEqual(hash(auth), hash('Bearer ' + token))
    )
      throw new UnauthorizedException('Credencial de Campañas inválida.');
    return true;
  }
}
@Catch()
class CampaignErrors {
  catch(e: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const error = rejection(e, req.method + ' ' + req.path, req.body);
    http.getResponse<Response>().status(error.status).json(error);
  }
}

// Separate service-to-service API. Do not publish it in the internal UI client.
@ApiExcludeController()
@Controller('api/v1/integrations/campaigns')
@Public()
@UseGuards(CampaignGuard)
@UseFilters(CampaignErrors)
export class CampaignsController {
  constructor(private readonly service: CampaignsService) {}
  @Get('health') health() {
    return this.service.health();
  }
  @Get('catalogs') catalogs() {
    return {
      closureReasons: reasons,
      statuses: [
        'RECEIVED',
        'IN_CONTACT',
        'ENROLLED',
        'NOT_ENROLLED',
        'CANCELLED',
        'ALREADY_ENROLLED',
      ],
    };
  }
  @Post('referrals/validate')
  @HttpCode(200)
  validate(@Body() body: unknown) {
    validateReferral(body);
    return { valid: true };
  }
  @Post('referrals')
  @HttpCode(200)
  create(@Body() body: unknown) {
    return this.service.receive(validateReferral(body));
  }
  @Post('referrals/batch')
  @HttpCode(200)
  async batch(@Body() body: unknown) {
    const { items } = parse<{ items: unknown[] }>(
      Joi.object({ items: Joi.array().min(1).max(50).required() }).required(),
      body,
    );
    const results = [];
    for (const [index, item] of items.entries()) {
      try {
        results.push({ index, ...(await this.create(item)) });
      } catch (e) {
        results.push({
          index,
          ...rejection(e, 'POST /referrals/batch', item, index),
        });
      }
    }
    return { results };
  }
  @Get('referrals/changes') changes(@Query('cursor') cursor = '0') {
    return this.service.changes(parse<string>(revisionSchema, cursor));
  }
  @Get('referrals/:id') detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.detail(id);
  }
  @Patch('referrals/:id/contact') contact(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.service.modify(id, 'CONTACT', correction(body, 'CONTACT'));
  }
  @Post('referrals/:id/cancel')
  @HttpCode(200)
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.service.modify(id, 'CANCEL', correction(body, 'CANCEL'));
  }
  @Post('referrals/:id/reopen')
  @HttpCode(200)
  reopen(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.service.modify(id, 'REOPEN', correction(body, 'REOPEN'));
  }
}
