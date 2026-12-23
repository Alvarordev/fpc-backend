import { patientChildrenPatch } from './patient-children';
import { PatientSepaWorkshopResponse } from '../../database/entities/patient-sepa-workshop-response.entity';
import { PatientActivityEvent } from '../../database/entities/patient-activity-event.entity';
import { AuditContextService } from '../../shared/audit/audit-context.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { FollowUp } from '../../database/entities/follow-up.entity';
import { PatientSummary } from '../../database/entities/patient-summary.entity';
import { PatientSummaryInvalidationService } from '../patient-summaries/patient-summary-invalidation.service';
import { CompanionPatient } from '../../database/entities/companion-patient.entity';
import { DeactivationReason } from '../../database/entities/deactivation-reason.enum';
import { PatientActivityStatus } from '../../database/entities/patient-activity-status.enum';
import { PatientDetails } from '../../database/entities/patient-details.entity';
import { PatientDiagnosis } from '../../database/entities/patient-diagnosis.entity';
import { PatientHealthPhase } from '../../database/entities/patient-health-phase.enum';
import { PatientHealthPhaseHistory } from '../../database/entities/patient-health-phase-history.entity';
import { PatientHealthSubcategoryHistory } from '../../database/entities/patient-health-subcategory-history.entity';
import {
  HEALTH_SUBCATEGORY_PHASE,
  ONCOLOGICAL_HEALTH_SUBCATEGORIES,
  PatientHealthSubcategory,
} from '../../database/entities/patient-health-subcategory.enum';
import { PatientInsurance } from '../../database/entities/patient-insurance.entity';
import { PatientMedicalAppointment } from '../../database/entities/patient-medical-appointment.entity';
import { PatientListSegment } from '../../database/entities/patient-list-segment.enum';
import { PatientRole } from '../../database/entities/patient-role.enum';
import { PatientSisAffiliation } from '../../database/entities/patient-sis-affiliation.entity';
import { PatientStatus } from '../../database/entities/patient-status.enum';
import { PatientSymptomReport } from '../../database/entities/patient-symptom-report.entity';
import { PatientTreatment } from '../../database/entities/patient-treatment.entity';
import { PatientHealthBackgroundAssessment } from '../../database/entities/patient-health-background-assessment.entity';
import { Patient } from '../../database/entities/patient.entity';
import { savePatientOrDniConflict } from './patient-dni-conflict';
import {
  applyPatientSearchFilters,
  latestFollowUpOrder,
} from './patient-search-filters';
import { UserRole } from '../../database/entities/user-role.enum';
import { CreateCompanionDto } from './dto/create-companion.dto';
import { type PatientCreationInput } from './dto/create-patient.dto';
import {
  DeactivatePatientDto,
  ReactivatePatientDto,
} from './dto/deactivate-patient.dto';
import {
  ListPatientsDto,
  UNASSIGNED_HEALTH_SUBCATEGORY,
} from './dto/list-patients.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import {
  PatientFacetsQueryDto,
  PatientFacetsResponseDto,
} from './dto/patient-facets.dto';
import { UpsertPatientDetailsDto } from './dto/upsert-patient-details.dto';
import { LinkCompanionDto } from './dto/link-companion.dto';
import { UpdateCompanionLinkDto } from './dto/update-companion-link.dto';
import { User } from '../../database/entities/user.entity';
import { PatientAccessService } from './access/patient-access.service';
import { N8nTransactionalDispatchService } from '../../integrations/n8n/transactional-dispatch.service';
import { buildRegistroEnvelope } from '../../integrations/n8n/n8n-webhook.payloads';
import { PatientAddress } from '../../database/entities/patient-address.entity';
import { HealthCenter } from '../../database/entities/health-center.entity';
import { normalizeDuration } from '../../shared/duration/duration.util';
import { CompanionContactRole } from '../../database/entities/companion-contact-role.enum';
import { PatientPsychooncologySupportAssessment } from '../../database/entities/patient-psychooncology-support-assessment.entity';
import { PatientNonOncologicalFollowUp } from '../../database/entities/patient-non-oncological-follow-up.entity';
import { CatalogValueService } from '../catalogs/catalog-value.service';
import { Companion } from '../../database/entities/companion.entity';
import { UpdateCompanionDto } from './dto/update-companion.dto';
import { saveCompanionOrDniConflict } from './companion-dni-conflict';

function resolveContactRole(
  contactRole: CompanionContactRole | null | undefined,
  isPrimaryContact: boolean | undefined,
  fallback: CompanionContactRole | null,
): CompanionContactRole | null {
  if (contactRole !== undefined) return contactRole;
  if (isPrimaryContact !== undefined)
    return isPrimaryContact ? CompanionContactRole.PRIMARY : null;
  return fallback;
}

