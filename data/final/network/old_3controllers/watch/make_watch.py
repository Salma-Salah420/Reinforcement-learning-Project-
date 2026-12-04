"""Generate tools/watch/out/ for a visual check of data/final/network/galaa.net.xml in SUMO-GUI.
Writes random traffic (600 and 1800 cars in 900 s, fixed seeds), a coloured copy of heroes.rou.xml and two .sumocfg files.
The network and heroes.rou.xml in data/final/network are read only. out/ is git-ignored.
This traffic is for looking at the network only; the experiment demand belongs to member 3 (data/final/scenarios)."""
import os, re, sys, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
NETDIR = os.path.normpath(os.path.join(HERE, "..", "..", "data", "final", "network"))
OUT = os.path.join(HERE, "out")
SUMO_HOME = os.environ.get("SUMO_HOME", r"C:\Program Files (x86)\SUMO")
RT = os.path.join(SUMO_HOME, "tools", "randomTrips.py")
os.makedirs(OUT, exist_ok=True)

for n, period, seed in ((600, "1.5", "1"), (1800, "0.5", "2")):
    trips = os.path.join(OUT, f"t{n}.trips.xml")
    subprocess.run([sys.executable, RT, "-n", os.path.join(NETDIR, "galaa.net.xml"), "-o", trips, "-r", os.path.join(OUT, f"traffic_{n}.rou.xml"),
                    "-e", "900", "-p", period, "--fringe-factor", "max", "--validate", "--seed", seed, "--prefix", "car"],
                   check=True, stdout=subprocess.DEVNULL)
    for f in (trips, os.path.join(OUT, f"traffic_{n}.rou.alt.xml")):
        if os.path.exists(f): os.remove(f)

heroes = open(os.path.join(NETDIR, "heroes.rou.xml"), encoding="utf-8").read()
heroes = heroes.replace('<vType id="hero_car" vClass="passenger"/>', '<vType id="hero_car" vClass="passenger" length="5.5" width="2.3"/>')
heroes = re.sub(r'id="galal" type="hero_car" depart="[^"]*"', 'id="galal" type="hero_car" depart="60" color="255,0,0"', heroes)
heroes = re.sub(r'id="samiha" type="hero_car" depart="[^"]*"', 'id="samiha" type="hero_car" depart="60" color="0,110,255"', heroes)
open(os.path.join(OUT, "heroes_watch.rou.xml"), "w", encoding="utf-8").write(heroes)

for n in (600, 1800):
    open(os.path.join(OUT, f"watch_{n}.sumocfg"), "w", encoding="utf-8").write(f"""<configuration>
    <input>
        <net-file value="../../../data/final/network/galaa.net.xml"/>
        <route-files value="../types_watch.rou.xml,traffic_{n}.rou.xml,heroes_watch.rou.xml"/>
        <gui-settings-file value="../view.xml"/>
    </input>
    <time><begin value="0"/><end value="1500"/></time>
    <processing><time-to-teleport value="120"/></processing>
    <report><no-step-log value="true"/><duration-log.statistics value="true"/></report>
</configuration>
""")
print("written:", OUT)
