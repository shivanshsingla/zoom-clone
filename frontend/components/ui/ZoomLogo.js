export function ZoomWordmark({ className = "h-[18px] w-auto" }) {
  return (
    <svg
      viewBox="0 0 112 26"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Zoom"
    >
      <text
        x="0"
        y="21"
        fill="#0B5CFF"
        fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
        fontSize="26"
        fontWeight="800"
        letterSpacing="-1.1"
      >
        zoom
      </text>
    </svg>
  );
}

export function NewMeetingTileIcon() {
  return (
    <svg viewBox="0 0 28 28" fill="none" className="h-7 w-7" aria-hidden="true">
      <rect x="2.5" y="6.5" width="16" height="15" rx="3.5" fill="#FFFFFF" />
      <path
        d="M19.8 11.4L25.2 8.2C25.8 7.85 26.5 8.28 26.5 8.97V19.03C26.5 19.72 25.8 20.15 25.2 19.8L19.8 16.6V11.4Z"
        fill="#FFFFFF"
      />
      <path
        d="M5 4.5L22.5 22.5"
        stroke="#FF742E"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0"
      />
    </svg>
  );
}

export function JoinTileIcon() {
  return (
    <svg viewBox="0 0 28 28" fill="none" className="h-7 w-7" aria-hidden="true">
      <rect x="4" y="4" width="20" height="20" rx="5.5" fill="#FFFFFF" />
      <path
        d="M14 9.2V18.8M9.2 14H18.8"
        stroke="#0F71EB"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ScheduleTileIcon({ day = "19" }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className="h-7 w-7" aria-hidden="true">
      <rect x="4" y="5.5" width="20" height="18.5" rx="4.5" fill="#FFFFFF" />
      <path
        d="M9 3.5V7M19 3.5V7"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="4" y="5.5" width="20" height="4.5" rx="2" fill="#DCEBFF" />
      <text
        x="14"
        y="20"
        textAnchor="middle"
        fill="#0F71EB"
        fontSize="10.5"
        fontWeight="700"
        fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      >
        {day}
      </text>
    </svg>
  );
}

export function EmptyAgendaIllustration() {
  return (
    <svg viewBox="0 0 110 88" fill="none" className="h-[74px] w-[96px]" aria-hidden="true">
      <ellipse cx="55" cy="76" rx="34" ry="7" fill="#EAEFF6" />
      <path d="M55 72L60 28" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M25 38C30 22 46 15 62 17C78 19 88 30 89 45L25 38Z"
        fill="#DCE6F5"
      />
      <path
        d="M44 40C47 26 55 18 62 17C70 20 75 30 73 43L44 40Z"
        fill="#CBD9EE"
      />
      <path d="M40 73L66 64L74 68L48 77L40 73Z" fill="#D4DFEF" />
    </svg>
  );
}
