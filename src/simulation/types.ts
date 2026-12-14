export type PlantScale = 'lab' | 'pilot' | 'industrial';
export type PurificationMethod = 'water_wash' | 'dry_wash' | 'adsorption';
export type SimulationMode = 'steady_dynamic' | 'transient';
export type SimulationRunStatus = 'running' | 'paused' | 'stopped';
export type UnitSystem = 'SI_HR' | 'SI_DAY' | 'IMPERIAL';

export type NavPageId =
  | 'overview'
  | 'plant3d'
  | 'pfd'
  | 'pid'
  | 'simulation'
  | 'inputs'
  | 'equipment'
  | 'material'
  | 'energy'
  | 'quality'
  | 'control'
  | 'scenarios'
  | 'reports'
  | 'history'
  | 'settings';

export type ProcessUnitCode =
  | 'U100'
  | 'U200'
  | 'U300'
  | 'U400'
  | 'U500'
  | 'U600'
  | 'U700'
  | 'U800'
  | 'U900'
  | 'U1000';

export interface ComponentFlows {
  triglyceride: number; // kg/h (triolein basis)
  ffa: number; // kg/h (oleic acid basis)
  water: number; // kg/h
  impurities: number; // kg/h (suspended solids / gums)
  methanol: number; // kg/h
  naoh: number; // kg/h
  h2so4: number; // kg/h
  fame: number; // kg/h (methyl oleate basis)
  glycerol: number; // kg/h
  soap: number; // kg/h (sodium oleate)
  adsorbent: number; // kg/h (magnesium silicate / resin media)
}

export interface StreamData {
  id: string;
  name: string;
  fromUnit: ProcessUnitCode | 'BATTERY_IN';
  toUnit: ProcessUnitCode | 'BATTERY_OUT';
  fromTag: string;
  toTag: string;
  streamType: 'process' | 'recycle' | 'utility' | 'byproduct' | 'waste';
  massFlow: number; // kg/h
  volumetricFlow: number; // L/h
  temperature: number; // °C
  pressure: number; // bar (abs)
  phase: 'Liquid' | 'Vapor' | 'Two-Phase' | 'Solid-Slurry';
  density: number; // kg/m³
  specificEnthalpy: number; // kJ/kg (ref 25°C)
  components: ComponentFlows;
}

export interface PIDControllerConfig {
  id: string;
  tag: string;
  name: string;
  unit: ProcessUnitCode;
  variable: string;
  units: string;
  setpoint: number;
  minSp: number;
  maxSp: number;
  kp: number;
  ti: number; // s
  td: number; // s
  mode: 'AUTO' | 'MANUAL';
  manualOutput: number; // 0-100%
  actuatorTag: string;
}

export interface PIDControllerState extends PIDControllerConfig {
  pv: number;
  output: number; // 0-100%
  error: number;
  integral: number;
  prevError: number;
}

