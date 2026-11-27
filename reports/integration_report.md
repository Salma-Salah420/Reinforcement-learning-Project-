# Linking illustrated traffic to the road graph

The renderer uses each vehicle's lane ID and fraction of lane travelled to sample the matching illustration polyline. Split surface links share the geographic junction used by the north U-turn. Tunnel trips retain their vehicle ID and position through the hidden underground section. tests/illustrated.cjs checks every generated route against the geographic and illustrated representations.
