# Real 3D models

Drop a `.glb` here and register it in `index.json`, keyed by profile id:

```json
{ "suzuki-jimny-15-5mt-4wd": { "file": "jimny.glb", "flip": false, "credit": "Author, CC-BY 4.0, source URL" } }
```

- The model is auto-scaled to the profile's real length and set on the ground.
- Its longest horizontal axis is treated as the car's length. Set `"flip": true` if the nose points the wrong way.
- Nodes named like wheel/tire/tyre/rim are hidden; the simulator draws its own spinning wheels.
