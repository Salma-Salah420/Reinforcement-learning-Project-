"""Generate tools/watch/out/ for a visual check of data/final/network/galaa.net.xml in SUMO-GUI.
Uses the demand in scenarios/galaa/03-Multi-Agent-RL/Traffic.rou.xml with the cars recoloured grey, plus Galal (red) and
Samiha (blue). watch_normal runs that demand as is; watch_heavy raises it by half. Source files are read only; out/ is git-ignored."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)

def read(*p): return open(os.path.join(ROOT, *p), encoding="utf-8").read()
def write(name, text): open(os.path.join(OUT, name), "w", encoding="utf-8").write(text)

traffic = read("scenarios", "galaa", "03-Multi-Agent-RL", "Traffic.rou.xml")
write("traffic_watch.rou.xml", re.sub(r' color="[^"]*"', ' color="200,200,200"', traffic))

heroes = read("data", "final", "network", "heroes.rou.xml")
heroes = heroes.replace('length="4.5" width="1.8"', 'length="5.5" width="2.3"')
heroes = re.sub(r' color="[0-9.,]+"', '', heroes)  # the vType colour would hide the hero colours below
heroes = re.sub(r'id="galal" type="hero_car" depart="[^"]*"', 'id="galal" type="hero_car" depart="60" color="255,0,0"', heroes)
heroes = re.sub(r'id="samiha" type="hero_car" depart="[^"]*"', 'id="samiha" type="hero_car" depart="60" color="0,110,255"', heroes)
write("heroes_watch.rou.xml", heroes)

# heavy needs teleporting: without it the ring locks up under the extra demand
for name, scale, teleport in (("normal", 1, -1), ("heavy", 1.5, 120)):
    write(f"watch_{name}.sumocfg", f"""<configuration>
    <input>
        <net-file value="../../../data/final/network/galaa.net.xml"/>
        <route-files value="traffic_watch.rou.xml,heroes_watch.rou.xml"/>
        <gui-settings-file value="../view.xml"/>
    </input>
    <time><step-length value="0.1"/><begin value="0"/><end value="3600"/></time>
    <processing><scale value="{scale}"/><time-to-teleport value="{teleport}"/><lanechange.duration value="3"/></processing>
    <report><no-step-log value="true"/><duration-log.statistics value="true"/></report>
</configuration>
""")
print("written:", OUT)
