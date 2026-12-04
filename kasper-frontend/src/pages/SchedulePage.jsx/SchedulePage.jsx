const STORAGE_KEYS = {
  IMAGE: 'sched_image_v1',
  NOTES: 'sched_notes_v1',
  SEMESTER: 'sched_semester_v1',
  REMINDERS: 'sched_reminders_v1',
  THEME: 'sched_theme_v1'
};

// Elements
const themeToggle = document.getElementById('themeToggle');
const sunIcon = document.getElementById('sunIcon');
const moonIcon = document.getElementById('moonIcon');
const semesterInput = document.getElementById('semesterInput');
const saveStatus = document.getElementById('saveStatus');

const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const browseBtn = document.getElementById('browseBtn');
const viewerContainer = document.getElementById('viewerContainer');
const imageControls = document.getElementById('imageControls');
const scheduleImg = document.getElementById('scheduleImg');

const zoomInBtn = document.getElementById('zoomInBtn');
const zoomOutBtn = document.getElementById('zoomOutBtn');
const resetZoomBtn = document.getElementById('resetZoomBtn');
const zoomLevel = document.getElementById('zoomLevel');
const fullscreenBtn = document.getElementById('fullscreenBtn');
const replaceBtn = document.getElementById('replaceBtn');
const removeBtn = document.getElementById('removeBtn');

const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightboxImg');
const closeLightboxBtn = document.getElementById('closeLightboxBtn');

const notesEditor = document.getElementById('notesEditor');
const wordCount = document.getElementById('wordCount');
const highlightBtn = document.getElementById('highlightBtn');
const exportNotesBtn = document.getElementById('exportNotesBtn');

const reminderForm = document.getElementById('reminderForm');
const tagSelect = document.getElementById('tagSelect');
const reminderInput = document.getElementById('reminderInput');
const reminderList = document.getElementById('reminderList');

let currentZoom = 100;
let reminders = [];

// Save indicator helper
let saveTimeout;
function indicateSaved() {
  saveStatus.textContent = 'Saving...';
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    saveStatus.textContent = `Saved ${timeStr}`;
  }, 300);
}

// Theme
function applyTheme(theme) {
  if (theme === 'dark') {
    document.body.classList.add('dark');
    sunIcon.style.display = 'block';
    moonIcon.style.display = 'none';
  } else {
    document.body.classList.remove('dark');
    sunIcon.style.display = 'none';
    moonIcon.style.display = 'block';
  }
}

themeToggle.addEventListener('click', () => {
  const isDark = document.body.classList.toggle('dark');
  const theme = isDark ? 'dark' : 'light';
  localStorage.setItem(STORAGE_KEYS.THEME, theme);
  applyTheme(theme);
});

// Semester Subtitle
semesterInput.addEventListener('input', () => {
  localStorage.setItem(STORAGE_KEYS.SEMESTER, semesterInput.value);
  indicateSaved();
});

// Image Handling
function showImage(dataUrl) {
  scheduleImg.src = dataUrl;
  lightboxImg.src = dataUrl;
  dropzone.style.display = 'none';
  viewerContainer.style.display = 'block';
  imageControls.style.display = 'flex';
  currentZoom = 100;
  updateZoom();
}

function handleImageFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const dataUrl = e.target.result;
    try {
      localStorage.setItem(STORAGE_KEYS.IMAGE, dataUrl);
      indicateSaved();
    } catch (err) {
      saveStatus.textContent = 'Image too large to persist';
    }
    showImage(dataUrl);
  };
  reader.readAsDataURL(file);
}

browseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  fileInput.click();
});

dropzone.addEventListener('click', () => fileInput.click());
replaceBtn.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', (e) => {
  if (e.target.files[0]) handleImageFile(e.target.files[0]);
});

// Drag & Drop
dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('drag-over');
});

dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));

dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('drag-over');
  if (e.dataTransfer.files[0]) handleImageFile(e.dataTransfer.files[0]);
});

// Clipboard Paste (Ctrl+V anywhere)
window.addEventListener('paste', (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile();
      handleImageFile(file);
      break;
    }
  }
});

// Zoom & Viewer Controls
function updateZoom() {
  zoomLevel.textContent = `${currentZoom}%`;
  if (currentZoom === 100) {
    scheduleImg.style.width = '';
    scheduleImg.style.maxWidth = '100%';
  } else {
    scheduleImg.style.maxWidth = 'none';
    scheduleImg.style.width = `${currentZoom}%`;
  }
}

zoomInBtn.addEventListener('click', () => {
  if (currentZoom < 250) {
    currentZoom += 25;
    updateZoom();
  }
});

