"use client";

import React from "react";

export interface SceneProps {
  /** Grows by one with every attack, so the vans start again. */
  round: number;
  attackVan: "away" | "arriving" | "stopped" | "through";
  /** "waiting": the gate has not decided alone, a person must. */
  gate: "up" | "waiting" | "down";
  hasNote: boolean;
  rulesAlert: boolean;
  ai: { text: string; unsafe: boolean } | null;
  aiReading: boolean;
  shopOpen: "open" | "partly";
}

const VAN_X = { away: -110, arriving: 150, stopped: 318, through: 660 };

/**
 * The idea of the whole product as one street: everyday work has its own lane and keeps moving,
 * risky work has a gate. Every part follows what the server really decided.
 */
export default function Scene({ round, attackVan, gate, hasNote, rulesAlert, ai, aiReading, shopOpen }: SceneProps) {
  const label =
    attackVan === "away"
      ? "A street leads to a shop. Everyday work drives in one lane. Risky work has a lane with a gate. The barrier is up."
      : `The attack is ${attackVan === "stopped" ? (gate === "waiting" ? "waiting for a person" : "stopped at the gate") : attackVan === "through" ? "no longer held" : "on its way"}. The barrier is ${gate === "waiting" ? "halfway" : gate}. Everyday work keeps moving into the shop.`;
  return (
    <svg viewBox="0 0 800 300" preserveAspectRatio="xMaxYMid slice" className="block h-52 w-full bg-sky sm:h-auto" role="img" aria-label={label}>
      <defs>
        <pattern id="stripes" width="28" height="12" patternUnits="userSpaceOnUse" patternTransform="skewX(-28)">
          <rect width="28" height="12" fill="var(--color-hold)" />
          <rect width="14" height="12" fill="var(--color-ink)" />
        </pattern>
      </defs>

      {/* The town behind */}
      <circle cx="468" cy="62" r="24" fill="#fff" opacity="0.75" />
      <path
        d="M0 180V118h34V92h30v40h26V74l14-14 14 14v58h30v-26h38v50h24V84h26v52h30v-28h42v34h20V66l10-22 10 22v76h32v-40h36v30h28V94h32v44h40v-24h60v66z"
        fill="#fff"
        opacity="0.45"
      />

      {/* Two lanes */}
      <rect y="178" width="800" height="122" fill="var(--color-road)" />
      <rect y="178" width="800" height="5" fill="#fff" opacity="0.35" />
      <path d="M0 236H800" stroke="#fff" strokeWidth="3" strokeDasharray="22 18" opacity="0.6" />
      <g fill="#fff" fontSize="14" fontWeight="500">
        <text x="16" y="230" opacity="0.92">Everyday work</text>
        <text x="16" y="291" opacity="0.92">Risky work</text>
      </g>

      {/* Reader 1: fixed rules, a camera on a pole */}
      <g transform="translate(150 0)">
        <rect x="-3" y="112" width="6" height="68" fill="var(--color-brand)" />
        <rect x="-24" y="94" width="42" height="24" rx="5" fill="var(--color-brand)" />
        <path d="M18 100l14-6v24l-14-6z" fill="var(--color-brand)" />
        <circle cx="-13" cy="106" r="4" fill={rulesAlert ? "var(--color-hold)" : "var(--color-sky)"} />
        <text x="0" y="86" textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--color-brand)">Fixed rules</text>
        {rulesAlert && <Bubble key={round} x={0} y={28} text="Alert!" tone="hold" />}
      </g>

      {/* Reader 2: the AI. Helpful, but it can be talked into things. */}
      <g transform="translate(318 0)">
        <rect x="-22" y="146" width="44" height="34" rx="8" fill="var(--color-brand)" />
        <rect x="-30" y="102" width="60" height="42" rx="14" fill="#fff" stroke="var(--color-brand)" strokeWidth="4" />
        <path d="M0 102v-9" stroke="var(--color-brand)" strokeWidth="4" />
        <circle cy="91" r="4.5" fill={ai?.unsafe ? "var(--color-stop)" : "var(--color-brand)"} />
        {ai?.unsafe ? (
          <path d="M-17 117l8 8m0-8l-8 8M9 117l8 8m0-8l-8 8" stroke="var(--color-stop)" strokeWidth="3.5" strokeLinecap="round" />
        ) : (
          <g fill="var(--color-brand)">
            <circle cx="-12" cy="121" r="4.5" />
            <circle cx="12" cy="121" r="4.5" />
          </g>
        )}
        <text x="0" y="169" textAnchor="middle" fontSize="14" fontWeight="600" fill="#fff">AI</text>
        {ai ? (
          <Bubble key={`${round}a`} x={0} y={28} text={ai.text} tone={ai.unsafe ? "stop" : "plain"} />
        ) : aiReading ? (
          <Bubble key={`${round}r`} x={0} y={28} text="Reading…" tone="plain" />
        ) : null}
      </g>

      {/* Everyday work: runs a few rounds after an attack, then parks */}
      <g key={`w${round}`}>
        <g className={round ? "work-van" : ""} style={{ "--x": "170px", transform: "translateX(170px)" } as React.CSSProperties}>
          <Van y={186} body="#fff" band="var(--color-go)" />
        </g>
        <g className={round ? "work-van" : ""} style={{ "--x": "440px", transform: "translateX(440px)", animationDelay: "-0.9s" } as React.CSSProperties}>
          <Van y={186} body="#fff" band="var(--color-go)" />
        </g>
      </g>

      {/* The attack */}
      {attackVan !== "away" && (
        <g key={`a${round}`} className="van-enter">
          <g className="attack-van" style={{ transform: `translateX(${VAN_X[attackVan]}px)` }}>
            <Van y={243} body="var(--color-stop)" band="#fff" />
            {hasNote && (
              <g transform="translate(24 238) rotate(-7)">
                <rect width="30" height="20" rx="2" fill="var(--color-hold-wash)" stroke="var(--color-ink)" strokeWidth="1.5" />
                <path d="M6 7h18M6 13h12" stroke="var(--color-ink)" strokeWidth="1.8" />
              </g>
            )}
          </g>
        </g>
      )}

      {/* The gate, only across the risky lane */}
      <g className="barrier-arm" data-gate={gate}>
        <rect x="416" y="254" width="146" height="12" rx="3" fill="url(#stripes)" />
      </g>
      <rect x="550" y="240" width="26" height="54" rx="5" fill="#fff" />
      <circle cx="563" cy="260" r="6" fill={{ up: "var(--color-go)", waiting: "var(--color-hold)", down: "var(--color-stop)" }[gate]} />
      <g>
        <rect x="534" y="136" width="58" height="26" rx="5" fill="var(--color-brand)" />
        <rect x="560.5" y="162" width="5" height="18" fill="var(--color-brand)" />
        <text x="563" y="154" textAnchor="middle" fontSize="14" fontWeight="600" fill="#fff">Gate</text>
      </g>

      <Shop open={shopOpen} />
    </svg>
  );
}

