# Geometry source and confidence audit

## Scope and source of truth

Location: Galaa Square, Dokki, Giza, Greater Cairo, Egypt. The supplied screenshots describe the desired visual style only. They were inspected and were never used as a geometry texture, background, or road layout.

The initially empty working folder and the supplied attachment directory contained no SUMO network, route file, OSM export, GIS/CAD dataset, engineering drawing, or Phase 1 proposal. The provided inputs were the build brief and two dashboard reference images. Original attachments were not modified.

A single bounded extract was retrieved from the official OpenStreetMap v0.6 map API on **2026-11-16**. An initial Overpass request returned HTTP 406; the official OSM map endpoint succeeded. No Google Maps scraping or Nominatim bulk queries were used.

- Source URL: https://www.openstreetmap.org/api/0.6/map?bbox=31.2165,30.0377,31.2225,30.0422
- Preserved source: `source/galaa.osm`
- SHA-256: `473bcf6f49e3b2097433423e3a8dbe409fb33e76e0c5220d72567e66eb2c97f2`
- Download bounding box (west, south, east, north): `31.2165, 30.0377, 31.2225, 30.0422`.
- Data license: ODbL 1.0, © OpenStreetMap contributors. https://www.openstreetmap.org/copyright

OSM is community mapping, not an authoritative engineering survey. “Mapped” below means reproduced from that source; it does not certify current physical conditions.

## Coordinate transform

Source coordinates: WGS84 longitude/latitude. Local origin: **31.219680° E, 30.039998° N**. Units: meters. Three.js axes: X east, Y up, Z south.

```text
R = 6,378,137 m
x = (longitude - longitude0) * pi/180 * R * cos(latitude0 * pi/180)
z = -(latitude - latitude0) * pi/180 * R
longitude = longitude0 + x / (R * cos(latitude0*pi/180)) * 180/pi
latitude = latitude0 - z / R * 180/pi
```

This local equirectangular approximation is suitable for the approximately 405 × 370 m display extent, not survey-grade measurements. It is not a SUMO projection. No netOffset or projParameter was supplied. A local floating origin avoids large world-coordinate precision loss. Display bounds are `x [-185, 220] m`, `z [-180, 190] m`; cropping changes only the viewing extent, not road topology inside it.

## Inventory and confidence

