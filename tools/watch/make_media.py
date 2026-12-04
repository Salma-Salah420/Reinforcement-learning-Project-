"""Record tools/watch/media/galaa_traffic.mp4 and galaa_traffic.gif from SUMO-GUI (normal watch case).
Drives sumo-gui with TraCI, saves a screenshot every simulated second from t=40 to t=280, then stitches the frames with ffmpeg
(10 frames per second, about 24 s). Needs SUMO 1.28.0 (traci/sumolib from SUMO_HOME/tools or pip) and ffmpeg on PATH.
Run make_watch.py first (watch.bat does it automatically)."""
import os, sys, glob, shutil, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
SUMO_HOME = os.environ.get("SUMO_HOME", r"C:\Program Files (x86)\SUMO")
sys.path.append(os.path.join(SUMO_HOME, "tools"))
import traci

OUT, MEDIA = os.path.join(HERE, "out"), os.path.join(HERE, "media")
FRAMES = os.path.join(OUT, "frames")
T0, T1, EVERY = 40, 280, 1
if not os.path.exists(os.path.join(OUT, "watch_normal.sumocfg")):
    subprocess.run([sys.executable, os.path.join(HERE, "make_watch.py")], check=True)
shutil.rmtree(FRAMES, ignore_errors=True); os.makedirs(FRAMES); os.makedirs(MEDIA, exist_ok=True)

traci.start([os.path.join(SUMO_HOME, "bin", "sumo-gui"), "-c", os.path.join(OUT, "watch_normal.sumocfg"),
             "--start", "--quit-on-end", "--delay", "0", "--window-size", "1400,1000"])
k = 0
while traci.simulation.getTime() < T1:
    traci.simulationStep()
    t = traci.simulation.getTime()
    if t >= T0 and int(t) % EVERY == 0:
        traci.gui.screenshot("View #0", os.path.join(FRAMES, f"f{k:04d}.png"), width=1400, height=1000); k += 1
traci.simulationStep()  # the last screenshot is written at the next step
traci.close()
print("frames:", len(glob.glob(os.path.join(FRAMES, "*.png"))))

ff = shutil.which("ffmpeg")
if not ff: sys.exit("ffmpeg not found on PATH: frames are in tools/watch/out/frames")
src = os.path.join(FRAMES, "f%04d.png")
mp4, gif, pal = os.path.join(MEDIA, "galaa_traffic.mp4"), os.path.join(MEDIA, "galaa_traffic.gif"), os.path.join(OUT, "palette.png")
subprocess.run([ff, "-y", "-loglevel", "error", "-framerate", "10", "-i", src, "-vf", "scale=1280:-2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", mp4], check=True)
subprocess.run([ff, "-y", "-loglevel", "error", "-framerate", "10", "-i", src, "-vf", "scale=800:-1:flags=lanczos,palettegen=max_colors=64", pal], check=True)
subprocess.run([ff, "-y", "-loglevel", "error", "-framerate", "10", "-i", src, "-i", pal, "-lavfi", "scale=800:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer", gif], check=True)
for f in (mp4, gif): print(os.path.relpath(f, HERE), round(os.path.getsize(f) / 1e6, 2), "MB")
