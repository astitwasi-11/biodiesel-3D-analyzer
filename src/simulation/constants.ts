import {
  PIDControllerConfig,
  ProcessConfig,
  ProcessUnitCode,
  ScenarioDefinition,
} from './types';

// Thermophysical & Chemical Engineering Reference Properties
// Basis: Triolein (C57H104O6) for Triglyceride, Oleic Acid (C18H34O2) for FFA,
// Methyl Oleate (C19H36O2) for FAME, Methanol (CH3OH), Glycerol (C3H8O3), NaOH, H2SO4, Water.
export const CHEM_PROPS = {
  MW: {
    triglyceride: 885.43, // g/mol (Triolein)
    ffa: 282.46, // g/mol (Oleic acid)
    methanol: 32.04, // g/mol
    fame: 296.49, // g/mol (Methyl oleate)
    glycerol: 92.09, // g/mol
    naoh: 40.0, // g/mol
    h2so4: 98.08, // g/mol
    water: 18.015, // g/mol
    soap: 304.44, // g/mol (Sodium oleate)
  },
  DENSITY: {
    triglyceride: 915, // kg/m³ at 25°C
    ffa: 895, // kg/m³
    methanol: 792, // kg/m³ at 20°C
    fame: 880, // kg/m³ at 15°C
    glycerol: 1261, // kg/m³ at 20°C
    naoh: 2130, // kg/m³ solid
    h2so4: 1840, // kg/m³
    water: 997, // kg/m³
    soap: 1050, // kg/m³
    impurities: 1350, // kg/m³
    adsorbent: 1500, // kg/m³
  },
  CP: {
    // Specific heat capacity kJ/(kg·K)
    oil: 2.05,
    fame: 2.1,
    methanol: 2.53,
    glycerol: 2.43,
    water: 4.184,
    soap: 1.9,
  },
  LATENT_HEAT: {
    methanol: 1100, // kJ/kg at ~65°C
    water: 2260, // kJ/kg
  },
  RXN_ENTHALPY: {
    // Mildly endothermic/nearly thermoneutral overall transesterification (~ -15 to +20 kJ/mol TG;
    // engineering approximation +18 kJ/mol TG net endothermic heat input to maintain isothermality)
    transesterificationKjPerMolTg: 18.0,
    esterificationKjPerMolFfa: 12.0,
  },
  STEAM_LATENT_HEAT_KJ_KG: 2140, // saturated LP steam at ~3 bar (~133°C)
};

export interface UnitEngineeringDoc {
  code: ProcessUnitCode;
  title: string;
  shortName: string;
  color: string;
  governingEquations: string[];
  requiredInputs: string[];
  calculatedOutputs: string[];
  assumptions: string[];
  operatingLimits: string;
  modelLimitations: string;
  cameraPreset: { pos: [number, number, number]; target: [number, number, number] };
}

