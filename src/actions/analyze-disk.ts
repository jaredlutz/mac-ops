import { execa } from 'execa';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { formatBytes } from '../utils/format-bytes.js';

export interface DiskItem {
  path: string;
  size: number;
  type: 'file' | 'directory';
}

export interface CategoryBreakdown {
  category: string;
  size: number;
  items: DiskItem[];
  percentage: number;
}

export interface DiskAnalysis {
  totalSize: number;
  largestFiles: DiskItem[];
  largestDirectories: DiskItem[];
  categories: CategoryBreakdown[];
  summary: {
    totalFiles: number;
    totalDirectories: number;
  };
}

export interface AnalyzeDiskOptions {
  full?: boolean;
  category?: string;
  limit?: number;
  verbose?: boolean;
}

const home = os.homedir();

/**
 * Get size of a file or directory
 */
async function getSize(itemPath: string): Promise<number> {
  try {
    const { stdout } = await execa('du', ['-sk', itemPath]);
    const sizeKB = parseInt(stdout.split('\t')[0]);
    return sizeKB * 1024; // Convert to bytes
  } catch {
    return 0;
  }
}

/**
 * Categorize a path
 */
function categorizePath(itemPath: string): string {
  const normalized = itemPath.toLowerCase();
  
  // System directories
  if (normalized.includes('/system/') || normalized.includes('/private/var/')) {
    return 'System';
  }
  
  // Caches
  if (normalized.includes('/cache') || normalized.includes('/caches/')) {
    return 'Caches';
  }
  
  // Logs
  if (normalized.includes('/log') || normalized.includes('/logs/')) {
    return 'Logs';
  }
  
  // Applications
  if (normalized.includes('/applications/') || normalized.endsWith('.app')) {
    return 'Applications';
  }
  
  // Developer/Xcode
  if (normalized.includes('/developer/') || normalized.includes('/xcode/') || 
      normalized.includes('/deriveddata') || normalized.includes('/.xcode')) {
    return 'Developer';
  }
  
  // Node/npm
  if (normalized.includes('node_modules') || normalized.includes('/.npm/')) {
    return 'Node/npm';
  }
  
  // Docker
  if (normalized.includes('/docker/') || normalized.includes('/containers/')) {
    return 'Docker';
  }
  
  // Downloads
  if (normalized.includes('/downloads/')) {
    return 'Downloads';
  }
  
  // iOS backups
  if (normalized.includes('/mobilesync/backup') || normalized.includes('/backup/')) {
    return 'iOS Backups';
  }
  
  // Trash
  if (normalized.includes('/.trash') || normalized.includes('/trash/')) {
    return 'Trash';
  }
  
  // Homebrew
  if (normalized.includes('/homebrew/') || normalized.includes('/cellar/')) {
    return 'Homebrew';
  }
  
  // Time Machine
  if (normalized.includes('/.timemachine/') || normalized.includes('/backups.backupdb')) {
    return 'Time Machine';
  }
  
  // User files
  if (normalized.startsWith(home.toLowerCase())) {
    return 'User Files';
  }
  
  return 'Other';
}

/**
 * Quick scan - find top largest files and directories
 */
