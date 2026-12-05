
"""Four local signal agents for the Galaa SUMO scenario. Python 3.9+."""
from pathlib import Path
import os
import shutil
import sys
import uuid
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(p) for p in sorted((HERE / "vendor").glob("*.whl"))]

import traci
import traci.constants as tc


JUNCTIONS = {
    "bridge": "j11",
    "tahrir": "j208",
    "mesaha": "j234",
    "degaulle": "j298"
}

INTERVAL = 3
MIN_GREEN = 9
HORIZON = 3600

# SUMO internal simulation step length.
STEP_LENGTH = 0.1

# Ignore departure differences caused only by simulation-step rounding.
DELAY_TOLERANCE = STEP_LENGTH


# Available traffic scenarios.
SCENARIOS = {
    "light": {
        "file": HERE.parents[2] / "data" / "final" / "scenarios" / "light.rou.xml",
        "seed": 23423,
    },
    "medium": {
        "file": HERE.parents[2] / "data" / "final" / "scenarios" / "medium.rou.xml",
        "seed": 23424,
    },
    "heavy": {
        "file": HERE.parents[2] / "data" / "final" / "scenarios" / "heavy.rou.xml",
        "seed": 23425,
    },
}


def binary(gui):
    name = "sumo-gui" if gui else "sumo"

    if os.name == "nt":
        name += ".exe"

    candidates = []

    if os.environ.get("SUMO_HOME"):
        candidates.append(
            Path(os.environ["SUMO_HOME"]) / "bin" / name
        )

    if shutil.which(name):
        candidates.append(Path(shutil.which(name)))

    for key in ("ProgramFiles", "ProgramFiles(x86)"):
        if os.environ.get(key):
            candidates.append(
                Path(os.environ[key]) / "SUMO" / "bin" / name
            )

    candidates.append(
        Path.home() / ".sumo128/Lib/site-packages/sumo/bin" / name
    )

    for path in candidates:
        if path.is_file():
            return str(path)

    raise FileNotFoundError(
        "Install SUMO 1.28.0 or set SUMO_HOME to the SUMO installation folder."
    )


