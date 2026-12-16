# Demo venue renders

`pip install bpy` (Blender as a Python module), then:

```bash
python3 scenes.py lobby preview   # quick low-res check
python3 scenes.py lobby           # final 1600x900 render + lobby.json
python3 collect.py                # copies renders to public/demo/scenes and writes src/lib/sceneMeta.json
```

Each scene exports, from the same camera, the exact 2D corners of every screen (`screen()`), touch-point anchors (`anchor()`) and clickable regions (`region()`), so the web “screen slots” and touch points line up with the render.
Use the same idea with your own .blend files: keep screens as plain planes and export their corners with `world_to_camera_view`.
