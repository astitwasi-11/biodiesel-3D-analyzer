import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Box,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Cpu,
  FileText,
  Flame,
  Gauge,
  GitBranch,
  History,
  Layers,
  LayoutDashboard,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Scale,
  Settings,
  ShieldCheck,
  Sliders,
  Square,
  StepForward,
  Wrench,
} from 'lucide-react';
import {
  LineChart,
  Line,
  ResponsiveContainer,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  BUILTIN_SCENARIOS,
  UNIT_DOCS,
  createIndustrialBaselineConfig,
} from './simulation/constants';
import { solvePlant, stepSimulation } from './simulation/engine';
import {
  EquipmentItem,
  NavPageId,
  PIDControllerConfig,
  ProcessConfig,
  ProcessUnitCode,
  ScenarioDefinition,
  SimulationState,
  UnitSystem,
} from './simulation/types';
import { Plant3DCanvas, VisualMode3D } from './components/Plant3DCanvas';
import { PFDView, PIDView } from './components/ProcessDiagrams';
import {
  EnergyAnalysisView,
  EquipmentLibraryView,
  HistoricalDataView,
  MaterialBalanceView,
  SimulationCenterView,
} from './components/SimulationAndBalances';
import {
  InputConfigurationView,
  ProcessControlView,
} from './components/InputsAndControl';
import {
  ProductQualityView,
  ScenarioManagerView,
} from './components/QualityAndScenarios';
import {
  PlantOverviewView,
  ReportsAndValidationView,
  SettingsView,
} from './components/OverviewReportsSettings';
import { EquipmentInspectorPanel } from './components/EquipmentInspectorPanel';

const STORAGE_KEY_SCENARIOS = 'bioplant3d_custom_scenarios_v1';

