import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronRight, HelpCircle, RotateCcw, Save, Sliders } from 'lucide-react';
import {
  UNIT_DOCS,
  createIndustrialBaselineConfig,
  createLabReferenceConfig,
  createPilotScaleConfig,
} from '../simulation/constants';
import {
  PIDControllerConfig,
  ProcessConfig,
  ProcessUnitCode,
  PurificationMethod,
  SimulationState,
} from '../simulation/types';

interface InputConfigProps {
  config: ProcessConfig;
  simState: SimulationState;
  onUpdateConfig: (partial: Partial<ProcessConfig>) => void;
  onReplaceConfig: (cfg: ProcessConfig) => void;
  onSaveCustomScenario: (name: string, description: string) => void;
}

interface ParamFieldProps {
  label: string;
  unit: string;
  value: number;
  defaultVal?: number;
  min: number;
  max: number;
  step: number;
  tooltip: string;
  warning?: string;
  onChange: (val: number) => void;
}

const ParamField: React.FC<ParamFieldProps> = ({
  label,
  unit,
  value,
  defaultVal,
  min,
  max,
  step,
  tooltip,
  warning,
  onChange,
}) => {
  const outOfRange = value < min || value > max;
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-lg p-3.5 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <label className="text-xs font-semibold text-[#172033] flex items-center gap-1.5">
            <span>{label}</span>
            <span title={tooltip} className="text-[#64748B] hover:text-[#2563EB] cursor-help">
              <HelpCircle className="w-3.5 h-3.5" />
            </span>
          </label>
          <p className="text-[11px] text-[#64748B] mt-0.5 line-clamp-1">{tooltip}</p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            type="number"
            value={Number.isFinite(value) ? value : min}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) onChange(v);
            }}
            className={`w-24 px-2 py-1 text-right text-xs font-mono tabular-nums bg-[#F7F9FC] border rounded focus:outline-none ${
              outOfRange
                ? 'border-[#DC2626] text-[#DC2626]'
                : 'border-[#E5E7EB] text-[#172033] focus:border-[#2563EB] focus:bg-white'
            }`}
          />
          <span className="text-[11px] font-mono text-[#64748B] w-12">{unit}</span>
        </div>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.max(min, Math.min(max, value))}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="eng-slider w-full"
      />

      <div className="flex items-center justify-between text-[10px] font-mono text-[#64748B]">
        <span>Min {min}</span>
        {warning ? (
          <span className="text-[#D97706] font-sans font-medium">{warning}</span>
        ) : outOfRange ? (
          <span className="text-[#DC2626] font-sans font-medium">Outside limit</span>
        ) : defaultVal !== undefined ? (
          <span className="text-slate-400">Default: {defaultVal} {unit}</span>
        ) : (
          <span />
        )}
        <span>Max {max}</span>
      </div>
    </div>
  );
};

const ALL_UNITS: Array<{ code: ProcessUnitCode; label: string }> = [
  { code: 'U100', label: 'U100 — Feed Receiving' },
  { code: 'U200', label: 'U200 — Pretreatment' },
  { code: 'U300', label: 'U300 — Methanol & Catalyst' },
  { code: 'U400', label: 'U400 — Transesterification' },
  { code: 'U500', label: 'U500 — Separation' },
  { code: 'U600', label: 'U600 — Methanol Recovery' },
  { code: 'U700', label: 'U700 — Purification' },
  { code: 'U800', label: 'U800 — Drying' },
  { code: 'U900', label: 'U900 — Product Storage' },
  { code: 'U1000', label: 'U1000 — Glycerol Treatment' },
];

