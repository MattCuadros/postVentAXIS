import type { ReactNode } from "react";
import type { SixaSeason } from "@/lib/sixa-seasons";

/**
 * Accesorios de Sixa por campaña, dibujados sobre las ilustraciones `public/sixa/*.webp` (367×480).
 * Las dos poses comparten cabeza, cuerpo y brazo derecho (mano en 317,128); el brazo izquierdo
 * cambia, así que ningún accesorio se apoya en él.
 */
interface Costume {
  /** Detrás de Sixa (orejas, mochila, capa). */
  back?: ReactNode;
  /** Delante de Sixa (gorros, lentes, bufanda). */
  front: ReactNode;
  /** El gorro reemplaza el aro que flota sobre el casco. */
  hidesHalo: boolean;
}

const LINE = "#1A2145";
/** Casquete que cubre el casco y su lazo. */
const CAP = "M102 108A82 82 0 0 1 266 108Z";

function Scarf({ color, dark, stripe }: { color: string; dark: string; stripe: string }) {
  return (
    <g stroke={LINE} strokeWidth="2" strokeLinejoin="round">
      <path d="M206 184L244 180L252 266L214 272Z" fill={dark} />
      <path d="M210 226L248 221L249.500 236L211.500 241Z" fill={stripe} stroke="none" />
      <path d="M212 252L250.500 247L251.500 257L213 262Z" fill={stripe} stroke="none" />
      <path d="M218 272V282M227 271V281M236 270V280M246 268V278" stroke={dark} strokeWidth="4" strokeLinecap="round" />
      <path d="M124 164Q184 190 244 164Q254 176 246 192Q184 218 122 192Q114 176 124 164Z" fill={color} />
      <path d="M146 173L142 200L156 203L160 177ZM206 177L210 203L224 200L220 173Z" fill={stripe} stroke="none" />
    </g>
  );
}

const pencil = (
  <g transform="translate(318 112) rotate(24)" stroke={LINE} strokeWidth="2" strokeLinejoin="round">
    <path d="M-8 -34H8V34H-8Z" fill="#FFC93C" />
    <path d="M-2.500 -34H2.500V34H-2.500Z" fill="#F2A900" stroke="none" />
    <path d="M-8 -34L0 -54L8 -34Z" fill="#FBE3C0" />
    <path d="M-3 -46.500L0 -54L3 -46.500Z" fill={LINE} />
    <path d="M-8 34H8V41H-8Z" fill="#C9D2E3" />
    <path d="M-8 41H8V48Q0 54 -8 48Z" fill="#F58CA5" />
  </g>
);

const chileanFlag = (
  <g>
    <path d="M317 152V44" stroke="#8A5A33" strokeWidth="5" strokeLinecap="round" />
    <path d="M319 48Q336 42 350 48T381 48V70Q364 76 350 70T319 70Z" fill="#FFFFFF" />
    <path d="M319 70Q336 64 350 70T381 70V92Q364 98 350 92T319 92Z" fill="#D52B1E" />
    <path d="M319 48Q331 43.500 341 45.500V67.500Q331 65.500 319 70Z" fill="#0039A6" />
    <path d="M330 50.500l1.900 4.200 4.600.5-3.400 3.100.9 4.500-4-2.300-4 2.300.9-4.500-3.400-3.100 4.600-.5Z" fill="#FFFFFF" />
  </g>
);

