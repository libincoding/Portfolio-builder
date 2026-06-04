// History management for undo/redo functionality
export class HistoryManager {
  constructor(maxHistory = 100) {
    this.maxHistory = maxHistory;
    this.history = [];
    this.currentIndex = -1;
  }

  addState(state) {
    // Remove future history if we're not at the end
    if (this.currentIndex < this.history.length - 1) {
      this.history = this.history.slice(0, this.currentIndex + 1);
    }

    // Add new state (deep clone)
    this.history.push(JSON.parse(JSON.stringify(state)));
    
    // Limit history size
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
    
    this.currentIndex = this.history.length - 1;
  }

  undo() {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      return this.getCurrentState();
    }
    return null;
  }

  redo() {
    if (this.currentIndex < this.history.length - 1) {
      this.currentIndex++;
      return this.getCurrentState();
    }
    return null;
  }

  getCurrentState() {
    if (this.currentIndex >= 0 && this.currentIndex < this.history.length) {
      return JSON.parse(JSON.stringify(this.history[this.currentIndex]));
    }
    return null;
  }

  canUndo() {
    return this.currentIndex > 0;
  }

  canRedo() {
    return this.currentIndex < this.history.length - 1;
  }

  clear() {
    this.history = [];
    this.currentIndex = -1;
  }
}

// Export functions for convenience
export const setupKeyboardShortcuts = (handlers) => {
  const handleKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey) {
      switch (event.key) {
        case 'z':
          if (event.shiftKey) {
            handlers.onRedo?.();
          } else {
            handlers.onUndo?.();
          }
          event.preventDefault();
          break;
        case 'y':
          handlers.onRedo?.();
          event.preventDefault();
          break;
        case 's':
          handlers.onSave?.();
          event.preventDefault();
          break;
        case 'e':
          handlers.onExport?.();
          event.preventDefault();
          break;
      }
    }
  };

  window.addEventListener('keydown', handleKeyDown);
  
  return () => {
    window.removeEventListener('keydown', handleKeyDown);
  };
};