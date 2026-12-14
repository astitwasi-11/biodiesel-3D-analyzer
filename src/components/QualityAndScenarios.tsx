import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  CheckCircle2,
  AlertTriangle,
  Copy,
  Trash2,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import {
  runProcessOptimization,
  runSensitivitySweep,
  solvePlant,
} from '../simulation/engine';
import {
  ProcessConfig,
  ScenarioDefinition,
  SimulationState,
} from '../simulation/types';

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #E5E7EB',
  borderRadius: '6px',
  fontSize: '11px',
  color: '#172033',
  fontFamily: 'JetBrains Mono, monospace',
  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
};

export const ProductQualityView: React.FC<{ simState: SimulationState; config: ProcessConfig }> = ({
  simState,
  config,
}) => {
  const allAstmPass = simState.astmCompliantCount === simState.quality.length;
  const allEnPass = simState.enCompliantCount === simState.quality.length;

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3.5">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">
            Biodiesel Product Quality &amp; Standards Assessment
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Engineering model evaluation against ASTM D6751 (North America) and EN 14214 (Europe) fuel specifications
          </p>
        </div>
        <div className="text-xs font-mono text-[#64748B] flex items-center gap-4 bg-white border border-[#E5E7EB] px-3.5 py-2 rounded-md shadow-xs">
          <span>
            ASTM D6751:{' '}
            <strong className={allAstmPass ? 'text-[#16A34A]' : 'text-[#D97706]'}>
              {simState.astmCompliantCount}/{simState.quality.length} Compliant
            </strong>
          </span>
          <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
          <span>
            EN 14214:{' '}
            <strong className={allEnPass ? 'text-[#16A34A]' : 'text-[#D97706]'}>
              {simState.enCompliantCount}/{simState.quality.length} Compliant
            </strong>
          </span>
        </div>
      </div>

      {/* Explicit Scientific Integrity Notice */}
      <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg p-3.5 text-xs text-[#1E3A8A]">
        <span className="font-semibold text-[#2563EB]">Calculated Simulation Estimates Only: </span>
        Values below are derived deterministically from the plant mass balance (Stream S-801) and empirical physical-property correlations. They do not represent certified laboratory gas chromatography, Karl Fischer titration, or ASTM bench test measurements.
      </div>

      {/* Key Production Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">B100 Production Rate</div>
          <div className="text-2xl font-mono font-semibold text-[#16A34A] tabular-nums mt-1">
            {simState.biodieselOutputKgH < 10
              ? simState.biodieselOutputKgH.toFixed(4)
              : simState.biodieselOutputKgH.toFixed(1)}{' '}
            <span className="text-xs text-[#64748B] font-normal">kg/h</span>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            {simState.biodieselVolumetricLH < 10
              ? `${(simState.biodieselVolumetricLH * 1000).toFixed(1)} mL/h`
              : `${simState.biodieselVolumetricLH.toFixed(1)} L/h`}
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Daily B100 Output (24h)</div>
          <div className="text-2xl font-mono font-semibold text-[#172033] tabular-nums mt-1">
            {simState.biodieselDailyKg < 100
              ? simState.biodieselDailyKg.toFixed(2)
              : (simState.biodieselDailyKg / 1000).toFixed(2)}{' '}
            <span className="text-xs text-[#64748B] font-normal">
              {simState.biodieselDailyKg < 100 ? 'kg/day' : 't/day'}
            </span>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            Scale: {config.scale}
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Overall Mass Yield (B100 / WCO)</div>
          <div className="text-2xl font-mono font-semibold text-[#D97706] tabular-nums mt-1">
            {simState.overallYieldPct.toFixed(2)}%
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            FAME Recovery: {simState.productRecoveryPct.toFixed(2)}%
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Purification Route</div>
          <div className="text-lg font-semibold text-[#0891B2] capitalize mt-1">
            {config.purificationMethod.replace('_', ' ')}
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            Effluent/Waste: {simState.wastewaterKgH.toFixed(2)} kg/h
          </div>
        </div>
      </div>

      {/* Standards Comparison Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg overflow-x-auto shadow-xs">
        <table className="w-full text-xs text-left">
          <thead className="text-[#64748B] border-b border-[#E5E7EB] bg-[#F7F9FC]">
            <tr>
              <th className="py-2.5 px-3 font-medium">Quality Parameter</th>
              <th className="py-2.5 px-3 text-right font-medium">Calculated Estimate</th>
              <th className="py-2.5 px-3 font-medium">ASTM D6751 Method &amp; Limit</th>
              <th className="py-2.5 px-3 font-medium">ASTM Status</th>
              <th className="py-2.5 px-3 font-medium">EN 14214 Method &amp; Limit</th>
              <th className="py-2.5 px-3 font-medium">EN Status</th>
              <th className="py-2.5 px-3 font-medium">Calculation Basis</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {simState.quality.map((q) => (
              <tr key={q.id} className="hover:bg-[#F7F9FC]">
                <td className="py-2.5 px-3 font-medium text-[#172033]">{q.property}</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#2563EB] font-semibold whitespace-nowrap">
                  {q.calculatedValue < 1 ? q.calculatedValue.toFixed(4) : q.calculatedValue.toFixed(2)}{' '}
                  <span className="text-[#64748B] font-normal">{q.unit}</span>
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px] text-[#172033]">
                  <div>{q.astmLimit}</div>
                  <div className="text-[#64748B]">{q.astmMethod}</div>
                </td>
                <td className="py-2.5 px-3">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
                      q.astmPass ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {q.astmPass ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {q.astmPass ? 'Pass' : 'Out of Spec'}
                  </span>
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px] text-[#172033]">
                  <div>{q.enLimit}</div>
                  <div className="text-[#64748B]">{q.enMethod}</div>
                </td>
                <td className="py-2.5 px-3">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
                      q.enPass ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {q.enPass ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {q.enPass ? 'Pass' : 'Out of Spec'}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-[11px] text-[#64748B]">{q.basisNote}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface ScenarioManagerProps {
  scenarios: ScenarioDefinition[];
  activeScenarioId: string;
  currentConfig: ProcessConfig;
  onLoadScenario: (sc: ScenarioDefinition) => void;
  onDuplicateScenario: (sc: ScenarioDefinition) => void;
  onDeleteScenario: (id: string) => void;
  onApplyOptimized: (patch: Partial<ProcessConfig>) => void;
}

export const ScenarioManagerView: React.FC<ScenarioManagerProps> = ({
  scenarios,
  activeScenarioId,
  currentConfig,
  onLoadScenario,
  onDuplicateScenario,
  onDeleteScenario,
  onApplyOptimized,
}) => {
  const [compareIds, setCompareIds] = useState<string[]>([
    'industrial-baseline',
    'high-conversion',
    'high-ffa-unpretreated',
    'dry-wash-adsorption',
  ]);
  const [sensParam, setSensParam] = useState<
    'reactorTemp' | 'methanolToOilMolarRatio' | 'catalystLoadingWtPct' | 'residenceTimeMin' | 'methanolRecoveryEffPct'
  >('reactorTemp');

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 5 ? [...prev, id] : [...prev.slice(1), id]
    );
  };

  const comparedRows = useMemo(() => {
    return compareIds
      .map((id) => scenarios.find((s) => s.id === id))
      .filter((s): s is ScenarioDefinition => Boolean(s))
      .map((sc) => {
        const sim = solvePlant(sc.config);
        return {
          id: sc.id,
          name: sc.name,
          shortName: sc.name.slice(0, 18),
          biodieselKgH: sim.biodieselOutputKgH,
          recoveryPct: sim.productRecoveryPct,
          freshMeohKgH: sim.freshMethanolKgH,
          energyMjKg: sim.energy.mjPerKgBiodiesel,
          glycerolKgH: sim.purifiedGlycerolKgH,
          costPerKg: sim.productionCostPerKg,
          marginPerHr: sim.grossMarginPerHr,
          astm: `${sim.astmCompliantCount}/${sim.quality.length}`,
        };
      });
  }, [compareIds, scenarios]);

  const sensRanges: Record<
    typeof sensParam,
    { label: string; unit: string; min: number; max: number }
  > = {
    reactorTemp: { label: 'Reactor Temperature', unit: '°C', min: 44, max: 68 },
    methanolToOilMolarRatio: { label: 'Methanol-to-Oil Molar Ratio', unit: 'mol/mol', min: 3.5, max: 10.5 },
    catalystLoadingWtPct: { label: 'NaOH Catalyst Loading', unit: 'wt%', min: 0.3, max: 2.0 },
    residenceTimeMin: { label: 'CSTR Residence Time', unit: 'min', min: 20, max: 120 },
    methanolRecoveryEffPct: { label: 'Methanol Recovery Efficiency', unit: '%', min: 60, max: 96 },
  };

  const sensData = useMemo(() => {
    const r = sensRanges[sensParam];
    return runSensitivitySweep(currentConfig, sensParam, r.min, r.max, 9);
  }, [currentConfig, sensParam]);

  const optResult = useMemo(() => runProcessOptimization(currentConfig), [currentConfig]);

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-6">
      <div className="border-b border-[#E5E7EB] pb-3.5">
        <h1 className="text-xl font-semibold text-[#172033]">
          Scenario Manager, Sensitivity Analysis &amp; Optimization
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          Compare up to 5 operating cases side-by-side, sweep sensitive process variables, and evaluate constrained economic optimization
        </p>
      </div>

      {/* Multi-Scenario Comparison Table & Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-lg p-4 overflow-x-auto shadow-xs">
          <h2 className="text-sm font-semibold text-[#172033] mb-3">
            Side-by-Side Scenario Comparison ({comparedRows.length} selected)
          </h2>
          <table className="w-full text-xs text-left">
            <thead className="text-[#64748B] bg-[#F7F9FC] border-y border-[#E5E7EB]">
              <tr>
                <th className="py-2 px-2 font-medium">Scenario</th>
                <th className="py-2 px-2 text-right font-medium">B100 (kg/h)</th>
                <th className="py-2 px-2 text-right font-medium">Recovery</th>
                <th className="py-2 px-2 text-right font-medium">Fresh MeOH</th>
                <th className="py-2 px-2 text-right font-medium">MJ/kg</th>
                <th className="py-2 px-2 text-right font-medium">Cost ($/kg)</th>
                <th className="py-2 px-2 text-right font-medium">ASTM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] font-mono tabular-nums">
              {comparedRows.map((r) => (
                <tr key={r.id} className="hover:bg-[#F7F9FC]">
                  <td className="py-2 px-2 font-sans text-[#172033] font-medium">{r.name}</td>
                  <td className="py-2 px-2 text-right font-semibold text-[#16A34A]">
                    {r.biodieselKgH < 10 ? r.biodieselKgH.toFixed(3) : r.biodieselKgH.toFixed(1)}
                  </td>
                  <td className="py-2 px-2 text-right text-[#172033]">{r.recoveryPct.toFixed(1)}%</td>
                  <td className="py-2 px-2 text-right text-[#0891B2]">
                    {r.freshMeohKgH < 10 ? r.freshMeohKgH.toFixed(3) : r.freshMeohKgH.toFixed(1)}
                  </td>
                  <td className="py-2 px-2 text-right text-[#D97706]">{r.energyMjKg.toFixed(2)}</td>
                  <td className="py-2 px-2 text-right text-[#172033]">${r.costPerKg.toFixed(3)}</td>
                  <td className="py-2 px-2 text-right text-[#64748B]">{r.astm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <h3 className="text-sm font-semibold text-[#172033] mb-3">
            Unit Cost ($/kg) &amp; Specific Energy (MJ/kg)
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparedRows} margin={{ top: 5, right: 10, left: 0, bottom: 10 }}>
                <CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" />
                <XAxis dataKey="shortName" tick={{ fill: '#64748B', fontSize: 9 }} interval={0} />
                <YAxis tick={{ fill: '#64748B', fontSize: 10 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="costPerKg" name="Cost ($/kg)" fill="#2563EB" radius={[3, 3, 0, 0]} />
                <Bar dataKey="energyMjKg" name="Energy (MJ/kg)" fill="#0891B2" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Parameter Sensitivity Analysis + Optimization */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#172033] flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
              Parameter Sensitivity Sweep
            </h2>
            <select
              value={sensParam}
              onChange={(e) => setSensParam(e.target.value as typeof sensParam)}
              className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md px-2.5 py-1 text-xs text-[#172033]"
            >
              <option value="reactorTemp">Reactor Temperature (°C)</option>
              <option value="methanolToOilMolarRatio">Methanol:Oil Molar Ratio</option>
              <option value="catalystLoadingWtPct">NaOH Catalyst Loading (wt%)</option>
              <option value="residenceTimeMin">CSTR Residence Time (min)</option>
              <option value="methanolRecoveryEffPct">Methanol Recovery Efficiency (%)</option>
            </select>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sensData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" />
                <XAxis
                  dataKey="paramValue"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickFormatter={(v) => `${v} ${sensRanges[sensParam].unit}`}
                />
                <YAxis yAxisId="left" tick={{ fill: '#16A34A', fontSize: 10 }} domain={['auto', 'auto']} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: '#2563EB', fontSize: 10 }} domain={['auto', 'auto']} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="conversionPct"
                  name="TG Conversion (%)"
                  stroke="#16A34A"
                  strokeWidth={2}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="costPerKg"
                  name="Unit Cost ($/kg)"
                  stroke="#2563EB"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-lg p-4 flex flex-col justify-between space-y-3 shadow-xs">
          <div>
            <h2 className="text-sm font-semibold text-[#172033]">
              Constrained Production Optimizer
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              Deterministic multi-variable grid search maximizing hourly gross margin subject to full ASTM D6751 compliance:
            </p>
            <div className="grid grid-cols-2 gap-2.5 mt-3 text-xs font-mono tabular-nums">
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5">
                <div className="text-[#64748B] font-sans">Optimal Reactor T</div>
                <div className="text-[#D97706] font-semibold text-sm mt-0.5">{optResult.bestTemp}°C</div>
              </div>
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5">
                <div className="text-[#64748B] font-sans">Optimal Molar Ratio</div>
                <div className="text-[#2563EB] font-semibold text-sm mt-0.5">{optResult.bestMolarRatio}:1</div>
              </div>
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5">
                <div className="text-[#64748B] font-sans">Optimal NaOH / Rec.</div>
                <div className="text-[#0891B2] font-semibold text-sm mt-0.5">
                  {optResult.bestCatalystWtPct}% · {optResult.bestRecoveryEffPct}%
                </div>
              </div>
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5">
                <div className="text-[#64748B] font-sans">Est. Margin Delta</div>
                <div className="text-[#16A34A] font-semibold text-sm mt-0.5">
                  {optResult.optimizedMarginPerHr >= optResult.currentMarginPerHr ? '+' : ''}$
                  {(optResult.optimizedMarginPerHr - optResult.currentMarginPerHr).toFixed(2)}/h
                </div>
              </div>
            </div>
            <ul className="mt-3 space-y-1 text-[11px] text-[#64748B] list-disc pl-4">
              {optResult.assumptions.map((a, idx) => (
                <li key={idx}>{a}</li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={() => {
              const nextControllers = structuredClone(currentConfig.controllers);
              nextControllers.TIC401.setpoint = optResult.bestTemp;
              onApplyOptimized({
                useManualConversion: false,
                reactorTemp: optResult.bestTemp,
                methanolToOilMolarRatio: optResult.bestMolarRatio,
                catalystLoadingWtPct: optResult.bestCatalystWtPct,
                methanolRecoveryEffPct: optResult.bestRecoveryEffPct,
                enableAcidEsterification:
                  currentConfig.ffaContentPct >= currentConfig.ffaThresholdPct,
                controllers: nextControllers,
              });
            }}
            className="w-full py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-md hover:bg-[#1D4ED8] transition-colors"
          >
            Apply Optimized Operating Point
          </button>
        </div>
      </div>

      {/* Full Scenario Library */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#172033]">
          Available Simulation Scenarios ({scenarios.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {scenarios.map((sc) => {
            const isActive = sc.id === activeScenarioId;
            const isCompared = compareIds.includes(sc.id);
            return (
              <div
                key={sc.id}
                className={`bg-white border rounded-lg p-3.5 flex flex-col justify-between gap-3 shadow-xs transition-colors ${
                  isActive ? 'border-[#2563EB] ring-1 ring-[#2563EB]/20' : 'border-[#E5E7EB]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span>{sc.category}</span>
                    {isActive && <span className="font-mono font-semibold text-[#2563EB]">Active Case</span>}
                  </div>
                  <h3 className="text-sm font-semibold text-[#172033] mt-1">{sc.name}</h3>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{sc.description}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#E5E7EB] text-xs">
                  <label className="flex items-center gap-1.5 text-[#172033] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isCompared}
                      onChange={() => toggleCompare(sc.id)}
                      className="accent-[#2563EB]"
                    />
                    Compare
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLoadScenario(sc)}
                      className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 font-medium transition-colors ${
                        isActive
                          ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]'
                          : 'bg-[#F7F9FC] border border-[#E5E7EB] hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB] text-[#172033]'
                      }`}
                    >
                      <Play className="w-3 h-3" />
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateScenario(sc)}
                      className="p-1.5 bg-white border border-[#E5E7EB] hover:border-[#2563EB] text-[#64748B] hover:text-[#2563EB] rounded-md"
                      title="Duplicate Scenario"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    {!sc.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => onDeleteScenario(sc.id)}
                        className="p-1.5 bg-white border border-[#E5E7EB] hover:border-[#DC2626] text-[#DC2626] rounded-md"
                        title="Delete Custom Scenario"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
