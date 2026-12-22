import src from "./squad.webp";
export function Portrait({ id, index }: { id: number; index: number }) {
  const n = id * 12 + index;
  return (
    <span
      aria-hidden="true"
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        backgroundImage: "url(" + src + ")",
        backgroundSize: "603% 603%",
        backgroundPosition: (n % 6) * 20 + "% " + Math.floor(n / 6) * 20 + "%",
      }}
    />
  );
}