| Element | Source evidence | Rendering / confidence limits |
|---|---|---|
| Roundabout | OSM way [24749394](https://www.openstreetmap.org/way/24749394), 36 coordinate entries, closed, one-way, junction=roundabout | Original vertex order and centerline retained; no four-way intersection substituted. |
| Central grass island | OSM way [1552441632](https://www.openstreetmap.org/way/1552441632) | Geographic outline retained. Curbs, ten decorative trees, colors, and vegetation style are illustrative. |
| Roads | 46 clipped drivable segments, including primary links and service/residential roads | Centerlines, one-way tags, street names, bridge/tunnel tags retained. No surveyed lane polygons or turn connectors supplied. |
| Explicit lane counts | Ways 24749403 and 30595171: 3; 34888545: 2; 153834046: 3 | Verified against OSM tags only, not independent field verification. |
| Other lane counts | No explicit lanes tag on 42 segments | Two lanes assumed for primary/primary_link; one for other types. Two-way widths are at least 6 m. |
| Road width | Derived from 3.3 m per assumed/tagged lane | All widths and lane markings are illustrative. Geometrically generated offsets are not surveyed lanes. |
| Buildings | 50 clipped polygons, including one visible multipolygon relation | Original footprints and relation courtyard holes retained. One height/levels value is source-derived; remaining heights use deterministic 13–29 m massing (relation 22 m). All facade and rooftop detail is illustrative. |
| Water | River multipolygon relation 2063663, outer shoreline way 699870991, inner Gezira island way 42409050 | Bank shape retained; polygon closed at display edges and island subtracted. Water height and appearance are illustrative. |
| Signal control points | Four OSM nodes, detailed below | Indicators use mapped centerline control locations. Suspended signal heads avoid inventing surveyed roadside pole positions. Phase grouping, timing, equipment, and active status are demo-only. |
| Crossings | Six OSM highway=crossing nodes | Crossing locations reproduced. Stripe width, orientation, and layout are illustrative; no surveyed crossing polygons supplied. |
| Footpaths | Five clipped OSM paths | Centerlines retained; render widths illustrative. |
| Trees | Six mapped tree nodes plus ten illustrative island trees | Mapped node locations retained. Species, size, and visual form are not verified. |
| Sidewalks / curbs | Generated margins beside road ribbons | Illustrative widths; no claim of complete surveyed sidewalk coverage. |
| Underground roads | Source layer=-1 / tunnel=yes | Shown as dashed traces, not drivable surface roads. No vertical survey available. |

## Signal point mapping

The four demo approach groups are UI categories, not a claim that each approach has a separate physical controller. No actual phase matrix, controller IDs, timing plan, or trained policy was supplied.

| OSM node | Local X, Z (m) | Containing mapped road | Demo group |
|---|---|---|---|
| [6788354466](https://www.openstreetmap.org/node/6788354466) | 14.561, 27.073 | Charles de Gaulle Street / Al Nil corridor | P04 |
| [14333928476](https://www.openstreetmap.org/node/14333928476) | 2.881, -29.01 | Kornish Al Nil Street | P03 |
| [14333928477](https://www.openstreetmap.org/node/14333928477) | -57.184, 17.511 | Al Tahrir Street | P01 |
| [14333928495](https://www.openstreetmap.org/node/14333928495) | 32.774, -19.247 | Al Gala’ Bridge | P02 |

## Road inventory

Every listed segment is represented in the shared network used by both map views. Tunnel geometries use dashed overlays and do not spawn surface vehicles. Private service ways are displayed but do not spawn traffic. “Assumed” lane counts are explicitly unverified.

| OSM way | Road / classification | Direction tag | Lanes | Layer | Display length (m) |
|---|---|---|---|---|---|
| 24749289 | Al Tahrir Street | yes | 2 — assumed | 0 | 26.28 |
| 24749354 | Al Gala' Bridge | yes | 2 — assumed | 1 | 138.16 |
| 24749394 | Al Gala' Square | yes | 2 — assumed | 0 | 158.93 |
| 24749403 | Al Tahrir Street | yes | 3 — OSM tag | 0 | 167.26 |
| 28856290 | Al Sad Al Aali Street | yes | 1 — assumed | 0 | 199.28 |
| 28856353 | Nabil Al Wakad Street | yes | 1 — assumed | 0 | 145.33 |
| 28856741 | Al Mesaha Street | yes | 1 — assumed | 0 | 219.36 |
| 30595171 | Al Tahrir Street | yes | 3 — OSM tag | 0 | 171.7 |
| 33804465 | Al Gala' Bridge | yes | 2 — assumed | 0 | 54.07 |
| 34888545 | Charles de Gaulle Street | yes | 2 — OSM tag | 0 | 186.62 |
| 41721781 | service (unnamed in source) | no | 1 — assumed | 0 | 110.59 |
| 46969624 | Hamed Fahmy Street | no | 1 — assumed | 0 | 95.93 |
| 46969634 | Ahmed Amin Street | no | 1 — assumed | 0 | 11.03 |
| 50219737 | Charles de Gaulle Street | yes | 2 — assumed | 0 | 177.2 |
| 50219740 | Kornish Al Nil Street | yes | 2 — assumed | 0 | 157.89 |
| 50219743 | Al Agouza Tunnel | yes | 2 — assumed | 0 | 128.49 |
| 50219745 | Kornish Al Nil Street | yes | 2 — assumed | 0 | 183.9 |
| 50219748 | Al Tahrir Street | yes | 2 — assumed | 0 | 22.4 |
| 50219749 | Al Gala' Bridge | yes | 2 — assumed | 0 | 47.87 |
| 50219750 | Al Gala' Bridge | yes | 2 — assumed | 1 | 137.87 |
| 50219751 | Al Nil Street | yes | 2 — assumed | 0 | 45.6 |
| 50219753 | Al Nil Street | yes | 2 — assumed | 0 | 53.93 |
| 153834018 | primary_link (unnamed in source) | yes | 2 — assumed | 0 | 25.85 |
| 153834046 | Al Nil Street | yes | 3 — OSM tag | 0 | 149.67 |
| 153834054 | Al Agouza Tunnel | yes | 2 — assumed | -1 | 168.83 |
| 153834059 | Al Agouza Tunnel | yes | 2 — assumed | 0 | 130.41 |
| 153834066 | Al Agouza Tunnel | yes | 2 — assumed | -1 | 164.92 |
| 285588474 | Lotfi Hasouna Street | yes | 1 — assumed | 0 | 168.94 |
| 365099007 | service (unnamed in source) | no | 1 — assumed | 0 | 7.29 |
| 365099010 | service (unnamed in source) | no | 1 — assumed | 0 | 51.01 |
| 523721001 | primary_link (unnamed in source) | yes | 2 — assumed | 0 | 26.73 |
| 691194408 | Montazah Al Gezira Street | yes | 1 — assumed | 0 | 38.4 |
| 724041960 | Al Agouza Tunnel | yes | 2 — assumed | 0 | 87.34 |
| 724041961 | Al Agouza Tunnel | yes | 2 — assumed | 0 | 85.24 |
| 724075962 | service (unnamed in source) | yes | 1 — assumed | 0 | 58.55 |
| 878980305 | service (unnamed in source) | no | 1 — assumed | 0 | 113.22 |
| 878980306 | service (unnamed in source) | no | 1 — assumed | 0 | 78.02 |
| 903839544 | service (unnamed in source) | no | 1 — assumed | 0 | 9.93 |
| 903839545 | service (unnamed in source) | no | 1 — assumed | 0 | 40.64 |
| 903839546 | service (unnamed in source) | no | 1 — assumed | 0 | 30.25 |
| 903839547 | service (unnamed in source) | no | 1 — assumed | 0 | 16.73 |
| 903839556 | service (unnamed in source) | no | 1 — assumed | 0 | 79.52 |
| 1302999351 | primary_link (unnamed in source) | yes | 2 — assumed | 0 | 12.54 |
| 1305423274 | service (unnamed in source) | no | 1 — assumed | 0 | 53.79 |
| 1329567366 | service (unnamed in source) | no | 1 — assumed | 0 | 10.96 |
| 1573722829 | primary_link (unnamed in source) | yes | 2 — assumed | 0 | 39.41 |

## Movement and control assumptions

Twenty continuous directed routes join the existing shared OSM nodes. Each travels from a clipped network boundary to a boundary exit; vehicles never recycle at intermediate way endpoints. No new road connection or four-way intersection is introduced. Only the five approaches to the central junction receive simulated traffic; peripheral streets and tunnels remain geographic context.

The supplied movement corrections define four inbound control groups across five entries: Tahrir, Galaa Bridge, Kornish, and the two southern approaches sharing Al Nil. Outbound traffic is never held by a signal. Tahrir-to-south and Bridge-to-Kornish are unsignalized bypass turns, as is the mapped Nil-to-Bridge bypass. They still yield at merges. Routes entering the ring, including U-turns, require the inbound green phase.

OSM way 50219751 retains its source `access=private` tag. Following the user's explicit two-entry Al Nil rule, the demonstration includes that connection for southern inbound traffic; this is a user-specified scenario, not an assertion that public access is legally permitted today. The source extract is not rewritten.

Four tagged OSM signal points remain source evidence. The scene and large 2D map show five inbound model indicators, including the additional southern entry. Their stop lines are set upstream of conservative conflict envelopes so waiting vehicles cannot obstruct circulating/exiting traffic. These positions, lane offsets, conflict envelopes, the second Al Nil indicator and the paired 50-second timing plan are illustrative; they are not surveyed installation positions or a verified signal plan. Signal heads face the arriving direction.

The model uses the source centreline ordering with smoothly blended lateral offsets for the free-turn lanes. It uses following gaps, oriented body collision checks and reservations for conflicting paths. Movement compatibility is derived from the sampled path positions and headings around mapped merges. Compatible vehicles can proceed together. When paths conflict, the hold occurs upstream of the modeled crossing. The paired stage configuration illustrates concurrent movements and does not establish the real junction's signal schedule or capacity. All queue and completion counts now come from actual simulated vehicles; policy training and comparison metrics remain illustrative.

## Remaining uncertainties

- Current surveyed condition of the road network and OSM completeness.
- Exact lane widths, stop lines, turn pockets, turn restrictions, elevation, bridge clearance, and median details.
- Exact controller topology and signal phase definitions.
- Current building heights, appearances, equipment, tree species, and landscaping.
- Operational capacity, measured demand, congestion, queue length, empirical RL performance, and detector locations.

## Reproducibility and checks

The conversion is in `scripts/prepare_network.py`; it reads only the preserved XML and writes `src/data/network.json`. Shapely clips against the documented bounds. Original node IDs, source points, names, and tags are retained alongside render coordinates. Both the 3D scene and 2D map import the same JSON.

Executed checks include closed roundabout geometry, original 36-entry order, one-way tag preservation, nonzero segment lengths, finite local coordinates, explicit tag extraction, an inverse coordinate round-trip below 1e-6 m for every rendered road vertex, and visual inspection of both map views. These checks establish fidelity to the selected extract, not real-world survey accuracy.


## Earlier visual fidelity update

The extractor now includes `building:part` polygons. The preserved OSM ways 98248194 and 773665824 describe the two Sheraton building parts with 25 levels each. Their original polygon outlines are retained. Render height is 80 m using the existing 3.2 m/level convention; this is a level-derived approximation, not a surveyed height. No hotel-site boundary was incorrectly extruded as a tower. The hotel name is present on enclosing tourism way 97833850. The initial camera faces the square from the northeast to keep the taller southern buildings behind the junction.

The central square treatment is informed by the 18 September 2022 [Ahram report and photograph](https://gate.ahram.org.eg/News/3699867.aspx), which identifies the Taha Hussein/student sculpture, pen/feather concept and illuminated obelisk. Its visible paved paths, low stone seating, planted beds and beige balcony facades informed procedural details. Also consulted: [2022 aerial coverage](https://www.masrawy.com/news/news_egypt/details/2022/7/12/2257631/) and [Dokki streetscape improvements](https://www.youm7.com/story/2022/11/22/5985700).

The new sculpture is a simplified artistic stand-in, not a scanned replica. Its exact pose, location within the island, height, paths, palm placement, lighting and seating dimensions are illustrative. The mapped island perimeter and road geometry are unchanged. Facades use generated textures and restrained 3D balcony slabs; AC units, rooftop equipment and the hotel sign are illustrative details. The optional Sheraton source photo is presented as a separate geographic reference. The app remains a procedural interpretation, not a claim of exact present-day appearance.

The fleet uses 30 sourced GLB cars and a reference-built Cairo CTA MCV C120. The longest model vehicle is 11.8 m with a 2.94 m collision envelope including mirrors. Cars and the microvan fit the 2.32 m width envelope. Traffic arrivals are approximately seven times more frequent than the previous version, with ten vehicles per origin admitted at most. Congestion can form; increased density does not bypass signals, yielding or collision checks.

## Scene details added on 2026-11-17

- The two Sheraton tower footprints retain their original outlines. The modeled balconies, glazing and cornices are informed by the tower photograph by [Faris El-Gwely, 10 May 2011](https://commons.wikimedia.org/wiki/File:Sheraton_Cairo.JPG), available under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The map reference card uses the Wikimedia thumbnail.
- Surface paving follows the five mapped pedestrian paths and inferred road-edge sidewalk widths. Road pavement, trench openings, buildings, park outlines and the river bound the inferred sidewalks. The six mapped crossing nodes are tagged unmarked. They remain in the source data and have no zebra markings in the scene.
- Four source-tagged cutting segments (50219743, 153834059, 724041960 and 724041961) form the open ramps of Al Agouza Tunnel. Their original plan alignment is retained. The 5.5 m ramp depth, ramp grade profile, portal facade and retaining walls are visual estimates. Underground segments remain tagged and can be displayed as overlay traces. The separate surface traffic simulation does not route vehicles through the tunnel.


## 3D study area with flat geographic context

The 3D study extent remains x −185 to 220 m and z −180 to 190 m. A separate OpenStreetMap API extract from 17 November 2026 provides the surrounding 2D map. The export in `public/basemap/galaa-context.svg` uses the same local coordinates and contains 255 roads, 1,036 building footprints and 85 green areas. Its flat mesh is masked at the study boundary. Full-resolution source data are included in `source/galaa-context.osm`.
[Context extract](https://api.openstreetmap.org/api/0.6/map?bbox=31.2120,30.0334,31.2280,30.0466) · [OpenStreetMap attribution](https://www.openstreetmap.org/copyright).

The asphalt mesh unions road-width buffers on the mapped centerlines. Paint is clipped to that pavement and is cleared around overlapping approach corridors. Lane and edge paint, paved road edges, planted traffic islands, bridge parapets, signal heads with hoods, streetlights and the riverwalk are authored interpretations. Inbound stop gates and the simulation route topology remain distinct from the illustrative signal fixture positions. The texture set is [Asphalt 012 by ambientCG](https://ambientcg.com/view?id=Asphalt012), licensed CC0.

The Nile uses the mapped riverbank and island geometry. The shader adds animated surface ripples, view-dependent sky color, sun highlights and shading below the bridge deck. The water plane sits at y = −2.15 m in the local scene for visual separation. The chosen level and embankment heights are illustrative.

The landscaped island is based on the mapped perimeter and [Giza Governorate's aerial footage reproduced by Masrawy](https://www.masrawy.com/news/news_cases/details/2022/7/12/2257631/). The ornament positions and dimensions approximate the visible four circular insets, connecting walks, main terrace, column and figures. Source photographs inform the model. They are not used as scene textures. Sheraton's balcony bands and bay divisions are informed by [the 2011 street photograph](https://commons.wikimedia.org/wiki/File:Sheraton_Cairo.JPG). Building heights and details are approximate.