@Injectable()
export class PatientsService {
  constructor(
    @InjectRepository(Patient)
    private readonly patientsRepository: Repository<Patient>,
    @InjectRepository(PatientDetails)
    private readonly detailsRepository: Repository<PatientDetails>,
    @InjectRepository(PatientHealthPhaseHistory)
    private readonly healthPhaseHistoryRepository: Repository<PatientHealthPhaseHistory>,
    @InjectRepository(CompanionPatient)
    private readonly companionPatientsRepository: Repository<CompanionPatient>,
    @InjectRepository(PatientSummary)
    private readonly summaries: Repository<PatientSummary>,
    @InjectRepository(PatientDiagnosis)
    private readonly diagnosesRepository: Repository<PatientDiagnosis>,
    @InjectRepository(PatientTreatment)
    private readonly treatmentsRepository: Repository<PatientTreatment>,
    @InjectRepository(PatientInsurance)
    private readonly insuranceRepository: Repository<PatientInsurance>,
    @InjectRepository(PatientMedicalAppointment)
    private readonly medicalAppointmentsRepository: Repository<PatientMedicalAppointment>,
    @InjectRepository(PatientSisAffiliation)
    private readonly sisAffiliationsRepository: Repository<PatientSisAffiliation>,
    @InjectRepository(PatientSymptomReport)
    private readonly symptomReportsRepository: Repository<PatientSymptomReport>,
    @InjectRepository(FollowUp)
    private readonly followUpsRepository: Repository<FollowUp>,
    @InjectRepository(PatientAddress)
    private readonly addressesRepository: Repository<PatientAddress>,
    @InjectRepository(PatientHealthBackgroundAssessment)
    private readonly healthBackgroundAssessmentsRepository: Repository<PatientHealthBackgroundAssessment>,
    @InjectRepository(PatientPsychooncologySupportAssessment)
    private readonly psychooncologySupportAssessmentsRepository: Repository<PatientPsychooncologySupportAssessment>,
    private readonly dataSource: DataSource,
    private readonly invalidations: PatientSummaryInvalidationService,
    private readonly access: PatientAccessService,
    private readonly webhooks: N8nTransactionalDispatchService,
    @InjectRepository(PatientNonOncologicalFollowUp)
    private readonly nonOncologicalFollowUpsRepository: Repository<PatientNonOncologicalFollowUp>,
    private readonly catalogValues: CatalogValueService,
    private readonly audit: AuditContextService,
  ) {}

  assertCanRead(patientId: string, user: User): Promise<void> {
    return this.access.assertCanRead(patientId, user);
  }

  async assertPatientRole(
    patientId: string,
    expectedRole: PatientRole,
    expectedStatus?: PatientStatus,
    manager?: EntityManager,
  ): Promise<Patient> {
    const repository =
      manager?.getRepository(Patient) ?? this.patientsRepository;
    const patient = await repository.findOne({
      where: { id: patientId },
    });
    if (!patient) throw new NotFoundException('No se encontró el paciente.');
    if (
      patient.role !== expectedRole ||
      (expectedStatus && patient.status !== expectedStatus)
    ) {
      throw new ConflictException(
        'El paciente no está en un estado que permita esta acción.',
      );
    }
    return patient;
  }

  async create(
    input: PatientCreationInput,
    manager?: EntityManager,
  ): Promise<Patient> {
    // Un prospecto puede no tener fecha de nacimiento: quien llama al
    // Programa no siempre la da (#26). El enrolamiento la sigue exigiendo.
    const repository =
      manager?.getRepository(Patient) ?? this.patientsRepository;
    const patient = await savePatientOrDniConflict(repository, { ...input });
    await this.invalidations.markDirty(patient.id, manager);
    // Only fire here when called directly (no manager): the enrollment
    // flow creates its own patient and dispatches its own Registro with
    // the real diagnosis, so firing here too would send a duplicate.
    if (!manager) {
      await this.webhooks.enqueue(
        buildRegistroEnvelope({
          fullName: patient.fullName,
          dni: patient.dni ?? '',
          phone: patient.primaryPhone,
          email: patient.email,
          diagnosis: 'En evaluación',
          // CreatePatientDto has no `role` field — every patient created
          // through this path is `paciente`. Companions are always created
          // through createCompanion() below, which sends its own Registro.
          condition: 'paciente',
        }),
      );
    }
    return patient;
  }

  async createCompanion(
    patientId: string,
    input: CreateCompanionDto,
    manager?: EntityManager,
    user?: User,
  ): Promise<Companion> {
    if (user && user.role === UserRole.VOLUNTEER)
      await this.access.assertCanRead(patientId, user);
    await this.assertPatientRole(
      patientId,
      PatientRole.PATIENT,
      PatientStatus.ENROLLED,
      manager,
    );
    if (manager)
      return this.createCompanionWithManager(patientId, input, manager);
    // Only fire here when called directly (no manager): the enrollment
    // flow creates its own patient + companion within its own transaction
    // and dispatches a single Registro for the enrolled patient, so this
    // avoids sending a second one for the companion mid-enrollment —
    // fpc-back never notified n8n about companions created that way either.
    const { historical, ...companionInput } = input;
    return this.dataSource.transaction(async (manager) => {
      const companion = await this.createCompanionWithManager(
        patientId,
        companionInput,
        manager,
      );
      // En la carga histórica no se notifica: el hecho ya ocurrió.
      if (historical) return companion;
      await this.webhooks.enqueue(
        buildRegistroEnvelope({
          fullName: companion.fullName,
          dni: companion.dni ?? '',
          phone: companion.primaryPhone,
          email: companion.email,
          diagnosis: 'En evaluación',
          condition: 'acompañante',
        }),
        manager,
      );
      return companion;
    });
  }

  async linkCompanion(
    patientId: string,
    input: LinkCompanionDto,
    manager?: EntityManager,
  ): Promise<CompanionPatient> {
    await this.assertPatientRole(
      patientId,
      PatientRole.PATIENT,
      PatientStatus.ENROLLED,
      manager,
    );
    await this.findCompanion(input.existingCompanionId, manager);
    const repository =
      manager?.getRepository(CompanionPatient) ??
      this.companionPatientsRepository;
    const existing = await repository.findOne({
      where: { companionId: input.existingCompanionId, patientId },
    });
    if (existing)
      throw new ConflictException(
        'El acompañante ya está vinculado a este paciente.',
      );
    const contactRole = resolveContactRole(
      input.contactRole,
      input.isPrimaryContact,
      null,
    );
    // Only the primary contact is unique; a patient may have several secondary ones.
    if (contactRole === CompanionContactRole.PRIMARY)
      await repository.update(
        { patientId, contactRole },
        { contactRole: null, isPrimaryContact: false },
      );
    return repository.save(
      repository.create({
        companionId: input.existingCompanionId,
        patientId,
        isPrimaryInformant: input.isPrimaryInformant ?? false,
        contactRole,
        isPrimaryContact: contactRole === CompanionContactRole.PRIMARY,
        isCaregiver: input.isCaregiver ?? false,
        relationship: await this.resolveRelationship(
          input.relationship,
          manager,
        ),
      }),
    );
  }

