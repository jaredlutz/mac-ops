/**
 * Generate HTML for the status page
 */
export function generateHTML(snapshot: Record<string, unknown>, health: { level: string; issues: string[] }, diskAnalysis?: { categories?: Array<{ category: string; size: number; percentage: number }> } | null): string {
  const snap = snapshot as { cpuLoad: number; windowServerCPU: number; swapUsedGB: number; memUsedGB: number; memTotalGB: number; diskUsage?: { percent: number; free: number; used: number; total: number } };
  const cpuColor = snap.cpuLoad > 80 ? '#ff4444' : snap.cpuLoad > 60 ? '#ffaa00' : '#44ff44';
  const wsColor = snap.windowServerCPU > 30 ? '#ff4444' : snap.windowServerCPU > 15 ? '#ffaa00' : '#44ff44';
  const memColor = snap.swapUsedGB > 0.5 ? '#ff4444' : snap.swapUsedGB > 0 ? '#ffaa00' : '#44ff44';
  const diskColor = snap.diskUsage && snap.diskUsage.percent > 95 ? '#ff4444' : snap.diskUsage && snap.diskUsage.percent > 85 ? '#ffaa00' : '#44ff44';

  const healthIcon = health.level === 'critical' ? '🚨' : health.level === 'warning' ? '⚠️' : '✅';
  const healthColor = health.level === 'critical' ? '#ff4444' : health.level === 'warning' ? '#ffaa00' : '#44ff44';

  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>mac-ops Status</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 100vh; padding: 20px; color: #333; }
        .container { max-width: 800px; margin: 0 auto; background: white; border-radius: 12px; box-shadow: 0 20px 40px rgba(0,0,0,0.1); overflow: hidden; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; }
        .header h1 { font-size: 2.5em; margin-bottom: 10px; font-weight: 300; }
        .header p { opacity: 0.9; font-size: 1.1em; }
        .content { padding: 30px; }
        .status-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin-bottom: 30px; }
        .status-card { background: #f8f9fa; border-radius: 8px; padding: 20px; text-align: center; border-left: 4px solid #ddd; }
        .status-card.cpu { border-left-color: ${cpuColor}; }
        .status-card.windowserver { border-left-color: ${wsColor}; }
        .status-card.memory { border-left-color: ${memColor}; }
        .status-card.disk { border-left-color: #667eea; }
        .status-card h3 { font-size: 0.9em; text-transform: uppercase; letter-spacing: 1px; color: #666; margin-bottom: 10px; }
        .status-card .value { font-size: 2em; font-weight: bold; margin-bottom: 5px; }
        .status-card .label { font-size: 0.9em; color: #666; }
        .health-status { background: ${healthColor}15; border: 2px solid ${healthColor}; border-radius: 8px; padding: 20px; margin-bottom: 20px; text-align: center; }
        .health-status h3 { font-size: 1.2em; margin-bottom: 10px; }
        .health-icon { font-size: 2em; margin-bottom: 10px; }
        .issues ul { list-style: none; padding: 0; }
        .issues li { padding: 5px 0; border-bottom: 1px solid #eee; }
        .issues li:last-child { border-bottom: none; }
        .recommendations { background: #e3f2fd; border-radius: 8px; padding: 20px; margin-top: 20px; }
        .recommendations h3 { color: #1976d2; margin-bottom: 15px; }
        .recommendations code { background: #f5f5f5; padding: 2px 6px; border-radius: 4px; font-family: 'Monaco', 'Menlo', monospace; font-size: 0.9em; }
        .footer { text-align: center; padding: 20px; background: #f8f9fa; color: #666; font-size: 0.9em; }
        .refresh-info { color: #999; font-size: 0.8em; margin-top: 10px; }
        @media (max-width: 600px) { .status-grid { grid-template-columns: 1fr; } .header h1 { font-size: 2em; } }
    </style>
</head>
<body>
    <div class="container">
        <div class="header"><h1>mac-ops</h1><p>Mac Performance Monitor</p></div>
        <div class="content">
            <div class="status-grid">
                <div class="status-card cpu"><h3>CPU Usage</h3><div class="value" style="color: ${cpuColor}">${snap.cpuLoad}%</div><div class="label">Current Load</div></div>
                <div class="status-card windowserver"><h3>WindowServer</h3><div class="value" style="color: ${wsColor}">${snap.windowServerCPU}%</div><div class="label">CPU Usage</div></div>
                <div class="status-card memory"><h3>Memory</h3><div class="value" style="color: ${memColor}">${snap.memUsedGB}/${snap.memTotalGB} GB</div><div class="label">${snap.swapUsedGB > 0 ? `Swap: ${snap.swapUsedGB.toFixed(2)} GB` : 'No Swap'}</div></div>
                ${snap.diskUsage ? `<div class="status-card disk"><h3>Disk Usage</h3><div class="value" style="color: ${diskColor}">Free: ${snap.diskUsage.free} GB</div><div class="label">Used: ${snap.diskUsage.used}/${snap.diskUsage.total} GB</div>${snap.diskUsage.free < 10 ? `<div style="margin-top: 10px; font-size: 0.8em; color: ${diskColor}; font-weight: bold;">⚠️ Low disk space</div>` : ''}</div>` : ''}
            </div>
            <div class="health-status">
                <div class="health-icon">${healthIcon}</div>
                <h3>System Health: ${health.level.toUpperCase()}</h3>
                ${health.issues.length > 0 ? `<div class="issues"><ul>${health.issues.map((issue: string) => `<li>${issue}</li>`).join('')}</ul></div>` : '<p>All systems operating normally</p>'}
            </div>
            ${health.level !== 'good' ? `
            <div class="recommendations">
                <h3>💡 Recommendations</h3>
                <p>Try these commands to improve performance:</p>
                <ul style="margin-top: 10px; padding-left: 20px;">
                    ${snap.diskUsage && snap.diskUsage.percent > 85 ? '<li><code>macops analyze --full</code> - Investigate disk usage</li>' : ''}
                    ${snap.diskUsage && snap.diskUsage.percent > 85 ? '<li><code>macops fix disk --yes</code> - Optimize disk space</li>' : ''}
                    ${snap.cpuLoad > 80 || snap.windowServerCPU > 30 ? '<li><code>macops fix renderers</code> - Kill high-CPU processes</li>' : ''}
                    ${snap.cpuLoad > 80 || snap.windowServerCPU > 30 ? '<li><code>macops fix visuals</code> - Reduce visual effects</li>' : ''}
                    ${snap.swapUsedGB > 0.5 ? '<li><code>macops fix caches --yes</code> - Clean caches</li>' : ''}
                    <li><code>macops profile coding</code> - Apply development profile</li>
                </ul>
            </div>` : ''}
            ${diskAnalysis?.categories && diskAnalysis.categories.length > 0 ? `
            <div class="recommendations" style="margin-top: 20px;">
                <h3>📊 Disk Analysis</h3>
                <p>Top space consumers by category:</p>
                <ul style="margin-top: 10px; padding-left: 20px;">
                    ${diskAnalysis.categories.slice(0, 5).map((cat: { category: string; size: number; percentage: number }) =>
                        `<li><strong>${cat.category}:</strong> ${(cat.size / 1024 / 1024 / 1024).toFixed(2)} GB (${cat.percentage.toFixed(1)}%)</li>`
                    ).join('')}
                </ul>
                <p style="margin-top: 10px;"><code>macops analyze --full</code> for detailed analysis</p>
            </div>` : ''}
        </div>
        <div class="footer"><p>mac-ops CLI • <a href="/status.json">JSON API</a></p><div class="refresh-info">Page refreshes every 5 seconds</div></div>
    </div>
    <script>setTimeout(() => { window.location.reload(); }, 5000);</script>
</body>
</html>`;
}
