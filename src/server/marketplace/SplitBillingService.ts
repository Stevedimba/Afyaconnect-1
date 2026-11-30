import {
  EtimsTaxClassification,
  SplitCollectionModel,
  SplitFeePricingMode,
} from '../../types/index.ts';
import { fromCents, toCents } from '../financeEngine.ts';
import { computeVatFromGross } from './cryptoTaxUtils.ts';
import {
  getOrInitKlinikTaxConfig,
  getProviderTaxProfile,
} from './ETIMSIntegrationService.ts';

export interface SplitQuoteInput {
  facility_id: string;
  medical_service_amount_kes: number;
  service_category?: string;
  override_collection_model?: SplitCollectionModel;
  override_pricing_mode?: SplitFeePricingMode;
  override_platform_fee_pct?: number;
  override_platform_fee_fixed_kes?: number;
  override_provider_vat_code?: EtimsTaxClassification;
  override_platform_vat_code?: EtimsTaxClassification;
}

export interface SplitQuoteResult {
  facility_id: string;
  fee_collection_model: SplitCollectionModel;
  fee_pricing_mode: SplitFeePricingMode;
  platform_fee_pct: number;
  platform_fee_fixed_kes: number;
  medical_service_gross_kes: number;
  medical_service_ex_vat_kes: number;
  provider_vat_kes: number;
  provider_vat_code: EtimsTaxClassification;
  provider_vat_rate_pct: number;
  provider_vat_registered: boolean;
  provider_payable_kes: number;
  platform_fee_gross_kes: number;
  platform_fee_ex_vat_kes: number;
  platform_output_vat_kes: number;
  platform_vat_code: EtimsTaxClassification;
  platform_vat_rate_pct: number;
  platform_vat_registered: boolean;
  platform_vat_inclusive: boolean;
  total_patient_payable_kes: number;
}

export class SplitBillingService {
  /**
   * Computes dynamic multi-seller checkout split without hardcoded monetary figures.
   * Respects both Klinik global defaults and facility-specific overrides.
   */
  static computeSplitQuote(input: SplitQuoteInput): SplitQuoteResult {
    const klinikCfg = getOrInitKlinikTaxConfig();
    const providerProfile = getProviderTaxProfile(input.facility_id);

    const medicalCents = Math.max(0, toCents(input.medical_service_amount_kes));
    const collectionModel: SplitCollectionModel =
      input.override_collection_model ||
      providerProfile?.custom_fee_collection_model ||
      klinikCfg.fee_collection_model ||
      'patient_surcharge';

    const pricingMode: SplitFeePricingMode =
      input.override_pricing_mode ||
      providerProfile?.custom_fee_pricing_mode ||
      klinikCfg.fee_pricing_mode ||
      'percentage';

    const pct =
      input.override_platform_fee_pct !== undefined
        ? Math.max(0, Number(input.override_platform_fee_pct))
        : providerProfile?.custom_platform_fee_pct !== undefined
          ? Math.max(0, Number(providerProfile.custom_platform_fee_pct))
          : Math.max(0, Number(klinikCfg.default_platform_fee_pct ?? 15));

    const fixedKes =
      input.override_platform_fee_fixed_kes !== undefined
        ? Math.max(0, Number(input.override_platform_fee_fixed_kes))
        : providerProfile?.custom_platform_fee_fixed_kes !== undefined
          ? Math.max(0, Number(providerProfile.custom_platform_fee_fixed_kes))
          : Math.max(0, Number(klinikCfg.default_platform_fee_fixed_kes ?? 0));

    let platformFeeCents = 0;
    if (pricingMode === 'percentage') {
      platformFeeCents = Math.round((medicalCents * pct) / 100);
    } else if (pricingMode === 'fixed') {
      platformFeeCents = toCents(fixedKes);
    } else {
      platformFeeCents = Math.round((medicalCents * pct) / 100) + toCents(fixedKes);
    }

    // In patient_surcharge model: patient pays medical service + platform fee; provider receives 100% medical service
    // In provider_commission model: patient pays medical service total; platform fee deducted from provider proceeds
    let totalPatientCents = medicalCents;
    let providerPayableCents = medicalCents;
    let providerGrossCents = medicalCents;

    if (collectionModel === 'patient_surcharge') {
      totalPatientCents = medicalCents + platformFeeCents;
      providerPayableCents = medicalCents;
      providerGrossCents = medicalCents;
    } else {
      totalPatientCents = medicalCents;
      platformFeeCents = Math.min(medicalCents, platformFeeCents);
      providerPayableCents = Math.max(0, medicalCents - platformFeeCents);
      providerGrossCents = providerPayableCents;
    }

    const providerVatRegistered = Boolean(providerProfile?.vat_registered);
    const providerVatCode: EtimsTaxClassification =
      input.override_provider_vat_code ||
      providerProfile?.default_vat_classification ||
      'EX';
    const providerVatRate =
      providerVatCode === 'B_16'
        ? Number(providerProfile?.default_vat_rate_pct ?? 16)
        : providerVatCode === 'OTHER'
          ? Number(providerProfile?.default_vat_rate_pct ?? 0)
          : 0;

    const providerTax = computeVatFromGross(
      fromCents(providerGrossCents),
      providerVatCode,
      providerVatRate,
      providerVatRegistered
    );

    const platformVatCode: EtimsTaxClassification =
      input.override_platform_vat_code ||
      klinikCfg.default_platform_vat_classification ||
      'B_16';
    const platformVatRegistered = Boolean(klinikCfg.vat_registered);
    const platformVatRate =
      platformVatCode === 'B_16'
        ? Number(klinikCfg.default_platform_vat_rate_pct ?? 16)
        : platformVatCode === 'OTHER'
          ? Number(klinikCfg.default_platform_vat_rate_pct ?? 0)
          : 0;

    const platformTax = computeVatFromGross(
      fromCents(platformFeeCents),
      platformVatCode,
      platformVatRate,
      platformVatRegistered
    );

    return {
      facility_id: input.facility_id,
      fee_collection_model: collectionModel,
      fee_pricing_mode: pricingMode,
      platform_fee_pct: pct,
      platform_fee_fixed_kes: fixedKes,
      medical_service_gross_kes: fromCents(providerGrossCents),
      medical_service_ex_vat_kes: providerTax.net_ex_vat_kes,
      provider_vat_kes: providerTax.vat_kes,
      provider_vat_code: providerVatCode,
      provider_vat_rate_pct: providerTax.effective_rate_pct,
      provider_vat_registered: providerVatRegistered,
      provider_payable_kes: fromCents(providerPayableCents),
      platform_fee_gross_kes: platformTax.gross_kes,
      platform_fee_ex_vat_kes: platformTax.net_ex_vat_kes,
      platform_output_vat_kes: platformTax.vat_kes,
      platform_vat_code: platformVatCode,
      platform_vat_rate_pct: platformTax.effective_rate_pct,
      platform_vat_registered: platformVatRegistered,
      platform_vat_inclusive: klinikCfg.platform_fee_vat_inclusive,
      total_patient_payable_kes: fromCents(totalPatientCents),
    };
  }
}
