import { useEffect, useRef, useState } from "react";
import { teams } from "../../../packages/game-data/index.ts";
import { Portrait } from "./Portrait";
import {
  fresh,
  validSave,
  level,
  player,
  indices,
  grade,
  grades,
  rarity,
  tier,
  signature,
  type ClubSave,
} from "./club";
import "./hub.css";
type Data = {
  user: string | null;
  club: ClubSave | null;
  friends: string[];
  leaderboard: {
    username: string;
    wins: number;
    draws: number;
    losses: number;
    points: number;
  }[];
  status?: string;
};
export const hosted = !!document.querySelector(
  "meta[name=f9-api][content=enabled]",
);
const empty: Data = { user: null, club: null, friends: [], leaderboard: [] };
function local(key: string) {
  try {
    const c = JSON.parse(localStorage.getItem("f9.s3." + key) || "null");
    if (validSave(c)) return c;
  } catch {}
  return fresh();
}
async function request(path: string, body?: object): Promise<Data> {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  const v = await res.json();
  if (!res.ok) throw Error(v.error || "Server nicht erreichbar");
  return v;
}
export function useClub() {
  const [account, set] = useState<Data>(empty);
  const [c, update] = useState(() => local("guest"));
  const [loading, busy] = useState(hosted);
  const [note, notify] = useState("");
  const chain = useRef(Promise.resolve());
  function cache(v: ClubSave, user = account.user) {
    try {
      localStorage.setItem(
        "f9.s3." + (user ? "account." + user : "guest"),
        JSON.stringify(v),
      );
    } catch {
      notify(
        "Speicher nicht verfügbar. Fortschritt gilt nur für diese Sitzung.",
      );
    }
  }
  function commit(v: ClubSave) {
    update(v);
    cache(v);
    if (account.user)
      chain.current = chain.current
        .then(async () => {
          await request("club", { club: v });
        })
        .catch(() =>
          notify(
            "Synchronisierung fehlgeschlagen. Stand auf diesem Gerät gesichert.",
          ),
        );
  }
  async function auth(action: string, params?: object) {
    busy(true);
    notify("");
    try {
      await chain.current;
      const d = await request(action, params);
      if (
        d.user !== account.user ||
        action === "register" ||
        action === "login"
      ) {
        const saved = validSave(d.club)
          ? d.club
          : action === "register"
            ? c
            : local(d.user ? "account." + d.user : "guest");
        const next = d.user ? { ...saved, name: d.user } : saved;
        update(next);
        cache(next, d.user);
        if (d.user && !d.club) await request("club", { club: next });
      }
      set(d);
      if (d.status)
        notify(
          d.status === "pending"
            ? "Ergebnis eingereicht. Warte auf Bestätigung."
            : "Ergebnis bestätigt.",
        );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Keine Verbindung.");
    } finally {
      busy(false);
    }
  }
  useEffect(() => {
    cache(c, null);
    if (hosted) void auth("me");
  }, []);
  return { c, commit, account, loading, note, auth };
}
type Hub = ReturnType<typeof useClub>;
export function Profile({ hub }: { hub: Hub }) {
  const { c, account: d, commit, auth, loading, note } = hub;
  const [username, user] = useState(""),
    [password, pass] = useState("");
  const [nick, name] = useState(c.name);
  const [tab, go] = useState<"ranking" | "friends">("ranking");
  const valid = /^[a-zA-Z0-9_]{3,20}$/;
  const peers = c.rivals.map((p) => ({
    username: p.name,
    wins: p.w,
    draws: p.d,
    losses: p.l,
    points: p.w * 3 + p.d,
  }));
  const board = d.user
    ? d.leaderboard
    : peers.sort((a, b) => b.points - a.points);
  return (
    <section className="hub">
      <small className="tag">
        {d.user ? "Onlinekonto" : "Geräteprofil"} / LV {level(c.xp)}
      </small>
      <h2>{c.name}</h2>
      <div className="f9stats">
        {["Siege", "Remis", "Niederlagen"].map((x, i) => (
          <div key={x}>
            <strong>{c.record[i]}</strong>
            {x}
          </div>
        ))}
      </div>
      {!d.user && (
        <>
          <div className="join">
            <input
              aria-label="Spielername"
              value={nick}
              maxLength={20}
              onChange={(e) => name(e.target.value)}
            />
            <button
              className="soft"
              disabled={!valid.test(nick) || c.name === nick}
              onClick={() => commit({ ...c, name: nick })}
            >
              Speichern
            </button>
          </div>
          <small>3 bis 20 Zeichen · A–Z, 0–9 und _</small>
        </>
      )}
      {hosted &&
        (!d.user ? (
          <details>
            <summary>Konto anlegen oder anmelden</summary>
            <p>
              Neues Konto übernimmt deinen lokalen Club. Anmeldung lädt deinen
              gespeicherten Spielstand.
            </p>
            <input
              aria-label="Kontoname"
              autoComplete="username"
              placeholder="Kontoname"
              value={username}
              onChange={(e) => user(e.target.value)}
            />
            <input
              aria-label="Passwort"
              type="password"
              autoComplete="current-password"
              placeholder="Passwort · ab 8 Zeichen"
              value={password}
              onChange={(e) => pass(e.target.value)}
            />
            <div className="duo">
              {["login", "register"].map((k, i) => (
                <button
                  key={k}
                  className="soft"
                  disabled={
                    loading || !valid.test(username) || password.length < 8
                  }
                  onClick={() => {
                    void auth(k, { username, password });
                    pass("");
                    user("");
                  }}
                >
                  {i ? "Registrieren" : "Anmelden"}
                </button>
              ))}
            </div>
          </details>
        ) : (
          <div className="duo">
            <button
              className="soft"
              disabled={loading}
              onClick={() => auth("me")}
            >
              Aktualisieren
            </button>
            <button
              className="soft"
              disabled={loading}
              onClick={() => auth("logout", {})}
            >
              Abmelden
            </button>
          </div>
        ))}
      {note && <p role="status">{note}</p>}
      <nav className="tabs">
        <button aria-pressed={tab === "ranking"} onClick={() => go("ranking")}>
          {d.user ? "Rangliste" : "Rivalen"}
        </button>
        <button aria-pressed={tab === "friends"} onClick={() => go("friends")}>
          Freunde
        </button>
      </nav>
      {tab === "ranking" ? (
        <>
          <p>
            {d.user
              ? "Bestätigte Online-Partien"
              : "Deine Online-Gegner und ihre Bilanz gegen dich auf diesem Gerät"}{" "}
            · 3 Punkte pro Sieg, 1 pro Remis.
          </p>
          {board.length === 0 && <p>Noch keine gewerteten Duelle.</p>}
          {board.map((v, i) => (
            <div className="log" key={v.username}>
              <strong>
                {i + 1}. {v.username}
              </strong>
              <span>
                {v.wins} / {v.draws} / {v.losses}
              </span>
              <b>{v.points} P</b>
            </div>
          ))}
        </>
      ) : d.user ? (
        <>
          <div className="join">
            <input
              value={username}
              onChange={(e) => user(e.target.value)}
              placeholder="Kontoname"
            />
            <button
              className="soft"
              disabled={loading || !valid.test(username)}
              onClick={() => {
                auth("friends", { username });
                user("");
              }}
            >
              Hinzufügen
            </button>
          </div>
          {d.friends.map((username) => (
            <div key={username} className="log">
              {username}
              <button
                className="soft"
                onClick={() => auth("friends", { username, remove: true })}
              >
                Entfernen
              </button>
            </div>
          ))}
        </>
      ) : (
        <>
          <p>
            Markiere Online-Gegner nach dem Duell als Freunde. Namen und Liste
            gelten auf diesem Gerät.
          </p>
          {c.rivals.map((r) => (
            <div key={r.name} className="log">
              {r.name}
              <button
                className="soft"
                onClick={() =>
                  commit({
                    ...c,
                    rivals: c.rivals.map((p) =>
                      p === r ? { ...p, friend: !p.friend } : p,
                    ),
                  })
                }
              >
                {r.friend ? "★ Freund entfernen" : "+ Freund"}
              </button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

export function Collection({
  c,
  open,
  assign,
}: {
  c: ClubSave;
  open: () => void;
  assign: (i: number) => void;
}) {
  const [selected, select] = useState<number | null>(null),
    [filter, setFilter] = useState(-1);
  const all = indices
    .filter((i) => filter < 0 || grade(i) === filter)
    .sort(
      (a, b) =>
        Number(!!c.counts[b]) - Number(!!c.counts[a]) || grade(b) - grade(a),
    );
  if (selected !== null) {
    const n = selected,
      p = player(n),
      task = signature(n),
      copies = c.counts[n];
    return (
      <section className="hub">
        <button className="soft" onClick={() => select(null)}>
          ‹ Sammlung
        </button>
        <div className={"albumHero foilTier" + grade(n)}>
          <Portrait id={Math.floor(n / 12)} index={n % 12} />
          <strong>{p.skill}</strong>
          <small>
            {rarity(n)} · {teams[Math.floor(n / 12)].short}
          </small>
          <h2>{p.name}</h2>
        </div>
        <span className="tag">
          Stufe {tier(copies)} / 3 · {copies}× gezogen
        </span>
        <h3>
          {task
            ? task[0] + " +" + (1 + tier(copies))
            : "Rückhalt · +" + tier(copies) * 5 + " XP"}
        </h3>
        <p>
          {task
            ? "Auf dem Platz für " +
              task[0] +
              " bekommt " +
              p.name +
              " diesen Wertbonus gegen die CPU."
            : "Extra Club-XP für jedes CPU-Spiel ohne Gegentor mit diesem Torwart."}{" "}
          Stufen steigen bei 1, 2 und 4 Exemplaren. Im Duell gegen Freunde
          bleiben die Werte gleich.
        </p>
        <button className="primary" onClick={() => assign(n)}>
          {task ? "Auf Signaturplatz stellen" : "Club auswählen"}
        </button>
      </section>
    );
  }
  return (
    <section className="hub">
      <small className="tag">
        Saison 01 / {c.counts.filter(Boolean).length} von 36
      </small>
      <h2>Sammlung</h2>
      {(c.packs > 0 || c.pending.length > 0) && (
        <button className="primary" onClick={open}>
          {c.pending.length
            ? "Enthüllung fortsetzen"
            : "Pack öffnen · " + c.packs}
        </button>
      )}
      <nav className="tabs">
        {["Alle", ...grades].map((x, i) => (
          <button
            key={x}
            aria-pressed={filter === i - 1}
            onClick={() => setFilter(i - 1)}
          >
            {x}
          </button>
        ))}
      </nav>
      <div className="album">
        {all.map((i) =>
          c.counts[i] ? (
            <button
              key={i}
              onClick={() => {
                select(i);
                window.scrollTo(0, 0);
              }}
              className={"foilTier" + grade(i)}
            >
              <Portrait id={Math.floor(i / 12)} index={i % 12} />
              <strong>{player(i).skill}</strong>
              <b>{player(i).name}</b>
              <small>
                {rarity(i)} · LV {tier(c.counts[i])}
              </small>
            </button>
          ) : (
            <div className="unseen" key={i}>
              F9<small>№ {String(i + 1).padStart(2, "0")}</small>
            </div>
          ),
        )}
      </div>
    </section>
  );
}