  async findCompanion(id: string, manager?: EntityManager): Promise<Companion> {
    const companion = await (
      manager?.getRepository(Companion) ??
      this.dataSource.getRepository(Companion)
    ).findOneBy({ id });
    if (!companion)
      throw new NotFoundException('No se encontró el acompañante.');
    return companion;
  }

  /** Datos personales del acompañante; se editan desde la ficha de un paciente al que acompaña. */
  async updateCompanion(
    patientId: string,
    companionId: string,
    input: UpdateCompanionDto,
  ): Promise<Companion> {
    return this.dataSource.transaction(async (manager) => {
      if (
        !(await manager
          .getRepository(CompanionPatient)
          .existsBy({ patientId, companionId }))
      )
        throw new NotFoundException(
          'El acompañante no está vinculado a este paciente.',
        );
      const companion = await this.findCompanion(companionId, manager);
      Object.assign(companion, input);
      const saved = await saveCompanionOrDniConflict(
        manager.getRepository(Companion),
        companion,
      );
      await this.invalidations.markDirty(patientId, manager);
      return saved;
    });
  }

  /**
   * A1: "enrolar desde este contacto". Crea un prospecto (paciente sin enrolar)
   * con los datos del acompañante, que se enrola luego con el flujo normal.
   * El acompañante sigue acompañando a quien ya acompañaba.
   */
  async convertCompanionToPatient(
    patientId: string,
    companionId: string,
  ): Promise<Patient> {
    return this.dataSource.transaction(async (manager) => {
      if (
        !(await manager
          .getRepository(CompanionPatient)
          .existsBy({ patientId, companionId }))
      )
        throw new NotFoundException(
          'El acompañante no está vinculado a este paciente.',
        );
      const companion = await manager
        .getRepository(Companion)
        .createQueryBuilder('companion')
        .setLock('pessimistic_write')
        .where('companion.id = :companionId', { companionId })
        .getOne();
      if (!companion)
        throw new NotFoundException('No se encontró el acompañante.');
      if (companion.convertedPatientId)
        throw new ConflictException({
          code: 'COMPANION_ALREADY_CONVERTED',
          message: 'Este acompañante ya fue registrado como paciente.',
          patientId: companion.convertedPatientId,
        });
      const patient = await savePatientOrDniConflict(
        manager.getRepository(Patient),
        {
          fullName: companion.fullName,
          documentType: companion.documentType,
          dni: companion.dni,
          birthDate: companion.birthDate,
          gender: companion.gender,
          primaryPhone: companion.primaryPhone,
          secondaryPhone: companion.secondaryPhone,
          hasWhatsapp: companion.hasWhatsapp,
          email: companion.email,
          role: PatientRole.UNKNOWN,
          status: PatientStatus.UNENROLLED,
        },
      );
      companion.convertedPatientId = patient.id;
      await manager.getRepository(Companion).save(companion);
      return patient;
    });
  }

  private async resolveRelationship(
    value: string | null | undefined,
    manager?: EntityManager,
  ): Promise<string | null> {
    const resolved = await this.catalogValues.resolveOptional(
      'companion_relationship',
      value,
      { manager },
    );
    return resolved?.code ?? null;
  }