export async function quickScan(options: AnalyzeDiskOptions = {}): Promise<DiskAnalysis> {
  const { limit = 20, verbose = false } = options;
  
  if (verbose) {
    console.log('Scanning for largest files and directories...');
  }
  
  const largestFiles: DiskItem[] = [];
  const largestDirectories: DiskItem[] = [];
  
  try {
    // Find largest files (excluding system directories for speed)
    // Use a shell script approach for macOS compatibility
    const { stdout: filesOutput } = await execa('bash', ['-c', 
      `find "${home}" /Applications /Library -type f -size +100M -print0 2>/dev/null | xargs -0 du -k 2>/dev/null | sort -rn | head -${limit * 2}`
    ]).catch(() => ({ stdout: '' }));
    
    const fileLines = filesOutput.split('\n').filter(Boolean);
    for (const line of fileLines.slice(0, limit * 2)) {
      const parts = line.trim().split('\t');
      if (parts.length === 2) {
        const sizeKB = parseInt(parts[0]);
        const filePath = parts[1];
        if (sizeKB > 0) {
          largestFiles.push({
            path: filePath,
            size: sizeKB * 1024,
            type: 'file'
          });
        }
      }
    }
    
    // Find largest directories
    const { stdout: dirsOutput } = await execa('bash', ['-c',
      `du -sk "${home}" /Applications /Library 2>/dev/null | sort -rn | head -${limit * 2}`
    ]).catch(() => ({ stdout: '' }));
    
    const dirLines = dirsOutput.split('\n').filter(Boolean);
    for (const line of dirLines.slice(0, limit * 2)) {
      const parts = line.trim().split('\t');
      if (parts.length === 2) {
        const sizeKB = parseInt(parts[0]);
        const dirPath = parts[1];
        if (sizeKB > 0 && dirPath !== '/') {
          largestDirectories.push({
            path: dirPath,
            size: sizeKB * 1024,
            type: 'directory'
          });
        }
      }
    }
    
    // Sort and limit
    largestFiles.sort((a, b) => b.size - a.size);
    largestDirectories.sort((a, b) => b.size - a.size);
    
    const topFiles = largestFiles.slice(0, limit);
    const topDirs = largestDirectories.slice(0, limit);
    
    // Categorize items
    const categories = new Map<string, CategoryBreakdown>();
    const allItems = [...topFiles, ...topDirs];
    
    for (const item of allItems) {
      const category = categorizePath(item.path);
      if (!categories.has(category)) {
        categories.set(category, {
          category,
          size: 0,
          items: [],
          percentage: 0
        });
      }
      const cat = categories.get(category)!;
      cat.size += item.size;
      cat.items.push(item);
    }
    
    const totalSize = Array.from(categories.values()).reduce((sum, cat) => sum + cat.size, 0);
    const categoryList = Array.from(categories.values()).map(cat => ({
      ...cat,
      percentage: totalSize > 0 ? (cat.size / totalSize) * 100 : 0
    })).sort((a, b) => b.size - a.size);
    
    return {
      totalSize,
      largestFiles: topFiles,
      largestDirectories: topDirs,
      categories: categoryList,
      summary: {
        totalFiles: topFiles.length,
        totalDirectories: topDirs.length
      }
    };
  } catch (error) {
    throw new Error(`Failed to analyze disk: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Full scan - comprehensive analysis
 */
export async function fullScan(options: AnalyzeDiskOptions = {}): Promise<DiskAnalysis> {
  const { verbose = false } = options;
  
  if (verbose) {
    console.log('Performing full disk analysis...');
  }
  
  const categories = new Map<string, CategoryBreakdown>();
  const allItems: DiskItem[] = [];
  
  // Key directories to scan
  const scanTargets = [
    home,
    '/Applications',
    '/Library',
    '/System',
    '/private/var',
    '/usr/local'
  ];
  
  for (const target of scanTargets) {
    try {
      await fs.access(target);
    } catch {
      continue; // Skip if not accessible
    }
    
    if (verbose) {
      console.log(`Scanning ${target}...`);
    }
    
    try {
      const { stdout } = await execa('bash', ['-c',
        `find "${target}" -type d -print0 2>/dev/null | xargs -0 du -sk 2>/dev/null | sort -rn`
      ]).catch(() => ({ stdout: '' }));
      
      const lines = stdout.split('\n').filter(Boolean);
      for (const line of lines) {
        const parts = line.trim().split('\t');
        if (parts.length === 2) {
          const sizeKB = parseInt(parts[0]);
          const dirPath = parts[1];
          
          if (sizeKB > 10 * 1024) { // Only directories larger than 10MB
            const item: DiskItem = {
              path: dirPath,
              size: sizeKB * 1024,
              type: 'directory'
            };
            
            allItems.push(item);
            const category = categorizePath(dirPath);
            
            if (!categories.has(category)) {
              categories.set(category, {
                category,
                size: 0,
                items: [],
                percentage: 0
              });
            }
            
            const cat = categories.get(category)!;
            cat.size += item.size;
            cat.items.push(item);
          }
        }
      }
    } catch (error) {
      if (verbose) {
        console.warn(`Failed to scan ${target}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  }
  
  // Sort items within categories
  for (const cat of categories.values()) {
    cat.items.sort((a, b) => b.size - a.size);
  }
  
  const totalSize = Array.from(categories.values()).reduce((sum, cat) => sum + cat.size, 0);
  const categoryList = Array.from(categories.values()).map(cat => ({
    ...cat,
    percentage: totalSize > 0 ? (cat.size / totalSize) * 100 : 0
  })).sort((a, b) => b.size - a.size);
  
  // Get largest files and directories overall
  allItems.sort((a, b) => b.size - a.size);
  const largestDirectories = allItems.filter(i => i.type === 'directory').slice(0, 20);
  
  // Find largest files
  const largestFiles: DiskItem[] = [];
  try {
    const { stdout } = await execa('bash', ['-c',
      `find "${home}" /Applications /Library -type f -size +50M -print0 2>/dev/null | xargs -0 du -k 2>/dev/null | sort -rn | head -20`
    ]).catch(() => ({ stdout: '' }));
    
    const lines = stdout.split('\n').filter(Boolean);
    for (const line of lines.slice(0, 20)) {
      const parts = line.trim().split('\t');
      if (parts.length === 2) {
        const sizeKB = parseInt(parts[0]);
        const filePath = parts[1];
        if (sizeKB > 0) {
          largestFiles.push({
            path: filePath,
            size: sizeKB * 1024,
            type: 'file'
          });
        }
      }
    }
    largestFiles.sort((a, b) => b.size - a.size);
  } catch {
    // Ignore errors
  }
  
  return {
    totalSize,
    largestFiles: largestFiles.slice(0, 20),
    largestDirectories: largestDirectories.slice(0, 20),
    categories: categoryList,
    summary: {
      totalFiles: largestFiles.length,
      totalDirectories: largestDirectories.length
    }
  };
}

/**
 * Analyze disk usage
 */
export async function analyzeDisk(options: AnalyzeDiskOptions = {}): Promise<DiskAnalysis> {
  const { full = false, category, verbose = false } = options;
  
  if (full) {
    return fullScan(options);
  } else {
    return quickScan(options);
  }
}

/**
 * Format analysis results for display
 */
export function formatAnalysis(analysis: DiskAnalysis, options: { category?: string } = {}): string {
  const { category: filterCategory } = options;
  let output = '';
  
  output += `\n📊 Disk Analysis Summary\n`;
  output += `Total Analyzed: ${formatBytes(analysis.totalSize)}\n`;
  output += `Files Found: ${analysis.summary.totalFiles}\n`;
  output += `Directories Found: ${analysis.summary.totalDirectories}\n\n`;
  
  // Category breakdown
  output += `📁 Category Breakdown:\n`;
  const categories = filterCategory 
    ? analysis.categories.filter(c => c.category.toLowerCase() === filterCategory.toLowerCase())
    : analysis.categories;
  
  for (const cat of categories) {
    output += `  ${cat.category.padEnd(20)} ${formatBytes(cat.size).padStart(10)} (${cat.percentage.toFixed(1)}%)\n`;
  }
  
  // Largest directories
  if (!filterCategory || filterCategory.toLowerCase() === 'directories') {
    output += `\n📂 Largest Directories:\n`;
    for (const dir of analysis.largestDirectories.slice(0, 10)) {
      output += `  ${formatBytes(dir.size).padStart(10)} ${dir.path}\n`;
    }
  }
  
  // Largest files
  if (!filterCategory || filterCategory.toLowerCase() === 'files') {
    output += `\n📄 Largest Files:\n`;
    for (const file of analysis.largestFiles.slice(0, 10)) {
      output += `  ${formatBytes(file.size).padStart(10)} ${file.path}\n`;
    }
  }
  
  return output;
}

