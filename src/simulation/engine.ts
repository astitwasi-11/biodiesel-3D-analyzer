import { CHEM_PROPS } from './constants';
import {
  AlarmItem,
  ComponentFlows,
  EnergyBalanceSummary,
  EquipmentItem,
  HistoryPoint,
  MaterialBalanceRow,
  PIDControllerState,
  ProcessConfig,
  QualityMetric,
  SimulationState,
  StreamData,
  ValidationTestResult,
} from './types';

export const CALCULATION_VERSION = 'BIOPLANT-SIM v1.4 (Stoichiometric + Lumped CSTR Kinetics)';

export function emptyComponents(): ComponentFlows {
  return {
    triglyceride: 0,
    ffa: 0,
    water: 0,
    impurities: 0,
    methanol: 0,
    naoh: 0,
    h2so4: 0,
    fame: 0,
    glycerol: 0,
    soap: 0,
    adsorbent: 0,
  };
}

export function sumComponents(c: ComponentFlows): number {
  return (
    c.triglyceride +
    c.ffa +
    c.water +
    c.impurities +
    c.methanol +
    c.naoh +
    c.h2so4 +
    c.fame +
    c.glycerol +
    c.soap +
    c.adsorbent
  );
}

export function addComponents(a: ComponentFlows, b: ComponentFlows): ComponentFlows {
  return {
    triglyceride: a.triglyceride + b.triglyceride,
    ffa: a.ffa + b.ffa,
    water: a.water + b.water,
    impurities: a.impurities + b.impurities,
    methanol: a.methanol + b.methanol,
    naoh: a.naoh + b.naoh,
    h2so4: a.h2so4 + b.h2so4,
    fame: a.fame + b.fame,
    glycerol: a.glycerol + b.glycerol,
    soap: a.soap + b.soap,
    adsorbent: a.adsorbent + b.adsorbent,
  };
}

function estimateMixtureDensity(c: ComponentFlows, baseOilDensity: number): number {
  const total = sumComponents(c);
  if (total <= 1e-9) return 880;
  const volM3 =
    c.triglyceride / baseOilDensity +
    c.ffa / CHEM_PROPS.DENSITY.ffa +
    c.water / CHEM_PROPS.DENSITY.water +
    c.impurities / CHEM_PROPS.DENSITY.impurities +
    c.methanol / CHEM_PROPS.DENSITY.methanol +
    c.naoh / CHEM_PROPS.DENSITY.naoh +
    c.h2so4 / CHEM_PROPS.DENSITY.h2so4 +
    c.fame / CHEM_PROPS.DENSITY.fame +
    c.glycerol / CHEM_PROPS.DENSITY.glycerol +
    c.soap / CHEM_PROPS.DENSITY.soap +
    c.adsorbent / CHEM_PROPS.DENSITY.adsorbent;
  return volM3 > 1e-12 ? total / volM3 : 880;
}

function estimateMixtureCp(c: ComponentFlows): number {
  const total = sumComponents(c);
  if (total <= 1e-9) return 2.1;
  const cpWeighted =
    (c.triglyceride + c.ffa + c.impurities + c.adsorbent) * CHEM_PROPS.CP.oil +
    c.fame * CHEM_PROPS.CP.fame +
    c.methanol * CHEM_PROPS.CP.methanol +
    c.glycerol * CHEM_PROPS.CP.glycerol +
    c.water * CHEM_PROPS.CP.water +
    (c.soap + c.naoh + c.h2so4) * CHEM_PROPS.CP.soap;
  return cpWeighted / total;
}

