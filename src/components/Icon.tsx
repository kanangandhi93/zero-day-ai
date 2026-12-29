import React from "react";

/** A small icon set drawn for this app: 24 by 24, one line weight. */
const PATHS = {
  talk: "M4 5h16v11H11l-5 4v-4H4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6",
  trap: "M12 3v8a3.5 3.5 0 1 1-7 0M9 4.5h6M17.5 13a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17.5 18v3",
  key: "M8 11.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12.7 20 4M16 8l3 3",
  server: "M4 4.5h16v6H4zM4 13.5h16v6H4zM7.5 7.5h.01M7.5 16.5h.01M11 7.5h5M11 16.5h5",
  shop: "M4 10v10h16V10M3 9l2-5h14l2 5c0 1.5-1 2.5-2.3 2.5S16.5 10.5 16.5 9c0 1.5-1 2.5-2.25 2.5S12 10.5 12 9c0 1.5-1 2.5-2.25 2.5S7.5 10.5 7.5 9c0 1.5-1 2.5-2.2 2.5S3 10.5 3 9zM10 20v-5h4v5",
  chart: "M5 20V11M12 20V4M19 20v-6",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  bell: "M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  spark: "M7 8h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM12 8V4.5M9.5 13h.01M14.5 13h.01M10 16h4",
  gate: "M5 21V8h3v13M8 11h13M12 11l-1.5 3M17 11l-1.5 3M3.5 21h6",
  log: "M6 3.5h9l3.5 3.5v13.5H6zM9 9h4M9 13h6.5M9 17h6.5",
  pay: "M3.5 6h17v12h-17zM3.5 10h17M7 14.5h4",
  download: "M12 4v11M7.5 11 12 15.5 16.5 11M4.5 20h15",
  bank: "M4 9.5 12 4l8 5.5zM6 10v7M10 10v7M14 10v7M18 10v7M4 20h16",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  orders: "M5 8h14l-1 12.5H6zM9 10.5V7a3 3 0 0 1 6 0v3.5",
} as const;
export type IconName = keyof typeof PATHS;

export default function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
