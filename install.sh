#!/bin/bash

# mac-ops installation script

set -e

echo "🚀 Installing mac-ops CLI..."

# Check if pnpm is installed
if ! command -v pnpm &> /dev/null; then
    echo "❌ pnpm is not installed. Please install pnpm first:"
    echo "   npm install -g pnpm"
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js 18+ is required. Current version: $(node -v)"
    echo "   Please update Node.js: https://nodejs.org/"
    exit 1
fi

# Install dependencies
echo "📦 Installing dependencies..."
pnpm install

# Build the project
echo "🔨 Building project..."
pnpm run build

# Make the CLI executable
chmod +x dist/index.js

# Optionally link globally
echo ""
read -p "🔗 Link 'macops' command globally? (y/N): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    pnpm link
    echo "✅ macops command is now available globally"
else
    echo "💡 To use macops, run: node $(pwd)/dist/index.js"
    echo "   Or add $(pwd)/dist to your PATH"
fi

echo ""
echo "🎉 Installation complete!"
echo ""
echo "Usage:"
echo "  macops status                    # Check system health"
echo "  macops fix renderers             # Kill high-CPU processes"
echo "  macops fix visuals               # Reduce visual effects"
echo "  macops fix caches --yes          # Clean caches"
echo "  macops profile coding            # Apply coding profile"
echo "  macops --help                    # Show all commands"
echo ""
echo "Web dashboard:"
echo "  pnpm run serve                   # Start web server at http://localhost:3030"
