# Missing Metrics Analysis: Collected but Not Displayed

## 📊 Currently Collected vs Displayed

### ✅ **Currently Displayed on Dashboard**

1. **CPU Load** - Percentage
2. **WindowServer CPU** - Percentage  
3. **Memory** - Used/Total GB + Swap
4. **Disk Usage** - Free GB + Used/Total GB
5. **Health Status** - Issues list

---

## 🔍 **Collected but NOT Displayed (High Value)**

### 1. **Disk Growth Rate** ⚠️ CRITICAL
- **Data**: `diskGrowthRate` (bytes/hour)
- **Why Useful**: 
  - Early warning if disk is filling rapidly
  - Identifies runaway disk usage before it's too late
  - Can trigger alerts before hitting thresholds
- **Display Suggestion**: 
  - Small indicator: "Growing at X GB/hr"
  - Color-coded: Green (< 1GB/hr), Yellow (1-2GB/hr), Red (> 2GB/hr)
  - Trend arrow: ↗️ if growing, ↘️ if stable

### 2. **Runaway Process Detection** 🚨 CRITICAL
- **Data**: `runawayProcess` object (pid, name, cpu, duration)
- **Why Useful**:
  - Identifies processes consuming >90% CPU for 2+ minutes
  - Critical system health indicator
  - Actionable: User can kill the process
- **Display Suggestion**:
  - Alert banner when detected: "🚨 Runaway process detected: [name] (PID: X, CPU: Y%)"
  - Quick action button: "Kill Process"
  - Show duration: "Running at high CPU for X minutes"

### 3. **Build Status** 🔨 VERY USEFUL
- **Data**: `isBuilding`, `buildType`, `buildCacheSize`, `buildCacheGrowthRate`
- **Why Useful**:
  - Explains why sync might be paused
  - Shows build cache consumption
  - Identifies build cache surges (CRITICAL trigger)
- **Display Suggestion**:
  - Status indicator: "🔨 Building (npm)" or "✅ No active builds"
  - Build cache size: "Build cache: X GB"
  - Growth rate: "Cache growing at X GB/hr" (if surging)

### 4. **Uncommitted Git Repos** 📝 USEFUL
- **Data**: `uncommittedRepos` (count)
- **Why Useful**:
  - Developer workflow indicator
  - WARNING state trigger (if > 0)
  - Helps developers track uncommitted work
- **Display Suggestion**:
  - Small badge: "📝 X uncommitted repos"
  - Expandable list showing which repos
  - Link to git status command

### 5. **Memory Breakdown** 💾 VERY USEFUL
- **Data**: Available in `vm_stat` parsing (active, wired, compressed)
- **Why Useful**:
  - Shows memory pressure breakdown
  - Compressed memory indicates memory pressure
  - Wired memory shows system overhead
- **Display Suggestion**:
  - Expandable memory card showing:
    - Active: X GB
    - Wired: X GB  
    - Compressed: X GB
    - Swap: X GB
  - Visual breakdown (stacked bar or pie chart)

### 6. **Disk Usage Percentage** 📈 USEFUL
- **Data**: `diskUsage.percent` (already collected)
- **Why Useful**:
  - Quick visual indicator
  - Easier to understand than raw GB
- **Display Suggestion**:
  - Add percentage to disk card: "Free: 21.5 GB (2.2% used)"
  - Progress bar showing usage percentage

### 7. **Memory Usage Percentage** 📊 USEFUL
- **Data**: `memoryPercent` (already calculated)
- **Why Useful**:
  - Consistent with CPU display
  - Quick health indicator
- **Display Suggestion**:
  - Add to memory card: "13.6/16 GB (85%)"

---

## 🎯 **Priority Recommendations**

### **High Priority (Add Immediately)**

1. **Runaway Process Alert** 🚨
   - Critical system health indicator
   - Actionable (can kill process)
   - Triggers CRITICAL state

2. **Disk Growth Rate** ⚠️
   - Early warning system
   - Prevents disk space crises
   - WARNING state trigger

3. **Build Status** 🔨
   - Explains sync behavior
   - Shows build cache issues
   - CRITICAL state trigger (cache surge)

### **Medium Priority (Nice to Have)**

4. **Memory Breakdown** 💾
   - Better understanding of memory pressure
   - Shows compressed memory (indicator of pressure)

5. **Uncommitted Repos** 📝
   - Developer workflow indicator
   - WARNING state trigger

### **Low Priority (Polish)**

6. **Disk/Memory Percentages** 📊
   - Consistency with CPU display
   - Quick visual reference

---

## 💡 **Implementation Suggestions**

### **New Components to Create**

1. **RunawayProcessAlert.tsx**
   - Banner component at top of dashboard
   - Only shows when `runawayProcess` is detected
   - Action button to kill process

2. **BuildStatusCard.tsx**
   - Shows current build status
   - Build type and cache info
   - Growth rate indicator

3. **MemoryBreakdown.tsx**
   - Expandable memory details
   - Visual breakdown chart
   - Shows active/wired/compressed/swap

4. **DiskGrowthIndicator.tsx**
   - Small indicator on disk card
   - Shows growth rate
   - Trend arrow

5. **GitReposBadge.tsx**
   - Small badge showing uncommitted count
   - Expandable list of repos

---

## 📋 **Quick Wins (Easy to Add)**

1. **Add percentage to existing cards**
   - Disk: Show "X% used" alongside free GB
   - Memory: Show "X%" alongside used/total

2. **Add disk growth rate to disk card**
   - Small text: "Growing at X GB/hr" (if > 0)
   - Color-coded warning

3. **Add build status indicator**
   - Small icon/badge: "🔨 Building" or "✅ Idle"
   - Tooltip with build type

4. **Show runaway process in health status**
   - Add to issues list when detected
   - Make it prominent (bold/red)

---

## 🔧 **API Changes Needed**

The `/api/status` endpoint currently returns `snapshot()` but should return `enhancedSnapshot()` to include all the extra metrics.

**Current**: Returns basic `Snapshot`
**Should**: Return `EnhancedSnapshot` with all metrics

This would enable displaying:
- Disk growth rate
- Build status
- Runaway processes
- Uncommitted repos
- Memory breakdown (if we parse it)

---

## 📊 **Summary**

**Most Critical Missing Metrics:**
1. 🚨 **Runaway Process** - Critical alert, actionable
2. ⚠️ **Disk Growth Rate** - Early warning system
3. 🔨 **Build Status** - Explains behavior, cache issues

**Easy Wins:**
- Add percentages to existing cards
- Show disk growth rate on disk card
- Add build status indicator

**Biggest Impact:**
- Runaway process alert (prevents system hangs)
- Disk growth rate (prevents disk full crises)
- Build status (explains sync pauses)