export interface ProcessConfig {
  scale: PlantScale;
  simulationMode: SimulationMode;
  timestepSec: number; // simulation timestep in seconds per step
  // Unit 100 — Feedstock
  wcoFeedRate: number; // kg/h
  oilDensity: number; // kg/m³
  initialTemp: number; // °C
  waterContentPct: number; // wt%
  ffaContentPct: number; // wt%
  impurityPct: number; // wt%
  feedstockProfile: 'restaurant_wco' | 'high_ffa_yellow_grease' | 'refined_waste_oil' | 'lab_wco_sample';
  preheatTemp: number; // °C
  // Unit 200 — Pretreatment
  ffaThresholdPct: number; // wt% threshold to trigger acid esterification
  enableAcidEsterification: boolean;
  esterificationTemp: number; // °C
  esterificationMeohRatio: number; // molar ratio MeOH:FFA
  acidCatalystWtPct: number; // wt% H2SO4 on FFA
  dehydrationEfficiencyPct: number; // % moisture removed in V-201
  filtrationEfficiencyPct: number; // % solids removed in FL-101/FL-201
  // Unit 300 — Methanol & Catalyst Prep
  methanolToOilMolarRatio: number; // mol MeOH / mol TG (typically 6:1)
  catalystLoadingWtPct: number; // wt% NaOH on TG oil feed
  naohPurityPct: number; // wt%
  methanolPurityPct: number; // wt%
  catalystPrepTemp: number; // °C
  // Unit 400 — Transesterification Reactor
  reactorTemp: number; // °C
  reactorPressure: number; // bar abs
  residenceTimeMin: number; // min
  agitationRpm: number; // rpm
  reactorVolumeM3: number; // m³
  useManualConversion: boolean;
  manualConversionPct: number; // %
  // Unit 500 — Phase Separation
  settlingTimeMin: number; // min
  separationEfficiencyPct: number; // % glycerol/biodiesel split efficiency
  // Unit 600 — Methanol Recovery
  methanolRecoveryEffPct: number; // % of excess methanol recovered
  evaporatorTemp: number; // °C
  evaporatorPressure: number; // bar abs (vacuum)
  condenserOutletTemp: number; // °C
  // Unit 700 — Biodiesel Purification
  purificationMethod: PurificationMethod;
  washWaterRatioPct: number; // wt% wash water relative to crude biodiesel
  adsorbentDosagePct: number; // wt% adsorbent relative to crude biodiesel
  purificationEffPct: number; // % soap/catalyst removal efficiency
  // Unit 800 — Biodiesel Drying
  dryingTemp: number; // °C
  dryingPressure: number; // bar abs (vacuum)
  targetMoisturePpm: number; // ppm (mg/kg)
  // Unit 1000 — Glycerol Byproduct
  glycerolNeutralizationAcidPct: number; // wt% stoichiometric factor
  glycerolMeohRecoveryEffPct: number; // %
  // Energy & Utilities
  steamSupplyTemp: number; // °C
  coolingWaterInletTemp: number; // °C
  coolingWaterDeltaT: number; // °C
  heaterThermalEffPct: number; // %
  pumpMechEffPct: number; // %
  // Economics (for scenario comparison)
  wcoCostPerKg: number; // USD/kg
  methanolCostPerKg: number; // USD/kg
  naohCostPerKg: number; // USD/kg
  electricityCostPerKwh: number; // USD/kWh
  steamCostPerMj: number; // USD/MJ
  biodieselPricePerKg: number; // USD/kg
  glycerolPricePerKg: number; // USD/kg
  // PID Controllers
  controllers: Record<string, PIDControllerConfig>;
}

export interface EquipmentItem {
  tag: string;
  name: string;
  unit: ProcessUnitCode;
  type:
    | 'Storage Tank'
    | 'CSTR Reactor'
    | 'Heat Exchanger'
    | 'Pump'
    | 'Filter'
    | 'Separator / Decanter'
    | 'Flash / Distillation Column'
    | 'Mixing Vessel'
    | 'Adsorption Column'
    | 'Vacuum Dryer';
  designCapacity: number;
  designCapacityUnit: string;
  operatingCapacity: number;
  utilizationPct: number;
  temperature: number; // °C
  pressure: number; // bar
  flowRate: number; // kg/h
  levelPct: number; // 0-100%
  powerKw: number;
  dutyKw: number;
  efficiencyPct: number;
  status: 'Running' | 'Standby' | 'Warning' | 'Alarm' | 'Bypassed';
  materialOfConstruction: string;
  dimensions: string;
  position3D: [number, number, number];
  cameraTarget3D: [number, number, number];
  governingEquation: string;
  assumptions: string[];
  operatingLimits: string;
  notes: string;
}

export interface QualityMetric {
  id: string;
  property: string;
  unit: string;
  calculatedValue: number;
  astmMethod: string;
  astmLimit: string;
  astmPass: boolean;
  enMethod: string;
  enLimit: string;
  enPass: boolean;
  basisNote: string;
}

export interface AlarmItem {
  id: string;
  timestampSec: number;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  unit: ProcessUnitCode;
  tag: string;
  message: string;
  recommendation: string;
}

