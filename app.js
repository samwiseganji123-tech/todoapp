/* ══════════════════════════════════════════════════════
   STICKY TASKS v2 — app.js

   Features:
   · Filter: All / Active / Completed  (keys 1 2 3)
   · Keyboard shortcuts: Enter=add, Delete=remove focused, D=dark
   · Mobile responsive (CSS handles layout; JS disables rotations)
   · Dark mode toggle — preference saved to localStorage
   · Tasks persisted in localStorage
   ══════════════════════════════════════════════════════ */

(function () {
  'use strict';

  /* ── Constants ──────────────────────────────────────── */
  const TASK_KEY  = 'sticky_tasks_v2';
  const THEME_KEY = 'sticky_theme_v2';
  const NOTE_COLORS = 4;
  const ROT_POOL = [-2.3, -1.6, -0.9, 0, 0.7, 1.5, 2.2, -1.2, 1.9, -0.5];

  /* ── State ──────────────────────────────────────────── */
  let tasks      = loadJSON(TASK_KEY, []);
  let filter     = 'all';
  let colorIdx   = tasks.length % NOTE_COLORS;
  let darkMode   = localStorage.getItem(THEME_KEY) === 'dark';

  /* ── DOM refs ───────────────────────────────────────── */
  const html        = document.documentElement;
  const form        = document.getElementById('addForm');
  const input       = document.getElementById('taskInput');
  const inputError  = document.getElementById('inputError');
  const grid        = document.getElementById('noteGrid');
  const emptyState  = document.getElementById('emptyState');
  const boardFooter = document.getElementById('boardFooter');
  const footerCount = document.getElementById('footerCount');
  const clearBtn    = document.getElementById('clearBtn');
  const boardDate   = document.getElementById('boardDate');
  const themeToggle = document.getElementById('themeToggle');
  const themeIcon   = document.getElementById('themeIcon');
  const filterBtns  = document.querySelectorAll('.filter-btn');

  /* ── Boot ───────────────────────────────────────────── */
  boardDate.textContent = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric'
  });

  applyTheme(darkMode);
  render();

  /* ══════════════════════════════════════════════════════
     DARK MODE
  ══════════════════════════════════════════════════════ */
  themeToggle.addEventListener('click', toggleTheme);

  function toggleTheme() {
    darkMode = !darkMode;
    applyTheme(darkMode);
    localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
  }

  function applyTheme(dark) {
    html.setAttribute('data-theme', dark ? 'dark' : 'light');
    themeIcon.textContent = dark ? '🌙' : '☀️';
    themeToggle.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }

  /* ══════════════════════════════════════════════════════
     KEYBOARD SHORTCUTS
  ══════════════════════════════════════════════════════ */
  document.addEventListener('keydown', e => {
    const tag = document.activeElement?.tagName;
    const inInput = tag === 'INPUT' || tag === 'TEXTAREA';

    /* D — toggle dark mode (only when not typing) */
    if (!inInput && e.key === 'd') {
      e.preventDefault();
      toggleTheme();
      return;
    }

    /* 1 / 2 / 3 — switch filter (only when not typing) */
    if (!inInput && ['1','2','3'].includes(e.key)) {
      const filters = ['all', 'active', 'completed'];
      setFilter(filters[+e.key - 1]);
      return;
    }

    /* Delete / Backspace — remove the focused note card */
    if ((e.key === 'Delete' || e.key === 'Backspace') && !inInput) {
      const focused = document.activeElement;
      if (focused && focused.classList.contains('note-card') && focused.dataset.id) {
        e.preventDefault();
        deleteTask(focused.dataset.id);
      }
      return;
    }

    /* Arrow keys — navigate between note cards */
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') && !inInput) {
      const cards = [...grid.querySelectorAll('.note-card')];
      if (!cards.length) return;
      const current = document.activeElement;
      const idx = cards.indexOf(current);
      let next;
      if (idx === -1) {
        next = cards[0];
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        next = cards[(idx + 1) % cards.length];
      } else {
        next = cards[(idx - 1 + cards.length) % cards.length];
      }
      next?.focus();
      e.preventDefault();
    }

    /* Space / Enter on a focused note card — toggle complete */
    if ((e.key === ' ' || e.key === 'Enter') && !inInput) {
      const focused = document.activeElement;
      if (focused && focused.classList.contains('note-card') && focused.dataset.id) {
        e.preventDefault();
        toggleTask(focused.dataset.id);
      }
    }
  });

  /* ── Filter keyboard navigation (arrow keys within tablist) */
  document.getElementById('filterBar').addEventListener('keydown', e => {
    const btns = [...filterBtns];
    const idx  = btns.indexOf(document.activeElement);
    if (idx === -1) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      btns[(idx + 1) % btns.length].focus();
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      btns[(idx - 1 + btns.length) % btns.length].focus();
    }
  });

  /* ══════════════════════════════════════════════════════
     ADD TASK
  ══════════════════════════════════════════════════════ */
  form.addEventListener('submit', e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) { showError('Write something first!'); input.focus(); return; }
    clearError();
    addTask(text);
    input.value = '';
    input.focus();
  });

  input.addEventListener('input', () => {
    if (inputError.textContent) clearError();
  });

  /* ══════════════════════════════════════════════════════
     FILTER BUTTONS
  ══════════════════════════════════════════════════════ */
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => setFilter(btn.dataset.filter));
  });

  function setFilter(f) {
    filter = f;
    filterBtns.forEach(b => {
      const active = b.dataset.filter === f;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active);
    });
    render();
  }

  /* ══════════════════════════════════════════════════════
     CLEAR COMPLETED
  ══════════════════════════════════════════════════════ */
  clearBtn.addEventListener('click', () => {
    const doneCards = grid.querySelectorAll('.note-card.done');
    if (!doneCards.length) return;
    let pending = doneCards.length;
    doneCards.forEach(card => {
      card.classList.add('removing');
      card.addEventListener('animationend', () => {
        pending--;
        if (pending === 0) {
          tasks = tasks.filter(t => !t.completed);
          save();
          render();
        }
      }, { once: true });
    });
  });

  /* ══════════════════════════════════════════════════════
     CRUD
  ══════════════════════════════════════════════════════ */
  function addTask(text) {
    tasks.unshift({
      id:        uid(),
      text,
      completed: false,
      color:     colorIdx % NOTE_COLORS,
      createdAt: Date.now()
    });
    colorIdx++;
    save();
    render();
  }

  function toggleTask(id) {
    const t = tasks.find(t => t.id === id);
    if (!t) return;
    t.completed = !t.completed;
    save();
    render();
  }

  function deleteTask(id) {
    const card = grid.querySelector(`[data-id="${id}"]`);
    if (!card) return;

    // Move focus to next/prev sibling before removing
    const cards = [...grid.querySelectorAll('.note-card')];
    const idx   = cards.indexOf(card);
    const next  = cards[idx + 1] || cards[idx - 1] || null;

    card.classList.add('removing');
    card.addEventListener('animationend', () => {
      tasks = tasks.filter(t => t.id !== id);
      save();
      render();
      // Restore focus after re-render
      if (next) {
        const restored = grid.querySelector(`[data-id="${next.dataset.id}"]`);
        restored?.focus();
      }
    }, { once: true });
  }

  /* ══════════════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════════════ */
  function render() {
    const visible = tasks.filter(t => {
      if (filter === 'active')    return !t.completed;
      if (filter === 'completed') return  t.completed;
      return true;
    });

    grid.innerHTML = '';
    visible.forEach(task => grid.appendChild(buildCard(task)));

    emptyState.hidden  = visible.length > 0;
    boardFooter.hidden = tasks.length === 0;

    const activeCount = tasks.filter(t => !t.completed).length;
    const doneCount   = tasks.filter(t =>  t.completed).length;
    footerCount.textContent = `${activeCount} left · ${doneCount} done`;
    clearBtn.disabled = doneCount === 0;
  }

  function buildCard(task) {
    const rot = rotation(task.id);

    const li = document.createElement('li');
    li.className = `note-card note-color-${task.color}${task.completed ? ' done' : ''}`;
    li.dataset.id = task.id;
    li.style.setProperty('--rot', `${rot}deg`);
    li.setAttribute('tabindex', '0');
    li.setAttribute('role', 'article');
    li.setAttribute('aria-label',
      `${task.text}${task.completed ? ', completed' : ''}. Press Space to toggle, Delete to remove.`
    );

    /* Text */
    const textSpan = document.createElement('span');
    textSpan.className   = 'note-text';
    textSpan.textContent = task.text;

    /* Actions row */
    const actions = document.createElement('div');
    actions.className = 'note-actions';

    /* Checkbox */
    const label    = document.createElement('label');
    label.className = 'note-check-label';

    const checkbox = document.createElement('input');
    checkbox.type      = 'checkbox';
    checkbox.checked   = task.completed;
    checkbox.className = 'note-check';
    checkbox.setAttribute('aria-label', task.completed ? 'Mark as active' : 'Mark as done');
    checkbox.addEventListener('change', () => toggleTask(task.id));

    const labelTxt = document.createElement('span');
    labelTxt.className   = 'check-label-text';
    labelTxt.textContent = task.completed ? 'Done ✓' : 'Done?';

    label.appendChild(checkbox);
    label.appendChild(labelTxt);

    /* Delete button */
    const delBtn = document.createElement('button');
    delBtn.className = 'note-delete';
    delBtn.setAttribute('aria-label', `Delete "${task.text}"`);
    delBtn.innerHTML = '&times;';
    delBtn.addEventListener('click', e => {
      e.stopPropagation();
      deleteTask(task.id);
    });

    actions.appendChild(label);
    actions.appendChild(delBtn);
    li.appendChild(textSpan);
    li.appendChild(actions);
    return li;
  }

  /* ══════════════════════════════════════════════════════
     STORAGE
  ══════════════════════════════════════════════════════ */
  function save() {
    try { localStorage.setItem(TASK_KEY, JSON.stringify(tasks)); } catch (_) {}
  }

  function loadJSON(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; }
    catch (_) { return fallback; }
  }

  /* ══════════════════════════════════════════════════════
     HELPERS
  ══════════════════════════════════════════════════════ */
  function uid() {
    return (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function rotation(id) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return ROT_POOL[h % ROT_POOL.length];
  }

  function showError(msg) {
    inputError.textContent = msg;
    input.setAttribute('aria-invalid', 'true');
  }

  function clearError() {
    inputError.textContent = '';
    input.removeAttribute('aria-invalid');
  }

})();
