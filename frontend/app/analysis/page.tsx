'use client';

import { useEffect, useState } from 'react';
import { getAnalysis } from '@/lib/api';
import type { DiskAnalysis } from '@/lib/types';
import Link from 'next/link';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const COLORS = ['#000000', '#333333', '#666666', '#999999', '#CCCCCC', '#E5E5E5', '#F0F0F0', '#F5F5F5'];

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export default function AnalysisPage() {
  const [analysis, setAnalysis] = useState<DiskAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fullScan, setFullScan] = useState(false);

  const fetchAnalysis = async () => {
    setLoading(true);
    try {
      const result = await getAnalysis(fullScan);
      setAnalysis(result.analysis);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch analysis');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalysis();
  }, [fullScan]);

  if (loading && !analysis) {
    return (
      <div className="min-h-screen bg-white p-8 md:p-12">
        <div className="max-w-7xl mx-auto">
          <div className="animate-pulse space-y-6">
            <div className="h-12 bg-gray-100 rounded w-1/3"></div>
            <div className="h-96 bg-gray-50 rounded-2xl"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error && !analysis) {
    return (
      <div className="min-h-screen bg-white p-8 md:p-12">
        <div className="max-w-7xl mx-auto">
          <div className="text-center py-20">
            <h1 className="text-3xl font-light text-black mb-4">Error</h1>
            <p className="text-gray-600 mb-4 font-light">{error}</p>
            <button
              onClick={fetchAnalysis}
              className="px-8 py-3 bg-black text-white rounded-2xl hover:bg-gray-900 font-light transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!analysis) return null;

  const chartData = analysis.categories.map((cat) => ({
    name: cat.category,
    value: cat.size,
    percentage: cat.percentage,
  }));

  const barData = analysis.categories.slice(0, 10).map((cat) => ({
    name: cat.category.length > 15 ? cat.category.substring(0, 15) + '...' : cat.category,
    size: cat.size / (1024 * 1024 * 1024), // Convert to GB
    percentage: cat.percentage,
  }));

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-7xl mx-auto p-8 md:p-12 space-y-12">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-5xl font-light text-black mb-2">
              Disk Analysis
            </h1>
            <p className="text-gray-500 font-light">
              Detailed breakdown of disk usage
            </p>
          </div>
          <Link
            href="/"
            className="px-6 py-3 border border-gray-200 hover:border-black rounded-2xl font-light transition-all hover:shadow-lg text-black"
          >
            Back to Dashboard
          </Link>
        </div>

        <div className="flex items-center gap-6">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={fullScan}
              onChange={(e) => setFullScan(e.target.checked)}
              className="w-5 h-5 border-gray-300 rounded focus:ring-black"
            />
            <span className="text-sm text-gray-600 font-light">
              Full scan (slower but more comprehensive)
            </span>
          </label>
          <button
            onClick={fetchAnalysis}
            disabled={loading}
            className="px-6 py-3 bg-black text-white rounded-2xl hover:bg-gray-900 disabled:bg-gray-300 disabled:opacity-50 font-light transition-colors"
          >
            {loading ? 'Scanning...' : 'Refresh'}
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="border border-gray-200 bg-white rounded-2xl p-8">
            <div className="text-xs font-light uppercase tracking-wider text-gray-500 mb-2">Total Analyzed</div>
            <div className="text-3xl font-light text-black">
              {formatBytes(analysis.totalSize)}
            </div>
          </div>
          <div className="border border-gray-200 bg-white rounded-2xl p-8">
            <div className="text-xs font-light uppercase tracking-wider text-gray-500 mb-2">Files Found</div>
            <div className="text-3xl font-light text-black">
              {analysis.summary.totalFiles}
            </div>
          </div>
          <div className="border border-gray-200 bg-white rounded-2xl p-8">
            <div className="text-xs font-light uppercase tracking-wider text-gray-500 mb-2">Directories Found</div>
            <div className="text-3xl font-light text-black">
              {analysis.summary.totalDirectories}
            </div>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Pie Chart */}
          <div className="border border-gray-200 bg-white rounded-2xl p-8">
            <h2 className="text-xl font-light mb-8 text-black">Category Distribution</h2>
            <ResponsiveContainer width="100%" height={400}>
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percentage }) => `${name}: ${percentage.toFixed(1)}%`}
                  outerRadius={120}
                  fill="#000000"
                  dataKey="value"
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: number) => formatBytes(value)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Bar Chart */}
          <div className="border border-gray-200 bg-white rounded-2xl p-8">
            <h2 className="text-xl font-light mb-8 text-black">Top Categories by Size</h2>
            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={barData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
                <XAxis dataKey="name" angle={-45} textAnchor="end" height={100} stroke="#666666" />
                <YAxis label={{ value: 'Size (GB)', angle: -90, position: 'insideLeft' }} stroke="#666666" />
                <Tooltip formatter={(value: number) => `${value.toFixed(2)} GB`} />
                <Bar dataKey="size" fill="#000000" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="border border-gray-200 bg-white rounded-2xl p-8 md:p-12">
          <h2 className="text-2xl font-light mb-8 text-black">Category Breakdown</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left p-4 text-xs font-light uppercase tracking-wider text-gray-500">Category</th>
                  <th className="text-right p-4 text-xs font-light uppercase tracking-wider text-gray-500">Size</th>
                  <th className="text-right p-4 text-xs font-light uppercase tracking-wider text-gray-500">Percentage</th>
                  <th className="text-right p-4 text-xs font-light uppercase tracking-wider text-gray-500">Items</th>
                </tr>
              </thead>
              <tbody>
                {analysis.categories.map((cat, index) => (
                  <tr key={cat.category} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: COLORS[index % COLORS.length] }}
                        />
                        <span className="font-light text-black">{cat.category}</span>
                      </div>
                    </td>
                    <td className="text-right p-4 font-mono font-light text-black">{formatBytes(cat.size)}</td>
                    <td className="text-right p-4">
                      <div className="flex items-center justify-end gap-3">
                        <div className="w-24 bg-gray-100 rounded-full h-1.5">
                          <div
                            className="h-1.5 rounded-full bg-black"
                            style={{ width: `${Math.min(cat.percentage, 100)}%` }}
                          />
                        </div>
                        <span className="text-sm w-12 text-right font-light text-gray-600">{cat.percentage.toFixed(1)}%</span>
                      </div>
                    </td>
                    <td className="text-right p-4 font-light text-gray-600">{cat.items.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Largest Files and Directories */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Largest Directories */}
          <div className="border border-gray-200 bg-white rounded-2xl p-8">
            <h2 className="text-xl font-light mb-6 text-black">Largest Directories</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {analysis.largestDirectories.slice(0, 10).map((dir, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-4 border border-gray-100 rounded-xl hover:border-gray-200 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-light truncate text-black">{dir.path}</div>
                  </div>
                  <div className="ml-4 text-sm font-mono font-light text-gray-600">
                    {formatBytes(dir.size)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Largest Files */}
          <div className="border border-gray-200 bg-white rounded-2xl p-8">
            <h2 className="text-xl font-light mb-6 text-black">Largest Files</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {analysis.largestFiles.slice(0, 10).map((file, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-4 border border-gray-100 rounded-xl hover:border-gray-200 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-light truncate text-black">{file.path}</div>
                  </div>
                  <div className="ml-4 text-sm font-mono font-light text-gray-600">
                    {formatBytes(file.size)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recommendations */}
        <div className="border border-gray-300 bg-white rounded-2xl p-8">
          <h3 className="text-lg font-light text-black mb-4">
            Recommendations
          </h3>
          <ul className="space-y-2 text-gray-600 font-light">
            {analysis.categories
              .filter((cat) => cat.percentage > 10)
              .map((cat) => {
                if (cat.category === 'Caches') {
                  return <li key={cat.category}>• Clean caches ({cat.category} taking {cat.percentage.toFixed(1)}%)</li>;
                } else if (cat.category === 'Logs') {
                  return <li key={cat.category}>• Clean system logs ({cat.category} taking {cat.percentage.toFixed(1)}%)</li>;
                } else if (cat.category === 'Developer' || cat.category === 'Node/npm') {
                  return <li key={cat.category}>• Clean developer caches ({cat.category} taking {cat.percentage.toFixed(1)}%)</li>;
                } else if (cat.category === 'Trash') {
                  return <li key={cat.category}>• Empty trash ({cat.category} taking {cat.percentage.toFixed(1)}%)</li>;
                }
                return null;
              })}
            <li>• Run disk optimization from the dashboard to free up space</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
