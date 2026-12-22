import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../../../database/entities/user-role.enum';

class AuthenticatedUserResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;
}

export class SessionResponseDto {
  @ApiProperty({ type: AuthenticatedUserResponseDto })
  user!: AuthenticatedUserResponseDto;

  @ApiProperty({
    format: 'date-time',
    description:
      'When the access token cookie expires. The token itself travels only in an httpOnly cookie.',
  })
  accessTokenExpiresAt!: string;
}
