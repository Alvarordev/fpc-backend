import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { UserRole } from '../../../database/entities/user-role.enum';
import { User } from '../../../database/entities/user.entity';
import { AuditFollowUpParam } from '../../../shared/audit/audit-context';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Roles } from '../../../shared/decorators/roles.decorator';
import {
  CompleteFollowUpDto,
  CompleteFollowUpResponseDto,
} from './dto/complete-follow-up.dto';
import { FollowUpCompletionService } from './follow-up-completion.service';

@Controller('follow-ups')
@ApiTags('Follow-ups')
@ApiBearerAuth()
export class FollowUpCompletionController {
  constructor(private readonly service: FollowUpCompletionService) {}

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN, UserRole.FOUNDATION, UserRole.AGENT)
  @AuditFollowUpParam('id')
  @ApiOperation({
    summary: 'Complete a follow-up and save everything recorded in it',
    description:
      'All or nothing: clinical changes, alert, next follow-up, re-enrollment, the COMPLETED status and the contact attempt are saved in one database transaction. Only the psychooncology appointment and reminders are optional: if one fails it is skipped and reported in warnings.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: CompleteFollowUpResponseDto })
  @ApiBadRequestResponse()
  @ApiConflictResponse({
    description: 'El seguimiento ya se completó o fue cancelado.',
  })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse()
  @ApiNotFoundResponse({ description: 'No se encontró el seguimiento.' })
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CompleteFollowUpDto,
    @CurrentUser() user: User,
  ): Promise<CompleteFollowUpResponseDto> {
    return this.service.complete(id, input, user);
  }
}