export const UNIT_DOCS: Record<ProcessUnitCode, UnitEngineeringDoc> = {
  U100: {
    code: 'U100',
    title: 'Unit 100 — Raw Material Receiving & Storage',
    shortName: 'Feed Receiving',
    color: '#D97706',
    governingEquations: [
      'm_WCO = V_WCO · ρ_oil (Mass-volume conversion)',
      'Q_preheat = m_WCO · Cp_oil · (T_preheat - T_in)',
      'm_solids_removed = η_filt · m_impurities',
    ],
    requiredInputs: ['WCO feed rate (kg/h)', 'Oil density (kg/m³)', 'T_in (°C)', 'Water wt%', 'FFA wt%', 'Impurities wt%'],
    calculatedOutputs: ['Filtered oil stream S-103', 'Preheater thermal duty (kW)', 'Transfer pump shaft power (kW)', 'Tank inventory level (%)'],
    assumptions: ['WCO triglyceride modeled on triolein basis (MW 885.43 g/mol)', 'Constant oil Cp = 2.05 kJ/(kg·K) across 20–80°C', 'No chemical degradation during preheating'],
    operatingLimits: 'T: 20–90°C · P: 1.0–4.0 bar · Max solids: 5.0 wt%',
    modelLimitations: 'Uses lumped triolein/oleic acid surrogate rather than full fatty-acid chain-length distribution (C14–C22).',
    cameraPreset: { pos: [-28, 12, 18], target: [-20, 3.2, 6] },
  },
  U200: {
    code: 'U200',
    title: 'Unit 200 — Oil Pretreatment & Acid Esterification',
    shortName: 'Pretreatment',
    color: '#EA580C',
    governingEquations: [
      'FFA (C18H34O2) + CH3OH ⇌ FAME (C19H36O2) + H2O (H2SO4 catalyst)',
      'X_est = f(T, MeOH:FFA, H2SO4 wt%) ∈ [0.70, 0.94]',
      'm_H2O_evap = η_dehyd · m_H2O_in',
    ],
    requiredInputs: ['FFA threshold (%)', 'Acid esterification enable', 'Esterification T (°C)', 'MeOH:FFA molar ratio', 'H2SO4 loading (wt%)'],
    calculatedOutputs: ['Residual FFA (wt%)', 'Moisture reduction (kg/h)', 'Esterification FAME formed (kg/h)', 'Water generated & separated (kg/h)'],
    assumptions: ['Acid esterification converts FFA selectively without hydrolyzing triglycerides', 'Vacuum dehydration removes free water prior to alkaline reactor', 'Acid catalyst neutralized/removed with aqueous phase in V-202'],
    operatingLimits: 'T: 55–85°C · Target outlet FFA < 1.0 wt% · Target outlet H2O < 0.1 wt%',
    modelLimitations: 'Equilibrium conversion is estimated by an empirical correlation rather than full UNIQUAC liquid-liquid-reaction kinetics.',
    cameraPreset: { pos: [-19, 10, 17], target: [-12, 3.0, 5] },
  },
  U300: {
    code: 'U300',
    title: 'Unit 300 — Methanol & Catalyst Preparation',
    shortName: 'MeOH & Catalyst',
    color: '#0284C7',
    governingEquations: [
      'n_MeOH_req = MR · (m_TG / MW_TG)',
      'm_MeOH_fresh = max(0, m_MeOH_req - m_MeOH_recycle)',
      'm_NaOH = (cat_wt% / 100) · m_oil_to_reactor / (purity_NaOH / 100)',
    ],
    requiredInputs: ['Methanol:Oil molar ratio', 'Catalyst loading (wt%)', 'NaOH purity (%)', 'Methanol purity (%)', 'Recycled methanol (kg/h)'],
    calculatedOutputs: ['Fresh methanol makeup (kg/h)', 'Methoxide solution flow S-303', 'NaOH dosing rate (kg/h)', 'Mixing vessel power (kW)'],
    assumptions: ['Complete dissolution of NaOH into anhydrous methanol forming sodium methoxide', 'Heat of dissolution absorbed by chilled jacket', 'Recycled methanol purity approximated at 98.5 wt%'],
    operatingLimits: 'T: 25–45°C · MR: 3.5–12.0 mol/mol · NaOH: 0.3–2.5 wt%',
    modelLimitations: 'Does not model methanol vapor-blanketing losses or carbonate formation from atmospheric CO2.',
    cameraPreset: { pos: [-11, 10, -14], target: [-6, 3.2, -7] },
  },
  U400: {
    code: 'U400',
    title: 'Unit 400 — Transesterification CSTR Reactor',
    shortName: 'CSTR Reactor',
    color: '#F59E0B',
    governingEquations: [
      'TG + 3 CH3OH ⇌ 3 FAME + Glycerol (NaOH catalyst)',
      'Side reaction: FFA + NaOH → Soap + H2O (Catalyst deactivation)',
      'X_TG = X_eq(MR) · [1 - exp(-k(T, cat, RPM) · τ)] (Pseudo-first-order CSTR model)',
      'Q_rxn = m_in·Cp·(T_rxn - T_mix) + ΔH_rxn · (n_TG · X_TG)',
    ],
    requiredInputs: ['Reactor T (°C)', 'Pressure (bar)', 'Residence time τ (min)', 'Agitation (RPM)', 'Molar ratio', 'Catalyst loading (wt%)'],
    calculatedOutputs: ['TG conversion (%)', 'FAME production (kg/h)', 'Glycerol generation (kg/h)', 'Soap formation (kg/h)', 'Jacket heat duty (kW)'],
    assumptions: ['Perfectly mixed isothermal CSTR with jacket temperature control', 'Lumped kinetic rate constant follows Arrhenius temperature dependence (Ea ≈ 52 kJ/mol)', 'Un-pretreated FFA stoichiometrically neutralizes NaOH to soap'],
    operatingLimits: 'T: 45–68°C (below MeOH boiling at 1.2 bar) · P: 1.0–3.5 bar · τ: 20–120 min',
    modelLimitations: 'Uses single-step lumped kinetics rather than 3-step reversible TG → DG → MG → GL kinetic ODEs.',
    cameraPreset: { pos: [-3, 10, 15], target: [0, 4.0, 2] },
  },
  U500: {
    code: 'U500',
    title: 'Unit 500 — Gravity Phase Separation & Decanting',
    shortName: 'Phase Separator',
    color: '#CA8A04',
    governingEquations: [
      'v_stokes = g·d_p²·(ρ_GL - ρ_FAME) / (18·μ_FAME)',
      'η_sep_eff = η_sep · f(t_settle) · (1 - penalty_soap)',
      'Methanol partition: ~40% ester phase, ~60% glycerol phase (polarity split)',
    ],
    requiredInputs: ['Settling time (min)', 'Base separation efficiency (%)', 'Soap concentration from U400'],
    calculatedOutputs: ['Biodiesel-rich upper phase S-501', 'Glycerol-rich lower phase S-502', 'Effective separation efficiency (%)', 'Residual glycerol in crude FAME'],
    assumptions: ['Stokes-law gravity settling with soap emulsification hindrance factor', 'Excess methanol partitions preferentially (~60%) into polar glycerol phase'],
    operatingLimits: 'T: 40–60°C · Settling time: 30–240 min · Soap < 1.5 wt% to avoid emulsion',
    modelLimitations: 'Empirical methanol partition coefficient replaces rigorous ternary NRTL/UNIQUAC liquid-liquid equilibrium.',
    cameraPreset: { pos: [7, 9, 15], target: [8, 3.0, 3] },
  },
  U600: {
    code: 'U600',
    title: 'Unit 600 — Vacuum Methanol Recovery & Recycle',
    shortName: 'MeOH Recovery',
    color: '#06B6D4',
    governingEquations: [
      'm_MeOH_rec = η_rec · m_MeOH_in_U600',
      'Q_evap = m_in·Cp·(T_evap - T_in) + m_MeOH_rec · λ_MeOH',
      'Q_cond = m_MeOH_rec · [λ_MeOH + Cp_MeOH·(T_evap - T_cond)]',
    ],
    requiredInputs: ['Recovery efficiency (%)', 'Evaporator T (°C)', 'Vacuum pressure (bar)', 'Condenser outlet T (°C)'],
    calculatedOutputs: ['Recovered methanol recycle S-602', 'De-methanolized crude FAME S-603', 'Evaporator duty (kW)', 'Condenser cooling duty (kW)'],
    assumptions: ['Vacuum flash at 0.25–0.50 bar suppresses FAME thermal degradation', 'Condensate recycled directly to Unit 300 header', 'Negligible FAME entrainment overhead'],
    operatingLimits: 'T: 65–110°C · P: 0.15–0.80 bar abs · Recovery: 65–97%',
    modelLimitations: 'Single-stage equilibrium flash approximation; does not model multi-tray Murphree stage efficiency.',
    cameraPreset: { pos: [14, 13, -12], target: [11, 5.5, -5] },
  },
  U700: {
    code: 'U700',
    title: 'Unit 700 — Biodiesel Purification (Wash / Adsorb)',
    shortName: 'Purification',
    color: '#0EA5E9',
    governingEquations: [
      'Water Wash: m_H2O_wash = r_wash · m_crude_FAME; removes soap, NaOH, residual MeOH & GL',
      'Dry Wash / Adsorption: m_ads = r_ads · m_crude_FAME; zero wastewater effluent',
      'FAME entrainment loss = k_loss(method, soap) · m_FAME',
    ],
    requiredInputs: ['Purification route (Water / Dry / Adsorption)', 'Wash water ratio (%)', 'Adsorbent dosage (%)', 'Purification efficiency (%)'],
    calculatedOutputs: ['Purified wet/polished FAME S-701', 'Aqueous/spent media waste S-702', 'Residual soap & catalyst', 'Biodiesel entrainment loss (kg/h)'],
    assumptions: ['Warm deionized water wash (50°C) dissolves polar contaminants', 'Magnesol / ion-exchange dry wash eliminates aqueous effluent at higher media cost'],
    operatingLimits: 'T: 45–60°C · Water wash ratio: 10–40 wt% · Adsorbent: 0.5–3.0 wt%',
    modelLimitations: 'Uses lumped contaminant removal factors per purification technology rather than adsorption isotherms.',
    cameraPreset: { pos: [19, 9, 14], target: [17, 3.0, 3] },
  },
  U800: {
    code: 'U800',
    title: 'Unit 800 — Vacuum Biodiesel Drying & Polishing',
    shortName: 'Vacuum Drying',
    color: '#14B8A6',
    governingEquations: [
      'm_H2O_removed = m_H2O_in - m_H2O_target(ppm)',
      'Q_dry = m_FAME·Cp_FAME·(T_dry - T_in) + m_H2O_removed · λ_H2O',
      'Polishing filter (5 μm) removes trace particulates',
    ],
    requiredInputs: ['Drying temperature (°C)', 'Vacuum pressure (bar)', 'Target moisture (ppm)'],
    calculatedOutputs: ['Dry B100 biodiesel S-801', 'Evaporated moisture vent S-802', 'Drying heat duty (kW)', 'Final water content (ppm)'],
    assumptions: ['Vacuum drying at 0.1–0.2 bar achieves ASTM D6751 <500 ppm moisture without oxidation', 'Polishing filter pressure drop ΔP ≈ 0.3 bar'],
    operatingLimits: 'T: 70–105°C · P: 0.08–0.30 bar abs · Target H2O: 100–500 ppm',
    modelLimitations: 'Assumes vacuum capacity is sufficient to achieve target equilibrium moisture at set T/P.',
    cameraPreset: { pos: [25, 10, 12], target: [23, 3.5, 2] },
  },
  U900: {
    code: 'U900',
    title: 'Unit 900 — Final Product Storage, Quality & Dispatch',
    shortName: 'Product Storage',
    color: '#10B981',
    governingEquations: [
      'Yield = (m_B100_out / m_WCO_in) × 100%',
      'Acid Value (mg KOH/g) ≈ 1.986 · (FFA_wt%)',
      'Compliance checked vs ASTM D6751 & EN 14214 limits',
    ],
    requiredInputs: ['Dry polished biodiesel S-801', 'Final storage ambient temp'],
    calculatedOutputs: ['B100 production rate (kg/h, kg/day, L/h)', 'ASTM D6751 / EN 14214 engineering quality estimates', 'Dispatch transfer pump power'],
    assumptions: ['Quality metrics are engineering estimates derived from calculated composition & empirical viscosity/density mixing rules', 'Not a substitute for certified laboratory analytical assays'],
    operatingLimits: 'Storage T: 20–35°C · Nitrogen blanket recommended for oxidation stability',
    modelLimitations: 'Cold soak filterability, oxidation stability (Rancimat), and trace metals (Ca/Mg/P) cannot be predicted solely from bulk mass balance.',
    cameraPreset: { pos: [31, 11, 14], target: [29, 3.5, 1] },
  },
  U1000: {
    code: 'U1000',
    title: 'Unit 1000 — Glycerol Byproduct Treatment & Recovery',
    shortName: 'Glycerol Plant',
    color: '#8B5CF6',
    governingEquations: [
      'Soap + 0.5 H2SO4 → FFA + 0.5 Na2SO4 (Acidulation)',
      'NaOH + 0.5 H2SO4 → 0.5 Na2SO4 + H2O (Neutralization)',
      'm_MeOH_rec_GL = η_GL_MeOH · m_MeOH_in_GL',
    ],
    requiredInputs: ['Glycerol-rich stream S-502', 'Acidulation factor', 'Glycerol-phase methanol recovery (%)'],
    calculatedOutputs: ['Technical crude glycerol (~80–88 wt%) S-1002', 'Recovered methanol to U300 S-1003', 'Free fatty acid / salt waste sludge S-1004'],
    assumptions: ['Sulfuric acid splits residual soap into recoverable acid-oil phase and sodium sulfate salt', 'Flashed methanol merges into common U600/U300 recycle header'],
    operatingLimits: 'Neutralization pH: 5.0–7.0 · Flash T: 80–105°C',
    modelLimitations: 'Salt precipitation crystal kinetics and color bleaching are simplified into lump separation splits.',
    cameraPreset: { pos: [14, 10, 21], target: [11, 3.0, 13] },
  },
};