export interface MaterialBalanceRow {
  component: string;
  key: keyof ComponentFlows;
  inputKgH: number;
  generatedKgH: number;
  consumedKgH: number;
  outputProductKgH: number;
  outputByproductKgH: number;
  outputWasteKgH: number;
  recycledKgH: number;
  netBalanceErrorKgH: number;
}

export interface EnergyBalanceSummary {
  oilPreheatKw: number;
  pretreatmentHeatKw: number;
  reactorJacketKw: number;
  methanolEvaporatorKw: number;
  condenserCoolingKw: number;
  biodieselDryingKw: number;
  glycerolRecoveryKw: number;
  electricalShaftKw: number;
  totalHeatingKw: number;
  totalCoolingKw: number;
  totalEnergyKw: number;
  steamRequiredKgH: number;
  coolingWaterRequiredKgH: number;
  kwhPerKgBiodiesel: number;
  mjPerKgBiodiesel: number;
}

export interface HistoryPoint {
  timeMin: number;
  reactorTemp: number;
  reactorPressure: number;
  feedFlow: number;
  biodieselProd: number;
  conversionPct: number;
  freshMethanol: number;
  glycerolProd: number;
  totalEnergyKw: number;
  famePurityPct: number;
  overallEquipEffPct: number;
  reactorLevelPct: number;
}

export interface SimulationState {
  simTimeSec: number;
  stepCount: number;
  runStatus: SimulationRunStatus;
  speedMultiplier: number;
  calculationVersion: string;
  recycleIterations: number;
  recycleConverged: boolean;
  recycleResidualKgH: number;
  // Core KPIs
  wcoFeedKgH: number;
  biodieselOutputKgH: number;
  biodieselDailyKg: number;
  biodieselVolumetricLH: number;
  cumulativeBiodieselKg: number;
  crudeGlycerolKgH: number;
  purifiedGlycerolKgH: number;
  triglycerideConversionPct: number;
  esterificationConversionPct: number;
  overallYieldPct: number; // kg FAME / kg WCO feed * 100
  productRecoveryPct: number; // kg FAME out / kg FAME formed * 100
  productionEfficiencyPct: number;
  freshMethanolKgH: number;
  recycledMethanolKgH: number;
  totalMethanolToReactorKgH: number;
  naohConsumptionKgH: number;
  h2so4ConsumptionKgH: number;
  soapFormedKgH: number;
  wastewaterKgH: number;
  // Mass Balance Closure
  totalMassInKgH: number;
  totalMassOutKgH: number;
  holdupAccumulationKgH: number;
  massBalanceErrorKgH: number;
  massBalanceErrorPct: number;
  // Economics
  operatingCostPerHr: number;
  productionCostPerKg: number;
  revenuePerHr: number;
  grossMarginPerHr: number;
  // Lab Reference Comparison Metrics
  actualMolarRatioMeohToOil: number;
  // Sub-structures
  streams: Record<string, StreamData>;
  equipment: EquipmentItem[];
  materialBalance: MaterialBalanceRow[];
  energy: EnergyBalanceSummary;
  quality: QualityMetric[];
  astmCompliantCount: number;
  enCompliantCount: number;
  controllers: Record<string, PIDControllerState>;
  alarms: AlarmItem[];
  history: HistoryPoint[];
  // Dynamic internal states (persisted between steps)
  dynamicState: {
    reactorTemp: number;
    reactorPressure: number;
    reactorLevelPct: number;
    feedTankLevelPct: number;
    productTankLevelPct: number;
    decanterInterfacePct: number;
    actualFeedFlow: number;
    evaporatorTemp: number;
    conversionLag: number;
  };
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  category: 'Scale Reference' | 'Feedstock' | 'Reaction' | 'Separation & Recovery' | 'Purification' | 'Custom';
  description: string;
  assumptions: string[];
  config: ProcessConfig;
  isBuiltIn?: boolean;
  createdAt?: string;
}

export interface ValidationTestResult {
  id: string;
  name: string;
  unit: string;
  expected: string;
  actual: string;
  errorMetric: string;
  passed: boolean;
  explanation: string;
}
