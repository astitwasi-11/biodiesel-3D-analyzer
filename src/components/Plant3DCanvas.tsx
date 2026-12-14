import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  Camera,
  Eye,
  Focus,
  Footprints,
  GitFork,
  Grid,
  Hand,
  Layers,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  RotateCcw,
  Ruler,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { UNIT_DOCS } from '../simulation/constants';
import { EquipmentItem, ProcessConfig, ProcessUnitCode, SimulationState } from '../simulation/types';
import { buildIndustrialBiodieselPlant, BuiltPlantScene } from '../three/plantBuilder';

export type VisualMode3D = 'industrial' | 'cad';

interface Plant3DCanvasProps {
  simState: SimulationState;
  config: ProcessConfig;
  selectedTag: string | null;
  onSelectEquipment: (tag: string | null) => void;
  focusRequest: { pos: [number, number, number]; target: [number, number, number]; nonce: number } | null;
  visualMode: VisualMode3D;
  onChangeVisualMode: (mode: VisualMode3D) => void;
  isFullscreen: boolean;
  onToggleFullscreen: (enter: boolean) => void;
}

const OVERVIEW_CAM = { pos: [10, 21, 35] as [number, number, number], target: [2, 2.5, 2] as [number, number, number] };

// Zero-GC pre-allocated math helpers
const _vPos = new THREE.Vector3();
const _vScale = new THREE.Vector3();
const _vQuat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _proj = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();
const _fpForward = new THREE.Vector3();
const _fpRight = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