function loadSavedCustomScenarios(): ScenarioDefinition[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SCENARIOS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

type NavCategoryKey = 'workspace' | 'simulation' | 'engineering' | 'management';

interface NavCategory {
  key: NavCategoryKey;
  title: string;
  items: Array<{
    id: NavPageId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_CATEGORIES: NavCategory[] = [
  {
    key: 'workspace',
    title: 'PLANT WORKSPACE',
    items: [
      { id: 'overview', label: 'Plant Overview', icon: LayoutDashboard },
      { id: 'plant3d', label: '3D Plant Explorer', icon: Box },
      { id: 'pfd', label: 'Process Flow Diagram', icon: GitBranch },
      { id: 'pid', label: 'P&ID', icon: Cpu },
    ],
  },
  {
    key: 'simulation',
    title: 'SIMULATION',
    items: [
      { id: 'simulation', label: 'Simulation Center', icon: Activity },
      { id: 'inputs', label: 'Input Configuration', icon: Sliders },
      { id: 'scenarios', label: 'Scenario Manager', icon: Layers },
      { id: 'control', label: 'Process Control', icon: Gauge },
    ],
  },
  {
    key: 'engineering',
    title: 'ENGINEERING',
    items: [
      { id: 'equipment', label: 'Equipment Library', icon: Wrench },
      { id: 'material', label: 'Material Balance', icon: Scale },
      { id: 'energy', label: 'Energy Analysis', icon: Flame },
      { id: 'quality', label: 'Product Quality', icon: ShieldCheck },
    ],
  },
  {
    key: 'management',
    title: 'MANAGEMENT',
    items: [
      { id: 'reports', label: 'Reports', icon: FileText },
      { id: 'history', label: 'Historical Data', icon: History },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

type BottomTrendMetric = 'reactorTemp' | 'reactorPressure' | 'biodieselProd' | 'conversionPct';

const BOTTOM_TREND_META: Record<
  BottomTrendMetric,
  { label: string; shortLabel: string; unit: string; color: string }
> = {
  reactorTemp: { label: 'Reactor Temp', shortLabel: 'Temp', unit: '°C', color: '#D97706' },
  reactorPressure: { label: 'Reactor Press', shortLabel: 'Press', unit: 'bar', color: '#2563EB' },
  biodieselProd: { label: 'B100 Output', shortLabel: 'Output', unit: 'kg/h', color: '#16A34A' },
  conversionPct: { label: 'TG Conversion', shortLabel: 'Conv', unit: '%', color: '#0891B2' },
};

export default function App() {
  const [activePage, setActivePage] = useState<NavPageId>('plant3d');
  const [customScenarios, setCustomScenarios] = useState<ScenarioDefinition[]>(() =>
    loadSavedCustomScenarios()
  );
  const [activeScenarioId, setActiveScenarioId] = useState<string>('industrial-baseline');
  const [config, setConfig] = useState<ProcessConfig>(() => createIndustrialBaselineConfig());
  const [simState, setSimState] = useState<SimulationState>(() => {
    const initialCfg = createIndustrialBaselineConfig();
    let s = solvePlant(initialCfg);
    for (let i = 0; i < 12; i++) {
      s = stepSimulation(initialCfg, s);
    }
    return { ...s, runStatus: 'running', speedMultiplier: 2 };
  });

  const [selectedTag, setSelectedTag] = useState<string | null>('R-401');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [openCategories, setOpenCategories] = useState<Record<NavCategoryKey, boolean>>({
    workspace: true,
    simulation: true,
    engineering: true,
    management: true,
  });
  const [showUnitsJump, setShowUnitsJump] = useState(false);

  const [showInspector, setShowInspector] = useState(true);
  const [showBottomTray, setShowBottomTray] = useState(true);
  const [bottomTrendMetric, setBottomTrendMetric] = useState<BottomTrendMetric>('reactorTemp');
  const [unitSystem, setUnitSystem] = useState<UnitSystem>('SI_HR');

  const [visualMode3D, setVisualMode3D] = useState<VisualMode3D>('industrial');
  const [isFullscreen3D, setIsFullscreen3D] = useState(false);

  const [focus3DRequest, setFocus3DRequest] = useState<{
    pos: [number, number, number];
    target: [number, number, number];
    nonce: number;
  } | null>(null);

  const allScenarios = [...BUILTIN_SCENARIOS, ...customScenarios];
  const activeScenario = allScenarios.find((s) => s.id === activeScenarioId);

  // Persist custom scenarios locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SCENARIOS, JSON.stringify(customScenarios));
    } catch {
      // Ignore storage quota issues
    }
  }, [customScenarios]);

  // Sync native browser Fullscreen API & Escape key fallback with isFullscreen3D
  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen3D(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen3D) {
        setIsFullscreen3D(false);
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen3D]);

  const handleToggleFullscreen = useCallback((enter: boolean) => {
    if (enter) {
      setActivePage('plant3d');
      setIsFullscreen3D(true);
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {
          // Graceful viewport-filling immersive fallback when iframe restricts native fullscreen
        });
      }
    } else {
      setIsFullscreen3D(false);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
  }, []);

  // Real-Time Dynamic Simulation Scheduler
  useEffect(() => {
    if (simState.runStatus !== 'running') return;
    const intervalMs = Math.max(220, Math.round(1100 / Math.max(0.5, simState.speedMultiplier)));
    const timer = window.setInterval(() => {
      setSimState((prev) => stepSimulation(config, prev));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [simState.runStatus, simState.speedMultiplier, config]);

  const handleUpdateConfig = useCallback((partial: Partial<ProcessConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...partial };
      setSimState((prevSim) =>
        solvePlant(next, prevSim, {
          reactorTemp: partial.reactorTemp ?? prevSim.dynamicState.reactorTemp,
          reactorPressure: partial.reactorPressure ?? prevSim.dynamicState.reactorPressure,
          actualFeedFlow: partial.wcoFeedRate ?? prevSim.dynamicState.actualFeedFlow,
          evaporatorTemp: partial.evaporatorTemp ?? prevSim.dynamicState.evaporatorTemp,
        })
      );
      return next;
    });
  }, []);

  const handleReplaceConfig = useCallback((nextCfg: ProcessConfig) => {
    setConfig(nextCfg);
    setSimState((prevSim) => {
      let fresh = solvePlant(nextCfg, undefined, {
        reactorTemp: nextCfg.reactorTemp,
        reactorPressure: nextCfg.reactorPressure,
        actualFeedFlow: nextCfg.wcoFeedRate,
        evaporatorTemp: nextCfg.evaporatorTemp,
      });
      for (let i = 0; i < 6; i++) {
        fresh = stepSimulation(nextCfg, fresh);
      }
      return {
        ...fresh,
        runStatus: prevSim.runStatus,
        speedMultiplier: prevSim.speedMultiplier,
      };
    });
  }, []);

  const handleLoadScenario = useCallback(
    (sc: ScenarioDefinition) => {
      setActiveScenarioId(sc.id);
      handleReplaceConfig(structuredClone(sc.config));
    },
    [handleReplaceConfig]
  );

  const handleUpdateController = useCallback(
    (id: string, patch: Partial<PIDControllerConfig>) => {
      setConfig((prev) => {
        const nextControllers = structuredClone(prev.controllers);
        nextControllers[id] = { ...nextControllers[id], ...patch };
        const nextCfg: ProcessConfig = { ...prev, controllers: nextControllers };
        if (id === 'TIC401' && patch.setpoint !== undefined) nextCfg.reactorTemp = patch.setpoint;
        if (id === 'FIC101' && patch.setpoint !== undefined) nextCfg.wcoFeedRate = patch.setpoint;
        if (id === 'PIC401' && patch.setpoint !== undefined) nextCfg.reactorPressure = patch.setpoint;
        if (id === 'TIC601' && patch.setpoint !== undefined) nextCfg.evaporatorTemp = patch.setpoint;
        setSimState((prevSim) => solvePlant(nextCfg, prevSim));
        return nextCfg;
      });
    },
    []
  );

  const handleSaveCustomScenario = useCallback(
    (name: string, description: string) => {
      const id = `custom-${Date.now()}`;
      const newSc: ScenarioDefinition = {
        id,
        name,
        category: 'Custom',
        description,
        assumptions: ['User-configured operating parameters saved locally.'],
        config: structuredClone(config),
        isBuiltIn: false,
        createdAt: new Date().toISOString(),
      };
      setCustomScenarios((prev) => [...prev, newSc]);
      setActiveScenarioId(id);
    },
    [config]
  );

  const handleDuplicateScenario = useCallback((sc: ScenarioDefinition) => {
    const id = `custom-${Date.now()}`;
    const copy: ScenarioDefinition = {
      ...structuredClone(sc),
      id,
      name: `${sc.name} (Copy)`,
      category: 'Custom',
      isBuiltIn: false,
      createdAt: new Date().toISOString(),
    };
    setCustomScenarios((prev) => [...prev, copy]);
  }, []);

  const handleDeleteScenario = useCallback(
    (id: string) => {
      setCustomScenarios((prev) => prev.filter((s) => s.id !== id));
      if (activeScenarioId === id) {
        handleLoadScenario(BUILTIN_SCENARIOS[0]);
      }
    },
    [activeScenarioId, handleLoadScenario]
  );

  const handleLocateEquipment3D = useCallback((eq: EquipmentItem) => {
    setSelectedTag(eq.tag);
    setActivePage('plant3d');
    const [x, y, z] = eq.position3D;
    setFocus3DRequest({
      pos: [x + 6.5, y + 5.2, z + 7.5],
      target: [x, y + 2.0, z],
      nonce: Date.now(),
    });
  }, []);

  const handleInspectInCad = useCallback((eq: EquipmentItem) => {
    setSelectedTag(eq.tag);
    setVisualMode3D('cad');
    setActivePage('plant3d');
    const [x, y, z] = eq.position3D;
    setFocus3DRequest({
      pos: [x + 5.2, y + 4.4, z + 5.8],
      target: [x, y + 1.9, z],
      nonce: Date.now(),
    });
  }, []);

  const handleFocusUnit3D = useCallback(
    (unit: ProcessUnitCode) => {
      const preset = UNIT_DOCS[unit].cameraPreset;
      const firstEquip = simState.equipment.find((e) => e.unit === unit);
      if (firstEquip) setSelectedTag(firstEquip.tag);
      setActivePage('plant3d');
      setFocus3DRequest({
        pos: preset.pos,
        target: preset.target,
        nonce: Date.now(),
      });
    },
    [simState.equipment]
  );

  const clockStr = (() => {
    const total = Math.floor(simState.simTimeSec);
    const h = String(Math.floor(total / 3600)).padStart(2, '0');
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  })();

  const fmtFlowDisplay = (kgH: number) => {
    if (unitSystem === 'SI_DAY') return `${(kgH * 24).toFixed(kgH < 1 ? 2 : 0)} kg/d`;
    if (unitSystem === 'IMPERIAL') return `${(kgH * 2.20462).toFixed(kgH < 1 ? 2 : 1)} lb/h`;
    return `${kgH < 10 ? kgH.toFixed(3) : kgH.toFixed(1)} kg/h`;
  };

  const activeTrendMeta = BOTTOM_TREND_META[bottomTrendMetric];

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#FFFFFF] text-[#172033]">
      {/* SLIM WHITE TOP NAVIGATION BAR */}
      {!isFullscreen3D && (
        <header className="h-12 shrink-0 bg-white border-b border-[#E5E7EB] px-3.5 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            {/* Sidebar Collapse Toggle */}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              className="p-1.5 rounded-md text-[#64748B] hover:text-[#172033] hover:bg-[#F7F9FC] transition-colors shrink-0"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

            {/* Brand Wordmark + Project Name */}
            <button
              type="button"
              onClick={() => setActivePage('plant3d')}
              className="flex items-center gap-2 whitespace-nowrap shrink-0 group"
            >
              <span className="w-6 h-6 rounded-md bg-[#2563EB] text-white flex items-center justify-center font-mono text-[11px] font-bold">
                B3
              </span>
              <span
                className="text-sm font-bold tracking-tight text-[#172033] group-hover:text-[#2563EB] transition-colors"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                BIOPLANT 3D
              </span>
            </button>

            <span className="hidden md:inline text-xs text-[#64748B] border-l border-[#E5E7EB] pl-3 whitespace-nowrap">
              WCO Biodiesel Facility
            </span>

            {/* Active Scenario Selector */}
            <select
              aria-label="Active Simulation Scenario"
              value={activeScenarioId}
              onChange={(e) => {
                const found = allScenarios.find((s) => s.id === e.target.value);
                if (found) handleLoadScenario(found);
              }}
              className="bg-[#F7F9FC] border border-[#E5E7EB] hover:border-[#CBD5E1] rounded-md px-2.5 py-1 text-xs font-medium text-[#172033] max-w-[210px] truncate focus:outline-none focus:border-[#2563EB]"
            >
              {allScenarios.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>

            <span className="hidden 2xl:inline text-[11px] font-mono text-[#64748B] whitespace-nowrap">
              {config.simulationMode === 'transient' ? 'Transient' : 'Steady-Dynamic'} · {clockStr}
            </span>
          </div>

          {/* Right: Main Indicators + Execution Controls + Fullscreen + Settings */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-3 text-xs font-mono tabular-nums text-[#64748B] border-r border-[#E5E7EB] pr-3">
              <span>
                B100 <strong className="text-[#16A34A]">{fmtFlowDisplay(simState.biodieselOutputKgH)}</strong>
              </span>
              <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
              <span>
                Conv <strong className="text-[#2563EB]">{simState.triglycerideConversionPct.toFixed(1)}%</strong>
              </span>
              <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
              <span>
                R-401 <strong className="text-[#D97706]">{simState.dynamicState.reactorTemp.toFixed(1)}°C</strong>
              </span>
            </div>

            {/* Start / Pause / Stop / Step */}
            <div className="flex items-center bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-0.5 gap-0.5">
              {simState.runStatus !== 'running' ? (
                <button
                  type="button"
                  onClick={() => setSimState((s) => ({ ...s, runStatus: 'running' }))}
                  title="Start Simulation"
                  className="px-2.5 py-1 text-xs font-semibold bg-[#16A34A] text-white rounded hover:bg-[#15803D] inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Play className="w-3 h-3" />
                  Start
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSimState((s) => ({ ...s, runStatus: 'paused' }))}
                  title="Pause Simulation"
                  className="px-2.5 py-1 text-xs font-semibold bg-[#D97706] text-white rounded hover:bg-[#B45309] inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Pause className="w-3 h-3" />
                  Pause
                </button>
              )}

              <button
                type="button"
                onClick={() => setSimState((s) => ({ ...s, runStatus: 'stopped' }))}
                title="Stop Simulation"
                className="p-1.5 text-[#64748B] hover:text-[#DC2626] hover:bg-white rounded transition-colors"
              >
                <Square className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setSimState((s) => stepSimulation(config, s))}
                title="Advance Single Step"
                className="p-1.5 text-[#64748B] hover:text-[#2563EB] hover:bg-white rounded transition-colors"
              >
                <StepForward className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Fullscreen 3D Shortcut */}
            <button
              type="button"
              onClick={() => handleToggleFullscreen(true)}
              title="Enter Immersive Fullscreen 3D Explorer"
              className="px-2.5 py-1.5 text-xs font-medium bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] hover:bg-[#2563EB] hover:text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">3D Fullscreen</span>
            </button>

            {/* User Settings Shortcut */}
            <button
              type="button"
              onClick={() => setActivePage('settings')}
              title="Platform Settings"
              className={`p-1.5 rounded-md border transition-colors ${
                activePage === 'settings'
                  ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#2563EB]'
                  : 'bg-white border-[#E5E7EB] text-[#64748B] hover:text-[#172033]'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* Equipment Inspector Toggle */}
            <button
              type="button"
              onClick={() => setShowInspector((v) => !v)}
              title={showInspector ? 'Hide Equipment Panel' : 'Show Equipment Panel'}
              className={`p-1.5 rounded-md border transition-colors ${
                showInspector
                  ? 'bg-[#F7F9FC] border-[#CBD5E1] text-[#172033]'
                  : 'bg-white border-[#E5E7EB] text-[#64748B] hover:text-[#2563EB]'
              }`}
            >
              {showInspector ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            </button>
          </div>
        </header>
      )}

      {/* MAIN WORKSPACE BODY */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* COLLAPSIBLE LEFT SIDEBAR */}
        {!isFullscreen3D && (
          <aside
            className={`${
              sidebarCollapsed ? 'w-14' : 'w-56'
            } shrink-0 bg-white border-r border-[#E5E7EB] flex flex-col overflow-y-auto transition-[width] duration-150 no-print`}
          >
            <nav className="p-2 space-y-3" aria-label="Primary Navigation">
              {NAV_CATEGORIES.map((cat) => {
                const isOpen = openCategories[cat.key];
                return (
                  <div key={cat.key} className="space-y-0.5">
                    {!sidebarCollapsed ? (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenCategories((prev) => ({ ...prev, [cat.key]: !prev[cat.key] }))
                        }
                        className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-semibold tracking-wider text-[#64748B] hover:text-[#172033] transition-colors"
                      >
                        <span>{cat.title}</span>
                        {isOpen ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                      </button>
                    ) : (
                      <div className="border-t border-[#E5E7EB] my-1.5 first:hidden" />
                    )}

                    {(sidebarCollapsed || isOpen) && (
                      <div className="space-y-0.5">
                        {cat.items.map((item) => {
                          const Icon = item.icon;
                          const isActive = activePage === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setActivePage(item.id)}
                              title={sidebarCollapsed ? item.label : undefined}
                              className={`w-full flex items-center ${
                                sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
                              } py-1.5 text-xs rounded-md transition-colors text-left whitespace-nowrap ${
                                isActive
                                  ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                                  : 'text-[#475569] hover:bg-[#F7F9FC] hover:text-[#172033]'
                              }`}
                            >
                              <Icon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isActive ? 'text-[#2563EB]' : 'text-[#64748B]'
                                }`}
                              />
                              {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            {/* Collapsible Process Units Quick Jump (U100–U1000) */}
            {!sidebarCollapsed && (
              <div className="mt-auto pt-2 px-2 pb-3 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setShowUnitsJump((v) => !v)}
                  className="w-full flex items-center justify-between px-2 py-1.5 text-[10px] font-semibold tracking-wider text-[#64748B] hover:text-[#172033]"
                >
                  <span>3D UNIT FOCUS (U100–U1000)</span>
                  {showUnitsJump ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                </button>
                {showUnitsJump && (
                  <div className="space-y-0.5 mt-1">
                    {(Object.keys(UNIT_DOCS) as ProcessUnitCode[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => handleFocusUnit3D(u)}
                        className="w-full flex items-center justify-between px-2 py-1 text-[11px] text-[#475569] hover:text-[#172033] hover:bg-[#F7F9FC] rounded transition-colors"
                      >
                        <span className="font-mono font-semibold" style={{ color: UNIT_DOCS[u].color }}>
                          {u}
                        </span>
                        <span className="truncate ml-2 text-[#64748B]">{UNIT_DOCS[u].shortName}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>
        )}

        {/* CENTER + COLLAPSIBLE BOTTOM STACK */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* CENTER VIEWPORT (Single mounted Plant3DCanvas expands seamlessly in Fullscreen) */}
          <main className="flex-1 min-h-0 overflow-hidden relative bg-[#FFFFFF]">
            {activePage === 'plant3d' && (
              <Plant3DCanvas
                simState={simState}
                config={config}
                selectedTag={selectedTag}
                onSelectEquipment={(tag) => {
                  setSelectedTag(tag);
                  if (tag && !isFullscreen3D) setShowInspector(true);
                }}
                focusRequest={focus3DRequest}
                visualMode={visualMode3D}
                onChangeVisualMode={setVisualMode3D}
                isFullscreen={isFullscreen3D}
                onToggleFullscreen={handleToggleFullscreen}
              />
            )}

            {activePage === 'overview' && (
              <PlantOverviewView
                simState={simState}
                config={config}
                activeScenarioName={activeScenario?.name ?? 'Custom Configuration'}
                onNavigate={setActivePage}
                onFocusUnit3D={handleFocusUnit3D}
                onLoadLabReference={() => handleLoadScenario(BUILTIN_SCENARIOS[1])}
                onLoadIndustrialBaseline={() => handleLoadScenario(BUILTIN_SCENARIOS[0])}
              />
            )}

            {activePage === 'pfd' && (
              <PFDView
                simState={simState}
                config={config}
                selectedTag={selectedTag}
                onSelectEquipment={(tag) => {
                  setSelectedTag(tag);
                  setShowInspector(true);
                }}
              />
            )}

            {activePage === 'pid' && (
              <PIDView
                simState={simState}
                onNavigateToControl={() => setActivePage('control')}
                onSelectEquipment={(tag) => {
                  setSelectedTag(tag);
                  setShowInspector(true);
                }}
              />
            )}

            {activePage === 'simulation' && (
              <SimulationCenterView
                simState={simState}
                config={config}
                onStart={() => setSimState((s) => ({ ...s, runStatus: 'running' }))}
                onPause={() => setSimState((s) => ({ ...s, runStatus: 'paused' }))}
                onStop={() => setSimState((s) => ({ ...s, runStatus: 'stopped' }))}
                onReset={() => handleReplaceConfig(config)}
                onSingleStep={() => setSimState((s) => stepSimulation(config, s))}
                onChangeSpeed={(spd) => setSimState((s) => ({ ...s, speedMultiplier: spd }))}
                onUpdateConfig={handleUpdateConfig}
              />
            )}

            {activePage === 'inputs' && (
              <InputConfigurationView
                config={config}
                simState={simState}
                onUpdateConfig={handleUpdateConfig}
                onReplaceConfig={(nextCfg) => {
                  setActiveScenarioId(
                    nextCfg.scale === 'lab'
                      ? 'lab-reference-350ml'
                      : nextCfg.scale === 'pilot'
                        ? 'pilot-scale-150'
                        : 'industrial-baseline'
                  );
                  handleReplaceConfig(nextCfg);
                }}
                onSaveCustomScenario={handleSaveCustomScenario}
              />
            )}

            {activePage === 'equipment' && (
              <EquipmentLibraryView
                equipment={simState.equipment}
                selectedTag={selectedTag}
                onSelectEquipment={(tag) => {
                  setSelectedTag(tag);
                  setShowInspector(true);
                }}
                onLocateIn3D={handleLocateEquipment3D}
                onInspectInCad={handleInspectInCad}
              />
            )}

            {activePage === 'material' && <MaterialBalanceView simState={simState} />}

            {activePage === 'energy' && <EnergyAnalysisView simState={simState} config={config} />}

            {activePage === 'quality' && <ProductQualityView simState={simState} config={config} />}

            {activePage === 'control' && (
              <ProcessControlView
                simState={simState}
                config={config}
                onUpdateController={handleUpdateController}
              />
            )}

            {activePage === 'scenarios' && (
              <ScenarioManagerView
                scenarios={allScenarios}
                activeScenarioId={activeScenarioId}
                currentConfig={config}
                onLoadScenario={handleLoadScenario}
                onDuplicateScenario={handleDuplicateScenario}
                onDeleteScenario={handleDeleteScenario}
                onApplyOptimized={(patch) => handleUpdateConfig(patch)}
              />
            )}

            {activePage === 'reports' && (
              <ReportsAndValidationView
                simState={simState}
                config={config}
                scenarios={allScenarios}
                onImportConfig={(cfg) => handleReplaceConfig(cfg)}
              />
            )}

            {activePage === 'history' && (
              <HistoricalDataView
                simState={simState}
                activeScenarioName={activeScenario?.name ?? 'Custom Configuration'}
              />
            )}

            {activePage === 'settings' && (
              <SettingsView
                config={config}
                unitSystem={unitSystem}
                onChangeUnitSystem={setUnitSystem}
                onUpdateConfig={handleUpdateConfig}
                onResetAllData={() => {
                  setCustomScenarios([]);
                  localStorage.removeItem(STORAGE_KEY_SCENARIOS);
                  setActiveScenarioId('industrial-baseline');
                  handleReplaceConfig(createIndustrialBaselineConfig());
                }}
              />
            )}
          </main>

          {/* COLLAPSIBLE BOTTOM PROCESS MONITORING PANEL */}
          {!isFullscreen3D && (
            <div className="shrink-0 bg-white border-t border-[#E5E7EB] no-print">
              <div className="h-8 px-3.5 flex items-center justify-between text-[11px] border-b border-[#E5E7EB] bg-[#F7F9FC]">
                <div className="flex items-center gap-3 font-mono text-[#64748B] truncate">
                  <span className="text-[#172033] font-sans font-semibold">Process Monitor</span>
                  <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                  <span>Clock {clockStr}</span>
                  <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                  <span>Closure Err {simState.massBalanceErrorPct.toFixed(4)}%</span>
                  <span className="text-[#CBD5E1] hidden sm:inline" aria-hidden="true">·</span>
                  <span
                    className={`hidden sm:inline truncate font-sans font-medium ${
                      simState.alarms[0]?.severity === 'CRITICAL'
                        ? 'text-[#DC2626]'
                        : simState.alarms[0]?.severity === 'WARNING'
                          ? 'text-[#D97706]'
                          : 'text-[#16A34A]'
                    }`}
                  >
                    {simState.alarms[0]?.severity}: {simState.alarms[0]?.message}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBottomTray((v) => !v)}
                  className="text-[#64748B] hover:text-[#2563EB] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 ml-2"
                >
                  {showBottomTray ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                  {showBottomTray ? 'Minimize' : 'Expand Monitor'}
                </button>
              </div>

              {showBottomTray && (
                <div className="h-36 px-3.5 py-2.5 grid grid-cols-1 lg:grid-cols-12 gap-3 bg-white">
                  {/* SECTION 1: LIVE PROCESS VARIABLES */}
                  <div className="lg:col-span-4 bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5 flex flex-col justify-between">
                    <div className="text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
                      Live Process Variables
                    </div>
                    <div className="grid grid-cols-3 gap-x-2 gap-y-1.5 font-mono tabular-nums mt-1">
                      <div>
                        <div className="text-[10px] font-sans text-[#64748B]">Reactor T</div>
                        <div className="text-xs font-semibold text-[#D97706]">
                          {simState.dynamicState.reactorTemp.toFixed(1)} °C
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-[#64748B]">Pressure</div>
                        <div className="text-xs font-semibold text-[#172033]">
                          {simState.dynamicState.reactorPressure.toFixed(2)} bar
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-[#64748B]">TG Conv</div>
                        <div className="text-xs font-semibold text-[#2563EB]">
                          {simState.triglycerideConversionPct.toFixed(1)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-[#64748B]">B100 Out</div>
                        <div className="text-xs font-semibold text-[#16A34A]">
                          {fmtFlowDisplay(simState.biodieselOutputKgH)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-[#64748B]">Fresh MeOH</div>
                        <div className="text-xs font-semibold text-[#0891B2]">
                          {fmtFlowDisplay(simState.freshMethanolKgH)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-[#64748B]">FAME</div>
                        <div className="text-xs font-semibold text-[#16A34A]">
                          {(simState.quality[0]?.calculatedValue ?? 96).toFixed(2)}%
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* SECTION 2: LIVE TREND GRAPHS */}
                  <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-md p-2 flex flex-col">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-semibold tracking-wider text-[#64748B] uppercase truncate">
                        Trend · {activeTrendMeta.label}
                      </span>
                      <div className="flex items-center gap-0.5 bg-[#F7F9FC] border border-[#E5E7EB] rounded p-0.5">
                        {(Object.keys(BOTTOM_TREND_META) as BottomTrendMetric[]).map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setBottomTrendMetric(k)}
                            className={`px-1.5 py-0.5 text-[10px] rounded transition-colors ${
                              bottomTrendMetric === k
                                ? 'bg-[#2563EB] text-white font-semibold'
                                : 'text-[#64748B] hover:text-[#172033]'
                            }`}
                          >
                            {BOTTOM_TREND_META[k].shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex-1 min-h-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={simState.history.slice(-40)} margin={{ top: 2, right: 6, left: 0, bottom: 0 }}>
                          <CartesianGrid stroke="#F1F5F9" strokeDasharray="3 3" />
                          <YAxis domain={['auto', 'auto']} hide />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              border: '1px solid #E5E7EB',
                              borderRadius: 6,
                              fontSize: 10,
                              color: '#172033',
                            }}
                            formatter={(val) => [
                              `${Number(val).toFixed(2)} ${activeTrendMeta.unit}`,
                              activeTrendMeta.label,
                            ]}
                          />
                          <Line
                            type="monotone"
                            dataKey={bottomTrendMetric}
                            stroke={activeTrendMeta.color}
                            strokeWidth={1.8}
                            dot={false}
                            isAnimationActive={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* SECTION 3: PROCESS ALERTS */}
                  <div className="lg:col-span-4 bg-[#F7F9FC] border border-[#E5E7EB] rounded-md p-2.5 flex flex-col overflow-hidden">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
                        Process Alerts
                      </span>
                      <span className="font-mono text-[10px] text-[#64748B]">
                        {simState.alarms.length} active
                      </span>
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-1 text-[11px] pr-1">
                      {simState.alarms.map((alm) => (
                        <div key={alm.id} className="flex items-baseline gap-1.5">
                          <span
                            className={`font-mono text-[10px] font-semibold shrink-0 ${
                              alm.severity === 'CRITICAL'
                                ? 'text-[#DC2626]'
                                : alm.severity === 'WARNING'
                                  ? 'text-[#D97706]'
                                  : 'text-[#16A34A]'
                            }`}
                          >
                            [{alm.severity} {alm.tag}]
                          </span>
                          <span className="text-[#172033] truncate">{alm.message}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT SIDEBAR: STRUCTURED EQUIPMENT INSPECTOR PANEL */}
        {!isFullscreen3D && showInspector && (
          <EquipmentInspectorPanel
            simState={simState}
            selectedTag={selectedTag}
            onSelectTag={setSelectedTag}
            onLocateIn3D={handleLocateEquipment3D}
            onInspectInCad={handleInspectInCad}
            onClosePanel={() => setShowInspector(false)}
          />
        )}
      </div>
    </div>
  );
}