export const DEFAULT_CONTROLLERS: Record<string, PIDControllerConfig> = {
  TIC401: {
    id: 'TIC401',
    tag: 'TIC-401',
    name: 'Reactor Temperature Controller',
    unit: 'U400',
    variable: 'Reactor Temperature',
    units: '°C',
    setpoint: 60.0,
    minSp: 45,
    maxSp: 68,
    kp: 2.4,
    ti: 45,
    td: 4.0,
    mode: 'AUTO',
    manualOutput: 52,
    actuatorTag: 'TV-401 (Jacket Steam Valve)',
  },
  LIC401: {
    id: 'LIC401',
    tag: 'LIC-401',
    name: 'Reactor Liquid Level Controller',
    unit: 'U400',
    variable: 'Reactor Level',
    units: '%',
    setpoint: 72.0,
    minSp: 35,
    maxSp: 88,
    kp: 1.8,
    ti: 60,
    td: 1.5,
    mode: 'AUTO',
    manualOutput: 50,
    actuatorTag: 'LV-401 (Discharge Valve)',
  },
  FIC101: {
    id: 'FIC101',
    tag: 'FIC-101',
    name: 'WCO Feed Flow Controller',
    unit: 'U100',
    variable: 'WCO Mass Flow',
    units: 'kg/h',
    setpoint: 2500,
    minSp: 0.1,
    maxSp: 6000,
    kp: 1.4,
    ti: 25,
    td: 0.5,
    mode: 'AUTO',
    manualOutput: 55,
    actuatorTag: 'FV-101 / P-101 VFD',
  },
  PIC401: {
    id: 'PIC401',
    tag: 'PIC-401',
    name: 'Reactor Pressure Monitor/Controller',
    unit: 'U400',
    variable: 'Reactor Pressure',
    units: 'bar',
    setpoint: 1.25,
    minSp: 1.0,
    maxSp: 3.0,
    kp: 3.0,
    ti: 30,
    td: 1.0,
    mode: 'AUTO',
    manualOutput: 40,
    actuatorTag: 'PV-401 (N2 Pad / Vent Valve)',
  },
  SC101: {
    id: 'SC101',
    tag: 'SC-101',
    name: 'Feed Pump VFD Speed Control',
    unit: 'U100',
    variable: 'Pump Speed',
    units: '%',
    setpoint: 68.0,
    minSp: 15,
    maxSp: 100,
    kp: 1.2,
    ti: 20,
    td: 0.0,
    mode: 'AUTO',
    manualOutput: 68,
    actuatorTag: 'P-101 Motor VFD',
  },
  TIC601: {
    id: 'TIC601',
    tag: 'TIC-601',
    name: 'Methanol Evaporator Temp Control',
    unit: 'U600',
    variable: 'Evaporator Temp',
    units: '°C',
    setpoint: 82.0,
    minSp: 65,
    maxSp: 105,
    kp: 2.0,
    ti: 50,
    td: 3.0,
    mode: 'AUTO',
    manualOutput: 58,
    actuatorTag: 'TV-601 (Reboiler Steam Valve)',
  },
};

