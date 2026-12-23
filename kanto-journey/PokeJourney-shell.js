/* PokeJourney • interface de jornada. Regras e saves permanecem no motor. */
(function (G) {
'use strict';
/* lucide-static 1.96.0
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
const pjGlyphs = {
 "journey": "<path d=\"M10 9H4L2 7l2-2h6\" /><path d=\"M14 5h6l2 2-2 2h-6\" /><path d=\"M10 22V4a2 2 0 1 1 4 0v18\" /><path d=\"M8 22h8\" />",
 "team": "<path d=\"M18 21a8 8 0 0 0-16 0\" /><circle cx=\"10\" cy=\"8\" r=\"5\" /><path d=\"M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3\" />",
 "map": "<path d=\"M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z\" /><path d=\"M15 5.764v15\" /><path d=\"M9 3.236v15\" />",
 "dex": "<path d=\"M12 5v16\" /><path d=\"M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z\" />",
 "bag": "<path d=\"M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z\" /><path d=\"M8 10h8\" /><path d=\"M8 18h8\" /><path d=\"M8 22v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6\" /><path d=\"M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2\" />",
 "coin": "<path d=\"M13.744 17.736a6 6 0 1 1-7.48-7.48\" /><path d=\"M15 6h1v4\" /><path d=\"m6.134 14.768.866-.5 2 3.464\" /><circle cx=\"16\" cy=\"8\" r=\"6\" />",
 "settings": "<path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\" /><circle cx=\"12\" cy=\"12\" r=\"3\" />",
 "pc": "<rect width=\"20\" height=\"14\" x=\"2\" y=\"3\" rx=\"2\" /><line x1=\"8\" x2=\"16\" y1=\"21\" y2=\"21\" /><line x1=\"12\" x2=\"12\" y1=\"17\" y2=\"21\" />",
 "shop": "<path d=\"M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5\" /><path d=\"M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244\" /><path d=\"M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05\" />",
 "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\" /><path d=\"M12 2v2\" /><path d=\"M12 20v2\" /><path d=\"m4.93 4.93 1.41 1.41\" /><path d=\"m17.66 17.66 1.41 1.41\" /><path d=\"M2 12h2\" /><path d=\"M20 12h2\" /><path d=\"m6.34 17.66-1.41 1.41\" /><path d=\"m19.07 4.93-1.41 1.41\" />",
 "moon": "<path d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\" />",
 "close": "<path d=\"M18 6 6 18\" /><path d=\"m6 6 12 12\" />",
 "back": "<path d=\"m15 18-6-6 6-6\" />",
 "next": "<path d=\"m9 18 6-6-6-6\" />",
 "play": "<path d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\" />",
 "pause": "<rect x=\"14\" y=\"3\" width=\"5\" height=\"18\" rx=\"1\" /><rect x=\"5\" y=\"3\" width=\"5\" height=\"18\" rx=\"1\" />",
 "auto": "<path d=\"m2 9 3-3 3 3\" /><path d=\"M13 18H7a2 2 0 0 1-2-2V6\" /><path d=\"m22 15-3 3-3-3\" /><path d=\"M11 6h6a2 2 0 0 1 2 2v10\" />",
 "heal": "<path d=\"M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5\" /><path d=\"M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27\" />",
 "star": "<path d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z\" />",
 "badge": "<path d=\"m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526\" /><circle cx=\"12\" cy=\"8\" r=\"6\" />",
 "pin": "<path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\" /><circle cx=\"12\" cy=\"10\" r=\"3\" />",
 "trainer": "<circle cx=\"12\" cy=\"8\" r=\"5\" /><path d=\"M20 21a8 8 0 0 0-16 0\" />",
 "wild": "<path d=\"M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20\" /><path d=\"M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13\" />",
 "gift": "<path d=\"M12 7v14\" /><path d=\"M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8\" /><path d=\"M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5\" /><rect x=\"3\" y=\"7\" width=\"18\" height=\"4\" rx=\"1\" />",
 "boss": "<path d=\"M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z\" /><path d=\"M5 21h14\" />",
 "speed": "<path d=\"m12 14 4-4\" /><path d=\"M3.34 19a10 10 0 1 1 17.32 0\" />",
 "check": "<path d=\"M20 6 9 17l-5-5\" />",
 "lock": "<circle cx=\"12\" cy=\"16\" r=\"1\" /><rect x=\"3\" y=\"10\" width=\"18\" height=\"12\" rx=\"2\" /><path d=\"M7 10V7a5 5 0 0 1 10 0v3\" />",
 "power": "<path d=\"M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z\" />",
 "swap": "<path d=\"m16 3 4 4-4 4\" /><path d=\"M20 7H4\" /><path d=\"m8 21-4-4 4-4\" /><path d=\"M4 17h16\" />",
 "info": "<circle cx=\"12\" cy=\"12\" r=\"10\" /><path d=\"M12 16v-4\" /><path d=\"M12 8h.01\" />",
 "search": "<path d=\"m21 21-4.34-4.34\" /><circle cx=\"11\" cy=\"11\" r=\"8\" />",
 "candy": "<path d=\"M10 7v10.9\" /><path d=\"M14 6.1V17\" /><path d=\"M16 7V3a1 1 0 0 1 1.707-.707 2.5 2.5 0 0 0 2.152.717 1 1 0 0 1 1.131 1.131 2.5 2.5 0 0 0 .717 2.152A1 1 0 0 1 21 8h-4\" /><path d=\"M16.536 7.465a5 5 0 0 0-7.072 0l-2 2a5 5 0 0 0 0 7.07 5 5 0 0 0 7.072 0l2-2a5 5 0 0 0 0-7.07\" /><path d=\"M8 17v4a1 1 0 0 1-1.707.707 2.5 2.5 0 0 0-2.152-.717 1 1 0 0 1-1.131-1.131 2.5 2.5 0 0 0-.717-2.152A1 1 0 0 1 3 16h4\" />",
 "stone": "<path d=\"M10.5 3 8 9l4 13 4-13-2.5-6\" /><path d=\"M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3z\" /><path d=\"M2 9h20\" />",
 "ball": "<circle cx=\"12\" cy=\"12\" r=\"1\" /><circle cx=\"12\" cy=\"12\" r=\"10\" />",
 "link": "<path d=\"m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13\" /><path d=\"m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11\" /><path d=\"m9 15 6-6\" />",
 "potion": "<path d=\"M10 2v6.292a7 7 0 1 0 4 0V2\" /><path d=\"M5 15h14\" /><path d=\"M8.5 2h7\" />",
 "help": "<circle cx=\"12\" cy=\"12\" r=\"10\" /><path d=\"M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5\" /><path d=\"M12 17h.01\" />",
 "heart": "<path d=\"M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5\" />",
 "shield": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" />",
 "fire": "<path d=\"M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4\" />",
 "water": "<path d=\"M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7\" />",
 "grass": "<path d=\"M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20\" /><path d=\"M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13\" />",
 "sound": "<path d=\"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z\" /><path d=\"M16 9a5 5 0 0 1 0 6\" /><path d=\"M19.364 18.364a9 9 0 0 0 0-12.728\" />",
 "mute": "<path d=\"M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z\" /><path d=\"m16.5 14.5 5-5\" /><path d=\"m16.5 9.5 5 5\" />",
 "backup": "<path d=\"M12 15V3\" /><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" /><path d=\"m7 10 5 5 5-5\" />",
 "upload": "<path d=\"M12 3v12\" /><path d=\"m17 8-5-5-5 5\" /><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" />",
 "save": "<path d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z\" /><path d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7\" /><path d=\"M7 3v4a1 1 0 0 0 1 1h7\" />",
 "phone": "<rect x=\"6\" y=\"2\" width=\"12\" height=\"20\" rx=\"2\" ry=\"2\" /><path d=\"M12 18h.01\" />",
 "offline": "<path d=\"M12 20h.01\" /><path d=\"M8.5 16.429a5 5 0 0 1 7 0\" /><path d=\"M5 12.859a10 10 0 0 1 5.17-2.69\" /><path d=\"M19 12.859a10 10 0 0 0-2.007-1.523\" /><path d=\"M2 8.82a15 15 0 0 1 4.177-2.643\" /><path d=\"M22 8.82a15 15 0 0 0-11.288-3.764\" /><path d=\"m2 2 20 20\" />",
 "online": "<path d=\"M12 20h.01\" /><path d=\"M2 8.82a15 15 0 0 1 20 0\" /><path d=\"M5 12.859a10 10 0 0 1 14 0\" /><path d=\"M8.5 16.429a5 5 0 0 1 7 0\" />",
 "down": "<path d=\"m6 9 6 6 6-6\" />",
 "up": "<path d=\"m18 15-6-6-6 6\" />",
 "arrow": "<path d=\"M5 12h14\" /><path d=\"m12 5 7 7-7 7\" />",
 "book": "<path d=\"M12 5v16\" /><path d=\"M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z\" />",
 "trophy": "<path d=\"M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2\" /><path d=\"M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2\" /><path d=\"M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3\" /><path d=\"M4 22h16\" /><path d=\"M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z\" /><path d=\"M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3\" />",
 "swords": "<path d=\"m13 19 6-6\" /><path d=\"M14.5 17.5 3.586 6.586A2 2 0 0 1 3 5.172V3h2.172a2 2 0 0 1 1.414.586L17.5 14.5\" /><path d=\"m14.828 6.172 2.586-2.586A2 2 0 0 1 18.828 3H21v2.172a2 2 0 0 1-.586 1.414l-2.586 2.586\" /><path d=\"m16 16 4 4\" /><path d=\"m19 21 2-2\" /><path d=\"m5 14 4 4\" /><path d=\"m5 21-2-2\" /><path d=\"M7.5 16.5 4 20\" />",
 "reset": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\" /><path d=\"M3 3v5h5\" />",
 "plus": "<path d=\"M5 12h14\" /><path d=\"M12 5v14\" />",
 "minus": "<path d=\"M5 12h14\" />",
 "target": "<circle cx=\"12\" cy=\"12\" r=\"10\" /><circle cx=\"12\" cy=\"12\" r=\"6\" /><circle cx=\"12\" cy=\"12\" r=\"2\" />",
 "flag": "<path d=\"M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528\" />",
 "eye": "<path d=\"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0\" /><circle cx=\"12\" cy=\"12\" r=\"3\" />",
 "menu": "<path d=\"M4 5h16\" /><path d=\"M4 12h16\" /><path d=\"M4 19h16\" />",
 "logo": "<circle cx=\"12\" cy=\"12\" r=\"10\" /><path d=\"m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z\" />",
 "sort": "<path d=\"m21 16-4 4-4-4\" /><path d=\"M17 20V4\" /><path d=\"m3 8 4-4 4 4\" /><path d=\"M7 4v16\" />"
};
function pjIcon(name){
 const drawing=pjGlyphs[name];
 return drawing?`<svg class="pj-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg>`:'';
}
const nav=[['journey','Jornada'],['team','Equipe'],['map','Mapa'],['dex','Pokédex'],['bag','Mochila']];
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
let preference='vanilla',theme='dark';
try{theme=localStorage.getItem('pokejourney-theme')==='light'?'light':'dark'}catch{}
const syncTheme=()=>{document.documentElement.dataset.pokeTheme=theme};syncTheme();
function mode(value){/* Modos adiados; preservados somente para leitura de saves legados. */}
function setTheme(value){if(!['light','dark'].includes(value))return;theme=value;try{localStorage.setItem('pokejourney-theme',value)}catch{}syncTheme()}
function chooseSeed(seed,step,lane){let x=(seed+step*2654435761+lane*1013904223)>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;return x>>>0}
function ensureJourney(g){const j=g.s.journey;if(!j)return null;if(!Number.isInteger(j.routeSeed))j.routeSeed=g.s.rng;j.routeMode='vanilla';if(!j.routeChoices||typeof j.routeChoices!=='object')j.routeChoices={};return j}
function eventKind(e){if(!e)return 'boss';if(/fósseis do monte lua/i.test(e.name||''))return 'gift';return e.trainer?'trainer':'wild'}
// Estimate new base-form entries per step, conditional on winning wild encounters.
// This is read-only advice. Never consume the save's RNG or include trainer teams.
function collectionRoutes(state){
 const caught=new Set(state.caught);
 const members=new Set([...state.party,...state.pc].map(p=>p.id));
 const needEevee=caught.has(133)&&!members.has(133)&&[134,135,136].some(id=>!caught.has(id));
 const options=[];
 for(let index=0;index<state.unlocked;index++){
  const steps=Kanto.journey(index), chances=new Map();
  let gift;
  for(const step of steps){
   const kind=eventKind(step);
   if(kind==='gift'){
    if(!caught.has(138))gift=138;
    else if(!caught.has(140))gift=140;
   }else if(kind==='wild'&&step.pool){
    for(const id of step.pool){
     if(Kanto.root(id)!==id)continue;
     if(caught.has(id)&&!(needEevee&&id===133))continue;
     const chance=.5/step.pool.length;
     chances.set(id,1-(1-(chances.get(id)||0))*(1-chance));
    }
   }
  }
  if(!chances.size&&!gift)continue;
  const ids=[...chances.keys()];
  const score=[...chances.values()].reduce((a,b)=>a+b,0)/steps.length;
  options.push({index,steps:steps.length,ids,gift,repeatEevee:needEevee&&ids.includes(133),score});
 }
 return options.sort((a,b)=>Number(!!b.gift)-Number(!!a.gift)||b.score-a.score||a.index-b.index);
}
// Optional after a voluntary return. Never infer an encounter from "seen":
// it can also reflect a trainer's team. Only suggest routes open for training.
function familyAdvice(state,encounter){
 if(!DEX[encounter])return null;
 const basic=Kanto.root(encounter);
 if(basic===encounter||state.caught.includes(basic))return null;
 if([...state.party,...state.pc].some(p=>Kanto.root(p.id)===basic))return null;
 const route=collectionRoutes(state).find(r=>r.ids.includes(basic));
 const first=sources(basic).routes[0]?.index;
 if(first===undefined)return null;
 return {encounter,basic,first,training:route?.index};
}
// Only pool entries actually visited by Game.next are wild encounters.
function sources(id){
 const routes=[];
 CAMPAIGN.forEach((c,index)=>{
  const areas=c.segments.filter(segment=>eventKind(segment)==='wild'&&segment.pool?.includes(id));
  if(areas.length)routes.push({index,areas:areas.map(segment=>segment.name)});
 });
 const prior=Object.entries(EVOLUTIONS).find(([,evo])=>[].concat(evo[1]).includes(id));
 let evolution=null;
 if(prior){
  const [from,[requirement]]=prior;
  const method=requirement==='branch'?{134:'water',135:'thunder',136:'fire'}[id]:requirement;
  evolution={from:Number(from),method};
 }
 const gift={138:1,140:1,131:6}[id];
 return {routes,evolution,gift,starter:[1,4,7].includes(id),legend:CAMPAIGN.findIndex(c=>c.legend===id)};
}
function options(g,pos){const j=ensureJourney(g);if(!j)return [];const entry=Kanto.journey(j.index)[pos];if(!entry)return [];return [{kind:eventKind(entry),index:0,label:entry.name,original:entry}]}
function activateNext(g){
 if(g.s.phase!=='ready'||g.healthy()<0)return false;
 const j=ensureJourney(g),entry=Kanto.journey(j.index)[j.pos];
 if(!entry)return false;
 if(eventKind(entry)!=='gift')return false;
 // O fóssil do Monte Lua é um presente garantido, sem minijogo/captura.
 const fossil=g.s.caught.includes(138)&&!g.s.caught.includes(140)?140:138;
 const {duplicate}=g.addCapture(fossil,entry.level);
 j.pos++;
 if(!duplicate)g.msg('Fóssil do Monte Lua: '+(fossil===140?'Kabuto':'Omanyte')+' foi registrado.');
 g.touch();
 return true;
}
function setupJourney(g){const j=ensureJourney(g);if(j){j.routeMode='vanilla';j.routeSeed=g.s.rng;j.routeChoices={}}return j}
function navHtml(tab){
 return nav.map(([id,label])=>`<button type="button" data-action="tab:${id}" class="pj-tab${tab===id?' active':''}" ${tab===id?'aria-current="page"':''}>
   ${pjIcon(id)}<span>${label}</span>
 </button>`).join('');
}
const BUILD_VERSION='1.4.4';
function header(g,tab,number){
 const services=['city','boss'].includes(g.s.phase);
 const badges=g.s.badges.length;
 return `<header class="pj-header">
 <button class="pj-logo" type="button" data-action="tab:journey" aria-label="Ir para a jornada"><span class="pokeball" aria-hidden="true"></span></button>
 <nav class="pj-tabs" aria-label="Menu principal">${navHtml(tab)}</nav>
 <span class="pj-build-version" title="Versão em execução">v${BUILD_VERSION}</span>
 <div class="pj-head-right">
  ${services?`<button type="button" class="pj-service-btn" data-action="pc" aria-label="PC">${pjIcon('pc')}<span>PC</span></button>
  <button type="button" class="pj-service-btn" data-action="shop" aria-label="Loja">${pjIcon('shop')}<span>Loja</span></button>`:''}
  <span class="pj-money" title="Pokédólares">${pjIcon('coin')}<b>₽ ${number(g.s.money)}</b></span>
  <button class="pj-profile" type="button" data-action="trainerCard" aria-label="Perfil do treinador, ${badges} ${badges===1?'insígnia':'insígnias'}">
   <span class="pj-avatar" aria-hidden="true"></span>
   <span class="pj-player"><b>Treinador</b><small>${badges} ${badges===1?'insígnia':'insígnias'}</small></span>
  </button>
  <button type="button" class="pj-icon-btn" data-action="settings" aria-label="Opções">${pjIcon('settings')}</button>
  <button type="button" class="pj-toggle-theme" data-action="theme:${theme==='dark'?'light':'dark'}" aria-label="Ativar tema ${theme==='dark'?'claro':'escuro'}">${pjIcon(theme==='dark'?'sun':'moon')}</button>
 </div>
 </header>`;
}
function sidebar(g,sprite,hpbar,stats){
 const {phase,party,caught,badges,battle,unlocked}=g.s;
 const list=party.map((p,i)=>{
  const max=stats(p)[0], life=Math.ceil(p.hp), pct=clamp(p.hp/max*100,0,100);
  const active=phase==='battle'&&battle?.active===i;
  const name=e(Kanto.cap(DEX[p.id].name));
  const action=phase==='battle'?'swap:'+i:'profile:'+p.uid;
  const label=phase==='battle'?(active?'Em campo':'Trocar para'):'Ver ficha de';
  return `<button type="button" class="pj-party-member${active?' active':''}" data-action="${action}" aria-label="${label} ${name}, nível ${p.level}, ${life} de ${max} HP">
   <span class="pj-party-sprite">${sprite(p.id)}</span>
   <span class="pj-party-details">
    <span class="pj-party-name">${name}<small>Nv. ${p.level}</small></span>
    <span class="pj-party-life"><i style="width:${pct}%"></i></span>
    <span class="pj-party-hp">HP ${life}/${max}</span>
   </span>
  </button>`;
 }).join('');
 const empty=Array.from({length:6-party.length},(_,i)=>`<span class="pj-party-empty" aria-hidden="true">${pjIcon('plus')}Vaga ${party.length+i+1}</span>`).join('');
 return `<aside class="pj-left" aria-label="Resumo da equipe">
  <section class="pj-frame pj-team">
   <div class="pj-frame-title"><span>${pjIcon('team')} Equipe</span><small>${party.length} / 6</small></div>
   <div class="pj-members">${list}${empty}</div>
  </section>
  <section class="pj-frame pj-collection" aria-label="Progresso de Kanto">
   <div class="pj-frame-title"><span>${pjIcon('dex')} Pokédex</span><small>${caught.length} / 151</small></div>
   <div class="pj-progress"><i style="width:${100*caught.length/151}%"></i></div>
   <p>${pjIcon('badge')} ${badges.length} / 8 insígnias</p>
   <p>${pjIcon('flag')} ${unlocked} / ${CAMPAIGN.length} jornadas</p>
  </section>
 </aside>`;
}
function landscape(seed,kind='map'){
 const w=1200,h=330;let trees='',bushes='';for(let i=0;i<47;i++){const x=(i*137+seed*19)%1220-20,y=(i*73+seed*7)%390-50,r=24+(i%5)*8;const b=(i%3);trees+=`<g transform="translate(${x} ${y})"><rect x="-7" y="-4" width="14" height="${r+27}" fill="#544c43"/><path d="M ${-r} ${r*.55} L 0 ${-r*.8} L ${r} ${r*.55} Z" fill="${['#1e6c58','#237b60','#328765'][b]}"/><path d="M ${-r*.7} ${r*.05} L 0 ${-r*.9} L ${r*.7} ${r*.05} Z" fill="${['#438e68','#55a778','#397f65'][b]}"/></g>`}
 for(let i=0;i<35;i++){const x=(i*197+seed*13)%1210, y=200+(i*29)%155; bushes+=`<ellipse cx="${x}" cy="${y}" rx="${12+i%4*3}" ry="9" fill="${i%3?'#2c7358':'#3b9166'}"/>`}
 return `<svg class="pj-landscape" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="pj-sky-${kind}" x2="0" y2="1"><stop stop-color="#548f9b"/><stop offset="1" stop-color="#9dcab0"/></linearGradient><pattern id="pj-pixels-${kind}" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M4 26l8-5m12-11l6 7" stroke="#e1d9a455" stroke-width="2"/></pattern></defs><rect width="1200" height="330" fill="url(#pj-sky-${kind})"/><path d="M0 140 L210 43 370 139 535 33 775 165 925 74 1200 142V330H0" fill="#668e87"/><path d="M0 170Q170 135 320 195Q510 152 630 178T1200 155V330H0" fill="#729d74"/><rect y="187" width="1200" height="143" fill="#78a675"/><path d="M-40 323 C190 280 260 240 422 220S680 270 845 224 1110 220 1240 200" fill="none" stroke="#e7d7a3" stroke-width="89"/><path d="M-40 323 C190 280 260 240 422 220S680 270 845 224 1110 220 1240 200" fill="none" stroke="#efdfaf" stroke-width="75"/><path d="M760 -10 Q710 80 810 135 T875 375" fill="none" stroke="#75b6c5" stroke-width="43"/><path d="M760 -10 Q710 80 810 135 T875 375" fill="none" stroke="#b7e1db" stroke-width="15" stroke-dasharray="13 25"/><g opacity=".90">${trees}</g>${bushes}<rect width="1200" height="330" fill="url(#pj-pixels-${kind})" opacity=".3"/></svg>`}
// A route is a window on the events actually played by Game.next().
const eventLabels={wild:'Selvagem',trainer:'Treinador',gift:'Presente',boss:'Chefe'};
function journeyBiome(idx,scene,place){
 if(scene==='hall'||(idx>=11&&idx<=14))return 'league';
 if(idx>=15){
  // Na cidade, mostrar o lugar de onde o treinador partirá.
  const expedition=idx-15-(scene==='city'?1:0);
  return ['ice','factory','volcano','cavern','shore'][expedition]||'league';
 }
 if(scene==='city')return idx===0?'town':'city';
 if(scene==='boss'||scene==='challenge')return idx>=10?'league':'city';
 if(/gelado|Espuma|Brasa|vulcânica|Montanhista/i.test(place))return 'alpine';
 if(/Monte Lua|Caverna|Túnel|Victory Road/i.test(place))return 'cavern';
 if(/Floresta|Caçador|Safari|Jardins/i.test(place))return 'forest';
 if(/Mar\b|Nadador|Ilha|S\.S\.|Rota 21/i.test(place))return 'shore';
 if(/Silph|Rocket|Torre|Dojo|Mansão|Usina|Cassino|Lavender/i.test(place))return 'city';
 if(/Pallet/i.test(place))return 'town';
 return 'meadow';
}
function journeyData(s,idx,event){
 const info=CAMPAIGN[idx];
 const scene=info?s.phase:'hall';
 const place=s.battle?.name||event?.name||info?.next||'';
 const biome=journeyBiome(idx,s.battle?.boss?'challenge':scene,place);
 return `data-journey="${Math.min(idx+1,CAMPAIGN.length)}" data-scene="${scene}" data-biome="${biome}"`;
}
function routePath(events,pos,info,training,started){
 const list=events.map((event,step)=>({kind:eventKind(event),name:event.name,step}));
 if(!training)list.push({kind:'boss',name:info.boss,step:events.length});
 const first=clamp(pos-2,0,Math.max(0,list.length-7));
 const visible=list.slice(first,first+7);
 const spacing=Math.min(22,84/Math.max(1,visible.length-1));
 const nodes=visible.map((event,i)=>({...event,
  x:50+(i-(visible.length-1)/2)*spacing,y:visible.length===1?50:[53,33,43,65,55,32,49][i]}));
 const paths=nodes.slice(0,-1).map((n,i)=>`<line class="${n.step<pos?'done':''}" x1="${n.x}" y1="${n.y}" x2="${nodes[i+1].x}" y2="${nodes[i+1].y}" vector-effect="non-scaling-stroke"/>`).join('');
 const markers=nodes.map(n=>{
  const current=n.step===pos, done=n.step<pos;
  const label=`${n.step+1}. ${e(n.name)} · ${eventLabels[n.kind]}${done?', concluído':current?(started?', ponto atual':', primeiro ponto'):''}`;
  return `<div class="pj-map-node ${current?'current':done?'completed':''} pj-node-${n.kind}" role="listitem"
      style="left:${n.x}%;top:${n.y}%" title="${label}" aria-label="${label}" aria-posinset="${n.step+1}" aria-setsize="${list.length}"${current&&started?' aria-current="step"':''}>
      <span>${pjIcon(done?'check':n.kind)}</span>
   </div>`;
 }).join('');
 const legend=Object.entries(eventLabels).filter(([kind])=>nodes.some(n=>n.kind===kind&&n.step>=pos))
  .map(([kind,name])=>`<span class="pj-key-${kind}">${pjIcon(kind)}${name}</span>`).join('');
 return `<div class="pj-path-board" role="list" aria-label="Percurso de ${e(info.city)} a ${e(info.next)}">
  <svg class="pj-path-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>
  ${markers}
 </div>${legend?`<div class="pj-map-legend" aria-hidden="true">${legend}</div>`:''}`;
}
function routePartner(g){
 const ally=g.s.party[Math.max(0,g.healthy())];
 if(!ally)return '';
 const hp=Math.ceil(ally.hp),max=Kanto.stats(ally)[0];
 return `<div class="pj-field-partner">
  <img src="assets/${ally.id}-front.png" alt="">
  <div><b>${e(Kanto.cap(DEX[ally.id].name))}</b><span>Nv. ${ally.level} · ${hp}/${max} HP</span></div>
 </div>`;
}
function mapView(g,btn,tip=false){
 const s=g.s,j=s.journey,idx=j?.index??s.unlocked,info=CAMPAIGN[idx];
 const events=info?Kanto.journey(idx):[],pos=j?.pos??0;
 const exhausted=s.started&&g.healthy()<0;
 const needsRecovery=exhausted&&['city','boss'].includes(s.phase);
 const recover=needsRecovery?btn(pjIcon('heal')+'Recuperar equipe','heal','pj-main-action'):'';
 const scene=journeyData(s,idx,events[pos]);
 if(!info){
  const count=s.caught.length;
  return `<section class="pj-frame pj-route" ${scene}>
   <div class="pj-map-head"><div class="pj-route-name"><span class="pj-tree">${pjIcon('star')}</span>
    <span><small>Kanto · ${s.badges.length} insígnias</small><b>Hall da Fama</b></span></div>
    <span class="pj-hall-wins">${s.totalWins.toLocaleString('pt-BR')} vitórias</span>
   </div>
   <div class="pj-map-image">${landscape(11,'map')}<div class="pj-map-art" aria-hidden="true"></div>
    <div class="pj-hall"><span>Expedições concluídas</span><b>${count===151?'Pokédex completa':'Campeão de Kanto'}</b>
     <div>${s.party.map(p=>`<img src="assets/${p.id}-front.png" alt="${e(Kanto.cap(DEX[p.id].name))}">`).join('')}</div>
    </div>
   </div>
   <div class="pj-map-footer"><div class="pj-route-progress"><b>Pokédex de Kanto</b><span>${count} / 151 espécies</span>
    <div class="pj-progress"><i style="width:${count/151*100}%"></i></div></div>
    <div class="pj-route-buttons">${btn(pjIcon('dex')+'Ver Pokédex','tab:dex','pj-main-action')}${needsRecovery?recover:btn(pjIcon('map')+'Treinar','tab:map','pj-muted-action')}</div>
   </div></section>`;
 }
 const started=s.phase!=='city'&&s.phase!=='starter',atBoss=s.phase==='boss',end=started&&pos>=events.length;
 const title=started?(events[pos]?.name||info.next):info.city;
 const training=!!j?.training;
 const short=training?'Treino':idx>=15?'Expedição':idx>=10?'Liga':'Jornada';
 const stepName=training?'Treino livre':atBoss?'Checkpoint · '+e(info.next):started?'A caminho de '+e(info.next):'Destino · '+e(info.next);
 const count=events.length?(started?`${Math.min(pos,events.length)} / ${events.length} pontos`:`${events.length} pontos`):'Desafio direto';
 let next=recover;
 if(!needsRecovery){
  if(atBoss)next=btn(pjIcon('boss')+'Desafiar '+e(info.boss),'boss','pj-main-action');
  else if(s.phase==='ready'){
   if(end)next=btn((training?'Concluir treino':'Ir ao checkpoint')+pjIcon('next'),'next','pj-main-action');
   else if(exhausted)next=btn(pjIcon('back')+'Voltar ao checkpoint','return','pj-main-action');
   else next=btn('Avançar'+pjIcon('next'),'next','pj-main-action');
  }else if(s.phase==='city')next=btn('Iniciar jornada'+pjIcon('next'),'start','pj-main-action');
 }
 const canReturn=s.phase==='ready'&&!exhausted&&!end&&s.checkpoint!==j.index;
 const secondary=canReturn?btn(pjIcon('back')+'Checkpoint','return','pj-muted-action'):
  tip&&!needsRecovery?btn(pjIcon('info')+'Dica de treino','familyTip','pj-muted-action'):'';
 return `<section class="pj-frame pj-route" ${scene}>
  <div class="pj-map-head">
   <div class="pj-route-name"><span class="pj-tree">${pjIcon('pin')}</span>
    <span><small>${short} ${String(idx+1).padStart(2,'0')} <i>/ ${CAMPAIGN.length}</i></small><b title="${e(title)}">${e(title)}</b></span>
   </div>
   <div class="pj-map-right">${pjIcon(training?'map':'badge')}<div class="pj-next-boss">
    <span>${training?'Treino sem chefe':'Chefe · Nv. '+info.level}</span><strong>${e(training?info.next:info.boss)}</strong>
   </div></div>
  </div>
  <div class="pj-map-image">${landscape((idx+1)*9+2,'map')}<div class="pj-map-art" aria-hidden="true"></div>
   ${routePartner(g)}${routePath(events,pos,info,training,started)}
  </div>
  <div class="pj-map-footer">
   <div class="pj-route-progress"><b>${stepName}</b><span>${count}</span>
    <div class="pj-progress"><i style="width:${events.length?clamp(pos/events.length*100,0,100):100}%"></i></div>
   </div>
   ${next||secondary?`<div class="pj-route-buttons">${next}${secondary}</div>`:''}
  </div></section>`;
}

function trainer(){return '<img class="pj-trainer" src="art/trainer.webp" alt="Treinador" draggable="false">'}
function quickSwap(g,sprite){
 const b=g.s.battle;
 if(!b||g.s.party.length<2)return '';
 return `<div class="pj-quick-swap" role="group" aria-label="Trocar Pokémon">${g.s.party.map((p,i)=>{
  const active=b.active===i,blocked=active||!p.hp||b.swapLock||b.lock>b.clock;
  const name=e(Kanto.cap(DEX[p.id].name)),hp=Math.ceil(p.hp);
  const status=active?'Em campo':p.hp?'Trocar para':'Sem forças';
  return `<button type="button" data-action="swap:${i}" aria-label="${status} ${name}, ${hp} HP"
    class="${active?'active':''} ${!p.hp?'exhausted':''}" ${blocked?'disabled':''}>
    ${sprite(p.id)}<span>${hp} HP</span></button>`;
 }).join('')}</div>`;
}
function journeyControls(s,paused){
 return `<div class="journey-controls" role="group" aria-label="Controles da jornada">
  <button type="button" data-action="pause" class="small ${paused?'active':''}">
   ${pjIcon('pause')}${pjIcon('play')}<span>${paused?'Retomar':'Pausar'}</span>
  </button>
  <div class="speed-group" role="group" aria-label="Velocidade da batalha">
   ${[1,2,4,8].map(v=>`<button type="button" data-action="speed:${v}" aria-pressed="${v===s.speed}" class="${v===s.speed?'active':''}">${v}×</button>`).join('')}
  </div>
  <button type="button" data-action="auto" aria-pressed="${!!s.auto}" class="small ${s.auto?'active':''}" title="Avançar automaticamente até o chefe">
   ${pjIcon('auto')}<span>Auto: ${s.auto?'ON':'OFF'}</span>
  </button>
 </div>`;
}
function moveSlots(ally,b,moveName){
 return `<div class="moves-row" role="group" aria-label="Golpes automáticos">${['basic',...ally.moves].map(n=>{
  const m=n==='basic'?{type:'normal',power:35}:MOVES[n];
  const remaining=Math.max(0,(b.cdA[n]||0)-b.clock);
  const progress=n==='basic'?100:Math.max(0,100-remaining/Kanto.moveCD(n)*100);
  const name=e(n==='basic'?'Investida':moveName(n));
  return `<div class="move-pill" title="${name}">
    <b>${name}</b><div>${TYPE_NAMES[m.type]} · ${m.power||'Efeito'} <span class="muted">${remaining?remaining.toFixed(1)+'s':'Pronto'}</span></div>
    <div class="progress"><div style="width:${progress}%"></div></div></div>`;
 }).join('')}</div>`;
}
function battleScene(g,btn,sprite,battleCard,types,moveName,manualPaused){
 const s=g.s,phase=s.phase,b=phase==='battle'?s.battle:null;
 const idx=s.journey?.index??s.unlocked,info=CAMPAIGN[idx],event=info&&s.journey?Kanto.journey(idx)[s.journey.pos]:null;
 const ally=b?g.active():s.party[Math.max(g.healthy(),0)],opp=b?.enemies[b.foe],pending=phase==='capture'?s.pending:null;
 const kind=b?.boss||phase==='boss'?'boss':b?.trainer?'trainer':opp?'wild':'journey';
 const name=p=>e(Kanto.cap(DEX[p.id].name));
 const leftInfo=ally&&b?battleCard(ally,'ally'):`<div class="pj-idle-status">
  ${ally?`<b>${name(ally)} · Nv. ${ally.level}</b><span>${Math.ceil(ally.hp)} / ${Kanto.stats(ally)[0]} HP</span>`:'Seu parceiro'}
 </div>`;
 const next=phase==='city'?info?.next:phase==='boss'?info?.boss:event?.name||info?.next;
 const nextLabel=phase==='city'?'Destino':phase==='boss'?'Desafio':event?eventLabels[eventKind(event)]:'Chegada';
 const rightInfo=opp?battleCard(opp,'foe'):`<div class="pj-idle-status right">
  <span>${pending?'Captura':info?nextLabel:'Kanto'}</span><b>${pending?name(pending):next?e(next):'Hall da Fama'}</b>
 </div>`;
 const label=b?eventLabels[kind]:'Kanto';
 const title=b?e(b.name):pending?'Tentativa de captura':phase==='boss'?'Chefe à frente':phase==='city'?'Área segura':'Campo de batalha';
 const live=b?(manualPaused?'Pausa':b.enemies.length>1?(b.foe+1)+' / '+b.enemies.length:'Em combate'):phase==='city'?'Descanso':'Aguardando';
 const canPrepare=phase==='city'||phase==='boss';
 const candy=canPrepare&&s.party.some(p=>s.candies[Kanto.root(p.id)]>0);
 const teamLink=canPrepare?btn(pjIcon('team')+(candy?'Equipe · Candy':'Ver equipe'),'tab:team','pj-muted-action'):'';
 const retreat=b?btn(pjIcon('back')+`<span>${b.returning?'Retorno em andamento':'Voltar ao Centro'}</span>`,'retreat','pj-muted-action',b.lock>b.clock||b.returning):'';
 const scene=journeyData(s,idx,event);
 return `<section class="pj-frame pj-arena" ${scene}>
  <div class="pj-arena-head">
   <div>${pjIcon(kind)}<span class="pj-eyebrow">${label}</span><b>${title}</b></div>
   <span role="status" class="pj-live ${b?(manualPaused?'paused':''):'quiet'}">${live}</span>
  </div>
  <div class="battle-stage pj-stage pj-scene" ${scene}>${landscape(15+idx,'battle')}<div class="pj-scene-art" aria-hidden="true"></div>
   ${leftInfo}${rightInfo}
   <div class="pj-trainer-wrap">${trainer()}</div>
   ${ally?sprite(ally.id,b?'back':'front','combat-sprite ally'):''}
   ${opp||pending?sprite((opp||pending).id,'front','combat-sprite foe'):''}
   ${!b&&!pending?`<div class="pj-party-line">${s.party.filter(p=>p!==ally).map(p=>sprite(p.id)).join('')}</div>`:''}
  </div>
  <div class="pj-arena-foot">
   <div class="battle-dialog"><p>${e(s.log[0]||'Seu próximo encontro aparecerá aqui.')}</p>${teamLink}${retreat}</div>
  </div>
  <div class="pj-battle-actions">
   ${journeyControls(s,manualPaused)}
   ${b?quickSwap(g,sprite)+moveSlots(ally,b,moveName):''}
  </div>
 </section>`;
}
function starterModeLine(){return ''}
G.PokeJourneyShell={BUILD_VERSION,pjIcon,sources,collectionRoutes,familyAdvice,navHtml,header,sidebar,mapView,battleScene,setTheme,mode,setupJourney,ensureJourney,options,activateNext,starterModeLine,theme:()=>theme,modeName:()=>preference};
})(window);
