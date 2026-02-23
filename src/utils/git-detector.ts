import { promises as fs } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { execa } from 'execa';

export interface GitRepo {
  path: string;
  hasUncommittedChanges: boolean;
  branch?: string;
}

const DEFAULT_SEARCH_PATHS = [
  join(homedir(), 'code'),
  join(homedir(), 'dev'),
  join(homedir(), 'projects'),
  join(homedir(), 'workspace'),
  join(homedir(), 'Documents', 'code')
];

export async function findUncommittedRepos(
  searchPaths: string[] = DEFAULT_SEARCH_PATHS
): Promise<GitRepo[]> {
  const repos: GitRepo[] = [];

  for (const searchPath of searchPaths) {
    try {
      const reposInPath = await scanDirectoryForGitRepos(searchPath);
      repos.push(...reposInPath);
    } catch (error) {
      // Directory doesn't exist or not accessible, skip
      continue;
    }
  }

  return repos;
}

async function scanDirectoryForGitRepos(dirPath: string): Promise<GitRepo[]> {
  const repos: GitRepo[] = [];

  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = join(dirPath, entry.name);

      if (entry.isDirectory()) {
        // Check if this is a git repo
        const gitPath = join(fullPath, '.git');
        try {
          await fs.access(gitPath);
          // This is a git repo
          const hasUncommitted = await hasUncommittedChanges(fullPath);
          const branch = await getCurrentBranch(fullPath);
          
          repos.push({
            path: fullPath,
            hasUncommittedChanges: hasUncommitted,
            branch
          });
        } catch {
          // Not a git repo, recurse into subdirectories
          const subRepos = await scanDirectoryForGitRepos(fullPath);
          repos.push(...subRepos);
        }
      }
    }
  } catch (error) {
    // Directory not accessible, skip
  }

  return repos;
}

async function hasUncommittedChanges(repoPath: string): Promise<boolean> {
  try {
    const { stdout } = await execa('git', ['status', '--porcelain'], {
      cwd: repoPath
    });
    return stdout.trim().length > 0;
  } catch (error) {
    // Git command failed, assume no uncommitted changes
    return false;
  }
}

async function getCurrentBranch(repoPath: string): Promise<string | undefined> {
  try {
    const { stdout } = await execa('git', ['branch', '--show-current'], {
      cwd: repoPath
    });
    return stdout.trim() || undefined;
  } catch (error) {
    return undefined;
  }
}

export function getDefaultSearchPaths(): string[] {
  return [...DEFAULT_SEARCH_PATHS];
}