  async updateCompanionLink(
    patientId: string,
    linkId: string,
    input: UpdateCompanionLinkDto,
  ): Promise<CompanionPatient> {
    await this.assertPatientRole(
      patientId,
      PatientRole.PATIENT,
      PatientStatus.ENROLLED,
    );
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(CompanionPatient);
      const link = await repository.findOne({
        where: { id: linkId, patientId },
        relations: { companion: true },
      });
      if (!link)
        throw new NotFoundException(
          'No se encontró el vínculo con el acompañante.',
        );
      const contactRole = resolveContactRole(
        input.contactRole,
        input.isPrimaryContact,
        link.contactRole,
      );
      if (contactRole === CompanionContactRole.PRIMARY)
        await repository.update(
          { patientId, contactRole },
          { contactRole: null, isPrimaryContact: false },
        );
      Object.assign(link, input, {
        contactRole,
        isPrimaryContact: contactRole === CompanionContactRole.PRIMARY,
        ...(input.relationship !== undefined
          ? {
              relationship: await this.resolveRelationship(
                input.relationship,
                manager,
              ),
            }
          : {}),
      });
      const saved = await repository.save(link);
      await this.invalidations.markDirty(patientId, manager);
      return saved;
    });
  }

  async findCompanions(
    patientId: string,
    user: User,
  ): Promise<CompanionPatient[]> {
    await this.access.assertCanRead(patientId, user);
    return this.companionPatientsRepository.find({
      where: { patientId },
      relations: { companion: true },
    });
  }
  async findAccompanies(
    companionId: string,
    user: User,
  ): Promise<CompanionPatient[]> {
    const query = this.companionPatientsRepository
      .createQueryBuilder('link')
      .leftJoinAndSelect('link.patient', 'patient')
      .where('link.companion_id = :companionId', { companionId });
    await this.access.scopeQuery(query, 'link.patient_id', user);
    return query.getMany();
  }

  private async listBaseQuery(
    filters: Omit<ListPatientsDto, 'limit' | 'offset'>,
    user: User,
  ) {
    const query = this.patientsRepository
      .createQueryBuilder('patient')
      .leftJoin('patient.details', 'details');
    await this.access.scopeQuery(query, 'patient.id', user);
    if (filters.segment === PatientListSegment.CARE) {
      query.andWhere('patient.status = :careEnrolledStatus', {
        careEnrolledStatus: PatientStatus.ENROLLED,
      });
    }
    if (filters.segment === PatientListSegment.PROSPECTS) {
      query.andWhere('patient.status = :prospectStatus', {
        prospectStatus: PatientStatus.UNENROLLED,
      });
    }
    if (filters.role)
      query.andWhere('patient.role = :role', { role: filters.role });
    if (filters.status)
      query.andWhere('patient.status = :status', { status: filters.status });
    if (filters.activityStatus)
      query.andWhere('patient.activity_status = :activityStatus', {
        activityStatus: filters.activityStatus,
      });
    if (filters.healthPhase)
      query.andWhere('details.health_phase = :healthPhase', {
        healthPhase: filters.healthPhase,
      });
    if (filters.healthSubcategory === UNASSIGNED_HEALTH_SUBCATEGORY) {
      query.andWhere('details.health_subcategory IS NULL');
    } else if (filters.healthSubcategory) {
      query.andWhere('details.health_subcategory = :healthSubcategory', {
        healthSubcategory: filters.healthSubcategory,
      });
    }
    if (filters.search)
      query.andWhere(
        '(patient.full_name ILIKE :search OR patient.dni ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    applyPatientSearchFilters(query, filters);
    return query;
  }

  async findFacets(
    filters: PatientFacetsQueryDto,
    user: User,
  ): Promise<PatientFacetsResponseDto> {
    const base = (omit: Array<keyof PatientFacetsQueryDto> = []) =>
      this.listBaseQuery(
        {
          ...filters,
          ...Object.fromEntries(omit.map((key) => [key, undefined])),
          activityStatus: undefined,
        },
        user,
      );
    const [activity, diagnoses, healthCenters, departments] = await Promise.all(
      [
        base().then((query) =>
          query
            .select('patient.activity_status', 'status')
            .addSelect('COUNT(*)', 'count')
            .groupBy('patient.activity_status')
            .getRawMany<{ status: PatientActivityStatus; count: string }>(),
        ),
        base(['diagnosis']).then((query) =>
          query
            .innerJoin(
              'patient_diagnoses',
              'fd',
              'fd.patient_id = patient.id AND fd.is_current = true',
            )
            .leftJoin(
              'catalog_items',
              'fdc',
              "fdc.kind = 'cancer_diagnosis' AND fdc.code = fd.diagnosis",
            )
            .select('fd.diagnosis', 'value')
            .addSelect('MIN(COALESCE(fdc.label, fd.diagnosis))', 'label')
            .groupBy('fd.diagnosis')
            .orderBy('MIN(COALESCE(fdc.label, fd.diagnosis))', 'ASC')
            .getRawMany<{ value: string; label: string }>(),
        ),
        base(['healthCenterId']).then((query) =>
          query
            .innerJoin(
              'health_centers',
              'fhc',
              'fhc.id = details.primary_health_center_id',
            )
            .select('fhc.id', 'id')
            .addSelect('fhc.name', 'name')
            .groupBy('fhc.id')
            .addGroupBy('fhc.name')
            .orderBy('fhc.name', 'ASC')
            .getRawMany<{ id: string; name: string }>(),
        ),
        base(['department']).then((query) =>
          query
            .innerJoin(
              'patient_addresses',
              'fa',
              'fa.patient_id = patient.id AND fa.is_primary = true AND fa.is_active = true',
            )
            .select('fa.department', 'department')
            .groupBy('fa.department')
            .orderBy('fa.department', 'ASC')
            .getRawMany<{ department: string | null }>(),
        ),
      ],
    );
    const counts = { ALL: 0, ACTIVE: 0, INACTIVE: 0, REACTIVE: 0 };
    for (const row of activity) {
      counts[row.status] = Number(row.count);
      counts.ALL += Number(row.count);
    }
    return {
      activity: counts,
      diagnoses,
      healthCenters,
      departments: departments
        .map((row) => row.department)
        .filter((value): value is string => Boolean(value)),
    };
  }

  async findAll(
    filters: ListPatientsDto,
    user: User,
  ): Promise<{
    data: Array<
      Patient & {
        currentDiagnosis: PatientDiagnosis | null;
        currentDepartment: string | null;
        latestFollowUp: FollowUp | null;
        healthPhase: PatientDetails['healthPhase'] | null;
        healthSubcategory: PatientDetails['healthSubcategory'] | null;
        primaryCompanionName: string | null;
      }
    >;
    total: number;
  }> {
    const query = (await this.listBaseQuery(filters, user)).addSelect(
      '(SELECT MAX(enrollment.enrolled_on) FROM enrollments enrollment WHERE enrollment.patient_id = patient.id)',
      'latestEnrollmentDate',
    );
    const [data, total] = await query
      .orderBy('latestEnrollmentDate', 'DESC', 'NULLS LAST')
      .addOrderBy('patient.created_at', 'DESC')
      .addOrderBy('patient.id', 'DESC')
      .skip(filters.offset)
      .take(filters.limit)
      .getManyAndCount();
    if (!data.length) return { data: [], total };

    const patientIds = data.map((patient) => patient.id);
    const [
      primaryAddresses,
      currentDiagnoses,
      latestFollowUps,
      patientDetails,
      primaryCompanions,
    ] = await Promise.all([
      this.addressesRepository.find({
        where: { patientId: In(patientIds), isPrimary: true, isActive: true },
      }),
      this.diagnosesRepository
        .createQueryBuilder('diagnosis')
        .leftJoinAndSelect('diagnosis.healthCenter', 'healthCenter')
        .where('diagnosis.patient_id IN (:...patientIds)', { patientIds })
        .andWhere('diagnosis.is_current = true')
        .orderBy('diagnosis.patient_id', 'ASC')
        .addOrderBy('diagnosis.created_at', 'DESC')
        .addOrderBy('diagnosis.id', 'DESC')
        .getMany(),
      this.followUpsRepository
        .createQueryBuilder('followUp')
        .distinctOn(['followUp.subject_patient_id'])
        .where('followUp.subject_patient_id IN (:...patientIds)', {
          patientIds,
        })
        .orderBy('followUp.subject_patient_id', 'ASC')
        .addOrderBy(latestFollowUpOrder('"followUp"'), 'DESC')
        .addOrderBy('followUp.id', 'DESC')
        .getMany(),
      this.detailsRepository.find({
        where: { patientId: In(patientIds) },
        select: { patientId: true, healthPhase: true, healthSubcategory: true },
      }),
      this.companionPatientsRepository
        .createQueryBuilder('link')
        .innerJoinAndSelect('link.companion', 'companion')
        .where('link.patient_id IN (:...patientIds)', { patientIds })
        .andWhere(
          '(link.contact_role = :primaryRole OR link.is_primary_contact = true)',
          { primaryRole: CompanionContactRole.PRIMARY },
        )
        .getMany(),
    ]);
    const departments = new Map(
      primaryAddresses.map((address) => [
        address.patientId,
        address.department,
      ]),
    );
    // The list response remains singular for compatibility, so choose the
    // newest active diagnosis consistently when a patient has parallel ones.
    const diagnoses = new Map<string, PatientDiagnosis>();
    for (const diagnosis of currentDiagnoses)
      if (!diagnoses.has(diagnosis.patientId))
        diagnoses.set(diagnosis.patientId, diagnosis);
    const followUps = new Map(
      latestFollowUps.map((followUp) => [followUp.subjectPatientId, followUp]),
    );
    const healthPhases = new Map(
      patientDetails.map((details) => [details.patientId, details.healthPhase]),
    );
    const healthSubcategories = new Map(
      patientDetails.map((details) => [
        details.patientId,
        details.healthSubcategory,
      ]),
    );
    const primaryCompanionNames = new Map<string, string | null>();
    for (const link of primaryCompanions) {
      if (primaryCompanionNames.has(link.patientId)) continue;
      primaryCompanionNames.set(
        link.patientId,
        link.companion?.fullName ?? null,
      );
    }
    return {
      data: data.map((patient) =>
        Object.assign(patient, {
          currentDepartment: departments.get(patient.id) ?? null,
          currentDiagnosis: diagnoses.get(patient.id) ?? null,
          latestFollowUp: followUps.get(patient.id) ?? null,
          healthPhase: healthPhases.get(patient.id) ?? null,
          healthSubcategory: healthSubcategories.get(patient.id) ?? null,
          primaryCompanionName: primaryCompanionNames.get(patient.id) ?? null,
        }),
      ),
      total,
    };
  }

  async findById(id: string): Promise<Patient & { summary: string | null }> {
    const patient = await this.patientsRepository.findOne({
      where: { id },
      relations: { details: true },
    });
    if (!patient) throw new NotFoundException('No se encontró el paciente.');
    const stored = await this.summaries.findOneBy({ patientId: id });
    return Object.assign(patient, { summary: stored?.summary ?? null });
  }

  async findByIdForUser(
    id: string,
    user: User,
  ): Promise<
    Patient & {
      summary: string | null;
      diagnoses: PatientDiagnosis[];
      treatments: PatientTreatment[];
      insurance: PatientInsurance[];
      medicalAppointments: PatientMedicalAppointment[];
      sisAffiliations: PatientSisAffiliation[];
      symptomReports: PatientSymptomReport[];
      healthBackgroundAssessments: PatientHealthBackgroundAssessment[];
      psychooncologySupportAssessments: PatientPsychooncologySupportAssessment[];
      nonOncologicalFollowUps: PatientNonOncologicalFollowUp[];
      sepaWorkshopResponses: PatientSepaWorkshopResponse[];
      companions: CompanionPatient[];
      healthPhaseHistory: PatientHealthPhaseHistory[];
      responsibleAgent: { id: string; fullName: string } | null;
      canEdit: boolean;
    }
  > {
    await this.access.assertCanRead(id, user);
    const [
      patient,
      stored,
      diagnoses,
      treatments,
      insurance,
      medicalAppointments,
      sisAffiliations,
      symptomReports,
      healthBackgroundAssessments,
      psychooncologySupportAssessments,
      nonOncologicalFollowUps,
      sepaWorkshopResponses,
      companions,
      healthPhaseHistory,
      responsibleAgent,
      canEdit,
    ] = await Promise.all([
      this.patientsRepository.findOne({
        where: { id },
        relations: { details: { primaryHealthCenter: true } },
      }),
      this.summaries.findOneBy({ patientId: id }),
      this.diagnosesRepository.find({
        where: { patientId: id },
        relations: { healthCenter: true, referredHealthCenter: true },
        order: { createdAt: 'DESC', id: 'DESC' },
      }),
      this.treatmentsRepository.find({
        where: { patientId: id },
        relations: {
          sourceHealthCenter: true,
          receivingHealthCenter: true,
          diagnosis: true,
        },
        order: { createdAt: 'DESC' },
      }),
      this.insuranceRepository.find({
        where: { patientId: id },
        order: { createdAt: 'DESC' },
      }),
      this.medicalAppointmentsRepository.find({
        where: { patientId: id },
        relations: { healthCenter: true },
        order: { createdAt: 'DESC' },
      }),
      this.sisAffiliationsRepository.find({
        where: { patientId: id },
        order: { createdAt: 'DESC' },
      }),
      this.symptomReportsRepository.find({
        where: { patientId: id },
        order: { createdAt: 'DESC' },
      }),
      this.healthBackgroundAssessmentsRepository.find({
        where: { patientId: id },
        relations: {
          activeComorbidities: true,
          limitations: true,
          familyCancerHistory: true,
        },
        order: { createdAt: 'DESC' },
      }),
      this.psychooncologySupportAssessmentsRepository.find({
        where: { patientId: id },
        order: { createdAt: 'DESC' },
      }),
      this.nonOncologicalFollowUpsRepository.find({
        where: { patientId: id },
        order: { occurredOn: 'DESC', createdAt: 'DESC', id: 'DESC' },
      }),
      this.dataSource.getRepository(PatientSepaWorkshopResponse).find({
        where: { patientId: id },
        order: { followUpId: 'ASC' },
      }),
      this.companionPatientsRepository.find({
        where: { patientId: id },
        relations: { companion: true },
        order: { createdAt: 'DESC' },
      }),
      this.healthPhaseHistoryRepository.find({
        where: { patientId: id },
        order: { changedAt: 'DESC', id: 'DESC' },
      }),
      this.access.responsibleAgentFor(id),
      this.access.canWrite(id, user),
    ]);
    if (!patient) throw new NotFoundException('No se encontró el paciente.');
    return Object.assign(patient, {
      summary: stored?.summary ?? null,
      diagnoses,
      treatments,
      insurance,
      medicalAppointments,
      sisAffiliations,
      symptomReports,
      healthBackgroundAssessments,
      psychooncologySupportAssessments,
      nonOncologicalFollowUps,
      sepaWorkshopResponses,
      companions,
      healthPhaseHistory,
      responsibleAgent,
      canEdit,
    });
  }

  async update(id: string, input: UpdatePatientDto): Promise<Patient> {
    const patient = await this.findById(id);
    Object.assign(patient, input);
    const updated = await this.patientsRepository.save(patient);
    await this.invalidations.markDirty(id);
    return updated;
  }

  async deactivate(id: string, input: DeactivatePatientDto): Promise<Patient> {
    return this.dataSource.transaction(async (manager) => {
      const patient = await this.lockPatient(id, manager);
      await this.assertActivityFollowUp(id, input.followUpId, manager);
      const occurredAt = await this.deactivationDate(
        id,
        input.occurredAt,
        manager,
      );
      const reasonDetail = input.reasonDetail?.trim() || null;
      const deceasedAt =
        input.reason === DeactivationReason.DECEASED
          ? (input.deceasedAt ?? null)
          : null;
      patient.activityStatus = PatientActivityStatus.INACTIVE;
      patient.deactivationReason = input.reason;
      // The patient cache only keeps a detail for legacy OTHER; the notes
      // live on the activity event.
      patient.deactivationReasonDetail = null;
      patient.deactivatedAt = occurredAt;
      patient.deceasedAt = deceasedAt;
      const deactivated = await manager.getRepository(Patient).save(patient);
      await this.recordActivity(manager, {
        patientId: id,
        status: PatientActivityStatus.INACTIVE,
        reason: input.reason,
        reasonDetail,
        deceasedAt,
        followUpId: input.followUpId ?? null,
        occurredAt,
      });
      await this.invalidations.markDirty(id, manager);
      return deactivated;
    });
  }

  /**
   * The deactivation stays in patient_activity_events; only the cached
   * columns on the patient are cleared.
   */
  async reactivate(
    id: string,
    input: ReactivatePatientDto = {},
    manager?: EntityManager,
  ): Promise<Patient> {
    if (!manager)
      return this.dataSource.transaction((transactionManager) =>
        this.reactivate(id, input, transactionManager),
      );
    const patient = await this.lockPatient(id, manager);
    await this.assertActivityFollowUp(id, input.followUpId, manager);
    patient.activityStatus = PatientActivityStatus.REACTIVE;
    patient.deactivationReason = null;
    patient.deactivationReasonDetail = null;
    patient.deactivatedAt = null;
    patient.deceasedAt = null;
    const reactivated = await manager.getRepository(Patient).save(patient);
    await this.recordActivity(manager, {
      patientId: id,
      status: PatientActivityStatus.REACTIVE,
      reason: null,
      reasonDetail: null,
      deceasedAt: null,
      followUpId: input.followUpId ?? null,
      occurredAt: new Date(),
    });
    await this.invalidations.markDirty(id, manager);
    return reactivated;
  }

  /**
   * Historical loads backdate the dropout to when it really happened (CH-2).
   * It can't predate the last activity change: the patient's current status
   * is the latest event, so an older one would be hidden behind it.
   */
  private async deactivationDate(
    patientId: string,
    occurredAt: string | undefined,
    manager: EntityManager,
  ): Promise<Date> {
    const now = new Date();
    if (!occurredAt) return now;
    const date = new Date(occurredAt);
    if (date > now)
      throw new BadRequestException(
        'La fecha de abandono no puede ser futura.',
      );
    const last = await manager.getRepository(PatientActivityEvent).findOne({
      where: { patientId },
      order: { occurredAt: 'DESC' },
    });
    if (last && date < last.occurredAt)
      throw new BadRequestException(
        'La fecha de abandono no puede ser anterior al último cambio de estado del paciente.',
      );
    return date;
  }

  private async lockPatient(id: string, manager: EntityManager) {
    const patient = await manager
      .getRepository(Patient)
      .createQueryBuilder('patient')
      .setLock('pessimistic_write')
      .where('patient.id = :id', { id })
      .getOne();
    if (!patient) throw new NotFoundException('No se encontró el paciente.');
    return patient;
  }

  private async assertActivityFollowUp(
    patientId: string,
    followUpId: string | undefined,
    manager: EntityManager,
  ) {
    if (
      followUpId &&
      !(await manager
        .getRepository(FollowUp)
        .existsBy({ id: followUpId, subjectPatientId: patientId }))
    )
      throw new NotFoundException('No se encontró el seguimiento.');
  }

  private recordActivity(
    manager: EntityManager,
    event: Omit<
      PatientActivityEvent,
      'id' | 'patient' | 'followUp' | 'actor' | 'actorUserId' | 'createdAt'
    >,
  ) {
    const events = manager.getRepository(PatientActivityEvent);
    return events.save(
      events.create({
        ...event,
        actorUserId: this.audit.current().actorUserId,
      }),
    );
  }

  async upsertDetails(
    id: string,
    input: UpsertPatientDetailsDto,
    manager?: EntityManager,
    /**
     * When the phase/subcategory change really happened. Historical loads pass
     * the follow-up or enrollment date; omitted, history rows default to now.
     */
    options: { changedAt?: Date; followUpId?: string } = {},
  ): Promise<PatientDetails> {
    if (!manager) {
      return this.dataSource.transaction((transactionManager) =>
        this.upsertDetails(id, input, transactionManager, options),
      );
    }
    await this.assertPatientRole(id, PatientRole.PATIENT, undefined, manager);
    const repository =
      manager?.getRepository(PatientDetails) ?? this.detailsRepository;
    const healthCenters =
      manager?.getRepository(HealthCenter) ??
      this.dataSource.getRepository(HealthCenter);
    if (input.primaryHealthCenterId) {
      const healthCenter = await healthCenters.findOne({
        where: { id: input.primaryHealthCenterId, isActive: true },
      });
      if (!healthCenter)
        throw new NotFoundException(
          'El hospital principal no existe o está inactivo.',
        );
    }
    const details = await repository.findOne({
      where: { patientId: id },
    });
    const previousHealthPhase = details?.healthPhase ?? null;
    const previousHealthSubcategory = details?.healthSubcategory ?? null;
    const hasSubcategoryInput = input.healthSubcategory !== undefined;
    let healthSubcategory = hasSubcategoryInput
      ? (input.healthSubcategory ?? null)
      : previousHealthSubcategory;
    let healthPhase = input.healthPhase ?? previousHealthPhase;

    if (input.healthPhase) {
      healthPhase = (
        await this.catalogValues.resolve(
          'patient_health_phase',
          input.healthPhase,
          {
            manager,
          },
        )
      ).code;
    }
    if (hasSubcategoryInput && input.healthSubcategory) {
      healthSubcategory = (
        await this.catalogValues.resolve(
          'patient_health_subcategory',
          input.healthSubcategory,
          { manager },
        )
      ).code;
    }

    if (healthSubcategory) {
      if (
        ONCOLOGICAL_HEALTH_SUBCATEGORIES.some(
          (value) => value === healthSubcategory,
        )
      ) {
        const diagnoses =
          manager?.getRepository(PatientDiagnosis) ?? this.diagnosesRepository;
        const hasActiveDiagnosis = await diagnoses.existsBy({
          patientId: id,
          isCurrent: true,
        });
        if (!hasActiveDiagnosis) {
          throw new BadRequestException(
            'Esta subcategoría necesita un diagnóstico activo.',
          );
        }
      }
      healthPhase = HEALTH_SUBCATEGORY_PHASE[healthSubcategory] ?? healthPhase;
    } else if (
      input.healthPhase &&
      previousHealthSubcategory &&
      HEALTH_SUBCATEGORY_PHASE[previousHealthSubcategory] !== healthPhase
    ) {
      healthSubcategory = null;
    }
    if (
      !healthSubcategory &&
      healthPhase === PatientHealthPhase.SIGNS_AND_SYMPTOMS
    )
      healthSubcategory = PatientHealthSubcategory.SIGNS_AND_SYMPTOMS_PATIENT;

    const {
      travelTimeToHospital,
      hasChildren,
      childrenCount,
      sepaWorkshopResponse,
      birthCountry,
      birthDepartment,
      educationLevel,
      nativeLanguage,
      zoneType,
      shelterSepaProvider,
      shelterSepaProviderOther,
      transportationSepaProvider,
      transportationSepaProviderOther,
      healthPhase: _healthPhaseInput,
      healthSubcategory: _healthSubcategoryInput,
      ...rest
    } = input;
    let nextBirthCountry = details?.birthCountry ?? null;
    let nextBirthDepartment = details?.birthDepartment ?? null;
    if (birthCountry !== undefined) {
      const resolvedCountry = await this.catalogValues.resolveOptional(
        'country',
        birthCountry,
        { manager },
      );
      nextBirthCountry =
        resolvedCountry?.code ?? (birthCountry?.trim() || null);
    }
    if (birthDepartment !== undefined) {
      nextBirthDepartment = birthDepartment ?? null;
    }
    if (birthCountry !== undefined && nextBirthCountry) {
      nextBirthDepartment = null;
    } else if (birthDepartment !== undefined && nextBirthDepartment) {
      nextBirthCountry = null;
    }
    const resolvedEducation = await this.catalogValues.resolveOptional(
      'education_level',
      educationLevel,
      { manager },
    );
    const resolvedLanguage = await this.catalogValues.resolveOptional(
      'native_language',
      nativeLanguage,
      { manager },
    );
    const resolvedZone = await this.catalogValues.resolveOptional(
      'zone_type',
      zoneType,
      { manager },
    );
    const resolvedShelter = await this.catalogValues.resolveOptional(
      'sepa_shelter',
      shelterSepaProvider,
      { otherText: shelterSepaProviderOther, manager },
    );
    const resolvedTransport = await this.catalogValues.resolveOptional(
      'sepa_transport',
      transportationSepaProvider,
      { otherText: transportationSepaProviderOther, manager },
    );
    const normalized = {
      ...rest,
      ...patientChildrenPatch(hasChildren, childrenCount),
      healthPhase,
      healthSubcategory,
      birthCountry: nextBirthCountry,
      birthDepartment: nextBirthDepartment,
      // Solo si viene: una edición parcial (p. ej. Editar perfil) no la manda,
      // y normalizar undefined da una duración vacía que la borraba.
      ...(travelTimeToHospital !== undefined
        ? { travelTimeToHospital: normalizeDuration(travelTimeToHospital) }
        : {}),
      ...(educationLevel !== undefined
        ? { educationLevel: resolvedEducation?.code ?? null }
        : {}),
      ...(nativeLanguage !== undefined
        ? { nativeLanguage: resolvedLanguage?.code ?? null }
        : {}),
      ...(zoneType !== undefined
        ? { zoneType: resolvedZone?.code ?? null }
        : {}),
      ...(shelterSepaProvider !== undefined
        ? {
            shelterSepaProvider: resolvedShelter?.code ?? null,
            shelterSepaProviderOther: resolvedShelter?.other ?? null,
          }
        : {}),
      ...(transportationSepaProvider !== undefined
        ? {
            transportationSepaProvider: resolvedTransport?.code ?? null,
            transportationSepaProviderOther: resolvedTransport?.other ?? null,
          }
        : {}),
    };
    const saved = await repository.save(
      details
        ? Object.assign(details, normalized)
        : repository.create({ ...normalized, patientId: id }),
    );
    const historyRepository =
      manager?.getRepository(PatientHealthPhaseHistory) ??
      this.healthPhaseHistoryRepository;
    if (healthPhase && healthPhase !== previousHealthPhase) {
      await historyRepository.save(
        historyRepository.create({
          patientId: id,
          healthPhase,
          ...(options.changedAt ? { changedAt: options.changedAt } : {}),
        }),
      );
    }
    if (healthSubcategory && healthSubcategory !== previousHealthSubcategory) {
      const subcategoryHistory = manager.getRepository(
        PatientHealthSubcategoryHistory,
      );
      await subcategoryHistory.save(
        subcategoryHistory.create({
          patientId: id,
          healthSubcategory,
          ...(options.changedAt ? { changedAt: options.changedAt } : {}),
        }),
      );
    }
    const healthPhaseHistory = await historyRepository.find({
      where: { patientId: id },
      order: { changedAt: 'DESC', id: 'DESC' },
    });
    if (saved.primaryHealthCenterId)
      saved.primaryHealthCenter = await healthCenters.findOne({
        where: { id: saved.primaryHealthCenterId },
      });
    if (sepaWorkshopResponse) {
      if (!options.followUpId) {
        throw new BadRequestException(
          'Registra las charlas y talleres desde un seguimiento.',
        );
      }
      const hasWorkshops = sepaWorkshopResponse.workshops.length > 0;
      if (sepaWorkshopResponse.attended !== hasWorkshops) {
        throw new BadRequestException(
          'Indica el nombre y la fecha de cada charla o taller al que asistió.',
        );
      }
      await manager.getRepository(PatientSepaWorkshopResponse).upsert(
        {
          attended: sepaWorkshopResponse.attended,
          workshops: sepaWorkshopResponse.workshops,
          followUpId: options.followUpId,
          patientId: id,
        },
        ['followUpId'],
      );
    }
    await this.invalidations.markDirty(id, manager);
    return Object.assign(saved, { healthPhaseHistory });
  }

  private async createCompanionWithManager(
    patientId: string,
    input: CreateCompanionDto,
    manager: EntityManager,
  ): Promise<Companion> {
    const {
      isPrimaryInformant,
      isPrimaryContact,
      contactRole,
      isCaregiver,
      relationship,
      ...rest
    } = input;
    // `historical` solo decide si se notifica; no es un dato de la persona.
    const personFields = { ...rest };
    delete personFields.historical;
    const companion = await saveCompanionOrDniConflict(
      manager.getRepository(Companion),
      personFields,
    );
    const links = manager.getRepository(CompanionPatient);
    const resolvedContactRole = resolveContactRole(
      contactRole,
      isPrimaryContact,
      null,
    );
    if (resolvedContactRole === CompanionContactRole.PRIMARY)
      await links.update(
        { patientId, contactRole: resolvedContactRole },
        { contactRole: null, isPrimaryContact: false },
      );
    await links.save(
      links.create({
        companionId: companion.id,
        patientId,
        isPrimaryInformant: isPrimaryInformant ?? false,
        contactRole: resolvedContactRole,
        isPrimaryContact: resolvedContactRole === CompanionContactRole.PRIMARY,
        isCaregiver: isCaregiver ?? false,
        relationship: await this.resolveRelationship(relationship, manager),
      }),
    );
    return companion;
  }
}