export function createIndustrialBaselineConfig(): ProcessConfig {
  return {
    scale: 'industrial',
    simulationMode: 'steady_dynamic',
    timestepSec: 5,
    // Unit 100
    wcoFeedRate: 2500, // kg/h (~20,000 t/yr industrial plant)
    oilDensity: 915,
    initialTemp: 28,
    waterContentPct: 0.45,
    ffaContentPct: 2.2,
    impurityPct: 0.6,
    feedstockProfile: 'restaurant_wco',
    preheatTemp: 58,
    // Unit 200
    ffaThresholdPct: 1.5,
    enableAcidEsterification: true,
    esterificationTemp: 62,
    esterificationMeohRatio: 9.0,
    acidCatalystWtPct: 2.0,
    dehydrationEfficiencyPct: 92,
    filtrationEfficiencyPct: 97,
    // Unit 300
    methanolToOilMolarRatio: 6.0,
    catalystLoadingWtPct: 1.0,
    naohPurityPct: 98.5,
    methanolPurityPct: 99.5,
    catalystPrepTemp: 35,
    // Unit 400
    reactorTemp: 60.0,
    reactorPressure: 1.25,
    residenceTimeMin: 60,
    agitationRpm: 320,
    reactorVolumeM3: 4.5,
    useManualConversion: false,
    manualConversionPct: 97.5,
    // Unit 500
    settlingTimeMin: 90,
    separationEfficiencyPct: 96.5,
    // Unit 600
    methanolRecoveryEffPct: 90.0,
    evaporatorTemp: 82.0,
    evaporatorPressure: 0.35,
    condenserOutletTemp: 32.0,
    // Unit 700
    purificationMethod: 'water_wash',
    washWaterRatioPct: 20.0,
    adsorbentDosagePct: 1.2,
    purificationEffPct: 95.5,
    // Unit 800
    dryingTemp: 85.0,
    dryingPressure: 0.15,
    targetMoisturePpm: 280,
    // Unit 1000
    glycerolNeutralizationAcidPct: 105,
    glycerolMeohRecoveryEffPct: 86,
    // Energy & Utilities
    steamSupplyTemp: 135,
    coolingWaterInletTemp: 25,
    coolingWaterDeltaT: 10,
    heaterThermalEffPct: 88,
    pumpMechEffPct: 72,
    // Economics
    wcoCostPerKg: 0.58,
    methanolCostPerKg: 0.42,
    naohCostPerKg: 0.65,
    electricityCostPerKwh: 0.11,
    steamCostPerMj: 0.012,
    biodieselPricePerKg: 1.28,
    glycerolPricePerKg: 0.24,
    controllers: structuredClone(DEFAULT_CONTROLLERS),
  };
}

