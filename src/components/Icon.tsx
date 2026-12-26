const paths = {
  arrow: "M3 12h18m-8-8 8 8-8 8",
  diagonal: "M5 19 19 5M5 5h14v14",
  down: "M12 2v20m-8-8 8 8 8-8",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list: "M2 5h20M2 12h20M2 19h20",
  close: "M4 4l16 16M4 20 20 4",
  menu: "M2 8h20M2 16h20",
  play: "M7 4 20 12 7 20Z",
  pause: "M6 4h4v16H6zm8 0h4v16h-4z",
  copy: "M8 8h12v13H8zM4 16H3V3h12v1",
  check: "M3 12l6 6 12-12",
  expand: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
  pin: "M7 3h10M9 3l-1 8-3 3v1h14v-1l-3-3-1-8M12 15v7",
};

export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  const solid = name === "play" || name === "pause" || name === "grid";
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={solid ? "currentColor" : "none"}
      stroke={solid ? "none" : "currentColor"}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Star() {
  return (
    <svg className="star" aria-hidden="true" viewBox="0 0 40 40">
      {Array.from({ length: 6 }, (_, i) => (
        <path
          key={i}
          transform={`rotate(${i * 30} 20 20)`}
          d="M17.5 0h5v40h-5z"
          fill="currentColor"
        />
      ))}
    </svg>
  );
}
