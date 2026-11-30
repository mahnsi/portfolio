import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { Topology, GeometryCollection, GeometryObject } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import data from "../data.json";
import "../style/TravelMap.css";

type RegionProps = { iso_a2: string; iso_3166_2: string; name: string; admin: string };
type RegionFeature = Feature<Geometry, RegionProps>;
type RegionGeom = GeometryCollection<RegionProps>;

const W = 960;
const H = 500;
const MAX_ZOOM = 14;
// state lines fade in between these zoom levels
const STATES_FADE_START = 2;
const STATES_FADE_END = 3.5;

type View = { k: number; x: number; y: number };

// country code of a topojson geometry (mesh() callbacks only know the generic type)
const countryOf = (g: GeometryObject) => (g.properties as RegionProps | undefined)?.iso_a2;

// keep the map from being dragged out of frame
const clampView = ({ k, x, y }: View): View => ({
  k,
  x: Math.min(0, Math.max(W - W * k, x)),
  y: Math.min(0, Math.max(H - H * k, y)),
});

export default function TravelMap() {
  const { countries, regions } = data.travel as { countries: string[]; regions: string[] };
  const [topo, setTopo] = useState<Topology | null>(null);
  const [hovered, setHovered] = useState<RegionProps | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const gRef = useRef<SVGGElement | null>(null);
  const countryRef = useRef<SVGPathElement | null>(null);
  const stateRef = useRef<SVGPathElement | null>(null);
  // the view lives in a ref and is written straight to the DOM (no React re-render per gesture event)
  const viewRef = useRef<View>({ k: 1, x: 0, y: 0 });
  const raf = useRef<number | null>(null);
  const dragging = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchDist = useRef<number | null>(null);

  // load boundaries (kept out of the JS bundle; ~1MB)
  useEffect(() => {
    fetch("/assets/map/world-admin1.topojson")
      .then((r) => r.json())
      .then(setTopo)
      .catch((e) => console.error("Could not load travel map data", e));
  }, []);

  const { visited, landPath, countryLines, stateLines, stats } = useMemo(() => {
    const empty = { visited: [], landPath: "", countryLines: "", stateLines: "", stats: { countries: 0, regions: 0 } };
    if (!topo) return empty;

    const geoms = topo.objects.regions as RegionGeom;
    const features = (feature(topo, geoms) as FeatureCollection<Geometry, RegionProps>).features as RegionFeature[];

    const visitedCountries = new Set(countries.map((c) => c.toUpperCase()));
    const visitedRegions = new Set(regions.map((r) => r.toUpperCase()));
    const path = geoPath(geoNaturalEarth1().fitSize([W, H], { type: "Sphere" }));

    const isVisited = (p: RegionProps) =>
      visitedCountries.has(p.iso_a2) || visitedRegions.has(p.iso_3166_2);

    const visited: { d: string; props: RegionProps }[] = [];
    const land: string[] = [];
    const seen = new Set<string>();
    for (const f of features) {
      const d = path(f);
      if (!d) continue;
      if (isVisited(f.properties)) {
        visited.push({ d, props: f.properties });
        seen.add(f.properties.iso_a2);
      } else {
        land.push(d); // all unvisited land is ONE path
      }
    }

    // coastlines + country borders (always shown)
    const countryMesh = mesh(topo, geoms, (a, b) => a === b || countryOf(a) !== countryOf(b));
    // lines between states/provinces of the same country (only shown when zoomed in)
    const stateMesh = mesh(topo, geoms, (a, b) => a !== b && countryOf(a) === countryOf(b));

    return {
      visited,
      landPath: land.join(""),
      countryLines: path(countryMesh) ?? "",
      stateLines: path(stateMesh) ?? "",
      stats: { countries: seen.size, regions: visited.length },
    };
  }, [topo, countries, regions]);

  const applyView = () => {
    raf.current = null;
    const { k, x, y } = viewRef.current;
    gRef.current?.setAttribute("transform", `translate(${x} ${y}) scale(${k})`);
    // keep line widths constant on screen without non-scaling-stroke (which is very slow)
    if (countryRef.current) countryRef.current.style.strokeWidth = String(0.9 / k);
    const st = stateRef.current;
    if (st) {
      const o = Math.min(1, Math.max(0, (k - STATES_FADE_START) / (STATES_FADE_END - STATES_FADE_START)));
      st.style.strokeWidth = String(0.6 / k);
      st.style.strokeOpacity = String(o);
      st.style.display = o === 0 ? "none" : "";
    }
  };

  // at most one DOM update per animation frame
  const updateView = (fn: (v: View) => View) => {
    viewRef.current = clampView(fn(viewRef.current));
    if (raf.current === null) raf.current = requestAnimationFrame(applyView);
  };

  // (re)apply once the paths exist
  useLayoutEffect(applyView, [stateLines]);

  /** zoom by `factor` keeping the point (cx, cy) in map coordinates fixed */
  const zoomAt = (cx: number, cy: number, factor: number) =>
    updateView(({ k, x, y }) => {
      const nk = Math.min(MAX_ZOOM, Math.max(1, k * factor));
      const r = nk / k;
      return { k: nk, x: cx - (cx - x) * r, y: cy - (cy - y) * r };
    });

  const toMapCoords = (clientX: number, clientY: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: ((clientX - rect.left) * W) / rect.width, y: ((clientY - rect.top) * W) / rect.width };
  };

  // Trackpad / mouse-wheel / Safari pinch. Needs non-passive listeners so we can preventDefault.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        // trackpad pinch (Chrome/Firefox/Edge send it as ctrl+wheel); also ctrl+scroll with a mouse
        e.preventDefault();
        const p = toMapCoords(e.clientX, e.clientY);
        zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.01));
      } else if (viewRef.current.k > 1) {
        // two-finger scroll pans once you're zoomed in
        e.preventDefault();
        const scale = W / svg.getBoundingClientRect().width;
        updateView((v) => ({ ...v, x: v.x - e.deltaX * scale, y: v.y - e.deltaY * scale }));
      }
      // at zoom 1, plain scrolling falls through and scrolls the page as normal
    };

    // Safari reports trackpad pinch as proprietary gesture events
    let lastScale = 1;
    type GestureEv = Event & { scale: number; clientX: number; clientY: number };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      lastScale = 1;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const g = e as GestureEv;
      const p = toMapCoords(g.clientX, g.clientY);
      zoomAt(p.x, p.y, g.scale / lastScale);
      lastScale = g.scale;
    };

    svg.addEventListener("wheel", onWheel, { passive: false });
    svg.addEventListener("gesturestart", onGestureStart);
    svg.addEventListener("gesturechange", onGestureChange);
    return () => {
      svg.removeEventListener("wheel", onWheel);
      svg.removeEventListener("gesturestart", onGestureStart);
      svg.removeEventListener("gesturechange", onGestureChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // drag to pan (mouse/touch) + two-finger pinch on touch screens
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    pinchDist.current = null;
    dragging.current = true;
    setHovered(null);
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !svgRef.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const scale = W / svgRef.current.getBoundingClientRect().width;

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist.current) {
        const p = toMapCoords((a.x + b.x) / 2, (a.y + b.y) / 2);
        zoomAt(p.x, p.y, dist / pinchDist.current);
      }
      pinchDist.current = dist;
    } else if (pointers.current.size === 1) {
      const dx = (e.clientX - prev.x) * scale;
      const dy = (e.clientY - prev.y) * scale;
      updateView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    }
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    pinchDist.current = null;
    if (pointers.current.size === 0) dragging.current = false;
  };


  // memoised so hover changes don't re-diff every shaded region
  const visitedLayer = useMemo(
    () =>
      visited.map(({ d, props }) => (
        <path
          key={props.iso_3166_2 + props.name}
          d={d}
          className="tm-visited"
          onPointerEnter={() => !dragging.current && setHovered(props)}
          onPointerLeave={() => setHovered(null)}
        />
      )),
    [visited]
  );

  return (
    <section className="gallery-section mb-4">
      <p>Places I've been - {stats.countries} countries, {stats.regions} regions!</p>

      <div className="travel-map-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="travel-map"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => setHovered(null)}
        >
          <g ref={gRef}>
            <path d={landPath} className="tm-land" />
            {visitedLayer}
            {/* pointer-events none so lines never block hovering the fills below */}
            <path ref={stateRef} d={stateLines} className="tm-state-lines" />
            <path ref={countryRef} d={countryLines} className="tm-country-lines" />
          </g>
        </svg>

        <div className="travel-map-controls">
          <button onClick={() => zoomAt(W / 2, H / 2, 1.5)} aria-label="Zoom in">+</button>
          <button onClick={() => zoomAt(W / 2, H / 2, 1 / 1.5)} aria-label="Zoom out">−</button>
          <button onClick={() => updateView(() => ({ k: 1, x: 0, y: 0 }))} aria-label="Reset view">⟲</button>
        </div>

        <div className="travel-map-tooltip">
          {hovered ? (hovered.name === hovered.admin ? hovered.name : `${hovered.name}, ${hovered.admin}`) : "pinch to zoom • drag to pan"}
        </div>
      </div>
    </section>
  );
}