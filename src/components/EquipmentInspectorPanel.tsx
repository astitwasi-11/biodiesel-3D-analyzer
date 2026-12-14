import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Compass,
  MapPin,
  X,
} from 'lucide-react';
import { UNIT_DOCS } from '../simulation/constants';
import { EquipmentItem, ProcessUnitCode, SimulationState, StreamData } from '../simulation/types';

interface InspectorProps {
  simState: SimulationState;
  selectedTag: string | null;
  onSelectTag: (tag: string | null) => void;
  onLocateIn3D: (eq: EquipmentItem) => void;
  onInspectInCad: (eq: EquipmentItem) => void;
  onClosePanel?: () => void;
}

type SectionKey =
  | 'ident'
  | 'live'
  | 'perf'
  | 'mech'
  | 'model'
  | 'streams'
  | 'connected';

const UNIT_ORDER: ProcessUnitCode[] = [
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

export const EquipmentInspectorPanel: React.FC<InspectorProps> = ({
  simState,
  selectedTag,
  onSelectTag,
  onLocateIn3D,
  onInspectInCad,
  onClosePanel,
}) => {
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    ident: true,
    live: true,
    perf: true,
    mech: false,
    model: false,
    streams: false,
    connected: false,
  });

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const eq =
    simState.equipment.find((e) => e.tag === selectedTag) ??
    simState.equipment.find((e) => e.tag === 'R-401') ??
    simState.equipment[0];

  const connectedStreams = useMemo(() => {
    if (!eq) return { inlets: [] as StreamData[], outlets: [] as StreamData[], recycles: [] as StreamData[] };
    const all = Object.values(simState.streams);
    const inlets = all.filter(
      (s) => (s.toTag === eq.tag || s.toUnit === eq.unit) && s.streamType !== 'recycle'
    );
    const outlets = all.filter(
      (s) => (s.fromTag === eq.tag || s.fromUnit === eq.unit) && s.streamType !== 'recycle'
    );
    const recycles = all.filter(
      (s) =>
        s.streamType === 'recycle' &&
        (s.fromTag === eq.tag || s.toTag === eq.tag || s.fromUnit === eq.unit || s.toUnit === eq.unit)
    );
    return { inlets, outlets, recycles };
  }, [eq, simState.streams]);

  const connectedEquipment = useMemo(() => {
    if (!eq) return { upstream: [] as EquipmentItem[], downstream: [] as EquipmentItem[] };
    const idx = UNIT_ORDER.indexOf(eq.unit);
    const upUnits = new Set<ProcessUnitCode>();
    const downUnits = new Set<ProcessUnitCode>();
    Object.values(simState.streams).forEach((s) => {
      if (s.toUnit === eq.unit && s.fromUnit !== 'BATTERY_IN' && s.fromUnit !== eq.unit) {
        upUnits.add(s.fromUnit);
      }
      if (s.fromUnit === eq.unit && s.toUnit !== 'BATTERY_OUT' && s.toUnit !== eq.unit) {
        downUnits.add(s.toUnit);
      }
    });
    if (upUnits.size === 0 && idx > 0) upUnits.add(UNIT_ORDER[idx - 1]);
    if (downUnits.size === 0 && idx < UNIT_ORDER.length - 1) downUnits.add(UNIT_ORDER[idx + 1]);

    const upstream = simState.equipment.filter((e) => e.tag !== eq.tag && upUnits.has(e.unit)).slice(0, 6);
    const downstream = simState.equipment.filter((e) => e.tag !== eq.tag && downUnits.has(e.unit)).slice(0, 6);
    return { upstream, downstream };
  }, [eq, simState.equipment, simState.streams]);

  if (!eq) return null;

  const unitDoc = UNIT_DOCS[eq.unit];
  const statusStyle =
    eq.status === 'Alarm'
      ? 'text-[#DC2626]'
      : eq.status === 'Warning'
        ? 'text-[#D97706]'
        : eq.status === 'Bypassed' || eq.status === 'Standby'
          ? 'text-[#64748B]'
          : 'text-[#16A34A]';

  const fmtFlow = (v: number) => (v < 10 ? v.toFixed(3) : v.toFixed(1));

  const AccordionHeader: React.FC<{ k: SectionKey; title: string; meta?: string }> = ({
    k,
    title,
    meta,
  }) => (
    <button
      type="button"
      onClick={() => toggleSection(k)}
      className="w-full flex items-center justify-between py-2.5 px-3 text-left bg-[#F7F9FC] hover:bg-slate-100 border-b border-[#E5E7EB] transition-colors"
    >
      <span className="flex items-center gap-1.5 text-xs font-semibold text-[#172033]">
        {openSections[k] ? (
          <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-[#64748B]" />
        )}
        {title}
      </span>
      {meta && <span className="text-[11px] font-mono text-[#64748B]">{meta}</span>}
    </button>
  );

  return (
    <aside className="w-80 xl:w-88 shrink-0 bg-[#FFFFFF] border-l border-[#E5E7EB] flex flex-col h-full overflow-hidden no-print">
      {/* Top Panel Header */}
      <div className="px-4 py-3 border-b border-[#E5E7EB] bg-[#FFFFFF]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-mono">
              <span className="text-[#2563EB] font-semibold">{eq.tag}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-[#64748B]">{eq.unit}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className={`font-semibold ${statusStyle}`}>{eq.status}</span>
            </div>
            <h2 className="text-sm font-semibold text-[#172033] truncate mt-0.5">{eq.name}</h2>
          </div>
          {onClosePanel && (
            <button
              type="button"
              onClick={onClosePanel}
              title="Close Equipment Panel"
              className="p-1 rounded text-[#64748B] hover:text-[#172033] hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Direct 3D & CAD Inspection Buttons */}
        <div className="flex items-center gap-1.5 mt-2.5">
          <button
            type="button"
            onClick={() => onInspectInCad(eq)}
            className="flex-1 py-1.5 px-2.5 text-[11px] font-semibold bg-[#2563EB] hover:bg-blue-700 text-white rounded inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Compass className="w-3.5 h-3.5" />
            CAD Inspection
          </button>
          <button
            type="button"
            onClick={() => onLocateIn3D(eq)}
            className="py-1.5 px-2.5 text-[11px] font-medium bg-[#F7F9FC] hover:bg-slate-100 text-[#172033] border border-[#E5E7EB] rounded inline-flex items-center gap-1 whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5 text-[#2563EB]" />
            Locate
          </button>
        </div>
      </div>

      {/* Scrollable Structured Accordion Body */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#E5E7EB] text-xs">
        {/* 1. EQUIPMENT IDENTIFICATION */}
        <div>
          <AccordionHeader k="ident" title="Equipment Identification" meta={eq.tag} />
          {openSections.ident && (
            <dl className="p-3.5 space-y-1.5 bg-white text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Equipment Tag</dt>
                <dd className="font-mono font-semibold text-[#2563EB]">{eq.tag}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Equipment Name</dt>
                <dd className="text-[#172033] font-medium text-right">{eq.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Category</dt>
                <dd className="text-[#172033] text-right">{eq.type}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Process Unit</dt>
                <dd className="text-[#172033] text-right">
                  {eq.unit} — {unitDoc.shortName}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Operating Status</dt>
                <dd className={`font-semibold ${statusStyle}`}>{eq.status}</dd>
              </div>
            </dl>
          )}
        </div>

        {/* 2. LIVE OPERATING CONDITIONS */}
        <div>
          <AccordionHeader
            k="live"
            title="Live Operating Conditions"
            meta={`${eq.temperature.toFixed(1)}°C`}
          />
          {openSections.live && (
            <div className="p-3.5 grid grid-cols-2 gap-2.5 bg-white font-mono tabular-nums">
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded p-2.5">
                <div className="text-[10px] font-sans text-[#64748B]">Temperature</div>
                <div className="text-sm font-semibold text-[#172033] mt-0.5">
                  {eq.temperature.toFixed(1)} <span className="text-[10px] text-[#64748B]">°C</span>
                </div>
              </div>
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded p-2.5">
                <div className="text-[10px] font-sans text-[#64748B]">Pressure</div>
                <div className="text-sm font-semibold text-[#0891B2] mt-0.5">
                  {eq.pressure.toFixed(2)} <span className="text-[10px] text-[#64748B]">bar</span>
                </div>
              </div>
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded p-2.5">
                <div className="text-[10px] font-sans text-[#64748B]">Mass Flow</div>
                <div className="text-sm font-semibold text-[#172033] mt-0.5">
                  {fmtFlow(eq.flowRate)} <span className="text-[10px] text-[#64748B]">kg/h</span>
                </div>
              </div>
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded p-2.5">
                <div className="text-[10px] font-sans text-[#64748B]">Liquid Level</div>
                <div className="text-sm font-semibold text-[#2563EB] mt-0.5">
                  {eq.levelPct.toFixed(1)} <span className="text-[10px] text-[#64748B]">%</span>
                </div>
              </div>
              <div className="col-span-2 bg-[#F7F9FC] border border-[#E5E7EB] rounded p-2.5 flex items-center justify-between">
                <span className="text-[11px] font-sans text-[#64748B]">
                  {eq.dutyKw > 0.01 ? 'Thermal Heat Duty' : 'Electrical Power Consumption'}
                </span>
                <span className="text-sm font-semibold text-[#172033]">
                  {eq.dutyKw > 0.01 ? `${eq.dutyKw.toFixed(2)} kW (th)` : `${eq.powerKw.toFixed(2)} kW (e)`}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 3. PERFORMANCE */}
        <div>
          <AccordionHeader k="perf" title="Performance" meta={`${eq.efficiencyPct.toFixed(0)}%`} />
          {openSections.perf && (
            <div className="p-3.5 space-y-3 bg-white">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#64748B]">Capacity Utilization</span>
                  <span className="font-mono font-medium text-[#172033] tabular-nums">
                    {eq.utilizationPct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded overflow-hidden">
                  <div
                    className={`h-full ${eq.utilizationPct > 100 ? 'bg-[#DC2626]' : 'bg-[#2563EB]'}`}
                    style={{ width: `${Math.min(100, eq.utilizationPct)}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#64748B]">Operating Efficiency</span>
                  <span className="font-mono font-medium text-[#16A34A] tabular-nums">
                    {eq.efficiencyPct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded overflow-hidden">
                  <div
                    className="h-full bg-[#16A34A]"
                    style={{ width: `${Math.min(100, eq.efficiencyPct)}%` }}
                  />
                </div>
              </div>
              <div className="flex justify-between text-[11px] pt-1 border-t border-slate-100">
                <span className="text-[#64748B]">Operating Load</span>
                <span className="font-mono text-[#172033]">
                  {eq.operatingCapacity < 10
                    ? eq.operatingCapacity.toFixed(3)
                    : eq.operatingCapacity.toFixed(1)}{' '}
                  / {eq.designCapacity < 10 ? eq.designCapacity.toFixed(3) : eq.designCapacity.toFixed(1)}{' '}
                  {eq.designCapacityUnit}
                </span>
              </div>

              {eq.tag === 'R-401' && (
                <div className="bg-blue-50/70 border border-blue-200 rounded p-2.5 space-y-1.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold text-blue-800">Triglyceride Conversion</span>
                    <span className="font-mono font-semibold text-[#16A34A]">
                      {simState.triglycerideConversionPct.toFixed(2)}%
                    </span>
                  </div>
                  <div className="h-1.5 bg-blue-100 rounded overflow-hidden">
                    <div
                      className="h-full bg-[#16A34A]"
                      style={{ width: `${Math.min(100, simState.triglycerideConversionPct)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. MECHANICAL SPECIFICATIONS */}
        <div>
          <AccordionHeader k="mech" title="Mechanical Specifications" />
          {openSections.mech && (
            <dl className="p-3.5 space-y-1.5 bg-white">
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Design Capacity</dt>
                <dd className="font-mono text-[#172033]">
                  {eq.designCapacity < 10 ? eq.designCapacity.toFixed(3) : eq.designCapacity.toFixed(1)}{' '}
                  {eq.designCapacityUnit}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Dimensions</dt>
                <dd className="font-mono text-[#172033] text-right">{eq.dimensions}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Metallurgy</dt>
                <dd className="text-[#172033] text-right">{eq.materialOfConstruction}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#64748B]">Operating Limits</dt>
                <dd className="font-mono text-[#172033] text-right">{eq.operatingLimits}</dd>
              </div>
            </dl>
          )}
        </div>

        {/* 5. ENGINEERING MODEL */}
        <div>
          <AccordionHeader k="model" title="Engineering Model" />
          {openSections.model && (
            <div className="p-3.5 space-y-2.5 bg-white">
              <div className="bg-[#F7F9FC] border border-[#E5E7EB] rounded p-2 font-mono text-[11px] text-[#2563EB] break-words">
                {eq.governingEquation}
              </div>
              <p className="text-[#172033] leading-relaxed">{eq.notes}</p>
              <ul className="list-disc pl-4 text-[11px] text-[#64748B] space-y-1">
                {eq.assumptions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* 6. CONNECTED STREAMS */}
        <div>
          <AccordionHeader
            k="streams"
            title="Connected Streams"
            meta={`${connectedStreams.inlets.length + connectedStreams.outlets.length + connectedStreams.recycles.length}`}
          />
          {openSections.streams && (
            <div className="p-3.5 space-y-3 bg-white text-[11px]">
              {[
                { label: 'Inlet Streams', list: connectedStreams.inlets, color: 'text-[#2563EB]' },
                { label: 'Outlet Streams', list: connectedStreams.outlets, color: 'text-[#16A34A]' },
                { label: 'Recycle Connections', list: connectedStreams.recycles, color: 'text-[#0891B2]' },
              ].map((grp) => (
                <div key={grp.label}>
                  <div className="text-[10px] font-semibold text-[#64748B] mb-1">{grp.label}</div>
                  {grp.list.length === 0 ? (
                    <div className="text-slate-400 italic">None directly connected</div>
                  ) : (
                    <div className="space-y-1">
                      {grp.list.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between bg-[#F7F9FC] border border-[#E5E7EB] rounded px-2 py-1"
                        >
                          <span className="truncate">
                            <strong className={`font-mono ${grp.color}`}>{s.id}</strong>{' '}
                            <span className="text-[#172033]">{s.name}</span>
                          </span>
                          <span className="font-mono text-[#64748B] shrink-0 ml-2">
                            {fmtFlow(s.massFlow)} kg/h
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 7. CONNECTED EQUIPMENT */}
        <div>
          <AccordionHeader k="connected" title="Connected Equipment" />
          {openSections.connected && (
            <div className="p-3.5 space-y-3 bg-white text-[11px]">
              <div>
                <div className="text-[10px] font-semibold text-[#64748B] mb-1.5">Upstream Equipment</div>
                <div className="flex flex-wrap gap-1.5">
                  {connectedEquipment.upstream.length === 0 ? (
                    <span className="text-slate-400 italic">Plant battery limit feed</span>
                  ) : (
                    connectedEquipment.upstream.map((item) => (
                      <button
                        key={item.tag}
                        type="button"
                        onClick={() => onSelectTag(item.tag)}
                        className="px-2 py-1 font-mono bg-[#F7F9FC] hover:bg-blue-50 hover:border-blue-300 text-[#172033] border border-[#E5E7EB] rounded"
                      >
                        {item.tag} ({item.unit})
                      </button>
                    ))
                  )}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-[#64748B] mb-1.5">Downstream Equipment</div>
                <div className="flex flex-wrap gap-1.5">
                  {connectedEquipment.downstream.length === 0 ? (
                    <span className="text-slate-400 italic">Final dispatch / battery limit</span>
                  ) : (
                    connectedEquipment.downstream.map((item) => (
                      <button
                        key={item.tag}
                        type="button"
                        onClick={() => onSelectTag(item.tag)}
                        className="px-2 py-1 font-mono bg-[#F7F9FC] hover:bg-blue-50 hover:border-blue-300 text-[#172033] border border-[#E5E7EB] rounded"
                      >
                        {item.tag} ({item.unit})
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