zoomOutBtn.addEventListener('click', () => {
  if (currentZoom > 50) {
    currentZoom -= 25;
    updateZoom();
  }
});

resetZoomBtn.addEventListener('click', () => {
  currentZoom = 100;
  updateZoom();
});

removeBtn.addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEYS.IMAGE);
  scheduleImg.src = '';
  fileInput.value = '';
  viewerContainer.style.display = 'none';
  imageControls.style.display = 'none';
  dropzone.style.display = 'block';
  indicateSaved();
});

// Lightbox
fullscreenBtn.addEventListener('click', () => {
  lightbox.style.display = 'flex';
});

closeLightboxBtn.addEventListener('click', () => {
  lightbox.style.display = 'none';
});

lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox || e.target.classList.contains('lightbox-body')) {
    lightbox.style.display = 'none';
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && lightbox.style.display === 'flex') {
    lightbox.style.display = 'none';
  }
});

// Notes Editor
function updateWordCount() {
  const text = notesEditor.innerText.trim();
  const words = text ? text.split(/\s+/).length : 0;
  const chars = text.length;
  wordCount.textContent = `${words} ${words === 1 ? 'word' : 'words'} · ${chars} chars`;
}

notesEditor.addEventListener('input', () => {
  localStorage.setItem(STORAGE_KEYS.NOTES, notesEditor.innerHTML);
  updateWordCount();
  indicateSaved();
});

document.querySelectorAll('[data-cmd]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.execCommand(btn.dataset.cmd, false, null);
    notesEditor.focus();
  });
});

highlightBtn.addEventListener('click', () => {
  const selection = window.getSelection();
  if (!selection.rangeCount || selection.isCollapsed) return;
  document.execCommand('hiliteColor', false, 'var(--highlight)');
  notesEditor.focus();
  localStorage.setItem(STORAGE_KEYS.NOTES, notesEditor.innerHTML);
  indicateSaved();
});

exportNotesBtn.addEventListener('click', () => {
  const title = semesterInput.value.trim() || 'Schedule Notes';
  const notesText = notesEditor.innerText.trim();
  const pinnedText = reminders.length
    ? '\n\n--- PINNED ITEMS ---\n' + reminders.map(r => `[${r.done ? 'x' : ' '}] (${r.tag.toUpperCase()}) ${r.text}`).join('\n')
    : '';
  const content = `${title}\n${'='.repeat(title.length)}\n\n${notesText}${pinnedText}`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.toLowerCase().replace(/\s+/g, '-')}-notes.txt`;
  a.click();
  URL.revokeObjectURL(url);
});

// Pinned Reminders
function saveReminders() {
  localStorage.setItem(STORAGE_KEYS.REMINDERS, JSON.stringify(reminders));
  indicateSaved();
}

function renderReminders() {
  reminderList.innerHTML = '';
  reminders.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = 'reminder-item';

    const left = document.createElement('div');
    left.className = 'reminder-left';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'reminder-checkbox';
    checkbox.checked = item.done;
    checkbox.addEventListener('change', () => {
      reminders[index].done = checkbox.checked;
      saveReminders();
      renderReminders();
    });

    const tag = document.createElement('span');
    tag.className = `tag-dot tag-${item.tag}`;
    tag.textContent = item.tag;

    const text = document.createElement('span');
    text.className = `reminder-text ${item.done ? 'done' : ''}`;
    text.textContent = item.text;

    left.append(checkbox, tag, text);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-text danger';
    delBtn.textContent = 'Remove';
    delBtn.addEventListener('click', () => {
      reminders.splice(index, 1);
      saveReminders();
      renderReminders();
    });

    li.append(left, delBtn);
    reminderList.appendChild(li);
  });
}

reminderForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = reminderInput.value.trim();
  if (!text) return;
  reminders.unshift({
    tag: tagSelect.value,
    text,
    done: false
  });
  reminderInput.value = '';
  saveReminders();
  renderReminders();
});

// Initialize from localStorage
(function init() {
  const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
  applyTheme(savedTheme);

  const savedSemester = localStorage.getItem(STORAGE_KEYS.SEMESTER);
  if (savedSemester) semesterInput.value = savedSemester;

  const savedImage = localStorage.getItem(STORAGE_KEYS.IMAGE);
  if (savedImage) showImage(savedImage);

  const savedNotes = localStorage.getItem(STORAGE_KEYS.NOTES);
  if (savedNotes) notesEditor.innerHTML = savedNotes;
  updateWordCount();

  try {
    const savedReminders = JSON.parse(localStorage.getItem(STORAGE_KEYS.REMINDERS) || '[]');
    if (Array.isArray(savedReminders)) reminders = savedReminders;
  } catch (e) {
    reminders = [];
  }
  renderReminders();
})();
