import { dayKey, type ClubSave } from "./club";
export function Daily({ club }: { club: ClubSave }) {
  const n = club.daily?.day === dayKey() ? club.daily.games : 0;
  return (
    <section style={{ padding: "12px 0", fontSize: 13, color: "#bacee1" }}>
      <strong style={{ color: "var(--acid)", float: "right" }}>
        {n === 3 ? "✓ +30 XP" : n + "/3"}
      </strong>
      {n === 3 ? "Tagesziel erreicht" : "Heute 3 Partien spielen · +30 XP"}
      <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 4,
              background: i <= n ? "var(--acid)" : "var(--edge)",
            }}
          />
        ))}
      </div>
    </section>
  );
}
