import React, { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import { getCategoryMeta, formatMoney } from '../api/client';

function ChartCard({ title, subtitle, config, theme }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return undefined;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const textColor = theme === 'dark' ? '#cbd5e1' : '#334155';
    const gridColor = theme === 'dark' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)';

    const mergedOptions = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: { color: textColor, font: { family: 'Inter, sans-serif', size: 12 } },
        },
        ...(config.options?.plugins || {}),
      },
      scales: config.options?.scales
        ? Object.fromEntries(
            Object.entries(config.options.scales).map(([axis, opts]) => [
              axis,
              {
                ...opts,
                ticks: { color: textColor, ...(opts.ticks || {}) },
                grid: { color: gridColor, ...(opts.grid || {}) },
              },
            ])
          )
        : undefined,
    };

    chartRef.current = new Chart(ctx, {
      type: config.type,
      data: config.data,
      options: mergedOptions,
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [config, theme]);

  return (
    <div className="card">
      <div style={{ marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700 }}>{title}</h3>
        {subtitle && (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>{subtitle}</div>
        )}
      </div>
      <div className="chart-container">
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
}

export default function ChartsPanel({ details, theme }) {
  const { group, analysis, analytics } = details;
  const { balances, stats } = analysis;
  const { categoryBreakdown, spendingTimeline } = analytics;

  const categoryChartConfig = {
    type: 'doughnut',
    data: {
      labels: categoryBreakdown.map((c) => getCategoryMeta(c.category).label),
      datasets: [
        {
          data: categoryBreakdown.map((c) => Number((c.amountCents / 100).toFixed(2))),
          backgroundColor: categoryBreakdown.map((c) => getCategoryMeta(c.category).color),
          borderWidth: 2,
          borderColor: theme === 'dark' ? '#131c31' : '#ffffff',
        },
      ],
    },
    options: {
      cutout: '62%',
    },
  };

  const paidVsShareConfig = {
    type: 'bar',
    data: {
      labels: balances.map((b) => b.name),
      datasets: [
        {
          label: `Paid (${group.currency})`,
          data: balances.map((b) => Number((b.totalPaidCents / 100).toFixed(2))),
          backgroundColor: '#6366f1',
          borderRadius: 6,
        },
        {
          label: `Fair Share (${group.currency})`,
          data: balances.map((b) => Number((b.totalOwedCents / 100).toFixed(2))),
          backgroundColor: '#10b981',
          borderRadius: 6,
        },
      ],
    },
    options: {
      scales: {
        x: {},
        y: { beginAtZero: true },
      },
    },
  };

  const netBalanceConfig = {
    type: 'bar',
    data: {
      labels: balances.map((b) => b.name),
      datasets: [
        {
          label: `Net Balance (${group.currency})`,
          data: balances.map((b) => Number((b.netBalanceCents / 100).toFixed(2))),
          backgroundColor: balances.map((b) =>
            b.netBalanceCents >= 0 ? 'rgba(16, 185, 129, 0.85)' : 'rgba(244, 63, 94, 0.85)'
          ),
          borderRadius: 6,
        },
      ],
    },
    options: {
      indexAxis: 'y',
      plugins: { legend: { display: false } },
      scales: {
        x: {},
        y: {},
      },
    },
  };

  const timelineConfig = {
    type: 'line',
    data: {
      labels: spendingTimeline.map((t) => t.date),
      datasets: [
        {
          label: `Daily Spend (${group.currency})`,
          data: spendingTimeline.map((t) => Number((t.amountCents / 100).toFixed(2))),
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99, 102, 241, 0.18)',
          fill: true,
          tension: 0.32,
          pointRadius: 4,
        },
      ],
    },
    options: {
      scales: {
        x: {},
        y: { beginAtZero: true },
      },
    },
  };

  const greedyCompareConfig = {
    type: 'bar',
    data: {
      labels: ['Direct Pairwise Debts', 'Greedy Optimal Transfers'],
      datasets: [
        {
          label: 'Number of Transactions Needed',
          data: [stats.directCount, stats.greedyCount],
          backgroundColor: ['rgba(244, 63, 94, 0.82)', 'rgba(16, 185, 129, 0.85)'],
          borderRadius: 8,
          barThickness: 54,
        },
      ],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: {},
        y: { beginAtZero: true, ticks: { stepSize: 1 } },
      },
    },
  };

  if (details.expenses.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '42px 20px', color: 'var(--text-muted)' }}>
        Add at least one expense to unlock Chart.js spending &amp; greedy settlement visualizations.
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div className="grid-2">
        <ChartCard
          title="Spending by Category"
          subtitle={`Total group spend: ${formatMoney(stats.totalSpendCents, group.currency)}`}
          config={categoryChartConfig}
          theme={theme}
        />
        <ChartCard
          title="Member Paid vs. Fair Share"
          subtitle="Compare total upfront payments against each person's actual share"
          config={paidVsShareConfig}
          theme={theme}
        />
      </div>

      <div className="grid-2">
        <ChartCard
          title="Net Member Balances"
          subtitle="Green = owed back to member, Red = member owes the group"
          config={netBalanceConfig}
          theme={theme}
        />
        <ChartCard
          title="Greedy Algorithm Efficiency"
          subtitle={`Saves ${stats.transactionsSaved} transaction(s) (${stats.reductionPercent}% fewer payments)`}
          config={greedyCompareConfig}
          theme={theme}
        />
      </div>

      <ChartCard
        title="Spending Over Time"
        subtitle="Chronological expenditure trend across dates"
        config={timelineConfig}
        theme={theme}
      />
    </div>
  );
}
