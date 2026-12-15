type LuluProps = {
  variant?: "sitting" | "peek" | "walking";
  className?: string;
  label?: string;
};

export function Lulu({ variant = "sitting", className = "", label = "噜噜，一只银虎斑缅因猫" }: LuluProps) {
  const peek = variant === "peek";
  return (
    <svg
      className={`lulu lulu--${variant} ${className}`}
      viewBox={peek ? "155 20 450 380" : "145 15 545 490"}
      role="img"
      aria-label={label}
      fill="none"
      stroke="#172949"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="5.5"
    >
      <use href={peek ? "/lulu.svg#head" : "/lulu.svg#kitten"} />
    </svg>
  );
}
