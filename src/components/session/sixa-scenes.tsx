import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { celebratedYear, type SixaSeason } from "@/lib/sixa-seasons";

/**
 * Fondos de las campañas de Sixa (448×240, anclados abajo). En el teléfono se recortan los costados:
 * lo importante va entre x=54 y 158 o entre x=290 y 394; el centro es de Sixa y arriba van la
 * etiqueta y el botón de cerrar.
 */

// Posiciones fijas (x %, y %, escala): se repiten en dos mitades para que la caída no tenga cortes.
const SPOTS = [
  [4, 8, 1], [13, 58, 0.7], [21, 28, 1.2], [29, 82, 0.8], [36, 12, 0.7], [43, 66, 1], [52, 38, 0.8],
  [59, 90, 1.1], [66, 20, 0.9], [73, 72, 0.7], [80, 44, 1.2], [87, 4, 0.8], [93, 62, 1], [97, 30, 0.7],
] as const;

/** Partículas que caen sin pausa. Con movimiento reducido quedan quietas, repartidas en el fondo. */
function Falling({ seconds, render, offset = 0, className }: { seconds: number; render: (index: number) => ReactNode; offset?: number; className?: string }) {
  return (
    <div
      className={cn("absolute inset-x-0 -top-full h-[200%] animate-sixa-fall motion-reduce:animate-none", className)}
      style={{ "--sixa-fall": `${seconds}s` } as CSSProperties}
    >
      {[0, 50].map((half) => SPOTS.map(([x, y, scale], index) => (
        <span key={`${half}-${index}`} className="absolute" style={{ left: `${(x + offset) % 100}%`, top: `${half + y / 2}%`, transform: `scale(${scale}) rotate(${index * 47}deg)` }}>
          {render(index)}
        </span>
      )))}
    </div>
  );
}

const flake = () => <span className="block h-1.5 w-1.5 rounded-full bg-white/85" />;
const confetti = (colors: readonly string[]) => function Confetti(index: number) {
  return <span className="block h-2.5 w-1.5 rounded-[1px]" style={{ background: colors[index % colors.length] }} />;
};
const LEAF_COLORS = ["#C8641E", "#8A4B22", "#F08A24", "#A8561F", "#E0A03A"];
const leaf = (index: number) => (
  <svg width="16" height="20" viewBox="-10 -14 20 28">
    <path d="M0 10C-11 5 -10 -6 0 -13C10 -6 11 5 0 10Z" fill={LEAF_COLORS[index % LEAF_COLORS.length]} />
    <path d="M0 14V-7" stroke="#5C3317" strokeWidth="1.500" />
  </svg>
);
const petal = (index: number) => <span className="block h-2 w-3 rounded-[100%_0]" style={{ background: index % 2 ? "#F9A8C0" : "#FFFFFF" }} />;

function Scene({ children }: { children: ReactNode }) {
  return <svg className="absolute inset-0 h-full w-full" viewBox="0 0 448 240" preserveAspectRatio="xMidYMax slice">{children}</svg>;
}

const snowGround = <path d="M0 214Q70 194 150 210T310 208T448 204V240H0Z" fill="#F4F7FD" />;

function Pine({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-6 0H6V-16H-6Z" fill="#6B3F1F" />
      <path d="M-40 -14L0 -66L40 -14Z" fill="#14693A" /><path d="M-32 -44L0 -92L32 -44Z" fill="#1A7D46" /><path d="M-23 -74L0 -114L23 -74Z" fill="#229455" />
      <path d="M-29 -25Q0 -14 25 -31M-20 -55Q0 -46 18 -60" fill="none" stroke="#FFD55A" strokeWidth="2.500" />
      {[[-18, -22, "#E8453C"], [8, -30, "#FFFFFF"], [24, -20, "#E8453C"], [-10, -54, "#FFFFFF"], [12, -58, "#E8453C"], [0, -84, "#FFC93C"]].map(([cx, cy, fill]) => <circle key={`${cx}`} cx={cx} cy={cy} r="4" fill={`${fill}`} />)}
      <path d="M0 -128l3.500 8 8.500 1-6.300 5.700 1.700 8.500-7.400-4.300-7.400 4.300 1.700-8.500-6.300-5.700 8.500-1Z" fill="#FFD55A" />
    </g>
  );
}

