import React, { useMemo, useState } from 'react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  StepForward,
  Search,
  MapPin,
  Box,
  Download,
} from 'lucide-react';
import {
  EquipmentItem,
  ProcessConfig,
  ProcessUnitCode,
  SimulationState,
} from '../simulation/types';

interface SimCenterProps {
  simState: SimulationState;
  config: ProcessConfig;
  onStart: () => void;
  onPause: () => void;
  onStop: () => void;
  onReset: () => void;
  onSingleStep: () => void;
  onChangeSpeed: (s: number) => void;
  onUpdateConfig: (partial: Partial<ProcessConfig>) => void;
}

const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #E5E7EB',
  borderRadius: '6px',
  fontSize: '11px',
  color: '#172033',
  fontFamily: 'JetBrains Mono, monospace',
  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
};

export const SimulationCenterView: React.FC<SimCenterProps> = ({
  simState,
  config,
  onStart,
  onPause,
  onStop,
  onReset,
  onSingleStep,
  onChangeSpeed,
  onUpdateConfig,
}) => {
  const graphs: Array<{
    key: keyof SimulationState['history'][0];
    title: string;
    unit: string;
    color: string;
  }> = [
    { key: 'reactorTemp', title: '1. Reactor Temperature vs Time', unit: '°C', color: '#D97706' },
    { key: 'reactorPressure', title: '2. Reactor Pressure vs Time', unit: 'bar', color: '#2563EB' },
    { key: 'feedFlow', title: '3. WCO Feed Flow vs Time', unit: 'kg/h', color: '#B45309' },
    { key: 'biodieselProd', title: '4. Biodiesel Production vs Time', unit: 'kg/h', color: '#16A34A' },
    { key: 'conversionPct', title: '5. Reactor Conversion vs Time', unit: '%', color: '#EA580C' },
    { key: 'freshMethanol', title: '6. Fresh Methanol Consumption vs Time', unit: 'kg/h', color: '#0891B2' },
    { key: 'glycerolProd', title: '7. Glycerol Production vs Time', unit: 'kg/h', color: '#7C3AED' },
    { key: 'totalEnergyKw', title: '8. Total Energy Consumption vs Time', unit: 'kW', color: '#DC2626' },
    { key: 'famePurityPct', title: '9. Product Quality (FAME Purity) vs Time', unit: 'wt%', color: '#059669' },
    { key: 'overallEquipEffPct', title: '10. Equipment Performance Index vs Time', unit: '%', color: '#4F46E5' },
  ];

  const clockStr = (() => {
    const total = Math.floor(simState.simTimeSec);
    const h = String(Math.floor(total / 3600)).padStart(2, '0');
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  })();

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3.5">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">
            Dynamic Simulation Center &amp; Live Trends
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {simState.calculationVersion} · Closed-loop tear convergence ({simState.recycleIterations} iter, residual {simState.recycleResidualKgH.toExponential(1)} kg/h)
          </p>
        </div>

        <div className="font-mono text-xs font-semibold text-[#2563EB] tabular-nums bg-white border border-[#E5E7EB] px-3 py-1.5 rounded-md shadow-xs">
          SIM CLOCK {clockStr} · STEP #{simState.stepCount}
        </div>
      </div>

      {/* Simulation Execution Control Deck */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {simState.runStatus !== 'running' ? (
            <button
              type="button"
              onClick={onStart}
              className="px-3.5 py-2 text-xs font-semibold bg-[#16A34A] text-white rounded-md hover:bg-[#15803D] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              {simState.runStatus === 'paused' ? 'Resume' : 'Start Simulation'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onPause}
              className="px-3.5 py-2 text-xs font-semibold bg-[#D97706] text-white rounded-md hover:bg-[#B45309] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause
            </button>
          )}

          <button
            type="button"
            onClick={onStop}
            className="px-3 py-2 text-xs font-medium bg-white text-[#172033] border border-[#E5E7EB] rounded-md hover:bg-[#F7F9FC] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5 text-[#DC2626]" />
            Stop
          </button>

          <button
            type="button"
            onClick={onSingleStep}
            className="px-3 py-2 text-xs font-medium bg-white text-[#172033] border border-[#E5E7EB] rounded-md hover:bg-[#F7F9FC] flex items-center gap-1.5 whitespace-nowrap"
          >
            <StepForward className="w-3.5 h-3.5 text-[#2563EB]" />
            Single Step (+{config.timestepSec}s)
          </button>

          <button
            type="button"
            onClick={onReset}
            className="px-3 py-2 text-xs font-medium bg-[#F7F9FC] text-[#64748B] border border-[#E5E7EB] rounded-md hover:text-[#172033] flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[#64748B]">Solver Mode</span>
            <div className="flex items-center bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-0.5">
              <button
                type="button"
                onClick={() => onUpdateConfig({ simulationMode: 'steady_dynamic' })}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  config.simulationMode === 'steady_dynamic'
                    ? 'bg-[#2563EB] text-white font-semibold'
                    : 'text-[#64748B] hover:text-[#172033]'
                }`}
              >
                Steady-Dynamic
              </button>
              <button
                type="button"
                onClick={() => onUpdateConfig({ simulationMode: 'transient' })}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  config.simulationMode === 'transient'
                    ? 'bg-[#0891B2] text-white font-semibold'
                    : 'text-[#64748B] hover:text-[#172033]'
                }`}
              >
                Transient Holdup
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[#64748B]">Timestep</span>
            <select
              value={config.timestepSec}
              onChange={(e) => onUpdateConfig({ timestepSec: Number(e.target.value) })}
              className="bg-white border border-[#E5E7EB] rounded-md px-2 py-1 font-mono text-[#172033]"
            >
              <option value={1}>1 s</option>
              <option value={5}>5 s</option>
              <option value={15}>15 s</option>
              <option value={30}>30 s</option>
              <option value={60}>60 s</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[#64748B]">Speed</span>
            <select
              value={simState.speedMultiplier}
              onChange={(e) => onChangeSpeed(Number(e.target.value))}
              className="bg-white border border-[#E5E7EB] rounded-md px-2 py-1 font-mono font-semibold text-[#2563EB]"
            >
              <option value={0.5}>0.5×</option>
              <option value={1}>1×</option>
              <option value={2}>2×</option>
              <option value={5}>5×</option>
              <option value={10}>10×</option>
            </select>
          </div>
        </div>
      </div>

      {/* All 10 Live Process Engineering Graphs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {graphs.map((g) => {
          const latest = simState.history[simState.history.length - 1];
          const latestVal = latest ? Number(latest[g.key]) : 0;
          return (
            <div
              key={g.key}
              className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs"
            >
              <div className="flex items-baseline justify-between mb-2">
                <h3 className="text-xs font-semibold text-[#172033]">{g.title}</h3>
                <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: g.color }}>
                  {latestVal.toFixed(latestVal < 10 ? 2 : 1)}{' '}
                  <span className="text-[11px] text-[#64748B] font-normal">{g.unit}</span>
                </span>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={simState.history} margin={{ top: 5, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="timeMin"
                      tick={{ fill: '#64748B', fontSize: 10 }}
                      tickFormatter={(v) => `${v}m`}
                    />
                    <YAxis
                      domain={['auto', 'auto']}
                      tick={{ fill: '#64748B', fontSize: 10 }}
                      width={52}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      formatter={(val) => [`${Number(val).toFixed(3)} ${g.unit}`, g.title]}
                      labelFormatter={(l) => `t = ${l} min`}
                    />
                    <Line
                      type="monotone"
                      dataKey={g.key}
                      stroke={g.color}
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const MaterialBalanceView: React.FC<{ simState: SimulationState }> = ({ simState }) => {
  const [basis, setBasis] = useState<'hr' | 'day'>('hr');
  const mult = basis === 'hr' ? 1 : 24;
  const unitLabel = basis === 'hr' ? 'kg/h' : 'kg/day';
  const fmt = (n: number) => {
    const v = n * mult;
    if (Math.abs(v) < 1e-5) return '0.00';
    return Math.abs(v) < 10 ? v.toFixed(3) : v.toFixed(1);
  };

  const chartData = [
    { name: 'WCO Feed', mass: Number((simState.wcoFeedKgH * mult).toFixed(2)) },
    { name: 'Fresh MeOH', mass: Number((simState.freshMethanolKgH * mult).toFixed(2)) },
    { name: 'Recycled MeOH', mass: Number((simState.recycledMethanolKgH * mult).toFixed(2)) },
    { name: 'Biodiesel B100', mass: Number((simState.biodieselOutputKgH * mult).toFixed(2)) },
    { name: 'Glycerol Out', mass: Number((simState.purifiedGlycerolKgH * mult).toFixed(2)) },
    { name: 'Waste Streams', mass: Number((simState.wastewaterKgH * mult).toFixed(2)) },
  ];

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3.5">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">
            Component-Wise &amp; Overall Material Balance
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Stoichiometric conservation across Units 100–1000 with closed-loop methanol recycle tear solver
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-md shadow-xs">
          <button
            type="button"
            onClick={() => setBasis('hr')}
            className={`px-3 py-1 text-xs font-mono rounded ${
              basis === 'hr' ? 'bg-[#2563EB] text-white font-semibold' : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            kg/h
          </button>
          <button
            type="button"
            onClick={() => setBasis('day')}
            className={`px-3 py-1 text-xs font-mono rounded ${
              basis === 'day' ? 'bg-[#2563EB] text-white font-semibold' : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            kg/day
          </button>
        </div>
      </div>

      {/* Closure KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Total Battery-Limit Input</div>
          <div className="text-2xl font-mono font-semibold text-[#172033] tabular-nums mt-1">
            {fmt(simState.totalMassInKgH)}{' '}
            <span className="text-xs text-[#64748B] font-normal">{unitLabel}</span>
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Total Output (Product + Byprod + Waste)</div>
          <div className="text-2xl font-mono font-semibold text-[#172033] tabular-nums mt-1">
            {fmt(simState.totalMassOutKgH)}{' '}
            <span className="text-xs text-[#64748B] font-normal">{unitLabel}</span>
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Mass Balance Closure Error</div>
          <div
            className={`text-2xl font-mono font-semibold tabular-nums mt-1 ${
              simState.massBalanceErrorPct < 0.05 ? 'text-[#16A34A]' : 'text-[#DC2626]'
            }`}
          >
            {simState.massBalanceErrorPct.toFixed(5)}%
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            {simState.massBalanceErrorPct < 0.05 ? 'Closed within tolerance' : 'Check transient holdup'}
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Methanol Recycle Savings</div>
          <div className="text-2xl font-mono font-semibold text-[#0891B2] tabular-nums mt-1">
            {fmt(simState.recycledMethanolKgH)}{' '}
            <span className="text-xs text-[#64748B] font-normal">{unitLabel}</span>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            Converged in {simState.recycleIterations} iter
          </div>
        </div>
      </div>

      {/* Component Balance Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 overflow-x-auto shadow-xs">
        <h2 className="text-sm font-semibold text-[#172033] mb-3">
          Component Mass Balance Ledger ({unitLabel})
        </h2>
        <table className="w-full text-xs text-left">
          <thead className="text-[#64748B] bg-[#F7F9FC] border-y border-[#E5E7EB]">
            <tr>
              <th className="py-2 px-2.5 font-medium">Component</th>
              <th className="py-2 px-2.5 text-right font-medium">Input</th>
              <th className="py-2 px-2.5 text-right font-medium">Generated</th>
              <th className="py-2 px-2.5 text-right font-medium">Consumed</th>
              <th className="py-2 px-2.5 text-right font-medium">B100 Product</th>
              <th className="py-2 px-2.5 text-right font-medium">Glycerol Byprod</th>
              <th className="py-2 px-2.5 text-right font-medium">Waste / Vent</th>
              <th className="py-2 px-2.5 text-right font-medium text-[#0891B2]">Internal Recycle</th>
              <th className="py-2 px-2.5 text-right font-medium">Error</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB] font-mono tabular-nums">
            {simState.materialBalance.map((row) => (
              <tr key={row.key} className="hover:bg-[#F7F9FC]">
                <td className="py-2 px-2.5 font-sans text-[#172033] font-medium">{row.component}</td>
                <td className="py-2 px-2.5 text-right text-[#172033]">{fmt(row.inputKgH)}</td>
                <td className="py-2 px-2.5 text-right text-[#16A34A]">{fmt(row.generatedKgH)}</td>
                <td className="py-2 px-2.5 text-right text-[#D97706]">{fmt(row.consumedKgH)}</td>
                <td className="py-2 px-2.5 text-right text-[#16A34A] font-semibold">{fmt(row.outputProductKgH)}</td>
                <td className="py-2 px-2.5 text-right text-[#7C3AED]">{fmt(row.outputByproductKgH)}</td>
                <td className="py-2 px-2.5 text-right text-[#64748B]">{fmt(row.outputWasteKgH)}</td>
                <td className="py-2 px-2.5 text-right text-[#0891B2]">{fmt(row.recycledKgH)}</td>
                <td className="py-2 px-2.5 text-right text-[#64748B]">
                  {Math.abs(row.netBalanceErrorKgH * mult) < 1e-4
                    ? '0.000'
                    : (row.netBalanceErrorKgH * mult).toFixed(3)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Visual Mass Flow Chart */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
        <h3 className="text-sm font-semibold text-[#172033] mb-3">
          Major Stream Mass Comparison ({unitLabel})
        </h3>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
              <CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} />
              <YAxis tick={{ fill: '#64748B', fontSize: 11 }} />
              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
              <Bar dataKey="mass" fill="#2563EB" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export const EnergyAnalysisView: React.FC<{ simState: SimulationState; config: ProcessConfig }> = ({
  simState,
  config,
}) => {
  const e = simState.energy;
  const dutyData = [
    { unit: 'U100 Preheat', kw: Number(e.oilPreheatKw.toFixed(2)), type: 'Heating' },
    { unit: 'U200 Pretreat', kw: Number(e.pretreatmentHeatKw.toFixed(2)), type: 'Heating' },
    { unit: 'U400 Jacket', kw: Number(e.reactorJacketKw.toFixed(2)), type: 'Heating' },
    { unit: 'U600 Evap', kw: Number(e.methanolEvaporatorKw.toFixed(2)), type: 'Heating' },
    { unit: 'U600 Condenser', kw: Number(e.condenserCoolingKw.toFixed(2)), type: 'Cooling' },
    { unit: 'U800 Drying', kw: Number(e.biodieselDryingKw.toFixed(2)), type: 'Heating' },
    { unit: 'U1000 Glycerol', kw: Number(e.glycerolRecoveryKw.toFixed(2)), type: 'Heating' },
    { unit: 'Pumps & Agit.', kw: Number(e.electricalShaftKw.toFixed(2)), type: 'Electric' },
  ];

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      <div className="border-b border-[#E5E7EB] pb-3.5">
        <h1 className="text-xl font-semibold text-[#172033]">
          Plant Energy Balance &amp; Utility Analysis
        </h1>
        <p className="text-xs text-[#64748B] mt-0.5">
          Sensible heating, reaction enthalpy, vacuum latent heat, cooling water rejection, and electrical shaft power (Boiler eff. {config.heaterThermalEffPct}%)
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Total Plant Energy Input</div>
          <div className="text-2xl font-mono font-semibold text-[#D97706] tabular-nums mt-1">
            {e.totalEnergyKw.toFixed(2)} <span className="text-xs text-[#64748B] font-normal">kW</span>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            Heat {e.totalHeatingKw.toFixed(1)} kW + Elec {e.electricalShaftKw.toFixed(1)} kW
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Specific Energy Intensity</div>
          <div className="text-2xl font-mono font-semibold text-[#172033] tabular-nums mt-1">
            {e.mjPerKgBiodiesel.toFixed(3)}{' '}
            <span className="text-xs text-[#64748B] font-normal">MJ/kg B100</span>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            {e.kwhPerKgBiodiesel.toFixed(3)} kWh / kg B100
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">LP Steam Utility Required</div>
          <div className="text-2xl font-mono font-semibold text-[#DC2626] tabular-nums mt-1">
            {e.steamRequiredKgH.toFixed(1)} <span className="text-xs text-[#64748B] font-normal">kg/h</span>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            Supply at {config.steamSupplyTemp}°C (λ = 2,140 kJ/kg)
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Cooling Water Duty &amp; Flow</div>
          <div className="text-2xl font-mono font-semibold text-[#0891B2] tabular-nums mt-1">
            {e.totalCoolingKw.toFixed(1)} <span className="text-xs text-[#64748B] font-normal">kW</span>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            {(e.coolingWaterRequiredKgH / 1000).toFixed(2)} m³/h (ΔT = {config.coolingWaterDeltaT}°C)
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <h2 className="text-sm font-semibold text-[#172033] mb-3">
            Unit-by-Unit Thermal &amp; Electrical Duty (kW)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dutyData} margin={{ top: 5, right: 15, left: 0, bottom: 15 }}>
                <CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" />
                <XAxis dataKey="unit" tick={{ fill: '#64748B', fontSize: 10 }} interval={0} angle={-15} textAnchor="end" />
                <YAxis tick={{ fill: '#64748B', fontSize: 10 }} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="kw" fill="#0891B2" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <h2 className="text-sm font-semibold text-[#172033] mb-3">Duty Breakdown Ledger</h2>
          <table className="w-full text-xs text-left">
            <thead className="text-[#64748B] bg-[#F7F9FC] border-y border-[#E5E7EB]">
              <tr>
                <th className="py-2 px-2 font-medium">Operation</th>
                <th className="py-2 px-2 font-medium">Category</th>
                <th className="py-2 px-2 text-right font-medium">Duty (kW)</th>
                <th className="py-2 px-2 text-right font-medium">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] font-mono tabular-nums">
              {dutyData.map((d) => (
                <tr key={d.unit} className="hover:bg-[#F7F9FC]">
                  <td className="py-2 px-2 font-sans font-medium text-[#172033]">{d.unit}</td>
                  <td className="py-2 px-2 font-sans text-[#64748B]">{d.type}</td>
                  <td className="py-2 px-2 text-right text-[#172033]">{d.kw.toFixed(2)}</td>
                  <td className="py-2 px-2 text-right font-semibold text-[#2563EB]">
                    {((d.kw / Math.max(0.01, e.totalEnergyKw + e.totalCoolingKw)) * 100).toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface EquipmentLibProps {
  equipment: EquipmentItem[];
  selectedTag: string | null;
  onSelectEquipment: (tag: string) => void;
  onLocateIn3D: (eq: EquipmentItem) => void;
  onInspectInCad?: (eq: EquipmentItem) => void;
}

export const EquipmentLibraryView: React.FC<EquipmentLibProps> = ({
  equipment,
  selectedTag,
  onSelectEquipment,
  onLocateIn3D,
  onInspectInCad,
}) => {
  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment.filter((e) => {
      if (unitFilter !== 'ALL' && e.unit !== unitFilter) return false;
      if (!q) return true;
      return (
        e.tag.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.type.toLowerCase().includes(q) ||
        e.materialOfConstruction.toLowerCase().includes(q)
      );
    });
  }, [equipment, search, unitFilter]);

  const units: Array<'ALL' | ProcessUnitCode> = [
    'ALL',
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

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3.5">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">
            Industrial Equipment Library &amp; Live Monitoring
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            {equipment.length} tagged process assets · Live capacity utilization, telemetry, sizing estimates, and 3D digital twin links
          </p>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tag, vessel, material..."
            className="pl-8 pr-3 py-1.5 text-xs bg-white border border-[#E5E7EB] rounded-md text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] w-64"
          />
        </div>
      </div>

      {/* Unit Filter Segmented Control */}
      <div className="flex flex-wrap gap-1.5">
        {units.map((u) => (
          <button
            key={u}
            type="button"
            onClick={() => setUnitFilter(u)}
            className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors ${
              unitFilter === u
                ? 'bg-[#2563EB] text-white border-[#2563EB] font-semibold'
                : 'bg-white border-[#E5E7EB] text-[#64748B] hover:text-[#172033] hover:border-[#CBD5E1]'
            }`}
          >
            {u}
          </button>
        ))}
      </div>

      {/* Equipment Monitoring Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg overflow-x-auto shadow-xs">
        <table className="w-full text-xs text-left">
          <thead className="text-[#64748B] border-b border-[#E5E7EB] bg-[#F7F9FC]">
            <tr>
              <th className="py-2.5 px-3 font-medium">Tag</th>
              <th className="py-2.5 px-3 font-medium">Equipment Name &amp; Sizing</th>
              <th className="py-2.5 px-3 font-medium">Type</th>
              <th className="py-2.5 px-3 text-right font-medium">Temp (°C)</th>
              <th className="py-2.5 px-3 text-right font-medium">Press (bar)</th>
              <th className="py-2.5 px-3 text-right font-medium">Flow (kg/h)</th>
              <th className="py-2.5 px-3 text-right font-medium">Level / Util</th>
              <th className="py-2.5 px-3 text-right font-medium">Power / Duty</th>
              <th className="py-2.5 px-3 font-medium">Status</th>
              <th className="py-2.5 px-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB] font-mono tabular-nums">
            {filtered.map((eq) => {
              const isSel = selectedTag === eq.tag;
              const statusTone =
                eq.status === 'Alarm'
                  ? 'text-[#DC2626]'
                  : eq.status === 'Warning'
                    ? 'text-[#D97706]'
                    : eq.status === 'Bypassed' || eq.status === 'Standby'
                      ? 'text-[#64748B]'
                      : 'text-[#16A34A]';
              return (
                <tr
                  key={eq.tag}
                  onClick={() => onSelectEquipment(eq.tag)}
                  className={`cursor-pointer transition-colors ${
                    isSel ? 'bg-[#EFF6FF]' : 'hover:bg-[#F7F9FC]'
                  }`}
                >
                  <td className="py-2.5 px-3 font-semibold text-[#2563EB] whitespace-nowrap">
                    {eq.tag}
                    <div className="text-[10px] text-[#64748B] font-normal">{eq.unit}</div>
                  </td>
                  <td className="py-2.5 px-3 font-sans">
                    <div className="text-[#172033] font-medium">{eq.name}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {eq.dimensions} · {eq.materialOfConstruction}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-sans text-[#64748B]">{eq.type}</td>
                  <td className="py-2.5 px-3 text-right text-[#172033]">{eq.temperature.toFixed(1)}</td>
                  <td className="py-2.5 px-3 text-right text-[#172033]">{eq.pressure.toFixed(2)}</td>
                  <td className="py-2.5 px-3 text-right text-[#172033]">
                    {eq.flowRate < 10 ? eq.flowRate.toFixed(3) : eq.flowRate.toFixed(1)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#64748B]">
                    {eq.levelPct.toFixed(0)}% · {eq.utilizationPct.toFixed(0)}%
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#0891B2]">
                    {eq.dutyKw > 0.01 ? `${eq.dutyKw.toFixed(1)} kW(th)` : `${eq.powerKw.toFixed(2)} kW(e)`}
                  </td>
                  <td className={`py-2.5 px-3 font-sans font-semibold ${statusTone}`}>
                    {eq.status}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onLocateIn3D(eq);
                        }}
                        className="px-2 py-1 text-[11px] font-sans font-medium bg-[#F7F9FC] border border-[#E5E7EB] hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB] text-[#172033] rounded inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                      >
                        <MapPin className="w-3 h-3" />
                        3D
                      </button>
                      {onInspectInCad && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectInCad(eq);
                          }}
                          className="px-2 py-1 text-[11px] font-sans font-medium bg-white border border-[#E5E7EB] hover:border-[#2563EB] hover:text-[#2563EB] text-[#64748B] rounded inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                        >
                          <Box className="w-3 h-3" />
                          CAD
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const HistoricalDataView: React.FC<{
  simState: SimulationState;
  activeScenarioName: string;
}> = ({ simState, activeScenarioName }) => {
  const [selectedMetric, setSelectedMetric] = useState<
    'reactorTemp' | 'biodieselProd' | 'conversionPct' | 'totalEnergyKw' | 'famePurityPct'
  >('biodieselProd');
  const [sampleStride, setSampleStride] = useState<number>(1);

  const history = simState.history;

  const stats = useMemo(() => {
    if (history.length === 0) {
      return {
        minTemp: 0,
        avgTemp: 0,
        maxTemp: 0,
        minB100: 0,
        avgB100: 0,
        maxB100: 0,
        avgConv: 0,
        avgPurity: 0,
      };
    }
    let minTemp = Infinity;
    let maxTemp = -Infinity;
    let sumTemp = 0;
    let minB100 = Infinity;
    let maxB100 = -Infinity;
    let sumB100 = 0;
    let sumConv = 0;
    let sumPurity = 0;

    for (const pt of history) {
      if (pt.reactorTemp < minTemp) minTemp = pt.reactorTemp;
      if (pt.reactorTemp > maxTemp) maxTemp = pt.reactorTemp;
      sumTemp += pt.reactorTemp;

      if (pt.biodieselProd < minB100) minB100 = pt.biodieselProd;
      if (pt.biodieselProd > maxB100) maxB100 = pt.biodieselProd;
      sumB100 += pt.biodieselProd;

      sumConv += pt.conversionPct;
      sumPurity += pt.famePurityPct;
    }

    const n = history.length;
    return {
      minTemp,
      avgTemp: sumTemp / n,
      maxTemp,
      minB100,
      avgB100: sumB100 / n,
      maxB100,
      avgConv: sumConv / n,
      avgPurity: sumPurity / n,
    };
  }, [history]);

  const metricMeta: Record<
    typeof selectedMetric,
    { label: string; unit: string; color: string }
  > = {
    biodieselProd: { label: 'Biodiesel B100 Output', unit: 'kg/h', color: '#16A34A' },
    reactorTemp: { label: 'Reactor R-401 Temperature', unit: '°C', color: '#D97706' },
    conversionPct: { label: 'Triglyceride Conversion', unit: '%', color: '#2563EB' },
    totalEnergyKw: { label: 'Total Plant Energy', unit: 'kW', color: '#DC2626' },
    famePurityPct: { label: 'FAME Purity', unit: 'wt%', color: '#0891B2' },
  };

  const displayedRows = useMemo(() => {
    const rev = [...history].reverse();
    return rev.filter((_, idx) => idx % sampleStride === 0);
  }, [history, sampleStride]);

  const exportHistoryCsv = () => {
    const header = [
      'Time_min',
      'ReactorTemp_C',
      'ReactorPressure_bar',
      'WCOFeed_kg_h',
      'BiodieselProd_kg_h',
      'Conversion_pct',
      'FreshMeOH_kg_h',
      'Glycerol_kg_h',
      'TotalEnergy_kW',
      'FAMEPurity_wt_pct',
      'OverallEquipEff_pct',
    ];
    const rows = history.map((h) =>
      [
        h.timeMin.toFixed(2),
        h.reactorTemp.toFixed(2),
        h.reactorPressure.toFixed(3),
        h.feedFlow.toFixed(3),
        h.biodieselProd.toFixed(3),
        h.conversionPct.toFixed(2),
        h.freshMethanol.toFixed(3),
        h.glycerolProd.toFixed(3),
        h.totalEnergyKw.toFixed(2),
        h.famePurityPct.toFixed(2),
        h.overallEquipEffPct.toFixed(2),
      ].join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bioplant3d_history_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-3.5">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">
            Historical Process Data &amp; Time-Series Historian
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Active Case: {activeScenarioName} · {history.length} logged dynamic simulation steps
          </p>
        </div>

        <button
          type="button"
          onClick={exportHistoryCsv}
          className="px-3.5 py-1.5 text-xs font-medium bg-[#2563EB] text-white rounded-md hover:bg-[#1D4ED8] flex items-center gap-1.5 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export Historian CSV
        </button>
      </div>

      {/* Summary Statistics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Logged Historian Samples</div>
          <div className="text-2xl font-mono font-semibold text-[#172033] tabular-nums mt-1">
            {history.length}
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            Span: {history.length > 0 ? `${history[0].timeMin.toFixed(1)} – ${history[history.length - 1].timeMin.toFixed(1)} min` : '—'}
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Reactor Temp (Avg)</div>
          <div className="text-2xl font-mono font-semibold text-[#D97706] tabular-nums mt-1">
            {stats.avgTemp.toFixed(2)} <span className="text-xs text-[#64748B] font-normal">°C</span>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            Min {stats.minTemp.toFixed(1)}°C · Max {stats.maxTemp.toFixed(1)}°C
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Biodiesel B100 Output (Avg)</div>
          <div className="text-2xl font-mono font-semibold text-[#16A34A] tabular-nums mt-1">
            {stats.avgB100 < 10 ? stats.avgB100.toFixed(3) : stats.avgB100.toFixed(1)}{' '}
            <span className="text-xs text-[#64748B] font-normal">kg/h</span>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            Min {stats.minB100 < 10 ? stats.minB100.toFixed(3) : stats.minB100.toFixed(1)} · Max{' '}
            {stats.maxB100 < 10 ? stats.maxB100.toFixed(3) : stats.maxB100.toFixed(1)}
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="text-xs text-[#64748B]">Mean Conversion / FAME Purity</div>
          <div className="text-2xl font-mono font-semibold text-[#2563EB] tabular-nums mt-1">
            {stats.avgConv.toFixed(2)}%
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
            Avg Purity: {stats.avgPurity.toFixed(2)} wt%
          </div>
        </div>
      </div>

      {/* Interactive Trend Inspector */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#172033]">
            Historian Trend — {metricMeta[selectedMetric].label} ({metricMeta[selectedMetric].unit})
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(metricMeta) as Array<keyof typeof metricMeta>).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setSelectedMetric(k)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  selectedMetric === k
                    ? 'bg-[#2563EB] text-white border-[#2563EB] font-medium'
                    : 'bg-[#F7F9FC] text-[#64748B] border-[#E5E7EB] hover:text-[#172033]'
                }`}
              >
                {metricMeta[k].label.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history} margin={{ top: 5, right: 16, left: 0, bottom: 5 }}>
              <CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" />
              <XAxis
                dataKey="timeMin"
                tick={{ fill: '#64748B', fontSize: 10 }}
                tickFormatter={(v) => `${v}m`}
              />
              <YAxis domain={['auto', 'auto']} tick={{ fill: '#64748B', fontSize: 10 }} width={56} />
              <Tooltip
                contentStyle={CHART_TOOLTIP_STYLE}
                formatter={(val) => [
                  `${Number(val).toFixed(3)} ${metricMeta[selectedMetric].unit}`,
                  metricMeta[selectedMetric].label,
                ]}
                labelFormatter={(l) => `t = ${l} min`}
              />
              <Line
                type="monotone"
                dataKey={selectedMetric}
                stroke={metricMeta[selectedMetric].color}
                strokeWidth={2.2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Tabular Historian Log */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#172033]">
            Time-Series Process Log (Most Recent First)
          </h2>
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <span>Display Interval</span>
            <select
              value={sampleStride}
              onChange={(e) => setSampleStride(Number(e.target.value))}
              className="bg-white border border-[#E5E7EB] rounded px-2 py-1 font-mono text-[#172033]"
            >
              <option value={1}>Every sample</option>
              <option value={2}>Every 2nd sample</option>
              <option value={5}>Every 5th sample</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[#64748B] bg-[#F7F9FC] border-y border-[#E5E7EB] sticky top-0">
              <tr>
                <th className="py-2 px-2.5 font-medium">Time (min)</th>
                <th className="py-2 px-2.5 text-right font-medium">R-401 T (°C)</th>
                <th className="py-2 px-2.5 text-right font-medium">P (bar)</th>
                <th className="py-2 px-2.5 text-right font-medium">WCO (kg/h)</th>
                <th className="py-2 px-2.5 text-right font-medium">B100 (kg/h)</th>
                <th className="py-2 px-2.5 text-right font-medium">Conv (%)</th>
                <th className="py-2 px-2.5 text-right font-medium">Fresh MeOH</th>
                <th className="py-2 px-2.5 text-right font-medium">Glycerol</th>
                <th className="py-2 px-2.5 text-right font-medium">Energy (kW)</th>
                <th className="py-2 px-2.5 text-right font-medium">FAME (wt%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] font-mono tabular-nums">
              {displayedRows.map((row, idx) => (
                <tr key={`${row.timeMin}-${idx}`} className="hover:bg-[#F7F9FC]">
                  <td className="py-1.5 px-2.5 font-semibold text-[#2563EB]">{row.timeMin.toFixed(2)}</td>
                  <td className="py-1.5 px-2.5 text-right text-[#D97706]">{row.reactorTemp.toFixed(2)}</td>
                  <td className="py-1.5 px-2.5 text-right text-[#172033]">{row.reactorPressure.toFixed(2)}</td>
                  <td className="py-1.5 px-2.5 text-right text-[#172033]">
                    {row.feedFlow < 10 ? row.feedFlow.toFixed(3) : row.feedFlow.toFixed(1)}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-semibold text-[#16A34A]">
                    {row.biodieselProd < 10 ? row.biodieselProd.toFixed(3) : row.biodieselProd.toFixed(1)}
                  </td>
                  <td className="py-1.5 px-2.5 text-right text-[#172033]">{row.conversionPct.toFixed(2)}</td>
                  <td className="py-1.5 px-2.5 text-right text-[#0891B2]">
                    {row.freshMethanol < 10 ? row.freshMethanol.toFixed(3) : row.freshMethanol.toFixed(1)}
                  </td>
                  <td className="py-1.5 px-2.5 text-right text-[#7C3AED]">
                    {row.glycerolProd < 10 ? row.glycerolProd.toFixed(3) : row.glycerolProd.toFixed(1)}
                  </td>
                  <td className="py-1.5 px-2.5 text-right text-[#DC2626]">{row.totalEnergyKw.toFixed(1)}</td>
                  <td className="py-1.5 px-2.5 text-right text-[#172033]">{row.famePurityPct.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
