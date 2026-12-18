import { DashboardIndicatorQueryDto } from '../../dashboard/dto/dashboard-indicator-query.dto';

/**
 * Same filters as the dashboard. Without a period, every enrolled patient is
 * exported. Inactive patients (deceased, dropouts) are always included.
 */
export class ExportPatientsQueryDto extends DashboardIndicatorQueryDto {}
