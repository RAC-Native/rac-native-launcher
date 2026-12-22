import { useEffect, useState } from "react";
import { MysteryPlanet, Planet } from "../components/Planet";
import { Footer, Icon } from "../components/Footer";
import { focusFirst, usePad } from "../nav";
import {
  api,
  planetFor,
  playtime,
  reachedPlanets,
  stateOf,
  type Ctx,
} from "../state";
import { rumble } from "../input";
import { gt, useT } from "../prefs";
import { addToSteam } from "../steam";
import { useCompact } from "../layout";

export function Library({ ctx }: { ctx: Ctx }): React.JSX.Element {
  const t = useT();
  const { games, statuses, updates, tasks, selected } = ctx;
  const g = games.find((x) => x.id === selected) ?? games[0];
  const s = statuses[g.id];
  const u = updates[g.id];
  const task = tasks[g.id];
  const st = stateOf(t, g, s, u, task);
  const current = planetFor(g, s);
  const reached = reachedPlanets(g, s);
  const [preview, setPreview] = useState<string | null>(null);
  const compact = useCompact();
  const [swipeX, setSwipeX] = useState<number | null>(null);
  const shown = g.planets.find((p) => p.id === preview) ?? current;
  const pct =
    s?.progress?.percent ??
    Math.round((reached.length / Math.max(1, g.planets.length)) * 100);

  useEffect(() => setPreview(null), [g.id]);
  useEffect(() => focusFirst(), []);

  const step = (d: number): void => {
    const i = games.findIndex((x) => x.id === g.id);
    ctx.select(games[(i + d + games.length) % games.length].id);
  };

  const primary = async (): Promise<void> => {
    if (g.status === "planned") return;
    if (task && !task.done)
      return ctx.go(task.kind === "install" ? "install" : "update");
    if (!s?.built) return ctx.go("install");
    try {
      rumble("launch");
      await api.launch(g.id);
      if (s.devPlay) ctx.toast(t("lib.devStarted", { game: g.title }));
    } catch (e) {
      ctx.toast((e as Error).message);
    }
  };

  const open = async (what: "saves" | "game"): Promise<void> => {
    try {
      await api.open(g.id, what);
    } catch (e) {
      ctx.toast((e as Error).message);
    }
  };

  usePad(
    (a) => {
      if (a === "l1") step(-1);
      else if (a === "r1") step(1);
      else if (a === "y" && g.status === "available") ctx.go("settings");
      else if (a === "x" && s?.built && !s.devPlay) ctx.go("update");
    },
    { holdQuits: true },
  );

  const action =
    g.status === "planned"
      ? t("st.planned")
      : task && !task.done
        ? t("lib.showProgress")
        : s?.running
          ? t("st.running")
          : s?.built
            ? t("lib.launch")
            : t("lib.install");
  const p = s?.progress;
  const stateLine = p?.planet
    ? `${t("lib.lastPlayed")} · ${p.planet_name ?? current.name}${p.slot ? ` · ${t("lib.slot", { n: p.slot })}` : ""}${p.playtime_s ? ` · ${playtime(p.playtime_s)}` : ""}`
    : st.text;

  const buttons = (
    <div className="row" style={{ marginTop: 4 }}>
      <button
        className="btn primary"
        data-nav
        data-autofocus
        data-sound={
          s?.built && !s.running && !(task && !task.done) ? "launch" : undefined
        }
        disabled={g.status === "planned" || !!s?.running}
        onClick={() => void primary()}
      >
        {g.status !== "planned" && <Icon name="play" size={16} />}
        {action}
      </button>
      {g.status === "available" && (
        <>
          <button
            className="btn icon"
            data-nav
            aria-label={t("lib.saves")}
            title={t("lib.saves")}
            onClick={() => void open("saves")}
            disabled={!s?.dir && !g.saves?.startsWith("data:")}
          >
            <Icon name="saves" />
          </button>
          <button
            className="btn icon"
            data-nav
            aria-label={t("lib.gameFolder")}
            title={t("lib.gameFolder")}
            onClick={() => void open("game")}
            disabled={!s?.dir}
          >
            <Icon name="folder" />
          </button>
          <button
            className="btn icon"
            data-nav
            aria-label={t("lib.settings")}
            title={t("lib.settings")}
            onClick={() => ctx.go("settings")}
          >
            <Icon name="sliders" />
          </button>
          <button
            className="btn icon"
            data-nav
            aria-label={t("steam.add")}
            title={t("steam.add")}
            onClick={() => void addToSteam(ctx, g.id)}
            disabled={!s?.built}
          >
            <Icon name="steam" />
          </button>
        </>
      )}
    </div>
  );

  if (compact) {
    const upd = g.status === "available" && s?.built && !s.devPlay ? u : undefined;
    return (
      <div className="screen library tl">
        <div className="tl-main">
          <nav className="tl-rail" aria-label={t("lib.games")}>
            {games.map((x) => {
              const xs = stateOf(
                t,
                x,
                statuses[x.id],
                updates[x.id],
                tasks[x.id],
              );
              return (
                <button
                  key={x.id}
                  data-nav
                  className={
                    "tl-card" +
                    (x.id === g.id ? " on" : "") +
                    (x.status === "planned" ? " planned" : "")
                  }
                  aria-pressed={x.id === g.id}
                  onClick={() => ctx.select(x.id)}
                >
                  <span className="tl-pl">
                    {x.status === "planned" ? (
                      <MysteryPlanet size={40} mark={0.7} />
                    ) : (
                      <Planet
                        look={planetFor(x, statuses[x.id])}
                        size={40}
                        spin={x.id === g.id ? 24 : 0}
                      />
                    )}
                  </span>
                  <span className="tl-txt">
                    <span className="name">{x.title}</span>
                    <span className="st" style={{ color: xs.tone }}>
                      {xs.text}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* (a swipe sideways changes the chapter) */}
          <section
            className="tl-hero"
            onPointerDown={(e) => setSwipeX(e.clientX)}
            onPointerUp={(e) => {
              if (swipeX !== null && Math.abs(e.clientX - swipeX) > 70)
                step(e.clientX < swipeX ? 1 : -1);
              setSwipeX(null);
            }}
            onPointerCancel={() => setSwipeX(null)}
          >
            <div className="tl-planet" aria-hidden="true">
              <div
                className="glow"
                key={"g" + shown.id}
                style={{
                  background:
                    g.status === "planned" ? "#3EC0F0" : shown.colors[4],
                }}
              />
              <div className="pl-enter" key={shown.id}>
                {g.status === "planned" ? (
                  <MysteryPlanet size={360} spin={70} />
                ) : (
                  <Planet look={shown} size={360} spin={70} />
                )}
              </div>
            </div>
            <div className="tl-info fade-up" key={"i" + g.id}>
              <span className="kicker" style={{ color: g.accent }}>
                {gt(g, g.kicker)}
              </span>
              <h1 className="title">{g.title}</h1>
              <div className="row tl-chips">
                {g.chips.map((c) => (
                  <span className="chip" key={c}>
                    {gt(g, c)}
                  </span>
                ))}
              </div>
              {g.status !== "planned" && (
                <div className="row" style={{ fontWeight: 500 }}>
                  <span className="dot" style={{ background: st.tone }} />
                  {stateLine}
                  {p?.planet && st.text !== t("st.ready") && (
                    <span className="muted">· {st.text}</span>
                  )}
                </div>
              )}
              {buttons}
              {upd?.available && (
                <div>
                  <button
                    className="btn"
                    data-nav
                    onClick={() => ctx.go("update")}
                  >
                    {upd.commits.length > 0
                      ? t("lib.seeAll", { n: upd.commits.length })
                      : t("lib.update")}
                  </button>
                </div>
              )}
              {upd && !upd.available && (
                <span className="tl-note">
                  {upd.error
                    ? t("upd.unreachableRepo")
                    : `${t("upd.upToDate")}${upd.version || upd.head ? ` · ${upd.version ?? upd.head}` : ""}`}
                </span>
              )}
              {g.status === "planned" && (
                <>
                  <span className="tl-note">{t("lib.roadmapText")}</span>
                  <div>
                    <button
                      className="btn"
                      data-nav
                      onClick={() =>
                        window.open("https://github.com/RAC-Native", "_blank")
                      }
                    >
                      {t("lib.follow")}
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
        <Footer
          hints={[
            ...(g.status === "planned"
              ? []
              : [
                  {
                    act: "confirm" as const,
                    text: s?.built ? t("lib.launch") : t("lib.install"),
                  },
                ]),
            { act: "shoulders" as const, text: t("lib.setCourse") },
          ]}
        />
      </div>
    );
  }

  return (
    <div className="screen library">
      <div className="stage">
        <section className="hero-info fade-up" key={"i" + g.id}>
          <span className="kicker" style={{ color: g.accent }}>
            {gt(g, g.kicker)}
          </span>
          <h1 className="title">{g.title}</h1>
          <div className="row">
            {g.chips.map((c) => (
              <span className="chip" key={c}>
                {gt(g, c)}
              </span>
            ))}
          </div>
          {g.status !== "planned" && (
            <div className="row" style={{ fontWeight: 500 }}>
              <span className="dot" style={{ background: st.tone }} />
              {stateLine}
              {p?.planet && st.text !== t("st.ready") && (
                <span className="muted">· {st.text}</span>
              )}
            </div>
          )}
          {buttons}

          {g.status === "available" && s?.built && !s.devPlay && (
            <div className="panel transmissions">
              <span className="label" style={{ color: "var(--cyan)" }}>
                {t("lib.transmissions")}
              </span>
              {!u && <div className="item muted">{t("lib.checking")}</div>}
              {u && !u.available && (
                <div className="item muted">
                  {u.error
                    ? t("upd.unreachableRepo")
                    : `${t("upd.upToDate")}${u.version || u.head ? ` · ${u.version ?? u.head}` : ""}`}
                </div>
              )}
              {u?.commits.slice(0, 3).map((c) => (
                <div className="item" key={c.hash}>
                  <span className="h">{c.hash}</span>
                  <span>{c.subject}</span>
                </div>
              ))}
              {u && u.commits.length === 0 && u.rebuildDue.length > 0 && (
                <div className="item">
                  <span className="h">SETUP</span>
                  <span>{t("lib.rebuildDue", { what: u.rebuildDue[0] })}</span>
                </div>
              )}
              {u?.available && (
                <div>
                  <button
                    className="btn small"
                    data-nav
                    onClick={() => ctx.go("update")}
                  >
                    {u.commits.length > 3
                      ? t("lib.seeAll", { n: u.commits.length })
                      : t("lib.update")}
                  </button>
                </div>
              )}
            </div>
          )}
          {g.status === "planned" && (
            <div className="panel transmissions">
              <span className="label" style={{ color: "var(--cyan)" }}>
                {t("lib.roadmap")}
              </span>
              <div className="item muted">{t("lib.roadmapText")}</div>
              <div>
                <button
                  className="btn small"
                  data-nav
                  onClick={() =>
                    window.open("https://github.com/RAC-Native", "_blank")
                  }
                >
                  {t("lib.follow")}
                </button>
              </div>
            </div>
          )}
        </section>

        <div
          className={
            "hero-side" + (reached.length > 0 || pct > 0 ? " with-reached" : "")
          }
        >
          <div className="hero-label fade-up" key={"l" + shown.id}>
            {g.status === "planned"
              ? t("lib.uncharted")
              : `${shown.name.toUpperCase()} · ${shown.system}`}
          </div>
          <div className="hero-planet">
            <div
              className="glow"
              key={"g" + shown.id}
              style={{
                background:
                  g.status === "planned" ? "#3EC0F0" : shown.colors[4],
              }}
            />
            <div className="orbit" />
            <div className="sat" />
            <div className="pl-enter" key={shown.id}>
              {g.status === "planned" ? (
                <MysteryPlanet size={360} spin={70} />
              ) : (
                <Planet look={shown} size={360} spin={70} />
              )}
            </div>
          </div>
          {(reached.length > 0 || pct > 0) && (
            <div className="reached">
              <span className="label">
                {t("lib.explored", { pct })}
                {preview && preview !== current.id
                  ? ` · ${t("lib.preview")}`
                  : ""}
              </span>
              <div className="planets">
                {reached.map((pl) => (
                  <button
                    key={pl.id}
                    data-nav
                    aria-label={pl.name}
                    title={pl.name}
                    className={
                      (pl.id === shown.id ? "on " : "") +
                      (pl.id === current.id ? "last" : "")
                    }
                    onClick={() => setPreview(pl.id)}
                  >
                    <Planet look={pl} size={30} spin={30} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <nav className="route" aria-label={t("lib.games")}>
        <svg
          className="path"
          width="100%"
          height="150"
          viewBox="0 0 1280 150"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M60 100 C 340 10, 900 10, 1220 100"
            fill="none"
            stroke="#29D3C9"
            strokeOpacity="0.45"
            strokeWidth="2"
            strokeDasharray="2 8"
          />
        </svg>
        {games.map((x, i) => {
          const xs = stateOf(t, x, statuses[x.id], updates[x.id], tasks[x.id]);
          const edge = i === 0 || i === games.length - 1;
          return (
            <button
              key={x.id}
              data-nav
              className={
                "node" +
                (x.id === g.id ? " on" : "") +
                (x.status === "planned" ? " planned" : "")
              }
              style={{ marginTop: edge ? 40 : 4 }}
              aria-pressed={x.id === g.id}
              onClick={() => ctx.select(x.id)}
            >
              <span className="ring">
                {x.status === "planned" ? (
                  <MysteryPlanet
                    size={48}
                    spin={x.id === g.id ? 24 : 0}
                    mark={0.7}
                  />
                ) : (
                  <Planet
                    look={planetFor(x, statuses[x.id])}
                    size={48}
                    spin={x.id === g.id ? 24 : 0}
                  />
                )}
              </span>
              <span className="name">{x.title}</span>
              <span className="st" style={{ color: xs.tone }}>
                {xs.text}
              </span>
            </button>
          );
        })}
      </nav>

      <Footer
        hints={[
          // (only what the buttons do here: a planned game has nothing to install, set or update yet)
          ...(g.status === "planned"
            ? []
            : [
                {
                  act: "confirm" as const,
                  text: s?.built ? t("lib.launch") : t("lib.install"),
                },
                { act: "y" as const, text: t("lib.settings") },
                ...(s?.built && !s.devPlay
                  ? [{ act: "x" as const, text: t("lib.update") }]
                  : []),
              ]),
          { act: "shoulders" as const, text: t("lib.setCourse") },
        ]}
        note={t("lib.note")}
      />
    </div>
  );
}
