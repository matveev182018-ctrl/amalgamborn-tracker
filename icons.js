"use strict";

// Each mask is drawn from a mirrored crest and a pair of engraved cheek plates.
const crests = {
  F01: "M24 3Q15 9 19 18Q11 16 12 7Q0 20 10 29L6 17L16 24L24 12",
  F02: "M24 10L15 6 18 17 6 5 8 19 3 16 7 29 14 33 12 23 19 19 24 24",
  F03: "M24 3 12 10 5 22 7 32 14 40 13 28 8 21 17 23 24 16M12 10 17 23",
  F04: "M24 10 17 15 2 8 10 21 3 20 13 31 12 24 24 18M6 14 15 20",
  F05: "M24 2 19 14 10 5 14 19 3 15 11 29 15 23 24 28M20 14 24 21",
  H01: "M24 4 20 14 12 4Q9 11 15 19L3 11Q3 29 13 33L11 23 19 24 24 17",
  H02: "M24 10 14 4 16 13Q4 11 5 27L12 37 10 21 18 17 24 23M14 13 20 7",
  H03: "M24 3Q21 12 12 11L4 5Q3 17 14 21L3 20 11 30 16 23 24 17",
  H04: "M24 12 18 4 15 17 6 10 8 25 3 22 12 36 14 22 24 19M11 10 10 4",
  H05: "M24 7 17 11 12 4 11 14 4 10 7 27 12 34 13 19 24 25M7 18 16 15 24 19",
  H06: "M24 8 16 15Q2 9 11 3Q-3 7 8 21L2 21 10 29 14 22 24 19",
  H07: "M24 5 16 3 20 19 8 6 10 19 3 17 11 30 16 23 24 25M12 10 16 20",
  H08: "M24 10Q1-2 4 21Q5 31 12 24Q4 9 16 15L24 22M6 9 10 13M4 16 9 17",
  H09: "M24 2 11 12 4 9 10 23 7 31 14 37 13 23 24 16M11 12 16 18 24 9",
  H10: "M24 4 16 12 16 5 11 16 2 12 8 24 3 25 13 34 11 25 24 19M7 16 15 21",
  U01: "M24 1 20 12 14 3 16 17Q5 14 6 4Q-1 19 10 25L3 23 10 34 11 24 19 21 24 28M17 10 20 19 24 15"
};
const faces = [
  "M12 25 15 36 24 44 21 34 24 29M15 27 21 30 17 31Z M11 32 10 39 16 37",
  "M12 23 14 31 19 34 19 40 24 43M14 25 21 27 20 30 16 29Z M13 33 15 40 19 37M22 36V41",
  "M13 23 12 31 24 44 24 31M14 26 21 29 17 30Z M12 31 20 33 24 39",
  "M12 24 16 34 24 43 21 33 24 27 M15 25 21 26 17 29Z M8 30 13 37 17 36",
  "M14 24 12 33 19 39 24 45 21 33 24 30M15 26 21 28 17 30Z M17 32 19 39M12 34 12 39"
];
function mask(id) {
  const face = faces[(Number(id.slice(1)) - 1) % faces.length];
  const side = '<path d="' + crests[id] + ' ' + face + '"/>';
  return '<svg viewBox="0 0 48 48" aria-hidden="true" class="mask">' +
    side + '<g transform="translate(48 0) scale(-1 1)">' + side + '</g></svg>';
}

const glyphs = {
  refresh: "M20 11a8 8 0 1 0-2 6M20 4v7h-7",
  hammer: "m3 8 6-6 8 8-6 6zM6 5l8 8m0-5 3-2 2 2-3 3m-2 3 6 7 2-2-6-7",
  box: "m3 7 9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M7 5l9 5v4",
  quill: "M3 22 17 8M6 19C5 9 12 3 22 2l-3 8-5 1 3 2-4 4-7 2ZM8 21h13",
  code: "M8 6 2 12l6 6m8-12 6 6-6 6M14 3l-4 18",
  swords: "m3 2 4 1 12 13-3 3L4 7ZM14 20l6-6m-2 4 4 4M14 8l4-5 4-1-1 5-5 4m-5 5-4 4-3-3 4-4m-5 1 7 7m-5-2-3 3",
  sound: "M2 10h4l6-6v16l-6-6H2ZM16 8q4 4 0 8m3-11q7 7 0 14",
  pointer: "M5 2 20 13l-7 1-3 7Z",
  book: "M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14M5 9l4 1M5 13l4 1M15 10l4-1M15 14l4-1",
  map: "M2 6 9 3l6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15M15 6v15",
  close: "M5 5l14 14M5 19 19 5"
};
function glyph(key) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" class="glyph"><path d="' + glyphs[key] + '"/></svg>';
}

// Coordinates are relative to the altar's center, in a 600-unit square.
function orbit(index, count, radius) {
  const angle = index * Math.PI * 2 / count;
  return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
}

function dial() {
  const parts = [];
  for (const r of [63, 72, 132, 186, 191, 208, 244, 284, 291]) {
    parts.push(`<circle r="${r}"/>`);
  }
  for (let n = 0; n < 180; n++) {
    parts.push(`<path transform="rotate(${n * 2})" d="M0 -284v${n % 5 ? 4 : 10}"/>`);
  }
  const runes = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛟᛞᚱ";
  for (let n = 0; n < 72; n++) {
    parts.push(`<text transform="rotate(${n * 5})" y="-195">${runes[n % runes.length]}</text>`);
  }
  for (let n = 0; n < 10; n++) {
    parts.push(`<g transform="rotate(${n * 36})">
      <path d="M0 -244V-72M0 -244 126 -41M0 -244 -126 -41" opacity=".48"/>
      <path class="diamond" d="M0 -298 5 -288 0 -278 -5 -288Z"/>
      <g transform="rotate(18)">
        <path d="M0 -284V-209M-8 -247 0 -266 8 -247 0 -228Z M-9 -218 0 -224 9 -218"/>
        <path class="diamond" d="M0 -255 4 -247 0 -239 -4 -247Z"/>
      </g>
    </g>`);
  }
  return `<svg class="dial" viewBox="-300 -300 600 600" aria-hidden="true">${parts.join("")}</svg>`;
}
