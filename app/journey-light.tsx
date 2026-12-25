export function JourneyLight({ lantern = false }: { lantern?: boolean }) {
  return (
    <svg
      className={lantern ? "journey-light lantern-light" : "journey-light clear-light"}
      width={lantern ? 76 : 96}
      height={lantern ? 76 : 96}
      viewBox="0 0 96 96"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {lantern ? (
        <g strokeWidth="2">
          <circle cx="48" cy="14" r="8" />
          <path
            fill="var(--journey-night)"
            d="M22 34 41 21H55L74 34 69 38H27Z M28 38H68L64 73H32Z M32 73H64L70 81H26Z"
          />
          <path d="M39 38 41 73 M57 38 55 73 M33 30H63 M32 85H64" />
        </g>
      ) : (
        <g>
          <circle
            cx="48"
            cy="48"
            r="37"
            strokeDasharray="51 7"
            transform="rotate(6 48 48)"
            opacity=".7"
          />
          <path d="M22 22 74 74 M74 22 22 74" opacity=".55" />
          <path
            d="M48 2 51 8 48 14 45 8Z M48 82 51 88 48 94 45 88Z M2 48 8 45 14 48 8 51Z M82 48 88 45 94 48 88 51Z"
            fill="currentColor"
          />
        </g>
      )}
      <g transform={lantern ? "translate(48 55) scale(.5)" : "translate(48 48)"}>
        <g className="journey-flame">
          <path fill="#efbb59" d="M0 -32Q4 -4 29 0Q4 4 0 32Q-4 4 -29 0Q-4 -4 0 -32Z" />
          <path fill="#fffbe4" stroke="none" d="M0 -20 5 -5 18 0 5 5 0 20 -5 5 -18 0 -5 -5Z" />
        </g>
      </g>
      <path
        fill="currentColor"
        d="M13 17 15 22 19 23 15 24 13 29 11 24 7 23 11 22Z M82 62 84 68 89 70 84 72 82 78 80 72 75 70 80 68Z"
      />
    </svg>
  );
}