class GalaaEnv:
    """One joint action every three simulated seconds.
    Each agent chooses phase 0 or 1.
    """

    def __init__(self, gui=False):
        self.gui = gui
        self.conn = None

        net = ET.parse(HERE / "Circle.net.xml")

        self.patterns = [
            p.attrib["state"]
            for p in net.findall("tlLogic/phase")
        ]

        self.links = {
            agent: []
            for agent in JUNCTIONS
        }

        self.detectors = {
            agent: [set(), set()]
            for agent in JUNCTIONS
        }

        edges = {
            e.get("id"): e
            for e in net.findall("edge")
        }

        owners = {
            node: agent
            for agent, node in JUNCTIONS.items()
        }

        for link in net.findall("connection"):

            if link.get("tl") != "Galaa":
                continue

            edge = link.attrib["from"]

            agent = owners[
                edges[edge].attrib["to"]
            ]

            index = int(link.attrib["linkIndex"])

            self.links[agent].append(index)

            group = (
                0
                if self.patterns[0][index].lower() == "g"
                else 1
            )

            self.detectors[agent][group].add(
                edge + "_" + link.attrib["fromLane"]
            )

        # Shared Bridge pocket lanes.
        # Vehicles will be filtered in observe() according
        # to their next route edge.
        self.bridge_pocket_lanes = {
            "ring_bridge_pocket_1",
            "ring_bridge_pocket_2"
        }

        # Internal links belonging to the Bridge movement.
        self.detectors["bridge"][1].update((
            ":j351_2_0",
            ":j351_4_0"
        ))

        # Ring traffic retains priority at the permissive
        # Mesaha entry.
        self.detectors["mesaha"][1].update((
            "ring_208_0",
            "ring_208_1"
        ))

    def close(self):

        if self.conn is not None:
            self.conn.close()
            self.conn = None

    def reset(self, seed=None, sumo_args=(), scenario=None):
        """Start a new simulation.

        Select a predefined scenario with:
            reset(scenario="light")
            reset(scenario="medium")
            reset(scenario="heavy")

        Existing calls remain supported:
            reset()
            reset(seed=23423)
            reset(sumo_args=[...])
        """

        self.close()

        # Select scenario configuration.
        if scenario is not None:

            if scenario not in SCENARIOS:
                raise ValueError(
                    f"Unknown scenario: {scenario}. "
                    f"Choose from: {list(SCENARIOS)}"
                )

            scenario_config = SCENARIOS[scenario]
            route_file = scenario_config["file"]

            if not route_file.is_file():
                raise FileNotFoundError(
                    f"Scenario route file not found: {route_file}"
                )

            if seed is None:
                seed = scenario_config["seed"]

            args = list(sumo_args)

            if any(
                arg == "--route-files"
                or arg.startswith("--route-files=")
                for arg in args
            ):
                raise ValueError(
                    "Do not pass --route-files when using scenario."
                )

            sumo_args = [
                *args,
                "--route-files",
                str(route_file.resolve())
            ]

        else:
            if seed is None:
                seed = 23423

        # Prepare SUMO command.
        label = uuid.uuid4().hex

        cmd = [
            binary(self.gui),
            "-c",
            str(HERE / "Circle.sumocfg"),
            "--seed",
            str(seed),
            *sumo_args
        ]

        if self.gui:
            cmd.extend([
                "--start",
                "--quit-on-end"
            ])

        traci.start(
            cmd,
            label=label,
            doSwitch=False
        )

        self.conn = traci.getConnection(label)

        self.phase = dict.fromkeys(JUNCTIONS, 0)
        self.green_since = dict.fromkeys(JUNCTIONS, 0)

        self.time = 0
        self.done = False

        # -------------------------------------------------
        # Scheduled and actual vehicle departure tracking.
        # -------------------------------------------------

        self.scheduled_departures = {}

        route_files = []
        args = list(sumo_args)

        # Read route files passed directly to SUMO.
        for i, arg in enumerate(args):

            if arg == "--route-files" and i + 1 < len(args):
                route_files.extend(args[i + 1].split(","))

            elif arg.startswith("--route-files="):
                route_files.extend(
                    arg.split("=", 1)[1].split(",")
                )

        # If no route file was passed, read Circle.sumocfg.
        if not route_files:

            config_root = ET.parse(
                HERE / "Circle.sumocfg"
            ).getroot()

            route_node = config_root.find(
                "./input/route-files"
            )

            if route_node is not None:
                route_files.extend(
                    route_node.get("value", "").split(",")
                )

        # Read scheduled departure time for every vehicle.
        for route_name in route_files:

            if not route_name.strip():
                continue

            route_path = Path(route_name.strip())

            if not route_path.is_absolute():

                if route_path.is_file():
                    route_path = route_path.resolve()
                else:
                    route_path = (
                        HERE / route_path
                    ).resolve()

            if not route_path.is_file():
                raise FileNotFoundError(
                    f"Route file not found: {route_path}"
                )

            route_root = ET.parse(route_path).getroot()

            for vehicle in route_root.findall("vehicle"):

                vehicle_id = vehicle.get("id")
                depart = vehicle.get("depart")

                if vehicle_id is None or depart is None:
                    continue

                try:
                    self.scheduled_departures[vehicle_id] = float(
                        depart
                    )
                except ValueError:
                    continue

        # Cumulative departure tracking for this episode.
        self.departure_delays = []
        self.departed_vehicle_ids = set()

        # Apply initial signal state.
        self.conn.trafficlight.setRedYellowGreenState(
            "Galaa",
            self.patterns[0]
        )

        # Subscribe to normal detector lanes.
        for groups in self.detectors.values():

            for lane in set.union(*groups):

                self.conn.lane.subscribe(
                    lane,
                    (tc.LAST_STEP_VEHICLE_HALTING_NUMBER,)
                )

        # Subscribe to Bridge pocket lanes separately.
        for lane in self.bridge_pocket_lanes:

            self.conn.lane.subscribe(
                lane,
                (tc.LAST_STEP_VEHICLE_HALTING_NUMBER,)
            )

        return self.observe()

    def observe(self):

        readings = (
            self.conn.lane.getAllSubscriptionResults() or {}
        )

        observations = {}

        for agent, groups in self.detectors.items():

            # Calculate normal detector queues.
            queues = [
                sum(
                    readings.get(lane, {}).get(
                        tc.LAST_STEP_VEHICLE_HALTING_NUMBER,
                        0
                    )
                    for lane in group
                )
                for group in groups
            ]

            # Special filtering for Bridge pocket lanes.
            if agent == "bridge":

                for lane in self.bridge_pocket_lanes:

                    vehicle_ids = (
                        self.conn.lane.getLastStepVehicleIDs(lane)
                    )

                    for vehicle_id in vehicle_ids:

                        # Count stopped vehicles only.
                        speed = self.conn.vehicle.getSpeed(
                            vehicle_id
                        )

                        if speed >= 0.1:
                            continue

                        # Get vehicle route.
                        route = self.conn.vehicle.getRoute(
                            vehicle_id
                        )

                        route_index = (
                            self.conn.vehicle.getRouteIndex(
                                vehicle_id
                            )
                        )

                        next_index = route_index + 1

                        # Count only vehicles heading to ring_351.
                        if (
                            next_index < len(route)
                            and route[next_index] == "ring_351"
                        ):
                            queues[1] += 1

            age = (
                self.time - self.green_since[agent]
            )

            observations[agent] = dict(
                queue_0=queues[0],
                queue_1=queues[1],
                phase=self.phase[agent],
                green_seconds=age,
                can_switch=(age >= MIN_GREEN)
            )

        return observations

    def signal_state(self, switching):

        lights = list(self.patterns[0])

        for agent, indices in self.links.items():

            program = (
                self.patterns[1]
                if agent in switching
                else self.patterns[2 * self.phase[agent]]
            )

            for i in indices:
                lights[i] = program[i]

        return "".join(lights)

    def step(self, actions):

        if self.conn is None or self.done:
            raise RuntimeError(
                "Call reset() before starting a new episode."
            )

        if not isinstance(actions, dict):
            raise TypeError("actions must be a dictionary.")

        if (
            actions.keys() != JUNCTIONS.keys()
            or any(a not in (0, 1) for a in actions.values())
        ):
            raise ValueError(
                "Supply one phase (0 or 1) for each of bridge, tahrir, mesaha, degaulle."
            )

        requested_actions = dict(actions)
        switching = set()
        rejections = {}

        for agent in JUNCTIONS:

            if actions[agent] == self.phase[agent]:
                continue

            green_elapsed = self.time - self.green_since[agent]

            if green_elapsed >= MIN_GREEN:
                switching.add(agent)

            else:
                rejections[agent] = {
                    "reason": "minimum_green_not_met",
                    "green_elapsed_seconds": green_elapsed,
                    "minimum_green_seconds": MIN_GREEN,
                    "remaining_seconds": MIN_GREEN - green_elapsed
                }

        # Apply transition state for accepted switches.
        if switching:
            self.conn.trafficlight.setRedYellowGreenState(
                "Galaa",
                self.signal_state(switching)
            )

        # Advance SUMO in internal 0.1-second steps.
        # Capture every vehicle departure and arrival event.
        self.time += INTERVAL

        internal_steps = round(
            INTERVAL / STEP_LENGTH
        )

        departed_vehicles = []
        delayed_departures = []
        arrived_vehicles = []

        for _ in range(internal_steps):

            self.conn.simulationStep()

            # Capture arrivals at every internal simulation step.
            arrived_vehicles.extend(
                self.conn.simulation.getArrivedIDList()
            )

            actual_time = self.conn.simulation.getTime()

            departed_now = (
                self.conn.simulation.getDepartedIDList()
            )

            for vehicle_id in departed_now:

                if vehicle_id in self.departed_vehicle_ids:
                    continue

                self.departed_vehicle_ids.add(vehicle_id)

                scheduled_time = self.scheduled_departures.get(
                    vehicle_id
                )

                if scheduled_time is None:
                    continue

                # SUMO TripInfo records the insertion time at the
                # beginning of the internal simulation step.
                actual_departure_time = max(
                    0.0,
                    actual_time - STEP_LENGTH
                )

                delay = max(
                    0.0,
                    actual_departure_time - scheduled_time
                )

                event = {
                    "vehicle_id": vehicle_id,
                    "scheduled_departure_seconds": round(
                        scheduled_time, 3
                    ),
                    "actual_departure_seconds": round(
                        actual_departure_time, 3
                    ),
                    "delay_seconds": round(delay, 3)
                }

                departed_vehicles.append(event)

                # Only count delays exceeding the 0.1-second
                # simulation resolution as actual insertion delays.
                if delay > DELAY_TOLERANCE + 1e-9:

                    delayed_departures.append(event)
                    self.departure_delays.append(event)

        # Update phases only for accepted switches.
        for agent in switching:
            self.phase[agent] = actions[agent]
            self.green_since[agent] = self.time

        # Apply stable signal state.
        if switching:
            self.conn.trafficlight.setRedYellowGreenState(
                "Galaa",
                self.signal_state(set())
            )

        obs = self.observe()

        reward = {
            agent: -(
                state["queue_0"] + state["queue_1"]
            )
            for agent, state in obs.items()
        }

        remaining = self.conn.simulation.getMinExpectedNumber()
        terminated = remaining == 0
        truncated = self.time >= HORIZON and not terminated
        self.done = terminated or truncated

        executed_actions = dict(self.phase)

        try:
            delayed_vehicles = list(
                self.conn.simulation.getPendingVehicles()
            )
        except Exception:
            delayed_vehicles = []

        info = {
            "time": self.time,
            "remaining": remaining,
            "requested_actions": requested_actions,
            "executed_actions": executed_actions,
            "rejections": rejections,

            # Vehicles waiting to be inserted at this moment.
            "delayed_vehicles": delayed_vehicles,

            # Vehicles that entered during this 3-second step.
            "departed_vehicles": departed_vehicles,

            # Vehicles whose insertion delay exceeded tolerance.
            "delayed_departures": delayed_departures,

            # Vehicles that arrived during this 3-second step.
            "arrived_vehicles": arrived_vehicles,

            # All recorded delayed departures in this episode.
            "departure_delays": list(self.departure_delays)
        }

        return (
            obs,
            reward,
            terminated,
            truncated,
            info
        )