/**
 * Laboratory Reference Case (Section 15):
 * - 350 mL Waste Cooking Oil (at 915 kg/m³ = 0.32025 kg per 1-hour reference batch)
 * - 70 mL Methanol (at 792 kg/m³ = 0.05544 kg => 1.730 mol MeOH; TG ≈ 0.354 mol => Molar Ratio ≈ 4.89:1)
 * - 3.5 g NaOH (= 0.0035 kg => 1.093 wt% of WCO)
 * - Illustrative crude recovered biodiesel: ~300 mL (~0.264 kg at 880 kg/m³), NOT assumed pure FAME!
 */
export function createLabReferenceConfig(): ProcessConfig {
  const base = createIndustrialBaselineConfig();
  const wcoMassKg = (350 / 1000) * 0.915; // 0.32025 kg/h (1-hour batch basis)
  const tgFraction = 1 - (0.3 + 1.2 + 0.4) / 100; // 0.981
  const molTg = (wcoMassKg * tgFraction * 1000) / CHEM_PROPS.MW.triglyceride;
  const meohMassKg = (70 / 1000) * 0.792; // 0.05544 kg
  const molMeoh = (meohMassKg * 1000) / CHEM_PROPS.MW.methanol;
  const actualMolarRatio = Number((molMeoh / molTg).toFixed(2)); // ~4.87
  const naohWtPct = Number(((3.5 / (wcoMassKg * 1000)) * 100).toFixed(2)); // ~1.09%

  const controllers = structuredClone(DEFAULT_CONTROLLERS);
  controllers.FIC101.setpoint = Number(wcoMassKg.toFixed(4));
  controllers.FIC101.maxSp = 2.0;

  return {
    ...base,
    scale: 'lab',
    wcoFeedRate: Number(wcoMassKg.toFixed(4)),
    oilDensity: 915,
    initialTemp: 25,
    waterContentPct: 0.3,
    ffaContentPct: 1.2,
    impurityPct: 0.4,
    feedstockProfile: 'lab_wco_sample',
    preheatTemp: 55,
    ffaThresholdPct: 2.0,
    enableAcidEsterification: false,
    methanolToOilMolarRatio: actualMolarRatio,
    catalystLoadingWtPct: naohWtPct,
    reactorTemp: 60.0,
    reactorPressure: 1.01,
    residenceTimeMin: 60,
    agitationRpm: 450,
    reactorVolumeM3: 0.001, // 1.0 L laboratory flask
    settlingTimeMin: 60,
    separationEfficiencyPct: 92.0,
    methanolRecoveryEffPct: 75.0,
    purificationMethod: 'water_wash',
    washWaterRatioPct: 25.0,
    purificationEffPct: 93.0,
    dryingTemp: 80.0,
    targetMoisturePpm: 420,
    controllers,
  };
}

