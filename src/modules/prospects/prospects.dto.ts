import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const reasons = [
  'DECLINED',
  'UNREACHABLE',
  'INVALID_DATA',
  'NOT_ELIGIBLE',
  'ORIENTATION_ONLY',
  'DO_NOT_CONTACT',
  'REFERRED_ELSEWHERE',
  'OTHER',
];
export const outcomes = [
  'ORIENTATION',
  'NO_ANSWER',
  'DO_NOT_CALL',
  'WRONG_NUMBER',
  'CALL_BACK',
  'REJECTED',
  'CONTACTED',
];
export const actions = [
  'INTERACTION',
  'SCHEDULE',
  'ASSIGN',
  'CLOSE',
  'REOPEN',
  'CANCEL',
  'CONTACT',
  'ADD_CONTACT',
];
export class ProspectQuery {
  @IsOptional() @IsString() @MaxLength(150) search?: string;
  @IsOptional() @IsString() @MaxLength(50) status?: string;
  @IsOptional() @IsString() @MaxLength(150) source?: string;
  @IsOptional() @IsString() @MaxLength(50) reason?: string;
  @IsOptional() @IsDateString() date?: string;
  @IsOptional() @IsUUID() agentId?: string;
  @IsOptional() @IsIn(['all', 'mine']) pending?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) offset?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}
export class ReferralInput {
  @IsString() @Matches(/\S/) @MaxLength(150) source!: string;
  @Matches(/^\d{4}-\d\d-\d\d$/)
  @IsDateString({ strict: true })
  entryDate!: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
  @IsOptional() @IsDateString({ strict: true }) scheduledAt?: string;
}
export class NewProspect extends ReferralInput {
  @IsString() @Matches(/\S/) @MaxLength(255) fullName!: string;
  @Matches(/^\+?[0-9][0-9 -]{5,23}[0-9]$/) phone!: string;
  @IsOptional() @IsUUID() agentId?: string;
}
export class ProspectVersion {
  @IsInt() @Min(1) version!: number;
}
export class AddReferral extends ReferralInput {
  @IsInt() @Min(1) version!: number;
}
export class ProspectAction extends ProspectVersion {
  @ApiProperty({ enum: actions }) @IsIn(actions) action!: string;
  @IsUUID() referralId!: string;
  @IsOptional() @IsUUID() agentId?: string;
  @IsOptional() @IsUUID() prospectContactId?: string;
  @IsOptional() @IsString() @MaxLength(255) fullName?: string;
  @IsOptional() @Matches(/^\+?[0-9][0-9 -]{5,23}[0-9]$/) phone?: string;
  @IsOptional() @IsString() @MaxLength(150) relationship?: string;
  @IsOptional() @IsString() @MaxLength(255) institution?: string;
  @IsOptional()
  @IsIn(['CALL', 'WHATSAPP', 'VIDEO_CALL', 'EMAIL', 'IN_PERSON', 'FACEBOOK'])
  channel?: string;
  @IsOptional() @IsIn(['INBOUND', 'OUTBOUND']) direction?: string;
  @IsOptional() @IsDateString({ strict: true }) occurredAt?: string;
  @IsOptional() @IsDateString({ strict: true }) scheduledAt?: string;
  @IsOptional()
  @ApiPropertyOptional({ enum: outcomes })
  @IsIn(outcomes)
  outcome?: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
  @IsOptional() @IsString() @MaxLength(4000) guidance?: string;
  @IsOptional()
  @ApiPropertyOptional({ enum: reasons })
  @IsIn(reasons)
  reason?: string;
}
export class ProspectRow {
  id!: string;
  version!: number;
  status!: string;
  full_name!: string;
  phone!: string | null;
  agent_id!: string | null;
  agent!: string | null;
  do_not_contact!: boolean;
  patient_id!: string | null;
  source!: string;
  entry_date!: string;
  scheduled_at!: string | null;
  attempts!: number;
  last_contact!: string | null;
}
export class ProspectPage {
  @ApiProperty({ type: [ProspectRow] }) items!: ProspectRow[];
  total!: number;
}
export class ContactRow {
  id!: string;
  full_name!: string;
  phone!: string | null;
  relationship!: string | null;
  institution!: string | null;
  is_primary!: boolean;
}
export class ReferralRow {
  priority!: string | null;
  screened_on!: string | null;
  contact_id!: string | null;
  id!: string;
  source!: string;
  entry_date!: string;
  notes!: string | null;
  status!: string;
  closure_reason!: string | null;
  scheduled_at!: string | null;
  campaign_name!: string | null;
  screening_result!: string | null;
  screening_type!: string | null;
  health_center!: string | null;
}
export class InteractionRow {
  id!: string;
  referral_id!: string;
  contact_id!: string;
  actor!: string;
  direction!: string;
  channel!: string;
  notes!: string;
  guidance!: string | null;
  outcome!: string;
  occurred_at!: string;
}
export class EventRow {
  id!: string;
  referral_id!: string;
  action!: string;
  previous_status!: string | null;
  status!: string;
  reason!: string | null;
  created_at!: string;
  actor!: string | null;
}
export class ProspectDetail extends ProspectRow {
  patient_name!: string | null;
  document_type!: string | null;
  document_number!: string | null;
  primary_phone!: string | null;
  @ApiProperty({ type: [ContactRow] }) contacts!: ContactRow[];
  @ApiProperty({ type: [ReferralRow] }) referrals!: ReferralRow[];
  @ApiProperty({ type: [InteractionRow] }) interactions!: InteractionRow[];
  @ApiProperty({ type: [EventRow] }) history!: EventRow[];
}
export class ProspectKey {
  id!: string;
}
