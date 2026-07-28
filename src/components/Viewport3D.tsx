import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { GizmoHelper, GizmoViewport, Grid, Html, OrbitControls } from '@react-three/drei';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { bounds, dot, lerp, normalize, normalFromAzimuth, sub } from '../model/geometry';
import type { EnvelopePanel, SlabFace, Vec2, WallFace, WallOpening } from '../model/types';
import { formatLength } from '../model/units';
import { useDerived } from '../derived';
import { useStore } from '../store';

const COLORS = {
  wall: '#c3ccd4',
  wallSelected: '#ffb347',
  reveal: '#98a5b0',
  floor: '#b9c4cc',
  roof: '#7fb08a',
  slabSelected: '#ffb347',
  joint: '#2b3a4a',
  glass: '#6fb7d8',
  door: '#8a6a4f',
  handle: '#ff6b4a',
  handleActive: '#ffd166',
  ghost: '#4f6b85',
};

const SLAB_THICKNESS = 0.75;

function slabGeometry(outline: Vec2[], thickness: number): THREE.BufferGeometry {
  if (outline.length < 3) return new THREE.BufferGeometry();
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, -p.z)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The wall's local frame: +u runs along the wall, +v is up, +w points inward
 * (the extrusion direction). The basis is built right-handed from the outward
 * normal, which means +u can run backwards along the wall — `flipped` says so,
 * and opening offsets are mirrored to match.
 */
function wallFrame(wall: WallFace) {
  const direction = normalize(sub(wall.end, wall.start));
  const xAxis = { x: -wall.normal.z, z: wall.normal.x };
  const flipped = dot(xAxis, direction) < 0;
  return { xAxis, flipped, origin: flipped ? wall.end : wall.start };
}

const localOffset = (wall: WallFace, opening: WallOpening, flipped: boolean) =>
  flipped ? wall.length - (opening.offset + opening.width) : opening.offset;

/** A solid wall, extruded to its thickness, with the openings cut out of it. */
function wallGeometry(wall: WallFace): THREE.BufferGeometry {
  const { xAxis, flipped, origin } = wallFrame(wall);

  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(wall.length, 0);
  shape.lineTo(wall.length, wall.height);
  shape.lineTo(0, wall.height);
  shape.closePath();

  for (const opening of wall.openings) {
    const u0 = localOffset(wall, opening, flipped);
    const u1 = u0 + opening.width;
    const v0 = opening.sillElevation - wall.base;
    const v1 = opening.headElevation - wall.base;
    const hole = new THREE.Path();
    hole.moveTo(u0, v0);
    hole.lineTo(u1, v0);
    hole.lineTo(u1, v1);
    hole.lineTo(u0, v1);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: wall.thickness,
    bevelEnabled: false,
  });
  const matrix = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(xAxis.x, 0, xAxis.z),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(-wall.normal.x, 0, -wall.normal.z),
  );
  matrix.setPosition(origin.x, wall.base, origin.z);
  geometry.applyMatrix4(matrix);
  geometry.computeVertexNormals();
  return geometry;
}

function WallMesh({ wall, selected }: { wall: WallFace; selected: boolean }) {
  const select = useStore((s) => s.select);
  const [hovered, setHovered] = useState(false);
  const geometry = useMemo(() => wallGeometry(wall), [wall]);

  return (
    <mesh
      geometry={geometry}
      castShadow
      receiveShadow
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        select({ kind: 'wall', id: wall.id });
      }}
    >
      <meshStandardMaterial
        color={selected ? COLORS.wallSelected : COLORS.wall}
        emissive={hovered ? '#2a3742' : '#000000'}
        roughness={0.9}
        metalness={0.02}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/** Glazing / door leaf sitting in the middle of each opening's reveal. */
