"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Check } from "lucide-react";
import type { PlaySpotProgress } from "@/lib/organizer/play-types";
import { rallyMapStyle } from "@/components/play/rally/rallyMapStyle";
import { spotIconUrl } from "@/components/play/rally/spotCategory";

const DEFAULT_CENTER: [number, number] = [139.7671, 35.6812];
const EMPTY_LINE = { type: "FeatureCollection" as const, features: [] };
/** マーカーの先を実際の位置に合わせる。下の名前札の高さぶん下げる。 */
const PIN_OFFSET: [number, number] = [0, 25];
/** まだ取っていないスポットの印の色（アプリの緑）。 */
const PIN_COLOR = "#1f7a4a";

type Here = { lat: number; lng: number };

function line(points: [number, number][]) {
  return {
    type: "FeatureCollection" as const,
    features:
      points.length > 1
        ? [
            {
              type: "Feature" as const,
              properties: {},
              geometry: { type: "LineString" as const, coordinates: points },
            },
          ]
        : [],
  };
}

/** スポットの印は、どれも同じ丸い形。写真があれば写真、なければ種類の絵を入れる。 */
function SpotPinFace({ spot }: { spot: PlaySpotProgress }) {
  const photo = spot.mapImageUrl || spot.imageUrl || "";
  return (
    <span className="rally-vpin__badge">
      {photo ? <img src={photo} alt="" draggable={false} /> : <img className="is-icon" src={spotIconUrl(spot)} alt="" draggable={false} />}
    </span>
  );
}

function SpotPin({ spot, selected, next }: { spot: PlaySpotProgress; selected: boolean; next: boolean }) {
  // 印の色は「まだ（緑）・取った（金）」の2つだけ。種類は絞りこみとリストで分かる。
  return (
    <span
      className={["rally-vpin", spot.stamped ? "is-stamped" : "", selected ? "is-selected" : "", next ? "is-next" : ""].join(" ")}
      style={{ ["--pin" as string]: PIN_COLOR }}
    >
      <span className="rally-vpin__face">
        {next ? <span className="rally-vpin__next">次はここ</span> : null}
        <SpotPinFace spot={spot} />
        {spot.stamped ? (
          <span className="rally-vpin__check" aria-hidden>
            <Check />
          </span>
        ) : null}
      </span>
      <span className="rally-vpin__label">{spot.name}</span>
    </span>
  );
}

/**
 * 立体のパステル地図に、種類ごとのアイコンでスポットを並べる。
 * 現在地と選んだスポットのあいだに点線を引く。順番どおりのラリーはコースもつなぐ。
 */
export function RallyVectorMap({
  spots,
  selectedId,
  here,
  onSelect,
  label,
  route = false,
  recenter = 0,
  nextId = null,
  focus = null,
  onMapClick,
  onCenterChange,
  onUnavailable,
}: {
  spots: PlaySpotProgress[];
  selectedId: string | null;
  here: Here | null;
  onSelect: (spotId: string) => void;
  label: string;
  route?: boolean;
  /** 増えるたびに現在地へ移動する（位置ボタン）。 */
  recenter?: number;
  /** 次に行くスポット。印を目立たせ、選んでいないときは現在地から点線を引く。 */
  nextId?: string | null;
  /** key が変わるたびに、その場所へ移動する（主催者の場所検索）。 */
  focus?: { lat: number; lng: number; zoom?: number; key: number } | null;
  /** 地図を動かし終えたときの中心（主催者の場所選び）。 */
  onCenterChange?: (center: { lat: number; lng: number }) => void;
  /** ピン以外の場所をタップしたとき（主催者がスポットの場所を置く）。 */
  onMapClick?: (place: { lat: number; lng: number }) => void;
  onUnavailable: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Map<string, Marker>>(new Map());
  const hereRef = useRef<Marker | null>(null);
  const fittedRef = useRef(false);
  const flownRef = useRef(0);
  const onSelectRef = useRef(onSelect);
  const onUnavailableRef = useRef(onUnavailable);
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;
  const onCenterChangeRef = useRef(onCenterChange);
  onCenterChangeRef.current = onCenterChange;
  const [ready, setReady] = useState(false);
  const [pinEls, setPinEls] = useState<Record<string, HTMLElement>>({});
  onSelectRef.current = onSelect;
  onUnavailableRef.current = onUnavailable;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    (async () => {
      const maplibre = (await import("maplibre-gl")).default;
      if (cancelled || !containerRef.current) return;
      let map: MapLibreMap;
      try {
        map = new maplibre.Map({
          container: containerRef.current,
          style: rallyMapStyle(),
          center: DEFAULT_CENTER,
          zoom: 14,
          // 見慣れた地図アプリと同じく、真上から北を上にして見せる。
          pitch: 0,
          bearing: 0,
          maxPitch: 0,
          dragRotate: false,
          pitchWithRotate: false,
          // 出典は下の小さな一行で出す（既定の表示は地図の下側を大きく覆うため）。
          attributionControl: false,
          // 日本語の文字は端末のフォントで描く（地図用の字形データに漢字がないため）。
          localIdeographFontFamily: "'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', sans-serif",
        });
      } catch {
        onUnavailableRef.current();
        return;
      }
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), "bottom-right");
      map.on("moveend", () => {
        const center = map.getCenter();
        onCenterChangeRef.current?.({
          lat: Math.round(center.lat * 1e6) / 1e6,
          lng: Math.round(center.lng * 1e6) / 1e6,
        });
      });
      map.on("click", (event) => {
        onMapClickRef.current?.({
          lat: Math.round(event.lngLat.lat * 1e6) / 1e6,
          lng: Math.round(event.lngLat.lng * 1e6) / 1e6,
        });
      });
      map.on("load", () => {
        if (cancelled) return;
        // スポットの印がある場所に見えない四角を置き、町や駅の名前が印の下に重ならないようにする。
        map.addSource("rally-pin-space", { type: "geojson", data: EMPTY_LINE });
        map.addLayer({
          id: "rally-pin-space",
          type: "symbol",
          source: "rally-pin-space",
          layout: {
            "text-field": "口口口口\n口口口口\n口口口口\n口口口口",
            "text-size": 22,
            "text-line-height": 1.1,
            "text-offset": [0, -0.9],
            "text-allow-overlap": true,
            "text-ignore-placement": false,
            "text-padding": 0,
          },
          paint: { "text-opacity": 0 },
        });
        map.addSource("rally-course", { type: "geojson", data: EMPTY_LINE });
        map.addLayer({
          id: "rally-course",
          type: "line",
          source: "rally-course",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#1f7a4a", "line-width": 4, "line-opacity": 0.7, "line-dasharray": [0.1, 2.2] },
        });
        map.addSource("rally-walk", { type: "geojson", data: EMPTY_LINE });
        map.addLayer({
          id: "rally-walk-halo",
          type: "line",
          source: "rally-walk",
          layout: { "line-cap": "round" },
          paint: { "line-color": "#ffffff", "line-width": 9, "line-opacity": 0.85 },
        });
        map.addLayer({
          id: "rally-walk",
          type: "line",
          source: "rally-walk",
          layout: { "line-cap": "round" },
          paint: { "line-color": "#2f7cf6", "line-width": 5, "line-dasharray": [0.1, 1.8] },
        });
        setReady(true);
        const center = map.getCenter();
        onCenterChangeRef.current?.({
          lat: Math.round(center.lat * 1e6) / 1e6,
          lng: Math.round(center.lng * 1e6) / 1e6,
        });
      });
      mapRef.current = map;
    })().catch(() => {
      if (!cancelled) onUnavailableRef.current();
    });
    const markers = markersRef.current;
    return () => {
      cancelled = true;
      setReady(false);
      fittedRef.current = false;
      markers.forEach((marker) => marker.remove());
      markers.clear();
      hereRef.current?.remove();
      hereRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // ピンの入れ物を作る。中身は下の createPortal で React が描く。
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let cancelled = false;
    (async () => {
      const maplibre = (await import("maplibre-gl")).default;
      if (cancelled) return;
      const markers = markersRef.current;
      const keep = new Set<string>();
      const els: Record<string, HTMLElement> = {};
      const points: [number, number][] = [];
      spots.forEach((spot) => {
        if (spot.lat == null || spot.lng == null) return;
        keep.add(spot.id);
        points.push([spot.lng, spot.lat]);
        let marker = markers.get(spot.id);
        if (!marker) {
          const el = document.createElement("button");
          el.type = "button";
          el.className = "rally-vpin-wrap";
          el.setAttribute("aria-label", spot.name);
          el.addEventListener("click", (event) => {
            event.stopPropagation();
            onSelectRef.current(spot.id);
          });
          marker = new maplibre.Marker({ element: el, anchor: "bottom", offset: PIN_OFFSET })
            .setLngLat([spot.lng, spot.lat])
            .addTo(map);
          markers.set(spot.id, marker);
        } else {
          marker.setLngLat([spot.lng, spot.lat]);
        }
        els[spot.id] = marker.getElement();
      });
      markers.forEach((marker, id) => {
        if (keep.has(id)) return;
        marker.remove();
        markers.delete(id);
      });
      setPinEls(els);
      (map.getSource("rally-course") as GeoJSONSource | undefined)?.setData(route ? line(points) : EMPTY_LINE);
      (map.getSource("rally-pin-space") as GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features: points.map((coordinates) => ({
          type: "Feature" as const,
          properties: {},
          geometry: { type: "Point" as const, coordinates },
        })),
      });
      if (!fittedRef.current && points.length > 0) {
        fittedRef.current = true;
        if (points.length === 1) {
          map.jumpTo({ center: points[0], zoom: 16.5 });
        } else {
          const bounds = new maplibre.LngLatBounds(points[0], points[0]);
          points.forEach((point) => bounds.extend(point));
          // 下に案内カードが出るときは、そのぶん下を空けて印が隠れないようにする。
          map.fitBounds(bounds, {
            // 広い画面（760px以上）は上の操作が地図に重なるので、上も空ける。
            padding: {
              top: map.getContainer().clientWidth >= 760 ? 160 : 90,
              bottom: nextId ? 280 : 90,
              left: 50,
              right: 50,
            },
            maxZoom: 17,
            duration: 0,
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [spots, ready, route, nextId]);

  useEffect(() => {
    markersRef.current.forEach((marker, id) => {
      marker.getElement().style.zIndex = id === selectedId ? "3" : id === nextId ? "2" : "1";
    });
    const map = mapRef.current;
    if (!map || !ready || !selectedId) return;
    const spot = spots.find((item) => item.id === selectedId);
    if (!spot || spot.lat == null || spot.lng == null) return;
    map.easeTo({ center: [spot.lng, spot.lat], duration: 500, padding: { bottom: 160, top: 0, left: 0, right: 0 } });
  }, [selectedId, nextId, spots, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let cancelled = false;
    (async () => {
      const maplibre = (await import("maplibre-gl")).default;
      if (cancelled) return;
      if (!here) {
        hereRef.current?.remove();
        hereRef.current = null;
      } else if (!hereRef.current) {
        const el = document.createElement("span");
        el.className = "rally-here";
        el.innerHTML = '<span class="rally-here__pulse"></span><span class="rally-here__dot"></span>';
        hereRef.current = new maplibre.Marker({ element: el }).setLngLat([here.lng, here.lat]).addTo(map);
      } else {
        hereRef.current.setLngLat([here.lng, here.lat]);
      }
      const targetId = selectedId ?? nextId;
      const target = targetId ? spots.find((item) => item.id === targetId) : null;
      const walk =
        here && target && target.lat != null && target.lng != null
          ? line([
              [here.lng, here.lat],
              [target.lng, target.lat],
            ])
          : EMPTY_LINE;
      (map.getSource("rally-walk") as GeoJSONSource | undefined)?.setData(walk);
    })();
    return () => {
      cancelled = true;
    };
  }, [here, selectedId, nextId, spots, ready]);

  const focusedRef = useRef(0);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !focus || focusedRef.current === focus.key) return;
    focusedRef.current = focus.key;
    // 場所を指定して移動したら、あとから来たスポットで勝手に画面を合わせ直さない。
    fittedRef.current = true;
    map.flyTo({ center: [focus.lng, focus.lat], zoom: focus.zoom ?? 16.5, duration: 900 });
  }, [focus, ready]);

  // 位置ボタンのあと、現在地が分かった時点で一度だけ移動する。
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !here || recenter === 0 || flownRef.current === recenter) return;
    flownRef.current = recenter;
    map.flyTo({ center: [here.lng, here.lat], zoom: Math.max(map.getZoom(), 16.5), duration: 900 });
  }, [recenter, here, ready]);

  return (
    <>
      <div ref={containerRef} className="rally-map__canvas rally-map__canvas--vector" role="application" aria-label={label} />
      <p className="rally-map__credit">
        <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">
          OpenFreeMap
        </a>{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          © OpenStreetMap
        </a>
      </p>
      {spots.map((spot) =>
        pinEls[spot.id] ? createPortal(<SpotPin spot={spot} selected={spot.id === selectedId} next={spot.id === nextId} />, pinEls[spot.id], spot.id) : null,
      )}
    </>
  );
}
