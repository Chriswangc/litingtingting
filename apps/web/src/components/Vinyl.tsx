import { trackNumber } from "@/lib/tracks";

export function Vinyl({ index }: { index: number }) {
  return (
    <span className="pressing" aria-hidden="true">
      <svg viewBox="0 0 600 600" fill="currentColor" textAnchor="middle">
        <circle cx="300" cy="300" r="96" stroke="currentColor" fill="none" strokeWidth="0.8" />
        <text x="301" y="261" fontSize="32" fontWeight="700" letterSpacing="2">
          LI TING
        </text>
        <text x="301" y="278" fontSize="10" fontWeight="700" letterSpacing="2">
          TEAM SII
        </text>
        <path d="M211 300h35m108 0h35" stroke="currentColor" />
        <text x="266" y="304" fontSize="10">
          33 ⅓
        </text>
        <text x="334" y="304" fontSize="10">
          STEREO
        </text>
        <text x="300" y="359" fontSize="42" fontWeight="600">
          {trackNumber(index)}
        </text>
        <text x="301" y="375" fontSize="9" letterSpacing="2">
          SNH48
        </text>
        <circle cx="300" cy="300" r="8" fill="#151410" stroke="#ffe89a" strokeWidth="2" />
        <circle cx="300" cy="301" r="5.8" fill="#f5f3eb" />
      </svg>
    </span>
  );
}
