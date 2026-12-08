# Hekawy El Midan: art direction and Higgsfield briefs

Status on 2026-12-08:

- **Batch 1 generated** (Higgsfield `gpt_image_2_6`, run through the project coordinator's full
  connector): `facades/upper_0..4`, `facades/shop_0..4`, `materials/asphalt`, `materials/sidewalk`.
  The user asked for a more realistic look, so batch 1 uses the realistic prompts in section 8
  instead of the cartoon style lock below. The images were converted to JPG; the shop strips were
  cropped to the shopfront band. All are wired through `runtime` in `src/live/assets/manifest.json`.
- Everything else below is still a brief only; those slots stay `pending` with procedural placeholders.

## 1. Look and feel (style lock)

Warm Egyptian cartoon, as in a hand-inked picture book that has been coloured flat:

- Clean dark outlines (about 2 px at 1024 px), expressive silhouettes, restrained two-tone shading.
- Sunlit cream (#efe2c4), sand (#e4af81) and terracotta (#c8553d) facades; teal-green shutters
  (#4f7262); dark asphalt (#4b5254); blue-green Nile (#74bcbc).
- Late-morning sun from the upper left, soft short shadows, no lens effects, no bloom.
- No text, logos, licence plates, signal lights, cars or people in environment art.

Every prompt below ends with the same **style suffix**:

> warm Egyptian cartoon illustration, clean dark ink outlines, flat colour with soft two-tone
> shading, sunlit cream and terracotta palette, dark asphalt, blue-green Nile, late-morning light
> from upper left, picture-book quality, no text, no logos, no watermark

Negative prompt (where the model accepts one):

> photorealistic, 3d render, glossy, neon, text, letters, signage text, logo, watermark, blur,
> extra limbs, distorted hands, cars (in environment art), people (in environment art)

## 2. Step 1: one small reference sheet first

| File | Prompt | Size / export |
|---|---|---|
| `style/style_sheet_v1.png` | "Style reference sheet: one four-storey Cairo apartment building with balconies, green wooden shutters, AC units and a rooftop water tank; beside it a white Cairo taxi with a black checker stripe; a traffic policeman in a dark uniform standing next to the taxi; a strip of asphalt with a curb and sidewalk; a small patch of the Nile. Side view, neutral background. " + style suffix | 1536×1024 PNG |

Check before going further: the policeman's head should reach roughly the taxi's roof line plus a
head; the building's ground-floor shopfront should be about 2.3 policemen tall; the outline weight
should match across the three subjects. Only continue when the three read as one world.

## 3. Map and environment

Use the overhead layout as the composition reference: the SUMO network and footprints rendered by
the app's overhead view (`#cam=top`), exported at 2048×1706 from the browser. Keep the north arrow
of that export.

| File | Prompt (all end with the style suffix) | Export |
|---|---|---|
| `map/overhead_guide.png` | "Top-down illustrated map of a large roundabout square with a planted circular island and fountain, seven radial streets, a bridge to the east crossing a blue-green river, two tunnel ramps north and south of the square, cream and terracotta rooftops. Follow the reference layout exactly. No cars, no traffic lights, no text, no shadows of vehicles." Reference image: the overhead export above. | 2048×1706 PNG |
| `materials/asphalt.png` | "Seamless tileable texture of worn dark asphalt seen from above, subtle aggregate, faint oil patches" | 1024² PNG, tileable |
| `materials/curb.png` | "Seamless tileable texture of a Cairo curb, alternating black and yellow painted stone blocks, top view" | 1024×256 PNG |
| `materials/sidewalk.png` | "Seamless tileable texture of beige interlocking paving stones, top view" | 1024² PNG |
| `materials/island_planting.png` | "Seamless tileable texture of a planted roundabout island, trimmed grass with flower beds, top view" | 1024² PNG |
| `materials/bridge_parapet.png` | "Front elevation of a concrete bridge parapet with terracotta cap and simple balusters, tileable horizontally" | 1024×256 PNG |
| `materials/tunnel_portal.png` | "Front elevation of a road tunnel portal in cream concrete with a terracotta band, dark rectangular opening, flat orthographic" | 1536×768 PNG |

## 4. Buildings

Five facade colourways matching `buildingStyles` in `src/live/district.js`. For each colourway
`k = 0..4` produce two sheets, both flat orthographic, edge-to-edge, tileable horizontally:

| File | Prompt (style suffix appended) | Export |
|---|---|---|
| `facades/upper_k.png` | "Orthographic front facade tile of a Cairo apartment block, five window bays by six floors, balconies with black railings, wooden shutters, window AC units, colourway: {cream / terracotta / sage / ochre / mauve}, flat even lighting" | 1280×1536 PNG (5 bays × 6 floors, 256 px per bay) |
| `facades/shop_k.png` | "Orthographic ground-floor shopfront strip, five shops with coloured signboard bands with no letters, half-raised metal shutters, glass, same colourway" | 1280×336 PNG |
| `roofs/roof_kit.png` | "Top-down sprite sheet: black and beige plastic rooftop water tanks, satellite dishes, stair housings, laundry lines, on a transparent background" | 2048² PNG with alpha |

Mapping: the app repeats `upper_k` every 5 bays (about 3.3 m per bay) and 6 floors (3.2 m per
floor) and puts one `shop_k` row (4.4 m) at street level. Heights are approximate (footprint area
→ 4 to 12 storeys); no surveyed heights exist in the repository.

## 5. Vehicles

Distinct silhouettes at the default camera distance; SUMO lengths are fixed (car 4.5 m, bus 12 m,
truck 8 m) so the artwork must fit those footprints.

| File | Prompt (style suffix appended) | Export |
|---|---|---|
| `vehicles/private_car_sheet.png` | "Turnaround sheet (front, side, back, top) of a small Egyptian family sedan, five colour variants" | 2048×1024 PNG |
| `vehicles/cairo_taxi_sheet.png` | "Turnaround sheet of a white Cairo taxi with a black checker stripe along the side and a yellow roof sign with no text" | 2048×1024 PNG |
| `vehicles/minibus_sheet.png` | "Turnaround sheet of a white Cairo microbus (minivan) with a blue side stripe" | 2048×1024 PNG |
| `vehicles/bus_sheet.png` | "Turnaround sheet of a Cairo public bus, white body, red lower stripe, blue roof line" | 2048×1024 PNG |
| `vehicles/pickup_sheet.png` | "Turnaround sheet of a light pickup truck ('nos naql') with sacks in the open bed" | 2048×1024 PNG |

The app chooses the kind and colour from a hash of the SUMO vehicle ID (`vehicleKind` /
`vehicleColor` in `district.js`), so a vehicle keeps its look for its whole trip.

## 6. Characters

No character reference images or photographs were found in the repository, the project files or
the conversation, so the briefs below are text-only. **Amr's sheet must not be generated until his
photo reference is supplied.** Real photographs are used only for likeness, clothing and
recognisable features; the output is always the cartoon style above.

For every character: one turnaround sheet, then separate expression frames. For each dialogue
shot, lock camera, background, lighting, clothing and proportions; vary only expression or
gesture. Never put dialogue text in the image.

| File | Prompt (style suffix appended) | Export |
|---|---|---|
| `characters/galal_duty_sheet.png` | "Character turnaround (front, three-quarter, side, back) of Galal, Egyptian traffic policeman in his forties, visible dark hair, thick moustache, dark traffic-police uniform with cap and white gloves, kind but tired eyes" | 2048×1024 PNG, transparent background |
| `characters/galal_home_sheet.png` | same face and proportions, "home clothes: striped galabeya" | 2048×1024 PNG |
| `characters/galal_expr_{neutral,smile,worried,whistle,point}.png` | "Galal, bust shot, same framing in every frame, expression: …" | 1024² PNG |
| `characters/samiha_sheet.png` + `samiha_expr_*.png` | "Samiha, Galal's wife, gentle closed-mouth smile, modest home clothes and headscarf" | as above |
| `characters/supervisor_sheet.png` + `supervisor_expr_*.png` | "Galal's supervisor, senior traffic officer in white uniform, firm expression, upright posture" | as above |
| `characters/amr_sheet.png` + `amr_expr_*.png` | "Amr, young man in casual home clothes, likeness from the supplied photo" **(pending photo)** | as above |

## 7. How assets plug into the app

`src/live/assets/manifest.json` lists every slot with `status` (`pending` or `generated`) and the
`runtime` block the browser reads. To activate generated facades, copy the PNGs to
`src/live/assets/facades/` and add, for example:

```json
"runtime": {"facades": {"upper": ["/assets/facades/upper_0.png", "..."], "shop": ["/assets/facades/shop_0.png", "..."]}}
```

Any slot left out keeps its procedural placeholder.

## 8. Batch 1 prompts as run (realistic)

Common suffix: "realistic Cairo architecture, orthographic straight-on elevation, flat even daylight,
no perspective, no sky, edge to edge texture, seamless horizontally, no people, no cars, no text,
no letters, no logos, no watermark".

- `upper_k` (4:5): "Front facade texture of a Cairo apartment block, exactly 5 window bays wide by 6
  floors high, evenly spaced identical windows with wooden shutters, small balconies with black iron
  railings, a few window AC units, slightly weathered plaster, colourway: {C}" + suffix.
- `shop_k` (21:9, cropped): "Ground-floor shopfront strip of a Cairo building, exactly 5 small shops
  side by side, plain coloured signboard bands with no writing, half-raised metal roller shutters,
  glass display windows, colourway: {C}" + suffix.
- Colourways k=0..4: sand beige with brown shutters; terracotta pink with dark teal shutters; pale
  sage green with white trim; ochre yellow with cream trim; dusty mauve with cream trim.
- `asphalt` / `sidewalk` (1:1): seamless top-down worn dark asphalt; beige interlocking paving stones.

When generated facades are present, the app skips its 3D balconies, AC units and awnings, because
the textures already show them.

## 9. Vehicles as run (realistic side photos)

3D model generation is not covered by the plan's unlimited allowance (only 10 credits), so no GLB
was generated. Instead, five side elevations were generated with `gpt_image_2_6` (21:9, facing left,
pure white background, no plates, no logos): sedan, Cairo taxi with checker stripe, white microbus with
blue stripe, white/red city bus, beige pickup with sacks. Each was cropped to the vehicle, its
silhouette traced into `assets/vehicles/sides.json` (64 columns, top and bottom edge), and the app
extrudes the body from that silhouette so the photo covers both sides exactly. Private cars are tinted
per vehicle from the white sedan. A GLB reader is in `scene3d.js` (`assets.vehicles`) for models
added later.

## 10. Realistic redesign (batch 3)

The cartoon palette is replaced by a photographic one. All images below were generated with
`gpt_image_2_6` and post-processed locally:

- `assets/env/sky.jpg`: a 21:9 Cairo skyline at golden hour, stretched into a 2:1 equirectangular
  map (seam cross-faded, lower half a horizon-to-ground gradient). It is the scene background and,
  through PMREM, the image-based lighting for all PBR materials.
- `assets/trees/tree.png`, `palm.png`: photographed trees on white, keyed to alpha and drawn as two
  crossed cut-out planes with alpha-tested shadows.
- `assets/materials/grass.jpg`, `concrete.jpg`, `paving.jpg`, `water.jpg`: tiling surfaces for lawns,
  open ground and rooftops, footpaths and the Nile.

Rendering: ACES tone mapping, a single warm sun with 4096 px soft shadows, every surface a
`MeshStandardMaterial`. The UI is a dark glass dashboard over a full-screen 3D view.
Canvas patterns are drawn from 256 px copies of the textures (`paving()` in `map.js`): filling the
whole ground with a 1024 px pattern hung the page.

Screens: `screens/19` to `screens/24`.
