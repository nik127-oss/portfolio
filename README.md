# Portfolio

My website: https://nik127-oss.github.io/portfolio/

Plain HTML, CSS and JavaScript. There is no build step and no library, so a change to a file is a change to the site.

| To change | Edit |
|---|---|
| Any text, link or number | `index.html` |
| Colours, spacing, type | `css/site.css` |
| The resume | replace `resume.pdf` |
| The photo | replace `img/portrait.jpg` (960 by 1200 pixels) |
| Where the camera and the light are in a picture | `js/poses.js` |
| What a picture shows | `js/scenes.js` |

## The pictures

Every picture exists twice. `img/` holds still images, so the page is complete without JavaScript. Where the computer can draw it, a small WebGL 2 renderer (`js/lamp.js`) draws the same picture live over the still one, and the light follows the pointer.

`tex/` holds what the renderer draws from: the layers of the UART layout, traced from its Innovus pictures (`chip-a`, `chip-b`, `chip-c`), and the copper, printing and holes of the PCB, from its Gerber files (`board`). The other pictures are illustrations and say so on the page.

To look at the site before publishing, run `python3 -m http.server` in this folder and open http://localhost:8000.

Font: [Mona Sans](https://github.com/github/mona-sans), SIL Open Font License (in `fonts/`).
