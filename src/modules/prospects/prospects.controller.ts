import {
  Controller,
  Body,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOkResponse,
  ApiCreatedResponse,
} from '@nestjs/swagger';
import { Roles } from '../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { User } from '../../database/entities/user.entity';
import {
  NewProspect,
  ProspectQuery,
  ProspectAction,
  AddReferral,
  ProspectDetail,
  ProspectKey,
  ProspectPage,
} from './prospects.dto';
import { ProspectsService } from './prospects.service';

@ApiTags('Prospects')
@ApiBearerAuth()
@Roles('ADMIN', 'AGENT', 'FOUNDATION')
@Controller('prospects')
export class ProspectsController {
  constructor(private readonly service: ProspectsService) {}
  @Get()
  @ApiOkResponse({ type: ProspectPage })
  list(@Query() q: ProspectQuery, @CurrentUser() u: User) {
    return this.service.list(q, u.id);
  }
  @Get(':id')
  @ApiOkResponse({ type: ProspectDetail })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.detail(id);
  }
  @Post()
  @ApiCreatedResponse({ type: ProspectKey })
  create(@Body() input: NewProspect, @CurrentUser() u: User) {
    return this.service.create(input, u.id);
  }
  @Post(':id/referrals')
  @ApiCreatedResponse({ type: ProspectKey })
  add(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: AddReferral,
    @CurrentUser() u: User,
  ) {
    return this.service.add(id, input, u.id);
  }
  @Post(':id/actions')
  @ApiCreatedResponse({ type: ProspectKey })
  act(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ProspectAction,
    @CurrentUser() u: User,
  ) {
    return this.service.act(id, input, u.id);
  }
}
