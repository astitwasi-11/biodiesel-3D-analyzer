import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Box,
  ArrowRight,
  Database,
} from 'lucide-react';
import { UNIT_DOCS } from '../simulation/constants';
import {
  generateSyntheticDataset,
  runModelValidationSuite,
} from '../simulation/engine';
import {
  NavPageId,
  ProcessConfig,
  ProcessUnitCode,
  ScenarioDefinition,
  SimulationState,
  UnitSystem,
} from '../simulation/types';

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface OverviewProps {
  simState: SimulationState;
  config: ProcessConfig;
  activeScenarioName: string;
  onNavigate: (page: NavPageId) => void;
  onFocusUnit3D: (unit: ProcessUnitCode) => void;
  onLoadLabReference: () => void;
  onLoadIndustrialBaseline: () => void;
}

export const PlantOverviewView: React.FC<OverviewProps> = ({
  simState,
  config,
  activeScenarioName,
  onNavigate,
  onFocusUnit3D,
  onLoadLabReference,
  onLoadIndustrialBaseline,
}) => {
  const unitList: ProcessUnitCode[] = [
    'U100',
    'U200',
    'U300',
    'U400',
    'U500',
    'U600',
    'U700',
    'U800',
    'U900',
    'U1000',
  ];

  const fmtFlow = (v: number) => (v < 10 ? v.toFixed(3) : v.toFixed(1));

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-6">
      {/* Header Hero Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E7EB] pb-4">
        <div>
          <p className="text-xs font-mono font-semibold text-[#2563EB]">
            Active Case: {activeScenarioName} · Scale: {config.scale}
          </p>
          <h1 className="text-2xl font-semibold text-[#172033] mt-1">
            Industrial Biodiesel Manufacturing Plant Overview
          </h1>
          <p className="text-xs text-[#64748B] mt-1 max-w-2xl">
            Complete 10-unit Waste Cooking Oil (WCO) to B100 FAME digital twin with closed-loop methanol recycle, dynamic PID control, and ASTM D6751 / EN 14214 quality modeling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('plant3d')}
            className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-md hover:bg-[#1D4ED8] flex items-center gap-1.5 whitespace-nowrap shadow-xs"
          >
            <Box className="w-4 h-4" />
            Open 3D Plant Explorer
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pfd')}
            className="px-3.5 py-2 text-xs font-medium bg-white border border-[#E5E7EB] text-[#172033] rounded-md hover:border-[#2563EB] hover:text-[#2563EB] whitespace-nowrap"
          >
            Open PFD
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {[
          { label: 'WCO Feed Rate', val: fmtFlow(simState.wcoFeedKgH), unit: 'kg/h', tone: 'text-[#172033]' },
          { label: 'B100 Output', val: fmtFlow(simState.biodieselOutputKgH), unit: 'kg/h', tone: 'text-[#16A34A]' },
          { label: 'Glycerol Output', val: fmtFlow(simState.purifiedGlycerolKgH), unit: 'kg/h', tone: 'text-[#7C3AED]' },
          { label: 'TG Conversion', val: simState.triglycerideConversionPct.toFixed(2), unit: '%', tone: 'text-[#2563EB]' },
          { label: 'Overall Yield', val: simState.overallYieldPct.toFixed(2), unit: '%', tone: 'text-[#16A34A]' },
          { label: 'FAME Recovery', val: simState.productRecoveryPct.toFixed(2), unit: '%', tone: 'text-[#0891B2]' },
          { label: 'Energy Intensity', val: simState.energy.mjPerKgBiodiesel.toFixed(2), unit: 'MJ/kg', tone: 'text-[#D97706]' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#E5E7EB] rounded-lg p-3.5 shadow-xs">
            <div className="text-[11px] text-[#64748B] truncate">{kpi.label}</div>
            <div className={`text-xl font-mono font-semibold tabular-nums mt-1 ${kpi.tone}`}>
              {kpi.val}
              <span className="text-[11px] text-[#64748B] font-normal ml-1">{kpi.unit}</span>
            </div>
          </div>
        ))}
      </div>

      {/* 10-Unit Process Train + Scale-Up & Alarms */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5">
            <h2 className="text-sm font-semibold text-[#172033]">
              10-Unit Process Train Status (Click to Inspect in 3D)
            </h2>
            <span className="text-xs font-mono text-[#64748B]">
              Closure Err: {simState.massBalanceErrorPct.toFixed(4)}%
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {unitList.map((u) => {
              const doc = UNIT_DOCS[u];
              const unitEquips = simState.equipment.filter((e) => e.unit === u);
              const hasAlarm = unitEquips.some((e) => e.status === 'Alarm');
              const hasWarn = unitEquips.some((e) => e.status === 'Warning');
              const mainEq = unitEquips[0];
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => onFocusUnit3D(u)}
                  className="text-left bg-[#F7F9FC] border border-[#E5E7EB] hover:border-[#2563EB] hover:bg-white rounded-md p-3 transition-colors group"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold" style={{ color: doc.color }}>
                      {u} · {doc.shortName}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        hasAlarm ? 'text-[#DC2626]' : hasWarn ? 'text-[#D97706]' : 'text-[#16A34A]'
                      }`}
                    >
                      {hasAlarm ? 'Alarm' : hasWarn ? 'Warning' : 'Nominal'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B] mt-1.5">
                    <span>
                      {mainEq ? `${mainEq.temperature.toFixed(1)}°C · ${mainEq.pressure.toFixed(2)} bar` : '—'}
                    </span>
                    <span className="text-[#64748B] group-hover:text-[#2563EB] inline-flex items-center gap-0.5 font-sans font-medium">
                      3D <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          {/* Scale-Up & Lab Reference Comparison Box */}
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-3 shadow-xs">
            <h2 className="text-sm font-semibold text-[#172033]">
              Laboratory Reference Case &amp; Industrial Scale-Up
            </h2>
            <p className="text-xs text-[#64748B] leading-relaxed">
              The bench-scale reference basis uses <span className="font-mono font-medium text-[#172033]">350 mL WCO</span> (0.3203 kg),{' '}
              <span className="font-mono font-medium text-[#172033]">70 mL MeOH</span> (0.0554 kg → molar ratio ~4.87:1), and{' '}
              <span className="font-mono font-medium text-[#172033]">3.5 g NaOH</span> (1.09 wt%), with illustrative ~300 mL crude recovery (explicitly converted via density &amp; molecular weight rather than treated as pure FAME volume).
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onLoadLabReference}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  config.scale === 'lab'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] font-semibold'
                    : 'bg-[#F7F9FC] text-[#172033] border-[#E5E7EB] hover:border-[#2563EB]'
                }`}
              >
                Load 350 mL Lab Reference
              </button>
              <button
                type="button"
                onClick={onLoadIndustrialBaseline}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  config.scale === 'industrial'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] font-semibold'
                    : 'bg-[#F7F9FC] text-[#172033] border-[#E5E7EB] hover:border-[#2563EB]'
                }`}
              >
                Load 2,500 kg/h Industrial Plant
              </button>
            </div>
          </div>

          {/* Active Alarms & Safety Advisory */}
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-2.5 shadow-xs">
            <h2 className="text-sm font-semibold text-[#172033]">
              Process Diagnostics &amp; Safety Advisories
            </h2>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {simState.alarms.map((a) => (
                <div
                  key={a.id}
                  className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span
                      className={
                        a.severity === 'CRITICAL'
                          ? 'text-[#DC2626] font-semibold'
                          : a.severity === 'WARNING'
                            ? 'text-[#D97706] font-semibold'
                            : 'text-[#16A34A] font-semibold'
                      }
                    >
                      {a.severity} · {a.unit} ({a.tag})
                    </span>
                  </div>
                  <p className="text-[#172033] font-medium">{a.message}</p>
                  <p className="text-[11px] text-[#64748B]">{a.recommendation}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ReportsProps {
  simState: SimulationState;
  config: ProcessConfig;
  scenarios: ScenarioDefinition[];
  onImportConfig: (cfg: ProcessConfig) => void;
}

export const ReportsAndValidationView: React.FC<ReportsProps> = ({
  simState,
  config,
  scenarios,
  onImportConfig,
}) => {
  const [subTab, setSubTab] = useState<'report' | 'validation' | 'synthetic'>('report');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const validationResults = useMemo(() => runModelValidationSuite(config), [config]);
  const syntheticRows = useMemo(() => generateSyntheticDataset(config, 12), [config]);

  const exportCsvStreams = () => {
    const header = [
      'Stream_ID',
      'Name',
      'Type',
      'From',
      'To',
      'MassFlow_kg_h',
      'VolFlow_L_h',
      'Temp_C',
      'Press_bar',
      'Phase',
      'Enthalpy_kJ_kg',
      'TG_kg_h',
      'FFA_kg_h',
      'MeOH_kg_h',
      'FAME_kg_h',
      'Glycerol_kg_h',
      'Water_kg_h',
      'Soap_kg_h',
    ];
    const rows = Object.values(simState.streams).map((s) =>
      [
        s.id,
        `"${s.name}"`,
        s.streamType,
        s.fromTag,
        s.toTag,
        s.massFlow.toFixed(4),
        s.volumetricFlow.toFixed(3),
        s.temperature.toFixed(2),
        s.pressure.toFixed(3),
        s.phase,
        s.specificEnthalpy.toFixed(2),
        s.components.triglyceride.toFixed(4),
        s.components.ffa.toFixed(4),
        s.components.methanol.toFixed(4),
        s.components.fame.toFixed(4),
        s.components.glycerol.toFixed(4),
        s.components.water.toFixed(4),
        s.components.soap.toFixed(4),
      ].join(',')
    );
    downloadBlob([header.join(','), ...rows].join('\n'), `bioplant3d_streams_${config.scale}.csv`, 'text/csv');
  };

  const exportExcelWorkbook = () => {
    const streamRows = Object.values(simState.streams)
      .map(
        (s) =>
          `<tr><td>${s.id}</td><td>${s.name}</td><td>${s.massFlow.toFixed(3)}</td><td>${s.temperature.toFixed(1)}</td><td>${s.pressure.toFixed(2)}</td><td>${s.components.fame.toFixed(3)}</td><td>${s.components.methanol.toFixed(3)}</td><td>${s.components.glycerol.toFixed(3)}</td></tr>`
      )
      .join('');
    const mbRows = simState.materialBalance
      .map(
        (m) =>
          `<tr><td>${m.component}</td><td>${m.inputKgH.toFixed(3)}</td><td>${m.outputProductKgH.toFixed(3)}</td><td>${m.outputByproductKgH.toFixed(3)}</td><td>${m.outputWasteKgH.toFixed(3)}</td><td>${m.recycledKgH.toFixed(3)}</td></tr>`
      )
      .join('');
    const html = `<html><head><meta charset="utf-8" /></head><body>
      <h2>BIOPLANT 3D Engineering Report (${simState.calculationVersion})</h2>
      <h3>1. Stream Summary</h3>
      <table border="1"><tr><th>ID</th><th>Name</th><th>Mass (kg/h)</th><th>T (C)</th><th>P (bar)</th><th>FAME</th><th>MeOH</th><th>Glycerol</th></tr>${streamRows}</table>
      <h3>2. Material Balance</h3>
      <table border="1"><tr><th>Component</th><th>Input (kg/h)</th><th>Product</th><th>Byproduct</th><th>Waste</th><th>Recycle</th></tr>${mbRows}</table>
    </body></html>`;
    downloadBlob(html, `bioplant3d_engineering_workbook_${config.scale}.xls`, 'application/vnd.ms-excel');
  };

  const exportJsonDataset = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      calculationVersion: simState.calculationVersion,
      config,
      summary: {
        wcoFeedKgH: simState.wcoFeedKgH,
        biodieselOutputKgH: simState.biodieselOutputKgH,
        tgConversionPct: simState.triglycerideConversionPct,
        overallYieldPct: simState.overallYieldPct,
        massBalanceErrorPct: simState.massBalanceErrorPct,
        energy: simState.energy,
      },
      streams: simState.streams,
      materialBalance: simState.materialBalance,
      quality: simState.quality,
      equipmentCount: simState.equipment.length,
    };
    downloadBlob(JSON.stringify(payload, null, 2), `bioplant3d_dataset_${config.scale}.json`, 'application/json');
  };

  const exportSyntheticCsv = () => {
    const keys = Object.keys(syntheticRows[0] ?? {});
    const csv = [
      keys.join(','),
      ...syntheticRows.map((r) => keys.map((k) => String(r[k])).join(',')),
    ].join('\n');
    downloadBlob(csv, 'bioplant3d_SYNTHETIC_dataset.csv', 'text/csv');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const cfg = parsed.config ?? parsed;
        if (typeof cfg.wcoFeedRate === 'number' && typeof cfg.reactorTemp === 'number') {
          onImportConfig({ ...config, ...cfg });
          setImportMsg(`Imported configuration from ${file.name}.`);
        } else {
          setImportMsg('Invalid JSON format: missing process configuration fields.');
        }
      } catch {
        setImportMsg('Failed to parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3.5 no-print">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">
            Engineering Reports, Exports &amp; Scientific Model Validation
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Traceable 15-section process report · PDF print, CSV, Excel (.xls), JSON import/export, and automated numerical validation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 text-xs font-semibold bg-[#2563EB] text-white rounded-md hover:bg-[#1D4ED8] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={exportCsvStreams}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E5E7EB] text-[#172033] rounded-md hover:border-[#2563EB] hover:text-[#2563EB] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={exportExcelWorkbook}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E5E7EB] text-[#172033] rounded-md hover:border-[#2563EB] hover:text-[#2563EB] flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel (.xls)
          </button>
          <button
            type="button"
            onClick={exportJsonDataset}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E5E7EB] text-[#172033] rounded-md hover:border-[#2563EB] hover:text-[#2563EB] flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E5E7EB] text-[#172033] rounded-md hover:border-[#2563EB] hover:text-[#2563EB] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportJson} className="hidden" />
        </div>
      </div>

      {importMsg && (
        <div className="px-3.5 py-2 text-xs bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] rounded-md no-print">
          {importMsg}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1.5 no-print">
        {(
          [
            { id: 'report', label: '15-Section Engineering Report' },
            { id: 'validation', label: 'Model Validation & Equations' },
            { id: 'synthetic', label: 'Synthetic DOE Dataset' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
              subTab === t.id
                ? 'bg-[#2563EB] text-white border-[#2563EB] font-semibold'
                : 'bg-white border-[#E5E7EB] text-[#64748B] hover:text-[#172033]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'report' && (
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-6 space-y-6 text-xs text-[#475569] shadow-xs">
          <div className="border-b border-[#E5E7EB] pb-4 flex flex-wrap justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#172033]">
                BIOPLANT 3D — Industrial Biodiesel Process Engineering Report
              </h2>
              <p className="text-[#64748B] mt-0.5">
                Calculation Engine: {simState.calculationVersion} · Scale Basis: {config.scale.toUpperCase()}
              </p>
            </div>
            <div className="font-mono text-right text-[#64748B]">
              <div>Sim Time: {(simState.simTimeSec / 60).toFixed(1)} min</div>
              <div>Mass Closure Error: {simState.massBalanceErrorPct.toFixed(5)}%</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#2563EB]">01. Project Description &amp; Plant Configuration</h3>
              <p className="leading-relaxed">
                Continuous waste cooking oil (WCO) biodiesel manufacturing digital twin comprising 10 integrated process units (Units 100–1000): receiving/preheating, vacuum dehydration &amp; optional acid esterification, sodium methoxide preparation, jacketed CSTR transesterification, gravity phase decanting, vacuum methanol recovery with closed-loop recycle, configurable purification ({config.purificationMethod.replace('_', ' ')}), vacuum drying, B100 storage, and glycerol acidulation.
              </p>
            </section>
            <section className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#2563EB]">02. Feedstock &amp; Operating Conditions</h3>
              <ul className="font-mono text-[11px] space-y-1 text-[#172033]">
                <li>WCO Feed: {simState.wcoFeedKgH.toFixed(2)} kg/h · ρ = {config.oilDensity} kg/m³</li>
                <li>Composition: FFA {config.ffaContentPct}% · H2O {config.waterContentPct}% · Impurities {config.impurityPct}%</li>
                <li>Reactor R-401: T = {simState.dynamicState.reactorTemp.toFixed(1)}°C · P = {simState.dynamicState.reactorPressure.toFixed(2)} bar · τ = {config.residenceTimeMin} min</li>
                <li>Chemistry: MeOH:Oil MR = {simState.actualMolarRatioMeohToOil.toFixed(2)}:1 · NaOH = {config.catalystLoadingWtPct} wt%</li>
              </ul>
            </section>
          </div>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[#2563EB]">03. Production, Material &amp; Energy Balance Summary</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono">
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] p-3 rounded-md">
                <div className="text-[#64748B] font-sans">B100 Biodiesel</div>
                <div className="text-[#16A34A] text-base font-semibold">{simState.biodieselOutputKgH.toFixed(2)} kg/h</div>
                <div className="text-[10px] text-[#64748B]">{simState.biodieselDailyKg.toFixed(0)} kg/day</div>
              </div>
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] p-3 rounded-md">
                <div className="text-[#64748B] font-sans">Conversion / Yield</div>
                <div className="text-[#D97706] text-base font-semibold">{simState.triglycerideConversionPct.toFixed(2)}%</div>
                <div className="text-[10px] text-[#64748B]">Yield {simState.overallYieldPct.toFixed(2)}%</div>
              </div>
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] p-3 rounded-md">
                <div className="text-[#64748B] font-sans">Total Energy / Steam</div>
                <div className="text-[#0891B2] text-base font-semibold">{simState.energy.totalEnergyKw.toFixed(1)} kW</div>
                <div className="text-[10px] text-[#64748B]">{simState.energy.mjPerKgBiodiesel.toFixed(2)} MJ/kg B100</div>
              </div>
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] p-3 rounded-md">
                <div className="text-[#64748B] font-sans">Economics &amp; Quality</div>
                <div className="text-[#172033] text-base font-semibold">${simState.productionCostPerKg.toFixed(3)}/kg</div>
                <div className="text-[10px] text-[#64748B]">ASTM {simState.astmCompliantCount}/{simState.quality.length} Pass</div>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[#2563EB]">04. Equipment Register Summary ({simState.equipment.length} Assets)</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 font-mono text-[11px]">
              {simState.equipment.slice(0, 12).map((eq) => (
                <div key={eq.tag} className="bg-[#F7F9FC] border border-[#E5E7EB] p-2.5 rounded-md">
                  <div className="text-[#2563EB] font-semibold">{eq.tag} ({eq.unit})</div>
                  <div className="font-sans text-[#172033] font-medium truncate">{eq.name}</div>
                  <div className="text-[#64748B]">{eq.temperature.toFixed(0)}°C · {eq.status}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-1.5 border-t border-[#E5E7EB] pt-4">
            <h3 className="text-sm font-semibold text-[#2563EB]">05. Engineering Assumptions, Limitations &amp; Safety Notice</h3>
            <ul className="list-disc pl-4 space-y-1 text-[#64748B]">
              <li>Triglycerides and FAME are modeled on a triolein (885.43 g/mol) / methyl oleate (296.49 g/mol) basis; real WCO contains mixed saturated/unsaturated C16–C18 chains affecting cold-flow properties (CFPP/cloud point).</li>
              <li>Transesterification uses a calibrated lumped pseudo-first-order Arrhenius CSTR model rather than 3-step reversible TG/DG/MG ODEs.</li>
              <li>Quality metrics are deterministic model calculations and never replace certified ASTM D6751 / EN 14214 laboratory fuel certification.</li>
              <li>Total registered scenarios in database: {scenarios.length}. This software is a virtual chemical engineering simulation environment, not a certified safety instrumented system (SIS) for physical plant control.</li>
            </ul>
          </section>
        </div>
      )}

      {subTab === 'validation' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
            <h2 className="text-sm font-semibold text-[#172033] mb-3">
              Automated Numerical &amp; Scientific Verification Tests
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[#64748B] bg-[#F7F9FC] border-y border-[#E5E7EB]">
                  <tr>
                    <th className="py-2 px-2.5 font-medium">Verification Test</th>
                    <th className="py-2 px-2.5 font-medium">Scope</th>
                    <th className="py-2 px-2.5 font-medium">Expected</th>
                    <th className="py-2 px-2.5 font-medium">Calculated</th>
                    <th className="py-2 px-2.5 font-medium">Residual</th>
                    <th className="py-2 px-2.5 font-medium">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {validationResults.map((v) => (
                    <tr key={v.id} className="hover:bg-[#F7F9FC]">
                      <td className="py-2.5 px-2.5 pr-3">
                        <div className="font-medium text-[#172033]">{v.name}</div>
                        <div className="text-[11px] text-[#64748B]">{v.explanation}</div>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[#64748B]">{v.unit}</td>
                      <td className="py-2.5 px-2.5 font-mono text-[#172033]">{v.expected}</td>
                      <td className="py-2.5 px-2.5 font-mono font-semibold text-[#0891B2]">{v.actual}</td>
                      <td className="py-2.5 px-2.5 font-mono text-[#64748B]">{v.errorMetric}</td>
                      <td className="py-2.5 px-2.5">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            v.passed ? 'text-[#16A34A]' : 'text-[#DC2626]'
                          }`}
                        >
                          {v.passed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                          {v.passed ? 'Verified' : 'Failed'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Governing Equations per Unit */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.values(UNIT_DOCS).map((doc) => (
              <div key={doc.code} className="bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-2 text-xs shadow-xs">
                <h3 className="font-semibold text-[#172033]">{doc.title}</h3>
                <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5 font-mono text-[11px] text-[#2563EB] space-y-1">
                  {doc.governingEquations.map((eq, i) => (
                    <div key={i}>{eq}</div>
                  ))}
                </div>
                <p className="text-[#64748B]">
                  <strong className="text-[#172033]">Limits:</strong> {doc.operatingLimits}
                </p>
                <p className="text-[#64748B]">
                  <strong className="text-[#172033]">Model Limitation:</strong> {doc.modelLimitations}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'synthetic' && (
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#172033] flex items-center gap-2">
                <Database className="w-4 h-4 text-[#0891B2]" />
                Reproducible Synthetic DOE Dataset (Clearly Labeled Synthetic)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Deterministic factorial sweep generated from {simState.calculationVersion} for testing and validation — NOT experimental plant measurements
              </p>
            </div>
            <button
              type="button"
              onClick={exportSyntheticCsv}
              className="px-3 py-1.5 text-xs font-semibold bg-[#0891B2] text-white rounded-md hover:bg-[#0E7490] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Synthetic CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[11px] text-left font-mono tabular-nums">
              <thead className="text-[#64748B] bg-[#F7F9FC] border-y border-[#E5E7EB]">
                <tr>
                  <th className="py-2 px-2 font-medium">Run ID</th>
                  <th className="py-2 px-2 font-medium">Label</th>
                  <th className="py-2 px-2 text-right font-medium">FFA %</th>
                  <th className="py-2 px-2 text-right font-medium">T (°C)</th>
                  <th className="py-2 px-2 text-right font-medium">MR</th>
                  <th className="py-2 px-2 text-right font-medium">Conv %</th>
                  <th className="py-2 px-2 text-right font-medium">B100 kg/h</th>
                  <th className="py-2 px-2 text-right font-medium">MJ/kg</th>
                  <th className="py-2 px-2 text-right font-medium">$/kg</th>
                  <th className="py-2 px-2 text-right font-medium">ASTM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {syntheticRows.map((r) => (
                  <tr key={String(r.run_id)} className="hover:bg-[#F7F9FC]">
                    <td className="py-1.5 px-2 font-semibold text-[#2563EB]">{r.run_id}</td>
                    <td className="py-1.5 px-2 text-[#0891B2]">{r.dataset_label}</td>
                    <td className="py-1.5 px-2 text-right text-[#172033]">{r.ffa_wt_pct}</td>
                    <td className="py-1.5 px-2 text-right text-[#172033]">{r.reactor_temp_c}</td>
                    <td className="py-1.5 px-2 text-right text-[#172033]">{r.meoh_oil_molar_ratio}</td>
                    <td className="py-1.5 px-2 text-right font-semibold text-[#16A34A]">{r.tg_conversion_pct}%</td>
                    <td className="py-1.5 px-2 text-right text-[#172033]">{r.biodiesel_kg_h}</td>
                    <td className="py-1.5 px-2 text-right text-[#172033]">{r.specific_energy_mj_kg}</td>
                    <td className="py-1.5 px-2 text-right text-[#172033]">${r.cost_usd_per_kg}</td>
                    <td className="py-1.5 px-2 text-right text-[#64748B]">{r.astm_pass_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

interface SettingsProps {
  config: ProcessConfig;
  unitSystem: UnitSystem;
  onChangeUnitSystem: (u: UnitSystem) => void;
  onUpdateConfig: (partial: Partial<ProcessConfig>) => void;
  onResetAllData: () => void;
}

export const SettingsView: React.FC<SettingsProps> = ({
  config,
  unitSystem,
  onChangeUnitSystem,
  onUpdateConfig,
  onResetAllData,
}) => {
  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      <div className="border-b border-[#E5E7EB] pb-3.5">
        <h1 className="text-xl font-semibold text-[#172033]">
          Platform Settings &amp; Economic Parameters
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          Configure engineering display units, feedstock/utility unit pricing, and local scenario storage
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-5 space-y-4 shadow-xs">
          <h2 className="text-sm font-semibold text-[#172033]">Display Units &amp; Solver Basis</h2>
          <div className="space-y-2 text-xs">
            <label className="text-[#64748B] block">Engineering Unit Basis</label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'SI_HR', label: 'SI Hourly (kg/h, °C, bar)' },
                  { id: 'SI_DAY', label: 'SI Daily (kg/day, °C, bar)' },
                  { id: 'IMPERIAL', label: 'US Customary (lb/h, °F, psi)' },
                ] as Array<{ id: UnitSystem; label: string }>
              ).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onChangeUnitSystem(u.id)}
                  className={`px-3 py-1.5 rounded-md border text-xs transition-colors ${
                    unitSystem === u.id
                      ? 'bg-[#2563EB] text-white border-[#2563EB] font-semibold'
                      : 'bg-[#F7F9FC] text-[#172033] border-[#E5E7EB] hover:border-[#2563EB]'
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E7EB]">
            <h3 className="text-xs font-semibold text-[#172033] mb-1">Local Persistence Management</h3>
            <p className="text-[11px] text-[#64748B] mb-3">
              Custom saved scenarios and configurations are stored locally in your browser. Resetting restores all 14 built-in scenarios and default baseline parameters.
            </p>
            <button
              type="button"
              onClick={onResetAllData}
              className="px-3.5 py-1.5 text-xs font-medium bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-md hover:bg-[#FEE2E2] transition-colors"
            >
              Restore Factory Defaults
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-lg p-5 space-y-3 shadow-xs">
          <h2 className="text-sm font-semibold text-[#172033]">Economic Cost &amp; Revenue Pricing (USD)</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            {(
              [
                { key: 'wcoCostPerKg', label: 'WCO Feedstock ($/kg)' },
                { key: 'methanolCostPerKg', label: 'Fresh Methanol ($/kg)' },
                { key: 'naohCostPerKg', label: 'NaOH Catalyst ($/kg)' },
                { key: 'electricityCostPerKwh', label: 'Electricity ($/kWh)' },
                { key: 'steamCostPerMj', label: 'LP Steam ($/MJ)' },
                { key: 'biodieselPricePerKg', label: 'B100 Selling Price ($/kg)' },
                { key: 'glycerolPricePerKg', label: 'Crude Glycerol ($/kg)' },
              ] as const
            ).map((item) => (
              <div key={item.key} className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5">
                <label className="text-[#64748B] block mb-1">{item.label}</label>
                <input
                  type="number"
                  step={0.01}
                  min={0}
                  value={config[item.key]}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v)) onUpdateConfig({ [item.key]: v });
                  }}
                  className="w-full px-2 py-1 bg-white border border-[#E5E7EB] focus:border-[#2563EB] focus:outline-none rounded font-mono font-semibold text-[#172033] text-right"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
