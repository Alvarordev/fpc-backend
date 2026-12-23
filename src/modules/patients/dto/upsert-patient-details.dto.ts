import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsBoolean,
  IsDateString,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  SepaSupportGroup,
  SepaWhatsAppChannel,
} from '../../../database/entities/patient-sepa-workshop-response.entity';
import { SepaWorkshopResponseInputDto } from './sepa-workshop-response.dto';
import { DurationDto } from '../../../shared/duration/duration.dto';

export class UpsertPatientDetailsDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  healthPhase?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  healthSubcategory?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  birthDepartment?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  birthCountry?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  primaryHealthCenterId?: string;

  @ApiPropertyOptional({ type: DurationDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DurationDto)
  travelTimeToHospital?: DurationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  emergencyContactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  emergencyContactPhone?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  zoneType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10)
  emergencyContactGender?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  educationLevel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  nativeLanguage?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsBoolean()
  hasChildren?: boolean;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  childrenCount?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresTranslation?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  referredToSocialWorker?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  evidenceOfDomesticViolence?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  usesWoodStove?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isWorking?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  receivesFinancialSupport?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  hasConadisCard?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  knowsAboutFissal?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  transportationViaSepa?: boolean;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  transportationSepaProvider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transportationSepaProviderOther?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  shelterViaSepa?: boolean;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  shelterSepaProvider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  shelterSepaProviderOther?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  attendedEducationalTalk?: boolean;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsDateString()
  attendedEducationalTalkAt?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsBoolean()
  receivedNutritionGuide?: boolean;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsBoolean()
  receivedNutritionCounseling?: boolean;

  @ApiPropertyOptional({ enum: SepaSupportGroup, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(SepaSupportGroup, { each: true })
  sepaSupportGroups?: SepaSupportGroup[];

  @ApiPropertyOptional({ enum: SepaWhatsAppChannel, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(SepaWhatsAppChannel, { each: true })
  sepaWhatsAppChannels?: SepaWhatsAppChannel[];

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsBoolean()
  attendedSepaPrevenimosActivity?: boolean;

  @ApiPropertyOptional({ type: SepaWorkshopResponseInputDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SepaWorkshopResponseInputDto)
  sepaWorkshopResponse?: SepaWorkshopResponseInputDto;
}
