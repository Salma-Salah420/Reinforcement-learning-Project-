class RingRelief:
    """Optional Heavy intervention. Clear the circle before waiting traffic blocks its own exits."""

    # Mesaha's phase 1 holds the entry so the unsignalled ring keeps priority.
    # At De Gaulle, unlike the other three agents, phase 0 serves the circle.
    RING_PHASE = {"bridge": 1, "tahrir": 1, "mesaha": 1, "degaulle": 0}
    START = 7
    RELEASE = 2

    def __init__(self):
        self.active = False
        self.count = 0

    def apply(self, observations, requested, masks):
        waiting = sum(observations[k][f"queue_{phase}"] for k, phase in self.RING_PHASE.items())
        self.active = waiting > self.RELEASE if self.active else waiting >= self.START
        actions = requested.copy()
        if self.active:
            for agent, phase in self.RING_PHASE.items():
                if masks[agent][phase]:
                    actions[agent] = phase
        self.count += sum(actions[k] != requested[k] for k in requested)
        return actions, dict(active=self.active, waiting=waiting, overrides=self.count,
                             start=self.START, release=self.RELEASE)
