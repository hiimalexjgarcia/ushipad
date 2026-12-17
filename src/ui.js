// Small DOM UI helpers: toast, help popover, new-grid name input, delete confirm.

export function createToast() {
  let statusTimer = null;

  function getToast() {
    let toast = document.getElementById('app-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'app-toast';
      toast.className = 'toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    return toast;
  }

  return function showStatus(message, isError) {
    const toast = getToast();
    toast.textContent = message;
    toast.classList.remove('is-success', 'is-error', 'is-visible');
    toast.classList.add(isError ? 'is-error' : 'is-success');
    void toast.offsetWidth; // force reflow so the transition can restart
    toast.classList.add('is-visible');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => toast.classList.remove('is-visible'), 2800);
  };
}

export function initHelpPopover(helpBtn) {
  if (!helpBtn) return;

  const popover = document.createElement('div');
  popover.className = 'help-popover';
  popover.id = 'help-popover';
  popover.hidden = true;
  popover.innerHTML =
    '<p><strong>Edit:</strong> double-click (or double-tap) a cell.</p>' +
    '<p><strong>Resize:</strong> drag a border between cells, or a corner to resize both.</p>' +
    '<p><strong>Tips:</strong> use Reset sizes to restore layout. Export/import JSON to back up grids.</p>';

  helpBtn.parentElement.style.position = 'relative';
  helpBtn.parentElement.appendChild(popover);

  helpBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    popover.hidden = !popover.hidden;
  });
  document.addEventListener('click', () => { popover.hidden = true; });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') popover.hidden = true;
  });
}

// Inline text field used only for creating a grid (no blocked prompt()).
export function createNewGridNameInput({ nameInput, newBtn, selectEl, getPrefill, onCreate }) {
  let active = false;

  function show(prefill) {
    active = true;
    nameInput.value = prefill;
    nameInput.style.display = '';
    selectEl.style.display = 'none';
    newBtn.style.display = 'none';
    nameInput.focus();
    nameInput.select();
  }

  function hide() {
    active = false;
    nameInput.style.display = 'none';
    selectEl.style.display = '';
    newBtn.style.display = '';
  }

  function commit() {
    const value = nameInput.value.trim();
    hide();
    if (value) onCreate(value);
  }

  newBtn.addEventListener('click', () => show(getPrefill()));

  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      hide();
    }
  });
  nameInput.addEventListener('blur', () => {
    if (active) hide();
  });

  return {
    show,
    hide,
    hideIfActive: () => { if (active) hide(); }
  };
}

// Two-click delete: first click arms, second within 3s confirms.
export function createDeleteController(deleteBtn, onConfirm) {
  let armed = false;
  let timer = null;

  function reset() {
    armed = false;
    clearTimeout(timer);
    deleteBtn.textContent = 'Delete';
    deleteBtn.style.background = '';
    deleteBtn.style.borderColor = '';
    deleteBtn.style.color = '';
  }

  function setDisabled(disabled) {
    deleteBtn.disabled = disabled;
    if (disabled) reset();
  }

  deleteBtn.addEventListener('click', async () => {
    if (deleteBtn.disabled) return;

    if (!armed) {
      armed = true;
      deleteBtn.textContent = 'Confirm delete?';
      deleteBtn.style.background = '#dc2626';
      deleteBtn.style.borderColor = '#dc2626';
      deleteBtn.style.color = '#fff';
      clearTimeout(timer);
      timer = setTimeout(reset, 3000);
      return;
    }

    reset();
    await onConfirm();
  });

  return { setDisabled, reset };
}

export function showStorageWarning() {
  const note = document.createElement('p');
  note.className = 'hint';
  note.style.color = '#b45309';
  note.textContent = 'Persistent storage isn’t available here — changes won’t be saved after this page closes.';
  document.querySelector('header .titles').appendChild(note);
}
