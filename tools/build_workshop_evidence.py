"""Render the workshop evidence images. Requires Node.js and Matplotlib."""

import json
import math
import subprocess
from pathlib import Path

import matplotlib

matplotlib.use('Agg')
import matplotlib.pyplot as plt


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'assets/images/exhibits'
INK = '#eeeede'
MUTED = '#c2d2c9'
BACK = '#14241f'
GREEN = '#a9e3bc'
TEAL = '#66b9b3'
GOLD = '#ffd284'
RED = '#ffac9b'

plt.rcParams.update({
    'font.family': 'DejaVu Sans', 'font.size': 12, 'text.color': INK,
    'figure.facecolor': BACK, 'axes.facecolor': BACK, 'axes.labelcolor': MUTED,
    'axes.edgecolor': '#587468', 'xtick.color': MUTED, 'ytick.color': MUTED,
    'grid.color': '#425b52', 'axes.spines.top': False, 'axes.spines.right': False,
})


def lab_data():
    script = '''
    import {simulateEvening, waveform} from './assets/scripts/employer-lab.mjs';
    console.log(JSON.stringify({
      low: simulateEvening(25, false), high: simulateEvening(65, false),
      nominal: waveform('nominal'), sag: waveform('sag')
    }));
    '''
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script], cwd=ROOT))


def figure(label, title):
    fig, ax = plt.subplots(figsize=(7, 4))
    fig.subplots_adjust(left=.16, right=.945, top=.68, bottom=.18)
    fig.text(.07, .91, label.upper(), fontsize=9, color=GOLD, weight='bold')
    fig.text(.07, .795, title, fontsize=21, weight='bold')
    return fig, ax


def save(fig, name):
    fig.savefig(OUTPUT / f'{name}.webp', dpi=180, pil_kwargs={'quality': 90, 'method': 6})
    plt.close(fig)


def legend(ax, *, where='upper right', columns=1):
    ax.legend(loc=where, ncols=columns, labelcolor=INK, fontsize=8.5,
              facecolor=BACK, edgecolor='#587468', framealpha=1)


def rc_trace():
    fig, ax = figure('Pico · fitted RC profile', 'One time constant')
    times = [i / 20 for i in range(101)]
    tau = (1.076 + 1.079) / 2
    ax.plot(times, [1 - math.exp(-t / tau) for t in times], color=GREEN, linewidth=2.8)
    ax.vlines(tau, 0, .632, colors=GOLD, linestyles='dashed')
    ax.hlines(.632, 0, tau, colors=GOLD, linestyles='dashed')
    ax.scatter([tau], [.632], color=GOLD, zorder=3)
    ax.annotate('≈63% at 1.08 s', (tau, .632), xytext=(1.45, .49), color=GOLD,
                arrowprops={'arrowstyle': '-', 'color': GOLD})
    ax.set(xlabel='Time (s)', ylabel='Fraction of final voltage', xlim=(0, 5), ylim=(0, 1.04))
    ax.grid(alpha=.6)
    save(fig, 'pico-rc')


def microgrid(data):
    fig, ax = figure('Microgrid · simulated outage', 'Demand exceeds supply')
    slots = data['high']
    time = [f'{slot["minute"] // 60}:{slot["minute"] % 60:02}' for slot in slots]
    ax.stackplot(time, [[slot[key] for slot in slots] for key in ('solar', 'battery', 'unserved')],
                 labels=['Solar', 'Battery', 'Unserved'], colors=[GOLD, TEAL, '#955e57'], alpha=.9)
    ax.plot(time, [slot['demand'] for slot in slots], color=INK, linewidth=1.9, label='Demand')
    ax.set(ylabel='Power (kW)', ylim=(0, 10.1))
    ax.tick_params(axis='x', labelsize=8.5)
    legend(ax, where='upper center', columns=4)
    save(fig, 'microgrid-dispatch')

    fig, ax = figure('Microgrid · simulated outage', 'The 15% reserve holds')
    for key, color, label in [('high', TEAL, '65% start'), ('low', GOLD, '25% start')]:
        values = data[key]
        initial = int(label[:2])
        ax.step(range(len(values) + 1), [initial, *(slot['charge'] * 100 for slot in values)],
                where='post', linewidth=2.5, color=color, label=label)
    ax.axhline(15, linestyle='--', color=INK, linewidth=1.5, label='15% minimum')
    ax.set(xlabel='Elapsed time (minutes)', ylabel='Battery charge (%)', ylim=(9, 75),
           xticks=[0, 2, 4, 6, 8], xticklabels=[0, 30, 60, 90, 120])
    ax.grid(alpha=.55)
    legend(ax)
    save(fig, 'microgrid-charge')


def quality(data):
    fig, ax = figure('Power quality · synthetic traces', 'Same frequency, smaller voltage')
    for key, color, label in [('nominal', TEAL, '120 V RMS'), ('sag', GOLD, '96 V RMS')]:
        trace = data[key]
        ax.plot([p['phase'] * 1000 / (2 * math.pi * 60) for p in trace],
                [p['voltage'] for p in trace], color=color, linewidth=2, label=label)
    ax.set(xlabel='Time (ms)', ylabel='Voltage (V)', ylim=(-180, 216))
    ax.grid(alpha=.55)
    legend(ax, columns=2)
    save(fig, 'quality-traces')

    fig, ax = figure('Power quality · 120 V nominal', 'RMS classification')
    ax.axvspan(87, 108, color='#633d32')
    ax.axvspan(108, 132, color='#25544a')
    ax.axvspan(132, 153, color='#633d32')
    for x, y, condition, value in [(96, .53, 'Sag', '96 V'), (120, .53, 'Normal', '120 V'), (144, .53, 'Swell', '144 V')]:
        ax.text(x, .74, condition, ha='center', fontsize=12, weight='bold')
        ax.scatter([x], [y], color=GOLD, s=45, zorder=3)
        ax.text(x, .31, value, ha='center', color=MUTED)
    ax.set(xlabel='Voltage RMS (V)', xlim=(87, 153), ylim=(0, 1), yticks=[], xticks=[108, 120, 132])
    ax.spines['left'].set_visible(False)
    save(fig, 'quality-thresholds')


def can_replays():
    fig, ax = figure('CAN monitor · local synthetic replay', 'Baseline passes configured checks')
    intervals = [0, 20, 40, 60]
    ax.hlines(.53, 0, 60, color=TEAL, linewidth=2)
    ax.scatter(intervals, [.53] * 4, color=GREEN, s=65, zorder=3)
    for x, frame_id in zip(intervals, ['0x120', '0x121', '0x120', '0x121']):
        ax.text(x, .68, frame_id, ha='center', fontsize=11)
    ax.text(30, .23, '0 findings in 4 frames', color=GREEN, ha='center', weight='bold')
    ax.set(xlabel='Replay time (ms)', yticks=[], xlim=(-7, 67), ylim=(0, 1), xticks=intervals)
    ax.spines['left'].set_visible(False)
    save(fig, 'can-baseline')

    fig, ax = figure('CAN monitor · local synthetic replay', 'Rule findings by frame')
    rules = ['Identifier', 'Timing', 'Payload', 'Counter']
    for row, rule in enumerate(rules):
        ax.text(-.1, row, rule, ha='right', va='center', fontsize=11)
        for n in range(6):
            finding = n in {4, 5} and (row < 3 or n == 5)
            ax.scatter(n + .5, row, s=125 if finding else 30, c=RED if finding else '#789390',
                       marker='x' if finding else 'o', linewidths=2 if finding else 0)
    ax.set(xlabel='Frame in replay', xlim=(-.3, 6), ylim=(3.62, -.62), yticks=[],
           xticks=[n + .5 for n in range(6)], xticklabels=range(1, 7))
    ax.spines['left'].set_visible(False)
    save(fig, 'can-findings')


def support_flow(filename, title, steps, outcome):
    fig, ax = figure('Trailhead · documented workflow', title)
    ax.set_axis_off()
    for index, (heading, detail) in enumerate(steps):
        x = .07 + index * .31
        fig.patches.append(plt.Rectangle((x, .29), .24, .32, transform=fig.transFigure,
                                         facecolor='#244135', edgecolor='#587468', linewidth=1))
        fig.text(x + .025, .50, heading, fontsize=11.5, weight='bold')
        fig.text(x + .025, .376, detail, fontsize=9.5, color=MUTED, linespacing=1.45)
        if index < len(steps) - 1:
            fig.text(x + .252, .431, '→', color=GOLD, fontsize=16)
    fig.text(.07, .135, outcome, color=GOLD, fontsize=11)
    save(fig, filename)


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    data = lab_data()
    rc_trace()
    microgrid(data)
    quality(data)
    can_replays()
    support_flow('trailhead-policy', 'A policy answer with sources',
                 [('Support query', 'Ask a policy\nquestion'), ('Policy retrieval', 'Look up the\nrelevant policy'),
                  ('Cited response', 'Return an answer\nwith sources')], 'A reviewer can trace the answer to its policy source.')
    support_flow('trailhead-escalation', 'A request outside demo authority',
                 [('Action request', 'Customer asks for\na business action'), ('Rule check', 'Apply permission\nand policy rules'),
                  ('Human review', 'Return a structured\nescalation')], 'The demo returns the request for review without executing it.')


if __name__ == '__main__':
    main()