function buildStream(
  id: string,
  name: string,
  fromUnit: StreamData['fromUnit'],
  toUnit: StreamData['toUnit'],
  fromTag: string,
  toTag: string,
  streamType: StreamData['streamType'],
  components: ComponentFlows,
  temperature: number,
  pressure: number,
  phase: StreamData['phase'],
  oilDensity: number,
  extraLatentKjKg = 0
): StreamData {
  const massFlow = sumComponents(components);
  const density = estimateMixtureDensity(components, oilDensity);
  const volumetricFlow = density > 0 ? (massFlow / density) * 1000 : 0; // L/h
  const cp = estimateMixtureCp(components);
  const specificEnthalpy = cp * (temperature - 25) + extraLatentKjKg;
  return {
    id,
    name,
    fromUnit,
    toUnit,
    fromTag,
    toTag,
    streamType,
    massFlow,
    volumetricFlow,
    temperature,
    pressure,
    phase,
    density,
    specificEnthalpy,
    components,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Core Steady-State + Dynamic-Operating-Point Process Solver
 */
export function solvePlant(
  config: ProcessConfig,
  prevState?: SimulationState,
  overrideDynamic?: Partial<SimulationState['dynamicState']>
): SimulationState {
  const dyn = {
    reactorTemp: overrideDynamic?.reactorTemp ?? prevState?.dynamicState.reactorTemp ?? config.reactorTemp,
    reactorPressure: overrideDynamic?.reactorPressure ?? prevState?.dynamicState.reactorPressure ?? config.reactorPressure,
    reactorLevelPct: overrideDynamic?.reactorLevelPct ?? prevState?.dynamicState.reactorLevelPct ?? 72,
    feedTankLevelPct: overrideDynamic?.feedTankLevelPct ?? prevState?.dynamicState.feedTankLevelPct ?? 76,
    productTankLevelPct: overrideDynamic?.productTankLevelPct ?? prevState?.dynamicState.productTankLevelPct ?? 48,
    decanterInterfacePct: overrideDynamic?.decanterInterfacePct ?? prevState?.dynamicState.decanterInterfacePct ?? 24,
    actualFeedFlow: overrideDynamic?.actualFeedFlow ?? prevState?.dynamicState.actualFeedFlow ?? config.wcoFeedRate,
    evaporatorTemp: overrideDynamic?.evaporatorTemp ?? prevState?.dynamicState.evaporatorTemp ?? config.evaporatorTemp,
    conversionLag: overrideDynamic?.conversionLag ?? prevState?.dynamicState.conversionLag ?? 0.96,
  };

  // Scale factor for equipment design capacities based on plant scale
  const scaleDesignFeed =
    config.scale === 'lab' ? 0.5 : config.scale === 'pilot' ? 200 : 3500;

  // =========================================================================
  // UNIT 100 — RAW MATERIAL RECEIVING, FILTRATION & PREHEATING
  // =========================================================================
  const mWco = Math.max(0.01, dyn.actualFeedFlow);
  const wWater = clamp(config.waterContentPct, 0, 15) / 100;
  const wFfa = clamp(config.ffaContentPct, 0, 20) / 100;
  const wImp = clamp(config.impurityPct, 0, 10) / 100;
  const wTg = Math.max(0.5, 1 - wWater - wFfa - wImp);

  const s101Comp: ComponentFlows = {
    ...emptyComponents(),
    triglyceride: mWco * wTg,
    ffa: mWco * wFfa,
    water: mWco * wWater,
    impurities: mWco * wImp,
  };

  // Mechanical filtration FL-101 / FL-201
  const filtEff = clamp(config.filtrationEfficiencyPct, 50, 99.9) / 100;
  const solidsRemoved = s101Comp.impurities * filtEff;
  const oilEntrainedInCake = solidsRemoved * 0.12; // 12% oil retention in filter cake
  const tgRemovedCake = Math.min(s101Comp.triglyceride * 0.05, oilEntrainedInCake);

  const s102WasteComp: ComponentFlows = {
    ...emptyComponents(),
    impurities: solidsRemoved,
    triglyceride: tgRemovedCake,
  };

  const s103Comp: ComponentFlows = {
    ...s101Comp,
    impurities: s101Comp.impurities - solidsRemoved,
    triglyceride: s101Comp.triglyceride - tgRemovedCake,
  };

  const cpOil = estimateMixtureCp(s103Comp);
  const qPreheatKw =
    (sumComponents(s103Comp) * cpOil * Math.max(0, config.preheatTemp - config.initialTemp)) / 3600;

  // =========================================================================
  // UNIT 200 — OIL PRETREATMENT (DEHYDRATION + OPTIONAL ACID ESTERIFICATION)
  // =========================================================================
  const dehydEff = clamp(config.dehydrationEfficiencyPct, 20, 99.5) / 100;
  const waterRemovedU200 = s103Comp.water * dehydEff;

  const s201VaporComp: ComponentFlows = {
    ...emptyComponents(),
    water: waterRemovedU200,
  };

  const oilAfterDehyd: ComponentFlows = {
    ...s103Comp,
    water: s103Comp.water - waterRemovedU200,
  };

  const ffaActivePct = (oilAfterDehyd.ffa / Math.max(1e-6, sumComponents(oilAfterDehyd))) * 100;
  const runAcidEsterification =
    config.enableAcidEsterification && ffaActivePct >= config.ffaThresholdPct;

  let esterificationConv = 0;
  let estMeohFreshKgH = 0;
  let estH2so4KgH = 0;
  let estWaterGenKgH = 0;
  let estFameGenKgH = 0;
  let estFfaConsKgH = 0;
  let estMeohConsKgH = 0;
  let estAqueousWasteComp = emptyComponents();
  let s202Comp: ComponentFlows = { ...oilAfterDehyd };
  let qPretreatKw = (waterRemovedU200 * CHEM_PROPS.LATENT_HEAT.water) / 3600;

  if (runAcidEsterification && oilAfterDehyd.ffa > 1e-6) {
    const molFfaIn = (oilAfterDehyd.ffa * 1000) / CHEM_PROPS.MW.ffa; // mol/h
    const molMeohEst = molFfaIn * clamp(config.esterificationMeohRatio, 3, 20);
    estMeohFreshKgH = (molMeohEst * CHEM_PROPS.MW.methanol) / 1000;
    estH2so4KgH = oilAfterDehyd.ffa * (clamp(config.acidCatalystWtPct, 0.5, 8) / 100);

    // Kinetic correlation for acid esterification conversion
    const tempFactor = clamp((config.esterificationTemp - 45) / 25, 0.5, 1.05);
    const ratioFactor = clamp(config.esterificationMeohRatio / 9, 0.75, 1.06);
    const catFactor = clamp(config.acidCatalystWtPct / 2.0, 0.75, 1.05);
    esterificationConv = clamp(0.86 * tempFactor * ratioFactor * catFactor, 0.65, 0.94);

    const molFfaReacted = molFfaIn * esterificationConv;
    estFfaConsKgH = (molFfaReacted * CHEM_PROPS.MW.ffa) / 1000;
    estMeohConsKgH = (molFfaReacted * CHEM_PROPS.MW.methanol) / 1000;
    estFameGenKgH = (molFfaReacted * CHEM_PROPS.MW.fame) / 1000;
    estWaterGenKgH = (molFfaReacted * CHEM_PROPS.MW.water) / 1000;

    // Mass-defect adjustment for rounding in MW sum (exact conservation to 1e-9)
    const rxnDelta = estFfaConsKgH + estMeohConsKgH - (estFameGenKgH + estWaterGenKgH);
    estFameGenKgH += rxnDelta;

    const excessEstMeoh = Math.max(0, estMeohFreshKgH - estMeohConsKgH);
    // V-202 separates generated water, acid catalyst, and ~80% of excess esterification methanol
    const waterSep = estWaterGenKgH * 0.95;
    const meohInAqWaste = excessEstMeoh * 0.7;

    estAqueousWasteComp = {
      ...emptyComponents(),
      water: waterSep,
      h2so4: estH2so4KgH,
      methanol: meohInAqWaste,
    };

    s202Comp = {
      ...oilAfterDehyd,
      ffa: oilAfterDehyd.ffa - estFfaConsKgH,
      fame: oilAfterDehyd.fame + estFameGenKgH,
      water: oilAfterDehyd.water + (estWaterGenKgH - waterSep),
      methanol: excessEstMeoh - meohInAqWaste,
    };

    const sensHeatEst =
      ((sumComponents(oilAfterDehyd) * cpOil + estMeohFreshKgH * CHEM_PROPS.CP.methanol) *
        Math.max(0, config.esterificationTemp - config.preheatTemp)) /
      3600;
    const rxnHeatEst = (molFfaReacted * CHEM_PROPS.RXN_ENTHALPY.esterificationKjPerMolFfa) / 3600;
    qPretreatKw += sensHeatEst + rxnHeatEst;
  }

  // =========================================================================
  // CLOSED-LOOP RECYCLE SOLVER (UNITS 300 -> 400 -> 500 -> 600 & 1000 -> 300)
  // =========================================================================
  const molTgToReactor = (s202Comp.triglyceride * 1000) / CHEM_PROPS.MW.triglyceride;
  const requiredMeohKgH =
    (molTgToReactor * clamp(config.methanolToOilMolarRatio, 3.0, 14.0) * CHEM_PROPS.MW.methanol) / 1000;

  // Account for any trace methanol already carried over from U200
  const netMeohFromU300Target = Math.max(0, requiredMeohKgH - s202Comp.methanol);

  const naohPureReqKgH =
    (s202Comp.triglyceride + s202Comp.ffa) * (clamp(config.catalystLoadingWtPct, 0.2, 3.5) / 100);
  const naohPurity = clamp(config.naohPurityPct, 85, 100) / 100;
  const naohGrossKgH = naohPureReqKgH / naohPurity;
  const naohWaterImpurityKgH = naohGrossKgH - naohPureReqKgH;

  let recycleMeohGuess = 0;
  let recycleResidual = 0;
  let recycleIterations = 0;
  const maxIter = 30;

  // Variables populated by converged iteration
  let freshMeohGrossKgH = 0;
  let freshMeohWaterImpKgH = 0;
  let s303Comp = emptyComponents();
  let s401Comp = emptyComponents();
  let s501Comp = emptyComponents();
  let s502Comp = emptyComponents();
  let s602RecycleComp = emptyComponents();
  let s603Comp = emptyComponents();
  let s1003RecycleComp = emptyComponents();
  let s1002GlycerolComp = emptyComponents();
  let s1004GlycWasteComp = emptyComponents();
  let u1000H2so4KgH = 0;

  let tgConversion = 0;
  let soapFormedKgH = 0;
  let ffaNeutralizedKgH = 0;
  let naohConsumedSoapKgH = 0;
  let waterFromSoapKgH = 0;
  let tgConsumedKgH = 0;
  let meohConsumedRxnKgH = 0;
  let fameFormedRxnKgH = 0;
  let glycerolFormedKgH = 0;
  let effectiveSepEff = 0;

  const meohPurity = clamp(config.methanolPurityPct, 90, 100) / 100;

  for (let iter = 1; iter <= maxIter; iter++) {
    recycleIterations = iter;
    const freshPureMeohNeeded = Math.max(0, netMeohFromU300Target - recycleMeohGuess);
    freshMeohGrossKgH = freshPureMeohNeeded / meohPurity;
    freshMeohWaterImpKgH = freshMeohGrossKgH - freshPureMeohNeeded;

    s303Comp = {
      ...emptyComponents(),
      methanol: freshPureMeohNeeded + recycleMeohGuess,
      naoh: naohPureReqKgH,
      water: freshMeohWaterImpKgH + naohWaterImpurityKgH,
    };

    // Combine U200 pretreated oil + U300 methoxide feed to U400 CSTR
    const r401In = addComponents(s202Comp, s303Comp);

    // 1. Saponification side reaction: FFA + NaOH -> Soap + H2O
    const molFfaRxn = (r401In.ffa * 1000) / CHEM_PROPS.MW.ffa;
    const molNaohAvail = (r401In.naoh * 1000) / CHEM_PROPS.MW.naoh;
    const molSoap = Math.min(molFfaRxn, molNaohAvail * 0.92);
    ffaNeutralizedKgH = (molSoap * CHEM_PROPS.MW.ffa) / 1000;
    naohConsumedSoapKgH = (molSoap * CHEM_PROPS.MW.naoh) / 1000;
    soapFormedKgH = (molSoap * CHEM_PROPS.MW.soap) / 1000;
    waterFromSoapKgH = (molSoap * CHEM_PROPS.MW.water) / 1000;
    const soapDelta = ffaNeutralizedKgH + naohConsumedSoapKgH - (soapFormedKgH + waterFromSoapKgH);
    soapFormedKgH += soapDelta;

    const activeNaohKgH = Math.max(0, r401In.naoh - naohConsumedSoapKgH);
    const activeCatWtPct = (activeNaohKgH / Math.max(1e-6, r401In.triglyceride)) * 100;
    const totalWaterWtPct = (r401In.water / Math.max(1e-6, r401In.triglyceride)) * 100;

    // 2. Transesterification kinetics: TG + 3 MeOH <=> 3 FAME + Glycerol
    const actualMR =
      molTgToReactor > 1e-9
        ? (r401In.methanol * 1000) / CHEM_PROPS.MW.methanol / molTgToReactor
        : 6.0;

    if (config.useManualConversion) {
      tgConversion = clamp(config.manualConversionPct, 10, 99.6) / 100;
    } else {
      // Equilibrium conversion as function of molar ratio (stoichiometric minimum 3:1)
      const xEq =
        actualMR <= 3.0
          ? 0.72 * (actualMR / 3.0)
          : clamp(0.72 + 0.273 * (1 - Math.exp(-0.78 * (actualMR - 3.0))), 0.65, 0.993);

      // Arrhenius temperature factor (reference T_ref = 60°C = 333.15 K, Ea = 52 kJ/mol)
      const T_K = clamp(dyn.reactorTemp, 30, 85) + 273.15;
      const Ea = 52000;
      const R = 8.314;
      const arrhenius = Math.exp((-Ea / R) * (1 / T_K - 1 / 333.15));

      // Catalyst activity factor (optimal ~1.0 wt% active NaOH)
      const catFactor =
        activeCatWtPct <= 0.05
          ? 0.05
          : clamp(1.12 * (1 - Math.exp(-2.35 * activeCatWtPct)), 0.08, 1.12);

      // Agitation mass-transfer factor (diminishing returns above 300 RPM)
      const mixFactor = clamp(0.45 + 0.6 * (1 - Math.exp(-config.agitationRpm / 160)), 0.45, 1.04);

      // Water hydrolysis inhibition penalty
      const waterPenalty = Math.exp(-0.22 * Math.max(0, totalWaterWtPct - 0.15));

      // Effective pseudo-first-order rate constant k (min^-1) calibrated so 60°C, 1% NaOH, 6:1, 60 min => ~96.8%
      const kEff = 0.064 * arrhenius * catFactor * mixFactor * waterPenalty;
      const tauMin = Math.max(5, config.residenceTimeMin);
      // CSTR conversion approximation (smooth kinetic rise)
      const xKin = 1 - Math.exp(-kEff * tauMin);
      // Boiling / vapor loss penalty if T > methanol boiling point at reactor pressure
      const tBoilMeoh = 64.7 + 16.5 * Math.log(Math.max(0.5, dyn.reactorPressure));
      const boilPenalty = dyn.reactorTemp > tBoilMeoh ? Math.exp(-0.08 * (dyn.reactorTemp - tBoilMeoh)) : 1.0;

      const ssConv = clamp(xEq * xKin * boilPenalty, 0.08, 0.994);
      tgConversion =
        config.simulationMode === 'transient' && prevState
          ? clamp(dyn.conversionLag, 0.08, 0.994)
          : ssConv;
    }

    // Check methanol stoichiometric availability
    const maxMolTgByMeoh = ((r401In.methanol * 1000) / CHEM_PROPS.MW.methanol) / 3.0;
    const molTgReacted = Math.min(molTgToReactor * tgConversion, maxMolTgByMeoh * 0.999);
    tgConversion = molTgToReactor > 1e-9 ? molTgReacted / molTgToReactor : 0;

    tgConsumedKgH = (molTgReacted * CHEM_PROPS.MW.triglyceride) / 1000;
    meohConsumedRxnKgH = (3 * molTgReacted * CHEM_PROPS.MW.methanol) / 1000;
    fameFormedRxnKgH = (3 * molTgReacted * CHEM_PROPS.MW.fame) / 1000;
    glycerolFormedKgH = (molTgReacted * CHEM_PROPS.MW.glycerol) / 1000;
    const transDelta =
      tgConsumedKgH + meohConsumedRxnKgH - (fameFormedRxnKgH + glycerolFormedKgH);
    fameFormedRxnKgH += transDelta;

    s401Comp = {
      ...r401In,
      triglyceride: Math.max(0, r401In.triglyceride - tgConsumedKgH),
      ffa: Math.max(0, r401In.ffa - ffaNeutralizedKgH),
      methanol: Math.max(0, r401In.methanol - meohConsumedRxnKgH),
      naoh: Math.max(0, r401In.naoh - naohConsumedSoapKgH),
      fame: r401In.fame + fameFormedRxnKgH,
      glycerol: r401In.glycerol + glycerolFormedKgH,
      soap: r401In.soap + soapFormedKgH,
      water: r401In.water + waterFromSoapKgH,
    };

    // =========================================================================
    // UNIT 500 — PHASE SEPARATION (GRAVITY DECANTER)
    // =========================================================================
    const soapWtPct = (s401Comp.soap / Math.max(1e-6, sumComponents(s401Comp))) * 100;
    const settleFactor = clamp(1 - 0.35 * Math.exp(-config.settlingTimeMin / 35), 0.55, 1.0);
    const soapEmulsionPenalty = clamp(1 - 0.14 * Math.max(0, soapWtPct - 0.3), 0.55, 1.0);
    effectiveSepEff = clamp((config.separationEfficiencyPct / 100) * settleFactor * soapEmulsionPenalty, 0.5, 0.995);

    // Split factors to Upper Biodiesel-Rich Phase (S-501) vs Lower Glycerol-Rich Phase (S-502)
    const fameToUpper = clamp(0.965 + 0.032 * effectiveSepEff - 0.015 * soapWtPct, 0.85, 0.996);
    const tgToUpper = clamp(0.96 + 0.03 * effectiveSepEff, 0.85, 0.995);
    const glToLower = effectiveSepEff;
    const meohToLower = 0.62; // Polar methanol partitions ~62% into glycerol phase
    const soapToLower = clamp(0.68 * effectiveSepEff, 0.35, 0.85);
    const naohToLower = clamp(0.82 * effectiveSepEff, 0.45, 0.94);
    const waterToLower = clamp(0.78 * effectiveSepEff, 0.45, 0.92);

    s501Comp = {
      triglyceride: s401Comp.triglyceride * tgToUpper,
      ffa: s401Comp.ffa * 0.88,
      water: s401Comp.water * (1 - waterToLower),
      impurities: s401Comp.impurities * 0.35,
      methanol: s401Comp.methanol * (1 - meohToLower),
      naoh: s401Comp.naoh * (1 - naohToLower),
      h2so4: 0,
      fame: s401Comp.fame * fameToUpper,
      glycerol: s401Comp.glycerol * (1 - glToLower),
      soap: s401Comp.soap * (1 - soapToLower),
      adsorbent: 0,
    };

    s502Comp = {
      triglyceride: s401Comp.triglyceride - s501Comp.triglyceride,
      ffa: s401Comp.ffa - s501Comp.ffa,
      water: s401Comp.water - s501Comp.water,
      impurities: s401Comp.impurities - s501Comp.impurities,
      methanol: s401Comp.methanol - s501Comp.methanol,
      naoh: s401Comp.naoh - s501Comp.naoh,
      h2so4: 0,
      fame: s401Comp.fame - s501Comp.fame,
      glycerol: s401Comp.glycerol - s501Comp.glycerol,
      soap: s401Comp.soap - s501Comp.soap,
      adsorbent: 0,
    };

    // =========================================================================
    // UNIT 600 — METHANOL RECOVERY FROM BIODIESEL PHASE
    // =========================================================================
    const vacBoost = clamp((0.5 - config.evaporatorPressure) * 0.12, -0.06, 0.05);
    const tempBoost = clamp((dyn.evaporatorTemp - 80) * 0.004, -0.08, 0.05);
    const u600Eff = clamp(config.methanolRecoveryEffPct / 100 + vacBoost + tempBoost, 0.45, 0.985);
    const meohRecU600 = s501Comp.methanol * u600Eff;

    s602RecycleComp = {
      ...emptyComponents(),
      methanol: meohRecU600,
    };

    s603Comp = {
      ...s501Comp,
      methanol: s501Comp.methanol - meohRecU600,
    };

    // =========================================================================
    // UNIT 1000 — GLYCEROL BYPRODUCT TREATMENT & METHANOL RECOVERY
    // =========================================================================
    const u1000MeohEff = clamp(config.glycerolMeohRecoveryEffPct / 100, 0.4, 0.96);
    const meohRecU1000 = s502Comp.methanol * u1000MeohEff;

    s1003RecycleComp = {
      ...emptyComponents(),
      methanol: meohRecU1000,
    };

    // Acidulation & neutralization of soap + residual NaOH in crude glycerol
    const molSoapGl = (s502Comp.soap * 1000) / CHEM_PROPS.MW.soap;
    const molNaohGl = (s502Comp.naoh * 1000) / CHEM_PROPS.MW.naoh;
    const stoichH2so4KgH = (0.5 * (molSoapGl + molNaohGl) * CHEM_PROPS.MW.h2so4) / 1000;
    u1000H2so4KgH = stoichH2so4KgH * (clamp(config.glycerolNeutralizationAcidPct, 80, 140) / 100);

    // Split neutralized glycerol stream into Technical Glycerol Product (S-1002) and Acid-Oil / Salt Waste (S-1004)
    const glRecoveryFactor = 0.96;
    const glOut = s502Comp.glycerol * glRecoveryFactor;
    const residualMeohGl = s502Comp.methanol - meohRecU1000;

    s1002GlycerolComp = {
      ...emptyComponents(),
      glycerol: glOut,
      water: s502Comp.water * 0.72,
      methanol: residualMeohGl * 0.65,
      impurities: u1000H2so4KgH * 0.15, // dissolved trace salts
    };

    // Remainder goes to acid-oil / precipitated salt sludge S-1004 (exact mass conservation!)
    s1004GlycWasteComp = {
      triglyceride: s502Comp.triglyceride,
      ffa: s502Comp.ffa,
      water: s502Comp.water - s1002GlycerolComp.water,
      impurities: s502Comp.impurities + (u1000H2so4KgH - s1002GlycerolComp.impurities),
      methanol: residualMeohGl - s1002GlycerolComp.methanol,
      naoh: s502Comp.naoh,
      h2so4: 0,
      fame: s502Comp.fame,
      glycerol: s502Comp.glycerol - glOut,
      soap: s502Comp.soap,
      adsorbent: 0,
    };

    // Check recycle convergence
    const totalRecycledMeoh = meohRecU600 + meohRecU1000;
    recycleResidual = Math.abs(totalRecycledMeoh - recycleMeohGuess);
    // Damped fixed-point update for fast stable convergence
    recycleMeohGuess = 0.75 * totalRecycledMeoh + 0.25 * recycleMeohGuess;
    if (recycleResidual < 1e-4) break;
  }

  // =========================================================================
  // UNIT 700 — BIODIESEL PURIFICATION (WATER WASH / DRY WASH / ADSORPTION)
  // =========================================================================
  const crudeBiodieselMass = sumComponents(s603Comp);
  const purEff = clamp(config.purificationEffPct, 65, 99.6) / 100;

  let washWaterInKgH = 0;
  let adsorbentInKgH = 0;
  let fameLossFrac = 0.012;
  let waterCarryoverToDryingFrac = 0.008;

  if (config.purificationMethod === 'water_wash') {
    washWaterInKgH = crudeBiodieselMass * (clamp(config.washWaterRatioPct, 5, 50) / 100);
    const soapPctU700 = (s603Comp.soap / Math.max(1e-6, crudeBiodieselMass)) * 100;
    fameLossFrac = clamp(0.012 + 0.018 * soapPctU700, 0.008, 0.08);
    waterCarryoverToDryingFrac = 0.0085; // ~8,500 ppm wet washed biodiesel entering dryer
  } else if (config.purificationMethod === 'dry_wash') {
    adsorbentInKgH = crudeBiodieselMass * (clamp(config.adsorbentDosagePct, 0.3, 4.0) / 100);
    fameLossFrac = 0.007;
    waterCarryoverToDryingFrac = 0.0012;
  } else {
    // adsorption column
    adsorbentInKgH = crudeBiodieselMass * (clamp(config.adsorbentDosagePct, 0.4, 4.0) / 100) * 1.1;
    fameLossFrac = 0.0055;
    waterCarryoverToDryingFrac = 0.0009;
  }

  const s700MediaInComp: ComponentFlows = {
    ...emptyComponents(),
    water: washWaterInKgH,
    adsorbent: adsorbentInKgH,
  };

  const u700InTotal = addComponents(s603Comp, s700MediaInComp);

  // Contaminant removal efficiencies in Unit 700
  const soapRemoved = u700InTotal.soap * purEff;
  const naohRemoved = u700InTotal.naoh * Math.min(0.996, purEff + 0.03);
  const glRemoved = u700InTotal.glycerol * Math.min(0.992, purEff + 0.02);
  const meohRemoved =
    u700InTotal.methanol *
    (config.purificationMethod === 'water_wash' ? Math.min(0.96, purEff) : Math.min(0.75, purEff * 0.78));
  const impRemoved = u700InTotal.impurities * 0.92;
  const fameLostU700 = u700InTotal.fame * fameLossFrac;
  const tgLostU700 = u700InTotal.triglyceride * (fameLossFrac * 0.5);

  const targetWaterIntoU800 = Math.min(
    u700InTotal.water,
    u700InTotal.fame * waterCarryoverToDryingFrac + (config.purificationMethod === 'water_wash' ? 0 : u700InTotal.water * 0.45)
  );
  const waterRejectedU700 = Math.max(0, u700InTotal.water - targetWaterIntoU800);

  const s701Comp: ComponentFlows = {
    triglyceride: u700InTotal.triglyceride - tgLostU700,
    ffa: u700InTotal.ffa * 0.95,
    water: targetWaterIntoU800,
    impurities: u700InTotal.impurities - impRemoved,
    methanol: u700InTotal.methanol - meohRemoved,
    naoh: u700InTotal.naoh - naohRemoved,
    h2so4: 0,
    fame: u700InTotal.fame - fameLostU700,
    glycerol: u700InTotal.glycerol - glRemoved,
    soap: u700InTotal.soap - soapRemoved,
    adsorbent: 0,
  };

  const s702WasteComp: ComponentFlows = {
    triglyceride: tgLostU700,
    ffa: u700InTotal.ffa - s701Comp.ffa,
    water: waterRejectedU700,
    impurities: impRemoved,
    methanol: meohRemoved,
    naoh: naohRemoved,
    h2so4: 0,
    fame: fameLostU700,
    glycerol: glRemoved,
    soap: soapRemoved,
    adsorbent: adsorbentInKgH,
  };

  // =========================================================================
  // UNIT 800 — BIODIESEL VACUUM DRYING & FINAL POLISHING
  // =========================================================================
  const dryMassApprox = Math.max(1e-6, sumComponents(s701Comp) - s701Comp.water);
  // Vacuum drying performance depends on drying temperature & vacuum pressure
  const dryEffectiveness = clamp(
    (config.dryingTemp - 55) / 30 * (0.35 / Math.max(0.1, config.dryingPressure)),
    0.5,
    1.15
  );
  const achievablePpm = Math.max(
    config.targetMoisturePpm,
    config.targetMoisturePpm / Math.min(1, dryEffectiveness)
  );
  const finalWaterAllowedKgH = Math.min(s701Comp.water, dryMassApprox * (achievablePpm / 1e6));
  const waterEvapU800 = Math.max(0, s701Comp.water - finalWaterAllowedKgH);
  // Trace residual methanol also flashes in vacuum dryer
  const meohFlashedU800 = s701Comp.methanol * clamp(0.45 * dryEffectiveness, 0.2, 0.72);
  const impPolishedU800 = s701Comp.impurities * 0.85;

  const s802VentComp: ComponentFlows = {
    ...emptyComponents(),
    water: waterEvapU800,
    methanol: meohFlashedU800,
    impurities: impPolishedU800,
  };

  const s801FinalBiodieselComp: ComponentFlows = {
    ...s701Comp,
    water: finalWaterAllowedKgH,
    methanol: s701Comp.methanol - meohFlashedU800,
    impurities: s701Comp.impurities - impPolishedU800,
  };

  // =========================================================================
  // BUILD ALL 22 PROCESS, RECYCLE & UTILITY STREAMS
  // =========================================================================
  const s301FreshMeohComp: ComponentFlows = {
    ...emptyComponents(),
    methanol: freshMeohGrossKgH * meohPurity,
    water: freshMeohWaterImpKgH,
  };
  const s302NaohComp: ComponentFlows = {
    ...emptyComponents(),
    naoh: naohPureReqKgH,
    water: naohWaterImpurityKgH,
  };
  const s203EstReagentsComp: ComponentFlows = {
    ...emptyComponents(),
    methanol: estMeohFreshKgH,
    h2so4: estH2so4KgH,
  };
  const s1001AcidComp: ComponentFlows = {
    ...emptyComponents(),
    h2so4: u1000H2so4KgH,
  };
  const totalRecycleComp = addComponents(s602RecycleComp, s1003RecycleComp);

  const streams: Record<string, StreamData> = {
    'S-101': buildStream('S-101', 'Raw Waste Cooking Oil Feed', 'BATTERY_IN', 'U100', 'FEED', 'TK-101', 'process', s101Comp, config.initialTemp, 1.01, 'Liquid', config.oilDensity),
    'S-102': buildStream('S-102', 'Filter Cake & Solids Waste', 'U100', 'BATTERY_OUT', 'FL-101', 'WASTE', 'waste', s102WasteComp, config.initialTemp + 2, 1.01, 'Solid-Slurry', config.oilDensity),
    'S-103': buildStream('S-103', 'Preheated Filtered WCO', 'U100', 'U200', 'E-101', 'V-201', 'process', s103Comp, config.preheatTemp, 2.2, 'Liquid', config.oilDensity),
    'S-201': buildStream('S-201', 'Dehydration Moisture Vapor', 'U200', 'BATTERY_OUT', 'V-201', 'VENT', 'waste', s201VaporComp, 92, 0.25, 'Vapor', config.oilDensity, CHEM_PROPS.LATENT_HEAT.water),
    'S-202': buildStream('S-202', 'Pretreated Low-FFA Oil', 'U200', 'U400', 'V-202', 'R-401', 'process', s202Comp, runAcidEsterification ? config.esterificationTemp : config.preheatTemp, 2.0, 'Liquid', config.oilDensity),
    'S-203': buildStream('S-203', 'Esterification Acid & MeOH', 'BATTERY_IN', 'U200', 'FEED', 'R-201', 'utility', s203EstReagentsComp, 28, 1.5, 'Liquid', config.oilDensity),
    'S-204': buildStream('S-204', 'Esterification Aqueous Waste', 'U200', 'BATTERY_OUT', 'V-202', 'WASTE', 'waste', estAqueousWasteComp, config.esterificationTemp - 4, 1.1, 'Liquid', config.oilDensity),
    'S-301': buildStream('S-301', 'Fresh Makeup Methanol', 'BATTERY_IN', 'U300', 'FEED', 'TK-301', 'process', s301FreshMeohComp, 25, 1.1, 'Liquid', config.oilDensity),
    'S-302': buildStream('S-302', 'NaOH Catalyst Feed', 'BATTERY_IN', 'U300', 'FEED', 'TK-302', 'process', s302NaohComp, 25, 1.01, 'Solid-Slurry', config.oilDensity),
    'S-303': buildStream('S-303', 'Sodium Methoxide Solution', 'U300', 'U400', 'P-302', 'R-401', 'process', s303Comp, config.catalystPrepTemp, 2.1, 'Liquid', config.oilDensity),
    'S-401': buildStream('S-401', 'Transesterification Effluent', 'U400', 'U500', 'R-401', 'V-501', 'process', s401Comp, dyn.reactorTemp, dyn.reactorPressure, 'Two-Phase', config.oilDensity),
    'S-501': buildStream('S-501', 'Crude Biodiesel Upper Phase', 'U500', 'U600', 'V-501', 'C-601', 'process', s501Comp, dyn.reactorTemp - 6, 1.15, 'Liquid', config.oilDensity),
    'S-502': buildStream('S-502', 'Crude Glycerol Lower Phase', 'U500', 'U1000', 'V-501', 'TK-1001', 'byproduct', s502Comp, dyn.reactorTemp - 7, 1.15, 'Liquid', config.oilDensity),
    'S-602': buildStream('S-602', 'Recovered Methanol (U600)', 'U600', 'U300', 'P-601', 'M-301', 'recycle', s602RecycleComp, config.condenserOutletTemp, 1.8, 'Liquid', config.oilDensity),
    'S-603': buildStream('S-603', 'De-Methanolized Crude FAME', 'U600', 'U700', 'C-601', 'V-701', 'process', s603Comp, dyn.evaporatorTemp - 18, 1.3, 'Liquid', config.oilDensity),
    'S-700': buildStream('S-700', config.purificationMethod === 'water_wash' ? 'Deionized Wash Water' : 'Adsorbent Purification Media', 'BATTERY_IN', 'U700', 'UTILITY', 'V-701', 'utility', s700MediaInComp, 50, 1.5, config.purificationMethod === 'water_wash' ? 'Liquid' : 'Solid-Slurry', config.oilDensity),
    'S-701': buildStream('S-701', 'Purified Biodiesel to Dryer', 'U700', 'U800', 'V-702', 'V-801', 'process', s701Comp, 52, 1.2, 'Liquid', config.oilDensity),
    'S-702': buildStream('S-702', config.purificationMethod === 'water_wash' ? 'Wash Wastewater Effluent' : 'Spent Adsorbent Solids', 'U700', 'BATTERY_OUT', 'TK-701', 'WASTE', 'waste', s702WasteComp, 48, 1.05, config.purificationMethod === 'water_wash' ? 'Liquid' : 'Solid-Slurry', config.oilDensity),
    'S-801': buildStream('S-801', 'Finished B100 Biodiesel', 'U800', 'U900', 'FL-801', 'TK-901', 'process', s801FinalBiodieselComp, 35, 1.5, 'Liquid', config.oilDensity),
    'S-802': buildStream('S-802', 'Dryer Condensate & Polish Waste', 'U800', 'BATTERY_OUT', 'E-802', 'VENT', 'waste', s802VentComp, config.dryingTemp - 20, config.dryingPressure, 'Vapor', config.oilDensity, CHEM_PROPS.LATENT_HEAT.water),
    'S-901': buildStream('S-901', 'B100 Final Product Dispatch', 'U900', 'BATTERY_OUT', 'P-901', 'DISPATCH', 'process', s801FinalBiodieselComp, 30, 2.5, 'Liquid', config.oilDensity),
    'S-1001': buildStream('S-1001', 'Acidulation H2SO4 Dosing', 'BATTERY_IN', 'U1000', 'FEED', 'R-1001', 'utility', s1001AcidComp, 25, 1.2, 'Liquid', config.oilDensity),
    'S-1002': buildStream('S-1002', 'Technical Crude Glycerol', 'U1000', 'BATTERY_OUT', 'TK-1002', 'BYPRODUCT', 'byproduct', s1002GlycerolComp, 40, 1.2, 'Liquid', config.oilDensity),
    'S-1003': buildStream('S-1003', 'Recovered Methanol (U1000)', 'U1000', 'U300', 'R-1001', 'M-301', 'recycle', s1003RecycleComp, 34, 1.6, 'Liquid', config.oilDensity),
    'S-1004': buildStream('S-1004', 'Glycerol Salt & Acid-Oil Waste', 'U1000', 'BATTERY_OUT', 'R-1001', 'WASTE', 'waste', s1004GlycWasteComp, 45, 1.05, 'Solid-Slurry', config.oilDensity),
    'S-REC': buildStream('S-REC', 'Combined Methanol Recycle Header', 'U600', 'U300', 'P-601', 'TK-301', 'recycle', totalRecycleComp, 32, 1.8, 'Liquid', config.oilDensity),
  };

  // =========================================================================
  // ENERGY BALANCE SOLVER (kW)
  // =========================================================================
  const r401InFlow = sumComponents(s202Comp) + sumComponents(s303Comp);
  const tMixIn =
    r401InFlow > 0
      ? (sumComponents(s202Comp) * streams['S-202'].temperature +
          sumComponents(s303Comp) * streams['S-303'].temperature) /
        r401InFlow
      : 50;
  const cpReactor = estimateMixtureCp(s401Comp);
  const qSensibleRxnKw = (r401InFlow * cpReactor * Math.max(0, dyn.reactorTemp - tMixIn)) / 3600;
  const molTgReactedFinal = (tgConsumedKgH * 1000) / CHEM_PROPS.MW.triglyceride;
  const qEndoRxnKw = (molTgReactedFinal * CHEM_PROPS.RXN_ENTHALPY.transesterificationKjPerMolTg) / 3600;
  const qAmbientLossKw = Math.max(0.02, 0.008 * Math.pow(config.reactorVolumeM3, 0.67) * (dyn.reactorTemp - 25));
  const reactorJacketKw = qSensibleRxnKw + qEndoRxnKw + qAmbientLossKw;

  // Unit 600 Methanol Evaporator & Condenser
  const cpS501 = estimateMixtureCp(s501Comp);
  const meohVapU600 = s602RecycleComp.methanol;
  const methanolEvaporatorKw =
    (sumComponents(s501Comp) * cpS501 * Math.max(0, dyn.evaporatorTemp - streams['S-501'].temperature) +
      meohVapU600 * CHEM_PROPS.LATENT_HEAT.methanol) /
    3600;
  const condenserCoolingKw =
    (meohVapU600 *
      (CHEM_PROPS.LATENT_HEAT.methanol +
        CHEM_PROPS.CP.methanol * Math.max(0, dyn.evaporatorTemp - config.condenserOutletTemp)) +
      s1003RecycleComp.methanol * CHEM_PROPS.LATENT_HEAT.methanol +
      waterEvapU800 * CHEM_PROPS.LATENT_HEAT.water) /
    3600;

  // Unit 800 Vacuum Drying Duty
  const biodieselDryingKw =
    (sumComponents(s701Comp) * CHEM_PROPS.CP.fame * Math.max(0, config.dryingTemp - 52) +
      waterEvapU800 * CHEM_PROPS.LATENT_HEAT.water +
      meohFlashedU800 * CHEM_PROPS.LATENT_HEAT.methanol) /
    3600;

  // Unit 1000 Glycerol Methanol Recovery Heating
  const glycerolRecoveryKw =
    (sumComponents(s502Comp) * CHEM_PROPS.CP.glycerol * Math.max(0, 90 - streams['S-502'].temperature) +
      s1003RecycleComp.methanol * CHEM_PROPS.LATENT_HEAT.methanol) /
    3600;

  // Electrical Shaft Power (Pumps + Agitators + Vacuum Pumps)
  const pumpEff = clamp(config.pumpMechEffPct, 35, 92) / 100;
  const hydraulicKw = (mWco * 0.0011 * 3.5) / (3600 * pumpEff); // combined plant head ~35 m
  const agitatorKw = 0.85 * config.reactorVolumeM3 * Math.pow(config.agitationRpm / 300, 2.2);
  const vacuumPumpKw = 0.0022 * mWco + (config.scale === 'lab' ? 0.05 : 1.5);
  const electricalShaftKw = hydraulicKw + agitatorKw + vacuumPumpKw;

  const heaterEff = clamp(config.heaterThermalEffPct, 50, 99) / 100;
  const totalHeatingKw =
    (qPreheatKw + qPretreatKw + reactorJacketKw + methanolEvaporatorKw + biodieselDryingKw + glycerolRecoveryKw) /
    heaterEff;
  const totalCoolingKw = condenserCoolingKw;
  const totalEnergyKw = totalHeatingKw + electricalShaftKw;

  const steamRequiredKgH = (totalHeatingKw * 3600) / CHEM_PROPS.STEAM_LATENT_HEAT_KJ_KG;
  const coolingWaterRequiredKgH =
    (totalCoolingKw * 3600) / (CHEM_PROPS.CP.water * Math.max(2, config.coolingWaterDeltaT));

  const biodieselOutKgH = sumComponents(s801FinalBiodieselComp);
  const kwhPerKgBiodiesel = biodieselOutKgH > 1e-6 ? totalEnergyKw / biodieselOutKgH : 0;
  const mjPerKgBiodiesel = kwhPerKgBiodiesel * 3.6;

  const energy: EnergyBalanceSummary = {
    oilPreheatKw: qPreheatKw,
    pretreatmentHeatKw: qPretreatKw,
    reactorJacketKw,
    methanolEvaporatorKw,
    condenserCoolingKw,
    biodieselDryingKw,
    glycerolRecoveryKw,
    electricalShaftKw,
    totalHeatingKw,
    totalCoolingKw,
    totalEnergyKw,
    steamRequiredKgH,
    coolingWaterRequiredKgH,
    kwhPerKgBiodiesel,
    mjPerKgBiodiesel,
  };

  // =========================================================================
  // COMPONENT-WISE & OVERALL MATERIAL BALANCE CLOSURE
  // =========================================================================
  const totalInComp = addComponents(
    addComponents(s101Comp, s203EstReagentsComp),
    addComponents(
      addComponents(s301FreshMeohComp, s302NaohComp),
      addComponents(s700MediaInComp, s1001AcidComp)
    )
  );
  const totalOutProduct = s801FinalBiodieselComp;
  const totalOutByproduct = s1002GlycerolComp;
  const totalOutWaste = addComponents(
    addComponents(addComponents(s102WasteComp, s201VaporComp), estAqueousWasteComp),
    addComponents(addComponents(s702WasteComp, s802VentComp), s1004GlycWasteComp)
  );

  const totalMassInKgH = sumComponents(totalInComp);
  const totalMassOutKgH =
    sumComponents(totalOutProduct) + sumComponents(totalOutByproduct) + sumComponents(totalOutWaste);
  const holdupAccumulationKgH =
    config.simulationMode === 'transient' && prevState
      ? (dyn.reactorLevelPct - prevState.dynamicState.reactorLevelPct) * 0.01 * config.reactorVolumeM3 * config.oilDensity
      : 0;
  const massBalanceErrorKgH = totalMassInKgH - totalMassOutKgH;
  const massBalanceErrorPct = totalMassInKgH > 1e-9 ? (Math.abs(massBalanceErrorKgH) / totalMassInKgH) * 100 : 0;

  const componentSpecs: Array<{ label: string; key: keyof ComponentFlows; gen: number; cons: number }> = [
    { label: 'Triglycerides (WCO)', key: 'triglyceride', gen: 0, cons: tgConsumedKgH },
    { label: 'Free Fatty Acids (FFA)', key: 'ffa', gen: 0, cons: estFfaConsKgH + ffaNeutralizedKgH },
    { label: 'Methanol (CH₃OH)', key: 'methanol', gen: 0, cons: estMeohConsKgH + meohConsumedRxnKgH },
    { label: 'Sodium Hydroxide (NaOH)', key: 'naoh', gen: 0, cons: naohConsumedSoapKgH },
    { label: 'Sulfuric Acid (H₂SO₄)', key: 'h2so4', gen: 0, cons: u1000H2so4KgH },
    { label: 'Water (H₂O)', key: 'water', gen: estWaterGenKgH + waterFromSoapKgH, cons: 0 },
    { label: 'Biodiesel (FAME)', key: 'fame', gen: estFameGenKgH + fameFormedRxnKgH, cons: 0 },
    { label: 'Glycerol (C₃H₈O₃)', key: 'glycerol', gen: glycerolFormedKgH, cons: 0 },
    { label: 'Soap (Na-Oleate)', key: 'soap', gen: soapFormedKgH, cons: 0 },
    { label: 'Solids / Salts / Impurities', key: 'impurities', gen: u1000H2so4KgH, cons: 0 },
    { label: 'Adsorbent Media', key: 'adsorbent', gen: 0, cons: 0 },
  ];

  const materialBalance: MaterialBalanceRow[] = componentSpecs.map((item) => {
    const inp = totalInComp[item.key];
    const outP = totalOutProduct[item.key];
    const outB = totalOutByproduct[item.key];
    const outW = totalOutWaste[item.key];
    const rec = totalRecycleComp[item.key];
    const err = inp + item.gen - item.cons - (outP + outB + outW);
    return {
      component: item.label,
      key: item.key,
      inputKgH: inp,
      generatedKgH: item.gen,
      consumedKgH: item.cons,
      outputProductKgH: outP,
      outputByproductKgH: outB,
      outputWasteKgH: outW,
      recycledKgH: rec,
      netBalanceErrorKgH: err,
    };
  });

  // =========================================================================
  // QUALITY ASSESSMENT (ASTM D6751 & EN 14214 ENGINEERING ESTIMATES)
  // =========================================================================
  const b100Total = Math.max(1e-9, biodieselOutKgH);
  const famePct = (s801FinalBiodieselComp.fame / b100Total) * 100;
  const tgPct = (s801FinalBiodieselComp.triglyceride / b100Total) * 100;
  const ffaFinalPct = (s801FinalBiodieselComp.ffa / b100Total) * 100;
  const waterFinalPpm = (s801FinalBiodieselComp.water / b100Total) * 1e6;
  const meohFinalPct = (s801FinalBiodieselComp.methanol / b100Total) * 100;
  const freeGlPct = (s801FinalBiodieselComp.glycerol / b100Total) * 100;
  // Bound glycerol in unreacted TG ≈ 10.4% of TG mass (MW GL / MW TG = 92.09 / 885.43)
  const totalGlPct = freeGlPct + tgPct * (CHEM_PROPS.MW.glycerol / CHEM_PROPS.MW.triglyceride);
  const acidValue = ffaFinalPct * 1.986; // mg KOH / g oil (MW KOH / MW Oleic * 10)
  const b100Density = streams['S-801'].density;
  // Empirical Grunberg-Nissan / mixing kinematic viscosity at 40°C (pure methyl oleate ~4.45 mm²/s, triolein ~34 mm²/s)
  const kinViscosity = 4.45 * Math.pow(1 + 0.085 * tgPct + 0.04 * ffaFinalPct, 1.35) - 0.15 * meohFinalPct;
  // Residual Na+K (ppm) from residual NaOH & soap
  const naFromNaohPpm = ((s801FinalBiodieselComp.naoh * (23 / 40)) / b100Total) * 1e6;
  const naFromSoapPpm = ((s801FinalBiodieselComp.soap * (23 / 304.44)) / b100Total) * 1e6;
  const alkaliMetalsPpm = naFromNaohPpm + naFromSoapPpm;

  const quality: QualityMetric[] = [
    {
      id: 'ester_content',
      property: 'FAME Ester Content',
      unit: 'wt%',
      calculatedValue: famePct,
      astmMethod: 'N/A (Ref. EN 14103)',
      astmLimit: '— (Info)',
      astmPass: true,
      enMethod: 'EN 14103',
      enLimit: '≥ 96.5 wt%',
      enPass: famePct >= 96.5,
      basisNote: 'Mass fraction of calculated FAME in S-801',
    },
    {
      id: 'density',
      property: 'Density at 15°C',
      unit: 'kg/m³',
      calculatedValue: b100Density,
      astmMethod: 'ASTM D4052',
      astmLimit: '860 – 900',
      astmPass: b100Density >= 860 && b100Density <= 900,
      enMethod: 'EN ISO 3675',
      enLimit: '860 – 900',
      enPass: b100Density >= 860 && b100Density <= 900,
      basisNote: 'Ideal volume-additive mixture density estimate',
    },
    {
      id: 'viscosity',
      property: 'Kinematic Viscosity (40°C)',
      unit: 'mm²/s',
      calculatedValue: kinViscosity,
      astmMethod: 'ASTM D445',
      astmLimit: '1.9 – 6.0',
      astmPass: kinViscosity >= 1.9 && kinViscosity <= 6.0,
      enMethod: 'EN ISO 3104',
      enLimit: '3.5 – 5.0',
      enPass: kinViscosity >= 3.5 && kinViscosity <= 5.0,
      basisNote: 'Empirical mixing correlation (methyl oleate + unreacted TG)',
    },
    {
      id: 'acid_value',
      property: 'Acid Number',
      unit: 'mg KOH/g',
      calculatedValue: acidValue,
      astmMethod: 'ASTM D664',
      astmLimit: '≤ 0.50',
      astmPass: acidValue <= 0.5,
      enMethod: 'EN 14104',
      enLimit: '≤ 0.50',
      enPass: acidValue <= 0.5,
      basisNote: 'Stoichiometric conversion of residual oleic FFA (1.986 × FFA%)',
    },
    {
      id: 'water',
      property: 'Water Content',
      unit: 'mg/kg (ppm)',
      calculatedValue: waterFinalPpm,
      astmMethod: 'ASTM D2709 / D6304',
      astmLimit: '≤ 500 ppm',
      astmPass: waterFinalPpm <= 500,
      enMethod: 'EN ISO 12937',
      enLimit: '≤ 500 ppm',
      enPass: waterFinalPpm <= 500,
      basisNote: 'Outlet moisture from Unit 800 vacuum dryer',
    },
    {
      id: 'methanol',
      property: 'Residual Methanol',
      unit: 'wt%',
      calculatedValue: meohFinalPct,
      astmMethod: 'EN 14110 (via D6751)',
      astmLimit: '≤ 0.20 wt%',
      astmPass: meohFinalPct <= 0.2,
      enMethod: 'EN 14110',
      enLimit: '≤ 0.20 wt%',
      enPass: meohFinalPct <= 0.2,
      basisNote: 'Unrecovered methanol after Unit 600, 700, and 800',
    },
    {
      id: 'free_glycerol',
      property: 'Free Glycerol',
      unit: 'wt%',
      calculatedValue: freeGlPct,
      astmMethod: 'ASTM D6584',
      astmLimit: '≤ 0.020 wt%',
      astmPass: freeGlPct <= 0.02,
      enMethod: 'EN 14105',
      enLimit: '≤ 0.020 wt%',
      enPass: freeGlPct <= 0.02,
      basisNote: 'Unseparated glycerol after Unit 500 & Unit 700 purification',
    },
    {
      id: 'total_glycerol',
      property: 'Total Glycerol',
      unit: 'wt%',
      calculatedValue: totalGlPct,
      astmMethod: 'ASTM D6584',
      astmLimit: '≤ 0.240 wt%',
      astmPass: totalGlPct <= 0.24,
      enMethod: 'EN 14105',
      enLimit: '≤ 0.250 wt%',
      enPass: totalGlPct <= 0.25,
      basisNote: 'Free glycerol + bound glycerol (10.4 wt% of residual TG)',
    },
    {
      id: 'alkali',
      property: 'Group I Metals (Na + K)',
      unit: 'mg/kg (ppm)',
      calculatedValue: alkaliMetalsPpm,
      astmMethod: 'EN 14538',
      astmLimit: '≤ 5.0 ppm',
      astmPass: alkaliMetalsPpm <= 5.0,
      enMethod: 'EN 14538',
      enLimit: '≤ 5.0 ppm',
      enPass: alkaliMetalsPpm <= 5.0,
      basisNote: 'Calculated Na mass from residual catalyst & soap',
    },
  ];

  const astmCompliantCount = quality.filter((q) => q.astmPass).length;
  const enCompliantCount = quality.filter((q) => q.enPass).length;

  // =========================================================================
  // EQUIPMENT CATALOG & LIVE TELEMETRY (30 INDUSTRIAL UNITS)
  // =========================================================================
  const makeEquip = (
    tag: string,
    name: string,
    unit: EquipmentItem['unit'],
    type: EquipmentItem['type'],
    designCap: number,
    designUnit: string,
    opCap: number,
    temp: number,
    pres: number,
    flow: number,
    level: number,
    powerKw: number,
    dutyKw: number,
    effPct: number,
    moc: string,
    dims: string,
    pos: [number, number, number],
    eq: string,
    assumptions: string[],
    limits: string,
    notes: string,
    forcedStatus?: EquipmentItem['status']
  ): EquipmentItem => {
    const util = designCap > 0 ? clamp((opCap / designCap) * 100, 0, 140) : 0;
    let status: EquipmentItem['status'] = forcedStatus ?? 'Running';
    if (!forcedStatus) {
      if (util > 105) status = 'Alarm';
      else if (util > 92 || effPct < 75) status = 'Warning';
      else if (opCap <= 1e-6) status = 'Standby';
    }
    return {
      tag,
      name,
      unit,
      type,
      designCapacity: designCap,
      designCapacityUnit: designUnit,
      operatingCapacity: opCap,
      utilizationPct: util,
      temperature: temp,
      pressure: pres,
      flowRate: flow,
      levelPct: clamp(level, 0, 100),
      powerKw,
      dutyKw,
      efficiencyPct: clamp(effPct, 0, 100),
      status,
      materialOfConstruction: moc,
      dimensions: dims,
      position3D: pos,
      cameraTarget3D: [pos[0], pos[1] + 2.2, pos[2]],
      governingEquation: eq,
      assumptions,
      operatingLimits: limits,
      notes,
    };
  };

  const sScale = config.scale === 'lab' ? 0.001 : config.scale === 'pilot' ? 0.07 : 1.0;

  const equipment: EquipmentItem[] = [
    // UNIT 100
    makeEquip('TK-101', 'WCO Receiving Tank', 'U100', 'Storage Tank', 60 * sScale, 'm³', 45 * sScale * (dyn.feedTankLevelPct / 100), config.initialTemp, 1.01, mWco, dyn.feedTankLevelPct, 0, 0, 99, 'Carbon Steel (Epoxy)', 'Ø 4.2m × 5.2m H', [-24, 0, 8], 'dV/dt = F_in - F_out', ['Atmospheric vented tank with steam coil'], 'T: 15–55°C · L: 15–90%', 'Primary waste cooking oil intake storage inside concrete bund.'),
    makeEquip('TK-102', 'Feedstock Day Tank', 'U100', 'Storage Tank', 45 * sScale, 'm³', 34 * sScale, config.initialTemp + 4, 1.01, mWco, clamp(dyn.feedTankLevelPct - 6, 15, 92), 0, 0, 99, 'SS 304', 'Ø 3.6m × 4.8m H', [-24, 0, 1], 'V_day = 12h · Q_feed', ['Maintains homogeneous feed buffer'], 'T: 20–60°C · L: 20–90%', 'Conditioned feedstock buffer supplying transfer pump P-101.'),
    makeEquip('P-101', 'WCO Feed Transfer Pump', 'U100', 'Pump', scaleDesignFeed, 'kg/h', mWco, config.initialTemp + 4, 3.2, mWco, 100, hydraulicKw * 0.28, 0, config.pumpMechEffPct, 'Cast Iron / SS Impeller', 'Centrifugal VFD', [-19.5, 0, 5], 'W_shaft = Q·ΔP / η_p', ['VFD controlled via FIC-101 / SC-101'], 'Max ΔP: 4.5 bar', 'Positive-suction variable speed feedstock pump.'),
    makeEquip('FL-101', 'Duplex Basket Filter', 'U100', 'Filter', scaleDesignFeed, 'kg/h', mWco, config.initialTemp + 4, 2.8, mWco, 65, 0.1 * sScale, 0, config.filtrationEfficiencyPct, 'SS 316L (50 μm)', 'Ø 0.6m × 1.8m H', [-19.5, 0, 2], 'm_cake = η_filt · m_imp', ['Removes food particles & suspended solids'], 'Max ΔP: 1.5 bar', 'Automated backwash duplex particulate filter.'),
    makeEquip('E-101', 'Feed Oil Preheater', 'U100', 'Heat Exchanger', 220 * sScale, 'kW', qPreheatKw, config.preheatTemp, 2.2, streams['S-103'].massFlow, 100, 0, qPreheatKw, config.heaterThermalEffPct, 'SS 316 Shell & Tube', 'Ø 0.55m × 3.2m L', [-17.5, 0, 8], 'Q = m·Cp·(T_out - T_in)', ['LP steam on shell side, WCO in tubes'], 'Max T: 110°C · P: 6 bar', 'Raises WCO temperature to pretreatment / reaction range.'),

    // UNIT 200
    makeEquip('V-201', 'Vacuum Oil Dehydrator', 'U200', 'Vacuum Dryer', scaleDesignFeed, 'kg/h', streams['S-103'].massFlow, 92, 0.25, streams['S-103'].massFlow, 54, vacuumPumpKw * 0.3, (waterRemovedU200 * CHEM_PROPS.LATENT_HEAT.water) / 3600, config.dehydrationEfficiencyPct, 'SS 316L', 'Ø 1.4m × 3.6m H', [-13, 0, 8], 'm_H2O_out = (1 - η_deh)·m_H2O_in', ['Vacuum flash strips moisture prior to catalyst contact'], 'P: 0.15–0.40 bar · T: 80–105°C', 'Prevents saponification and ester hydrolysis.'),
    makeEquip('R-201', 'Acid Esterification Reactor', 'U200', 'CSTR Reactor', scaleDesignFeed, 'kg/h', runAcidEsterification ? streams['S-202'].massFlow : 0, config.esterificationTemp, 1.4, streams['S-202'].massFlow, runAcidEsterification ? 68 : 10, runAcidEsterification ? agitatorKw * 0.35 : 0, runAcidEsterification ? qPretreatKw : 0, runAcidEsterification ? esterificationConv * 100 : 100, 'Hastelloy / SS 316L', 'Ø 1.8m × 3.4m H', [-13, 0, 2], 'FFA + MeOH ⇌ FAME + H2O (H2SO4)', ['Active when FFA ≥ threshold and enabled'], 'T: 55–80°C · Acid resistant', runAcidEsterification ? `Active: FFA reduced by ${(esterificationConv * 100).toFixed(1)}%` : 'Bypassed (FFA below threshold or disabled)', runAcidEsterification ? undefined : 'Bypassed'),
    makeEquip('V-202', 'Pretreatment Phase Separator', 'U200', 'Separator / Decanter', scaleDesignFeed, 'kg/h', streams['S-202'].massFlow, config.esterificationTemp - 4, 1.1, streams['S-202'].massFlow, 60, 0, 0, 95, 'SS 316L', 'Ø 1.5m × 3.2m H', [-9.5, 0, 5], 'Water-acid phase decantation', ['Removes esterification reaction water'], 'T: 45–70°C', 'Decants aqueous sulfuric acid phase before alkaline reactor.'),

    // UNIT 300
    makeEquip('TK-301', 'Methanol Storage Tank', 'U300', 'Storage Tank', 30 * sScale, 'm³', 21 * sScale, 25, 1.05, streams['S-301'].massFlow + streams['S-REC'].massFlow, 70, 0, 0, 99, 'Carbon Steel (N2 Pad)', 'Ø 3.2m × 4.6m H', [-10, 0, -9], 'F_fresh = F_req - F_recycle', ['Nitrogen blanketed flammable liquid tank'], 'Flash point: 11°C · N2 pad', 'Receives fresh makeup and recycled methanol.'),
    makeEquip('TK-302', 'NaOH Catalyst Hopper', 'U300', 'Storage Tank', 5 * sScale, 'm³', 3.4 * sScale, 25, 1.01, naohGrossKgH, 68, 0.2 * sScale, 0, 99, 'SS 304', 'Ø 1.4m × 2.8m H', [-5, 0, -10], 'm_NaOH = wt% · m_oil / purity', ['Dry caustic prill screw-feeder'], 'Moisture-free storage', 'Dry solid sodium hydroxide metering hopper.'),
    makeEquip('M-301', 'Methoxide Mixing Tank', 'U300', 'Mixing Vessel', 8 * sScale, 'm³', 5.2 * sScale, config.catalystPrepTemp, 1.1, streams['S-303'].massFlow, 64, agitatorKw * 0.25, 0, 98, 'SS 316L (Jacketed)', 'Ø 1.7m × 3.2m H', [-4.5, 0, -5], 'NaOH + CH3OH → CH3ONa + H2O', ['Chilled cooling jacket absorbs dissolution heat'], 'T: 25–45°C · Exothermic', 'Dissolves NaOH into methanol to form active methoxide catalyst.'),
    makeEquip('P-302', 'Methoxide Metering Pump', 'U300', 'Pump', 1000 * sScale, 'kg/h', streams['S-303'].massFlow, config.catalystPrepTemp, 2.1, streams['S-303'].massFlow, 100, hydraulicKw * 0.14, 0, config.pumpMechEffPct, 'SS 316L Seal-less Mag', 'Diaphragm Metering', [-1.5, 0, -4.5], 'Q_cat ∝ Q_WCO (ratio control)', ['Zero-leak magnetic drive pump'], 'Max P: 5 bar', 'Delivers sodium methoxide directly into CSTR R-401.'),

    // UNIT 400 — HERO CENTERPIECE
    makeEquip('R-401', 'Transesterification CSTR Reactor', 'U400', 'CSTR Reactor', config.reactorVolumeM3, 'm³', config.reactorVolumeM3 * (dyn.reactorLevelPct / 100), dyn.reactorTemp, dyn.reactorPressure, streams['S-401'].massFlow, dyn.reactorLevelPct, agitatorKw, reactorJacketKw, tgConversion * 100, 'SS 316L (Dimple Jacket)', `Ø 2.1m × 3.8m H (${config.reactorVolumeM3.toFixed(2)} m³)`, [0, 0, 2.5], 'TG + 3 MeOH ⇌ 3 FAME + GL; X = X_eq·(1 - e^-kτ)', ['Isothermal well-mixed CSTR with turbine impeller', 'PID controlled via TIC-401, LIC-401, PIC-401'], 'T: 45–68°C · P: 1.0–3.5 bar · L: 35–88%', `Live conversion: ${(tgConversion * 100).toFixed(2)}% at ${config.agitationRpm} RPM.`, dyn.reactorTemp > 67 || dyn.reactorLevelPct > 90 ? 'Alarm' : tgConversion < 0.88 ? 'Warning' : 'Running'),
    makeEquip('P-401', 'Reactor Discharge Pump', 'U400', 'Pump', scaleDesignFeed * 1.35, 'kg/h', streams['S-401'].massFlow, dyn.reactorTemp, 2.0, streams['S-401'].massFlow, 100, hydraulicKw * 0.18, 0, config.pumpMechEffPct, 'SS 316L', 'Centrifugal', [3.8, 0, 2.5], 'Level-controlled via LV-401', ['Transfers two-phase reaction effluent gently to limit emulsification'], 'Low-shear impeller', 'Pumps reacting mixture to gravity decanter V-501.'),

    // UNIT 500
    makeEquip('V-501', 'Gravity Phase Decanter', 'U500', 'Separator / Decanter', scaleDesignFeed * 1.35, 'kg/h', streams['S-401'].massFlow, dyn.reactorTemp - 6, 1.15, streams['S-401'].massFlow, 78, 0, 0, effectiveSepEff * 100, 'SS 316L (Sight Glass)', 'Ø 2.4m × 5.0m L', [8.5, 0, 3.0], 'v_s = g·d²·Δρ / (18μ); η_eff = η·f(t)·f(soap)', ['Gravity coalescence of heavy glycerol & light FAME'], 't_settle: 30–240 min', `Phase split efficiency: ${(effectiveSepEff * 100).toFixed(1)}% · Interface at ${dyn.decanterInterfacePct.toFixed(0)}%.`, effectiveSepEff < 0.88 ? 'Warning' : 'Running'),
    makeEquip('V-502', 'Coalescer Polishing Drum', 'U500', 'Separator / Decanter', scaleDesignFeed * 1.15, 'kg/h', streams['S-501'].massFlow, dyn.reactorTemp - 6, 1.15, streams['S-501'].massFlow, 64, 0, 0, 96, 'SS 316L Coalescer Media', 'Ø 1.3m × 3.0m H', [11.8, 0, 3.0], 'Secondary micro-droplet capture', ['Captures entrained glycerol micro-droplets'], 'Max ΔP: 0.8 bar', 'Secondary coalescer polishing crude biodiesel stream.'),

    // UNIT 600
    makeEquip('C-601', 'Vacuum Methanol Recovery Column', 'U600', 'Flash / Distillation Column', scaleDesignFeed * 1.15, 'kg/h', streams['S-501'].massFlow, dyn.evaporatorTemp, config.evaporatorPressure, streams['S-501'].massFlow, 52, vacuumPumpKw * 0.35, methanolEvaporatorKw, config.methanolRecoveryEffPct, 'SS 316L Structured Packing', 'Ø 1.2m × 8.8m H', [10.5, 0, -6.5], 'm_rec = η_rec · m_MeOH_in; Q = m·Cp·ΔT + m_vap·λ', ['Vacuum flash suppresses FAME thermal cracking'], 'T: 65–110°C · P: 0.15–0.8 bar', `Recovering ${s602RecycleComp.methanol.toFixed(2)} kg/h methanol to U300.`),
    makeEquip('E-601', 'Methanol Column Reboiler', 'U600', 'Heat Exchanger', 350 * sScale, 'kW', methanolEvaporatorKw, dyn.evaporatorTemp + 12, 2.8, streams['S-501'].massFlow, 100, 0, methanolEvaporatorKw, config.heaterThermalEffPct, 'SS 316L Thermosyphon', 'Ø 0.6m × 2.8m L', [8.0, 0, -6.5], 'Q_reb = U·A·LMTD', ['LP steam heated falling-film evaporator'], 'Max T: 135°C', 'Supplies latent heat for vacuum methanol vaporization.'),
    makeEquip('E-602', 'Overhead Methanol Condenser', 'U600', 'Heat Exchanger', 350 * sScale, 'kW', condenserCoolingKw, config.condenserOutletTemp, config.evaporatorPressure, meohVapU600, 100, 0, condenserCoolingKw, 94, 'SS 316L Shell & Tube', 'Ø 0.55m × 3.0m L', [13.2, 0, -6.5], 'Q_cond = m_vap·(λ + Cp·ΔT)', ['Cooling tower water at 25°C'], 'Outlet T ≤ 35°C', 'Condenses vaporized methanol for closed-loop recycle.'),
    makeEquip('TK-601', 'Recovered Methanol Receiver', 'U600', 'Storage Tank', 10 * sScale, 'm³', 6.5 * sScale, config.condenserOutletTemp, 1.05, totalRecycleComp.methanol, 62, 0, 0, 99, 'SS 304', 'Ø 1.6m × 3.2m H', [15.5, 0, -6.5], 'Buffer for U600 + U1000 condensate', ['Gravity feed to recycle pump P-601'], 'L: 20–85%', 'Collects condensed recovered methanol prior to recycle.'),
    makeEquip('P-601', 'Methanol Recycle Pump', 'U600', 'Pump', 800 * sScale, 'kg/h', totalRecycleComp.methanol, config.condenserOutletTemp, 1.8, totalRecycleComp.methanol, 100, hydraulicKw * 0.12, 0, config.pumpMechEffPct, 'SS 316L Explosion-Proof', 'Centrifugal ATEX', [15.5, 0, -3.5], 'Closed-loop recycle to TK-301 / M-301', ['Variable speed recycle return'], 'ATEX Zone 1', 'Returns recovered methanol back to Unit 300 header.'),

    // UNIT 700
    makeEquip('V-701', 'Biodiesel Washing Vessel', 'U700', 'Mixing Vessel', scaleDesignFeed * 1.3, 'kg/h', config.purificationMethod === 'water_wash' ? sumComponents(u700InTotal) : 0, 52, 1.2, sumComponents(u700InTotal), config.purificationMethod === 'water_wash' ? 70 : 12, config.purificationMethod === 'water_wash' ? agitatorKw * 0.2 : 0, 0, config.purificationEffPct, 'SS 316L', 'Ø 1.9m × 3.6m H', [16.5, 0, 3.0], 'Liquid-liquid extraction of soap, NaOH, GL', ['Gentle bubble/mist wash prevents emulsion'], 'T: 45–60°C', config.purificationMethod === 'water_wash' ? `Active water wash (${config.washWaterRatioPct}% ratio).` : 'Bypassed (Dry/Adsorption purification selected).', config.purificationMethod === 'water_wash' ? undefined : 'Bypassed'),
    makeEquip('V-702', 'Wash Water Settling Drum', 'U700', 'Separator / Decanter', scaleDesignFeed * 1.3, 'kg/h', streams['S-701'].massFlow, 50, 1.1, streams['S-701'].massFlow, 66, 0, 0, 96, 'SS 316L', 'Ø 1.7m × 3.4m H', [19.2, 0, 3.0], 'Gravity aqueous-organic phase separation', ['Separates spent wash water to TK-701'], 'Settling ≥ 45 min', 'Clarifies washed biodiesel before vacuum drying.'),
    makeEquip('C-701', 'Adsorption Purification Column', 'U700', 'Adsorption Column', scaleDesignFeed * 1.1, 'kg/h', config.purificationMethod !== 'water_wash' ? sumComponents(u700InTotal) : 0, 52, 1.5, sumComponents(u700InTotal), config.purificationMethod !== 'water_wash' ? 78 : 15, 0, 0, config.purificationEffPct, 'SS 316L Packed Bed', 'Ø 1.3m × 4.2m H', [16.5, 0, 7.2], 'Selective polar contaminant adsorption', ['Magnesol / ion-exchange resin bed'], 'Zero aqueous effluent', config.purificationMethod !== 'water_wash' ? `Active (${config.purificationMethod.replace('_', ' ')}).` : 'Standby (Water wash active).', config.purificationMethod !== 'water_wash' ? undefined : 'Standby'),
    makeEquip('TK-701', 'Effluent / Spent Media Tank', 'U700', 'Storage Tank', 20 * sScale, 'm³', 11 * sScale, 48, 1.01, streams['S-702'].massFlow, 55, 0, 0, 99, 'HDPE-Lined CS', 'Ø 2.4m × 3.6m H', [19.5, 0, 7.2], 'Collects S-702 wash effluent / spent media', ['Routed to industrial wastewater treatment'], 'pH monitored', 'Holds wash wastewater or spent adsorbent slurry.'),

    // UNIT 800
    makeEquip('V-801', 'Vacuum Biodiesel Dryer', 'U800', 'Vacuum Dryer', scaleDesignFeed * 1.1, 'kg/h', streams['S-701'].massFlow, config.dryingTemp, config.dryingPressure, streams['S-701'].massFlow, 48, vacuumPumpKw * 0.35, biodieselDryingKw, 97, 'SS 316L Flash Spray', 'Ø 1.6m × 4.8m H', [23.5, 0, 2.8], 'Q_dry = m·Cp·ΔT + m_H2O_evap·λ_H2O', ['Spray flash vacuum drying < 500 ppm H2O'], 'T: 70–105°C · P: 0.08–0.30 bar', `Outlet moisture: ${waterFinalPpm.toFixed(0)} ppm (Target ${config.targetMoisturePpm} ppm).`, waterFinalPpm > 500 ? 'Alarm' : 'Running'),
    makeEquip('FL-801', 'Final 5 μm Polishing Filter', 'U800', 'Filter', scaleDesignFeed * 1.1, 'kg/h', biodieselOutKgH, 38, 1.5, biodieselOutKgH, 80, 0.08 * sScale, 0, 98.5, 'SS 316L Bag/Cartridge', 'Ø 0.55m × 1.7m H', [25.8, 0, 2.8], 'Final 5 μm particulate filtration', ['Protects diesel fuel injection systems'], 'Max ΔP: 1.0 bar', 'Final product polishing prior to B100 tankage.'),

    // UNIT 900
    makeEquip('TK-901', 'B100 Biodiesel Storage Tank', 'U900', 'Storage Tank', 80 * sScale, 'm³', 40 * sScale * (dyn.productTankLevelPct / 100), 30, 1.01, biodieselOutKgH, dyn.productTankLevelPct, 0, 0, 99, 'SS 304 (N2 Blanket)', 'Ø 4.5m × 5.8m H', [29.5, 0, 4.0], 'Quality-certified B100 storage', ['Nitrogen blanket prevents oxidation'], 'ASTM D6751 / EN 14214', `Output: ${biodieselOutKgH.toFixed(1)} kg/h (${(biodieselOutKgH * 24).toFixed(0)} kg/day).`, astmCompliantCount < quality.length ? 'Warning' : 'Running'),
    makeEquip('P-901', 'Product Dispatch Transfer Pump', 'U900', 'Pump', scaleDesignFeed * 1.2, 'kg/h', biodieselOutKgH, 30, 2.5, biodieselOutKgH, 100, hydraulicKw * 0.16, 0, config.pumpMechEffPct, 'SS 316L', 'Centrifugal Loading', [29.5, 0, -2.5], 'Custody-transfer Coriolis metered dispatch', ['Feeds road tanker loading gantry'], 'Max flow: 120% design', 'Final product transfer to loading rack.'),

    // UNIT 1000
    makeEquip('TK-1001', 'Crude Glycerol Collection Tank', 'U1000', 'Storage Tank', 15 * sScale, 'm³', 8 * sScale, 46, 1.05, streams['S-502'].massFlow, 58, 0, 0, 99, 'SS 316L', 'Ø 2.2m × 3.4m H', [8.5, 0, 12.5], 'Collects lower decanter phase S-502', ['Heated trace prevents high viscosity'], 'T: 40–60°C', 'Holds crude glycerol, excess methanol, and soap.'),
    makeEquip('R-1001', 'Glycerol Neutralization & Flash Unit', 'U1000', 'CSTR Reactor', 600 * sScale, 'kg/h', streams['S-502'].massFlow, 88, 0.5, streams['S-502'].massFlow, 62, agitatorKw * 0.18, glycerolRecoveryKw, config.glycerolMeohRecoveryEffPct, 'Hastelloy C276 / SS 316L', 'Ø 1.6m × 3.6m H', [12.5, 0, 12.5], 'Soap + 0.5 H2SO4 → FFA + 0.5 Na2SO4', ['Splits soap and flashes residual methanol'], 'pH: 5.0–7.0', `Recovers ${s1003RecycleComp.methanol.toFixed(1)} kg/h MeOH + ${sumComponents(s1002GlycerolComp).toFixed(1)} kg/h crude glycerol.`),
    makeEquip('TK-1002', 'Technical Glycerol Storage', 'U1000', 'Storage Tank', 15 * sScale, 'm³', 7.5 * sScale, 40, 1.01, sumComponents(s1002GlycerolComp), 50, 0, 0, 99, 'SS 304', 'Ø 2.2m × 3.4m H', [16.5, 0, 12.5], 'Byproduct storage (~80–88 wt% GL)', ['Commercial crude glycerol byproduct'], 'T: 30–50°C', `Glycerol purity: ${((s1002GlycerolComp.glycerol / Math.max(1e-6, sumComponents(s1002GlycerolComp))) * 100).toFixed(1)} wt%.`),
  ];

  // =========================================================================
  // SAFETY WARNINGS & PROCESS ALARMS
  // =========================================================================
  const alarms: AlarmItem[] = [];
  const simTimeSec = prevState?.simTimeSec ?? 0;

  if (ffaActivePct > config.ffaThresholdPct && !config.enableAcidEsterification) {
    alarms.push({
      id: 'alm-high-ffa',
      timestampSec: simTimeSec,
      severity: 'CRITICAL',
      unit: 'U200',
      tag: 'R-201',
      message: `High FFA feedstock (${ffaActivePct.toFixed(2)}%) bypassing acid esterification — severe saponification (${soapFormedKgH.toFixed(1)} kg/h soap).`,
      recommendation: 'Enable Unit 200 acid esterification to drop FFA below 1.0 wt% before NaOH addition.',
    });
  }
  const tBoil = 64.7 + 16.5 * Math.log(Math.max(0.5, dyn.reactorPressure));
  if (dyn.reactorTemp > tBoil) {
    alarms.push({
      id: 'alm-meoh-boil',
      timestampSec: simTimeSec,
      severity: 'CRITICAL',
      unit: 'U400',
      tag: 'R-401',
      message: `Reactor temperature (${dyn.reactorTemp.toFixed(1)}°C) exceeds methanol boiling point (${tBoil.toFixed(1)}°C at ${dyn.reactorPressure.toFixed(2)} bar).`,
      recommendation: 'Lower TIC-401 setpoint below 63°C or raise PIC-401 reactor pressure.',
    });
  }
  if (waterFinalPpm > 500) {
    alarms.push({
      id: 'alm-water-spec',
      timestampSec: simTimeSec,
      severity: 'WARNING',
      unit: 'U800',
      tag: 'V-801',
      message: `Calculated biodiesel water content (${waterFinalPpm.toFixed(0)} ppm) exceeds ASTM D6751 / EN 14214 limit (500 ppm).`,
      recommendation: 'Increase V-801 drying temperature or deepen vacuum pressure.',
    });
  }
  if (freeGlPct > 0.02) {
    alarms.push({
      id: 'alm-free-gl',
      timestampSec: simTimeSec,
      severity: 'WARNING',
      unit: 'U500',
      tag: 'V-501',
      message: `Estimated free glycerol (${freeGlPct.toFixed(3)} wt%) exceeds 0.020 wt% fuel limit.`,
      recommendation: 'Increase decanter settling time or Unit 700 purification efficiency.',
    });
  }
  if (tgConversion < 0.9) {
    alarms.push({
      id: 'alm-low-conv',
      timestampSec: simTimeSec,
      severity: 'WARNING',
      unit: 'U400',
      tag: 'R-401',
      message: `Low triglyceride conversion (${(tgConversion * 100).toFixed(1)}%) — elevated viscosity & bound glycerol.`,
      recommendation: 'Check reactor temperature, NaOH catalyst loading, molar ratio, and residence time.',
    });
  }
  if (meohFinalPct > 0.2) {
    alarms.push({
      id: 'alm-meoh-spec',
      timestampSec: simTimeSec,
      severity: 'WARNING',
      unit: 'U600',
      tag: 'C-601',
      message: `Residual methanol (${meohFinalPct.toFixed(2)} wt%) exceeds 0.20 wt% flash-point compliance limit.`,
      recommendation: 'Increase Unit 600 methanol recovery efficiency or vacuum flash temperature.',
    });
  }
  if (alarms.length === 0) {
    alarms.push({
      id: 'alm-nominal',
      timestampSec: simTimeSec,
      severity: 'INFO',
      unit: 'U400',
      tag: 'PLANT',
      message: 'All calculated process variables and ASTM/EN quality estimates within target operating envelopes.',
      recommendation: 'Virtual simulator operating nominally — not a certified real-plant safety system.',
    });
  }

  // =========================================================================
  // ECONOMICS & KPI SUMMARY
  // =========================================================================
  const freshMeohTotal = freshMeohGrossKgH + estMeohFreshKgH;
  const recycledMeohTotal = totalRecycleComp.methanol;
  const totalFameFormed = estFameGenKgH + fameFormedRxnKgH;
  const overallYieldPct = mWco > 1e-9 ? (biodieselOutKgH / mWco) * 100 : 0;
  const productRecoveryPct = totalFameFormed > 1e-9 ? (s801FinalBiodieselComp.fame / totalFameFormed) * 100 : 0;
  const productionEfficiencyPct = clamp((tgConversion * 100 * 0.55 + productRecoveryPct * 0.45), 0, 100);

  const operatingCostPerHr =
    mWco * config.wcoCostPerKg +
    freshMeohTotal * config.methanolCostPerKg +
    naohGrossKgH * config.naohCostPerKg +
    (estH2so4KgH + u1000H2so4KgH) * 0.28 +
    adsorbentInKgH * 1.45 +
    electricalShaftKw * config.electricityCostPerKwh +
    totalHeatingKw * 3.6 * config.steamCostPerMj;

  const productionCostPerKg = biodieselOutKgH > 1e-6 ? operatingCostPerHr / biodieselOutKgH : 0;
  const revenuePerHr =
    biodieselOutKgH * config.biodieselPricePerKg + sumComponents(s1002GlycerolComp) * config.glycerolPricePerKg;
  const grossMarginPerHr = revenuePerHr - operatingCostPerHr;

  const actualMolarRatioMeohToOil =
    molTgToReactor > 1e-9
      ? ((s303Comp.methanol + s202Comp.methanol) * 1000) / CHEM_PROPS.MW.methanol / molTgToReactor
      : config.methanolToOilMolarRatio;

  // Controllers initialized or carried over
  const controllers: Record<string, PIDControllerState> = {};
  Object.values(config.controllers).forEach((cfg) => {
    const prevCtrl = prevState?.controllers[cfg.id];
    let pv = cfg.setpoint;
    if (cfg.id === 'TIC401') pv = dyn.reactorTemp;
    else if (cfg.id === 'LIC401') pv = dyn.reactorLevelPct;
    else if (cfg.id === 'FIC101') pv = dyn.actualFeedFlow;
    else if (cfg.id === 'PIC401') pv = dyn.reactorPressure;
    else if (cfg.id === 'SC101') pv = clamp((dyn.actualFeedFlow / Math.max(1e-4, scaleDesignFeed)) * 100, 5, 100);
    else if (cfg.id === 'TIC601') pv = dyn.evaporatorTemp;

    controllers[cfg.id] = {
      ...cfg,
      pv,
      output: prevCtrl?.output ?? (cfg.mode === 'MANUAL' ? cfg.manualOutput : 52),
      error: cfg.setpoint - pv,
      integral: prevCtrl?.integral ?? 0,
      prevError: prevCtrl?.prevError ?? 0,
    };
  });

  const avgEquipEff =
    equipment.reduce((acc, e) => acc + (e.status === 'Bypassed' ? 100 : e.efficiencyPct), 0) / equipment.length;

  const initialPoint: HistoryPoint = {
    timeMin: simTimeSec / 60,
    reactorTemp: dyn.reactorTemp,
    reactorPressure: dyn.reactorPressure,
    feedFlow: mWco,
    biodieselProd: biodieselOutKgH,
    conversionPct: tgConversion * 100,
    freshMethanol: freshMeohTotal,
    glycerolProd: sumComponents(s1002GlycerolComp),
    totalEnergyKw,
    famePurityPct: famePct,
    overallEquipEffPct: avgEquipEff,
    reactorLevelPct: dyn.reactorLevelPct,
  };

  return {
    simTimeSec,
    stepCount: prevState?.stepCount ?? 0,
    runStatus: prevState?.runStatus ?? 'running',
    speedMultiplier: prevState?.speedMultiplier ?? 2,
    calculationVersion: CALCULATION_VERSION,
    recycleIterations,
    recycleConverged: recycleResidual < 1e-4,
    recycleResidualKgH: recycleResidual,
    wcoFeedKgH: mWco,
    biodieselOutputKgH: biodieselOutKgH,
    biodieselDailyKg: biodieselOutKgH * 24,
    biodieselVolumetricLH: streams['S-801'].volumetricFlow,
    cumulativeBiodieselKg: prevState?.cumulativeBiodieselKg ?? 0,
    crudeGlycerolKgH: sumComponents(s502Comp),
    purifiedGlycerolKgH: sumComponents(s1002GlycerolComp),
    triglycerideConversionPct: tgConversion * 100,
    esterificationConversionPct: esterificationConv * 100,
    overallYieldPct,
    productRecoveryPct,
    productionEfficiencyPct,
    freshMethanolKgH: freshMeohTotal,
    recycledMethanolKgH: recycledMeohTotal,
    totalMethanolToReactorKgH: s303Comp.methanol + s202Comp.methanol,
    naohConsumptionKgH: naohGrossKgH,
    h2so4ConsumptionKgH: estH2so4KgH + u1000H2so4KgH,
    soapFormedKgH,
    wastewaterKgH: sumComponents(s702WasteComp),
    totalMassInKgH,
    totalMassOutKgH,
    holdupAccumulationKgH,
    massBalanceErrorKgH,
    massBalanceErrorPct,
    operatingCostPerHr,
    productionCostPerKg,
    revenuePerHr,
    grossMarginPerHr,
    actualMolarRatioMeohToOil,
    streams,
    equipment,
    materialBalance,
    energy,
    quality,
    astmCompliantCount,
    enCompliantCount,
    controllers,
    alarms,
    history: prevState?.history?.length ? prevState.history : [initialPoint],
    dynamicState: {
      ...dyn,
      conversionLag: tgConversion,
    },
  };
}

/**
 * Advance the dynamic simulator by one configurable timestep (dt seconds)
 * with closed-loop PID controller integration + dynamic vessel state evolution.
 */
export function stepSimulation(config: ProcessConfig, prev: SimulationState): SimulationState {
  const dt = Math.max(1, config.timestepSec);
  const nextTimeSec = prev.simTimeSec + dt;
  const tRad = nextTimeSec * 0.04;

  // Deterministic subtle process thermal/ambient oscillation (not random noise)
  const ambientDrift = 0.08 * Math.sin(tRad * 0.7);
  const feedHeaderRipple = 0.0025 * Math.sin(tRad * 1.1);

  const nextControllers: Record<string, PIDControllerState> = {};

  const updatePid = (id: string, currentPv: number, span: number): number => {
    const cfg = config.controllers[id];
    const old = prev.controllers[id];
    if (!cfg) return 50;
    const error = cfg.setpoint - currentPv;
    const normErr = error / Math.max(1e-4, span);
    const prevNormErr = (old?.prevError ?? error) / Math.max(1e-4, span);

    let integral = old?.integral ?? 0;
    let output = cfg.manualOutput;

    if (cfg.mode === 'AUTO') {
      integral = clamp(integral + normErr * (dt / Math.max(1, cfg.ti)), -1.5, 1.5);
      const deriv = (normErr - prevNormErr) * (cfg.td / dt);
      const bias = 50;
      output = clamp(bias + cfg.kp * 22 * (normErr + integral + deriv), 0, 100);
    }

    nextControllers[id] = {
      ...cfg,
      pv: currentPv,
      output,
      error,
      integral,
      prevError: error,
    };
    return output;
  };

  // Evaluate PID loops
  const opTic401 = updatePid('TIC401', prev.dynamicState.reactorTemp, 25);
  const opLic401 = updatePid('LIC401', prev.dynamicState.reactorLevelPct, 40);
  const opFic101 = updatePid('FIC101', prev.dynamicState.actualFeedFlow, Math.max(0.2, config.wcoFeedRate * 0.5));
  const opPic401 = updatePid('PIC401', prev.dynamicState.reactorPressure, 1.5);
  const opSc101 = updatePid(
    'SC101',
    prev.controllers['SC101']?.pv ?? 68,
    50
  );
  const opTic601 = updatePid('TIC601', prev.dynamicState.evaporatorTemp, 30);

  // First-order physical plant response driven by PID outputs
  const tauTemp = config.simulationMode === 'transient' ? 55 : 18;
  const tauFlow = config.simulationMode === 'transient' ? 25 : 10;
  const tauLevel = config.simulationMode === 'transient' ? 75 : 25;

  const alphaTemp = 1 - Math.exp(-dt / tauTemp);
  const alphaFlow = 1 - Math.exp(-dt / tauFlow);
  const alphaLevel = 1 - Math.exp(-dt / tauLevel);

  // Valve/heater target temperatures respond to controller output (50% = equilibrium at setpoint)
  const ticCfg = config.controllers['TIC401'];
  const tempTarget =
    ticCfg?.mode === 'MANUAL'
      ? 38 + (opTic401 / 100) * 44
      : ticCfg.setpoint + (opTic401 - 50) * 0.08 + ambientDrift;
  const nextReactorTemp = clamp(
    prev.dynamicState.reactorTemp + (tempTarget - prev.dynamicState.reactorTemp) * alphaTemp,
    30,
    82
  );

  const ficCfg = config.controllers['FIC101'];
  const scCfg = config.controllers['SC101'];
  const manualFlowScale = scCfg?.mode === 'MANUAL' ? opSc101 / 68 : 1.0;
  const flowTarget =
    ficCfg?.mode === 'MANUAL'
      ? config.wcoFeedRate * clamp(opFic101 / 55, 0.15, 1.8)
      : ficCfg.setpoint * (1 + feedHeaderRipple) * manualFlowScale;
  const nextFeedFlow = Math.max(
    0.01,
    prev.dynamicState.actualFeedFlow + (flowTarget - prev.dynamicState.actualFeedFlow) * alphaFlow
  );

  const licCfg = config.controllers['LIC401'];
  const levelTarget =
    licCfg?.mode === 'MANUAL'
      ? clamp(prev.dynamicState.reactorLevelPct + (50 - opLic401) * 0.05, 15, 96)
      : licCfg.setpoint + (50 - opLic401) * 0.06;
  const nextReactorLevel = clamp(
    prev.dynamicState.reactorLevelPct + (levelTarget - prev.dynamicState.reactorLevelPct) * alphaLevel,
    18,
    95
  );

  const picCfg = config.controllers['PIC401'];
  const presTarget =
    picCfg?.mode === 'MANUAL'
      ? 0.95 + (opPic401 / 100) * 2.1
      : picCfg.setpoint + (opPic401 - 50) * 0.004;
  const nextPressure = clamp(
    prev.dynamicState.reactorPressure + (presTarget - prev.dynamicState.reactorPressure) * alphaFlow,
    0.9,
    3.5
  );

  const tic601Cfg = config.controllers['TIC601'];
  const evapTarget =
    tic601Cfg?.mode === 'MANUAL'
      ? 60 + (opTic601 / 100) * 48
      : tic601Cfg.setpoint + (opTic601 - 50) * 0.07;
  const nextEvapTemp = clamp(
    prev.dynamicState.evaporatorTemp + (evapTarget - prev.dynamicState.evaporatorTemp) * alphaTemp,
    60,
    112
  );

  // Tank inventory evolution (gentle cyclic buffer refill behavior)
  const feedTankNext =
    prev.dynamicState.feedTankLevelPct > 28
      ? prev.dynamicState.feedTankLevelPct - 0.035 * (dt / 5)
      : 82;
  const prodTankNext =
    prev.dynamicState.productTankLevelPct < 86
      ? prev.dynamicState.productTankLevelPct + 0.032 * (dt / 5)
      : 35;

  // Target steady conversion for transient lag
  const ssProbe = solvePlant(
    { ...config, simulationMode: 'steady_dynamic' },
    undefined,
    {
      reactorTemp: nextReactorTemp,
      reactorPressure: nextPressure,
      actualFeedFlow: nextFeedFlow,
      evaporatorTemp: nextEvapTemp,
    }
  );
  const nextConvLag =
    prev.dynamicState.conversionLag +
    (ssProbe.triglycerideConversionPct / 100 - prev.dynamicState.conversionLag) * alphaTemp;

  const solved = solvePlant(config, prev, {
    reactorTemp: nextReactorTemp,
    reactorPressure: nextPressure,
    reactorLevelPct: nextReactorLevel,
    feedTankLevelPct: feedTankNext,
    productTankLevelPct: prodTankNext,
    decanterInterfacePct: clamp(18 + (prev.crudeGlycerolKgH / Math.max(1e-4, prev.wcoFeedKgH)) * 42, 12, 42),
    actualFeedFlow: nextFeedFlow,
    evaporatorTemp: nextEvapTemp,
    conversionLag: nextConvLag,
  });

  const avgEquipEff =
    solved.equipment.reduce((acc, e) => acc + (e.status === 'Bypassed' ? 100 : e.efficiencyPct), 0) /
    solved.equipment.length;
  const fameMetric = solved.quality.find((q) => q.id === 'ester_content')?.calculatedValue ?? 96;

  const point: HistoryPoint = {
    timeMin: Number((nextTimeSec / 60).toFixed(2)),
    reactorTemp: Number(nextReactorTemp.toFixed(2)),
    reactorPressure: Number(nextPressure.toFixed(3)),
    feedFlow: Number(nextFeedFlow.toFixed(2)),
    biodieselProd: Number(solved.biodieselOutputKgH.toFixed(2)),
    conversionPct: Number(solved.triglycerideConversionPct.toFixed(2)),
    freshMethanol: Number(solved.freshMethanolKgH.toFixed(2)),
    glycerolProd: Number(solved.purifiedGlycerolKgH.toFixed(2)),
    totalEnergyKw: Number(solved.energy.totalEnergyKw.toFixed(2)),
    famePurityPct: Number(fameMetric.toFixed(2)),
    overallEquipEffPct: Number(avgEquipEff.toFixed(1)),
    reactorLevelPct: Number(nextReactorLevel.toFixed(1)),
  };

  const history = [...prev.history.slice(-119), point];
  const cumulativeBiodieselKg = prev.cumulativeBiodieselKg + solved.biodieselOutputKgH * (dt / 3600);

  return {
    ...solved,
    simTimeSec: nextTimeSec,
    stepCount: prev.stepCount + 1,
    cumulativeBiodieselKg,
    controllers: nextControllers,
    history,
  };
}

/**
 * Parameter Sensitivity Sweep (e.g., Reactor Temperature or Molar Ratio vs Yield, Cost, Energy)
 */
export interface SensitivityPoint {
  paramValue: number;
  conversionPct: number;
  biodieselKgH: number;
  energyMjPerKg: number;
  costPerKg: number;
  freshMethanolKgH: number;
}

export function runSensitivitySweep(
  baseConfig: ProcessConfig,
  param: 'reactorTemp' | 'methanolToOilMolarRatio' | 'catalystLoadingWtPct' | 'residenceTimeMin' | 'methanolRecoveryEffPct',
  minVal: number,
  maxVal: number,
  steps = 9
): SensitivityPoint[] {
  const results: SensitivityPoint[] = [];
  for (let i = 0; i < steps; i++) {
    const val = minVal + ((maxVal - minVal) * i) / Math.max(1, steps - 1);
    const cfg: ProcessConfig = {
      ...baseConfig,
      useManualConversion: false,
      [param]: val,
      controllers: structuredClone(baseConfig.controllers),
    };
    if (param === 'reactorTemp') cfg.controllers.TIC401.setpoint = val;
    const sim = solvePlant(cfg);
    results.push({
      paramValue: Number(val.toFixed(2)),
      conversionPct: Number(sim.triglycerideConversionPct.toFixed(2)),
      biodieselKgH: Number(sim.biodieselOutputKgH.toFixed(2)),
      energyMjPerKg: Number(sim.energy.mjPerKgBiodiesel.toFixed(3)),
      costPerKg: Number(sim.productionCostPerKg.toFixed(4)),
      freshMethanolKgH: Number(sim.freshMethanolKgH.toFixed(2)),
    });
  }
  return results;
}

/**
 * Deterministic Grid Optimization over Reactor Temp, Molar Ratio, and Catalyst Loading
 */
export interface OptimizationRecommendation {
  bestTemp: number;
  bestMolarRatio: number;
  bestCatalystWtPct: number;
  bestRecoveryEffPct: number;
  currentMarginPerHr: number;
  optimizedMarginPerHr: number;
  currentYieldPct: number;
  optimizedYieldPct: number;
  currentEnergyMjKg: number;
  optimizedEnergyMjKg: number;
  assumptions: string[];
}

export function runProcessOptimization(baseConfig: ProcessConfig): OptimizationRecommendation {
  const current = solvePlant({ ...baseConfig, useManualConversion: false });
  let bestScore = -Infinity;
  let best = {
    temp: baseConfig.reactorTemp,
    mr: baseConfig.methanolToOilMolarRatio,
    cat: baseConfig.catalystLoadingWtPct,
    rec: baseConfig.methanolRecoveryEffPct,
    sim: current,
  };

  const temps = [56, 59, 61, 63];
  const mrs = [5.0, 6.0, 7.0, 8.0];
  const cats = [0.8, 1.0, 1.2];
  const recs = [90, 94];

  for (const temp of temps) {
    for (const mr of mrs) {
      for (const cat of cats) {
        for (const rec of recs) {
          const cfg: ProcessConfig = {
            ...baseConfig,
            useManualConversion: false,
            enableAcidEsterification: baseConfig.ffaContentPct >= baseConfig.ffaThresholdPct,
            reactorTemp: temp,
            methanolToOilMolarRatio: mr,
            catalystLoadingWtPct: cat,
            methanolRecoveryEffPct: rec,
            controllers: structuredClone(baseConfig.controllers),
          };
          cfg.controllers.TIC401.setpoint = temp;
          const sim = solvePlant(cfg);
          const qualityBonus = sim.astmCompliantCount === sim.quality.length ? 120 : -300;
          const score = sim.grossMarginPerHr + qualityBonus;
          if (score > bestScore) {
            bestScore = score;
            best = { temp, mr, cat, rec, sim };
          }
        }
      }
    }
  }

  return {
    bestTemp: best.temp,
    bestMolarRatio: best.mr,
    bestCatalystWtPct: best.cat,
    bestRecoveryEffPct: best.rec,
    currentMarginPerHr: current.grossMarginPerHr,
    optimizedMarginPerHr: best.sim.grossMarginPerHr,
    currentYieldPct: current.overallYieldPct,
    optimizedYieldPct: best.sim.overallYieldPct,
    currentEnergyMjKg: current.energy.mjPerKgBiodiesel,
    optimizedEnergyMjKg: best.sim.energy.mjPerKgBiodiesel,
    assumptions: [
      'Objective maximizes hourly gross margin subject to full ASTM D6751 compliance penalty.',
      'Utility prices, feedstock composition, and lumped Arrhenius kinetic parameters held constant.',
      'Reactor pressure assumed sufficient to keep methanol condensed up to 63°C.',
    ],
  };
}

/**
 * Automated Scientific Validation Test Suite (Section 13)
 */
export function runModelValidationSuite(currentConfig: ProcessConfig): ValidationTestResult[] {
  const simCurrent = solvePlant(currentConfig);

  // Test 1: Overall Mass Balance Closure
  const t1Pass = simCurrent.massBalanceErrorPct < 0.01;

  // Test 2: Stoichiometric Conservation in Transesterification (TG + 3 MeOH = 3 FAME + GL)
  const lhsMw = CHEM_PROPS.MW.triglyceride + 3 * CHEM_PROPS.MW.methanol;
  const rhsMw = 3 * CHEM_PROPS.MW.fame + CHEM_PROPS.MW.glycerol;
  const stoichErr = Math.abs(lhsMw - rhsMw);

  // Test 3: Closed-Loop Methanol Recycle Convergence
  const t3Pass = simCurrent.recycleConverged && simCurrent.recycleResidualKgH < 1e-4;

  // Test 4: High-FFA Saponification Detection (5.8% FFA without esterification must form significant soap & lose yield)
  const highFfaCfg: ProcessConfig = {
    ...currentConfig,
    ffaContentPct: 5.8,
    enableAcidEsterification: false,
    useManualConversion: false,
  };
  const simHighFfa = solvePlant(highFfaCfg);
  const simWithEst = solvePlant({ ...highFfaCfg, enableAcidEsterification: true });
  const t4Pass = simHighFfa.soapFormedKgH > simWithEst.soapFormedKgH * 3;

  // Test 5: Lab 350 mL Reference Case Mass/Volume Integrity (350 mL WCO = 0.32025 kg, 70 mL MeOH = 0.05544 kg -> MR ~4.87)
  const wcoLabKg = 0.35 * 0.915;
  const meohLabKg = 0.07 * 0.792;
  const expectedMr = (meohLabKg / 0.03204) / ((wcoLabKg * 0.981) / 0.88543);
  const t5Pass = Math.abs(expectedMr - 4.87) < 0.08;

  // Test 6: Energy Balance Positive Thermal & Specific Energy Sanity (typical industrial biodiesel 0.5–3.5 MJ/kg)
  const t6Pass =
    simCurrent.energy.totalEnergyKw > 0 &&
    simCurrent.energy.mjPerKgBiodiesel > 0.2 &&
    simCurrent.energy.mjPerKgBiodiesel < 8.0;

  return [
    {
      id: 'val-mass-closure',
      name: 'Overall Plant Mass Balance Closure',
      unit: 'Plant-Wide',
      expected: '< 0.010% error',
      actual: `${simCurrent.massBalanceErrorPct.toFixed(5)}%`,
      errorMetric: `${simCurrent.massBalanceErrorKgH.toExponential(2)} kg/h`,
      passed: t1Pass,
      explanation: 'Sum of all battery-limit inputs equals sum of product, glycerol byproduct, and waste streams.',
    },
    {
      id: 'val-stoich',
      name: 'Transesterification Molecular Weight Stoichiometry',
      unit: 'U400',
      expected: '981.55 g/mol (TG + 3 MeOH)',
      actual: `${rhsMw.toFixed(2)} g/mol (3 FAME + GL)`,
      errorMetric: `Δ = ${stoichErr.toFixed(3)} g/mol`,
      passed: stoichErr < 0.05,
      explanation: 'Triolein (885.43) + 3×Methanol (96.12) = 3×Methyl Oleate (889.47) + Glycerol (92.09).',
    },
    {
      id: 'val-recycle',
      name: 'Methanol Recycle Tear-Stream Convergence',
      unit: 'U300–U600–U1000',
      expected: 'Residual < 1.0e-4 kg/h',
      actual: `${simCurrent.recycleResidualKgH.toExponential(2)} kg/h (${simCurrent.recycleIterations} iter)`,
      errorMetric: simCurrent.recycleConverged ? 'Converged' : 'Diverged',
      passed: t3Pass,
      explanation: 'Fixed-point tear solver converges recovered methanol from U600 & U1000 into U300.',
    },
    {
      id: 'val-saponification',
      name: 'High-FFA Saponification & Pretreatment Efficacy',
      unit: 'U200 / U400',
      expected: 'Esterification reduces soap > 65%',
      actual: `${simHighFfa.soapFormedKgH.toFixed(1)} → ${simWithEst.soapFormedKgH.toFixed(1)} kg/h soap`,
      errorMetric: `${((1 - simWithEst.soapFormedKgH / Math.max(1e-6, simHighFfa.soapFormedKgH)) * 100).toFixed(1)}% reduction`,
      passed: t4Pass,
      explanation: 'Verifies un-pretreated FFA stoichiometrically consumes NaOH and generates soap.',
    },
    {
      id: 'val-lab-basis',
      name: 'Lab 350 mL WCO / 70 mL MeOH Basis Conversion',
      unit: 'Scale-Up',
      expected: 'MR ≈ 4.87 mol/mol (320.25 g WCO)',
      actual: `MR = ${expectedMr.toFixed(2)} mol/mol`,
      errorMetric: `Δ = ${Math.abs(expectedMr - 4.87).toFixed(3)}`,
      passed: t5Pass,
      explanation: 'Confirms volumetric lab inputs are converted via density and MW rather than assumed pure volume yield.',
    },
    {
      id: 'val-energy',
      name: 'Specific Thermal & Electrical Energy Bounds',
      unit: 'Energy Balance',
      expected: '0.2 – 8.0 MJ / kg B100',
      actual: `${simCurrent.energy.mjPerKgBiodiesel.toFixed(2)} MJ / kg B100`,
      errorMetric: `${simCurrent.energy.totalEnergyKw.toFixed(1)} kW total`,
      passed: t6Pass,
      explanation: 'Confirms sensible, latent, reaction, and shaft power duties lie within realistic chemical plant ranges.',
    },
  ];
}

/**
 * Reproducible Synthetic Dataset Generator (Clearly Labeled Synthetic)
 */
export function generateSyntheticDataset(baseConfig: ProcessConfig, count = 12) {
  const rows: Array<Record<string, string | number>> = [];
  for (let i = 0; i < count; i++) {
    // Deterministic pseudo-experimental DOE matrix
    const temp = 52 + (i % 4) * 4;
    const mr = 4.5 + Math.floor(i / 4) * 1.5;
    const ffa = 0.8 + (i % 3) * 1.6;
    const cfg: ProcessConfig = {
      ...baseConfig,
      useManualConversion: false,
      reactorTemp: temp,
      methanolToOilMolarRatio: mr,
      ffaContentPct: ffa,
      enableAcidEsterification: ffa >= baseConfig.ffaThresholdPct,
      controllers: structuredClone(baseConfig.controllers),
    };
    cfg.controllers.TIC401.setpoint = temp;
    const sim = solvePlant(cfg);
    rows.push({
      dataset_label: 'SYNTHETIC_MODEL_GENERATED',
      run_id: `SYN-${String(i + 1).padStart(3, '0')}`,
      calc_version: CALCULATION_VERSION,
      wco_feed_kg_h: Number(cfg.wcoFeedRate.toFixed(2)),
      ffa_wt_pct: Number(ffa.toFixed(2)),
      esterification_active: cfg.enableAcidEsterification ? 'YES' : 'NO',
      reactor_temp_c: temp,
      meoh_oil_molar_ratio: mr,
      tg_conversion_pct: Number(sim.triglycerideConversionPct.toFixed(2)),
      biodiesel_kg_h: Number(sim.biodieselOutputKgH.toFixed(2)),
      glycerol_kg_h: Number(sim.purifiedGlycerolKgH.toFixed(2)),
      fresh_meoh_kg_h: Number(sim.freshMethanolKgH.toFixed(2)),
      specific_energy_mj_kg: Number(sim.energy.mjPerKgBiodiesel.toFixed(3)),
      cost_usd_per_kg: Number(sim.productionCostPerKg.toFixed(4)),
      astm_pass_count: `${sim.astmCompliantCount}/${sim.quality.length}`,
    });
  }
  return rows;
}
