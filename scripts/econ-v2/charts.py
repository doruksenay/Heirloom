"""Economy V2 matrix sim charts: 10-generation net worth trajectories (TL), small multiples per route.

    python3 -I scripts/econ-v2/charts.py <series.json> <out_dir> [country=tr]
    python3 -I scripts/econ-v2/charts.py abc <out_dir> <A/series.json> <B/series.json> [<C/series.json>] [names=A,B,C]

Writes, per mode (controlled / real):
  servet-yolu-<mode>.png      median and P10-P90 band per route, normal lifestyle
  servet-tarz-<mode>.png      median per route by lifestyle (frugal / normal / lavish)
abc mode (V2.1, three versions on the same seeds, TR, normal lifestyle):
  surum-<mode>.png            median per route and generation, one line per version (A / B / C)
"""
import json
import os
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROUTES = ["doctor", "nurse", "police", "engineer", "teacher", "lawyer", "barista", "mechanic", "farmer", "artist", "boxer", "athlete",
          "smallbiz", "jobbiz", "unemployed", "jobhopper", "property"]
TR = {"doctor": "Doktor", "nurse": "Hemşire", "police": "Polis", "engineer": "Yazılım müh.", "teacher": "Öğretmen", "lawyer": "Avukat",
      "barista": "Barista", "mechanic": "Tamirci", "farmer": "Çiftçi", "artist": "Ressam", "boxer": "Boksör", "athlete": "Futbolcu",
      "smallbiz": "Küçük işletme", "jobbiz": "Maaşlı + ek işletme", "unemployed": "İşsiz", "jobhopper": "Sürekli iş değiştiren", "property": "Gayrimenkul yat."}
MODE_TR = {"controlled": "kontrollü meslek testi", "real": "gerçek kariyer testi"}
# validated default categorical slots 1-3 (dataviz references/palette.md), light surface
BLUE, ORANGE, AQUA = "#257de0", "#f47230", "#00b894"
TEXT, TEXT2, GRID = "#191919", "#666666", "#e6e6e6"
STYLE_COL = {"frugal": (BLUE, "tutumlu"), "normal": (ORANGE, "normal"), "lavish": (AQUA, "lüks")}


def setup_axes(ax, title):
    ax.set_title(title, fontsize=9, color=TEXT, loc="left")
    ax.set_yscale("symlog", linthresh=1e5)
    ax.set_xticks([1, 5, 10])
    ax.tick_params(labelsize=7, colors=TEXT2, length=0)
    ax.grid(axis="y", color=GRID, linewidth=0.6)
    for s in ax.spines.values():
        s.set_visible(False)
    ax.axhline(0, color=TEXT2, linewidth=0.6)
    ax.yaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(fmt))


def fmt(v, _pos=None):
    a = abs(v)
    sign = "-" if v < 0 else ""
    for div, unit in ((1e9, "Mr"), (1e6, "Mn"), (1e3, "B")):
        if a >= div:
            x = a / div
            return f"{sign}{x:.1f} {unit}".replace(".0 ", " ").replace(".", ",") if x < 10 else f"{sign}{x:.0f} {unit}"
    return f"{v:.0f}"


def grid():
    fig, axes = plt.subplots(4, 5, figsize=(15, 11), sharex=True, sharey=True)
    fig.patch.set_facecolor("white")
    return fig, axes.flatten()


