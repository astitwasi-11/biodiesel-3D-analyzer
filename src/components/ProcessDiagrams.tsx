import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ProcessConfig, SimulationState, StreamData } from '../simulation/types';

interface PFDViewProps {
  simState: SimulationState;
  config: ProcessConfig;
  selectedTag: string | null;
  onSelectEquipment: (tag: string) => void;
}

const STREAM_COLOR: Record<StreamData['streamType'], string> = {
  process: '#D97706',
  recycle: '#0891B2',
  utility: '#2563EB',
  byproduct: '#7C3AED',
  waste: '#64748B',
};

export const PFDView: React.FC<PFDViewProps> = ({
  simState,
  config,
  selectedTag,
  onSelectEquipment,
}) => {
  const [selectedStreamId, setSelectedStreamId] = useState<string>('S-401');
  const activeStream = simState.streams[selectedStreamId] ?? simState.streams['S-401'];
  const isRunning = simState.runStatus === 'running';

  const fmt = (n: number, dec = 2) =>
    Math.abs(n) < 10 && Math.abs(n) > 0 ? n.toFixed(Math.max(dec, 3)) : n.toFixed(dec);

  const StreamPath: React.FC<{
    id: string;
    d: string;
    labelX: number;
    labelY: number;
  }> = ({ id, d, labelX, labelY }) => {
    const s = simState.streams[id];
    if (!s) return null;
    const isSel = selectedStreamId === id;
    const col = STREAM_COLOR[s.streamType];
    return (
      <g
        className="cursor-pointer group"
        onClick={() => setSelectedStreamId(id)}
      >
        <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
        <path
          d={d}
          fill="none"
          stroke={isSel ? '#2563EB' : col}
          strokeWidth={isSel ? 3.2 : 2.1}
          strokeDasharray={s.streamType === 'recycle' ? '6 4' : undefined}
          markerEnd="url(#pfd-arrow)"
        />
        {isRunning && s.massFlow > 1e-5 && (
          <path
            d={d}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.75}
            strokeWidth={1.3}
            strokeDasharray="4 14"
          >
            <animate
              attributeName="stroke-dashoffset"
              from="18"
              to="0"
              dur="1.4s"
              repeatCount="indefinite"
            />
          </path>
        )}
        <rect
          x={labelX - 24}
          y={labelY - 10}
          width={48}
          height={18}
          rx={3}
          fill={isSel ? '#2563EB' : '#FFFFFF'}
          stroke={isSel ? '#1D4ED8' : col}
          strokeWidth={1.1}
        />
        <text
          x={labelX}
          y={labelY + 2}
          textAnchor="middle"
          fontSize={9.5}
          fontFamily="JetBrains Mono, monospace"
          fontWeight={600}
          fill={isSel ? '#FFFFFF' : '#172033'}
        >
          {id}
        </text>
      </g>
    );
  };

  const UnitBox: React.FC<{
    x: number;
    y: number;
    w: number;
    h: number;
    tag: string;
    unit: string;
    title: string;
    accent: string;
    subline: string;
  }> = ({ x, y, w, h, tag, unit, title, accent, subline }) => {
    const isSel = selectedTag === tag;
    return (
      <g
        className="cursor-pointer"
        onClick={() => onSelectEquipment(tag)}
      >
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={6}
          fill="#FFFFFF"
          stroke={isSel ? '#2563EB' : '#CBD5E1'}
          strokeWidth={isSel ? 2.4 : 1.4}
        />
        <rect x={x} y={y} width={w} height={21} rx={5} fill={accent} fillOpacity={0.12} />
        <line x1={x} y1={y + 21} x2={x + w} y2={y + 21} stroke={accent} strokeOpacity={0.35} strokeWidth={1} />
        <text
          x={x + 8}
          y={y + 14}
          fontSize={10}
          fontFamily="JetBrains Mono, monospace"
          fontWeight={700}
          fill={accent}
        >
          {unit} · {tag}
        </text>
        <text
          x={x + 8}
          y={y + 39}
          fontSize={11}
          fontWeight={600}
          fill="#172033"
        >
          {title}
        </text>
        <text
          x={x + 8}
          y={y + 56}
          fontSize={9.5}
          fontFamily="JetBrains Mono, monospace"
          fill="#64748B"
        >
          {subline}
        </text>
      </g>
    );
  };

  const compEntries = activeStream
    ? [
        { name: 'Triglyceride', val: activeStream.components.triglyceride },
        { name: 'FFA', val: activeStream.components.ffa },
        { name: 'Methanol', val: activeStream.components.methanol },
        { name: 'FAME', val: activeStream.components.fame },
        { name: 'Glycerol', val: activeStream.components.glycerol },
        { name: 'Water', val: activeStream.components.water },
        { name: 'NaOH', val: activeStream.components.naoh },
        { name: 'H2SO4', val: activeStream.components.h2so4 },
        { name: 'Soap', val: activeStream.components.soap },
        { name: 'Impurities', val: activeStream.components.impurities },
        { name: 'Adsorbent', val: activeStream.components.adsorbent },
      ].filter((e) => e.val > 1e-6)
    : [];

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#E5E7EB] pb-3.5">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">
            Process Flow Diagram (PFD)
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Conceptual simulation block &amp; stream diagram · Click any numbered stream or unit block to inspect live calculated properties
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[#D97706] inline-block" /> Process
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 border-t-2 border-dashed border-[#0891B2] inline-block" /> Recycle
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[#2563EB] inline-block" /> Utility
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[#7C3AED] inline-block" /> Byproduct
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[#64748B] inline-block" /> Waste
          </span>
        </div>
      </div>

      {/* Main Interactive SVG PFD */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-3 overflow-x-auto shadow-xs">
        <svg viewBox="0 0 1180 470" className="w-full min-w-[960px] h-auto">
          <defs>
            <marker
              id="pfd-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#475569" />
            </marker>
          </defs>

          {/* Subtle Engineering Drafting Grid */}
          <g stroke="#F1F5F9" strokeWidth={0.9}>
            {Array.from({ length: 24 }).map((_, i) => (
              <line key={`v${i}`} x1={i * 50} y1={0} x2={i * 50} y2={470} />
            ))}
            {Array.from({ length: 10 }).map((_, i) => (
              <line key={`h${i}`} x1={0} y1={i * 50} x2={1180} y2={i * 50} />
            ))}
          </g>

          {/* STREAMS */}
          <StreamPath id="S-101" d="M 18 220 L 62 220" labelX={38} labelY={204} />
          <StreamPath id="S-102" d="M 130 258 L 130 330" labelX={130} labelY={310} />
          <StreamPath id="S-103" d="M 200 220 L 250 220" labelX={225} labelY={204} />
          <StreamPath id="S-203" d="M 320 140 L 320 185" labelX={320} labelY={155} />
          <StreamPath id="S-201" d="M 290 258 L 290 330" labelX={282} labelY={310} />
          <StreamPath id="S-204" d="M 355 258 L 355 330" labelX={362} labelY={310} />
          <StreamPath id="S-202" d="M 390 220 L 448 220" labelX={418} labelY={204} />

          {/* Unit 300 Methanol & Catalyst feeds */}
          <StreamPath id="S-301" d="M 410 42 L 455 42" labelX={426} labelY={26} />
          <StreamPath id="S-302" d="M 410 72 L 455 72" labelX={426} labelY={90} />
          <StreamPath id="S-303" d="M 520 94 L 520 185" labelX={520} labelY={140} />

          {/* Main Train U400 -> U500 -> U600 -> U700 -> U800 -> U900 */}
          <StreamPath id="S-401" d="M 590 220 L 642 220" labelX={616} labelY={204} />
          <StreamPath id="S-501" d="M 768 205 L 822 145" labelX={796} labelY={162} />
          <StreamPath id="S-502" d="M 705 258 L 705 352" labelX={705} labelY={310} />

          {/* Recycle Loop U600 & U1000 -> U300 */}
          <StreamPath id="S-602" d="M 885 100 L 885 45 L 590 45" labelX={745} labelY={45} />
          <StreamPath id="S-1003" d="M 775 375 L 800 375 L 800 62 L 590 62" labelX={775} labelY={280} />

          {/* Downstream Purification & Drying */}
          <StreamPath id="S-603" d="M 948 160 L 948 220 L 976 220" labelX={948} labelY={195} />
          <StreamPath id="S-700" d="M 1035 140 L 1035 185" labelX={1035} labelY={156} />
          <StreamPath id="S-702" d="M 1035 258 L 1035 322" labelX={1035} labelY={295} />
          <StreamPath id="S-701" d="M 1098 220 L 1130 220 L 1130 345 L 1068 345" labelX={1130} labelY={286} />
          <StreamPath id="S-802" d="M 990 412 L 990 455" labelX={990} labelY={442} />
          <StreamPath id="S-801" d="M 948 378 L 892 378" labelX={920} labelY={362} />
          <StreamPath id="S-901" d="M 892 405 L 892 455" labelX={892} labelY={440} />

          {/* Unit 1000 Glycerol */}
          <StreamPath id="S-1001" d="M 595 390 L 642 390" labelX={614} labelY={374} />
          <StreamPath id="S-1002" d="M 678 424 L 678 456" labelX={660} labelY={446} />
          <StreamPath id="S-1004" d="M 735 424 L 735 456" labelX={756} labelY={446} />

          {/* UNIT BLOCKS */}
          <UnitBox
            x={64}
            y={186}
            w={136}
            h={72}
            tag="TK-101"
            unit="U100"
            title="Feed & Preheating"
            accent="#B45309"
            subline={`${fmt(simState.wcoFeedKgH, 1)} kg/h · ${config.preheatTemp}°C`}
          />
          <UnitBox
            x={252}
            y={186}
            w={138}
            h={72}
            tag="R-201"
            unit="U200"
            title="Oil Pretreatment"
            accent="#C2410C"
            subline={
              simState.esterificationConversionPct > 0
                ? `Esterif. ${simState.esterificationConversionPct.toFixed(0)}%`
                : 'Dehydration Only'
            }
          />
          <UnitBox
            x={456}
            y={22}
            w={134}
            h={72}
            tag="M-301"
            unit="U300"
            title="MeOH & Catalyst"
            accent="#0369A1"
            subline={`MR ${simState.actualMolarRatioMeohToOil.toFixed(1)}:1 · NaOH ${config.catalystLoadingWtPct}%`}
          />
          <UnitBox
            x={450}
            y={186}
            w={140}
            h={72}
            tag="R-401"
            unit="U400"
            title="CSTR Reactor"
            accent="#D97706"
            subline={`X=${simState.triglycerideConversionPct.toFixed(1)}% · ${simState.dynamicState.reactorTemp.toFixed(1)}°C`}
          />
          <UnitBox
            x={644}
            y={186}
            w={124}
            h={72}
            tag="V-501"
            unit="U500"
            title="Phase Decanter"
            accent="#A16207"
            subline={`Eff ${simState.equipment.find((e) => e.tag === 'V-501')?.efficiencyPct.toFixed(1)}%`}
          />
          <UnitBox
            x={824}
            y={102}
            w={134}
            h={64}
            tag="C-601"
            unit="U600"
            title="MeOH Recovery"
            accent="#0891B2"
            subline={`Rec ${fmt(simState.recycledMethanolKgH, 1)} kg/h`}
          />
          <UnitBox
            x={978}
            y={186}
            w={120}
            h={72}
            tag="V-701"
            unit="U700"
            title="Purification"
            accent="#2563EB"
            subline={config.purificationMethod.replace('_', ' ')}
          />
          <UnitBox
            x={948}
            y={342}
            w={120}
            h={70}
            tag="V-801"
            unit="U800"
            title="Vacuum Dryer"
            accent="#0F766E"
            subline={`${config.dryingTemp}°C · ${config.dryingPressure} bar`}
          />
          <UnitBox
            x={794}
            y={342}
            w={126}
            h={70}
            tag="TK-901"
            unit="U900"
            title="B100 Storage"
            accent="#16A34A"
            subline={`${fmt(simState.biodieselOutputKgH, 1)} kg/h`}
          />
          <UnitBox
            x={644}
            y={354}
            w={130}
            h={70}
            tag="R-1001"
            unit="U1000"
            title="Glycerol Plant"
            accent="#7C3AED"
            subline={`${fmt(simState.purifiedGlycerolKgH, 1)} kg/h`}
          />
        </svg>
      </div>

      {/* Stream Inspector Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5">
            <div>
              <p className="text-xs font-mono font-semibold text-[#2563EB]">Stream {activeStream.id}</p>
              <h2 className="text-base font-semibold text-[#172033]">{activeStream.name}</h2>
            </div>
            <span className="text-xs font-mono text-[#64748B]">
              {activeStream.fromTag} → {activeStream.toTag}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5">
              <div className="text-[#64748B]">Mass Flow Rate</div>
              <div className="text-lg font-mono font-semibold text-[#172033] tabular-nums mt-0.5">
                {fmt(activeStream.massFlow, 2)}{' '}
                <span className="text-[11px] text-[#64748B] font-normal">kg/h</span>
              </div>
            </div>
            <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5">
              <div className="text-[#64748B]">Volumetric Flow</div>
              <div className="text-lg font-mono font-semibold text-[#172033] tabular-nums mt-0.5">
                {fmt(activeStream.volumetricFlow, 1)}{' '}
                <span className="text-[11px] text-[#64748B] font-normal">L/h</span>
              </div>
            </div>
            <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5">
              <div className="text-[#64748B]">Temperature / Pressure</div>
              <div className="font-mono text-sm font-semibold text-[#D97706] tabular-nums mt-0.5">
                {activeStream.temperature.toFixed(1)} °C · {activeStream.pressure.toFixed(2)} bar
              </div>
            </div>
            <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5">
              <div className="text-[#64748B]">Phase / Enthalpy</div>
              <div className="font-mono text-sm font-semibold text-[#0891B2] tabular-nums mt-0.5">
                {activeStream.phase} · {activeStream.specificEnthalpy.toFixed(1)} kJ/kg
              </div>
            </div>
          </div>

          <div className="pt-2">
            <p className="text-xs font-medium text-[#172033] mb-2">Quick Stream Selector</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.keys(simState.streams).map((sid) => (
                <button
                  key={sid}
                  type="button"
                  onClick={() => setSelectedStreamId(sid)}
                  className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors ${
                    selectedStreamId === sid
                      ? 'bg-[#2563EB] text-white border-[#2563EB] font-semibold'
                      : 'bg-[#F7F9FC] text-[#172033] border-[#E5E7EB] hover:border-[#2563EB]/50'
                  }`}
                >
                  {sid}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5 mb-3">
            <h3 className="text-sm font-semibold text-[#172033]">
              Component Mass Composition — {activeStream.id}
            </h3>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              Density: {activeStream.density.toFixed(1)} kg/m³
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[#64748B] bg-[#F7F9FC] border-y border-[#E5E7EB]">
                <tr>
                  <th className="py-2 px-2.5 font-medium">Component</th>
                  <th className="py-2 px-2.5 text-right font-medium">Mass Flow (kg/h)</th>
                  <th className="py-2 px-2.5 text-right font-medium">Daily (kg/day)</th>
                  <th className="py-2 px-2.5 text-right font-medium">Mass Fraction (wt%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] font-mono tabular-nums">
                {compEntries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-5 text-center text-[#64748B] font-sans">
                      Zero flow on this stream under current configuration.
                    </td>
                  </tr>
                ) : (
                  compEntries.map((row) => {
                    const pct = activeStream.massFlow > 1e-9 ? (row.val / activeStream.massFlow) * 100 : 0;
                    return (
                      <tr key={row.name} className="hover:bg-[#F7F9FC]">
                        <td className="py-2 px-2.5 font-sans font-medium text-[#172033]">{row.name}</td>
                        <td className="py-2 px-2.5 text-right text-[#172033]">{fmt(row.val, 3)}</td>
                        <td className="py-2 px-2.5 text-right text-[#64748B]">{fmt(row.val * 24, 1)}</td>
                        <td className="py-2 px-2.5 text-right font-semibold text-[#2563EB]">{pct.toFixed(2)}%</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

interface PIDViewProps {
  simState: SimulationState;
  onNavigateToControl: () => void;
  onSelectEquipment: (tag: string) => void;
}

export const PIDView: React.FC<PIDViewProps> = ({
  simState,
  onNavigateToControl,
  onSelectEquipment,
}) => {
  const ctrls = simState.controllers;

  const InstrumentBubble: React.FC<{
    cx: number;
    cy: number;
    code: string;
    num: string;
    value?: string;
    fieldMounted?: boolean;
  }> = ({ cx, cy, code, num, value, fieldMounted = false }) => (
    <g className="cursor-pointer" onClick={onNavigateToControl}>
      {!fieldMounted && (
        <rect
          x={cx - 24}
          y={cy - 24}
          width={48}
          height={48}
          fill="#FFFFFF"
          stroke="#2563EB"
          strokeWidth={1.3}
        />
      )}
      <circle
        cx={cx}
        cy={cy}
        r={22}
        fill="#FFFFFF"
        stroke={fieldMounted ? '#64748B' : '#2563EB'}
        strokeWidth={1.5}
      />
      {!fieldMounted && (
        <line x1={cx - 22} y1={cy} x2={cx + 22} y2={cy} stroke="#2563EB" strokeWidth={1} />
      )}
      <text
        x={cx}
        y={cy - 4}
        textAnchor="middle"
        fontSize={10}
        fontFamily="JetBrains Mono, monospace"
        fontWeight={700}
        fill="#172033"
      >
        {code}
      </text>
      <text
        x={cx}
        y={cy + 12}
        textAnchor="middle"
        fontSize={9}
        fontFamily="JetBrains Mono, monospace"
        fontWeight={600}
        fill="#2563EB"
      >
        {num}
      </text>
      {value && (
        <text
          x={cx}
          y={cy + 36}
          textAnchor="middle"
          fontSize={9.5}
          fontFamily="JetBrains Mono, monospace"
          fontWeight={600}
          fill="#D97706"
        >
          {value}
        </text>
      )}
    </g>
  );

  const ControlValve: React.FC<{ cx: number; cy: number; tag: string; op: number }> = ({
    cx,
    cy,
    tag,
    op,
  }) => (
    <g>
      <polygon
        points={`${cx - 12},${cy - 8} ${cx},${cy} ${cx - 12},${cy + 8}`}
        fill="#FFFFFF"
        stroke="#D97706"
        strokeWidth={1.6}
      />
      <polygon
        points={`${cx + 12},${cy - 8} ${cx},${cy} ${cx + 12},${cy + 8}`}
        fill="#FFFFFF"
        stroke="#D97706"
        strokeWidth={1.6}
      />
      <line x1={cx} y1={cy} x2={cx} y2={cy - 18} stroke="#D97706" strokeWidth={1.6} />
      <path d={`M ${cx - 10} ${cy - 18} A 10 10 0 0 1 ${cx + 10} ${cy - 18} Z`} fill="#D97706" />
      <text
        x={cx}
        y={cy + 20}
        textAnchor="middle"
        fontSize={9}
        fontFamily="JetBrains Mono, monospace"
        fontWeight={600}
        fill="#172033"
      >
        {tag} ({op.toFixed(0)}%)
      </text>
    </g>
  );

  return (
    <div className="h-full overflow-y-auto bg-[#F7F9FC] p-6 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#E5E7EB] pb-3.5">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">
            Piping &amp; Instrumentation Diagram (P&amp;ID)
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            ISA-5.1 Conceptual Simulation Control Loops — For virtual process engineering study only (not an Issued-For-Construction drawing)
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateToControl}
          className="px-3.5 py-1.5 text-xs font-medium bg-[#2563EB] text-white rounded-md hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
        >
          Open DCS PID Tuning
        </button>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-lg p-3 overflow-x-auto shadow-xs">
        <svg viewBox="0 0 1120 470" className="w-full min-w-[920px] h-auto">
          {/* Light Drafting Grid */}
          <g stroke="#F1F5F9" strokeWidth={0.9}>
            {Array.from({ length: 23 }).map((_, i) => (
              <line key={`pv${i}`} x1={i * 50} y1={0} x2={i * 50} y2={470} />
            ))}
            {Array.from({ length: 10 }).map((_, i) => (
              <line key={`ph${i}`} x1={0} y1={i * 50} x2={1120} y2={i * 50} />
            ))}
          </g>

          {/* Process Lines (Heavy Solid Dark Engineering Lines) */}
          <g stroke="#172033" strokeWidth={2.4} fill="none">
            {/* WCO Feed to P-101 -> FV-101 -> R-401 */}
            <path d="M 40 280 L 140 280 L 290 280 L 385 280 L 385 215 L 450 215" />
            {/* Methoxide Feed to R-401 */}
            <path d="M 320 95 L 470 95 L 470 165" stroke="#0891B2" />
            {/* Reactor Jacket Steam Line */}
            <path d="M 415 350 L 455 350 L 455 305" stroke="#EA580C" />
            {/* Reactor Discharge LV-401 -> V-501 */}
            <path d="M 520 335 L 520 385 L 675 385 L 675 265 L 720 265" />
            {/* V-501 Biodiesel -> C-601 */}
            <path d="M 855 245 L 920 245 L 920 205 L 950 205" />
            {/* C-601 Overhead Recycle */}
            <path d="M 995 100 L 995 55 L 360 55 L 360 95" stroke="#0891B2" strokeDasharray="8 4" />
            {/* C-601 Reboiler Steam */}
            <path d="M 1035 350 L 1035 285 L 1020 285" stroke="#EA580C" />
          </g>

          {/* Dashed Instrument Signal Lines (ISA Electronic Signal) */}
          <g stroke="#2563EB" strokeWidth={1.3} strokeDasharray="4 4" fill="none">
            <path d="M 190 280 L 190 195 L 250 195" />
            <path d="M 250 195 L 285 195 L 285 262" />
            <path d="M 250 155 L 140 155 L 140 255" />
            {/* TIC-401 -> TV-401 */}
            <path d="M 555 235 L 605 235 L 605 155" />
            <path d="M 605 155 L 375 155 L 375 350 L 420 350" />
            {/* LIC-401 -> LV-401 */}
            <path d="M 555 285 L 620 285 L 620 365" />
            {/* PIC-401 -> PV-401 */}
            <path d="M 520 165 L 520 105 L 600 105" />
            {/* TIC-601 -> TV-601 */}
            <path d="M 1030 165 L 1075 165 L 1075 350 L 1045 350" />
          </g>

          {/* P-101 Centrifugal Pump Symbol */}
          <g className="cursor-pointer" onClick={() => onSelectEquipment('P-101')}>
            <circle cx={140} cy={280} r={20} fill="#FFFFFF" stroke="#D97706" strokeWidth={2} />
            <polygon points="133,268 153,280 133,292" fill="#D97706" />
            <text x={140} y={316} textAnchor="middle" fontSize={10} fontFamily="JetBrains Mono" fontWeight={600} fill="#172033">
              P-101 (VFD)
            </text>
          </g>

          {/* R-401 Jacketed CSTR Reactor */}
          <g className="cursor-pointer" onClick={() => onSelectEquipment('R-401')}>
            <rect x={445} y={168} width={110} height={158} rx={18} fill="#FFFFFF" stroke="#D97706" strokeWidth={2.2} />
            {/* Jacket outline */}
            <path d="M 439 205 L 439 315 Q 500 342 561 315 L 561 205" fill="none" stroke="#EA580C" strokeWidth={2} />
            {/* Agitator */}
            <line x1={500} y1={142} x2={500} y2={292} stroke="#475569" strokeWidth={2} />
            <rect x={488} y={122} width={24} height={20} fill="#2563EB" stroke="#1D4ED8" rx={2} />
            <line x1={472} y1={280} x2={528} y2={280} stroke="#D97706" strokeWidth={3} />
            <text x={500} y={222} textAnchor="middle" fontSize={11} fontFamily="JetBrains Mono" fontWeight={700} fill="#172033">
              R-401
            </text>
            <text x={500} y={240} textAnchor="middle" fontSize={9.5} fontFamily="JetBrains Mono" fontWeight={600} fill="#D97706">
              CSTR ({simState.triglycerideConversionPct.toFixed(1)}%)
            </text>
          </g>

          {/* V-501 Horizontal Gravity Decanter */}
          <g className="cursor-pointer" onClick={() => onSelectEquipment('V-501')}>
            <rect x={720} y={220} width={135} height={74} rx={24} fill="#FFFFFF" stroke="#B45309" strokeWidth={2} />
            <line x1={728} y1={268} x2={847} y2={268} stroke="#7C3AED" strokeWidth={1.6} strokeDasharray="3 3" />
            <text x={788} y={252} textAnchor="middle" fontSize={11} fontFamily="JetBrains Mono" fontWeight={700} fill="#172033">
              V-501 Decanter
            </text>
            <text x={788} y={282} textAnchor="middle" fontSize={9} fontFamily="JetBrains Mono" fontWeight={600} fill="#7C3AED">
              Interface {simState.dynamicState.decanterInterfacePct.toFixed(0)}%
            </text>
          </g>

          {/* C-601 Vacuum Methanol Column */}
          <g className="cursor-pointer" onClick={() => onSelectEquipment('C-601')}>
            <rect x={950} y={102} width={72} height={205} rx={22} fill="#FFFFFF" stroke="#0891B2" strokeWidth={2} />
            {[145, 175, 205, 235, 265].map((y) => (
              <line key={y} x1={956} y1={y} x2={1016} y2={y} stroke="#CBD5E1" strokeWidth={1.3} strokeDasharray="5 3" />
            ))}
            <text x={986} y={195} textAnchor="middle" fontSize={10.5} fontFamily="JetBrains Mono" fontWeight={700} fill="#172033">
              C-601
            </text>
            <text x={986} y={215} textAnchor="middle" fontSize={9} fontFamily="JetBrains Mono" fontWeight={600} fill="#0891B2">
              {simState.dynamicState.evaporatorTemp.toFixed(1)}°C
            </text>
          </g>

          {/* Control Valves */}
          <ControlValve cx={285} cy={280} tag="FV-101" op={ctrls.FIC101?.output ?? 50} />
          <ControlValve cx={420} cy={350} tag="TV-401" op={ctrls.TIC401?.output ?? 50} />
          <ControlValve cx={620} cy={385} tag="LV-401" op={ctrls.LIC401?.output ?? 50} />
          <ControlValve cx={1035} cy={350} tag="TV-601" op={ctrls.TIC601?.output ?? 50} />

          {/* ISA-5.1 Instrument Bubbles */}
          <InstrumentBubble cx={190} cy={235} code="FT" num="101" fieldMounted />
          <InstrumentBubble
            cx={250}
            cy={165}
            code="FIC"
            num="101"
            value={`${(ctrls.FIC101?.pv ?? 0).toFixed(1)} kg/h`}
          />
          <InstrumentBubble
            cx={140}
            cy={155}
            code="SC"
            num="101"
            value={`${(ctrls.SC101?.pv ?? 0).toFixed(0)}%`}
          />
          <InstrumentBubble
            cx={605}
            cy={155}
            code="TIC"
            num="401"
            value={`${(ctrls.TIC401?.pv ?? 0).toFixed(1)}°C`}
          />
          <InstrumentBubble
            cx={620}
            cy={285}
            code="LIC"
            num="401"
            value={`${(ctrls.LIC401?.pv ?? 0).toFixed(1)}%`}
          />
          <InstrumentBubble
            cx={600}
            cy={95}
            code="PIC"
            num="401"
            value={`${(ctrls.PIC401?.pv ?? 0).toFixed(2)} bar`}
          />
          <InstrumentBubble
            cx={1075}
            cy={165}
            code="TIC"
            num="601"
            value={`${(ctrls.TIC601?.pv ?? 0).toFixed(1)}°C`}
          />
          <InstrumentBubble
            cx={865}
            cy={145}
            code="AT"
            num="901"
            value={`FAME ${(simState.quality[0]?.calculatedValue ?? 96).toFixed(1)}%`}
          />
        </svg>
      </div>

      {/* Live Instrument Loop Register Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-xs">
        <h2 className="text-sm font-semibold text-[#172033] mb-3">
          Active Instrumentation &amp; Control Loop Register
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[#64748B] bg-[#F7F9FC] border-y border-[#E5E7EB]">
              <tr>
                <th className="py-2 px-2.5 font-medium">Loop Tag</th>
                <th className="py-2 px-2.5 font-medium">Service</th>
                <th className="py-2 px-2.5 font-medium">Final Control Element</th>
                <th className="py-2 px-2.5 font-medium">Mode</th>
                <th className="py-2 px-2.5 text-right font-medium">Setpoint (SP)</th>
                <th className="py-2 px-2.5 text-right font-medium">Process Var (PV)</th>
                <th className="py-2 px-2.5 text-right font-medium">Valve / OP (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] font-mono tabular-nums">
              {Object.values(ctrls).map((c) => (
                <tr key={c.id} className="hover:bg-[#F7F9FC]">
                  <td className="py-2 px-2.5 text-[#2563EB] font-semibold">{c.tag}</td>
                  <td className="py-2 px-2.5 font-sans font-medium text-[#172033]">{c.name}</td>
                  <td className="py-2 px-2.5 font-sans text-[#64748B]">{c.actuatorTag}</td>
                  <td className="py-2 px-2.5 text-[#D97706] font-semibold">{c.mode}</td>
                  <td className="py-2 px-2.5 text-right text-[#172033]">
                    {c.setpoint.toFixed(2)} {c.units}
                  </td>
                  <td className="py-2 px-2.5 text-right font-semibold text-[#16A34A]">
                    {c.pv.toFixed(2)} {c.units}
                  </td>
                  <td className="py-2 px-2.5 text-right text-[#172033]">{c.output.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer };
