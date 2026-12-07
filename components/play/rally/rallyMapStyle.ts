import type { StyleSpecification } from "maplibre-gl";

/** OpenFreeMap（API キー不要）のベクタータイル。OpenMapTiles のスキーマ。 */
const SOURCE = "openmaptiles";
const NAME = ["coalesce", ["get", "name:ja"], ["get", "name"]] as const;
const FONT = ["Noto Sans Regular"];
/** 地図の地面の色。 */
export const RALLY_MAP_COLORS = {
  ground: "#f5f5f3",
};

/**
 * 参加者のマップ用の地図。見慣れた地図アプリに近い平らな地図（明るい灰色の地面・白い道・
 * 黄色い大通り・緑の公園・水色の水辺・薄い灰色の建物）。お店のアイコンは出さずスポットのピンを主役にし、
 * 目印になる駅だけ名前を出す。
 */
export function rallyMapStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      [SOURCE]: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": RALLY_MAP_COLORS.ground } },
      {
        id: "landuse",
        type: "fill",
        source: SOURCE,
        "source-layer": "landuse",
        paint: {
          "fill-color": [
            "match",
            ["get", "class"],
            ["residential", "suburb", "neighbourhood", "quarter"],
            "#f1f1ef",
            ["commercial", "retail"],
            "#f3efe9",
            ["school", "university", "kindergarten", "college"],
            "#eef0f4",
            ["cemetery"],
            "#d4ecd0",
            ["pitch", "stadium", "playground"],
            "#c9e8c2",
            ["hospital"],
            "#fbeceb",
            RALLY_MAP_COLORS.ground,
          ],
        },
      },
      {
        id: "landcover",
        type: "fill",
        source: SOURCE,
        "source-layer": "landcover",
        paint: {
          "fill-color": [
            "match",
            ["get", "class"],
            ["wood", "forest"],
            "#bfe3b4",
            ["grass", "farmland", "scrub"],
            "#cdebc5",
            ["sand"],
            "#f6efd9",
            "#d2ecca",
          ],
          "fill-opacity": 0.95,
        },
      },
      {
        id: "park",
        type: "fill",
        source: SOURCE,
        "source-layer": "park",
        paint: { "fill-color": "#c4e6bb", "fill-outline-color": "#b4dca9" },
      },
      {
        id: "waterway",
        type: "line",
        source: SOURCE,
        "source-layer": "waterway",
        paint: {
          "line-color": "#9fd0f5",
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1, 18, 8],
        },
      },
      {
        id: "water",
        type: "fill",
        source: SOURCE,
        "source-layer": "water",
        paint: { "fill-color": "#a8d6f7", "fill-outline-color": "#a8d6f7" },
      },
      {
        id: "rail",
        type: "line",
        source: SOURCE,
        "source-layer": "transportation",
        filter: ["in", ["get", "class"], ["literal", ["rail", "transit"]]],
        paint: {
          "line-color": "#b8bcc4",
          "line-width": ["interpolate", ["linear"], ["zoom"], 13, 1.2, 18, 3.5],
        },
      },
      {
        id: "road-casing",
        type: "line",
        source: SOURCE,
        "source-layer": "transportation",
        filter: [
          "in",
          ["get", "class"],
          ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"]],
        ],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["match", ["get", "class"], ["motorway", "trunk"], "#e9bc62", ["primary"], "#f1cf7c", "#dadce0"],
          "line-width": [
            "interpolate",
            ["exponential", 1.6],
            ["zoom"],
            12,
            1.5,
            16,
            ["match", ["get", "class"], ["motorway", "trunk", "primary"], 12, ["secondary", "tertiary"], 10, 7],
            19,
            ["match", ["get", "class"], ["motorway", "trunk", "primary"], 44, ["secondary", "tertiary"], 36, 26],
          ],
        },
      },
      {
        id: "path",
        type: "line",
        source: SOURCE,
        "source-layer": "transportation",
        filter: ["in", ["get", "class"], ["literal", ["path", "track"]]],
        minzoom: 15,
        layout: { "line-cap": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": ["interpolate", ["linear"], ["zoom"], 15, 1.5, 19, 5],
          "line-dasharray": [1.5, 1],
        },
      },
      {
        id: "road",
        type: "line",
        source: SOURCE,
        "source-layer": "transportation",
        filter: [
          "in",
          ["get", "class"],
          ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"]],
        ],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["match", ["get", "class"], ["motorway", "trunk"], "#fdd77e", ["primary"], "#fde9a6", "#ffffff"],
          "line-width": [
            "interpolate",
            ["exponential", 1.6],
            ["zoom"],
            12,
            0.8,
            16,
            ["match", ["get", "class"], ["motorway", "trunk", "primary"], 9, ["secondary", "tertiary"], 7.5, 5],
            19,
            ["match", ["get", "class"], ["motorway", "trunk", "primary"], 38, ["secondary", "tertiary"], 31, 22],
          ],
        },
      },
      {
        id: "building",
        type: "fill",
        source: SOURCE,
        "source-layer": "building",
        minzoom: 15,
        paint: {
          "fill-color": "#e8e9ec",
          "fill-outline-color": "#d6d8dd",
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 15, 0, 16, 1],
        },
      },
      {
        id: "water-name",
        type: "symbol",
        source: SOURCE,
        "source-layer": "waterway",
        minzoom: 14,
        layout: {
          "symbol-placement": "line",
          "text-field": NAME as unknown as string,
          "text-font": FONT,
          "text-size": 11,
          "text-letter-spacing": 0.1,
        },
        paint: { "text-color": "#3f7fc4", "text-halo-color": "#ffffff", "text-halo-width": 1.4 },
      },
      {
        id: "road-name",
        type: "symbol",
        source: SOURCE,
        "source-layer": "transportation_name",
        minzoom: 15,
        filter: ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "trunk"]]],
        layout: {
          "symbol-placement": "line",
          "text-field": NAME as unknown as string,
          "text-font": FONT,
          "text-size": 10.5,
        },
        paint: { "text-color": "#5f6368", "text-halo-color": "#ffffff", "text-halo-width": 1.4 },
      },
      {
        id: "station-dot",
        type: "circle",
        source: SOURCE,
        "source-layer": "poi",
        minzoom: 13,
        filter: ["all", ["==", ["get", "class"], "railway"], ["==", ["get", "subclass"], "station"]],
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 3.5, 17, 6],
          "circle-color": "#ffffff",
          "circle-stroke-color": "#4a7fd4",
          "circle-stroke-width": 2.5,
        },
      },
      {
        id: "station-name",
        type: "symbol",
        source: SOURCE,
        "source-layer": "poi",
        minzoom: 13,
        filter: ["all", ["==", ["get", "class"], "railway"], ["==", ["get", "subclass"], "station"]],
        layout: {
          "text-field": NAME as unknown as string,
          "text-font": FONT,
          "text-size": 12,
          "text-anchor": "left",
          "text-offset": [0.9, 0],
          "text-optional": true,
          "text-max-width": 14,
        },
        paint: { "text-color": "#3367c5", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
      },
      {
        id: "place-name",
        type: "symbol",
        source: SOURCE,
        "source-layer": "place",
        filter: [
          "in",
          ["get", "class"],
          ["literal", ["suburb", "quarter", "neighbourhood", "village", "town", "city"]],
        ],
        layout: {
          "text-field": NAME as unknown as string,
          "text-font": FONT,
          "text-size": ["match", ["get", "class"], ["city", "town"], 14, 12],
          "text-letter-spacing": 0.08,
        },
        paint: { "text-color": "#3c4043", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
      },
    ],
  };
}
