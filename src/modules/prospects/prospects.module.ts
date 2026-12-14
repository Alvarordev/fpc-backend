import { CampaignsController, CampaignGuard } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';
import { Module } from '@nestjs/common';
import { ProspectsController } from './prospects.controller';
import { ProspectsService } from './prospects.service';
@Module({
  controllers: [CampaignsController, ProspectsController],
  providers: [CampaignsService, CampaignGuard, ProspectsService],
})
export class ProspectsModule {}
