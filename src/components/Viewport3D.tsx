import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { GizmoHelper, GizmoViewport, Grid, Html, OrbitControls } from '@react-three/drei';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { lerp, normalFromAzimuth } from '../model/geometry';
import type { EnvelopePanel, SlabFace, Vec2, WallFace } from '../model/types';
import { formatLength } from '../model/units';
import { useDerived } from '../derived';
import { useStore } from '../store';

const COLORS = {
  wall: '#8fa6bd',
  wallSelected: '#ffb347',
  floor: '#b9c4cc',
  roof: '#7fb08a',
  slabSelected: '#ffb347',
  joint: '#2b3a4a',
  vision: '#6fb7d8',
  handle: '#ff6b4a',
  handleActive: '#ffd166',
  ghost: '#4f6b85',
};

const SLAB_THICKNESS = 0.3;

function slabGeometry(outline: Vec2[], thickness: number): THREE.BufferGeometry {
  if (outline.length < 3) return new THREE.BufferGeometry();
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, -p.z)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

/* ------------------------------------------------------------------ */

function WallMesh({ wall, selected }: { wall: WallFace; selected: boolean }) {
  const select = useStore((s) => s.select);
  const [hovered, setHovered] = useState(false);
  const mid = lerp(wall.start, wall.end, 0.5);
  const rotationY = Math.atan2(wall.normal.x, wall.normal.z);

  return (
    <mesh
      position={[mid.x, (wall.base + wall.top) / 2, mid.z]}
      rotation={[0, rotationY, 0]}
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
      <planeGeometry args={[wall.length, wall.height]} />
      <meshStandardMaterial
        color={selected ? COLORS.wallSelected : COLORS.wall}
        emissive={hovered ? '#334455' : '#000000'}
        side={THREE.DoubleSide}
        roughness={0.85}
        metalness={0.05}
        transparent
        opacity={0.94}
      />
    </mesh>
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
      onClick={(e) => {
        e.stopPropagation();
        select({ kind: 'slab', id: slab.id });
      }}
    >
      <meshStandardMaterial color={color} roughness={0.9} metalness={0} side={THREE.DoubleSide} />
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
      const o = 0.02;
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
      <lineBasicMaterial color={COLORS.joint} transparent opacity={0.75} />
    </lineSegments>
  );
}

/** Vision glazing shown as a translucent band on each panel. */
function VisionGlazing({ panels }: { panels: EnvelopePanel[] }) {
  const glazed = panels.filter((p) => p.visionArea > 0.01);
  return (
    <group>
      {glazed.map((panel) => {
        const n = normalFromAzimuth(panel.azimuth);
        const mid = lerp(panel.start, panel.end, 0.5);
        const visionHeight = panel.visionTop - panel.visionBase;
        const rotationY = Math.atan2(n.x, n.z);
        const centreY = (panel.visionBase + panel.visionTop) / 2;
        return (
          <mesh
            key={`v-${panel.id}`}
            position={[mid.x + n.x * 0.03, centreY, mid.z + n.z * 0.03]}
            rotation={[0, rotationY, 0]}
          >
            <planeGeometry args={[panel.width * 0.92, visionHeight * 0.9]} />
            <meshStandardMaterial
              color={COLORS.vision}
              transparent
              opacity={0.55}
              roughness={0.15}
              metalness={0.3}
              side={THREE.DoubleSide}
            />
          </mesh>
        );
      })}
    </group>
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
      position={[position.x, 0.15, position.z]}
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
      <sphereGeometry args={[hovered || active ? 0.5 : 0.38, 20, 16]} />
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
      position={[position.x, 0.15, position.z]}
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
      <circleGeometry args={[hovered ? 0.42 : 0.3, 20]} />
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

function EdgeDimensions({ ring }: { ring: Vec2[] }) {
  const unit = useStore((s) => s.unit);
  if (ring.length < 3) return null;
  return (
    <group>
      {ring.map((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const mid = lerp(a, b, 0.5);
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 0.4) return null;
        return (
          <Html
            key={`dim-${i}`}
            position={[mid.x, 0.05, mid.z]}
            center
            distanceFactor={30}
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
      <ambientLight intensity={0.75} />
      <directionalLight position={[28, 42, 18]} intensity={1.6} castShadow />
      <directionalLight position={[-30, 20, -22]} intensity={0.45} />
      <hemisphereLight args={['#dce8f2', '#5c5548', 0.5]} />

      <Grid
        args={[240, 240]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#9fb0bf"
        sectionSize={10}
        sectionThickness={1}
        sectionColor="#5f7387"
        fadeDistance={180}
        fadeStrength={1}
        followCamera={false}
        infiniteGrid
        position={[0, -0.02, 0]}
      />

      <group onPointerMissed={() => select(null)}>
        {massing.slabs.map((slab) => (
          <SlabMesh key={slab.id} slab={slab} selected={selection?.kind === 'slab' && selection.id === slab.id} />
        ))}
        {massing.walls.map((wall) => (
          <WallMesh key={wall.id} wall={wall} selected={selection?.kind === 'wall' && selection.id === wall.id} />
        ))}
      </group>

      {showPanels && schedule.panels.length <= 4000 && (
        <>
          <PanelLines panels={schedule.panels} />
          <VisionGlazing panels={schedule.panels} />
        </>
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
        target={[0, Math.min(12, massing.totalHeight / 2), 0]}
      />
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
      camera={{ position: [34, 26, 38], fov: 42, near: 0.1, far: 1200 }}
      onPointerUp={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      <color attach="background" args={['#eef2f6']} />
      <fog attach="fog" args={['#eef2f6', 140, 420]} />
      <Scene />
    </Canvas>
  );
}