export function createPilotScaleConfig(): ProcessConfig {
  const base = createIndustrialBaselineConfig();
  const controllers = structuredClone(DEFAULT_CONTROLLERS);
  controllers.FIC101.setpoint = 150;
  controllers.FIC101.maxSp = 500;
  return {
    ...base,
    scale: 'pilot',
    wcoFeedRate: 150,
    reactorVolumeM3: 0.3, // 300 L pilot reactor
    methanolRecoveryEffPct: 84,
    controllers,
  };
}

function makeScenarioConfig(overrides: Partial<ProcessConfig>): ProcessConfig {
  const base = createIndustrialBaselineConfig();
  const merged = { ...base, ...overrides };
  merged.controllers = structuredClone(base.controllers);
  if (overrides.wcoFeedRate !== undefined) {
    merged.controllers.FIC101.setpoint = overrides.wcoFeedRate;
  }
  if (overrides.reactorTemp !== undefined) {
    merged.controllers.TIC401.setpoint = overrides.reactorTemp;
  }
  if (overrides.reactorPressure !== undefined) {
    merged.controllers.PIC401.setpoint = overrides.reactorPressure;
  }
  if (overrides.evaporatorTemp !== undefined) {
    merged.controllers.TIC601.setpoint = overrides.evaporatorTemp;
  }
  return merged;
}

