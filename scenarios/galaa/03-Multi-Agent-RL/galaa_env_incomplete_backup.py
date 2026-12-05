def step(self, actions):

        if self.conn is None or self.done:
            raise RuntimeError(
                "Call reset() before starting a new episode."
            )

        if not isinstance(actions, dict):
            raise TypeError(
                "actions must be a dictionary."
            )

        if set(actions.keys()) != set(JUNCTIONS.keys()):
            raise ValueError(
                "Supply one phase (0 or 1) for each agent."
            )

        if any(
            action not in (0, 1)
            for action in actions.values()
        ):
            raise ValueError(
                "Each action must be either 0 or 1."
            )

        switching = set()

        for agent in JUNCTIONS:

            age = self.time - self.green_since[agent]
            requested_phase = actions[agent]

            # Force a phase change at the selected maximum green.
            if age >= self.max_green:
                switching.add(agent)

            # Otherwise, respect minimum green.
            elif (
                requested_phase != self.phase[agent]
                and age >= MIN_GREEN
            ):
                switching.add(agent)

        # Apply transition state.
        if switching:

            self.conn.trafficlight.setRedYellowGreenState(
                "Galaa",
                self.signal_state(switching)
            )

        # Advance SUMO simulation.
        self.time += INTERVAL

        self.conn.simulationStep(float(self.time))

        # Update agent phases.
        for agent in switching:

            self.phase[agent] = 1 - self.phase[agent]
            self.green_since[agent] = self.time

        # Apply stable signal state.
        if switching:

            self.conn.trafficlight.setRedYellowGreenState(
                "Galaa",
                self.signal_state(set())
            )

        obs = self.observe()

        # Calculate rewards.
        reward = {
            agent: -(
                state["queue_0"] + state["queue_1"]
            )
            for agent, state in obs.items()
        }

        # Episode status.
        remaining = (
            self.conn.simulation.getMinExpectedNumber()
        )

        terminated = remaining == 0

        truncated = (
            self.time >= HORIZON
            and not terminated
        )

        self.done = terminated or truncated

        info = {
            "time": self.time,
            "remaining": remaining
        }

        return obs, reward, terminated, truncated, info