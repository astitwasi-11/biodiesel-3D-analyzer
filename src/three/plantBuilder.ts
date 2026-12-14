import * as THREE from 'three';
import { EquipmentItem } from '../simulation/types';

export interface AnimatedEquipmentHandle {
  tag: string;
  unit: string;
  root: THREE.Group;
  hitBox: THREE.Mesh;
  liquidMesh?: THREE.Mesh;
  liquidBaseY?: number;
  liquidMaxH?: number;
  lowerPhaseMesh?: THREE.Mesh;
  shellMesh?: THREE.Mesh;
  explodableTop?: THREE.Object3D;
  explodableBaseY?: number;
  agitator?: THREE.Object3D;
  pumpRotor?: THREE.Object3D;
  statusLight?: THREE.Mesh;
  labelAnchor: THREE.Vector3;
  dimTopAnchor: THREE.Vector3;
  dimSideAnchor: THREE.Vector3;
  boundingRadius: number;
  boundingHeight: number;
  highlightMeshes: THREE.Mesh[];
}

export interface PipeFlowTrack {
  curve: THREE.CatmullRomCurve3;
  streamId: string;
  color: number;
  particleCount: number;
  speedBase: number;
}

export interface BuiltPlantScene {
  plantGroup: THREE.Group;
  environmentGroup: THREE.Group;
  pipesGroup: THREE.Group;
  cadGridHelper: THREE.GridHelper;
  cadFloorPlane: THREE.Mesh;
  equipmentHandles: Map<string, AnimatedEquipmentHandle>;
  hitMeshes: THREE.Object3D[];
  pipeTracks: PipeFlowTrack[];
  flowParticlesMesh: THREE.InstancedMesh;
  particleTrackAssignments: Array<{ trackIdx: number; phaseOffset: number }>;
  disposables: Array<{ dispose: () => void }>;
}

function createLightConcreteTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dde3ec';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural concrete aggregate
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + Math.floor(i / 7)) % 512;
    const shade = 205 + ((i * 29) % 28);
    ctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Clean expansion joint seams
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 10);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBrushedSteelTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const alpha = 0.035 + ((y * 17) % 9) * 0.007;
    ctx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(30,41,59,${alpha * 0.7})`;
    ctx.fillRect(0, y, 256, 1);
  }
  // Subtle welded tank course lines
  ctx.fillStyle = 'rgba(71,85,105,0.22)';
  ctx.fillRect(0, 84, 256, 2);
  ctx.fillRect(0, 170, 256, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.36)');
  grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSafetyWalkwayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#334155';
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 14, 0);
    ctx.lineTo(x + 46, 64);
    ctx.lineTo(x + 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildIndustrialBiodieselPlant(
  equipmentList: EquipmentItem[],
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): BuiltPlantScene {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const concreteTex = track(createLightConcreteTexture(maxAniso));
  const steelTex = track(createBrushedSteelTexture('#dce3ec', maxAniso));
  const tankWhiteTex = track(createBrushedSteelTexture('#f1f5f9', maxAniso));
  const darkSteelTex = track(createBrushedSteelTexture('#64748b', maxAniso));
  const walkwayTex = track(createSafetyWalkwayTexture(maxAniso));
  const contactShadowTex = track(createContactShadowTexture());

  // Photorealistic Bright Architectural & CAD PBR Materials
  const matConcrete = track(
    new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.86,
      metalness: 0.04,
    })
  );
  const matSiteGround = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6ecf3,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const matAsphalt = track(
    new THREE.MeshStandardMaterial({
      color: 0x647082,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  const matBund = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.82,
      metalness: 0.06,
    })
  );
  const matStainless = track(
    new THREE.MeshStandardMaterial({
      map: steelTex,
      color: 0xe2e8f0,
      roughness: 0.24,
      metalness: 0.86,
    })
  );
  const matTankShell = track(
    new THREE.MeshStandardMaterial({
      map: tankWhiteTex,
      color: 0xf8fafc,
      roughness: 0.34,
      metalness: 0.28,
    })
  );
  const matDarkSteel = track(
    new THREE.MeshStandardMaterial({
      map: darkSteelTex,
      color: 0x475569,
      roughness: 0.5,
      metalness: 0.72,
    })
  );
  const matStructSteel = track(
    new THREE.MeshStandardMaterial({
      color: 0x526075,
      roughness: 0.48,
      metalness: 0.68,
    })
  );
  const matSafetyYellow = track(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.42,
      metalness: 0.2,
    })
  );
  const matWalkway = track(
    new THREE.MeshStandardMaterial({
      map: walkwayTex,
      roughness: 0.55,
      metalness: 0.1,
    })
  );
  const matMotorBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      roughness: 0.32,
      metalness: 0.48,
    })
  );
  const matCopperCoil = track(
    new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.24,
      metalness: 0.88,
    })
  );
  const matValveRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.36,
      metalness: 0.28,
    })
  );
  const matGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.04,
      transparent: true,
      opacity: isSoftwareGl ? 0.32 : 0.26,
      depthWrite: false,
      clearcoat: 1.0,
    })
  );
  const matContactShadow = track(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );

  const plantGroup = new THREE.Group();
  plantGroup.name = 'BIOPLANT_3D_ROOT';

  const environmentGroup = new THREE.Group();
  environmentGroup.name = 'PLANT_ENVIRONMENT';
  plantGroup.add(environmentGroup);

  // CAD Mode Clean Studio Reference Floor & Grid (Hidden in Industrial Mode, Shown in CAD Mode)
  const cadFloorPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(240, 200)),
    track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92, metalness: 0.0 }))
  );
  cadFloorPlane.rotation.x = -Math.PI / 2;
  cadFloorPlane.position.y = -0.02;
  cadFloorPlane.receiveShadow = true;
  cadFloorPlane.visible = false;
  plantGroup.add(cadFloorPlane);

  const cadGridHelper = new THREE.GridHelper(120, 60, 0x94a3b8, 0xe2e8f0);
  cadGridHelper.position.y = 0.005;
  cadGridHelper.visible = false;
  plantGroup.add(cadGridHelper);

  // =========================================================================
  // 1. ARCHITECTURAL INDUSTRIAL SITE, CONCRETE PAD, ROADS & CONTAINMENT BUNDS
  // =========================================================================
  const siteGround = new THREE.Mesh(track(new THREE.PlaneGeometry(360, 280)), matSiteGround);
  siteGround.rotation.x = -Math.PI / 2;
  siteGround.position.y = -0.06;
  siteGround.receiveShadow = true;
  environmentGroup.add(siteGround);

  const mainPad = new THREE.Mesh(track(new THREE.BoxGeometry(74, 0.24, 38)), matConcrete);
  mainPad.position.set(3, -0.12, 2);
  mainPad.receiveShadow = true;
  environmentGroup.add(mainPad);

  const roadSouth = new THREE.Mesh(track(new THREE.BoxGeometry(86, 0.06, 6.5)), matAsphalt);
  roadSouth.position.set(3, -0.02, 23.5);
  roadSouth.receiveShadow = true;
  environmentGroup.add(roadSouth);

  const roadEast = new THREE.Mesh(track(new THREE.BoxGeometry(7.0, 0.06, 48)), matAsphalt);
  roadEast.position.set(41, -0.02, 2);
  roadEast.receiveShadow = true;
  environmentGroup.add(roadEast);

  const walkwayStripe = new THREE.Mesh(track(new THREE.BoxGeometry(68, 0.03, 0.35)), matWalkway);
  walkwayStripe.position.set(3, 0.015, 19.6);
  environmentGroup.add(walkwayStripe);

  const addBund = (cx: number, cz: number, w: number, d: number, h = 0.72) => {
    const t = 0.28;
    const g = new THREE.Group();
    const north = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, t)), matBund);
    north.position.set(cx, h / 2, cz - d / 2);
    const south = north.clone();
    south.position.z = cz + d / 2;
    const west = new THREE.Mesh(track(new THREE.BoxGeometry(t, h, d)), matBund);
    west.position.set(cx - w / 2, h / 2, cz);
    const east = west.clone();
    east.position.x = cx + w / 2;
    [north, south, west, east].forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    });
    environmentGroup.add(g);
  };

  addBund(-24, 4.5, 8.2, 13.5, 0.78);
  addBund(-7.5, -8.5, 10.5, 7.2, 0.72);
  addBund(29.5, 3.8, 7.6, 8.0, 0.78);
  addBund(12.5, 12.5, 12.5, 5.6, 0.64);

  // =========================================================================
  // 2. STRUCTURAL STEEL PIPE RACK, PLATFORMS, LADDERS, CONTROL ROOM & GANTRY
  // =========================================================================
  const pipeRackGroup = new THREE.Group();
  const rackZ = -1.2;
  const rackY = 4.6;
  const colGeo = track(new THREE.BoxGeometry(0.24, rackY + 0.6, 0.24));
  const beamGeo = track(new THREE.BoxGeometry(0.22, 0.24, 2.5));
  const stringerGeo = track(new THREE.BoxGeometry(56, 0.16, 0.16));

  for (let x = -22; x <= 30; x += 6.5) {
    const c1 = new THREE.Mesh(colGeo, matStructSteel);
    c1.position.set(x, (rackY + 0.6) / 2, rackZ - 1.05);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(colGeo, matStructSteel);
    c2.position.set(x, (rackY + 0.6) / 2, rackZ + 1.05);
    c2.castShadow = true;
    const cross = new THREE.Mesh(beamGeo, matStructSteel);
    cross.position.set(x, rackY, rackZ);
    const crossLow = new THREE.Mesh(beamGeo, matStructSteel);
    crossLow.position.set(x, rackY - 1.15, rackZ);
    pipeRackGroup.add(c1, c2, cross, crossLow);
  }
  const str1 = new THREE.Mesh(stringerGeo, matStructSteel);
  str1.position.set(4, rackY - 0.12, rackZ - 1.05);
  const str2 = new THREE.Mesh(stringerGeo, matStructSteel);
  str2.position.set(4, rackY - 0.12, rackZ + 1.05);
  pipeRackGroup.add(str1, str2);
  environmentGroup.add(pipeRackGroup);

  const addPlatform = (cx: number, cz: number, w: number, d: number, yLevel: number) => {
    const pg = new THREE.Group();
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.14, d)), matDarkSteel);
    deck.position.set(cx, yLevel, cz);
    deck.castShadow = true;
    deck.receiveShadow = true;
    pg.add(deck);

    const pColGeo = track(new THREE.BoxGeometry(0.2, yLevel, 0.2));
    [
      [-w / 2 + 0.15, -d / 2 + 0.15],
      [w / 2 - 0.15, -d / 2 + 0.15],
      [-w / 2 + 0.15, d / 2 - 0.15],
      [w / 2 - 0.15, d / 2 - 0.15],
    ].forEach(([ox, oz]) => {
      const col = new THREE.Mesh(pColGeo, matStructSteel);
      col.position.set(cx + ox, yLevel / 2, cz + oz);
      col.castShadow = true;
      pg.add(col);
    });

    const railH = 1.05;
    const postGeo = track(new THREE.CylinderGeometry(0.032, 0.032, railH, 6));
    const railXGeo = track(new THREE.BoxGeometry(w, 0.048, 0.048));
    const railZGeo = track(new THREE.BoxGeometry(0.048, 0.048, d));

    [railH, railH * 0.5].forEach((rh) => {
      const rx1 = new THREE.Mesh(railXGeo, matSafetyYellow);
      rx1.position.set(cx, yLevel + rh, cz - d / 2 + 0.05);
      const rx2 = rx1.clone();
      rx2.position.z = cz + d / 2 - 0.05;
      const rz1 = new THREE.Mesh(railZGeo, matSafetyYellow);
      rz1.position.set(cx - w / 2 + 0.05, yLevel + rh, cz);
      const rz2 = rz1.clone();
      rz2.position.x = cx + w / 2 - 0.05;
      pg.add(rx1, rx2, rz1, rz2);
    });

    for (let px = -w / 2 + 0.1; px <= w / 2; px += w / 2 - 0.1) {
      const post1 = new THREE.Mesh(postGeo, matSafetyYellow);
      post1.position.set(cx + px, yLevel + railH / 2, cz - d / 2 + 0.05);
      const post2 = post1.clone();
      post2.position.z = cz + d / 2 - 0.05;
      pg.add(post1, post2);
    }

    const ladderH = yLevel + 0.8;
    const stileGeo = track(new THREE.CylinderGeometry(0.032, 0.032, ladderH, 6));
    const rungGeo = track(new THREE.CylinderGeometry(0.02, 0.02, 0.52, 6));
    const lx = cx - w / 2 + 0.9;
    const lz = cz + d / 2 + 0.12;
    const st1 = new THREE.Mesh(stileGeo, matSafetyYellow);
    st1.position.set(lx - 0.25, ladderH / 2, lz);
    const st2 = new THREE.Mesh(stileGeo, matSafetyYellow);
    st2.position.set(lx + 0.25, ladderH / 2, lz);
    pg.add(st1, st2);
    for (let ry = 0.35; ry < ladderH - 0.2; ry += 0.35) {
      const rung = new THREE.Mesh(rungGeo, matSafetyYellow);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(lx, ry, lz);
      pg.add(rung);
    }
    environmentGroup.add(pg);
  };

  addPlatform(0, 2.5, 5.4, 5.2, 3.3);
  addPlatform(10.5, -6.5, 4.2, 4.2, 5.2);

  // Architectural White-Clad Industrial Control Room Building
  const ctrlRoom = new THREE.Group();
  const crBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(10.5, 4.2, 6.4)),
    track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65, metalness: 0.12 }))
  );
  crBody.position.set(-21, 2.1, -11.5);
  crBody.castShadow = true;
  crBody.receiveShadow = true;
  const crRoof = new THREE.Mesh(track(new THREE.BoxGeometry(11.1, 0.35, 7.0)), matStructSteel);
  crRoof.position.set(-21, 4.35, -11.5);
  const crWindow = new THREE.Mesh(
    track(new THREE.BoxGeometry(7.2, 1.5, 0.14)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        roughness: 0.1,
        metalness: 0.72,
      })
    )
  );
  crWindow.position.set(-21, 2.4, -8.25);
  const crHvac = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 1.0, 1.8)), matStainless);
  crHvac.position.set(-23.5, 5.0, -12.0);
  const crAccent = new THREE.Mesh(
    track(new THREE.BoxGeometry(10.6, 0.26, 6.5)),
    track(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.2 }))
  );
  crAccent.position.set(-21, 3.85, -11.5);
  ctrlRoom.add(crBody, crRoof, crWindow, crHvac, crAccent);
  environmentGroup.add(ctrlRoom);

  // Dispatch Truck Loading Gantry Bay
  const gantry = new THREE.Group();
  const gRoof = new THREE.Mesh(track(new THREE.BoxGeometry(5.6, 0.28, 8.2)), matStructSteel);
  gRoof.position.set(34.5, 5.2, -3.0);
  gRoof.castShadow = true;
  gantry.add(gRoof);
  [
    [32.2, -6.6],
    [36.8, -6.6],
    [32.2, 0.6],
    [36.8, 0.6],
  ].forEach(([gx, gz]) => {
    const gCol = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 5.2, 0.24)), matSafetyYellow);
    gCol.position.set(gx, 2.6, gz);
    gCol.castShadow = true;
    gantry.add(gCol);
  });
  const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 3.2, 10)), matStainless);
  arm.rotation.z = Math.PI / 3;
  arm.position.set(33.3, 3.6, -3.0);
  gantry.add(arm);
  environmentGroup.add(gantry);

  // =========================================================================
  // 3. COMPOSITE CAD-DETAILED MULTI-PART EQUIPMENT (WITH FLANGES, NOZZLES & BOLTS)
  // =========================================================================
  const equipmentHandles = new Map<string, AnimatedEquipmentHandle>();
  const hitMeshes: THREE.Object3D[] = [];

  const getUnitBandColor = (unit: string, tag: string): number => {
    if (tag === 'TK-301' || tag === 'M-301' || tag === 'TK-601' || tag === 'C-601') return 0x0891b2;
    if (unit === 'U100' || unit === 'U200') return 0xd97706;
    if (unit === 'U400') return 0x2563eb;
    if (unit === 'U500' || unit === 'U700' || unit === 'U800') return 0x0284c7;
    if (unit === 'U900') return 0x16a34a;
    if (unit === 'U1000') return 0x7c3aed;
    return 0x2563eb;
  };

  const getLiquidColorForUnit = (unit: string, tag: string): number => {
    if (tag === 'TK-301' || tag === 'M-301' || tag === 'TK-601' || tag === 'C-601') return 0x06b6d4;
    if (unit === 'U100' || unit === 'U200') return 0xb45309;
    if (unit === 'U400') return 0xd97706;
    if (unit === 'U500' || unit === 'U700' || unit === 'U800') return 0xeab308;
    if (unit === 'U900') return 0x16a34a;
    if (unit === 'U1000') return 0x7c3aed;
    return 0xd97706;
  };

  // Helper: Add bolted CAD flange collar
  const addBoltedFlange = (parent: THREE.Object3D, radius: number, y: number) => {
    const flange = new THREE.Mesh(track(new THREE.CylinderGeometry(radius + 0.13, radius + 0.13, 0.11, 24)), matDarkSteel);
    flange.position.y = y;
    parent.add(flange);
    const boltGeo = track(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 6));
    const boltCount = 12;
    const boltInst = new THREE.InstancedMesh(boltGeo, matStainless, boltCount);
    const m = new THREE.Matrix4();
    for (let i = 0; i < boltCount; i++) {
      const a = (i / boltCount) * Math.PI * 2;
      m.makeTranslation(Math.cos(a) * (radius + 0.08), y, Math.sin(a) * (radius + 0.08));
      boltInst.setMatrixAt(i, m);
    }
    boltInst.computeBoundingSphere();
    parent.add(boltInst);
  };

  // Helper: Add side process nozzle with flange
  const addSideNozzle = (parent: THREE.Object3D, x: number, y: number, z: number, dirX: number) => {
    const noz = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 12)), matStainless);
    noz.rotation.z = Math.PI / 2;
    noz.position.set(x + dirX * 0.2, y, z);
    const flg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 14)), matDarkSteel);
    flg.rotation.z = Math.PI / 2;
    flg.position.set(x + dirX * 0.4, y, z);
    parent.add(noz, flg);
  };

  equipmentList.forEach((eq) => {
    const group = new THREE.Group();
    group.name = eq.tag;
    group.position.set(eq.position3D[0], eq.position3D[1], eq.position3D[2]);
    const highlightMeshes: THREE.Mesh[] = [];

    const cloneMatForHighlight = (base: THREE.MeshStandardMaterial) => track(base.clone());
    const bandColor = getUnitBandColor(eq.unit, eq.tag);
    const matBand = track(
      new THREE.MeshStandardMaterial({
        color: bandColor,
        roughness: 0.36,
        metalness: 0.22,
      })
    );

    let liquidMesh: THREE.Mesh | undefined;
    let lowerPhaseMesh: THREE.Mesh | undefined;
    let liquidBaseY = 0.5;
    let liquidMaxH = 2.0;
    let shellMesh: THREE.Mesh | undefined;
    let explodableTop: THREE.Object3D | undefined;
    let explodableBaseY = 0;
    let agitator: THREE.Object3D | undefined;
    let pumpRotor: THREE.Object3D | undefined;
    let statusLight: THREE.Mesh | undefined;
    let hitW = 2.2;
    let hitH = 3.5;
    let hitD = 2.2;
    let boundR = 1.6;

    const liqColor = getLiquidColorForUnit(eq.unit, eq.tag);
    const matLiquid = track(
      new THREE.MeshStandardMaterial({
        color: liqColor,
        roughness: 0.24,
        metalness: 0.08,
      })
    );

    if (eq.type === 'Storage Tank') {
      const isLarge = eq.tag === 'TK-101' || eq.tag === 'TK-901';
      const isMed = eq.tag === 'TK-102' || eq.tag === 'TK-301';
      const r = isLarge ? 1.85 : isMed ? 1.45 : 1.05;
      const h = isLarge ? 4.4 : isMed ? 3.8 : 2.9;
      hitW = r * 2.2;
      hitH = h + 1.0;
      hitD = r * 2.2;
      boundR = r;

      const plinth = new THREE.Mesh(track(new THREE.CylinderGeometry(r + 0.18, r + 0.24, 0.32, 24)), matBund);
      plinth.position.y = 0.16;
      plinth.receiveShadow = true;
      group.add(plinth);

      const shellMat = cloneMatForHighlight(matTankShell);
      shellMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, h, 32)), shellMat);
      shellMesh.position.y = 0.32 + h / 2;
      shellMesh.castShadow = true;
      shellMesh.receiveShadow = true;
      highlightMeshes.push(shellMesh);
      group.add(shellMesh);

      // Color-coded industrial identification band
      const idBand = new THREE.Mesh(track(new THREE.CylinderGeometry(r + 0.015, r + 0.015, 0.42, 32)), matBand);
      idBand.position.y = 0.32 + h * 0.78;
      group.add(idBand);

      // CAD Side Nozzle
      addSideNozzle(group, r, 0.9, 0, 1);

      // Sight-glass level gauge
      const sightFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.4, h * 0.76, 0.16)), matDarkSteel);
      sightFrame.position.set(0, 0.32 + h / 2, r - 0.04);
      group.add(sightFrame);
      const sightGlass = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, h * 0.72, 0.18)), matGlass);
      sightGlass.position.set(0, 0.32 + h / 2, r + 0.02);
      sightGlass.renderOrder = 3;
      group.add(sightGlass);

      liquidMaxH = h * 0.86;
      liquidBaseY = 0.36;
      liquidMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.91, r * 0.91, 1, 20)), matLiquid);
      liquidMesh.position.y = liquidBaseY + liquidMaxH * 0.5;
      group.add(liquidMesh);
      const extBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 1, 0.08)), matLiquid);
      extBar.position.set(0, 0, r * 0.96);
      liquidMesh.add(extBar);

      const topGroup = new THREE.Group();
      explodableBaseY = 0.32 + h;
      topGroup.position.y = explodableBaseY;
      addBoltedFlange(topGroup, r * 0.96, 0);
      const roof = new THREE.Mesh(track(new THREE.ConeGeometry(r + 0.08, 0.72, 32)), matStainless);
      roof.position.y = 0.38;
      roof.castShadow = true;
      const vent = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 0.48, 12)), matDarkSteel);
      vent.position.set(0.35, 0.74, 0);
      const manway = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16)), matDarkSteel);
      manway.position.set(-0.5, 0.38, 0.3);
      topGroup.add(roof, vent, manway);
      explodableTop = topGroup;
      group.add(topGroup);
    } else if (eq.type === 'CSTR Reactor' || eq.type === 'Mixing Vessel') {
      const isHero = eq.tag === 'R-401';
      const r = isHero ? 1.35 : 0.95;
      const h = isHero ? 3.2 : 2.3;
      const legH = isHero ? 1.1 : 0.85;
      hitW = r * 2.4;
      hitH = legH + h + 2.1;
      hitD = r * 2.4;
      boundR = r + 0.2;

      const legGeo = track(new THREE.CylinderGeometry(0.1, 0.12, legH + 0.4, 12));
      const padGeo = track(new THREE.CylinderGeometry(0.22, 0.24, 0.1, 12));
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const lx = Math.cos(ang) * (r * 0.82);
        const lz = Math.sin(ang) * (r * 0.82);
        const leg = new THREE.Mesh(legGeo, matStructSteel);
        leg.position.set(lx, (legH + 0.4) / 2, lz);
        leg.castShadow = true;
        const foot = new THREE.Mesh(padGeo, matDarkSteel);
        foot.position.set(lx, 0.05, lz);
        group.add(leg, foot);
      }

      const botHead = new THREE.Mesh(
        track(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)),
        matStainless
      );
      botHead.scale.y = 0.45;
      botHead.position.y = legH;
      group.add(botHead);

      const shellMat = cloneMatForHighlight(matStainless);
      shellMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, h, 32)), shellMat);
      shellMesh.position.y = legH + h / 2;
      shellMesh.castShadow = true;
      highlightMeshes.push(shellMesh);
      group.add(shellMesh);

      // Heating jacket coils + feed/discharge nozzles
      for (let cy = 0; cy < 4; cy++) {
        const coil = new THREE.Mesh(track(new THREE.TorusGeometry(r + 0.07, 0.052, 10, 32)), matCopperCoil);
        coil.rotation.x = Math.PI / 2;
        coil.position.y = legH + 0.45 + cy * (h * 0.22);
        group.add(coil);
      }
      addSideNozzle(group, r, legH + h * 0.78, 0, 1);
      addSideNozzle(group, -r, legH + h * 0.78, 0, -1);

      const portalGlass = new THREE.Mesh(
        track(new THREE.CylinderGeometry(r + 0.02, r + 0.02, h * 0.72, 16, 1, true, -0.52, 1.04)),
        matGlass
      );
      portalGlass.position.y = legH + h / 2;
      portalGlass.renderOrder = 4;
      group.add(portalGlass);

      liquidMaxH = h * 0.88;
      liquidBaseY = legH + 0.05;
      liquidMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.88, r * 0.88, 1, 22)), matLiquid);
      liquidMesh.position.y = liquidBaseY + liquidMaxH * 0.5;
      group.add(liquidMesh);

      const agGroup = new THREE.Group();
      agGroup.position.y = legH + h / 2;
      const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.065, 0.065, h + 1.0, 12)), matStainless);
      agGroup.add(shaft);
      [-h * 0.26, h * 0.06].forEach((by) => {
        const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 14)), matDarkSteel);
        hub.position.y = by;
        agGroup.add(hub);
        for (let b = 0; b < 4; b++) {
          const blade = new THREE.Mesh(track(new THREE.BoxGeometry(r * 0.62, 0.18, 0.05)), matSafetyYellow);
          const a = (b * Math.PI) / 2;
          blade.position.set(Math.cos(a) * (r * 0.35), by, Math.sin(a) * (r * 0.35));
          blade.rotation.y = -a;
          blade.rotation.x = 0.4;
          agGroup.add(blade);
        }
      });
      agitator = agGroup;
      group.add(agGroup);

      const topGroup = new THREE.Group();
      explodableBaseY = legH + h;
      topGroup.position.y = explodableBaseY;
      addBoltedFlange(topGroup, r, 0);
      const topDome = new THREE.Mesh(
        track(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2)),
        matStainless
      );
      topDome.scale.y = 0.45;
      const gearbox = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.38, 0.42, 16)), matDarkSteel);
      gearbox.position.y = r * 0.45 + 0.25;
      const motor = new THREE.Mesh(track(new THREE.CylinderGeometry(0.34, 0.34, 0.88, 18)), matMotorBlue);
      motor.position.y = r * 0.45 + 0.9;
      motor.castShadow = true;
      const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8)), matStainless);
      stem.position.set(r * 0.55, 0.55, 0.2);
      const gauge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.16, 0.09, 14)), matValveRed);
      gauge.rotation.x = Math.PI / 2;
      gauge.position.set(r * 0.55, 0.95, 0.2);
      topGroup.add(topDome, gearbox, motor, stem, gauge);
      explodableTop = topGroup;
      group.add(topGroup);
    } else if (eq.type === 'Separator / Decanter' && eq.tag === 'V-501') {
      const r = 1.15;
      const len = 3.8;
      const saddleH = 1.1;
      hitW = len + 1.0;
      hitH = saddleH + r * 2 + 0.8;
      hitD = r * 2.4;
      boundR = 2.2;

      [-1.1, 1.1].forEach((sx) => {
        const sad = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, saddleH + 0.35, r * 1.7)), matStructSteel);
        sad.position.set(sx, (saddleH + 0.35) / 2, 0);
        sad.castShadow = true;
        group.add(sad);
      });

      const shellMat = cloneMatForHighlight(matStainless);
      shellMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, len, 28)), shellMat);
      shellMesh.rotation.z = Math.PI / 2;
      shellMesh.position.y = saddleH + r;
      shellMesh.castShadow = true;
      highlightMeshes.push(shellMesh);
      group.add(shellMesh);

      [-len / 2, len / 2].forEach((ex) => {
        const cap = new THREE.Mesh(track(new THREE.SphereGeometry(r, 24, 14)), matStainless);
        cap.scale.x = 0.42;
        cap.position.set(ex, saddleH + r, 0);
        group.add(cap);
      });

      const glassWindow = new THREE.Mesh(track(new THREE.BoxGeometry(len * 0.68, r * 1.4, 0.16)), matGlass);
      glassWindow.position.set(0, saddleH + r, r + 0.02);
      glassWindow.renderOrder = 4;
      group.add(glassWindow);

      liquidMaxH = r * 1.3;
      liquidBaseY = saddleH + r - liquidMaxH / 2;
      liquidMesh = new THREE.Mesh(track(new THREE.BoxGeometry(len * 0.64, 1, 0.12)), matLiquid);
      liquidMesh.position.set(0, liquidBaseY + liquidMaxH * 0.6, r - 0.02);
      group.add(liquidMesh);

      const matGlycPhase = track(
        new THREE.MeshStandardMaterial({
          color: 0x6d28d9,
          roughness: 0.32,
          metalness: 0.08,
        })
      );
      lowerPhaseMesh = new THREE.Mesh(track(new THREE.BoxGeometry(len * 0.64, 1, 0.14)), matGlycPhase);
      lowerPhaseMesh.position.set(0, liquidBaseY + 0.2, r - 0.01);
      group.add(lowerPhaseMesh);

      const topGroup = new THREE.Group();
      explodableBaseY = saddleH + r * 2;
      topGroup.position.y = explodableBaseY;
      const nozzle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 14)), matDarkSteel);
      nozzle.position.y = 0.25;
      const valve = new THREE.Mesh(track(new THREE.TorusGeometry(0.18, 0.045, 8, 16)), matValveRed);
      valve.rotation.x = Math.PI / 2;
      valve.position.set(0.8, 0.45, 0);
      topGroup.add(nozzle, valve);
      explodableTop = topGroup;
      group.add(topGroup);
    } else if (eq.type === 'Flash / Distillation Column') {
      const r = 0.85;
      const h = 7.6;
      const skirtH = 1.2;
      hitW = 2.6;
      hitH = skirtH + h + 1.2;
      hitD = 2.6;
      boundR = 1.6;

      const skirt = new THREE.Mesh(track(new THREE.CylinderGeometry(r + 0.08, r + 0.28, skirtH, 24)), matDarkSteel);
      skirt.position.y = skirtH / 2;
      skirt.castShadow = true;
      group.add(skirt);

      const shellMat = cloneMatForHighlight(matStainless);
      shellMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, h, 28)), shellMat);
      shellMesh.position.y = skirtH + h / 2;
      shellMesh.castShadow = true;
      highlightMeshes.push(shellMesh);
      group.add(shellMesh);

      addSideNozzle(group, r, skirtH + h * 0.45, 0, 1);
      addSideNozzle(group, -r, skirtH + h * 0.2, 0, -1);

      const trayGroup = new THREE.Group();
      explodableBaseY = skirtH + h;
      addBoltedFlange(trayGroup, r, 0);
      for (let ty = 1.2; ty < h - 0.6; ty += 0.85) {
        const tray = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.09, 20)), matCopperCoil);
        tray.position.y = ty - h;
        trayGroup.add(tray);
      }
      const topDome = new THREE.Mesh(
        track(new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2)),
        matStainless
      );
      topDome.scale.y = 0.55;
      const overheadPipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 14)), matDarkSteel);
      overheadPipe.position.y = 0.7;
      trayGroup.add(topDome, overheadPipe);
      trayGroup.position.y = explodableBaseY;
      explodableTop = trayGroup;
      group.add(trayGroup);

      liquidMaxH = 2.4;
      liquidBaseY = skirtH + 0.1;
      liquidMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.88, r * 0.88, 1, 18)), matLiquid);
      liquidMesh.position.y = liquidBaseY + 1.0;
      group.add(liquidMesh);

      for (let ry = 2.4; ry < h + skirtH; ry += 1.8) {
        const ring = new THREE.Mesh(track(new THREE.TorusGeometry(r + 0.04, 0.045, 8, 24)), matBand);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = ry;
        group.add(ring);
      }
    } else if (eq.type === 'Heat Exchanger') {
      const r = 0.48;
      const len = 2.6;
      const legH = 0.95;
      hitW = len + 0.8;
      hitH = legH + r * 2 + 0.6;
      hitD = 1.6;
      boundR = 1.5;

      [-0.85, 0.85].forEach((sx) => {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, legH, 0.75)), matStructSteel);
        leg.position.set(sx, legH / 2, 0);
        leg.castShadow = true;
        group.add(leg);
      });
      const shellMat = cloneMatForHighlight(matStainless);
      shellMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, len, 24)), shellMat);
      shellMesh.rotation.z = Math.PI / 2;
      shellMesh.position.y = legH + r;
      shellMesh.castShadow = true;
      highlightMeshes.push(shellMesh);
      group.add(shellMesh);

      // Copper thermal band
      const tBand = new THREE.Mesh(track(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.45, 24)), matCopperCoil);
      tBand.rotation.z = Math.PI / 2;
      tBand.position.y = legH + r;
      group.add(tBand);

      [-len / 2 - 0.12, len / 2 + 0.12].forEach((fx) => {
        const flange = new THREE.Mesh(track(new THREE.CylinderGeometry(r + 0.11, r + 0.11, 0.16, 20)), matDarkSteel);
        flange.rotation.z = Math.PI / 2;
        flange.position.set(fx, legH + r, 0);
        group.add(flange);
      });
    } else if (eq.type === 'Pump') {
      hitW = 1.8;
      hitH = 1.4;
      hitD = 1.4;
      boundR = 1.1;

      const skid = new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 0.18, 0.92)), matStructSteel);
      skid.position.y = 0.09;
      skid.castShadow = true;
      group.add(skid);

      const motorMat = cloneMatForHighlight(matMotorBlue);
      const motor = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 0.72, 18)), motorMat);
      motor.rotation.z = Math.PI / 2;
      motor.position.set(-0.32, 0.52, 0);
      motor.castShadow = true;
      highlightMeshes.push(motor);
      group.add(motor);

      const volute = new THREE.Mesh(track(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 18)), matStainless);
      volute.rotation.z = Math.PI / 2;
      volute.position.set(0.38, 0.52, 0);
      group.add(volute);

      const rotor = new THREE.Group();
      rotor.position.set(0.14, 0.52, 0);
      const hub = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.22, 0.22)), matSafetyYellow);
      rotor.add(hub);
      pumpRotor = rotor;
      group.add(rotor);

      const riser = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 12)), matStainless);
      riser.position.set(0.38, 0.92, 0);
      const wheel = new THREE.Mesh(track(new THREE.TorusGeometry(0.14, 0.032, 8, 14)), matValveRed);
      wheel.position.set(0.38, 1.05, 0.16);
      group.add(riser, wheel);
    } else {
      const isTall = eq.type === 'Vacuum Dryer' || eq.type === 'Adsorption Column';
      const isSmall = eq.type === 'Filter';
      const r = isSmall ? 0.45 : isTall ? 0.88 : 0.82;
      const h = isSmall ? 1.5 : isTall ? 3.8 : 2.6;
      const legH = isSmall ? 0.5 : 0.85;
      hitW = r * 2.5;
      hitH = legH + h + 1.1;
      hitD = r * 2.5;
      boundR = r + 0.15;

      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.08, legH + 0.2, 10)), matStructSteel);
        leg.position.set(Math.cos(a) * (r * 0.78), (legH + 0.2) / 2, Math.sin(a) * (r * 0.78));
        group.add(leg);
      }

      const shellMat = cloneMatForHighlight(eq.type === 'Adsorption Column' ? matTankShell : matStainless);
      shellMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, h, 26)), shellMat);
      shellMesh.position.y = legH + h / 2;
      shellMesh.castShadow = true;
      highlightMeshes.push(shellMesh);
      group.add(shellMesh);

      const vBand = new THREE.Mesh(track(new THREE.CylinderGeometry(r + 0.015, r + 0.015, 0.28, 26)), matBand);
      vBand.position.y = legH + h * 0.72;
      group.add(vBand);
      addSideNozzle(group, r, legH + h * 0.5, 0, 1);

      liquidMaxH = h * 0.82;
      liquidBaseY = legH + 0.08;
      liquidMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.85, r * 0.85, 1, 18)), matLiquid);
      liquidMesh.position.y = liquidBaseY + liquidMaxH * 0.5;
      group.add(liquidMesh);

      const topGroup = new THREE.Group();
      explodableBaseY = legH + h;
      topGroup.position.y = explodableBaseY;
      addBoltedFlange(topGroup, r, 0);
      const dome = new THREE.Mesh(
        track(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)),
        matStainless
      );
      dome.scale.y = 0.45;
      const capNoz = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.12, 0.35, 12)), matDarkSteel);
      capNoz.position.y = r * 0.45 + 0.16;
      topGroup.add(dome, capNoz);
      explodableTop = topGroup;
      group.add(topGroup);
    }

    // Soft radial contact shadow plane directly beneath every piece of equipment
    const shadowDisc = new THREE.Mesh(
      track(new THREE.PlaneGeometry(boundR * 3.1, boundR * 3.1)),
      matContactShadow
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.018;
    group.add(shadowDisc);

    // Operating Status Beacon Lamp
    const statusMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x16a34a,
        emissive: 0x16a34a,
        emissiveIntensity: 0.45,
        roughness: 0.25,
      })
    );
    statusLight = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 12)), statusMat);
    statusLight.position.set(0, hitH - 0.15, 0);
    group.add(statusLight);

    // Invisible proxy hit box for fast raycasting
    const hitBox = new THREE.Mesh(
      track(new THREE.BoxGeometry(hitW, hitH, hitD)),
      track(new THREE.MeshBasicMaterial({ visible: false }))
    );
    hitBox.position.y = hitH / 2;
    hitBox.userData.equipmentTag = eq.tag;
    hitMeshes.push(hitBox);
    group.add(hitBox);

    plantGroup.add(group);

    equipmentHandles.set(eq.tag, {
      tag: eq.tag,
      unit: eq.unit,
      root: group,
      hitBox,
      liquidMesh,
      liquidBaseY,
      liquidMaxH,
      lowerPhaseMesh,
      shellMesh,
      explodableTop,
      explodableBaseY,
      agitator,
      pumpRotor,
      statusLight,
      labelAnchor: new THREE.Vector3(eq.position3D[0], hitH + 0.45, eq.position3D[2]),
      dimTopAnchor: new THREE.Vector3(eq.position3D[0], hitH + 0.15, eq.position3D[2]),
      dimSideAnchor: new THREE.Vector3(eq.position3D[0] + boundR + 0.6, hitH * 0.5, eq.position3D[2]),
      boundingRadius: boundR,
      boundingHeight: hitH,
      highlightMeshes,
    });
  });

  // =========================================================================
  // 4. COLOR-CODED INDUSTRIAL PIPING NETWORK (PROCESS + RECYCLE + UTILITIES)
  // =========================================================================
  const pipesGroup = new THREE.Group();
  pipesGroup.name = 'PLANT_PIPELINES';
  plantGroup.add(pipesGroup);

  const pipeDefinitions: Array<{
    streamId: string;
    color: number;
    radius: number;
    points: Array<[number, number, number]>;
  }> = [
    // Raw WCO Oil (Amber)
    { streamId: 'S-101', color: 0xb45309, radius: 0.11, points: [[-24, 1.2, 8], [-24, 1.2, 1], [-19.5, 0.9, 5]] },
    { streamId: 'S-103', color: 0xd97706, radius: 0.11, points: [[-19.5, 0.9, 5], [-19.5, 1.4, 2], [-17.5, 1.4, 8], [-13, 3.2, 8]] },
    { streamId: 'S-202', color: 0xd97706, radius: 0.11, points: [[-13, 1.8, 8], [-13, 2.2, 2], [-9.5, 2.2, 5], [-4.5, 4.4, 2.5], [0, 4.4, 2.5]] },
    // Methanol & Methoxide Catalyst (Cyan / Royal Blue)
    { streamId: 'S-301', color: 0x0891b2, radius: 0.095, points: [[-10, 1.4, -9], [-7.2, 1.4, -7], [-4.5, 2.8, -5]] },
    { streamId: 'S-303', color: 0x2563eb, radius: 0.095, points: [[-4.5, 1.2, -5], [-1.5, 0.9, -4.5], [-1.5, 4.5, -1.2], [0, 4.5, 1.4]] },
    // Transesterification & Biodiesel Train (Gold -> Emerald)
    { streamId: 'S-401', color: 0xeab308, radius: 0.12, points: [[0, 1.1, 2.5], [3.8, 0.9, 2.5], [6.2, 2.5, 3.0], [8.5, 2.5, 3.0]] },
    { streamId: 'S-501', color: 0xca8a04, radius: 0.11, points: [[8.5, 3.3, 3.0], [11.8, 2.4, 3.0], [11.8, 4.8, -1.2], [10.5, 4.8, -6.5]] },
    // Glycerol Byproduct (Violet)
    { streamId: 'S-502', color: 0x7c3aed, radius: 0.095, points: [[8.5, 1.1, 3.0], [8.5, 1.1, 12.5], [12.5, 2.2, 12.5], [16.5, 2.2, 12.5]] },
    // Methanol Recovery & Overhead Recycle Loop (Teal/Cyan)
    { streamId: 'S-602', color: 0x06b6d4, radius: 0.1, points: [[10.5, 9.2, -6.5], [13.2, 5.2, -6.5], [15.5, 3.2, -6.5], [15.5, 0.9, -3.5]] },
    { streamId: 'S-REC', color: 0x06b6d4, radius: 0.1, points: [[15.5, 4.9, -3.5], [15.5, 4.9, -1.4], [-4.5, 4.9, -1.4], [-10, 4.9, -9]] },
    { streamId: 'S-1003', color: 0x0891b2, radius: 0.08, points: [[12.5, 4.4, 12.5], [12.5, 4.8, -1.4], [8.0, 4.9, -1.4]] },
    // Downstream Purification & Drying to Finished B100
    { streamId: 'S-603', color: 0xd97706, radius: 0.11, points: [[10.5, 1.4, -6.5], [14.2, 4.6, -1.0], [16.5, 3.4, 3.0], [19.2, 2.6, 3.0]] },
    { streamId: 'S-702', color: 0x64748b, radius: 0.085, points: [[16.5, 1.4, 3.0], [16.5, 1.4, 7.2], [19.5, 2.4, 7.2]] },
    { streamId: 'S-701', color: 0x16a34a, radius: 0.11, points: [[19.2, 2.8, 3.0], [21.5, 4.2, 2.8], [23.5, 4.2, 2.8]] },
    { streamId: 'S-801', color: 0x16a34a, radius: 0.11, points: [[23.5, 1.2, 2.8], [25.8, 1.6, 2.8], [29.5, 4.2, 4.0]] },
    { streamId: 'S-901', color: 0x15803d, radius: 0.11, points: [[29.5, 1.0, 4.0], [29.5, 0.9, -2.5], [33.5, 3.4, -3.0]] },
    // Utility Headers: LP Steam (Crimson-Orange) & Cooling Water (Sky Blue) along Pipe Rack
    { streamId: 'S-203', color: 0xdc2626, radius: 0.075, points: [[-17.5, 3.8, -0.7], [0, 3.8, -0.7], [8.0, 3.8, -0.7], [23.5, 3.8, -0.7]] },
    { streamId: 'S-700', color: 0x0284c7, radius: 0.075, points: [[-10, 3.6, -1.7], [13.2, 3.6, -1.7], [16.5, 3.6, 3.0]] },
  ];

  const pipeTracks: PipeFlowTrack[] = [];
  const particleTrackAssignments: Array<{ trackIdx: number; phaseOffset: number }> = [];

  pipeDefinitions.forEach((p, idx) => {
    const pts = p.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.12);
    const tubeGeo = track(new THREE.TubeGeometry(curve, Math.max(20, pts.length * 10), p.radius, 10, false));
    const tubeMat = track(
      new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.34,
        metalness: 0.58,
      })
    );
    const mesh = new THREE.Mesh(tubeGeo, tubeMat);
    mesh.castShadow = true;
    pipesGroup.add(mesh);

    const len = curve.getLength();
    const count = Math.max(4, Math.min(16, Math.round(len / 2.4)));
    pipeTracks.push({
      curve,
      streamId: p.streamId,
      color: p.color,
      particleCount: count,
      speedBase: 0.16 / Math.max(4, len * 0.18),
    });

    for (let k = 0; k < count; k++) {
      particleTrackAssignments.push({
        trackIdx: idx,
        phaseOffset: k / count,
      });
    }
  });

  const totalParticles = particleTrackAssignments.length;
  const dropletGeo = track(new THREE.SphereGeometry(0.17, 8, 8));
  const dropletMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const flowParticlesMesh = new THREE.InstancedMesh(dropletGeo, dropletMat, totalParticles);
  flowParticlesMesh.frustumCulled = false;
  const tmpColor = new THREE.Color();
  particleTrackAssignments.forEach((assign, i) => {
    tmpColor.setHex(pipeTracks[assign.trackIdx].color).offsetHSL(0, 0.1, 0.14);
    flowParticlesMesh.setColorAt(i, tmpColor);
  });
  if (flowParticlesMesh.instanceColor) flowParticlesMesh.instanceColor.needsUpdate = true;
  pipesGroup.add(flowParticlesMesh);

  return {
    plantGroup,
    environmentGroup,
    pipesGroup,
    cadGridHelper,
    cadFloorPlane,
    equipmentHandles,
    hitMeshes,
    pipeTracks,
    flowParticlesMesh,
    particleTrackAssignments,
    disposables,
  };
}