function OpeningInfill({ wall }: { wall: WallFace }) {
  const select = useStore((s) => s.select);
  const selection = useStore((s) => s.selection);
  const { xAxis, flipped, origin } = wallFrame(wall);

  return (
    <group>
      {wall.openings.map((opening) => {
        const u = localOffset(wall, opening, flipped) + opening.width / 2;
        const inward = { x: -wall.normal.x, z: -wall.normal.z };
        const depth = wall.thickness / 2;
        const x = origin.x + xAxis.x * u + inward.x * depth;
        const z = origin.z + xAxis.z * u + inward.z * depth;
        const y = (opening.sillElevation + opening.headElevation) / 2;
        const isDoor = opening.type === 'door';
        const selected = selection?.kind === 'opening' && selection.id === opening.id;
        return (
          <mesh
            key={opening.id}
            position={[x, y, z]}
            rotation={[0, Math.atan2(wall.normal.x, wall.normal.z), 0]}
            onClick={(e) => {
              e.stopPropagation();
              select({ kind: 'opening', id: opening.id });
            }}
          >
            <planeGeometry args={[opening.width, opening.height]} />
            <meshStandardMaterial
              color={selected ? COLORS.handleActive : isDoor ? COLORS.door : COLORS.glass}
              transparent={!isDoor}
              opacity={isDoor ? 1 : 0.45}
              roughness={isDoor ? 0.8 : 0.12}
              metalness={isDoor ? 0 : 0.25}
              side={THREE.DoubleSide}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function SlabMesh({ slab, selected }: { slab: SlabFace; selected: boolean }) {
  const select = useStore((s) => s.select);
  const geometry = useMemo(() => slabGeometry(slab.outline, SLAB_THICKNESS), [slab.outline]);
  const color = selected ? COLORS.slabSelected : slab.type === 'roof' ? COLORS.roof : COLORS.floor;

  return (
    <mesh
      geometry={geometry}
      position={[0, slab.elevation - SLAB_THICKNESS, 0]}
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        select({ kind: 'slab', id: slab.id });
      }}
    >
      {/* The slab edge is coplanar with the wall face — bias it back so the two
          do not z-fight along the top of every wall. */}
      <meshStandardMaterial
        color={color}
        roughness={0.9}
        metalness={0}
        side={THREE.DoubleSide}
        polygonOffset
        polygonOffsetFactor={2}
        polygonOffsetUnits={2}
      />
    </mesh>
  );
}

/** All panel outlines as one line-segment batch, floated just off the wall face. */
function PanelLines({ panels }: { panels: EnvelopePanel[] }) {
  const geometry = useMemo(() => {
    const positions: number[] = [];
    const push = (a: THREE.Vector3, b: THREE.Vector3) => {
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    };
    for (const panel of panels) {
      const n = normalFromAzimuth(panel.azimuth);
      const o = 0.06;
      const x0 = panel.start.x + n.x * o;
      const z0 = panel.start.z + n.z * o;
      const x1 = panel.end.x + n.x * o;
      const z1 = panel.end.z + n.z * o;
      const y0 = panel.base;
      const y1 = panel.base + panel.height;
      const p00 = new THREE.Vector3(x0, y0, z0);
      const p10 = new THREE.Vector3(x1, y0, z1);
      const p11 = new THREE.Vector3(x1, y1, z1);
      const p01 = new THREE.Vector3(x0, y1, z0);
      push(p00, p10);
      push(p10, p11);
      push(p11, p01);
      push(p01, p00);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return g;
  }, [panels]);

  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color={COLORS.joint} transparent opacity={0.85} />
    </lineSegments>
  );
}

/* ------------------------------------------------------------------ */

interface HandleProps {
  id: string;
  position: Vec2;
  active: boolean;
  onGrab: (id: string) => void;
}

function ControlHandle({ id, position, active, onGrab }: HandleProps) {
  const tool = useStore((s) => s.tool);
  const removePoint = useStore((s) => s.removePoint);
  const select = useStore((s) => s.select);
  const [hovered, setHovered] = useState(false);

  return (
    <mesh
      position={[position.x, 0.5, position.z]}
      renderOrder={999}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = tool === 'delete-point' ? 'not-allowed' : 'grab';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (tool === 'delete-point') {
          removePoint(id);
          return;
        }
        select({ kind: 'point', id });
        onGrab(id);
      }}
    >
      <sphereGeometry args={[hovered || active ? 1.5 : 1.1, 20, 16]} />
      {/* Handles stay pickable through the massing, so a footprint can be edited
          without orbiting around to find the corner. */}
      <meshStandardMaterial
        color={active ? COLORS.handleActive : COLORS.handle}
        emissive={hovered ? '#552211' : '#000000'}
        roughness={0.4}
        depthTest={false}
        transparent
      />
    </mesh>
  );
}

function EdgeAddHandle({ index, position }: { index: number; position: Vec2 }) {
  const insertPointOnEdge = useStore((s) => s.insertPointOnEdge);
  const [hovered, setHovered] = useState(false);
  return (
    <mesh
      position={[position.x, 0.5, position.z]}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={999}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'copy';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
      onClick={(e) => {
        e.stopPropagation();
        insertPointOnEdge(index, position);
      }}
    >
      <circleGeometry args={[hovered ? 1.3 : 0.9, 20]} />
      <meshBasicMaterial color={hovered ? COLORS.handleActive : COLORS.ghost} depthTest={false} transparent />
    </mesh>
  );
}

/** Drives the active handle from the pointer, projected onto the ground plane. */
function DragDriver({ dragId }: { dragId: string | null }) {
  const movePoint = useStore((s) => s.movePoint);
  const { camera, pointer } = useThree();
  const raycaster = useRef(new THREE.Raycaster());
  const plane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const target = useRef(new THREE.Vector3());

  useFrame(() => {
    if (!dragId) return;
    raycaster.current.setFromCamera(pointer, camera);
    if (raycaster.current.ray.intersectPlane(plane.current, target.current)) {
      movePoint(dragId, target.current.x, target.current.z);
    }
  });

  return null;
}

/**
 * Frames the model on load and whenever it changes size substantially, so a
 * 40 ft house and a 200 ft building both arrive on screen at a usable size.
 */
function CameraFit({ center, radius, height }: { center: Vec2; radius: number; height: number }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as { target?: THREE.Vector3; update?: () => void } | null;
  const lastRadius = useRef(0);

  useEffect(() => {
    if (radius <= 0 || !controls?.target) return;
    if (lastRadius.current > 0 && Math.abs(radius - lastRadius.current) / lastRadius.current < 0.3) {
      return;
    }
    lastRadius.current = radius;
    const distance = radius * 2.1 + height;
    camera.position.set(
      center.x + distance * 0.62,
      height * 1.5 + distance * 0.45,
      center.z + distance * 0.72,
    );
    controls.target.set(center.x, height * 0.4, center.z);
    controls.update?.();
  }, [camera, controls, center.x, center.z, radius, height]);

  return null;
}

function EdgeDimensions({ ring }: { ring: Vec2[] }) {
  const unit = useStore((s) => s.unit);
  if (ring.length < 3) return null;
  return (
    <group>
      {ring.map((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const mid = lerp(a, b, 0.5);
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 1.5) return null;
        return (
          <Html
            key={`dim-${i}`}
            position={[mid.x, 0.2, mid.z]}
            center
            distanceFactor={90}
            zIndexRange={[10, 0]}
          >
            <div className="dim-label">{formatLength(len, unit)}</div>
          </Html>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */

function Scene() {
  const model = useStore((s) => s.model);
  const selection = useStore((s) => s.selection);
  const showPanels = useStore((s) => s.showPanels);
  const showDimensions = useStore((s) => s.showDimensions);
  const tool = useStore((s) => s.tool);
  const pushHistory = useStore((s) => s.pushHistory);
  const select = useStore((s) => s.select);
  const { massing, schedule } = useDerived();
  const [dragId, setDragId] = useState<string | null>(null);

  const ring: Vec2[] = model.footprint.map((p) => ({ x: p.x, z: p.z }));

  const fit = useMemo(() => {
    const b = bounds(ring.length ? ring : [{ x: -20, z: -20 }, { x: 20, z: 20 }]);
    const center = { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
    return { center, radius: Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(ring)]);

  const grab = useCallback(
    (id: string) => {
      pushHistory();
      setDragId(id);
    },
    [pushHistory],
  );

  useEffect(() => {
    if (!dragId) return;
    const stop = () => {
      setDragId(null);
      document.body.style.cursor = 'auto';
    };
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, [dragId]);

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[90, 130, 60]} intensity={1.7} castShadow />
      <directionalLight position={[-95, 60, -70]} intensity={0.4} />
      <hemisphereLight args={['#dce8f2', '#5c5548', 0.5]} />

      <Grid
        args={[600, 600]}
        cellSize={4}
        cellThickness={0.5}
        cellColor="#9fb0bf"
        sectionSize={20}
        sectionThickness={1}
        sectionColor="#5f7387"
        fadeDistance={520}
        fadeStrength={1}
        followCamera={false}
        infiniteGrid
        position={[0, -0.05, 0]}
      />

      <group onPointerMissed={() => select(null)}>
        {massing.slabs.map((slab) => (
          <SlabMesh key={slab.id} slab={slab} selected={selection?.kind === 'slab' && selection.id === slab.id} />
        ))}
        {massing.walls.map((wall) => (
          <WallMesh key={wall.id} wall={wall} selected={selection?.kind === 'wall' && selection.id === wall.id} />
        ))}
        {massing.walls.map((wall) => (
          <OpeningInfill key={`o-${wall.id}`} wall={wall} />
        ))}
      </group>

      {schedule.panelized && showPanels && schedule.panels.length <= 4000 && (
        <PanelLines panels={schedule.panels} />
      )}

      {model.footprint.map((p) => (
        <ControlHandle key={p.id} id={p.id} position={p} active={dragId === p.id} onGrab={grab} />
      ))}

      {tool === 'add-point' &&
        ring.map((a, i) => (
          <EdgeAddHandle key={`add-${i}`} index={i} position={lerp(a, ring[(i + 1) % ring.length], 0.5)} />
        ))}

      {showDimensions && <EdgeDimensions ring={ring} />}

      <DragDriver dragId={dragId} />

      <OrbitControls
        makeDefault
        enabled={dragId === null}
        enableDamping
        dampingFactor={0.12}
        maxPolarAngle={Math.PI / 2 - 0.02}
      />
      <CameraFit center={fit.center} radius={fit.radius} height={massing.totalHeight} />
      <GizmoHelper alignment="bottom-right" margin={[70, 70]}>
        <GizmoViewport axisColors={['#d95b43', '#7fb08a', '#4a7fb5']} labelColor="#12222f" />
      </GizmoHelper>
    </>
  );
}

export default function Viewport3D() {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [70, 52, 78], fov: 42, near: 0.5, far: 3000 }}
      onPointerUp={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      <color attach="background" args={['#eef2f6']} />
      <fog attach="fog" args={['#eef2f6', 400, 1200]} />
      <Scene />
    </Canvas>
  );
}
