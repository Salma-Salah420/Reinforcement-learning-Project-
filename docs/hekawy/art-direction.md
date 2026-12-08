# Hekawy El Midan: art direction and Higgsfield briefs

Status on 2026-12-08: **no artwork was generated.** The Higgsfield connector available in this
project is read-only (it can list models, browse past generations and read the balance, but it
cannot generate, edit, upload or export). The workspace has no previous generations. Everything
below is a ready-to-run brief; every asset slot in the running app is filled by a procedural
placeholder and is listed as `pending` in `src/live/assets/manifest.json`.

To run these briefs, add the full Higgsfield connector (https://higgsfield.ai/mcp?tab=claude) or
paste the prompts into the Higgsfield web app. Use only the features your plan offers for free.
The account showed 10 credits on the "ultra" plan type when checked; confirm which models are free
before generating.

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