export const COSTUMES: Record<SixaSeason, Costume> = {
  NAVIDAD: {
    hidesHalo: true,
    front: (
      <g>
        <path d="M102 108C98 50 142 4 196 2C250 0 292 30 302 80C290 68 276 66 262 72C266 84 267 96 266 108Z" fill="#D7263D" stroke={LINE} strokeWidth="2.500" />
        <path d="M262 72C250 50 228 38 206 36" fill="none" stroke="#9E1428" strokeWidth="4" strokeLinecap="round" />
        <path d="M124 78C132 48 156 26 184 20" fill="none" stroke="#F2697A" strokeWidth="7" strokeLinecap="round" opacity=".7" />
        <circle cx="302" cy="88" r="16" fill="#FFFFFF" stroke="#B9C3D8" strokeWidth="2" />
        <path d="M102 92a13 13 0 0 1 20-5a14 14 0 0 1 24-3a14 14 0 0 1 25-2a14 14 0 0 1 26 0a14 14 0 0 1 25 2a14 14 0 0 1 24 3a13 13 0 0 1 20 5a14 14 0 0 1 0 27a14 14 0 0 1-22 4q-60-9-120 0a14 14 0 0 1-22-4a14 14 0 0 1 0-27Z" fill="#FFFFFF" stroke="#B9C3D8" strokeWidth="2" />
        <Scarf color="#1E8E4E" dark="#15703C" stripe="#FFFFFF" />
      </g>
    ),
  },
  ANO_NUEVO: {
    hidesHalo: true,
    front: (
      <g>
        <g transform="translate(184 54) rotate(-8) scale(.74) translate(-184 -54)">
          <path d="M146 50L184 -24L222 50Q184 62 146 50Z" fill="#FFC93C" stroke={LINE} strokeWidth="2.500" strokeLinejoin="round" />
          <path d="M156 31L201 9L193 -6L172 0ZM150 54Q170 58 186 56L213 32L206 19Z" fill="#7B3FE4" />
          <path d="M146 50Q184 62 222 50" fill="none" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" />
          <path d="M184 -34l3.500 7.500 8 1-6 5.500 1.600 8-7.100-4-7.100 4 1.600-8-6-5.500 8-1Z" fill="#FFFFFF" />
        </g>
        <g stroke={LINE} strokeWidth="2">
          <path d="M184 184L150 170V202ZM184 184L218 170V202Z" fill="#FFC93C" strokeLinejoin="round" />
          <circle cx="184" cy="185" r="8" fill="#F2A900" />
        </g>
        <g>
          <path d="M306 74H334L330 104Q320 114 310 104Z" fill="#FFE9A8" stroke="#FFFFFF" strokeWidth="2.500" strokeLinejoin="round" />
          <path d="M320 110V138M308 140H332" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          <g fill="#F2A900"><circle cx="316" cy="96" r="2" /><circle cx="323" cy="88" r="2" /><circle cx="318" cy="82" r="1.500" /></g>
        </g>
      </g>
    ),
  },
  PLAYA: {
    hidesHalo: true,
    front: (
      <g>
        <ellipse cx="184" cy="107" rx="122" ry="18" fill="#E3B866" stroke={LINE} strokeWidth="2.500" />
        <path d={CAP} fill="#F3D08A" stroke={LINE} strokeWidth="2.500" />
        <path d="M118 66Q184 48 250 66M136 44Q184 32 232 44M150 32L140 100M184 27V104M218 32L228 100" fill="none" stroke="#D9AC57" strokeWidth="2.500" />
        <path d="M104 90Q184 74 264 90L266 109Q184 94 102 109Z" fill="#E8453C" stroke={LINE} strokeWidth="2" />
        <g transform="translate(236 86)">
          {[0, 72, 144, 216, 288].map((angle) => <ellipse key={angle} cy="-11" rx="7.500" ry="10" transform={`rotate(${angle})`} fill="#FFFFFF" stroke="#D5DBE8" />)}
          <circle r="6.500" fill="#FFC93C" />
        </g>
        <g stroke="#FFFFFF" strokeWidth="2.500">
          <path d="M127 122H181V134Q178 153 156 153Q131 153 127 134ZM187 122H241V134Q237 153 212 153Q190 153 187 134Z" fill="#111733" strokeLinejoin="round" />
          <path d="M180 127H188" />
        </g>
        <path d="M137 129L149 129L141 144ZM197 129L209 129L201 144Z" fill="#6E95FF" opacity=".75" />
      </g>
    ),
  },
  COLEGIO: {
    hidesHalo: false,
    back: (
      <g stroke={LINE} strokeWidth="2.500">
        <path d="M160 196Q160 172 184 172T208 196" fill="none" strokeWidth="7" />
        <path d="M98 214Q98 186 128 186H240Q270 186 270 214V318Q270 340 248 340H120Q98 340 98 318Z" fill="#D7263D" />
        <path d="M98 270H88Q78 270 78 282V314Q78 326 90 326H98ZM270 270H280Q290 270 290 282V314Q290 326 278 326H270Z" fill="#A91B2E" />
      </g>
    ),
    front: (
      <g>
        <path d="M140 188Q128 226 144 284M228 188Q240 226 224 284" fill="none" stroke={LINE} strokeWidth="17" strokeLinecap="round" />
        <path d="M140 188Q128 226 144 284M228 188Q240 226 224 284" fill="none" stroke="#D7263D" strokeWidth="13" strokeLinecap="round" />
        <path d="M128 246H144M224 246H240" stroke="#FFC93C" strokeWidth="7" />
        <g fill="#6E95FF" fillOpacity=".18" stroke="#FFC93C" strokeWidth="5">
          <circle cx="157" cy="136" r="23" /><circle cx="211" cy="136" r="23" />
          <path d="M180 133Q184 129 188 133" fill="none" />
        </g>
        {pencil}
      </g>
    ),
  },
  PASCUA: {
    hidesHalo: true,
    back: (
      <g stroke="#AEB8D0" strokeWidth="2.500">
        <g transform="rotate(-20 146 60)"><ellipse cx="146" cy="24" rx="20" ry="42" fill="#FFFFFF" /><ellipse cx="146" cy="28" rx="10" ry="31" fill="#F9A8C0" stroke="none" /></g>
        <g transform="rotate(20 222 60)"><ellipse cx="222" cy="24" rx="20" ry="42" fill="#FFFFFF" /><ellipse cx="222" cy="28" rx="10" ry="31" fill="#F9A8C0" stroke="none" /></g>
      </g>
    ),
    front: (
      <g>
        <g stroke={LINE} strokeWidth="2" strokeLinejoin="round">
          <path d="M184 184Q160 160 146 170Q142 186 148 202Q164 206 184 184ZM184 184Q208 160 222 170Q226 186 220 202Q204 206 184 184Z" fill="#F58CB0" />
          <circle cx="184" cy="185" r="8" fill="#E0668F" />
        </g>
        <g transform="translate(320 108) rotate(14)">
          <path d="M0 -34C16 -34 24 -8 24 6A24 24 0 0 1 -24 6C-24 -8 -16 -34 0 -34Z" fill="#7A4524" stroke={LINE} strokeWidth="2.500" />
          <path d="M-22 -6l7.500 7 7.500-7 7 7 7.500-7 7.500 7 7-7" fill="none" stroke="#FFE9A8" strokeWidth="4" strokeLinejoin="round" />
          <path d="M-22 14Q0 24 22 14" fill="none" stroke="#F58CB0" strokeWidth="5" />
          <ellipse cx="-8" cy="-18" rx="3" ry="6" transform="rotate(24 -8 -18)" fill="#FFFFFF" opacity=".5" />
        </g>
      </g>
    ),
  },
  OTONO: {
    hidesHalo: true,
    front: (
      <g>
        <path d="M184 26Q186 12 194 8" fill="none" stroke="#5C3317" strokeWidth="7" strokeLinecap="round" />
        <path d="M104 104C84 84 96 42 150 26C206 10 280 30 286 70C288 88 278 100 264 106Q184 92 104 104Z" fill="#8A4B22" stroke={LINE} strokeWidth="2.500" />
        <path d="M112 74C122 50 146 38 172 34" fill="none" stroke="#B87342" strokeWidth="7" strokeLinecap="round" opacity=".8" />
        <path d="M103 97Q184 82 265 97L267 112Q184 98 101 112Z" fill="#5C3317" stroke={LINE} strokeWidth="2" />
        <g transform="translate(236 76) rotate(20)">
          <path d="M0 22C-20 12 -20 -10 0 -24C20 -10 20 12 0 22Z" fill="#F08A24" stroke={LINE} strokeWidth="2" />
          <path d="M0 28V-14M0 6L-9 -2M0 6L9 -2" fill="none" stroke="#A64B10" strokeWidth="2.500" strokeLinecap="round" />
        </g>
        <Scarf color="#B5472A" dark="#913620" stripe="#F2C063" />
      </g>
    ),
  },
  INVIERNO: {
    hidesHalo: true,
    front: (
      <g>
        <circle cx="184" cy="10" r="23" fill="#FFFFFF" stroke="#B9C3D8" strokeWidth="2" strokeDasharray="5 3" />
        <path d={CAP} fill="#C62F45" stroke={LINE} strokeWidth="2.500" />
        <path d="M106 78l13-13 13 13 13-13 13 13 13-13 13 13 13-13 13 13 13-13 13 13 13-13 13 13" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinejoin="round" />
        <path d="M140 46H228" stroke="#FFFFFF" strokeWidth="5" strokeDasharray="7 8" strokeLinecap="round" />
        <rect x="96" y="88" width="176" height="31" rx="14" fill="#F4F6FB" stroke={LINE} strokeWidth="2.500" />
        <path d="M112 93V114M126 93V114M140 93V114M154 93V114M168 93V114M182 93V114M196 93V114M210 93V114M224 93V114M238 93V114M252 93V114" stroke="#C3CCDF" strokeWidth="3" strokeLinecap="round" />
        <Scarf color="#C62F45" dark="#9F2236" stripe="#FFFFFF" />
      </g>
    ),
  },
  FIESTAS_PATRIAS: {
    hidesHalo: true,
    front: (
      <g>
        <g>
          <path d="M136 186Q184 206 232 186L264 268Q184 312 104 268Z" fill="#C8202F" stroke={LINE} strokeWidth="2.500" strokeLinejoin="round" />
          <path d="M125 214Q184 238 243 214L248 227Q184 252 120 227Z" fill="#FFFFFF" />
          <path d="M118 233Q184 259 250 233L255 246Q184 274 113 246Z" fill="#0039A6" />
          <path d="M112 249Q184 277 256 249L258 254Q184 283 110 254Z" fill="#FFFFFF" />
          <path d="M112 272v10M126 277v10M140 282v10M155 285v10M170 288v10M184 289v10M198 288v10M213 285v10M228 282v10M242 277v10M256 272v10" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          <path d="M152 191L184 226L216 191" fill="none" stroke={LINE} strokeWidth="2.500" />
        </g>
        <ellipse cx="184" cy="107" rx="124" ry="15" fill="#E9CB87" stroke={LINE} strokeWidth="2.500" />
        <path d="M104 106L116 36Q184 20 252 36L264 106Q184 118 104 106Z" fill="#F5DDA3" stroke={LINE} strokeWidth="2.500" strokeLinejoin="round" />
        <path d="M114 52Q184 38 254 52M111 68Q184 54 257 68" fill="none" stroke="#DDBB70" strokeWidth="2.500" />
        <path d="M107 84Q184 98 261 84L264 106Q184 119 104 106Z" fill="#14182E" />
        <path d="M106 93Q184 108 262 93" fill="none" stroke="#D52B1E" strokeWidth="5" />
        {chileanFlag}
      </g>
    ),
  },
  HALLOWEEN: {
    hidesHalo: true,
    back: (
      <g>
        <path d="M136 178L62 392Q84 380 102 402Q122 382 143 408Q164 388 184 412Q204 388 225 408Q246 382 266 402Q284 380 306 392L232 178Z" fill="#4B2A86" stroke={LINE} strokeWidth="2.500" strokeLinejoin="round" />
        <path d="M150 190L112 380M218 190L256 380" stroke="#35196A" strokeWidth="6" strokeLinecap="round" />
      </g>
    ),
    front: (
      <g>
        <ellipse cx="184" cy="107" rx="122" ry="18" fill="#2A1B4F" stroke="#7F5BD0" strokeWidth="2.500" />
        <path d="M102 106C112 66 136 42 156 10C168 -9 208 -11 236 8C216 7 210 14 216 24C234 42 262 62 266 106Q184 120 102 106Z" fill="#35216B" stroke="#7F5BD0" strokeWidth="2.500" strokeLinejoin="round" />
        <path d="M132 68C146 50 158 34 168 18" fill="none" stroke="#6A49B8" strokeWidth="7" strokeLinecap="round" />
        <path d="M107 84Q184 100 261 84L266 106Q184 120 102 106Z" fill="#FF7A1A" stroke={LINE} strokeWidth="2" />
        <rect x="168" y="88" width="32" height="28" rx="3" fill="none" stroke="#FFD55A" strokeWidth="6" />
        <g stroke={LINE} strokeWidth="2" strokeLinejoin="round">
          <path d="M184 184L148 168L154 184L148 202ZM184 184L220 168L214 184L220 202Z" fill="#FF7A1A" />
          <circle cx="184" cy="185" r="8" fill="#FFD55A" />
        </g>
      </g>
    ),
  },
};