def main():
    series = json.load(open(sys.argv[1], encoding="utf-8"))
    out = sys.argv[2]
    country = sys.argv[3] if len(sys.argv) > 3 else "tr"
    os.makedirs(out, exist_ok=True)
    modes = sorted({k.split("|")[1] for k in series if k.startswith(country + "|")})
    for mode in modes:
        # 1) route trajectories, normal lifestyle: median + P10-P90 band
        fig, axes = grid()
        for ax, route in zip(axes, ROUTES):
            pts = series.get(f"{country}|{mode}|{route}|normal", [])
            setup_axes(ax, TR[route])
            if not pts:
                continue
            g = [p["gen"] for p in pts]
            ax.fill_between(g, [p["p10"] for p in pts], [p["p90"] for p in pts], color=BLUE, alpha=0.18, linewidth=0, label="P10–P90")
            ax.plot(g, [p["p50"] for p in pts], color=BLUE, linewidth=2, label="medyan")
            ax.text(g[-1], pts[-1]["p50"], " " + fmt(pts[-1]["p50"]), fontsize=7, color=TEXT, va="center")
        for ax in axes[len(ROUTES):]:
            ax.axis("off")
        h, lab = axes[0].get_legend_handles_labels()
        axes[len(ROUTES)].legend(h, lab, loc="center", frameon=False, fontsize=9)
        fig.suptitle(f"{country.upper()} · {MODE_TR.get(mode, mode)} · normal yaşam: nesillere göre bitiş net serveti (TL, simetrik log ölçek)", fontsize=12, color=TEXT, x=0.01, ha="left")
        fig.supxlabel("nesil", fontsize=9, color=TEXT2)
        fig.tight_layout(rect=(0, 0, 1, 0.97))
        fig.savefig(os.path.join(out, f"servet-yolu-{mode}.png"), dpi=110)
        plt.close(fig)

        # 2) by lifestyle: medians
        fig, axes = grid()
        for ax, route in zip(axes, ROUTES):
            setup_axes(ax, TR[route])
            for style, (col, lab) in STYLE_COL.items():
                pts = series.get(f"{country}|{mode}|{route}|{style}", [])
                if pts:
                    ax.plot([p["gen"] for p in pts], [p["p50"] for p in pts], color=col, linewidth=2, label=lab)
        for ax in axes[len(ROUTES):]:
            ax.axis("off")
        h, lab = axes[0].get_legend_handles_labels()
        axes[len(ROUTES)].legend(h, lab, loc="center", frameon=False, fontsize=9, title="yaşam tarzı (medyan)")
        fig.suptitle(f"{country.upper()} · {MODE_TR.get(mode, mode)}: yaşam tarzına göre medyan bitiş net serveti (TL, simetrik log ölçek)", fontsize=12, color=TEXT, x=0.01, ha="left")
        fig.supxlabel("nesil", fontsize=9, color=TEXT2)
        fig.tight_layout(rect=(0, 0, 1, 0.97))
        fig.savefig(os.path.join(out, f"servet-tarz-{mode}.png"), dpi=110)
        plt.close(fig)
    print(f"charts -> {out}")


def abc():
    out = sys.argv[2]
    files = [a for a in sys.argv[3:] if a.endswith(".json")]
    rest = [a for a in sys.argv[3:] if not a.endswith(".json")]
    names = (rest[0].split(",") if rest else ["A", "B", "C"])[: len(files)]
    data = [json.load(open(f, encoding="utf-8")) for f in files]
    os.makedirs(out, exist_ok=True)
    cols = [BLUE, ORANGE, AQUA]
    modes = sorted({k.split("|")[1] for d in data for k in d if k.startswith("tr|")})
    for mode in modes:
        fig, axes = grid()
        for ax, route in zip(axes, ROUTES):
            setup_axes(ax, TR[route])
            for d, name, col in zip(data, names, cols):
                pts = d.get(f"tr|{mode}|{route}|normal", [])
                if pts:
                    ax.plot([p["gen"] for p in pts], [p["p50"] for p in pts], color=col, linewidth=2, label=name)
        for ax in axes[len(ROUTES):]:
            ax.axis("off")
        h, lab = axes[0].get_legend_handles_labels()
        axes[len(ROUTES)].legend(h, lab, loc="center", frameon=False, fontsize=9, title="sürüm (medyan)")
        fig.suptitle(f"TR · {MODE_TR.get(mode, mode)} · normal yaşam: sürümlere göre medyan bitiş net serveti (TL, simetrik log ölçek)", fontsize=12, color=TEXT, x=0.01, ha="left")
        fig.supxlabel("nesil", fontsize=9, color=TEXT2)
        fig.tight_layout(rect=(0, 0, 1, 0.97))
        fig.savefig(os.path.join(out, f"surum-{mode}.png"), dpi=110)
        plt.close(fig)
    print(f"charts -> {out}")


if __name__ == "__main__":
    abc() if len(sys.argv) > 1 and sys.argv[1] == "abc" else main()
