"""Create empty UTF-8-BOM laboratory templates; no synthetic observations."""
from pathlib import Path
import csv
import json

ROOT = Path(__file__).resolve().parent
SCHEMAS = {
 'sample_registry.csv': ['sample_id','blind_id','growth_origin','origin_verification_record','growth_batch_id','ingot_id','flake_id','substrate','substrate_thickness_nm','encapsulation','AFM_file','thickness_nm','thickness_u_nm','nominal_layers','layer_assignment_basis','cleavage_time_ISO8601','transfer_time_ISO8601','storage_history','previous_illumination','data_publication_status','consent_or_permission','notes'],
 'calibration.csv': ['calibration_id','sample_id','site_id','run_id','timestamp_ISO8601','cycle_id','heating_or_cooling','stage_temperature_K','stage_temperature_u_K','equilibration_s','wavelength_nm','probe_power_mW','spot_calibration_id','integration_s','accumulations','reference_standard_id','wavenumber_drift_cm1','atmosphere','RH_percent','spectrum_file','QC_status','missing_reason'],
 'power_spot_calibration.csv': ['spot_calibration_id','timestamp_ISO8601','wavelength_nm','CW_or_pulsed','objective','NA','power_at_sample_mW','power_standard_uncertainty_mW','transmission_correction_method','spot_definition','radius_1e2_um','radius_standard_uncertainty_um','power_radius_covariance_mW_um','measurement_method','calibration_file','notes'],
 'exposure_log.csv': ['event_id','sample_id','site_id','protocol_id','event_index','event_type','start_ISO8601','end_ISO8601','duration_s','wavelength_nm','CW_or_pulsed','power_at_sample_mW','spot_calibration_id','polarization','stage_temperature_K','atmosphere','oxygen_ppm','water_ppm','RH_percent','spectrum_acquired_during_event','spectrum_file','microscope_file','QC_status','missing_reason','notes'],
 'observations.csv': ['observation_id','event_id','sample_id','site_id','recovery_after_event_id','recovery_elapsed_s','timestamp_ISO8601','mode_id','spectrum_file','peak_model','window_low_cm1','window_high_cm1','center_cm1','center_conditional_u_cm1','FWHM_cm1','FWHM_conditional_u_cm1','integrated_Raman_area','PL_file','PL_integrated_area','reference_standard_id','drift_correction_cm1','fit_residual_sd','fit_QC','temperature_applicability_QC','same_site_verified','missing_reason'],
 'instrument_standards.csv': ['standard_id','run_id','timestamp_ISO8601','standard_material','expected_center_cm1','measured_center_cm1','center_u_cm1','spectral_sampling_cm1','spectral_resolution_cm1','power_mW','integration_s','spectrum_file','QC_status','notes'],
 'endpoint_adjudication.csv': ['sample_id','site_id','protocol_id','dose_step','exposure_dose_J_cm2','probe_dose_J_cm2','primary_mode','primary_endpoint','recovery_time_1_s','recovery_time_2_s','simultaneous_interval_method','equivalence_bound','event_criterion_met','independent_corroboration','recovery_equivalence_met','QC_pass','adjudicated_state','late_recovery_check_s','late_recovery_result','reviewer_blinded_id','notes'],
 'preregistration_decisions.csv': ['decision_id','topic','frozen_value','units_or_definition','basis_in_pilot','freeze_timestamp_ISO8601','approved_by','amendment_reason']
}
for name, fields in SCHEMAS.items():
    with (ROOT/name).open('w',encoding='utf-8-sig',newline='') as handle:
        csv.writer(handle).writerow(fields)
(ROOT/'template_schema.json').write_text(json.dumps({'status':'empty data-entry templates; no observations','tables':SCHEMAS},ensure_ascii=False,indent=2),encoding='utf-8')
print(f'Created {len(SCHEMAS)} empty templates')
