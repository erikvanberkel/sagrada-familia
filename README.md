# Building the Sagrada Família, 1882 to today

A 3D simulation, in the browser, of how the Basílica de la Sagrada Família in Barcelona was built: from the first stone in 1882, through Gaudí's 43 years as architect, the Civil War and the long 20th century, to the cross placed on the tower of Jesus Christ in 2026. It then carries on into the forecast for the Glory façade in the 2030s.

You can also step inside and walk through the church as it stands in 2026.

## Running it

There is no build step and nothing to install. Open `index.html` in a browser with WebGL.

Everything is local: three.js is vendored, and all geometry and textures are generated in code, so it works offline and straight from the file system.

## What you can do

**Timeline**

- Press **Play** to watch the building rise. Playback lingers on the major events and shows a short story card for each.
- Drag the slider, or click a tick, to jump to any year. Years after today are marked as a forecast.
- Hover any part of the building for its name and a line about it.
- The side panel shows the current height, towers completed out of 18, and what is under construction at that moment.

| Input | Action |
| --- | --- |
| Space | Play or pause |
| ← / → | Step one year back or forward |
| Drag | Orbit |
| Scroll | Zoom |
| Right-drag | Pan |
| Speed buttons | Slow, Normal, Fast, Skim |
| Auto camera | Let the camera circle and follow the building as it grows |

**Walk inside**

The **Walk inside** button opens a separate first-person scene of the interior.

| Input | Action |
| --- | --- |
| W A S D or arrow keys | Walk |
| Shift | Hurry |
| Mouse | Look around (click first to capture the mouse) |
| Scroll | Zoom |
| 1 / 2 | Morning sun / afternoon sun |
| L | Toggle light shafts |
| Esc | Free the mouse |

On touch screens an on-screen stick replaces the keyboard. **Back to the timeline** returns to the model.

## How accurate is it

The dates are real; the detail is stylised.

- Construction dates up to today follow the documented history of the building, rounded to what a model this coarse can show. Entries flagged `approx` in the schedule are estimates.
- Dates after today are the Construction Board's forecasts and are shown as a projection, not as fact.
- Heights and plan dimensions follow the real building. The interior uses Gaudí's 7.5 m module, and the four kinds of column have their real diameters.
- Surface detail, sculpture and glass are suggestions of the real thing. The stained glass is in the spirit of Joan Vila-Grau's windows, not a copy of them.

## Project layout

| File | Contents |
| --- | --- |
| `index.html` | Page structure and all styling |
| `js/timeline.js` | The data: architects' eras, milestones, the build schedule for each part, part descriptions, cranes |
| `js/model.js` | Procedural geometry for the exterior, one part per schedule entry |
| `js/interior.js` | The walkable 2026 interior, a separate scene |
| `js/app.js` | Scene setup, playback, camera and interface |
| `vendor/three.min.js` | three.js r159 (MIT) |

The scripts are plain `<script>` tags sharing one global, `SF`, and load in the order above.

### Changing the history

The timeline is data, so most edits happen in `js/timeline.js`:

- `SF.schedule` gives each part a list of `[year, progress]` keyframes, with progress running from 0 (not started) to 1 (complete) and interpolated linearly in between.
- `SF.milestones` holds the story cards. `hold: true` makes playback pause on that event.
- `SF.TODAY` is where history ends and the forecast begins.

Years are decimal, so `2026.14` is 20 February 2026.

Coordinates are in metres, with the crossing at the origin: the apse points to −Z, the Glory façade to +Z, the Nativity façade to +X and the Passion façade to −X.