export const BUILTIN_SCENARIOS: ScenarioDefinition[] = [
  {
    id: 'industrial-baseline',
    name: 'Industrial Baseline (2,500 kg/h)',
    category: 'Scale Reference',
    description:
      'Continuous 20,000 t/yr industrial WCO biodiesel facility with acid esterification pretreatment, 6:1 molar ratio, 90% methanol recovery, and water washing.',
    assumptions: [
      'Continuous 24/7 operation (8,000 h/yr design basis), 2,500 kg/h restaurant WCO.',
      'Acid esterification enabled (FFA 2.2% > 1.5% threshold) to prevent soap formation.',
      'Closed-loop vacuum methanol recovery reduces fresh methanol demand by >40%.',
    ],
    config: createIndustrialBaselineConfig(),
    isBuiltIn: true,
  },
  {
    id: 'lab-reference-350ml',
    name: 'Laboratory Reference (350 mL WCO)',
    category: 'Scale Reference',
    description:
      'Bench-scale WCO experiment (350 mL WCO, 70 mL MeOH, 3.5 g NaOH; illustrative ~300 mL crude recovery) converted rigorously to mass/molar flows on a 1-h batch basis.',
    assumptions: [
      '350 mL WCO × 0.915 g/mL = 320.25 g oil; 70 mL MeOH × 0.792 g/mL = 55.44 g (MR ≈ 4.87:1).',
      '3.5 g NaOH equals 1.09 wt% on oil feed. Recovered liquid volume is NOT assumed pure FAME.',
      'Scale-up from 1 L flask to industrial CSTR requires geometric/power-per-volume mixing similarity and heat-transfer area scaling.',
    ],
    config: createLabReferenceConfig(),
    isBuiltIn: true,
  },
  {
    id: 'pilot-scale-150',
    name: 'Pilot Plant Scale (150 kg/h)',
    category: 'Scale Reference',
    description:
      'Skid-mounted 150 kg/h pilot biodiesel unit (300 L CSTR) used for feedstock validation and scale-up kinetic testing.',
    assumptions: [
      'Intermediate 150 kg/h throughput with 84% vacuum methanol recovery.',
      'Higher surface-to-volume ratio lowers jacket heating delta-T compared to full-scale vessels.',
    ],
    config: createPilotScaleConfig(),
    isBuiltIn: true,
  },
  {
    id: 'low-feed-rate',
    name: 'Low Feed Rate (Turndown 1,200 kg/h)',
    category: 'Feedstock',
    description: 'Plant turndown operation at 48% design throughput, increasing effective residence time.',
    assumptions: ['Same 4.5 m³ reactor volume yields longer residence time (~120 min) at lower feed rate.'],
    config: makeScenarioConfig({ wcoFeedRate: 1200, residenceTimeMin: 110 }),
    isBuiltIn: true,
  },
  {
    id: 'high-feed-rate',
    name: 'High Feed Rate (Debottleneck 4,200 kg/h)',
    category: 'Feedstock',
    description: 'High-throughput campaign pushing equipment near design capacity with reduced residence time.',
    assumptions: ['Higher mass flow compresses CSTR residence time to 36 min, slightly reducing conversion.'],
    config: makeScenarioConfig({ wcoFeedRate: 4200, residenceTimeMin: 36 }),
    isBuiltIn: true,
  },
  {
    id: 'low-conversion',
    name: 'Low Conversion (Suboptimal Temp 48°C)',
    category: 'Reaction',
    description: 'Cold reactor upset (48°C, 30 min residence time) demonstrating kinetic conversion drop and high unreacted triglycerides.',
    assumptions: ['Arrhenius rate slows significantly at 48°C; unreacted TG increases kinematic viscosity above ASTM/EN limits.'],
    config: makeScenarioConfig({ reactorTemp: 48, residenceTimeMin: 30, agitationRpm: 180 }),
    isBuiltIn: true,
  },
  {
    id: 'high-conversion',
    name: 'High Conversion (Optimized Kinetics)',
    category: 'Reaction',
    description: 'Optimized 63°C, 7.5:1 molar ratio, 75 min residence time, and 400 RPM mixing for >98.5% ester content.',
    assumptions: ['Elevated pressure (1.6 bar) keeps methanol liquid at 63°C; higher thermal load in Unit 600.'],
    config: makeScenarioConfig({
      reactorTemp: 63,
      reactorPressure: 1.6,
      methanolToOilMolarRatio: 7.5,
      residenceTimeMin: 75,
      agitationRpm: 400,
    }),
    isBuiltIn: true,
  },
  {
    id: 'excess-methanol',
    name: 'Excess Methanol (9.5:1 Molar Ratio)',
    category: 'Reaction',
    description: 'High methanol excess driving forward equilibrium at the expense of larger methanol recovery evaporator & condenser duties.',
    assumptions: ['Higher MeOH excess improves forward conversion but significantly elevates Unit 600 steam & cooling water demand.'],
    config: makeScenarioConfig({ methanolToOilMolarRatio: 9.5 }),
    isBuiltIn: true,
  },
  {
    id: 'insufficient-catalyst',
    name: 'Insufficient Catalyst (0.45 wt% NaOH)',
    category: 'Reaction',
    description: 'Under-dosed alkaline catalyst causing sluggish transesterification rate and incomplete conversion.',
    assumptions: ['Low NaOH concentration leaves inadequate methoxide ion activity after neutralizing trace residual FFA.'],
    config: makeScenarioConfig({ catalystLoadingWtPct: 0.45 }),
    isBuiltIn: true,
  },
  {
    id: 'high-ffa-unpretreated',
    name: 'High FFA Feedstock (5.8% FFA — Esterification Off)',
    category: 'Feedstock',
    description: 'Yellow grease with 5.8% FFA fed directly without acid esterification, illustrating severe soap formation, catalyst loss, and emulsion.',
    assumptions: ['Demonstrates why Unit 200 acid esterification is mandatory when FFA > 1.5–2.0 wt%.'],
    config: makeScenarioConfig({
      feedstockProfile: 'high_ffa_yellow_grease',
      ffaContentPct: 5.8,
      enableAcidEsterification: false,
    }),
    isBuiltIn: true,
  },
  {
    id: 'high-moisture',
    name: 'High Moisture Feedstock (3.2% Water)',
    category: 'Feedstock',
    description: 'Wet WCO with reduced dehydration performance showing hydrolysis risk, soap penalty, and elevated drying duty.',
    assumptions: ['Residual water promotes ester hydrolysis and soap generation in alkaline medium.'],
    config: makeScenarioConfig({ waterContentPct: 3.2, dehydrationEfficiencyPct: 70 }),
    isBuiltIn: true,
  },
  {
    id: 'poor-phase-separation',
    name: 'Poor Phase Separation (Short Settling)',
    category: 'Separation & Recovery',
    description: 'Inadequate decanter settling time (25 min) causing glycerol carryover into biodiesel and higher purification losses.',
    assumptions: ['Elevated free glycerol risks failing ASTM D6751 (<0.020 wt%) and EN 14214 limits.'],
    config: makeScenarioConfig({ settlingTimeMin: 25, separationEfficiencyPct: 82 }),
    isBuiltIn: true,
  },
  {
    id: 'improved-meoh-recovery',
    name: 'Improved Methanol Recovery (96% Vacuum Flash)',
    category: 'Separation & Recovery',
    description: 'High-efficiency deep-vacuum methanol flash column minimizing fresh methanol makeup and operating cost.',
    assumptions: ['Deep vacuum (0.20 bar) increases flash split to 96% while maintaining safe FAME thermal profile.'],
    config: makeScenarioConfig({
      methanolRecoveryEffPct: 96,
      glycerolMeohRecoveryEffPct: 93,
      evaporatorPressure: 0.2,
      evaporatorTemp: 86,
    }),
    isBuiltIn: true,
  },
  {
    id: 'dry-wash-adsorption',
    name: 'Alternative Purification — Dry Adsorption (Zero Wastewater)',
    category: 'Purification',
    description: 'Replaces water washing with magnesium silicate / ion-exchange adsorption column, eliminating wash effluent and lowering drying duty.',
    assumptions: ['Zero aqueous wash effluent; drying load reduced significantly; spent adsorbent solid disposal accounted for.'],
    config: makeScenarioConfig({
      purificationMethod: 'adsorption',
      adsorbentDosagePct: 1.5,
      purificationEffPct: 97.2,
    }),
    isBuiltIn: true,
  },
];