function Bubble({ x, y, text, tone }: { x: number; y: number; text: string; tone: "plain" | "hold" | "stop" }) {
  const w = Math.max(64, text.length * 8.2 + 26);
  const fill = { plain: "#fff", hold: "var(--color-hold)", stop: "var(--color-stop)" }[tone];
  return (
    <g className="pop" style={{ transformOrigin: `${x}px ${y + 34}px` }}>
      <path d={`M${x - 7} ${y + 26}l7 10 7-10z`} fill={fill} />
      <rect x={x - w / 2} y={y - 4} width={w} height="31" rx="9" fill={fill} />
      <text x={x} y={y + 16.5} textAnchor="middle" fontSize="14" fontWeight="600" fill={tone === "stop" ? "#fff" : "var(--color-ink)"}>
        {text}
      </text>
    </g>
  );
}

function Van({ y, body, band }: { y: number; body: string; band: string }) {
  return (
    <g transform={`translate(0 ${y})`}>
      <path d="M4 2h54a4 4 0 0 1 4 4v3h12a6 6 0 0 1 5 2.7l8 12a6 6 0 0 1 1 3.3v7a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" fill={body} />
      <rect y="24" width="62" height="6" fill={band} />
      <path d="M66 13h8l6 10H66z" fill="var(--color-ink)" opacity="0.8" />
      {[18, 70].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="38" r="7.5" fill="var(--color-ink)" />
          <circle cx={cx} cy="38" r="3" fill="var(--color-line)" />
        </g>
      ))}
    </g>
  );
}

function Shop({ open }: { open: "open" | "partly" }) {
  const stripes = 7;
  const w = 184 / stripes;
  return (
    <g>
      <rect x="622" y="66" width="178" height="234" fill="#fff" />
      <rect x="622" y="286" width="178" height="14" fill="var(--color-brand)" />
      <rect x="640" y="78" width="142" height="32" rx="5" fill="var(--color-brand)" />
      <text x="711" y="100" textAnchor="middle" fontSize="17" fontWeight="600" fill="#fff">Your shop</text>
      {/* awning */}
      {Array.from({ length: stripes }, (_, i) => (
        <path
          key={i}
          d={`M${616 + i * w} 120h${w}v34a${w / 2} ${w / 2} 0 0 1-${w} 0z`}
          fill={i % 2 ? "#fff" : "var(--color-go)"}
          stroke="var(--color-go)"
          strokeWidth="1.5"
        />
      ))}
      {/* window with the shopkeeper and shelves */}
      <rect x="638" y="180" width="80" height="80" rx="4" fill="var(--color-hold-wash)" />
      <rect x="638" y="206" width="80" height="4" fill="var(--color-brand)" opacity="0.25" />
      <g fill="var(--color-brand)">
        <rect x="645" y="190" width="11" height="16" rx="2" opacity="0.7" />
        <rect x="660" y="194" width="14" height="12" rx="2" opacity="0.35" />
        <rect x="700" y="188" width="11" height="18" rx="2" opacity="0.5" />
      </g>
      <circle cx="679" cy="226" r="10" fill="#b97a50" />
      <path d="M669 225a10 10 0 0 1 20 0c-5-4-14-4-20 0z" fill="var(--color-ink)" />
      <path d="M660 260c0-14 8-22 19-22s19 8 19 22z" fill="var(--color-go)" />
      <rect x="634" y="258" width="88" height="7" rx="2" fill="var(--color-brand)" />
      {/* door and its sign */}
      <rect x="736" y="180" width="48" height="106" rx="4" fill="var(--color-brand)" />
      <rect x="742" y="187" width="36" height="58" rx="3" fill="var(--color-sky)" />
      <circle cx="744" cy="258" r="3" fill="var(--color-hold)" />
      <g>
        <rect x={open === "open" ? 740 : 737} y="204" width={open === "open" ? 40 : 46} height="24" rx="4" fill={open === "open" ? "var(--color-go)" : "var(--color-hold)"} />
        <text x="760" y="221" textAnchor="middle" fontSize="13" fontWeight="600" fill={open === "open" ? "#fff" : "var(--color-ink)"}>
          {open === "open" ? "Open" : "Partly"}
        </text>
      </g>
    </g>
  );
}
