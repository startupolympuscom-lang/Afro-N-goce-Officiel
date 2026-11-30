import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, ArrowDownToLine } from 'lucide-react';
import { useDispatchGazStore } from '../../../../../stores/useDispatchGazStore';
import { CASE_CAPACITY, CASE_HEIGHT, STATE_LABEL, bounds, fillColor, sectionCompany, stackCell } from '../../../../../lib/warehouse';
import { getCompany } from '../../../../../lib/dispatchCompanies';
import { buttonSecondary } from '../../../../../components/dispatch/DispatchUI';
import { useWarehouse } from './stats';

type Hover = { x: number; y: number; text: string } | null;

function label(text: string, sub: string) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath(); g.roundRect(4, 4, 504, 120, 18); g.fill();
  g.fillStyle = '#0f172a'; g.font = 'bold 44px system-ui, sans-serif'; g.fillText(text, 22, 56, 470);
  g.fillStyle = '#475569'; g.font = '34px system-ui, sans-serif'; g.fillText(sub, 22, 104, 470);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sprite.renderOrder = 10;
  return sprite;
}

export default function Warehouse3D({ warehouseId, onPickCase }: { warehouseId: string; onPickCase: (caseId: string) => void }) {
  const data = useWarehouse(warehouseId);
  const brands = useDispatchGazStore((s) => s.brands);
  const hostRef = useRef<HTMLDivElement>(null);
  const ctx = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; content: THREE.Group; home: () => void; top: () => void } | null>(null);
  const pickRef = useRef(onPickCase);
  pickRef.current = onPickCase;
  const [hover, setHover] = useState<Hover>(null);
  const [failed, setFailed] = useState(false);
  const outline = data?.warehouse.outline;

  // Renderer, camera and controls, once per warehouse.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !outline || outline.length < 3) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { setFailed(true); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#eef2f7');
    const b = bounds(outline);
    const cx = (b.minX + b.maxX) / 2; const cz = (b.minY + b.maxY) / 2;
    const size = Math.max(8, b.maxX - b.minX, b.maxY - b.minY);
    const camera = new THREE.PerspectiveCamera(45, host.clientWidth / host.clientHeight, 0.1, size * 20);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 2; controls.maxDistance = size * 4;
    const home = () => { camera.position.set(cx + size * 0.35, size * 0.55, cz + size * 0.7); controls.target.set(cx, 0, cz); controls.update(); };
    const top = () => { camera.position.set(cx, size * 1.35, cz + 0.01); controls.target.set(cx, 0, cz); controls.update(); };
    home();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc7d2df, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(cx + size, size * 1.6, cz + size * 0.4);
    scene.add(sun);

    // Floor and walls.
    const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, -p.y)));
    const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const wallMat = new THREE.MeshLambertMaterial({ color: '#94a3b8', transparent: true, opacity: 0.6 });
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 0.8, 0.15), wallMat);
      wall.position.set((p.x + q.x) / 2, 0.4, (p.y + q.y) / 2);
      wall.rotation.y = -Math.atan2(q.y - p.y, q.x - p.x);
      scene.add(wall);
    });
    const content = new THREE.Group();
    scene.add(content);
    ctx.current = { renderer, scene, camera, controls, content, home, top };

    renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
    const ro = new ResizeObserver(() => {
      renderer.setSize(host.clientWidth, host.clientHeight);
      camera.aspect = host.clientWidth / Math.max(1, host.clientHeight);
      camera.updateProjectionMatrix();
    });
    ro.observe(host);

    // Hover tooltip and click on a case (a click, not a rotation).
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.intersectObjects(content.children, false).find((h) => h.object.userData.caseId);
    };
    let down = { x: 0, y: 0 };
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) { const h = hit(e); if (h) pickRef.current(h.object.userData.caseId); } };
    const onMove = (e: PointerEvent) => {
      if (e.buttons) { setHover(null); return; }
      const h = hit(e);
      const r = host.getBoundingClientRect();
      setHover(h ? { x: e.clientX - r.left, y: e.clientY - r.top, text: h.object.userData.text } : null);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerleave', () => setHover(null));

    return () => {
      ro.disconnect();
      renderer.setAnimationLoop(null);
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((mat) => { (mat as THREE.MeshStandardMaterial).map?.dispose(); mat.dispose(); });
      });
      renderer.dispose();
      renderer.domElement.remove();
      ctx.current = null;
    };
  }, [warehouseId, outline]);

  // Zones and cases, rebuilt when the stock changes.
  useEffect(() => {
    const c = ctx.current;
    if (!c || !data) return;
    c.content.children.slice().forEach((o) => {
      c.content.remove(o);
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mat) => { (mat as THREE.SpriteMaterial).map?.dispose(); mat.dispose(); });
    });
    const wh = data.warehouse;
    const brandName = (id: string) => brands.find((x) => x.id === id)?.name || id;
    const box = { l: wh.caseLength * 0.9, h: CASE_HEIGHT * 0.94, w: wh.caseWidth * 0.9 };
    data.stats.forEach((st) => {
      const s = st.section;
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshLambertMaterial({ color: '#e6ecf3', side: THREE.DoubleSide }));
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(s.x + s.w / 2, 0.01, s.y + s.h / 2);
      c.content.add(pad);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(s.w, s.h)), new THREE.LineBasicMaterial({ color: '#64748b' }));
      edge.rotation.x = -Math.PI / 2;
      edge.position.copy(pad.position).setY(0.02);
      c.content.add(edge);
      st.cases.forEach((cs) => {
        const { col, row } = stackCell(cs.stack, st.cols);
        const frac = cs.quantity / CASE_CAPACITY;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(box.l, box.h, box.w),
          new THREE.MeshLambertMaterial({ color: frac > 0 ? fillColor(s.state, 0.15 + frac * 0.85) : '#ffffff', transparent: frac === 0, opacity: frac === 0 ? 0.3 : 1 }),
        );
        mesh.position.set(s.x + col * wh.caseLength + wh.caseLength / 2, cs.level * CASE_HEIGHT + CASE_HEIGHT / 2, s.y + row * wh.caseWidth + wh.caseWidth / 2);
        mesh.userData = { caseId: cs.id, text: `${cs.barcode} · ${cs.quantity}/${CASE_CAPACITY} · zone ${s.name}, pile ${cs.stack + 1}, niveau ${cs.level + 1}` };
        c.content.add(mesh);
        const lines = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: '#334155', transparent: true, opacity: frac === 0 ? 0.25 : 0.55 }));
        lines.position.copy(mesh.position);
        c.content.add(lines);
      });
      const tag = label(`${s.name} · ${getCompany(sectionCompany(s, wh)).short} · ${brandName(s.brandId)} ${s.category}`, `${st.bottles} / ${st.capacity} ${STATE_LABEL[s.state]} · ${Math.round(st.fill * 100)} %`);
      const tw = Math.max(3, Math.min(8, s.w * 1.1));
      tag.scale.set(tw, tw / 4, 1);
      tag.position.set(s.x + s.w / 2, s.stackHeight * CASE_HEIGHT + tw / 8 + 0.4, s.y + s.h / 2);
      c.content.add(tag);
    });
  }, [data, brands]);

  if (!data) return null;
  if ((outline?.length || 0) < 3) return <p className="rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">Tracez d'abord le contour de l'entrepôt pour voir la vue 3D.</p>;
  if (failed) return <p className="rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">La 3D n'est pas disponible sur cet appareil (WebGL désactivé). Utilisez le plan 2D.</p>;
  return (
    <div className="space-y-2">
      <div className="relative h-[62vh] min-h-[360px] overflow-hidden rounded-xl ring-1 ring-slate-200">
        <div ref={hostRef} className="h-full w-full touch-none" aria-label={`Vue 3D de ${data.warehouse.name}`} role="img" />
        <div className="absolute right-2 top-2 flex gap-1">
          <button type="button" className={`${buttonSecondary} h-8 px-2.5`} onClick={() => ctx.current?.home()}><RotateCcw className="h-4 w-4" /> Vue 3/4</button>
          <button type="button" className={`${buttonSecondary} h-8 px-2.5`} onClick={() => ctx.current?.top()}><ArrowDownToLine className="h-4 w-4" /> Dessus</button>
        </div>
        {hover && <div className="pointer-events-none absolute z-10 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow" style={{ left: hover.x + 12, top: hover.y + 12 }}>{hover.text}</div>}
      </div>
      <p className="text-xs text-slate-500">Faites glisser pour tourner, molette ou pincement pour zoomer, clic droit ou deux doigts pour déplacer. Cliquez sur un casier pour l'ouvrir. Couleur : plus le casier est foncé, plus il est rempli ; blanc = casier vide.</p>
    </div>
  );
}