export const InputConfigurationView: React.FC<InputConfigProps> = ({
  config,
  simState,
  onUpdateConfig,
  onReplaceConfig,
  onSaveCustomScenario,
}) => {
  const [selectedUnit, setSelectedUnit] = useState<ProcessUnitCode>('U100');
  const [draft, setDraft] = useState<ProcessConfig>(() => structuredClone(config));
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [showAdvancedUtilities, setShowAdvancedUtilities] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(structuredClone(config));
    setHasUnsaved(false);
  }, [config]);

  const patchDraft = (partial: Partial<ProcessConfig>) => {
    setDraft((prev) => {
      const next = { ...prev, ...partial };
      if (partial.wcoFeedRate !== undefined) {
        next.controllers = structuredClone(next.controllers);
        next.controllers.FIC101.setpoint = partial.wcoFeedRate;
      }
      if (partial.reactorTemp !== undefined) {
        next.controllers = structuredClone(next.controllers);
        next.controllers.TIC401.setpoint = partial.reactorTemp;
      }
      if (partial.reactorPressure !== undefined) {
        next.controllers = structuredClone(next.controllers);
        next.controllers.PIC401.setpoint = partial.reactorPressure;
      }
      if (partial.evaporatorTemp !== undefined) {
        next.controllers = structuredClone(next.controllers);
        next.controllers.TIC601.setpoint = partial.evaporatorTemp;
      }
      return next;
    });
    setHasUnsaved(true);
  };

  const applyChanges = () => {
    onUpdateConfig(draft);
    setHasUnsaved(false);
    setNotice('Process parameters applied — balances, PFD, and 3D plant updated.');
    window.setTimeout(() => setNotice(null), 3000);
  };

  const resetDefaults = () => {
    const def =
      draft.scale === 'lab'
        ? createLabReferenceConfig()
        : draft.scale === 'pilot'
          ? createPilotScaleConfig()
          : createIndustrialBaselineConfig();
    onReplaceConfig(def);
    setNotice('Restored default parameters for current plant scale.');
    window.setTimeout(() => setNotice(null), 3000);
  };

  const handleSaveScenario = () => {
    const trimmed = saveName.trim();
    if (!trimmed) return;
    if (hasUnsaved) onUpdateConfig(draft);
    onSaveCustomScenario(
      trimmed,
      `Custom ${draft.scale} configuration (${draft.wcoFeedRate} kg/h, ${draft.reactorTemp}°C, MR ${draft.methanolToOilMolarRatio}:1)`
    );
    setSaveName('');
    setHasUnsaved(false);
    setNotice(`Saved "${trimmed}" to Scenario Manager.`);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const feedRange =
    draft.scale === 'lab'
      ? { min: 0.05, max: 2.0, step: 0.01 }
      : draft.scale === 'pilot'
        ? { min: 20, max: 450, step: 5 }
        : { min: 400, max: 5500, step: 50 };

  const activeDoc = UNIT_DOCS[selectedUnit];

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Input Configuration</h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Configure process parameters by manufacturing unit (U100–U1000) and apply changes to recalculate the entire plant
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Save as scenario name..."
            className="px-2.5 py-1.5 text-xs bg-white border border-[#E5E7EB] rounded text-[#172033] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] w-44"
          />
          <button
            type="button"
            onClick={handleSaveScenario}
            disabled={!saveName.trim()}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E5E7EB] text-[#172033] rounded hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-[#2563EB]" />
            Save Case
          </button>
          <button
            type="button"
            onClick={resetDefaults}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E5E7EB] text-[#64748B] hover:text-[#172033] rounded inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={applyChanges}
            className={`px-4 py-1.5 text-xs font-semibold rounded inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              hasUnsaved
                ? 'bg-[#2563EB] hover:bg-blue-700 text-white'
                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            Apply Changes
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-3.5 py-2 text-xs bg-emerald-50 border border-emerald-200 text-[#16A34A] rounded-lg font-medium">
          {notice}
        </div>
      )}

      {/* Scale Preset Selector */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#172033]">Facility Scale & Reference Basis</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Switch between the 350 mL laboratory reference case, 150 kg/h pilot skid, or 2,500 kg/h industrial facility
          </p>
        </div>
        <div className="flex items-center gap-1 bg-[#F7F9FC] p-1 border border-[#E5E7EB] rounded-lg">
          <button
            type="button"
            onClick={() => onReplaceConfig(createLabReferenceConfig())}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
              draft.scale === 'lab'
                ? 'bg-[#2563EB] text-white font-semibold'
                : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Lab Reference (350 mL)
          </button>
          <button
            type="button"
            onClick={() => onReplaceConfig(createPilotScaleConfig())}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
              draft.scale === 'pilot'
                ? 'bg-[#2563EB] text-white font-semibold'
                : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Pilot Scale (150 kg/h)
          </button>
          <button
            type="button"
            onClick={() => onReplaceConfig(createIndustrialBaselineConfig())}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
              draft.scale === 'industrial'
                ? 'bg-[#2563EB] text-white font-semibold'
                : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Industrial (2,500 kg/h)
          </button>
        </div>
      </div>

      {/* Main Split: Left 10-Unit Menu + Right Parameter Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-3 bg-white border border-[#E5E7EB] rounded-lg p-2 space-y-0.5 h-fit">
          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-[#64748B]">
            Process Units (U100–U1000)
          </div>
          {ALL_UNITS.map((u) => {
            const active = selectedUnit === u.code;
            return (
              <button
                key={u.code}
                type="button"
                onClick={() => setSelectedUnit(u.code)}
                className={`w-full text-left px-2.5 py-2 rounded text-xs transition-colors flex items-center justify-between ${
                  active
                    ? 'bg-blue-50 text-[#2563EB] font-semibold'
                    : 'text-[#172033] hover:bg-[#F7F9FC]'
                }`}
              >
                <span className="truncate">{u.label}</span>
                {active && <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-9 space-y-4">
          <div className="bg-white border border-[#E5E7EB] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#172033]">{activeDoc.title}</h2>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Operating envelope: {activeDoc.operatingLimits}
              </p>
            </div>
            {hasUnsaved && (
              <span className="text-xs font-medium text-[#D97706]">
                Pending edits — click Apply Changes
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {selectedUnit === 'U100' && (
              <>
                <ParamField
                  label="WCO Mass Feed Rate"
                  unit="kg/h"
                  value={draft.wcoFeedRate}
                  defaultVal={draft.scale === 'industrial' ? 2500 : undefined}
                  min={feedRange.min}
                  max={feedRange.max}
                  step={feedRange.step}
                  tooltip="Primary waste cooking oil intake rate entering TK-101 / P-101."
                  onChange={(v) => patchDraft({ wcoFeedRate: v })}
                />
                <ParamField
                  label="Waste Cooking Oil Density"
                  unit="kg/m³"
                  value={draft.oilDensity}
                  defaultVal={915}
                  min={880}
                  max={945}
                  step={1}
                  tooltip="Feedstock density at ambient conditions (typical WCO: 910–925 kg/m³)."
                  onChange={(v) => patchDraft({ oilDensity: v })}
                />
                <ParamField
                  label="Initial Feed Temperature"
                  unit="°C"
                  value={draft.initialTemp}
                  defaultVal={28}
                  min={10}
                  max={55}
                  step={1}
                  tooltip="Receiving temperature of WCO in storage tank TK-101."
                  onChange={(v) => patchDraft({ initialTemp: v })}
                />
                <ParamField
                  label="Preheater Outlet Temp (E-101)"
                  unit="°C"
                  value={draft.preheatTemp}
                  defaultVal={58}
                  min={35}
                  max={85}
                  step={1}
                  tooltip="Target oil temperature exiting shell-and-tube preheater E-101."
                  onChange={(v) => patchDraft({ preheatTemp: v })}
                />
                <ParamField
                  label="Free Fatty Acid (FFA) Content"
                  unit="wt%"
                  value={draft.ffaContentPct}
                  defaultVal={2.2}
                  min={0.1}
                  max={12.0}
                  step={0.1}
                  tooltip="Oleic-acid equivalent FFA. Values >1.5% benefit from Unit 200 esterification."
                  warning={
                    draft.ffaContentPct > draft.ffaThresholdPct && !draft.enableAcidEsterification
                      ? 'Above threshold — enable U200 esterification'
                      : undefined
                  }
                  onChange={(v) => patchDraft({ ffaContentPct: v })}
                />
                <ParamField
                  label="Feedstock Water Content"
                  unit="wt%"
                  value={draft.waterContentPct}
                  defaultVal={0.45}
                  min={0.05}
                  max={6.0}
                  step={0.05}
                  tooltip="Emulsified & dissolved moisture entering dehydration vessel V-201."
                  onChange={(v) => patchDraft({ waterContentPct: v })}
                />
                <ParamField
                  label="Suspended Impurities / Solids"
                  unit="wt%"
                  value={draft.impurityPct}
                  defaultVal={0.6}
                  min={0.05}
                  max={4.5}
                  step={0.05}
                  tooltip="Food particulates captured by duplex filter FL-101."
                  onChange={(v) => patchDraft({ impurityPct: v })}
                />
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-3.5 space-y-2">
                  <label className="text-xs font-semibold text-[#172033] block">
                    Feedstock Composition Preset
                  </label>
                  <select
                    value={draft.feedstockProfile}
                    onChange={(e) => {
                      const prof = e.target.value as ProcessConfig['feedstockProfile'];
                      if (prof === 'restaurant_wco')
                        patchDraft({ feedstockProfile: prof, ffaContentPct: 2.2, waterContentPct: 0.45, impurityPct: 0.6, oilDensity: 915 });
                      else if (prof === 'high_ffa_yellow_grease')
                        patchDraft({ feedstockProfile: prof, ffaContentPct: 6.5, waterContentPct: 1.4, impurityPct: 1.2, oilDensity: 918 });
                      else if (prof === 'refined_waste_oil')
                        patchDraft({ feedstockProfile: prof, ffaContentPct: 0.6, waterContentPct: 0.15, impurityPct: 0.2, oilDensity: 912 });
                      else
                        patchDraft({ feedstockProfile: prof, ffaContentPct: 1.2, waterContentPct: 0.3, impurityPct: 0.4, oilDensity: 915 });
                    }}
                    className="w-full bg-[#F7F9FC] border border-[#E5E7EB] rounded px-2.5 py-2 text-xs text-[#172033]"
                  >
                    <option value="restaurant_wco">Used Restaurant WCO (2.2% FFA, 0.45% H2O)</option>
                    <option value="high_ffa_yellow_grease">High-FFA Yellow Grease (6.5% FFA, 1.4% H2O)</option>
                    <option value="refined_waste_oil">Pre-Refined Waste Oil (0.6% FFA, 0.15% H2O)</option>
                    <option value="lab_wco_sample">Lab Bench WCO Sample (1.2% FFA, 0.3% H2O)</option>
                  </select>
                  <p className="text-[11px] text-[#64748B]">
                    Triglyceride balance:{' '}
                    <span className="font-mono font-semibold text-[#172033]">
                      {(100 - draft.ffaContentPct - draft.waterContentPct - draft.impurityPct).toFixed(2)} wt%
                    </span>
                  </p>
                </div>
              </>
            )}

            {selectedUnit === 'U200' && (
              <>
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-3.5 flex items-center justify-between md:col-span-2">
                  <div>
                    <div className="text-xs font-semibold text-[#172033]">
                      Acid-Catalyzed Esterification Route (R-201)
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Converts FFA + MeOH → FAME + H2O using H2SO4 whenever feedstock FFA ≥ {draft.ffaThresholdPct}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => patchDraft({ enableAcidEsterification: !draft.enableAcidEsterification })}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded border whitespace-nowrap ${
                      draft.enableAcidEsterification
                        ? 'bg-emerald-50 border-emerald-300 text-[#16A34A]'
                        : 'bg-[#F7F9FC] border-[#E5E7EB] text-[#64748B]'
                    }`}
                  >
                    {draft.enableAcidEsterification ? 'Enabled' : 'Disabled (Bypassed)'}
                  </button>
                </div>
                <ParamField
                  label="FFA Activation Threshold"
                  unit="wt%"
                  value={draft.ffaThresholdPct}
                  defaultVal={1.5}
                  min={0.5}
                  max={4.0}
                  step={0.1}
                  tooltip="Minimum FFA concentration at which acid esterification activates."
                  onChange={(v) => patchDraft({ ffaThresholdPct: v })}
                />
                <ParamField
                  label="Esterification Temperature"
                  unit="°C"
                  value={draft.esterificationTemp}
                  defaultVal={62}
                  min={50}
                  max={78}
                  step={1}
                  tooltip="Operating temperature of acid esterification reactor R-201."
                  onChange={(v) => patchDraft({ esterificationTemp: v })}
                />
                <ParamField
                  label="Esterification MeOH:FFA Ratio"
                  unit="mol/mol"
                  value={draft.esterificationMeohRatio}
                  defaultVal={9}
                  min={4}
                  max={16}
                  step={0.5}
                  tooltip="Molar excess of methanol over FFA driving esterification equilibrium."
                  onChange={(v) => patchDraft({ esterificationMeohRatio: v })}
                />
                <ParamField
                  label="Acid Catalyst (H2SO4) Loading"
                  unit="wt% FFA"
                  value={draft.acidCatalystWtPct}
                  defaultVal={2.0}
                  min={0.5}
                  max={6.0}
                  step={0.2}
                  tooltip="Sulfuric acid dosage relative to incoming FFA mass."
                  onChange={(v) => patchDraft({ acidCatalystWtPct: v })}
                />
                <ParamField
                  label="Vacuum Dehydration Efficiency"
                  unit="%"
                  value={draft.dehydrationEfficiencyPct}
                  defaultVal={92}
                  min={40}
                  max={99}
                  step={1}
                  tooltip="Percentage of raw feed water flashed off in V-201."
                  onChange={(v) => patchDraft({ dehydrationEfficiencyPct: v })}
                />
                <ParamField
                  label="Mechanical Filtration Efficiency"
                  unit="%"
                  value={draft.filtrationEfficiencyPct}
                  defaultVal={97}
                  min={70}
                  max={99.5}
                  step={0.5}
                  tooltip="Suspended solids removal efficiency across FL-101."
                  onChange={(v) => patchDraft({ filtrationEfficiencyPct: v })}
                />
              </>
            )}

            {selectedUnit === 'U300' && (
              <>
                <ParamField
                  label="Methanol-to-Oil Molar Ratio"
                  unit="mol/mol"
                  value={draft.methanolToOilMolarRatio}
                  defaultVal={6.0}
                  min={3.2}
                  max={12.0}
                  step={0.1}
                  tooltip="Stoichiometric minimum is 3:1; industrial CSTRs run 6:1–7.5:1."
                  onChange={(v) => patchDraft({ methanolToOilMolarRatio: v })}
                />
                <ParamField
                  label="NaOH Catalyst Loading"
                  unit="wt% oil"
                  value={draft.catalystLoadingWtPct}
                  defaultVal={1.0}
                  min={0.3}
                  max={2.5}
                  step={0.05}
                  tooltip="Alkaline sodium hydroxide concentration on pretreated oil mass."
                  onChange={(v) => patchDraft({ catalystLoadingWtPct: v })}
                />
                <ParamField
                  label="NaOH Solid Purity"
                  unit="wt%"
                  value={draft.naohPurityPct}
                  defaultVal={98.5}
                  min={88}
                  max={100}
                  step={0.5}
                  tooltip="Assay purity of commercial caustic soda prills."
                  onChange={(v) => patchDraft({ naohPurityPct: v })}
                />
                <ParamField
                  label="Fresh Methanol Purity"
                  unit="wt%"
                  value={draft.methanolPurityPct}
                  defaultVal={99.5}
                  min={94}
                  max={100}
                  step={0.1}
                  tooltip="Anhydrous grade methanol makeup purity."
                  onChange={(v) => patchDraft({ methanolPurityPct: v })}
                />
                <ParamField
                  label="Catalyst Mixing Temperature"
                  unit="°C"
                  value={draft.catalystPrepTemp}
                  defaultVal={35}
                  min={20}
                  max={48}
                  step={1}
                  tooltip="Outlet temperature of sodium methoxide tank M-301."
                  onChange={(v) => patchDraft({ catalystPrepTemp: v })}
                />
              </>
            )}

            {selectedUnit === 'U400' && (
              <>
                <ParamField
                  label="Reactor Temperature (R-401)"
                  unit="°C"
                  value={draft.reactorTemp}
                  defaultVal={60}
                  min={40}
                  max={72}
                  step={0.5}
                  tooltip="Operating CSTR temperature (maintain below methanol boiling point at P)."
                  onChange={(v) => patchDraft({ reactorTemp: v })}
                />
                <ParamField
                  label="Reactor Operating Pressure"
                  unit="bar"
                  value={draft.reactorPressure}
                  defaultVal={1.25}
                  min={1.0}
                  max={3.5}
                  step={0.05}
                  tooltip="Absolute pressure in R-401 suppressing methanol vaporization."
                  onChange={(v) => patchDraft({ reactorPressure: v })}
                />
                <ParamField
                  label="CSTR Residence Time (τ)"
                  unit="min"
                  value={draft.residenceTimeMin}
                  defaultVal={60}
                  min={15}
                  max={150}
                  step={5}
                  tooltip="Mean fluid residence time governing kinetic conversion."
                  onChange={(v) => patchDraft({ residenceTimeMin: v })}
                />
                <ParamField
                  label="Agitation Impeller Speed"
                  unit="RPM"
                  value={draft.agitationRpm}
                  defaultVal={320}
                  min={80}
                  max={600}
                  step={10}
                  tooltip="Turbine impeller speed driving liquid-liquid mass transfer."
                  onChange={(v) => patchDraft({ agitationRpm: v })}
                />
                <ParamField
                  label="Reactor Working Volume"
                  unit="m³"
                  value={draft.reactorVolumeM3}
                  defaultVal={4.5}
                  min={draft.scale === 'lab' ? 0.0005 : 0.1}
                  max={draft.scale === 'lab' ? 0.01 : 18}
                  step={draft.scale === 'lab' ? 0.0005 : 0.25}
                  tooltip="Active liquid capacity of CSTR R-401."
                  onChange={(v) => patchDraft({ reactorVolumeM3: v })}
                />
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#172033]">Conversion Model</span>
                    <button
                      type="button"
                      onClick={() => patchDraft({ useManualConversion: !draft.useManualConversion })}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded border ${
                        draft.useManualConversion
                          ? 'bg-amber-50 border-amber-300 text-[#D97706]'
                          : 'bg-blue-50 border-blue-200 text-[#2563EB]'
                      }`}
                    >
                      {draft.useManualConversion ? 'Manual Override' : 'Kinetic Arrhenius Solver'}
                    </button>
                  </div>
                  {draft.useManualConversion ? (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="range"
                        min={40}
                        max={99.5}
                        step={0.5}
                        value={draft.manualConversionPct}
                        onChange={(e) => patchDraft({ manualConversionPct: parseFloat(e.target.value) })}
                        className="eng-slider flex-1"
                      />
                      <span className="font-mono text-xs font-semibold text-[#172033] w-14 text-right">
                        {draft.manualConversionPct.toFixed(1)}%
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs text-[#64748B]">
                      Current live kinetic conversion:{' '}
                      <strong className="font-mono text-[#16A34A]">
                        {simState.triglycerideConversionPct.toFixed(2)}%
                      </strong>
                    </p>
                  )}
                </div>
              </>
            )}

            {selectedUnit === 'U500' && (
              <>
                <ParamField
                  label="Decanter Settling Time (V-501)"
                  unit="min"
                  value={draft.settlingTimeMin}
                  defaultVal={90}
                  min={15}
                  max={240}
                  step={5}
                  tooltip="Gravity settling residence time for glycerol coalescence."
                  onChange={(v) => patchDraft({ settlingTimeMin: v })}
                />
                <ParamField
                  label="Base Phase Separation Efficiency"
                  unit="%"
                  value={draft.separationEfficiencyPct}
                  defaultVal={96.5}
                  min={70}
                  max={99.2}
                  step={0.5}
                  tooltip="Nominal glycerol/FAME split before soap emulsion hindrance."
                  onChange={(v) => patchDraft({ separationEfficiencyPct: v })}
                />
              </>
            )}

            {selectedUnit === 'U600' && (
              <>
                <ParamField
                  label="Methanol Recovery Efficiency (C-601)"
                  unit="%"
                  value={draft.methanolRecoveryEffPct}
                  defaultVal={90}
                  min={55}
                  max={97}
                  step={0.5}
                  tooltip="Fraction of excess biodiesel-phase methanol recovered & recycled."
                  onChange={(v) => patchDraft({ methanolRecoveryEffPct: v })}
                />
                <ParamField
                  label="Flash Evaporator Temperature"
                  unit="°C"
                  value={draft.evaporatorTemp}
                  defaultVal={82}
                  min={65}
                  max={108}
                  step={1}
                  tooltip="Vacuum flash temperature in methanol recovery column C-601."
                  onChange={(v) => patchDraft({ evaporatorTemp: v })}
                />
                <ParamField
                  label="Evaporator Vacuum Pressure"
                  unit="bar"
                  value={draft.evaporatorPressure}
                  defaultVal={0.35}
                  min={0.15}
                  max={0.85}
                  step={0.05}
                  tooltip="Vacuum pressure suppressing FAME thermal degradation."
                  onChange={(v) => patchDraft({ evaporatorPressure: v })}
                />
                <ParamField
                  label="Condenser Outlet Temperature (E-602)"
                  unit="°C"
                  value={draft.condenserOutletTemp}
                  defaultVal={32}
                  min={22}
                  max={45}
                  step={1}
                  tooltip="Subcooled liquid temperature of condensed methanol recycle."
                  onChange={(v) => patchDraft({ condenserOutletTemp: v })}
                />
              </>
            )}

            {selectedUnit === 'U700' && (
              <>
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-3.5 md:col-span-2 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#172033]">
                      Purification Technology Route
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Select between conventional wet washing, dry-wash media, or packed-bed adsorption
                    </p>
                  </div>
                  <div className="flex items-center gap-1 bg-[#F7F9FC] border border-[#E5E7EB] p-1 rounded">
                    {(
                      [
                        { id: 'water_wash', label: 'Water Washing' },
                        { id: 'dry_wash', label: 'Dry Washing' },
                        { id: 'adsorption', label: 'Adsorption Column' },
                      ] as Array<{ id: PurificationMethod; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => patchDraft({ purificationMethod: m.id })}
                        className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap ${
                          draft.purificationMethod === m.id
                            ? 'bg-[#2563EB] text-white font-semibold'
                            : 'text-[#64748B] hover:text-[#172033]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
                {draft.purificationMethod === 'water_wash' ? (
                  <ParamField
                    label="Wash Water Dosage Ratio"
                    unit="wt%"
                    value={draft.washWaterRatioPct}
                    defaultVal={20}
                    min={8}
                    max={45}
                    step={1}
                    tooltip="Warm deionized water added relative to crude biodiesel flow."
                    onChange={(v) => patchDraft({ washWaterRatioPct: v })}
                  />
                ) : (
                  <ParamField
                    label="Adsorbent Media Dosage"
                    unit="wt%"
                    value={draft.adsorbentDosagePct}
                    defaultVal={1.2}
                    min={0.4}
                    max={3.5}
                    step={0.1}
                    tooltip="Magnesium silicate / ion-exchange resin media loading."
                    onChange={(v) => patchDraft({ adsorbentDosagePct: v })}
                  />
                )}
                <ParamField
                  label="Contaminant Removal Efficiency"
                  unit="%"
                  value={draft.purificationEffPct}
                  defaultVal={95.5}
                  min={75}
                  max={99.2}
                  step={0.5}
                  tooltip="Soap, residual catalyst, and free glycerol removal efficiency."
                  onChange={(v) => patchDraft({ purificationEffPct: v })}
                />
              </>
            )}

            {selectedUnit === 'U800' && (
              <>
                <ParamField
                  label="Vacuum Dryer Temperature (V-801)"
                  unit="°C"
                  value={draft.dryingTemp}
                  defaultVal={85}
                  min={65}
                  max={105}
                  step={1}
                  tooltip="Flash spray temperature for moisture stripping in V-801."
                  onChange={(v) => patchDraft({ dryingTemp: v })}
                />
                <ParamField
                  label="Vacuum Dryer Pressure"
                  unit="bar"
                  value={draft.dryingPressure}
                  defaultVal={0.15}
                  min={0.08}
                  max={0.35}
                  step={0.01}
                  tooltip="Absolute vacuum pressure in V-801."
                  onChange={(v) => patchDraft({ dryingPressure: v })}
                />
                <ParamField
                  label="Target Final Moisture"
                  unit="ppm"
                  value={draft.targetMoisturePpm}
                  defaultVal={280}
                  min={100}
                  max={650}
                  step={10}
                  tooltip="ASTM D6751 / EN 14214 maximum allowable moisture is 500 ppm."
                  warning={draft.targetMoisturePpm > 500 ? 'Exceeds 500 ppm limit' : undefined}
                  onChange={(v) => patchDraft({ targetMoisturePpm: v })}
                />
              </>
            )}

            {selectedUnit === 'U900' && (
              <>
                <ParamField
                  label="B100 Biodiesel Selling Price"
                  unit="USD/kg"
                  value={draft.biodieselPricePerKg}
                  defaultVal={1.28}
                  min={0.5}
                  max={3.5}
                  step={0.02}
                  tooltip="Commercial dispatch market price for ASTM/EN certified B100."
                  onChange={(v) => patchDraft({ biodieselPricePerKg: v })}
                />
                <ParamField
                  label="Crude Glycerol Byproduct Value"
                  unit="USD/kg"
                  value={draft.glycerolPricePerKg}
                  defaultVal={0.24}
                  min={0.05}
                  max={1.2}
                  step={0.02}
                  tooltip="Byproduct revenue credit for technical crude glycerol."
                  onChange={(v) => patchDraft({ glycerolPricePerKg: v })}
                />
              </>
            )}

            {selectedUnit === 'U1000' && (
              <>
                <ParamField
                  label="Glycerol Methanol Recovery"
                  unit="%"
                  value={draft.glycerolMeohRecoveryEffPct}
                  defaultVal={86}
                  min={50}
                  max={95}
                  step={1}
                  tooltip="Fraction of methanol flashed from glycerol phase back to U300."
                  onChange={(v) => patchDraft({ glycerolMeohRecoveryEffPct: v })}
                />
                <ParamField
                  label="Acidulation H2SO4 Factor (R-1001)"
                  unit="% stoich"
                  value={draft.glycerolNeutralizationAcidPct}
                  defaultVal={105}
                  min={85}
                  max={135}
                  step={5}
                  tooltip="Sulfuric acid ratio splitting soap into acid-oil and Na2SO4."
                  onChange={(v) => patchDraft({ glycerolNeutralizationAcidPct: v })}
                />
              </>
            )}
          </div>

          {/* Expandable Advanced Utility & Energy Settings */}
          <div className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvancedUtilities((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-[#172033] hover:bg-[#F7F9FC]"
            >
              <span className="flex items-center gap-1.5">
                {showAdvancedUtilities ? (
                  <ChevronDown className="w-4 h-4 text-[#64748B]" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[#64748B]" />
                )}
                Advanced Utility & Energy Efficiency Settings
              </span>
              <span className="text-[11px] font-mono text-[#64748B]">
                Boiler {draft.heaterThermalEffPct}% · Pump {draft.pumpMechEffPct}%
              </span>
            </button>
            {showAdvancedUtilities && (
              <div className="p-4 border-t border-[#E5E7EB] bg-[#F7F9FC] grid grid-cols-1 md:grid-cols-2 gap-4">
                <ParamField
                  label="Boiler / Heater Thermal Efficiency"
                  unit="%"
                  value={draft.heaterThermalEffPct}
                  defaultVal={88}
                  min={65}
                  max={96}
                  step={1}
                  tooltip="Thermal conversion efficiency for LP steam utility supply."
                  onChange={(v) => patchDraft({ heaterThermalEffPct: v })}
                />
                <ParamField
                  label="Cooling Water ΔT"
                  unit="°C"
                  value={draft.coolingWaterDeltaT}
                  defaultVal={10}
                  min={5}
                  max={18}
                  step={1}
                  tooltip="Allowable cooling water temperature rise across condensers."
                  onChange={(v) => patchDraft({ coolingWaterDeltaT: v })}
                />
                <ParamField
                  label="Cooling Water Supply Temp"
                  unit="°C"
                  value={draft.coolingWaterInletTemp}
                  defaultVal={25}
                  min={12}
                  max={34}
                  step={1}
                  tooltip="Cooling tower supply header temperature."
                  onChange={(v) => patchDraft({ coolingWaterInletTemp: v })}
                />
                <ParamField
                  label="Pump Mechanical Efficiency"
                  unit="%"
                  value={draft.pumpMechEffPct}
                  defaultVal={72}
                  min={45}
                  max={88}
                  step={1}
                  tooltip="Average hydraulic-to-electrical efficiency across transfer pumps."
                  onChange={(v) => patchDraft({ pumpMechEffPct: v })}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface ProcessControlProps {
  simState: SimulationState;
  config: ProcessConfig;
  onUpdateController: (id: string, patch: Partial<PIDControllerConfig>) => void;
}

export const ProcessControlView: React.FC<ProcessControlProps> = ({
  simState,
  config,
  onUpdateController,
}) => {
  const controllerList = Object.values(simState.controllers);

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">
            Process Control (DCS PID Faceplates)
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Adjust controller setpoints, AUTO/MANUAL modes, and PID tuning gains (Kp, Ti, Td) to drive live plant response
          </p>
        </div>
        <div className="text-xs font-mono text-[#64748B] flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#2563EB]" />
          <span>6 Active Loops · Scan Rate {config.timestepSec}s</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {controllerList.map((ctrl) => {
          const cfg = config.controllers[ctrl.id] ?? ctrl;
          const pvPct = Math.max(
            0,
            Math.min(100, ((ctrl.pv - ctrl.minSp) / Math.max(1e-4, ctrl.maxSp - ctrl.minSp)) * 100)
          );
          const spPct = Math.max(
            0,
            Math.min(100, ((cfg.setpoint - ctrl.minSp) / Math.max(1e-4, ctrl.maxSp - ctrl.minSp)) * 100)
          );

          return (
            <div
              key={ctrl.id}
              className="bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-[#2563EB]">{ctrl.tag}</span>
                    <span className="text-[11px] font-mono text-[#64748B]">{ctrl.unit}</span>
                  </div>
                  <div className="text-xs font-semibold text-[#172033] mt-0.5">{ctrl.name}</div>
                  <div className="text-[11px] text-[#64748B]">{ctrl.actuatorTag}</div>
                </div>

                <div className="flex items-center bg-[#F7F9FC] border border-[#E5E7EB] rounded p-0.5">
                  <button
                    type="button"
                    onClick={() => onUpdateController(ctrl.id, { mode: 'AUTO' })}
                    className={`px-2 py-0.5 text-[10px] font-mono rounded ${
                      cfg.mode === 'AUTO'
                        ? 'bg-[#16A34A] text-white font-semibold'
                        : 'text-[#64748B]'
                    }`}
                  >
                    AUTO
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateController(ctrl.id, { mode: 'MANUAL', manualOutput: Math.round(ctrl.output) })
                    }
                    className={`px-2 py-0.5 text-[10px] font-mono rounded ${
                      cfg.mode === 'MANUAL'
                        ? 'bg-[#D97706] text-white font-semibold'
                        : 'text-[#64748B]'
                    }`}
                  >
                    MAN
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded p-2">
                  <div className="text-[10px] font-sans text-[#64748B]">PV ({ctrl.units})</div>
                  <div className="text-sm font-semibold text-[#16A34A] mt-0.5">
                    {ctrl.pv < 10 ? ctrl.pv.toFixed(2) : ctrl.pv.toFixed(1)}
                  </div>
                </div>
                <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded p-2">
                  <div className="text-[10px] font-sans text-[#64748B]">SP ({ctrl.units})</div>
                  <div className="text-sm font-semibold text-[#2563EB] mt-0.5">
                    {cfg.setpoint < 10 ? cfg.setpoint.toFixed(2) : cfg.setpoint.toFixed(1)}
                  </div>
                </div>
                <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded p-2">
                  <div className="text-[10px] font-sans text-[#64748B]">OP (%)</div>
                  <div className="text-sm font-semibold text-[#0891B2] mt-0.5">
                    {ctrl.output.toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="relative h-2.5 bg-slate-100 border border-[#E5E7EB] rounded overflow-hidden">
                  <div
                    className="h-full bg-[#16A34A]/80 transition-all duration-150"
                    style={{ width: `${pvPct}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#2563EB]"
                    style={{ left: `${spPct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] font-mono text-[#64748B]">
                  <span>Err: {ctrl.error >= 0 ? '+' : ''}{ctrl.error.toFixed(2)} {ctrl.units}</span>
                  <span>Valve OP: {ctrl.output.toFixed(0)}%</span>
                </div>
              </div>

              {cfg.mode === 'AUTO' ? (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#64748B]">Setpoint ({ctrl.units})</span>
                    <span className="font-mono font-semibold text-[#2563EB]">{cfg.setpoint}</span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.minSp}
                    max={ctrl.maxSp}
                    step={ctrl.maxSp <= 5 ? 0.05 : ctrl.maxSp <= 120 ? 0.5 : 25}
                    value={cfg.setpoint}
                    onChange={(e) => onUpdateController(ctrl.id, { setpoint: parseFloat(e.target.value) })}
                    className="eng-slider w-full"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#D97706] font-medium">Manual Output (%)</span>
                    <span className="font-mono font-semibold text-[#D97706]">{cfg.manualOutput.toFixed(0)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={cfg.manualOutput}
                    onChange={(e) => onUpdateController(ctrl.id, { manualOutput: parseFloat(e.target.value) })}
                    className="eng-slider w-full"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 text-[11px]">
                <div>
                  <label className="text-[#64748B] block mb-0.5">Kp</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0.1}
                    max={10}
                    value={cfg.kp}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) onUpdateController(ctrl.id, { kp: v });
                    }}
                    className="w-full px-1.5 py-1 bg-[#F7F9FC] border border-[#E5E7EB] rounded font-mono text-[#172033] text-right"
                  />
                </div>
                <div>
                  <label className="text-[#64748B] block mb-0.5">Ti (s)</label>
                  <input
                    type="number"
                    step={5}
                    min={5}
                    max={300}
                    value={cfg.ti}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) onUpdateController(ctrl.id, { ti: v });
                    }}
                    className="w-full px-1.5 py-1 bg-[#F7F9FC] border border-[#E5E7EB] rounded font-mono text-[#172033] text-right"
                  />
                </div>
                <div>
                  <label className="text-[#64748B] block mb-0.5">Td (s)</label>
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={30}
                    value={cfg.td}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) onUpdateController(ctrl.id, { td: v });
                    }}
                    className="w-full px-1.5 py-1 bg-[#F7F9FC] border border-[#E5E7EB] rounded font-mono text-[#172033] text-right"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
