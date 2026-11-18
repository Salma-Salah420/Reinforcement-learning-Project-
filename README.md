# Reinforcement-learning-Project-

## Galaa Square interactive demo

The `demo` branch includes the Galaa Square traffic digital twin in [demo/](demo/).

### Run on Windows

1. Install **Node.js 24 LTS** from [nodejs.org](https://nodejs.org/).
2. Download this branch using **Code → Download ZIP**, then extract the ZIP to a folder. You can also clone the branch with the command below.
3. Double-click **[start.bat](start.bat)** in the repository root. The launcher opens the demo at **http://127.0.0.1:4173/**.
4. Keep the server window open while using the demo. Close it or press **Ctrl+C** to stop.

The compiled application and its models, maps, textures and fonts are included. Running this build needs no npm installation or external service account. Opening `demo/dist/index.html` directly is unsupported because assets require the local HTTP server.

```sh
git clone --branch demo --single-branch https://github.com/Salma-Salah420/Reinforcement-learning-Project-.git
```

### Development

```sh
cd demo
npm ci
npm run dev
```

On Windows, `start.bat --dev` also starts development mode after installing dependencies. To rebuild the packaged application, run `npm run build` inside `demo` and commit the updated `demo/dist` directory.

Other operating systems can run the included build with `node demo/scripts/serve-dist.mjs` and open http://127.0.0.1:4173/.

The dashboard runs a deterministic local traffic simulation. Its reinforcement-learning panels are illustrative. See the [project README](demo/README.md), [geometry audit](demo/GEOMETRY_AUDIT.md), [verification results](demo/VISUAL_QA.md), and [vehicle credits](demo/public/models/CREDITS.md).