function Gift({ x, y, size, color, ribbon }: { x: number; y: number; size: number; color: string; ribbon: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect y={-size} width={size} height={size} rx="2" fill={color} /><rect x="-2" y={-size - 4} width={size + 4} height="9" rx="2" fill={color} stroke="#00000022" />
      <path d={`M${size / 2} 0V${-size - 4}`} stroke={ribbon} strokeWidth="5" />
      <path d={`M${size / 2} ${-size - 4}q-14 -13 -12 -2t12 2q14 -13 12 -2t-12 2`} fill={ribbon} />
    </g>
  );
}

function Firework({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke={color} strokeWidth="2.500" strokeLinecap="round">
      {Array.from({ length: 12 }, (_, i) => <g key={i} transform={`rotate(${i * 30})`}><path d={`M0 ${-r * 0.35}V${-r * (i % 2 ? 0.7 : 0.9)}`} /><circle cy={-r} r="1.500" fill={color} stroke="none" /></g>)}
    </g>
  );
}

function Egg({ x, y, color, detail, tilt = 0, scale = 1 }: { x: number; y: number; color: string; detail: string; tilt?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${scale})`}>
      <path d="M0 -20C9 -20 15 -4 15 4A15 15 0 0 1 -15 4C-15 -4 -9 -20 0 -20Z" fill={color} />
      <path d="M-14 -2l5 5 4.500-5 4.500 5 4.500-5 4.500 5 5-5" fill="none" stroke={detail} strokeWidth="2.500" />
      <path d="M-12 12Q0 17 12 12" fill="none" stroke={detail} strokeWidth="2.500" />
    </g>
  );
}

function Flower({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0V18" stroke="#1F7A3D" strokeWidth="2.500" />
      {[0, 72, 144, 216, 288].map((angle) => <ellipse key={angle} cy="-5" rx="3.500" ry="5" transform={`rotate(${angle})`} fill={color} />)}
      <circle r="3" fill="#FFC93C" />
    </g>
  );
}

function Pumpkin({ x, y, scale = 1, face = true }: { x: number; y: number; scale?: number; face?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-2 -38Q-2 -48 7 -50" fill="none" stroke="#3E7A34" strokeWidth="6" strokeLinecap="round" />
      <ellipse cx="-17" cy="-19" rx="17" ry="19" fill="#E0660F" /><ellipse cx="17" cy="-19" rx="17" ry="19" fill="#E0660F" /><ellipse cy="-19" rx="16" ry="20" fill="#FF7F1F" />
      {face ? <path d="M-17 -23L-11 -32L-5 -23ZM5 -23L11 -32L17 -23ZM-20 -15L-12 -11L-6 -14L0 -10L6 -14L12 -11L20 -15Q14 -2 0 -2T-20 -15Z" fill="#FFE27A" /> : null}
    </g>
  );
}

const bat = (x: number, y: number, scale: number) => (
  <path key={`${x}`} transform={`translate(${x} ${y}) scale(${scale})`} d="M0 -3L3 -8L5 -3Q14 -14 26 -8Q18 -5 18 2Q11 -2 8 4Q4 1 0 8Q-4 1 -8 4Q-11 -2 -18 2Q-18 -5 -26 -8Q-14 -14 -5 -3L-3 -8Z" fill="#160D30" />
);

function Kite({ x, y, tilt, colors }: { x: number; y: number; tilt: number; colors: readonly [string, string, string] }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      <path d="M0 24Q8 40 -2 52T4 80" fill="none" stroke="#FFFFFF" strokeWidth="1.500" opacity=".8" />
      <path d="M0 -24L-24 0L0 24Z" fill={colors[0]} /><path d="M0 -24L24 0L0 24Z" fill={colors[1]} /><path d="M0 -24L-12 -12H12Z" fill={colors[2]} />
    </g>
  );
}

function SeasonScene({ season, isoDate }: { season: SixaSeason; isoDate: string }) {
  switch (season) {
    case "NAVIDAD":
      return (
        <>
          <Scene>
            <path d="M0 6Q56 34 112 10T224 10T336 10T448 6" fill="none" stroke="#0B1D4D" strokeWidth="2" />
            {[14, 42, 70, 98, 128, 156, 184, 212, 240, 268, 296, 324, 352, 380, 408, 436].map((x, i) => <circle key={x} cx={x} cy={[13, 21, 22, 16, 9, 6, 6, 9, 11, 14, 14, 11, 9, 7, 8, 8][i]} r="4" fill={["#FFD55A", "#FF6B5E", "#7BE0A0", "#FFFFFF"][i % 4]} />)}
            {snowGround}
            <Pine x={98} y={222} /><Pine x={28} y={214} scale={0.6} /><Pine x={424} y={212} scale={0.65} />
            <Gift x={312} y={226} size={36} color="#D7263D" ribbon="#FFD55A" /><Gift x={352} y={230} size={26} color="#1E8E4E" ribbon="#FFFFFF" />
          </Scene>
          <Falling seconds={11} render={flake} /><Falling seconds={18} render={flake} offset={6} className="opacity-60" />
        </>
      );
    case "ANO_NUEVO":
      return (
        <>
          <Scene>
            <Firework x={84} y={92} r={36} color="#FFD55A" /><Firework x={358} y={84} r={34} color="#7BE0FF" /><Firework x={404} y={150} r={24} color="#FF8FB0" /><Firework x={28} y={150} r={22} color="#B79BFF" />
            <text x="106" y="172" textAnchor="middle" fontSize="38" fontWeight="800" fill="#FFD55A">{celebratedYear(isoDate)}</text>
            <path d="M0 240V214H22V200H44V218H64V194H86V212H104V204H128V220H150V226H298V212H320V198H340V216H362V190H384V210H406V202H430V216H448V240Z" fill="#001640" />
            <path d="M28 208h4M36 208h4M70 202h4M78 210h4M110 212h4M326 206h4M368 198h4M376 206h4M412 210h4" stroke="#FFD55A" strokeWidth="3" />
          </Scene>
          <Falling seconds={12} render={confetti(["#FFD55A", "#FF8FB0", "#7BE0FF", "#FFFFFF", "#B79BFF"])} />
        </>
      );
    case "PLAYA":
      return (
        <Scene>
          <circle cx="338" cy="84" r="24" fill="#FFD55A" /><circle cx="338" cy="84" r="34" fill="#FFD55A" opacity=".25" />
          <path d="M0 158H448V214H0Z" fill="#19A7CE" /><path d="M0 170q14-7 28 0t28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0" fill="none" stroke="#FFFFFF" strokeWidth="2.500" opacity=".7" />
          <path d="M0 200Q60 186 130 198T290 196T448 192V240H0Z" fill="#F6DDA6" />
          <path d="M84 222Q76 160 96 112" fill="none" stroke="#8A5A33" strokeWidth="9" strokeLinecap="round" />
          <path d="M96 112Q66 84 40 112Q66 102 96 112Q62 104 54 138Q74 114 96 112Q92 78 122 72Q104 92 96 112Q124 86 150 108Q122 104 96 112Q128 110 134 142Q118 118 96 112Z" fill="#1F9D55" stroke="#14693A" strokeWidth="1.500" strokeLinejoin="round" />
          <path d="M362 226L350 142" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          <path d="M302 162Q310 118 346 120T400 146Q352 140 302 162Z" fill="#E8453C" /><path d="M326 153Q332 122 346 120Q362 126 372 144Q348 146 326 153Z" fill="#FFFFFF" />
          <g transform="translate(320 220)"><circle r="14" fill="#FFFFFF" /><path d="M0 -14A14 14 0 0 1 12 -7L0 0ZM12 7A14 14 0 0 1 0 14L0 0Z" fill="#E8453C" /><path d="M-12 -7A14 14 0 0 1 0 -14L0 0ZM-12 7L0 0L0 14A14 14 0 0 1 -12 7Z" fill="#FFC93C" /></g>
          <path d="M284 50q7-8 13 0q6-8 13 0M112 62q6-7 11 0q5-7 11 0" fill="none" stroke="#FFFFFF" strokeWidth="2.500" strokeLinecap="round" />
        </Scene>
      );
    case "COLEGIO":
      return (
        <Scene>
          <rect x="22" y="52" width="404" height="142" rx="6" fill="#1D4D3E" stroke="#B07A45" strokeWidth="8" />
          <g fill="none" stroke="#FFFFFF" strokeWidth="2.500" strokeLinecap="round" strokeLinejoin="round" opacity=".85">
            <path d="M66 142L96 100L126 142Z" /><path d="M66 150H126M66 146v8M126 146v8" /><circle cx="374" cy="134" r="18" /><path d="M374 134H392M302 156H342M302 164H330" />
          </g>
          <g fill="#FFFFFF" fontWeight="700" opacity=".9"><text x="66" y="84" fontSize="20">A B C</text><text x="300" y="92" fontSize="20">2 + 2 = 4</text><text x="300" y="128" fontSize="17">¡Hola!</text></g>
          <path d="M0 208H448V240H0Z" fill="#8A5A33" /><path d="M0 208H448" stroke="#B07A45" strokeWidth="5" />
          <g stroke="#1A2145" strokeWidth="1.500"><rect x="58" y="196" width="78" height="14" rx="2" fill="#D7263D" /><rect x="66" y="182" width="66" height="14" rx="2" fill="#FFC93C" /><rect x="60" y="168" width="70" height="14" rx="2" fill="#2E6BFF" /></g>
          <g transform="translate(346 194)"><path d="M0 -12C-8 -18 -20 -12 -18 2C-16 14 -7 18 0 15C7 18 16 14 18 2C20 -12 8 -18 0 -12Z" fill="#E8453C" /><path d="M0 -12Q0 -20 5 -24" fill="none" stroke="#5C3317" strokeWidth="3" /><path d="M3 -18Q12 -26 18 -18Q10 -12 3 -18Z" fill="#3BAA5C" /></g>
        </Scene>
      );
    case "PASCUA":
      return (
        <>
          <Scene>
            <path d="M0 196Q90 160 200 194T448 180V240H0Z" fill="#2C9A56" /><path d="M0 216Q110 194 230 214T448 206V240H0Z" fill="#3FB56B" />
            <Flower x={34} y={196} color="#FFFFFF" /><Flower x={146} y={206} color="#F9A8C0" /><Flower x={300} y={202} color="#FFFFFF" /><Flower x={414} y={190} color="#F9A8C0" />
            <g transform="translate(96 224)">
              <path d="M-32 -26Q0 -92 32 -26" fill="none" stroke="#A66A35" strokeWidth="5" />
              <Egg x={-18} y={-30} color="#F58CB0" detail="#FFFFFF" tilt={-14} /><Egg x={18} y={-30} color="#7BC8F6" detail="#FFFFFF" tilt={14} /><Egg x={0} y={-34} color="#7A4524" detail="#FFE9A8" />
              <path d="M-38 -28H38L30 4H-30Z" fill="#C98B4E" stroke="#8A5A33" strokeWidth="2" /><path d="M-35 -17H35M-33 -6H33M-20 -28L-16 4M0 -28V4M20 -28L16 4" stroke="#8A5A33" strokeWidth="2" />
            </g>
            <Egg x={322} y={218} color="#FFC93C" detail="#E8453C" tilt={-10} scale={1.1} /><Egg x={358} y={220} color="#7A4524" detail="#F9A8C0" tilt={8} scale={1.2} /><Egg x={390} y={214} color="#B79BFF" detail="#FFFFFF" tilt={18} />
          </Scene>
          <Falling seconds={16} render={petal} />
        </>
      );
    case "OTONO":
      return (
        <>
          <Scene>
            <path d="M0 206Q110 186 230 204T448 196V240H0Z" fill="#7A4A26" />
            <path d="M86 212Q92 160 86 124M88 160L60 132M88 146L116 118" fill="none" stroke="#4A2A14" strokeWidth="9" strokeLinecap="round" />
            <g fill="#D9741E"><circle cx="58" cy="116" r="24" /><circle cx="90" cy="96" r="30" /><circle cx="122" cy="112" r="24" /></g><g fill="#F0A03A"><circle cx="72" cy="98" r="15" /><circle cx="110" cy="92" r="15" /><circle cx="50" cy="122" r="9" /></g>
            <path d="M376 206Q380 166 376 146" fill="none" stroke="#4A2A14" strokeWidth="7" strokeLinecap="round" /><g fill="#A8451F"><circle cx="360" cy="140" r="18" /><circle cx="380" cy="124" r="22" /><circle cx="398" cy="140" r="17" /></g><circle cx="374" cy="120" r="11" fill="#CF6A28" />
            {[[48, 222, 20], [70, 228, 80], [112, 224, -40], [140, 230, 30], [300, 226, 60], [324, 220, -20], [346, 230, 100], [398, 222, 10], [420, 230, -60]].map(([x, y, angle], i) => <path key={x} transform={`translate(${x} ${y}) rotate(${angle})`} d="M0 8C-9 4 -8 -5 0 -10C8 -5 9 4 0 8Z" fill={LEAF_COLORS[(i + 2) % 5]} />)}
          </Scene>
          <Falling seconds={13} render={leaf} />
        </>
      );
    case "INVIERNO":
      return (
        <>
          <Scene>
            <path d="M-20 170L60 92L108 140L150 108L230 190L300 104L352 150L396 116L470 180V240H-20Z" fill="#5B7FC4" /><path d="M60 92L40 112L56 108L66 118L78 110L84 117ZM300 104L282 124L296 120L308 128L322 124ZM150 108L138 118L150 118L160 122Z" fill="#FFFFFF" />
            {snowGround}
            <g fill="#C9D6EE"><path d="M44 84a15 15 0 0 1 4-29a20 20 0 0 1 38-5a17 17 0 0 1 24 13a11 11 0 0 1-2 21Z" /><path d="M306 86a14 14 0 0 1 3-27a19 19 0 0 1 36-5a16 16 0 0 1 24 12a11 11 0 0 1-2 20Z" /></g>
            <g transform="translate(98 220)"><circle cy="-16" r="21" fill="#FFFFFF" stroke="#C3CCDF" /><circle cy="-46" r="14" fill="#FFFFFF" stroke="#C3CCDF" /><path d="M-15 -36Q0 -28 15 -36V-30Q0 -22 -15 -30Z" fill="#2E6BFF" /><path d="M0 -46L15 -42L0 -41Z" fill="#FF7F1F" /><circle cx="-5" cy="-50" r="2" /><circle cx="5" cy="-50" r="2" /><circle cy="-20" r="2" /><circle cy="-11" r="2" /><path d="M-20 -22L-36 -36M20 -22L36 -36" stroke="#6B3F1F" strokeWidth="3" strokeLinecap="round" /><path d="M-15 -57H15M-9 -58V-72H9V-58Z" fill="#1A2145" stroke="#1A2145" strokeWidth="3" /></g>
            {[[338, 222, 0.75], [378, 216, 0.55]].map(([x, y, s]) => <g key={x} transform={`translate(${x} ${y}) scale(${s})`}><path d="M-5 0H5V-16H-5Z" fill="#6B3F1F" /><path d="M-38 -14L0 -66L38 -14ZM-30 -44L0 -92L30 -44ZM-22 -74L0 -112L22 -74Z" fill="#1C5E4A" /><path d="M-13 -48L0 -66L13 -48Q0 -40 -13 -48ZM-11 -76L0 -92L11 -76Q0 -68 -11 -76ZM-11 -94L0 -112L11 -94Q0 -86 -11 -94Z" fill="#FFFFFF" /></g>)}
          </Scene>
          <Falling seconds={2.4} offset={3} render={(index) => <span className="block h-5 w-0.5 rounded-full bg-[#CFE0FF]/80" style={{ transform: `rotate(${-index * 47}deg)` }} />} />
          <Falling seconds={12} render={flake} />
        </>
      );
    case "FIESTAS_PATRIAS":
      return (
        <>
          <Scene>
            <path d="M-20 190L50 122L96 160L140 116L214 196L292 112L340 156L390 124L470 190V240H-20Z" fill="#4A6FBF" /><path d="M50 122L34 138L48 135L58 142L70 138ZM140 116L126 130L140 128L150 134L156 133ZM292 112L276 129L290 127L302 134L314 132ZM390 124L377 134L390 134L402 138Z" fill="#FFFFFF" />
            <path d="M0 206Q110 190 230 204T448 198V240H0Z" fill="#3FA35F" />
            <path d="M0 4Q112 26 224 6T448 4" fill="none" stroke="#FFFFFF" strokeWidth="1.500" />
            {Array.from({ length: 17 }, (_, i) => <path key={i} transform={`translate(${8 + i * 27} ${[6, 10, 13, 14, 14, 13, 11, 8, 6, 5, 5, 5, 5, 5, 5, 5, 4][i]})`} d="M-9 0H9L0 17Z" fill={["#D52B1E", "#FFFFFF", "#2E6BFF"][i % 3]} />)}
            <Kite x={92} y={86} tilt={-14} colors={["#D52B1E", "#FFFFFF", "#2E6BFF"]} /><Kite x={352} y={84} tilt={16} colors={["#FFC93C", "#D52B1E", "#FFFFFF"]} />
            <g transform="translate(96 218)"><path d="M-34 -30L0 -56L34 -30Z" fill="#C98B4E" /><path d="M-38 -28L0 -58L38 -28" fill="none" stroke="#8A5A33" strokeWidth="5" strokeLinecap="round" /><path d="M-30 -28V6M30 -28V6" stroke="#8A5A33" strokeWidth="5" /><path d="M-30 -14H30V6H-30Z" fill="#D52B1E" /><path d="M-18 -14V6M-6 -14V6M6 -14V6M18 -14V6" stroke="#FFFFFF" strokeWidth="5" /></g>
            <g transform="translate(346 214) rotate(-28)"><path d="M-4 -58H4V-14H-4Z" fill="#6B3F1F" /><path d="M-6 -68H6V-56H-6Z" fill="#4A2A14" /><path d="M0 -26C-14 -28 -15 -12 -10 -6C-22 2 -18 22 0 22S22 2 10 -6C15 -12 14 -28 0 -26Z" fill="#D98A3D" stroke="#6B3F1F" strokeWidth="2" /><circle cy="-2" r="5" fill="#4A2A14" /><path d="M-1.500 -60V12M1.500 -60V12" stroke="#FFF3D6" strokeWidth=".8" /></g>
          </Scene>
          <Falling seconds={14} render={confetti(["#D52B1E", "#FFFFFF", "#6E95FF"])} />
        </>
      );
    case "HALLOWEEN":
      return (
        <Scene>
          <path d="M0 0H448V240H0Z" fill="#1B0F45" opacity=".55" />
          <circle cx="336" cy="88" r="32" fill="#FFE9A8" /><circle cx="326" cy="80" r="6" fill="#F0D488" /><circle cx="346" cy="98" r="8" fill="#F0D488" />
          {[[330, 62, 0.8], [384, 108, 0.7], [150, 66, 0.7], [78, 78, 0.9]].map(([x, y, s]) => bat(x, y, s))}
          <path d="M0 206Q110 188 230 206T448 198V240H0Z" fill="#120A2C" />
          <path d="M24 210V120M24 168L4 142M24 150L48 122M24 132L12 108" fill="none" stroke="#120A2C" strokeWidth="7" strokeLinecap="round" />
          <Pumpkin x={92} y={226} scale={1.15} /><Pumpkin x={138} y={228} scale={0.6} face={false} /><Pumpkin x={318} y={228} scale={0.75} />
          <g transform="translate(368 204)"><path d="M-20 14V-18A20 20 0 0 1 20 -18V14L13 7L7 14L0 7L-7 14L-13 7Z" fill="#FFFFFF" opacity=".95" /><ellipse cx="-7" cy="-18" rx="3" ry="4.500" /><ellipse cx="7" cy="-18" rx="3" ry="4.500" /><ellipse cy="-6" rx="4" ry="5" /></g>
          <path d="M448 150A70 70 0 0 0 400 240M448 180A44 44 0 0 0 420 240M448 240L392 176M448 240L404 160M448 240L386 206" fill="none" stroke="#FFFFFF" strokeWidth="1" opacity=".4" />
        </Scene>
      );
  }
}

export function SixaScene({ season, isoDate }: { season: SixaSeason; isoDate: string }) {
  return <div aria-hidden data-campana={season} className="pointer-events-none absolute inset-0 overflow-hidden"><SeasonScene season={season} isoDate={isoDate} /></div>;
}
