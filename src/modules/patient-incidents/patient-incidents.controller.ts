import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '../../database/entities/user-role.enum';
import { User } from '../../database/entities/user.entity';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { Roles } from '../../shared/decorators/roles.decorator';
import {
  ListPatientIncidentsDto,
  PatientIncidentDetailDto,
  PatientIncidentsPageDto,
  UpdatePatientIncidentStatusDto,
} from './patient-incidents.dto';
import { PatientIncidentsService } from './patient-incidents.service';

@ApiTags('patient-incidents')
@ApiBearerAuth()
@Roles(UserRole.ADMIN, UserRole.FOUNDATION, UserRole.AGENT)
@Controller('patient-incidents')
export class PatientIncidentsController {
  constructor(private readonly service: PatientIncidentsService) {}

  @Get()
  @ApiOkResponse({ type: PatientIncidentsPageDto })
  list(@Query() query: ListPatientIncidentsDto) {
    return this.service.list(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: PatientIncidentDetailDto })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdatePatientIncidentStatusDto,
    @CurrentUser() actor: User,
  ) {
    return this.service.updateStatus(id, input, actor);
  }
}
