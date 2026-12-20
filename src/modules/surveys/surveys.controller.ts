import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { UserRole } from '../../database/entities/user-role.enum';
import { User } from '../../database/entities/user.entity';
import { Survey, SurveyType } from '../../database/entities/survey.entity';
import { CreateSurveyDto } from './dto/create-survey.dto';
import { ListSurveysDto } from './dto/list-surveys.dto';
import { SurveyScriptQueryDto } from './dto/survey-script-query.dto';
import { PendingSurveysQueryDto } from './dto/pending-surveys-query.dto';
import { UpdateSurveyDto } from './dto/update-survey.dto';
import { HideSurveyDto } from './dto/hide-survey.dto';
import {
  PatientPendingSurveyDto,
  SurveyHistoryEntryDto,
  PendingSurveyDto,
  PendingThreeMonthSurveyDto,
  SurveyResponseDto,
  SurveyScriptResponseDto,
} from './dto/survey-response.dto';
import { SurveysService } from './surveys.service';
import { PatientWrite } from '../patients/access/patient-write.decorator';

const WRITE = [UserRole.ADMIN, UserRole.FOUNDATION, UserRole.AGENT];
const SURVEY_PATIENT = {
  entity: Survey,
  param: 'id',
  column: 'patientId',
} as const;

@Controller('surveys')
@ApiTags('surveys')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'JWT missing, invalid, or expired' })
export class SurveysController {
  constructor(private readonly service: SurveysService) {}

  @PatientWrite({ body: 'patientId' })
  @Post()
  @Roles(...WRITE)
  @ApiOperation({
    summary:
      'Record a survey answer: a 1–5 rating, or navigationAnswer for SEPA_NAVIGATION',
  })
  @ApiCreatedResponse({ type: SurveyResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid survey link' })
  @ApiNotFoundResponse({
    description: 'Patient, follow-up or session not found',
  })
  create(
    @Body() dto: CreateSurveyDto,
    @CurrentUser() user: User,
  ): Promise<SurveyResponseDto> {
    return this.service.create(dto, user);
  }

  @Get()
  @Roles(...WRITE, UserRole.VOLUNTEER)
  @ApiOperation({
    summary: 'List surveys. Volunteers only see psycho-oncology surveys.',
  })
  @ApiOkResponse({ type: SurveyResponseDto, isArray: true })
  findAll(
    @Query() filters: ListSurveysDto,
    @CurrentUser() user: User,
  ): Promise<SurveyResponseDto[]> {
    return this.service.findAll(
      filters,
      user.role === UserRole.VOLUNTEER ? SurveyType.PSYCHOONCOLOGY : undefined,
    );
  }

  @PatientWrite(SURVEY_PATIENT)
  @Patch(':id')
  @Roles(...WRITE)
  @ApiOperation({
    summary:
      'Correct a survey entered by mistake. Stamps who edited it; change_log keeps every value.',
  })
  @ApiOkResponse({ type: SurveyResponseDto })
  @ApiBadRequestResponse({ description: 'Answer does not fit the survey type' })
  @ApiNotFoundResponse({ description: 'Survey not found or hidden' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSurveyDto,
    @CurrentUser() user: User,
  ): Promise<SurveyResponseDto> {
    return this.service.update(id, dto, user);
  }

  @PatientWrite(SURVEY_PATIENT)
  @Delete(':id')
  @Roles(...WRITE)
  @ApiOperation({
    summary:
      'Hide a survey entered by mistake. It stays in the history with who hid it, but counts nowhere.',
  })
  @ApiOkResponse({ type: SurveyResponseDto })
  @ApiNotFoundResponse({ description: 'Survey not found or already hidden' })
  hide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HideSurveyDto,
    @CurrentUser() user: User,
  ): Promise<SurveyResponseDto> {
    return this.service.hide(id, dto?.reason, user);
  }

  @Get(':id/history')
  @Roles(...WRITE)
  @ApiOperation({ summary: 'Changes of one survey, newest first' })
  @ApiOkResponse({ type: SurveyHistoryEntryDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Survey not found' })
  history(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SurveyHistoryEntryDto[]> {
    return this.service.history(id);
  }

  @Get('patients/:patientId/pending')
  @Roles(...WRITE)
  @ApiOperation({
    summary:
      'Survey types the patient is due for. SEPA_NAVIGATION repeats every 90 days for active patients.',
  })
  @ApiOkResponse({ type: PatientPendingSurveyDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Patient not found' })
  pendingForPatient(
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ): Promise<PatientPendingSurveyDto[]> {
    return this.service.pendingForPatient(patientId);
  }

  @Get('script')
  @Roles(...WRITE)
  @ApiOperation({ summary: 'Get the survey message ready to copy' })
  @ApiOkResponse({ type: SurveyScriptResponseDto })
  @ApiNotFoundResponse({ description: 'No se encontró el paciente.' })
  script(
    @Query() query: SurveyScriptQueryDto,
  ): Promise<SurveyScriptResponseDto> {
    return this.service.script(query);
  }

  @Get('pending/three-months')
  @Roles(...WRITE)
  @ApiOperation({
    summary:
      'Active patients enrolled 90 or more days ago without a three-month survey',
  })
  @ApiOkResponse({ type: PendingThreeMonthSurveyDto, isArray: true })
  @ApiForbiddenResponse({
    description: 'Volunteers cannot see pending surveys',
  })
  pendingThreeMonths(): Promise<PendingThreeMonthSurveyDto[]> {
    return this.service.pendingThreeMonths();
  }

  @Get('pending')
  @Roles(...WRITE)
  @ApiOperation({
    summary:
      'Patients pending a survey of the given type. ENROLLMENT is scoped to the agent who enrolled them; PSYCHOONCOLOGY = 4+ completed sessions; THREE_MONTHS = 90+ days enrolled; TALK = attended an educational talk; SEPA_NAVIGATION = active, 90+ days since enrolling or since the last answer.',
  })
  @ApiOkResponse({ type: PendingSurveyDto, isArray: true })
  @ApiForbiddenResponse({
    description: 'Volunteers cannot see pending surveys',
  })
  pending(
    @Query() query: PendingSurveysQueryDto,
    @CurrentUser() user: User,
  ): Promise<PendingSurveyDto[]> {
    return this.service.pending(query.type, user);
  }
}
