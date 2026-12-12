// The startup page is a data URL before a server exists. Keep the same
// transparent, font-independent artwork available to Electron and React.
export const picoMark = `
  <path fill="#FF6043" d="M17 281Q15 276 20 277C46 285 67 289 110 286L326 270C339 310 263 349 181 349Q146 349 119 338C80 352 40 347 9 330Q4 327 10 325Q31 321 50 313Q27 305 17 281Z"/>
  <path fill="#0B2353" d="M45 198C40 99 100 36 187 26C280 15 337 60 357 145L352 218C350 273 288 306 223 315C147 325 87 307 62 265Z"/>
  <path fill="#3877EF" d="M37 181C35 93 103 18 189 9C273 0 347 39 363 132L345 146C315 79 260 68 189 78C124 88 72 110 51 180Z"/>
  <path fill="#2459C8" d="M45 167C21 169 7 207 14 239C20 266 43 279 66 279C76 279 82 272 80 261L69 194Q64 165 45 167Z"/>
  <path fill="#2459C8" d="M354 127C374 119 397 144 400 182C403 218 389 245 362 250C355 251 351 247 350 239L340 160Q336 134 354 127Z"/>
  <path fill="#FFFBEB" d="M205 148C228 101 298 96 332 142C350 166 358 206 345 239C332 272 293 295 232 304C171 313 119 307 92 281C63 253 65 201 88 168C114 131 165 113 205 148Z"/>
  <ellipse cx="153" cy="204" rx="16.5" ry="24.5" transform="rotate(-10 153 204)" fill="#0B2353"/>
  <ellipse cx="275" cy="184" rx="16.5" ry="24.5" transform="rotate(-10 275 184)" fill="#0B2353"/>
  <path fill="#FFA713" d="M192 227C201 216 209 208 216 207C225 205 239 212 248 217Q252 220 249 224C240 237 235 245 228 247C220 249 204 241 193 234Q188 231 192 227Z"/>
  <path fill="#FFBD43" d="M155 84Q190 65 220 71L225 92Q189 90 161 108Z"/>
  <g transform="translate(121 100) rotate(-21)">
    <ellipse rx="66" ry="49.5" fill="#FFBD43"/>
    <ellipse rx="49" ry="34.5" fill="#123565"/>
    <path fill="#69CDF5" d="M-39 -3C-36 -17 -14 -29 5 -26C16 -24 14 -16 2 -10C-9 -4 -21 0 -30 1C-36 2 -40 1 -39 -3Z"/>
  </g>
  <g transform="translate(262 67) rotate(-9)">
    <ellipse rx="65" ry="49.5" fill="#FFBD43"/>
    <ellipse rx="48" ry="34.5" fill="#123565"/>
    <path fill="#69CDF5" d="M-39 -3C-36 -17 -14 -29 5 -26C16 -24 14 -16 2 -10C-9 -4 -21 0 -30 1C-36 2 -40 1 -39 -3Z"/>
  </g>`;

export function wordmarkSvg(dark: boolean): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="844" height="156" viewBox="0 0 844 156" role="img" aria-label="PilotDeck">
  <g transform="translate(0 6) scale(.4)">${picoMark}
  </g>
  <g transform="translate(187 30)"><g fill="${dark ? '#FFFBEB' : '#0B2353'}" fill-rule="evenodd">
    <path transform="translate(0 0)" d="M0 4Q0 0 4 0H41C65 0 80 14 80 35S65 70 41 70H22V97Q22 100 19 100H3Q0 100 0 97ZM22 19V51H40C51 51 58 45 58 35S51 19 40 19Z"/>
    <path transform="translate(89 0)" d="M0 30Q0 27 3 27H18Q21 27 21 30V97Q21 100 18 100H3Q0 100 0 97Z"/>
    <path transform="translate(125 0)" d="M0 0Q0 -3 3 -3H18Q21 -3 21 0V97Q21 100 18 100H3Q0 100 0 97Z"/>
    <path transform="translate(157 0)" d="M40 25C63 25 80 41 80 63.5S63 102 40 102S0 86 0 63.5S17 25 40 25ZM40 43C28.8 43 21 51.5 21 63.5S28.8 84 40 84S59 75.5 59 63.5S51.2 43 40 43Z"/>
    <path transform="translate(242 0)" d="M12 27V12Q12 9 15 9L30 6Q33 5.4 33 9V27H51Q54 27 54 30V41Q54 44 51 44H33V73C33 81 37 84 43 84Q47 84 51 82Q54 80.5 54 84V96Q54 98 52 99Q46 102 38 102C21 102 12 93 12 75V44H3Q0 44 0 41V30Q0 27 3 27Z"/>
    <path transform="translate(310 0)" d="M0 4Q0 0 4 0H38C70 0 92 20 92 50S70 100 38 100H4Q0 100 0 96ZM22 20V80H38C57 80 69 68.5 69 50S57 20 38 20Z"/>
    <path transform="translate(409 0)" d="M21 69C23 80 31 85 42 85Q53 85 61 78Q63 76 65 78L73 87Q75 89 73 91C65 98 54 102 41 102C16 102 0 86 0 64C0 42 16 25 39 25C62 25 76 41 76 63V66Q76 69 73 69ZM21 56H55C53.6 46.5 47.8 41 38.5 41C29 41 23 47 21 56Z"/>
    <path transform="translate(492 0)" d="M71 40Q73 43 70 45L59 52Q57 53.5 55 51Q49.5 43 40 43C29 43 21 51.5 21 63.5S29 84 40 84Q50 84 56 75Q57.5 73 60 74.5L71 82Q73 83.5 71 86C64 96.5 54 102 39 102C17 102 0 86 0 63.5S17 25 40 25Q61 25 71 40Z"/>
    <path transform="translate(575 0)" d="M0 0Q0 -3 3 -3H18Q21 -3 21 0V54L46 29Q48 27 51 27H70Q74 27 71 30L43 58L73 97Q75.5 100 71.5 100H52Q49.5 100 48 98L28.5 72L21 79V97Q21 100 18 100H3Q0 100 0 97Z"/>
    <circle cx="99.5" cy="6" r="12" fill="${dark ? '#FFBD43' : '#FFA713'}"/>
  </g></g>
</svg>`;
}

export const wordmarkLight = 'data:image/svg+xml,' + encodeURIComponent(wordmarkSvg(false));
export const wordmarkDark = 'data:image/svg+xml,' + encodeURIComponent(wordmarkSvg(true));