export const Plant3DCanvas: React.FC<Plant3DCanvasProps> = ({
  simState,
  config,
  selectedTag,
  onSelectEquipment,
  focusRequest,
  visualMode,
  onChangeVisualMode,
  isFullscreen,
  onToggleFullscreen,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const labelLayerRef = useRef<HTMLDivElement>(null);
  const dimLayerRef = useRef<HTMLDivElement>(null);

  const [cameraMode, setCameraMode] = useState<'orbit' | 'pan' | 'first_person'>('orbit');
  const [projection, setProjection] = useState<'perspective' | 'orthographic'>('perspective');
  const [cutawayMode, setCutawayMode] = useState(false);
  const [explodedPct, setExplodedPct] = useState(0);
  const [showLabels, setShowLabels] = useState(true);
  const [showPipelines, setShowPipelines] = useState(true);
  const [showFlowAnim, setShowFlowAnim] = useState(true);
  const [showDimensions, setShowDimensions] = useState(false);
  const [equipVisibility, setEquipVisibility] = useState<'all' | 'active' | 'isolated'>('all');
  const [selectedUnitView, setSelectedUnitView] = useState<string>('OVERVIEW');
  const [fullscreenCardOpen, setFullscreenCardOpen] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Latest React state refs for stable WebGL loop
  const simRef = useRef(simState);
  simRef.current = simState;
  const configRef = useRef(config);
  configRef.current = config;
  const selectedTagRef = useRef(selectedTag);
  selectedTagRef.current = selectedTag;
  const onSelectRef = useRef(onSelectEquipment);
  onSelectRef.current = onSelectEquipment;
  const visualModeRef = useRef(visualMode);
  visualModeRef.current = visualMode;
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const projectionRef = useRef(projection);
  projectionRef.current = projection;
  const cutawayRef = useRef(cutawayMode);
  cutawayRef.current = cutawayMode;
  const explodedTargetRef = useRef(explodedPct / 100);
  explodedTargetRef.current = explodedPct / 100;
  const showLabelsRef = useRef(showLabels);
  showLabelsRef.current = showLabels;
  const showPipelinesRef = useRef(showPipelines);
  showPipelinesRef.current = showPipelines;
  const showFlowRef = useRef(showFlowAnim);
  showFlowRef.current = showFlowAnim;
  const showDimensionsRef = useRef(showDimensions);
  showDimensionsRef.current = showDimensions;
  const equipVisRef = useRef(equipVisibility);
  equipVisRef.current = equipVisibility;
  const isFullscreenRef = useRef(isFullscreen);
  isFullscreenRef.current = isFullscreen;

  const camTransitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...OVERVIEW_CAM.pos),
    target: new THREE.Vector3(...OVERVIEW_CAM.target),
  });

  const zoomCommandRef = useRef<number>(0);

  const triggerCameraPreset = (
    key: string,
    pos: [number, number, number],
    target: [number, number, number]
  ) => {
    setSelectedUnitView(key);
    if (cameraMode === 'first_person') setCameraMode('orbit');
    camTransitionRef.current = {
      active: true,
      pos: new THREE.Vector3(...pos),
      target: new THREE.Vector3(...target),
    };
  };

  const focusSelectedEquipment = (closeCad = false) => {
    const eq = simState.equipment.find((e) => e.tag === selectedTag) ?? simState.equipment.find((e) => e.tag === 'R-401');
    if (!eq) return;
    const [x, y, z] = eq.position3D;
    const dist = closeCad ? 5.2 : 7.5;
    triggerCameraPreset(eq.tag, [x + dist * 0.85, y + dist * 0.65, z + dist], [x, y + 2.0, z]);
  };

  // Switch cleanly into Engineering CAD Mode (show dimensions & isolate/focus selected asset)
  const handleModeSwitch = (mode: VisualMode3D) => {
    onChangeVisualMode(mode);
    if (mode === 'cad') {
      setShowDimensions(true);
      if (selectedTag) {
        setEquipVisibility('isolated');
        focusSelectedEquipment(true);
      }
    } else {
      setShowDimensions(false);
      setEquipVisibility('all');
    }
  };

  useEffect(() => {
    if (focusRequest) {
      triggerCameraPreset('FOCUS', focusRequest.pos, focusRequest.target);
    }
  }, [focusRequest]);

  // ESC key exits immersive fullscreen mode smoothly
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreenRef.current) {
        onToggleFullscreen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onToggleFullscreen]);

  // Standard CAD orthographic/perspective view presets
  const applyStandardView = (view: 'iso' | 'top' | 'front' | 'side' | 'fit') => {
    const focusEq =
      (visualMode === 'cad' || equipVisibility === 'isolated') && selectedTag
        ? simState.equipment.find((e) => e.tag === selectedTag)
        : null;
    const tx = focusEq ? focusEq.position3D[0] : 2;
    const ty = focusEq ? focusEq.position3D[1] + 2.2 : 2.5;
    const tz = focusEq ? focusEq.position3D[2] : 2;
    const d = focusEq ? 8.5 : 38;

    if (view === 'iso') triggerCameraPreset('ISO', [tx + d * 0.65, ty + d * 0.55, tz + d * 0.72], [tx, ty, tz]);
    else if (view === 'top') triggerCameraPreset('TOP', [tx, ty + d * 1.15, tz + 0.05], [tx, ty, tz]);
    else if (view === 'front') triggerCameraPreset('FRONT', [tx, ty + 2.5, tz + d], [tx, ty, tz]);
    else if (view === 'side') triggerCameraPreset('SIDE', [tx + d, ty + 2.5, tz], [tx, ty, tz]);
    else triggerCameraPreset('OVERVIEW', OVERVIEW_CAM.pos, OVERVIEW_CAM.target);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL context could not be initialized on this device.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(300, container.clientWidth);
    const initH = Math.max(240, container.clientHeight);
    renderer.setSize(initW, initH);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const industrialBg = new THREE.Color(0xebf1f8);
    const cadBg = new THREE.Color(0xffffff);
    scene.background = industrialBg.clone();
    const industrialFog = new THREE.FogExp2(0xebf1f8, 0.0052);
    scene.fog = industrialFog;

    // Mandatory studio environment map for crisp metallic stainless steel reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Bright Daylight / Architectural Industrial 3-Point Lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.85);
    keyLight.position.set(28, 44, 26);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 125;
    keyLight.shadow.camera.left = -46;
    keyLight.shadow.camera.right = 46;
    keyLight.shadow.camera.top = 36;
    keyLight.shadow.camera.bottom = -36;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.72);
    rimLight.position.set(-28, 22, -24);
    scene.add(rimLight);

    // Dual Cameras (Perspective + Orthographic) sharing OrbitControls smoothly
    const perspCam = new THREE.PerspectiveCamera(44, initW / initH, 0.2, 280);
    perspCam.position.set(...OVERVIEW_CAM.pos);

    const orthoFrustum = 34;
    const aspect0 = initW / initH;
    const orthoCam = new THREE.OrthographicCamera(
      (-orthoFrustum * aspect0) / 2,
      (orthoFrustum * aspect0) / 2,
      orthoFrustum / 2,
      -orthoFrustum / 2,
      0.1,
      280
    );
    orthoCam.position.copy(perspCam.position);

    let activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspCam;

    const controls = new OrbitControls(activeCamera as THREE.Camera, renderer.domElement);
    controls.target.set(...OVERVIEW_CAM.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 3.2;
    controls.maxDistance = 96;
    controls.update();

    const onControlStart = () => {
      camTransitionRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    const built: BuiltPlantScene = buildIndustrialBiodieselPlant(
      simRef.current.equipment,
      renderer,
      isSoftwareGl
    );
    scene.add(built.plantGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, perspCam);
    }

    // Create crisp Light-Theme 3D-projected DOM tag labels
    const labelNodes = new Map<string, HTMLButtonElement>();
    const labelLayer = labelLayerRef.current;
    if (labelLayer) {
      labelLayer.innerHTML = '';
      built.equipmentHandles.forEach((handle) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'absolute -translate-x-1/2 -translate-y-full px-1.5 py-0.5 text-[10px] font-mono leading-tight bg-white/95 text-[#172033] border border-slate-300 shadow-sm hover:border-blue-600 hover:text-blue-700 rounded transition-colors pointer-events-auto cursor-pointer whitespace-nowrap';
        btn.onclick = (e) => {
          e.stopPropagation();
          onSelectRef.current(handle.tag);
          setFullscreenCardOpen(true);
        };
        labelLayer.appendChild(btn);
        labelNodes.set(handle.tag, btn);
      });
    }

    // Create CAD Dimension Annotation callout element
    const dimLayer = dimLayerRef.current;
    let dimTopEl: HTMLDivElement | null = null;
    let dimSideEl: HTMLDivElement | null = null;
    if (dimLayer) {
      dimLayer.innerHTML = '';
      dimTopEl = document.createElement('div');
      dimTopEl.className =
        'absolute -translate-x-1/2 -translate-y-full px-2 py-1 text-[10px] font-mono bg-blue-600 text-white rounded shadow-sm whitespace-nowrap hidden';
      dimSideEl = document.createElement('div');
      dimSideEl.className =
        'absolute -translate-y-1/2 px-2 py-1 text-[10px] font-mono bg-white border border-blue-500 text-blue-800 rounded shadow-sm whitespace-nowrap hidden';
      dimLayer.appendChild(dimTopEl);
      dimLayer.appendChild(dimSideEl);
    }

    // Raycasting & First-Person Keyboard/Drag
    const raycaster = new THREE.Raycaster();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let fpDragging = false;
    let fpYaw = 0;
    let fpPitch = -0.04;
    const keysPressed: Record<string, boolean> = {};

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      if (cameraModeRef.current === 'first_person') fpDragging = true;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (cameraModeRef.current === 'first_person' && fpDragging) {
        fpYaw -= e.movementX * 0.0035;
        fpPitch = THREE.MathUtils.clamp(fpPitch - e.movementY * 0.003, -0.75, 0.75);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      fpDragging = false;
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 6) return;

      const rect = renderer.domElement.getBoundingClientRect();
      _rayMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayMouse, activeCamera);
      const hits = raycaster.intersectObjects(built.hitMeshes, false);
      if (hits.length > 0) {
        const tag = hits[0].object.userData.equipmentTag as string;
        if (tag) {
          onSelectRef.current(tag);
          setFullscreenCardOpen(true);
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysPressed[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed[e.code] = false;
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL rendering context paused.');
    };
    const onContextRestored = () => setWebglError(null);

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const updateCameraAspects = () => {
      if (!container) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      const asp = w / h;
      perspCam.aspect = asp;
      perspCam.updateProjectionMatrix();
      orthoCam.left = (-orthoFrustum * asp) / 2;
      orthoCam.right = (orthoFrustum * asp) / 2;
      orthoCam.top = orthoFrustum / 2;
      orthoCam.bottom = -orthoFrustum / 2;
      orthoCam.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const ro = new ResizeObserver(updateCameraAspects);
    ro.observe(container);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let flowClock = 0;
    let currentExploded = 0;
    let prevCamMode: 'orbit' | 'pan' | 'first_person' = 'orbit';
    let prevProj: 'perspective' | 'orthographic' = 'perspective';
    let prevVisualMode: VisualMode3D = 'industrial';

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const sim = simRef.current;
      const cfg = configRef.current;
      const isRunning = sim.runStatus === 'running';
      const curVisual = visualModeRef.current;

      // 1. Visual Mode Switch (Industrial Plant vs Engineering CAD Studio)
      if (curVisual !== prevVisualMode) {
        prevVisualMode = curVisual;
        if (curVisual === 'cad') {
          scene.background = cadBg.clone();
          scene.fog = null;
          built.environmentGroup.visible = false;
          built.cadFloorPlane.visible = true;
          built.cadGridHelper.visible = true;
        } else {
          scene.background = industrialBg.clone();
          scene.fog = industrialFog;
          built.environmentGroup.visible = true;
          built.cadFloorPlane.visible = false;
          built.cadGridHelper.visible = false;
        }
      }

      // 2. Projection Switch (Perspective <-> Orthographic)
      if (projectionRef.current !== prevProj) {
        const oldPos = activeCamera.position.clone();
        const oldQuat = activeCamera.quaternion.clone();
        prevProj = projectionRef.current;
        if (prevProj === 'orthographic') {
          orthoCam.position.copy(oldPos);
          orthoCam.quaternion.copy(oldQuat);
          const dist = oldPos.distanceTo(controls.target);
          orthoCam.zoom = THREE.MathUtils.clamp(38 / Math.max(4, dist), 0.35, 5.0);
          orthoCam.updateProjectionMatrix();
          activeCamera = orthoCam;
        } else {
          perspCam.position.copy(oldPos);
          perspCam.quaternion.copy(oldQuat);
          activeCamera = perspCam;
        }
        controls.object = activeCamera;
        controls.update();
      }

      // 3. Camera Interaction Mode (Orbit / Pan / First-Person)
      if (cameraModeRef.current !== prevCamMode) {
        prevCamMode = cameraModeRef.current;
        if (prevCamMode === 'first_person') {
          controls.enabled = false;
          camTransitionRef.current.active = false;
          activeCamera.position.set(-14, 2.1, 16);
          fpYaw = -0.65;
          fpPitch = 0.02;
        } else {
          controls.enabled = true;
          controls.mouseButtons.LEFT =
            prevCamMode === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
        }
      }

      // Handle toolbar Zoom +/- clicks
      if (zoomCommandRef.current !== 0) {
        const dir = zoomCommandRef.current;
        zoomCommandRef.current = 0;
        if (activeCamera instanceof THREE.OrthographicCamera) {
          activeCamera.zoom = THREE.MathUtils.clamp(activeCamera.zoom * (dir > 0 ? 1.2 : 0.82), 0.35, 7);
          activeCamera.updateProjectionMatrix();
        } else {
          _vPos.subVectors(activeCamera.position, controls.target);
          _vPos.multiplyScalar(dir > 0 ? 0.8 : 1.25);
          if (_vPos.length() > 3.5 && _vPos.length() < 95) {
            activeCamera.position.copy(controls.target).add(_vPos);
          }
        }
      }

      if (cameraModeRef.current === 'first_person') {
        const moveSpeed = (keysPressed['ShiftLeft'] ? 14 : 7) * dt;
        _fpForward.set(-Math.sin(fpYaw), 0, -Math.cos(fpYaw));
        _fpRight.crossVectors(_fpForward, _upAxis).normalize();
        if (keysPressed['KeyW'] || keysPressed['ArrowUp']) activeCamera.position.addScaledVector(_fpForward, moveSpeed);
        if (keysPressed['KeyS'] || keysPressed['ArrowDown']) activeCamera.position.addScaledVector(_fpForward, -moveSpeed);
        if (keysPressed['KeyD'] || keysPressed['ArrowRight']) activeCamera.position.addScaledVector(_fpRight, moveSpeed);
        if (keysPressed['KeyA'] || keysPressed['ArrowLeft']) activeCamera.position.addScaledVector(_fpRight, -moveSpeed);
        activeCamera.position.x = THREE.MathUtils.clamp(activeCamera.position.x, -36, 44);
        activeCamera.position.z = THREE.MathUtils.clamp(activeCamera.position.z, -20, 26);
        activeCamera.position.y = 2.1;
        activeCamera.rotation.order = 'YXZ';
        activeCamera.rotation.y = fpYaw;
        activeCamera.rotation.x = fpPitch;
      } else {
        if (camTransitionRef.current.active) {
          activeCamera.position.x = THREE.MathUtils.damp(activeCamera.position.x, camTransitionRef.current.pos.x, 5.5, dt);
          activeCamera.position.y = THREE.MathUtils.damp(activeCamera.position.y, camTransitionRef.current.pos.y, 5.5, dt);
          activeCamera.position.z = THREE.MathUtils.damp(activeCamera.position.z, camTransitionRef.current.pos.z, 5.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, camTransitionRef.current.target.x, 5.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, camTransitionRef.current.target.y, 5.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, camTransitionRef.current.target.z, 5.5, dt);
          if (activeCamera instanceof THREE.OrthographicCamera) {
            const dist = activeCamera.position.distanceTo(controls.target);
            activeCamera.zoom = THREE.MathUtils.damp(activeCamera.zoom, THREE.MathUtils.clamp(38 / Math.max(4, dist), 0.4, 5.5), 5.5, dt);
            activeCamera.updateProjectionMatrix();
          }
          if (
            activeCamera.position.distanceTo(camTransitionRef.current.pos) < 0.08 &&
            controls.target.distanceTo(camTransitionRef.current.target) < 0.08
          ) {
            camTransitionRef.current.active = false;
          }
        }
        controls.update();
      }

      // 4. Pipelines & Flow Visibility
      const pipesVisible =
        showPipelinesRef.current && !(curVisual === 'cad' && equipVisRef.current === 'isolated');
      built.pipesGroup.visible = pipesVisible;
      built.flowParticlesMesh.visible = pipesVisible && showFlowRef.current;

      // 5. Exploded View Damping
      currentExploded = THREE.MathUtils.damp(currentExploded, explodedTargetRef.current, 6, dt);

      // 6. Equipment Live Updates (Levels, RPM, Cutaway, Visibility, Highlight)
      const equipMap = new Map(sim.equipment.map((e) => [e.tag, e]));
      const selTag = selectedTagRef.current;
      const visMode = equipVisRef.current;
      const doCutaway = cutawayRef.current;

      built.equipmentHandles.forEach((h) => {
        const eq = equipMap.get(h.tag);
        if (!eq) return;

        const isSelected = selTag === h.tag;
        const hideCompletely =
          (visMode === 'active' && (eq.status === 'Bypassed' || eq.status === 'Standby')) ||
          (curVisual === 'cad' && visMode === 'isolated' && !!selTag && !isSelected);
        h.root.visible = !hideCompletely;

        const ghostDimmed = curVisual === 'industrial' && visMode === 'isolated' && !!selTag && !isSelected;

        if (h.shellMesh) {
          const mat = h.shellMesh.material as THREE.MeshStandardMaterial;
          const wantTransparent = doCutaway || ghostDimmed;
          if (mat.transparent !== wantTransparent) {
            mat.transparent = wantTransparent;
            mat.depthWrite = !wantTransparent;
            mat.needsUpdate = true;
          }
          mat.opacity = ghostDimmed ? 0.14 : doCutaway ? 0.28 : 1.0;
        }

        h.highlightMeshes.forEach((m) => {
          const mat = m.material as THREE.MeshStandardMaterial;
          if (isSelected) {
            mat.emissive.setHex(0x2563eb);
            mat.emissiveIntensity = 0.26;
          } else if (eq.status === 'Alarm') {
            mat.emissive.setHex(0xdc2626);
            mat.emissiveIntensity = 0.24;
          } else {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
        });

        if (h.liquidMesh && h.liquidMaxH && h.liquidBaseY !== undefined) {
          const frac = THREE.MathUtils.clamp(eq.levelPct / 100, 0.06, 0.96);
          if (h.lowerPhaseMesh) {
            const ifaceFrac = THREE.MathUtils.clamp(sim.dynamicState.decanterInterfacePct / 100, 0.12, 0.45);
            const lowH = h.liquidMaxH * ifaceFrac;
            const highH = h.liquidMaxH * Math.max(0.15, frac - ifaceFrac);
            h.lowerPhaseMesh.scale.y = lowH;
            h.lowerPhaseMesh.position.y = h.liquidBaseY + lowH / 2;
            h.liquidMesh.scale.y = highH;
            h.liquidMesh.position.y = h.liquidBaseY + lowH + highH / 2;
          } else {
            const curH = h.liquidMaxH * frac;
            h.liquidMesh.scale.y = curH;
            h.liquidMesh.position.y = h.liquidBaseY + curH / 2;
          }
        }

        if (h.explodableTop && h.explodableBaseY !== undefined) {
          h.explodableTop.position.y = h.explodableBaseY + currentExploded * 2.1;
        }

        if (h.agitator && isRunning && showFlowRef.current && eq.status !== 'Bypassed' && eq.status !== 'Standby') {
          h.agitator.rotation.y += (cfg.agitationRpm / 60) * 1.4 * dt;
        }

        if (h.pumpRotor && isRunning && showFlowRef.current && eq.flowRate > 1e-4) {
          h.pumpRotor.rotation.x += 12 * dt;
        }

        if (h.statusLight) {
          const sm = h.statusLight.material as THREE.MeshStandardMaterial;
          const col =
            eq.status === 'Alarm'
              ? 0xdc2626
              : eq.status === 'Warning'
                ? 0xd97706
                : eq.status === 'Bypassed' || eq.status === 'Standby'
                  ? 0x94a3b8
                  : 0x16a34a;
          sm.color.setHex(col);
          sm.emissive.setHex(col);
        }
      });

      // 7. Animate Material Flow Particles
      if (isRunning && showFlowRef.current) {
        flowClock += dt * Math.min(3.5, 0.6 + sim.speedMultiplier * 0.25);
      }
      if (built.flowParticlesMesh.visible) {
        const refFlow = Math.max(0.1, cfg.wcoFeedRate);
        const assignments = built.particleTrackAssignments;
        for (let i = 0; i < assignments.length; i++) {
          const a = assignments[i];
          const tr = built.pipeTracks[a.trackIdx];
          const stream = sim.streams[tr.streamId];
          const flowFactor = stream ? THREE.MathUtils.clamp(stream.massFlow / refFlow, 0, 2.2) : 0.6;
          const t = (a.phaseOffset + flowClock * tr.speedBase * (0.35 + flowFactor * 0.9)) % 1;
          tr.curve.getPointAt(t, _vPos);
          const s = flowFactor > 0.005 ? 0.68 + Math.min(0.4, flowFactor * 0.24) : 0.001;
          _vScale.set(s, s, s);
          _mat4.compose(_vPos, _vQuat, _vScale);
          built.flowParticlesMesh.setMatrixAt(i, _mat4);
        }
        built.flowParticlesMesh.instanceMatrix.needsUpdate = true;
      }

      // 8. Render Frame
      renderer.render(scene, activeCamera);

      // 9. Project Equipment Labels & CAD Dimension Annotations
      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;

      if (labelLayer) {
        const visible = showLabelsRef.current;
        labelLayer.style.display = visible ? 'block' : 'none';
        if (visible) {
          built.equipmentHandles.forEach((handle) => {
            const node = labelNodes.get(handle.tag);
            if (!node) return;
            const eq = equipMap.get(handle.tag);
            if (!eq || !handle.root.visible || (visMode === 'isolated' && selTag && selTag !== handle.tag)) {
              node.style.display = 'none';
              return;
            }
            _proj.copy(handle.labelAnchor).project(activeCamera);
            if (_proj.z > 1 || _proj.x < -1.02 || _proj.x > 1.02 || _proj.y < -1.02 || _proj.y > 1.02) {
              node.style.display = 'none';
              return;
            }
            const sx = ((_proj.x + 1) / 2) * w;
            const sy = ((-_proj.y + 1) / 2) * h;
            node.style.display = 'block';
            node.style.transform = `translate3d(${sx.toFixed(0)}px, ${sy.toFixed(0)}px, 0) translate(-50%, -100%)`;
            const isSel = selTag === handle.tag;
            node.style.borderColor = isSel ? '#2563eb' : eq.status === 'Alarm' ? '#dc2626' : '#cbd5e1';
            node.style.backgroundColor = isSel ? '#eff6ff' : 'rgba(255,255,255,0.94)';
            node.textContent = `${eq.tag} · ${eq.temperature.toFixed(0)}°C · ${eq.pressure.toFixed(1)} bar`;
          });
        }
      }

      if (dimTopEl && dimSideEl) {
        const showDim = showDimensionsRef.current && !!selTag;
        if (!showDim) {
          dimTopEl.style.display = 'none';
          dimSideEl.style.display = 'none';
        } else {
          const hdl = built.equipmentHandles.get(selTag);
          const eq = equipMap.get(selTag);
          if (hdl && eq) {
            _proj.copy(hdl.dimTopAnchor).project(activeCamera);
            if (_proj.z <= 1) {
              const tx = ((_proj.x + 1) / 2) * w;
              const ty = ((-_proj.y + 1) / 2) * h - 24;
              dimTopEl.style.display = 'block';
              dimTopEl.style.transform = `translate3d(${tx.toFixed(0)}px, ${ty.toFixed(0)}px, 0) translate(-50%, -100%)`;
              dimTopEl.textContent = `CAD DIM: ${eq.dimensions} · ${eq.materialOfConstruction}`;
            }
            _proj.copy(hdl.dimSideAnchor).project(activeCamera);
            if (_proj.z <= 1) {
              const sx = ((_proj.x + 1) / 2) * w;
              const sy = ((-_proj.y + 1) / 2) * h;
              dimSideEl.style.display = 'block';
              dimSideEl.style.transform = `translate3d(${sx.toFixed(0)}px, ${sy.toFixed(0)}px, 0) translate(0, -50%)`;
              dimSideEl.textContent = `Cap: ${eq.designCapacity.toFixed(1)} ${eq.designCapacityUnit} · Lvl ${eq.levelPct.toFixed(0)}%`;
            }
          }
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      envTex.dispose();
      built.disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  const selectedEquip: EquipmentItem | undefined = simState.equipment.find((e) => e.tag === selectedTag);
  const unitCodes: ProcessUnitCode[] = ['U100', 'U200', 'U300', 'U400', 'U500', 'U600', 'U700', 'U800', 'U900', 'U1000'];

  const btnBase =
    'px-2 py-1 text-[11px] font-medium rounded border transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0';
  const btnIdle = 'bg-white border-slate-200 text-[#172033] hover:bg-slate-50 hover:border-slate-300';
  const btnActive = 'bg-blue-600 border-blue-600 text-white';

  return (
    <div
      className={`relative w-full h-full overflow-hidden select-none ${
        visualMode === 'cad' ? 'bg-white' : 'bg-[#ebf1f8]'
      }`}
    >
      {/* Isolated WebGL Mount Container */}
      <div
        ref={mountRef}
        className={`w-full h-full ${
          cameraMode === 'pan' ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* 3D Projected Equipment Labels Layer */}
      <div ref={labelLayerRef} className="absolute inset-0 pointer-events-none overflow-hidden z-10" />

      {/* CAD Dimension Annotations Layer */}
      <div ref={dimLayerRef} className="absolute inset-0 pointer-events-none overflow-hidden z-10" />

      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/95 p-6">
          <div className="max-w-md border border-slate-200 bg-white p-6 rounded-lg shadow-sm text-center">
            <p className="text-sm font-semibold text-[#172033] mb-1">3D Viewport Notice</p>
            <p className="text-xs text-slate-600">{webglError}</p>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TOOLBAR SET A: STANDARD WORKSPACE MODE (TOP-LEFT, TOP-RIGHT, BOTTOM) */}
      {/* ================================================================= */}
      {!isFullscreen && (
        <>
          {/* TOP-LEFT TOOLBAR: Visualization Mode, Unit Selection, Visibility, Labels */}
          <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5 bg-white/96 border border-slate-200 rounded-lg px-2 py-1.5 shadow-sm pointer-events-auto">
            <div className="flex items-center bg-slate-100 p-0.5 rounded border border-slate-200">
              <button
                type="button"
                onClick={() => handleModeSwitch('industrial')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded whitespace-nowrap ${
                  visualMode === 'industrial' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Photorealistic Industrial Plant Mode"
              >
                Industrial Plant
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('cad')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded whitespace-nowrap ${
                  visualMode === 'cad' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Clean White Engineering CAD Inspection Mode"
              >
                Engineering CAD
              </button>
            </div>

            <select
              aria-label="Unit Camera Selection"
              value={selectedUnitView}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'OVERVIEW') triggerCameraPreset('OVERVIEW', OVERVIEW_CAM.pos, OVERVIEW_CAM.target);
                else if (v === 'CTRL') triggerCameraPreset('CTRL', [-14, 7, -2], [-21, 2.5, -11]);
                else {
                  const doc = UNIT_DOCS[v as ProcessUnitCode];
                  if (doc) triggerCameraPreset(v, doc.cameraPreset.pos, doc.cameraPreset.target);
                }
              }}
              className="bg-white border border-slate-200 rounded px-2 py-1 text-[11px] font-medium text-[#172033] focus:outline-none focus:border-blue-500"
            >
              <option value="OVERVIEW">Plant Overview</option>
              {unitCodes.map((c) => (
                <option key={c} value={c}>
                  {c} — {UNIT_DOCS[c].shortName}
                </option>
              ))}
              <option value="CTRL">Control Room</option>
            </select>

            <select
              aria-label="Equipment Visibility"
              value={equipVisibility}
              onChange={(e) => setEquipVisibility(e.target.value as 'all' | 'active' | 'isolated')}
              className="bg-white border border-slate-200 rounded px-2 py-1 text-[11px] text-[#172033] focus:outline-none focus:border-blue-500"
              title="Equipment Visibility Filter"
            >
              <option value="all">All Equipment</option>
              <option value="active">Active Only</option>
              <option value="isolated">Isolate Selected</option>
            </select>

            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              className={`${btnBase} ${showLabels ? btnActive : btnIdle}`}
              title="Toggle Equipment Tag Labels"
            >
              <Tag className="w-3.5 h-3.5" />
              Labels
            </button>

            <button
              type="button"
              onClick={() => setShowPipelines((v) => !v)}
              className={`${btnBase} ${showPipelines ? btnActive : btnIdle}`}
              title="Toggle Pipelines Visibility"
            >
              <GitFork className="w-3.5 h-3.5" />
              Pipes
            </button>
          </div>

          {/* TOP-RIGHT TOOLBAR: Camera Controls, Presets & ENTER IMMERSIVE 3D MODE */}
          <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1.5 bg-white/96 border border-slate-200 rounded-lg px-2 py-1.5 shadow-sm pointer-events-auto">
            <button
              type="button"
              onClick={() => setCameraMode('orbit')}
              className={`${btnBase} ${cameraMode === 'orbit' ? btnActive : btnIdle}`}
              title="Orbit Camera"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('pan')}
              className={`${btnBase} ${cameraMode === 'pan' ? btnActive : btnIdle}`}
              title="Pan Camera"
            >
              <Hand className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('first_person')}
              className={`${btnBase} ${cameraMode === 'first_person' ? btnActive : btnIdle}`}
              title="First-Person Walkthrough (WASD + Drag)"
            >
              <Footprints className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => { zoomCommandRef.current = 1; }}
              className={`${btnBase} ${btnIdle}`}
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => { zoomCommandRef.current = -1; }}
              className={`${btnBase} ${btnIdle}`}
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            <span className="w-px h-4 bg-slate-200" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setProjection((p) => (p === 'perspective' ? 'orthographic' : 'perspective'))}
              className={`${btnBase} ${projection === 'orthographic' ? btnActive : btnIdle}`}
              title="Toggle Perspective / Orthographic Projection"
            >
              <Grid className="w-3.5 h-3.5" />
              {projection === 'orthographic' ? 'Ortho' : 'Persp'}
            </button>

            <div className="hidden xl:flex items-center gap-1">
              {(['iso', 'top', 'front', 'side'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => applyStandardView(v)}
                  className={`${btnBase} ${btnIdle} capitalize`}
                  title={`${v.toUpperCase()} Camera View`}
                >
                  {v}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setExplodedPct(0);
                setCutawayMode(false);
                setEquipVisibility('all');
                applyStandardView('fit');
              }}
              className={`${btnBase} ${btnIdle}`}
              title="Reset & Fit Plant Camera"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <span className="w-px h-4 bg-slate-200" aria-hidden="true" />

            <button
              type="button"
              onClick={() => onToggleFullscreen(true)}
              className="px-2.5 py-1 text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              ENTER IMMERSIVE 3D MODE
            </button>
          </div>

          {/* BOTTOM TOOLBAR: Overview, Focus, Cutaway, Exploded, Isolation, CAD Dimensions, Flow */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center gap-2 bg-white/96 border border-slate-200 rounded-lg px-3 py-1.5 shadow-sm max-w-[96%] pointer-events-auto">
            <button
              type="button"
              onClick={() => applyStandardView('fit')}
              className={`${btnBase} ${btnIdle}`}
            >
              <Box className="w-3.5 h-3.5" />
              Plant Overview
            </button>

            <button
              type="button"
              disabled={!selectedTag}
              onClick={() => focusSelectedEquipment(visualMode === 'cad')}
              className={`${btnBase} ${btnIdle} disabled:opacity-40`}
            >
              <Focus className="w-3.5 h-3.5" />
              Focus {selectedTag ?? 'Equipment'}
            </button>

            <button
              type="button"
              onClick={() => setCutawayMode((v) => !v)}
              className={`${btnBase} ${cutawayMode ? btnActive : btnIdle}`}
            >
              <Eye className="w-3.5 h-3.5" />
              Cutaway
            </button>

            <button
              type="button"
              disabled={!selectedTag}
              onClick={() =>
                setEquipVisibility((v) => (v === 'isolated' ? 'all' : 'isolated'))
              }
              className={`${btnBase} ${equipVisibility === 'isolated' ? btnActive : btnIdle} disabled:opacity-40`}
            >
              Isolate
            </button>

            <button
              type="button"
              onClick={() => setShowDimensions((v) => !v)}
              className={`${btnBase} ${showDimensions ? btnActive : btnIdle}`}
              title="Toggle CAD Dimension Callouts"
            >
              <Ruler className="w-3.5 h-3.5" />
              Dimensions
            </button>

            <button
              type="button"
              onClick={() => setShowFlowAnim((v) => !v)}
              className={`${btnBase} ${showFlowAnim ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : btnIdle}`}
              title="Toggle Simulation Flow Animation"
            >
              {showFlowAnim ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              Flow
            </button>

            <div className="flex items-center gap-1.5 pl-1 border-l border-slate-200 text-[11px]">
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-600 whitespace-nowrap">Exploded</span>
              <input
                type="range"
                min={0}
                max={100}
                value={explodedPct}
                onChange={(e) => setExplodedPct(Number(e.target.value))}
                className="eng-slider w-20"
              />
              <span className="font-mono tabular-nums text-blue-700 w-8 text-right">{explodedPct}%</span>
            </div>
          </div>
        </>
      )}

      {/* ================================================================= */}
      {/* TOOLBAR SET B: DEDICATED FULLSCREEN IMMERSIVE 3D EXPLORER CONTROLS */}
      {/* ================================================================= */}
      {isFullscreen && (
        <>
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-1.5 bg-white/96 border border-slate-200 rounded-lg px-3 py-2 shadow-md max-w-[96vw] pointer-events-auto">
            <button
              type="button"
              onClick={() => onToggleFullscreen(false)}
              className="px-2.5 py-1 text-[11px] font-semibold bg-[#172033] hover:bg-slate-800 text-white rounded inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              Exit Fullscreen (ESC)
            </button>

            <span className="w-px h-4 bg-slate-200" aria-hidden="true" />

            <div className="flex items-center bg-slate-100 p-0.5 rounded border border-slate-200">
              <button
                type="button"
                onClick={() => handleModeSwitch('industrial')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                  visualMode === 'industrial' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Plant Mode
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('cad')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                  visualMode === 'cad' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                CAD Mode
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCameraMode('orbit')}
              className={`${btnBase} ${cameraMode === 'orbit' ? btnActive : btnIdle}`}
              title="Orbit"
            >
              <Camera className="w-3.5 h-3.5" />
              Orbit
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('pan')}
              className={`${btnBase} ${cameraMode === 'pan' ? btnActive : btnIdle}`}
              title="Pan"
            >
              <Hand className="w-3.5 h-3.5" />
              Pan
            </button>
            <button
              type="button"
              onClick={() => { zoomCommandRef.current = 1; }}
              className={`${btnBase} ${btnIdle}`}
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => { zoomCommandRef.current = -1; }}
              className={`${btnBase} ${btnIdle}`}
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyStandardView('fit')}
              className={`${btnBase} ${btnIdle}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>

            <span className="w-px h-4 bg-slate-200" aria-hidden="true" />

            {(['top', 'front', 'side', 'iso'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => applyStandardView(v)}
                className={`${btnBase} ${btnIdle} capitalize`}
              >
                {v}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setProjection((p) => (p === 'perspective' ? 'orthographic' : 'perspective'))}
              className={`${btnBase} ${projection === 'orthographic' ? btnActive : btnIdle}`}
            >
              {projection === 'orthographic' ? 'Ortho' : 'Persp'}
            </button>

            <span className="w-px h-4 bg-slate-200" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              className={`${btnBase} ${showLabels ? btnActive : btnIdle}`}
            >
              Labels
            </button>
            <button
              type="button"
              onClick={() => setShowPipelines((v) => !v)}
              className={`${btnBase} ${showPipelines ? btnActive : btnIdle}`}
            >
              Pipelines
            </button>
            <select
              aria-label="Fullscreen Equipment Visibility"
              value={equipVisibility}
              onChange={(e) => setEquipVisibility(e.target.value as 'all' | 'active' | 'isolated')}
              className="bg-white border border-slate-200 rounded px-1.5 py-1 text-[11px] text-[#172033]"
            >
              <option value="all">All Equip</option>
              <option value="active">Active</option>
              <option value="isolated">Isolated</option>
            </select>
            <button
              type="button"
              onClick={() => setCutawayMode((v) => !v)}
              className={`${btnBase} ${cutawayMode ? btnActive : btnIdle}`}
            >
              Cutaway
            </button>
            <button
              type="button"
              onClick={() => setShowFlowAnim((v) => !v)}
              className={`${btnBase} ${showFlowAnim ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : btnIdle}`}
            >
              Flow {showFlowAnim ? 'ON' : 'OFF'}
            </button>
            <div className="flex items-center gap-1 text-[11px] pl-1">
              <span className="text-slate-600">Explode</span>
              <input
                type="range"
                min={0}
                max={100}
                value={explodedPct}
                onChange={(e) => setExplodedPct(Number(e.target.value))}
                className="eng-slider w-16"
              />
            </div>
          </div>

          {/* Optional Compact Floating Equipment Card in Fullscreen Mode (Closable without exiting fullscreen!) */}
          {selectedEquip && fullscreenCardOpen && (
            <div className="absolute bottom-5 right-5 z-30 w-80 bg-white/96 border border-slate-200 rounded-lg shadow-md p-4 text-xs pointer-events-auto">
              <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2">
                <div>
                  <div className="font-mono text-[11px] text-blue-600 font-semibold">
                    {selectedEquip.tag} · {selectedEquip.unit} · {selectedEquip.status}
                  </div>
                  <h3 className="text-sm font-semibold text-[#172033] mt-0.5">{selectedEquip.name}</h3>
                  <p className="text-[11px] text-slate-500">{selectedEquip.type} · {selectedEquip.dimensions}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setFullscreenCardOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
                  title="Close Equipment Info Card"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-3 font-mono tabular-nums">
                <div className="bg-[#f7f9fc] border border-slate-200/80 rounded p-2">
                  <div className="text-[10px] font-sans text-slate-500">Temperature</div>
                  <div className="text-sm font-semibold text-[#172033]">{selectedEquip.temperature.toFixed(1)} °C</div>
                </div>
                <div className="bg-[#f7f9fc] border border-slate-200/80 rounded p-2">
                  <div className="text-[10px] font-sans text-slate-500">Pressure</div>
                  <div className="text-sm font-semibold text-[#172033]">{selectedEquip.pressure.toFixed(2)} bar</div>
                </div>
                <div className="bg-[#f7f9fc] border border-slate-200/80 rounded p-2">
                  <div className="text-[10px] font-sans text-slate-500">Flow Rate</div>
                  <div className="text-sm font-semibold text-[#172033]">
                    {selectedEquip.flowRate < 10 ? selectedEquip.flowRate.toFixed(3) : selectedEquip.flowRate.toFixed(1)} kg/h
                  </div>
                </div>
                <div className="bg-[#f7f9fc] border border-slate-200/80 rounded p-2">
                  <div className="text-[10px] font-sans text-slate-500">Level / Eff</div>
                  <div className="text-sm font-semibold text-emerald-700">
                    {selectedEquip.levelPct.toFixed(0)}% · {selectedEquip.efficiencyPct.toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleModeSwitch('cad');
                    focusSelectedEquipment(true);
                  }}
                  className="flex-1 py-1.5 text-[11px] font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded"
                >
                  Inspect in CAD Mode
                </button>
                <button
                  type="button"
                  onClick={() => focusSelectedEquipment(false)}
                  className="px-3 py-1.5 text-[11px] font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded"
                >
                  Center
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
