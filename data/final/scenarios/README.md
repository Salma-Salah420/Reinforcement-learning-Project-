# SUMO traffic demand

| Scenario | Vehicles | Default seed |
| --- | ---: | ---: |
| light | 266 | 23423 |
| medium | 444 | 23424 |
| heavy | 666 | 23425 |

Select the published route file with `env.reset(scenario="light")`, `"medium"`, or `"heavy"`. The [manifest](manifest.json) and [scenario table](../scenario_table.csv) describe these exact files. The original 444-trip baseline is stored separately in each [reference scenario](../../../scenarios/galaa/).

To preview new demand without changing the published routes, run `python data/final/scenarios/generate_scenarios.py --seed-offset 100` from the repository root. The generator writes the XML and manifest to the ignored `generated_preview/` directory.
